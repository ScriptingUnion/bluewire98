// Track model: every source (preloaded JSON, pasted text, Spotify) converts into this one shape.

/** Lowercase, strip accents, collapse whitespace. Used for keys and for matching search input. */
export function normalize(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // drop combining accent marks (é -> e)
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Unique-ish identity for a song: title + artist, so two songs called "Intro" don't collide. */
export function makeKey(title, artist) {
  return `${normalize(title)}|${normalize(artist)}`;
}

/**
 * The single comparison every structure uses. Plain code-unit comparison (not localeCompare)
 * so results are identical on every browser and in Node tests.
 * Returns -1, 0 or 1.
 */
export function compareKeys(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

let nextTrackId = 1;

/** Build an immutable track. Only `title` is required. */
export function createTrack({ id, title, artist = "Unknown artist", album = "", durationMs = 0, artUrl = "" }) {
  if (!title || !String(title).trim()) throw new Error("createTrack: title is required");
  return Object.freeze({
    id: id ?? `t${nextTrackId++}`,
    title: String(title).trim(),
    artist: String(artist).trim(),
    album: String(album).trim(),
    durationMs: Number(durationMs) || 0,
    artUrl: String(artUrl),
    key: makeKey(title, artist),
  });
}
