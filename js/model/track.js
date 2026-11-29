// Track = one song. Doesnt matter where the song came from (built-in json, pasted text, spotify),
// everything gets turned into this same shape so the structures dont have to care.

/** Cleans up text so "Árabe " and "arabe" count as the same thing. Lowercase, no accents, single spaces. */
export function normalize(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // drop combining accent marks (é -> e)
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** The key every structure searches by. Title + artist, since a lot of songs share a title (theres like 5 songs called "Intro"). */
export function makeKey(title, artist) {
  return `${normalize(title)}|${normalize(artist)}`;
}

/**
 * Basically Java's compareTo for our keys: -1 (a comes first), 0 (same), 1 (a comes after).
 * Every structure uses this one function so they all agree on what "A–Z" means.
 * Not using localeCompare on purpose, that can sort differently depending on the browser.
 */
export function compareKeys(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

let nextTrackId = 1;

/** Makes a track. Only title is required. Object.freeze makes it read-only, so no structure can accidentally edit a song. */
export function createTrack({ id, title, artist = "Unknown artist", album = "", durationMs = 0, artUrl = "", uri = "" }) {
  if (!title || !String(title).trim()) throw new Error("createTrack: title is required");
  return Object.freeze({
    id: id ?? `t${nextTrackId++}`,
    title: String(title).trim(),
    artist: String(artist).trim(),
    album: String(album).trim(),
    durationMs: Number(durationMs) || 0,
    artUrl: String(artUrl),
    uri: String(uri), // spotify songs get "spotify:track:...", which playback needs. empty for everything else
    key: makeKey(title, artist),
  });
}
