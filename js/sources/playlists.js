// Where playlists come from (built-in, pasted). Everything returns { name, tracks }.
// Spotify ones come from spotify.js but end up in the same shape.

import { createTrack, compareKeys } from "../model/track.js";

/** Max songs. A skewed BST recurses once per level, so 10,000 sorted songs crashed it (call stack). 2000 is safe. */
export const MAX_SONGS = 2000;

export const PRELOADED = [
  { id: "mixtape", file: "data/mixtape.json" },
  { id: "late-night", file: "data/late-night-drive.json" },
];

/** Loads one of the built-in playlists from the data folder. */
export async function loadPreloaded(id) {
  const entry = PRELOADED.find((p) => p.id === id);
  if (!entry) throw new Error(`Unknown playlist: ${id}`);
  const res = await fetch(entry.file);
  if (!res.ok) throw new Error(`Couldn't load ${entry.file} (${res.status})`);
  const json = await res.json();
  return { name: json.name, tracks: json.tracks.map(createTrack) };
}

/** Names for the dropdown in the Open popup. */
export async function preloadedNames() {
  return Promise.all(
    PRELOADED.map(async (p) => {
      try {
        const json = await (await fetch(p.file)).json();
        return { id: p.id, label: `${json.name} (${json.tracks.length} songs)` };
      } catch {
        return { id: p.id, label: p.id };
      }
    }),
  );
}

/**
 * Reads pasted text. One song per line, "Title - Artist" (also works with – or — or a tab).
 * If a line has no dash, the whole line is the title and the artist is "Unknown artist".
 */
export function parsePasted(text, name = "Pasted playlist") {
  const tracks = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^(.*?)\s+[-–—]\s+(.*)$/) ?? line.match(/^(.*?)\t(.*)$/);
    const title = (m ? m[1] : line).trim();
    const artist = (m ? m[2] : "").trim() || "Unknown artist";
    if (title) tracks.push(createTrack({ title, artist }));
  }
  return { name, tracks };
}

/** Same songs but A–Z. This is what makes the plain BST turn into a linked list. */
export function sortedAZ(tracks) {
  // using the built-in sort is fine here, this is just setting up the demo, not inside a structure
  return [...tracks].sort((a, b) => compareKeys(a.key, b.key));
}
