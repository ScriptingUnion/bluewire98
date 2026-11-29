// Spotify login + loading playlists. All of it runs in the browser, no backend.
//
// Why PKCE: the site is static and the code is public on GitHub, so theres nowhere safe
// to hide a client secret. PKCE gets around that. You make a random "code verifier" that
// never leaves the browser tab, and only send Spotify its SHA-256 hash at the start.
// Then at the end you prove you had the original. (Same hashing idea as passwords.)
//
// Spotify's 2026 Development Mode limits I had to work around: the app owner needs Premium,
// only users added in the dashboard can log in (max 5), and you only get the songs from
// playlists the user OWNS or COLLABORATES on.

import { createTrack } from "../model/track.js";

const CLIENT_ID = "d9a4f6efb39d413ab3bed6db2ded4452"; // public by design: PKCE needs no secret
// Permissions we ask for: reading playlists, plus what the Web Playback SDK needs to play songs.
// None of these can edit your playlists or library.
const SCOPES = [
  "playlist-read-private",
  "playlist-read-collaborative",
  "streaming",                  // Web Playback SDK: play audio in the browser (Premium only)
  "user-read-email",            // required by the SDK
  "user-read-private",          // required by the SDK (also tells us if the account is Premium)
  "user-modify-playback-state", // "play this song on the BlueWire98 player"
].join(" ");
const AUTH_URL = "https://accounts.spotify.com/authorize";
const TOKEN_URL = "https://accounts.spotify.com/api/token";
const API = "https://api.spotify.com/v1";

const KEY_VERIFIER = "bw98.pkce.verifier";
const KEY_STATE = "bw98.pkce.state";
const KEY_TOKEN = "bw98.spotify.token";

/** Has to match a Redirect URI in the spotify dashboard EXACTLY (trailing slash included). */
function redirectUri() {
  return new URL(".", window.location.href).href;
}

// sessionStorage = the login only lasts while this tab is open (safer for a public site).
// Wrapped in try/catch because storage can throw errors in some private browsing modes.
const store = {
  get(key) {
    try { return sessionStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { sessionStorage.setItem(key, value); } catch { /* login just won't survive a reload */ }
  },
  remove(key) {
    try { sessionStorage.removeItem(key); } catch { /* nothing to clean */ }
  },
};

// ===== PKCE helpers =====

function randomString(length) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let out = "";
  for (const b of bytes) out += chars[b % chars.length];
  return out;
}

async function sha256Base64Url(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// ===== login / logout =====

/** Step 1: send the user to spotify's login page. They get sent back here with ?code=... in the url */
export async function login() {
  const verifier = randomString(64);
  const state = randomString(16); // checked on return, so a forged redirect can't log you in
  store.set(KEY_VERIFIER, verifier);
  store.set(KEY_STATE, state);

  const params = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    scope: SCOPES,
    redirect_uri: redirectUri(),
    code_challenge_method: "S256",
    code_challenge: await sha256Base64Url(verifier),
    state,
  });
  window.location.assign(`${AUTH_URL}?${params}`);
}

/**
 * Step 2: runs on every page load. If we just came back from spotify, trade the code for a
 * token and clean up the url. Returns "logged-in", "denied", "error: ..." or null (nothing happened).
 */
export async function handleRedirect() {
  const url = new URL(window.location.href);
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");
  const state = url.searchParams.get("state");
  if (!code && !error) return null;

  // take ?code=... out of the address bar so refreshing doesnt try to use it again
  window.history.replaceState({}, "", redirectUri());

  const expectedState = store.get(KEY_STATE);
  const verifier = store.get(KEY_VERIFIER);
  store.remove(KEY_STATE);
  store.remove(KEY_VERIFIER);

  if (error) return error === "access_denied" ? "denied" : `error: ${error}`;
  if (!expectedState || state !== expectedState || !verifier) return "error: login state didn't match, please try again";

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri(),
      client_id: CLIENT_ID,
      code_verifier: verifier,
    }),
  });
  if (!res.ok) return `error: Spotify refused the login (${res.status})`;
  const json = await res.json();
  store.set(
    KEY_TOKEN,
    JSON.stringify({
      access: json.access_token,
      expires: Date.now() + (json.expires_in - 60) * 1000,
      scope: json.scope ?? "",
    }),
  );
  return "logged-in";
}

export function isLoggedIn() {
  return token() !== null;
}

/** Did the user allow this permission? (old logins from before playback was added wont have "streaming") */
export function hasScope(scope) {
  try {
    const { scope: granted } = JSON.parse(store.get(KEY_TOKEN) ?? "{}");
    return (granted ?? "").split(" ").includes(scope);
  } catch {
    return false;
  }
}

/** The access token, the Web Playback SDK asks for it. */
export function accessToken() {
  return token();
}

export function logout() {
  store.remove(KEY_TOKEN);
}

function token() {
  const raw = store.get(KEY_TOKEN);
  if (!raw) return null;
  try {
    const { access, expires } = JSON.parse(raw);
    if (Date.now() > expires) {
      store.remove(KEY_TOKEN);
      return null;
    }
    return access;
  } catch {
    return null;
  }
}

// ===== Web API =====

export class SpotifyError extends Error {}

/** GET request to the Web API, with readable error messages for the common problems. */
async function api(pathOrUrl, retried = false) {
  const access = token();
  if (!access) throw new SpotifyError("You're not logged in to Spotify (or the login expired). Log in again.");
  const url = pathOrUrl.startsWith("http") ? pathOrUrl : `${API}${pathOrUrl}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${access}` } });

  if (res.status === 429 && !retried) {
    const wait = Number(res.headers.get("Retry-After")) || 2;
    await new Promise((r) => setTimeout(r, wait * 1000));
    return api(pathOrUrl, true);
  }
  if (res.status === 401) {
    logout();
    throw new SpotifyError("Your Spotify login expired. Log in again.");
  }
  if (res.status === 403) {
    throw new SpotifyError(
      "Spotify says this account isn't allowed to use BlueWire98. Student apps are limited to " +
        "5 invited accounts, so ask the owner to add yours, or use a built-in or pasted playlist.",
    );
  }
  if (!res.ok) throw new SpotifyError(`Spotify request failed (${res.status}).`);
  return res.json();
}

/** Your playlists that spotify will actually give us songs for (ones you own or collaborate on). */
export async function myPlaylists() {
  const me = await api("/me");
  const out = [];
  let next = "/me/playlists?limit=50";
  while (next) {
    const page = await api(next);
    for (const p of page.items ?? []) {
      if (!p) continue;
      const mine = p.owner?.id === me.id || p.collaborative;
      if (!mine) continue;
      const total = (p.items ?? p.tracks)?.total; // field was renamed tracks -> items in 2026
      out.push({ id: p.id, name: p.name, total: typeof total === "number" ? total : null });
    }
    next = page.next;
  }
  return { user: me.display_name || me.id, playlists: out };
}

/**
 * Gets every song in a playlist as Tracks. Skips podcasts and songs that got removed.
 * Spotify sends 100 songs at a time, so this keeps asking for the next page.
 * @param onProgress gets called after each page of 100 (for the "loading..." text)
 */
export async function playlistTracks(playlistId, maxSongs, onProgress = () => {}) {
  const tracks = [];
  let next = `/playlists/${encodeURIComponent(playlistId)}/items?limit=100`;
  while (next && tracks.length < maxSongs) {
    const page = await api(next);
    for (const entry of page.items ?? []) {
      const t = entry?.item ?? entry?.track; // nested field was renamed too; accept either
      if (!t || t.type === "episode" || !t.name) continue;
      tracks.push(
        createTrack({
          id: t.id ?? undefined,
          title: t.name,
          artist: (t.artists ?? []).map((a) => a.name).join(", ") || "Unknown artist",
          album: t.album?.name ?? "",
          durationMs: t.duration_ms ?? 0,
          artUrl: t.album?.images?.at(-1)?.url ?? "",
          uri: t.uri ?? (t.id ? `spotify:track:${t.id}` : ""),
        }),
      );
      if (tracks.length >= maxSongs) break;
    }
    onProgress(tracks.length);
    next = page.next;
  }
  return tracks;
}
