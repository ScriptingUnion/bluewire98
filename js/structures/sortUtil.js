// Merge sort that records its steps. The array, linked list and hash map dont keep
// songs in A–Z order, so for "A–Z" they have to sort a copy, and they all use this.
// Counts every comparison AND every element written into the output. The BST counts
// 1 step per song it outputs too, so the A–Z numbers are fair between all of them.

import { compareKeys } from "../model/track.js";

/**
 * @param items   whatever youre sorting (indexes, nodes, entries...)
 * @param rec     the recorder
 * @param keyOf   how to get the song key out of an item (like a Java lambda)
 * @param refOf   how to get the ref the animation uses (index, node id...)
 * @returns a NEW sorted array, the original isnt touched. Stable (ties keep their order).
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
    if (cmp <= 0) take(left[i++]); // <= instead of < is what keeps it stable
    else take(right[j++]);
  }
  while (i < left.length) take(left[i++]);
  while (j < right.length) take(right[j++]);
  return out;
}
