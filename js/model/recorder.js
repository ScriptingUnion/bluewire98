// Recorder: structures log what they do; the renderer replays the log later.
// Structures never touch the DOM or animation code.
//
// THE STEP RULE (state this in the report):
//   One step = one comparison, one element shifted, one hash computed,
//   one pointer rewired, or one element written.
//   Moving to / looking at an element (`visit`) is free — it exists only so the
//   animation knows where the "cursor" is. So a linear search that finds the
//   song at position k costs exactly k steps.
//
// `ref` is opaque to the recorder: it is whatever that structure's renderer needs
// to locate the thing (array index, node id, "list" for head/tail pointers, ...).

export const COST = Object.freeze({
  visit: 0,
  compare: 1,
  shift: 1,
  hash: 1,
  link: 1,
  write: 1,
  grow: null, // cost = number of elements copied, passed in
  found: 0,
  notFound: 0,
  removed: 0,
  rotate: 0, // annotation: the link events that follow are the actual pointer changes
  note: 0,
});

export class Recorder {
  constructor() {
    this.events = [];
    this.steps = 0;
  }

  #push(type, data, cost) {
    this.steps += cost;
    // `total` = running step count after this event, so the renderer's counter just reads it.
    this.events.push({ type, ...data, cost, total: this.steps });
  }

  /** Cursor moves to an element / follows a pointer. Free. */
  visit(ref) { this.#push("visit", { ref }, COST.visit); }

  /** Compared the target against the element at `ref`. result: -1 | 0 | 1. `otherRef` for element-vs-element (sorting). */
  compare(ref, result, otherRef = null) { this.#push("compare", { ref, result, otherRef }, COST.compare); }

  /** Array element moved from index `from` to index `to`. */
  shift(from, to) { this.#push("shift", { from, to }, COST.shift); }

  /** Hashed `key` and it landed in `bucket`. */
  hash(key, bucket) { this.#push("hash", { key, bucket }, COST.hash); }

  /** Pointer `field` on `ref` now points at `target` (null for none). */
  link(ref, field, target) { this.#push("link", { ref, field, target }, COST.link); }

  /** Wrote / created an element at `ref`. */
  write(ref) { this.#push("write", { ref }, COST.write); }

  /** Backing storage resized; `copied` elements had to be moved. */
  grow(oldCapacity, newCapacity, copied) {
    this.#push("grow", { oldCapacity, newCapacity, copied }, copied);
  }

  /** Annotations for the animation. Free. */
  found(ref) { this.#push("found", { ref }, COST.found); }
  notFound() { this.#push("notFound", {}, COST.notFound); }
  removed(ref) { this.#push("removed", { ref }, COST.removed); }
  /** AVL rotation about `ref` ("left" | "right"). Free: its link events carry the cost. */
  rotate(ref, direction) { this.#push("rotate", { ref, direction }, COST.rotate); }
  note(text) { this.#push("note", { text }, COST.note); }
}

/** Use when building a structure from a whole playlist: same API, records nothing. */
class NullRecorder {
  get events() { return []; }
  get steps() { return 0; }
  visit() {} compare() {} shift() {} hash() {} link() {} write() {}
  grow() {} found() {} notFound() {} removed() {} rotate() {} note() {}
}
export const NULL_RECORDER = Object.freeze(new NullRecorder());
