// Binary Search Tree, keyed on track.key. Deliberately UNBALANCED: insert songs in
// A–Z order and it degrades into a linked list (height n, O(n) search).
//
// AVL-ready: every recursive insert/remove finishes a node with
//     updateHeight(node);  return this.rebalance(node, rec);
// Here rebalance() does nothing. AVLTree extends BST and overrides ONLY rebalance()
// to add rotations. It must stay a normal method — #private methods can't be overridden.
//
// Duplicates (same song twice) go RIGHT. search/remove hit the copy closest to the root.

import { compareKeys } from "../model/track.js";
import { NULL_RECORDER } from "../model/recorder.js";

let nextTreeNodeId = 1;

export class TreeNode {
  constructor(track) {
    this.id = `b${nextTreeNodeId++}`;
    this.track = track;
    this.left = null;
    this.right = null;
    this.height = 1; // a leaf has height 1; null has height 0
  }
}

/** Height of a subtree; null counts as 0. Exported for AVLTree. */
export function height(node) {
  return node === null ? 0 : node.height;
}

/** Recompute a node's height from its children. Exported for AVLTree. */
export function updateHeight(node) {
  node.height = 1 + Math.max(height(node.left), height(node.right));
}

// Ref used for the tree's own root pointer in `link` events.
const TREE = "tree";

export class BST {
  static label = "Binary Search Tree";
  static ordered = false; // sorted by title, not playlist order: no first/last song

  static complexity = Object.freeze({
    search: {
      bigO: "O(log n) average, O(n) worst",
      why: "Each comparison throws away half the tree — if it's bushy. Songs added in A–Z order make it a straight line, and search walks every node.",
    },
    append: {
      bigO: "O(log n) average, O(n) worst",
      why: "Walk down as if searching, then hang the new song where you fall off the tree. Same height problem as search.",
    },
    removeFirst: {
      bigO: "n/a",
      why: "A BST is ordered by title, not by playlist position, so there's no first or last song in the playlist sense.",
    },
    removeLast: {
      bigO: "n/a",
      why: "A BST is ordered by title, not by playlist position, so there's no first or last song in the playlist sense.",
    },
    remove: {
      bigO: "O(log n) average, O(n) worst",
      why: "Find it, then one of three cases: a leaf is cut off, a node with one child is skipped over, a node with two children is replaced by its in-order successor.",
    },
    inOrder: {
      bigO: "O(n)",
      why: "The tree is already sorted: left subtree, node, right subtree reads it A–Z with no sorting at all.",
    },
  });

  constructor() {
    this.root = null;
    this._size = 0;
  }

  get size() {
    return this._size;
  }

  /** Tree height — the number the skew demo shows. */
  get height() {
    return height(this.root);
  }

  load(tracks) {
    for (const t of tracks) this.append(t, NULL_RECORDER);
    return this;
  }

  // ---- the AVL hook ------------------------------------------------------

  /** Called on every node on the way back up from an insert/remove. BST: no-op. */
  rebalance(node, rec) {
    return node;
  }

  // ---- search (iterative: no restructuring, so no recursion needed) ------

  search(key, rec = NULL_RECORDER) {
    let node = this.root;
    while (node !== null) {
      rec.visit(node.id);
      const cmp = compareKeys(key, node.track.key);
      rec.compare(node.id, cmp);
      if (cmp === 0) {
        rec.found(node.id);
        return node.track;
      }
      node = cmp < 0 ? node.left : node.right;
    }
    rec.notFound();
    return null;
  }

  // ---- insert ------------------------------------------------------------

  append(track, rec = NULL_RECORDER) {
    this.#setRoot(this.#insert(this.root, track, rec), rec);
    this._size++;
  }

  /** Insert into the subtree at `node`; returns the subtree's (possibly new) root. */
  #insert(node, track, rec) {
    if (node === null) {
      const fresh = new TreeNode(track);
      rec.write(fresh.id);
      return fresh; // the caller hangs it on its left/right pointer
    }
    rec.visit(node.id);
    const cmp = compareKeys(track.key, node.track.key);
    rec.compare(node.id, cmp);
    if (cmp < 0) this.#setChild(node, "left", this.#insert(node.left, track, rec), rec);
    else this.#setChild(node, "right", this.#insert(node.right, track, rec), rec); // >= goes right

    updateHeight(node);
    return this.rebalance(node, rec);
  }

  // ---- remove ------------------------------------------------------------

  remove(key, rec = NULL_RECORDER) {
    const out = { track: null }; // the recursion drops the removed song in here
    this.#setRoot(this.#remove(this.root, key, rec, out), rec);
    if (out.track === null) {
      rec.notFound();
      return null;
    }
    this._size--;
    return out.track;
  }

  /** Remove `key` from the subtree at `node`; returns the subtree's (possibly new) root. */
  #remove(node, key, rec, out) {
    if (node === null) return null; // fell off the tree: not here

    rec.visit(node.id);
    const cmp = compareKeys(key, node.track.key);
    rec.compare(node.id, cmp);

    if (cmp < 0) {
      this.#setChild(node, "left", this.#remove(node.left, key, rec, out), rec);
    } else if (cmp > 0) {
      this.#setChild(node, "right", this.#remove(node.right, key, rec, out), rec);
    } else {
      rec.found(node.id);
      out.track = node.track;

      // Cases 1 & 2 — zero or one child: hand the child (or null) up to the parent,
      // which re-points at it. The parent's link is recorded by #setChild.
      if (node.left === null || node.right === null) {
        rec.removed(node.id);
        return node.left ?? node.right;
      }

      // Case 3 — two children: copy in the in-order successor (smallest in the right
      // subtree), then delete the successor, which has no left child (case 1 or 2).
      rec.note("Two children: replace with the in-order successor (smallest song in the right subtree).");
      let succ = node.right;
      rec.visit(succ.id);
      while (succ.left !== null) {
        succ = succ.left;
        rec.visit(succ.id);
      }
      node.track = succ.track;
      rec.write(node.id); // the successor's song moves up into this node
      this.#setChild(node, "right", this.#removeMin(node.right, rec), rec);
    }

    updateHeight(node);
    return this.rebalance(node, rec);
  }

  /** Remove the leftmost node of this subtree (the successor); returns the new subtree root. */
  #removeMin(node, rec) {
    if (node.left === null) {
      rec.removed(node.id);
      return node.right;
    }
    this.#setChild(node, "left", this.#removeMin(node.left, rec), rec);
    updateHeight(node);
    return this.rebalance(node, rec);
  }

  // ---- pointer helpers: only record a link when a pointer really changes ----

  #setChild(parent, side, child, rec) {
    if (parent[side] !== child) {
      parent[side] = child;
      rec.link(parent.id, side, child?.id ?? null);
    }
  }

  #setRoot(node, rec) {
    if (this.root !== node) {
      this.root = node;
      rec.link(TREE, "root", node?.id ?? null);
    }
  }

  // ---- removeFirst / removeLast: not meaningful for a BST -----------------

  removeFirst(rec = NULL_RECORDER) {
    rec.note("A BST is sorted by title, not playlist order — it has no first song.");
    return null;
  }

  removeLast(rec = NULL_RECORDER) {
    rec.note("A BST is sorted by title, not playlist order — it has no last song.");
    return null;
  }

  // ---- A–Z: the BST's party trick ----------------------------------------

  inOrder(rec = NULL_RECORDER) {
    const out = [];
    const walk = (node) => {
      if (node === null) return;
      walk(node.left);
      rec.visit(node.id);
      out.push(node.track);
      rec.write(node.id); // one step per song emitted, same rule as merge sort's writes
      walk(node.right);
    };
    walk(this.root);
    return out;
  }

  // ---- renderer ----------------------------------------------------------

  snapshot() {
    const nodes = []; // pre-order: root first
    const walk = (node, depth) => {
      if (node === null) return;
      nodes.push({
        id: node.id,
        track: node.track,
        leftId: node.left?.id ?? null,
        rightId: node.right?.id ?? null,
        height: node.height,
        depth,
      });
      walk(node.left, depth + 1);
      walk(node.right, depth + 1);
    };
    walk(this.root, 0);
    return { kind: "bst", rootId: this.root?.id ?? null, size: this._size, height: height(this.root), nodes };
  }
}
