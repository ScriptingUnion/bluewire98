// Playlist sources. Every source returns { name, tracks: Track[] }.
// Spotify (js/sources/spotify.js) will plug in here on Monday.

import { createTrack, compareKeys } from "../model/track.js";

/** A skewed BST recurses once per level, so cap playlist size well below the call-stack limit. */
export const MAX_SONGS = 2000;

export const PRELOADED = [
  { id: "mixtape", file: "data/mixtape.json" },
  { id: "late-night", file: "data/late-night-drive.json" },
];

/** Load a built-in playlist from /data. */
export async function loadPreloaded(id) {
  const entry = PRELOADED.find((p) => p.id === id);
  if (!entry) throw new Error(`Unknown playlist: ${id}`);
  const res = await fetch(entry.file);
  if (!res.ok) throw new Error(`Couldn't load ${entry.file} (${res.status})`);
  const json = await res.json();
  return { name: json.name, tracks: json.tracks.map(createTrack) };
}

/** Names for the Open dialog's dropdown, without loading every file up front. */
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
 * Parse pasted text: one song per line, "Title - Artist" (also accepts – — or a tab).
 * Lines without a separator become a title with an unknown artist.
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

/** Same songs, A–Z by key: the input that turns a plain BST into a linked list. */
export function sortedAZ(tracks) {
  // Plain insertion-free copy + built-in sort is fine HERE: this is app setup, not a structure.
  return [...tracks].sort((a, b) => compareKeys(a.key, b.key));
}
