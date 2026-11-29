// Doubly linked list — the PATTERN FILE. ArrayList, HashMap and BST follow the same shape:
//
//   static label, static ordered, static complexity
//   load(tracks)            bulk build, records nothing
//   get size()
//   search(key, rec)        -> track | null
//   append(track, rec)
//   removeFirst(rec)        -> track | null   (ordered structures only)
//   removeLast(rec)         -> track | null   (ordered structures only)
//   remove(key, rec)        -> track | null   removes the FIRST match
//   inOrder(rec)            -> tracks A–Z, structure unchanged
//   snapshot()              -> plain data for the renderer
//
// Duplicates (same song twice in a playlist) are allowed; size counts each copy.
// No built-ins that hide work (indexOf, splice, includes, sort, Map, Set) inside structures.

import { compareKeys } from "../model/track.js";
import { NULL_RECORDER } from "../model/recorder.js";
import { mergeSortRecorded } from "./sortUtil.js";

let nextNodeId = 1;

class Node {
  constructor(track) {
    this.id = `n${nextNodeId++}`; // stable id so the renderer can follow a node across operations
    this.track = track;
    this.prev = null;
    this.next = null;
  }
}

// Ref used for the list's own head/tail pointers in `link` events.
const LIST = "list";

export class DoublyLinkedList {
  static label = "Doubly Linked List";
  static ordered = true; // keeps playlist order, so removeFirst/removeLast make sense

  static complexity = Object.freeze({
    search: {
      bigO: "O(n)",
      why: "No indexes — you start at the head and follow next pointers until you hit the song.",
    },
    append: {
      bigO: "O(1)",
      why: "The tail pointer lets you hook the new node on directly: a fixed handful of pointer changes, no walking.",
    },
    removeFirst: {
      bigO: "O(1)",
      why: "Move head to head.next and unhook one node.",
    },
    removeLast: {
      bigO: "O(1)",
      why: "tail.prev becomes the new tail. A singly linked list can't do this — it would walk the whole list: O(n).",
    },
    remove: {
      bigO: "O(n)",
      why: "Finding the song is O(n); unlinking it once found is only O(1).",
    },
    inOrder: {
      bigO: "O(n log n)",
      why: "The list keeps playlist order, not A–Z, so it has to merge-sort a copy.",
    },
  });

  constructor() {
    this.head = null;
    this.tail = null;
    this._size = 0;
  }

  get size() {
    return this._size;
  }

  load(tracks) {
    for (const t of tracks) this.append(t, NULL_RECORDER);
    return this;
  }

  // ---- search ------------------------------------------------------------

  search(key, rec = NULL_RECORDER) {
    const node = this.#find(key, rec);
    return node ? node.track : null;
  }

  /** Linear walk from head. Shared by search() and remove(). */
  #find(key, rec) {
    let cur = this.head;
    while (cur !== null) {
      rec.visit(cur.id);
      const cmp = compareKeys(key, cur.track.key);
      rec.compare(cur.id, cmp);
      if (cmp === 0) {
        rec.found(cur.id);
        return cur;
      }
      cur = cur.next;
    }
    rec.notFound();
    return null;
  }

  // ---- add ---------------------------------------------------------------

  append(track, rec = NULL_RECORDER) {
    const node = new Node(track);
    rec.write(node.id);

    if (this.tail === null) {
      this.head = node;
      rec.link(LIST, "head", node.id);
    } else {
      node.prev = this.tail;
      rec.link(node.id, "prev", this.tail.id);
      this.tail.next = node;
      rec.link(this.tail.id, "next", node.id);
    }
    this.tail = node;
    rec.link(LIST, "tail", node.id);

    this._size++;
  }

  // ---- remove ------------------------------------------------------------

  removeFirst(rec = NULL_RECORDER) {
    if (this.head === null) {
      rec.notFound();
      return null;
    }
    rec.visit(this.head.id);
    return this.#unlink(this.head, rec);
  }

  removeLast(rec = NULL_RECORDER) {
    if (this.tail === null) {
      rec.notFound();
      return null;
    }
    rec.visit(this.tail.id);
    return this.#unlink(this.tail, rec);
  }

  remove(key, rec = NULL_RECORDER) {
    const node = this.#find(key, rec);
    return node ? this.#unlink(node, rec) : null;
  }

  /** O(1): rewire the neighbours around `node`. Every remove ends up here. */
  #unlink(node, rec) {
    const { prev, next } = node;

    if (prev !== null) {
      prev.next = next;
      rec.link(prev.id, "next", next?.id ?? null);
    } else {
      this.head = next;
      rec.link(LIST, "head", next?.id ?? null);
    }

    if (next !== null) {
      next.prev = prev;
      rec.link(next.id, "prev", prev?.id ?? null);
    } else {
      this.tail = prev;
      rec.link(LIST, "tail", prev?.id ?? null);
    }

    node.prev = null;
    node.next = null;
    this._size--;
    rec.removed(node.id);
    return node.track;
  }

  // ---- A–Z ---------------------------------------------------------------

  inOrder(rec = NULL_RECORDER) {
    const nodes = [];
    for (let cur = this.head; cur !== null; cur = cur.next) {
      rec.visit(cur.id);
      nodes.push(cur);
    }
    const sorted = mergeSortRecorded(nodes, rec, (n) => n.track.key, (n) => n.id);
    return sorted.map((n) => n.track);
  }

  // ---- renderer ----------------------------------------------------------

  snapshot() {
    const nodes = [];
    for (let cur = this.head; cur !== null; cur = cur.next) {
      nodes.push({ id: cur.id, track: cur.track, prevId: cur.prev?.id ?? null, nextId: cur.next?.id ?? null });
    }
    return {
      kind: "linkedList",
      headId: this.head?.id ?? null,
      tailId: this.tail?.id ?? null,
      nodes, // in list order
    };
  }
}
