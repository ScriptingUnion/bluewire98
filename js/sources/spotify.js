// Spotify login (Authorization Code + PKCE) and playlist loading — all in the browser.
//
// Why PKCE: the site is static and its code is public, so it can't keep a client
// secret. PKCE replaces the secret with a one-time random "code verifier" that never
// leaves this browser tab; Spotify only receives its SHA-256 hash up front.
//
// Spotify Development Mode limits (2026): the app owner needs Premium, only users added
// in the dashboard (max 5) can log in, and a playlist's songs are only returned for
// playlists the user OWNS or COLLABORATES on. The code below works within all three.

import { createTrack } from "../model/track.js";

const CLIENT_ID = "d9a4f6efb39d413ab3bed6db2ded4452"; // public by design: PKCE needs no secret
const SCOPES = "playlist-read-private playlist-read-collaborative"; // read-only: we never change anything
const AUTH_URL = "https://accounts.spotify.com/authorize";
const TOKEN_URL = "https://accounts.spotify.com/api/token";
const API = "https://api.spotify.com/v1";

const KEY_VERIFIER = "bw98.pkce.verifier";
const KEY_STATE = "bw98.pkce.state";
const KEY_TOKEN = "bw98.spotify.token";

/** Must match a Redirect URI in the Spotify dashboard exactly: this page's folder, with trailing slash. */
function redirectUri() {
  return new URL(".", window.location.href).href;
}

// sessionStorage: the login lives only as long as this tab. Wrapped because storage can throw
// (privacy modes, embedded previews).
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

// ---------------------------------------------------------------------------
// PKCE helpers
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Login / logout
// ---------------------------------------------------------------------------

/** Step 1: send the user to Spotify's login page. They come back to this page with ?code=... */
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
 * Step 2: call on every page load. If we just came back from Spotify, trade the code for
 * a token and clean the URL. Returns "logged-in", "denied", "error: ..." or null (nothing to do).
 */
export async function handleRedirect() {
  const url = new URL(window.location.href);
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");
  const state = url.searchParams.get("state");
  if (!code && !error) return null;

  // Remove ?code=... from the address bar so a reload doesn't try to reuse it.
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
  store.set(KEY_TOKEN, JSON.stringify({ access: json.access_token, expires: Date.now() + (json.expires_in - 60) * 1000 }));
  return "logged-in";
}

export function isLoggedIn() {
  return token() !== null;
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

// ---------------------------------------------------------------------------
// Web API
// ---------------------------------------------------------------------------

export class SpotifyError extends Error {}

/** GET a Web API path (or a full `next` URL), with friendly errors for the cases students will hit. */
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

/** The logged-in user's playlists that Spotify will actually return songs for (owned or collaborative). */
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
 * Every song in one playlist, as Tracks. Skips podcast episodes and removed songs.
 * @param onProgress (loaded) => void, called after each page of 100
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
        }),
      );
      if (tracks.length >= maxSongs) break;
    }
    onProgress(tracks.length);
    next = page.next;
  }
  return tracks;
}
