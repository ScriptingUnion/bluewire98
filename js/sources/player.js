// Spotify Web Playback SDK. Turns this browser tab into a spotify device called "BlueWire98"
// (shows up in the spotify app like a speaker would) and plays songs on it.
//
// What spotify requires: Premium, the "streaming" permission, an account on the dashboard
// allowlist, and a browser that supports DRM (Chrome/Edge/Firefox, Brave blocks it).
// I read that since early 2026 player.connect() just hangs forever for some dev mode apps,
// so every step has a timeout and says exactly where it got stuck. (Ended up working for me.)

import * as spotify from "./spotify.js";

const SDK_URL = "https://sdk.scdn.co/spotify-player.js";
const API = "https://api.spotify.com/v1";
const STEP_TIMEOUT_MS = 12000;

let player = null;
let deviceId = null;
let readyPromise = null;
const listeners = new Set();

/** Lets the app listen for updates (paused, position, duration) while music is playing. */
export function onState(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isReady() {
  return deviceId !== null;
}

/** Gives up with an error message if the promise takes longer than ms. */
function withTimeout(promise, ms, what) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${what} (no answer from Spotify after ${ms / 1000}s)`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** Downloads spotify's player script (only once) and waits for it to say its ready. */
function loadSdk() {
  if (window.Spotify?.Player) return Promise.resolve();
  return new Promise((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => resolve();
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.async = true;
    script.onerror = () => reject(new Error("Couldn't download Spotify's player script"));
    document.head.append(script);
  });
}

/**
 * Creates and connects the player. Calling it twice is fine, the second call just waits on the first one.
 * @param log  function for status bar messages, so you can see how far it got
 * @returns a Promise that fails with a message saying which step broke
 */
export function init(log = () => {}) {
  if (readyPromise) return readyPromise;
  readyPromise = (async () => {
    if (!spotify.isLoggedIn()) throw new Error("Log in to Spotify first");
    if (!spotify.hasScope("streaming")) {
      throw new Error("Your Spotify login is from before playback was added. Log out and back in to allow playback");
    }

    log("Player: downloading Spotify's player...");
    await withTimeout(loadSdk(), STEP_TIMEOUT_MS, "Player script didn't load");

    player = new window.Spotify.Player({
      name: "BlueWire98",
      getOAuthToken: (cb) => cb(spotify.accessToken()),
      volume: 0.6,
    });

    // the SDK reports errors as events instead of rejecting promises, so we listen for them
    const failure = new Promise((_, reject) => {
      const fail = (kind) => ({ message }) => reject(new Error(`${kind}: ${message}`));
      player.addListener("initialization_error", fail("This browser can't play Spotify (DRM)"));
      player.addListener("authentication_error", fail("Spotify rejected the login"));
      player.addListener("account_error", fail("Spotify requires Premium for playback"));
    });
    player.addListener("playback_error", ({ message }) => log(`Player: playback error: ${message}`));

    const ready = new Promise((resolve) => {
      player.addListener("ready", ({ device_id: id }) => {
        deviceId = id;
        resolve();
      });
    });
    player.addListener("not_ready", () => {
      deviceId = null;
      log("Player: went offline");
    });
    player.addListener("player_state_changed", (state) => {
      if (!state) return;
      const track = state.track_window?.current_track;
      const update = { paused: state.paused, position: state.position, duration: state.duration, track };
      listeners.forEach((fn) => fn(update));
    });

    log("Player: connecting to Spotify...");
    const connected = await withTimeout(Promise.race([player.connect(), failure]), STEP_TIMEOUT_MS, "player.connect() hung");
    if (!connected) throw new Error("player.connect() returned false");

    log("Player: waiting for Spotify to register the BlueWire98 device...");
    await withTimeout(Promise.race([ready, failure]), STEP_TIMEOUT_MS, "Player never became ready");
    log("Player: ready. Songs from your Spotify playlists will play after each search.");
  })();

  // if it failed, reset everything so it can be tried again later
  readyPromise.catch(() => {
    readyPromise = null;
    player?.disconnect();
    player = null;
    deviceId = null;
  });
  return readyPromise;
}

/** Plays one song ("spotify:track:...") on the BlueWire98 device. */
export async function play(uri) {
  if (!deviceId) throw new Error("Player isn't connected");
  // some browsers block audio until you click something on the page. this unlocks it (we're inside a click here)
  await player.activateElement?.();
  const res = await fetch(`${API}/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${spotify.accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ uris: [uri] }),
  });
  if (res.status === 403) throw new Error("Spotify refused to play (Premium and an allowlisted account are required)");
  if (res.status === 404) throw new Error("Spotify lost track of the BlueWire98 player. Reload the page");
  if (!res.ok && res.status !== 202 && res.status !== 204) throw new Error(`Spotify play request failed (${res.status})`);
}

export async function togglePause() {
  if (player) await player.togglePlay();
}

export async function pause() {
  if (player) await player.pause();
}
