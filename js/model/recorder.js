// Recorder = the "notebook" that gets passed into every structure method.
// The structures just write down what they did (compared this, shifted that, etc).
// Later the website reads the notebook top to bottom and animates it.
// The structures themselves never touch any animation code, which keeps them clean.
//
// HOW STEPS ARE COUNTED (this goes in the report too):
//   1 step = one comparison, one element shifted, one hash computed,
//   one pointer changed, or one element written.
//   Just moving to an element (visit) is free. Its only there so the animation knows
//   where to put the highlight. That way finding the 5th song in a list = exactly 5 steps.
//
// `ref` is whatever the drawing code needs to find the thing on screen
// (array index, node id, "list" for the head/tail pointers, etc).
// The recorder doesnt care what it is.

export const COST = Object.freeze({
  visit: 0,
  compare: 1,
  shift: 1,
  hash: 1,
  link: 1,
  write: 1,
  grow: null, // cost depends on how many elements got copied, so its passed in
  found: 0,
  notFound: 0,
  removed: 0,
  rotate: 0, // just a label, the link events right after it are the real pointer changes (and those cost)
  note: 0,
});

export class Recorder {
  constructor() {
    this.events = [];
    this.steps = 0;
  }

  #push(type, data, cost) {
    this.steps += cost;
    // total = step count so far, so the counter on screen can just read it off each event
    this.events.push({ type, ...data, cost, total: this.steps });
  }

  /** Moved to an element / followed a pointer. Free, its just for the highlight. */
  visit(ref) { this.#push("visit", { ref }, COST.visit); }

  /** Compared against the element at ref. result is -1, 0 or 1 (same as compareKeys). otherRef is for sorting, where two elements get compared. */
  compare(ref, result, otherRef = null) { this.#push("compare", { ref, result, otherRef }, COST.compare); }

  /** Array element moved from index `from` to index `to`. */
  shift(from, to) { this.#push("shift", { from, to }, COST.shift); }

  /** Hashed `key` and it landed in `bucket`. */
  hash(key, bucket) { this.#push("hash", { key, bucket }, COST.hash); }

  /** Pointer `field` on `ref` now points at `target` (null for none). */
  link(ref, field, target) { this.#push("link", { ref, field, target }, COST.link); }

  /** Wrote / created an element at `ref`. */
  write(ref) { this.#push("write", { ref }, COST.write); }

  /** The array (or bucket table) got full and doubled. copied = how many elements had to move over. */
  grow(oldCapacity, newCapacity, copied) {
    this.#push("grow", { oldCapacity, newCapacity, copied }, copied);
  }

  /** These are just labels for the animation, no cost. */
  found(ref) { this.#push("found", { ref }, COST.found); }
  notFound() { this.#push("notFound", {}, COST.notFound); }
  removed(ref) { this.#push("removed", { ref }, COST.removed); }
  /** AVL rotation at ref, "left" or "right". Free, the link events it causes are what cost. */
  rotate(ref, direction) { this.#push("rotate", { ref, direction }, COST.rotate); }
  note(text) { this.#push("note", { text }, COST.note); }
}

/** Fake notebook with the same methods that just ignores everything.
 * Used when loading a whole playlist, so we dont record 1000 inserts nobody watches. */
class NullRecorder {
  get events() { return []; }
  get steps() { return 0; }
  visit() {} compare() {} shift() {} hash() {} link() {} write() {}
  grow() {} found() {} notFound() {} removed() {} rotate() {} note() {}
}
export const NULL_RECORDER = Object.freeze(new NullRecorder());
