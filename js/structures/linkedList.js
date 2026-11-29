// Doubly linked list. This was the first structure, so its the template the other ones follow.
// Every structure has the same methods (kind of like they all implement one Java interface),
// thats how the app can call the exact same thing on all 5 at once:
//
//   static label, static ordered, static complexity
//   load(tracks)            builds it from a whole playlist, doesnt record anything
//   get size()
//   search(key, rec)        -> the track, or null
//   append(track, rec)
//   removeFirst(rec)        -> track or null   (only structures that keep playlist order)
//   removeLast(rec)         -> track or null   (same)
//   remove(key, rec)        -> track or null   removes the FIRST match
//   inOrder(rec)            -> songs A–Z, doesnt change the structure
//   snapshot()              -> plain data so the website can draw it
//
// The same song can be in a playlist twice, so duplicates are allowed.
// Rule I followed: no built-ins that secretly do work (indexOf, splice, sort, Map, Set...)
// inside the structures. Otherwise one "step" could really be 100 hidden steps.

import { compareKeys } from "../model/track.js";
import { NULL_RECORDER } from "../model/recorder.js";
import { mergeSortRecorded } from "./sortUtil.js";

let nextNodeId = 1;

class Node {
  constructor(track) {
    this.id = `n${nextNodeId++}`; // id so the animation can keep track of which box is which node
    this.track = track;
    this.prev = null;
    this.next = null;
  }
}

// ref for the list's own head/tail pointers when we record a link
const LIST = "list";

export class DoublyLinkedList {
  static label = "Doubly Linked List";
  static ordered = true; // keeps playlist order, so first/last actually mean something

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

  // search
  search(key, rec = NULL_RECORDER) {
    const node = this.#find(key, rec);
    return node ? node.track : null;
  }

  /** Walks from the head one node at a time. search() and remove() both use this. */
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

  // add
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

  // remove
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

  /** O(1): the nodes before and after just skip over this one. All 3 removes end up here. */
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

  // A–Z
  inOrder(rec = NULL_RECORDER) {
    const nodes = [];
    for (let cur = this.head; cur !== null; cur = cur.next) {
      rec.visit(cur.id);
      nodes.push(cur);
    }
    const sorted = mergeSortRecorded(nodes, rec, (n) => n.track.key, (n) => n.id);
    return sorted.map((n) => n.track);
  }

  // renderer
  snapshot() {
    const nodes = [];
    for (let cur = this.head; cur !== null; cur = cur.next) {
      nodes.push({ id: cur.id, track: cur.track, prevId: cur.prev?.id ?? null, nextId: cur.next?.id ?? null });
    }
    return {
      kind: "linkedList",
      headId: this.head?.id ?? null,
      tailId: this.tail?.id ?? null,
      nodes, // in list order, head first
    };
  }
}
