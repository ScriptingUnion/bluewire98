// Recorded merge sort, shared by structures that don't keep songs in A–Z order
// (array, linked list, hash map) and therefore have to sort a copy.
// Counts comparisons AND each element written into the merged output — the same
// "one element written = 1 step" rule the BST's in-order walk follows, so A–Z
// step counts are comparable across all structures.

import { compareKeys } from "../model/track.js";

/**
 * @param items   array of anything
 * @param rec     Recorder
 * @param keyOf   item -> track key
 * @param refOf   item -> ref the renderer understands (index, node id, ...)
 * @returns a new sorted array; `items` is untouched. Stable.
 */
export function mergeSortRecorded(items, rec, keyOf, refOf) {
  if (items.length <= 1) return items.slice();
  const mid = items.length >> 1;
  const left = mergeSortRecorded(items.slice(0, mid), rec, keyOf, refOf);
  const right = mergeSortRecorded(items.slice(mid), rec, keyOf, refOf);

  const out = [];
  const take = (item) => {
    out.push(item);
    rec.write(refOf(item));
  };
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    const cmp = compareKeys(keyOf(left[i]), keyOf(right[j]));
    rec.compare(refOf(left[i]), cmp, refOf(right[j]));
    if (cmp <= 0) take(left[i++]); // <= keeps it stable
    else take(right[j++]);
  }
  while (i < left.length) take(left[i++]);
  while (j < right.length) take(right[j++]);
  return out;
}
