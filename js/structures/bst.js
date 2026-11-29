// Binary Search Tree, sorted by track.key. Its unbalanced ON PURPOSE: if you add songs
// in A–Z order every new one goes right, and it basically turns into a linked list
// (height n, search is O(n)). Thats the demo.
//
// Set up so the AVL tree can reuse all of this. Every recursive insert/remove ends a node with
//     updateHeight(node);  return this.rebalance(node, rec);
// In here rebalance() does nothing. AVLTree extends BST and only overrides rebalance().
// Note: it cant be a #private method, JS doesnt let subclasses override those
// (in Java I'd just make it protected).
//
// Duplicates (same song twice) go to the RIGHT. search/remove find the one closest to the root.

import { compareKeys } from "../model/track.js";
import { NULL_RECORDER } from "../model/recorder.js";

let nextTreeNodeId = 1;

export class TreeNode {
  constructor(track) {
    this.id = `b${nextTreeNodeId++}`;
    this.track = track;
    this.left = null;
    this.right = null;
    this.height = 1; // leaf = height 1, null = height 0
  }
}

/** Height of a subtree (null counts as 0). Exported so avl.js can use it. */
export function height(node) {
  return node === null ? 0 : node.height;
}

/** Recalculates a node's height from its two kids. Also used by avl.js. */
export function updateHeight(node) {
  node.height = 1 + Math.max(height(node.left), height(node.right));
}

// ref for the tree's root pointer when we record a link
const TREE = "tree";

export class BST {
  static label = "Binary Search Tree";
  static ordered = false; // sorted by title not playlist order, so theres no first/last song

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

  /** Tree height, this is the number that blows up in the A–Z demo. */
  get height() {
    return height(this.root);
  }

  load(tracks) {
    for (const t of tracks) this.append(t, NULL_RECORDER);
    return this;
  }

  // the AVL hook
  /** Runs on every node on the way back up after an insert/remove. Does nothing for a plain BST. */
  rebalance(node, rec) {
    return node;
  }

  // search (just a loop, search doesnt change the tree so no recursion needed)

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

  // insert
  append(track, rec = NULL_RECORDER) {
    this.#setRoot(this.#insert(this.root, track, rec), rec);
    this._size++;
  }

  /** Inserts into the subtree at node and returns the subtree's root (could be a new one after AVL rotates). */
  #insert(node, track, rec) {
    if (node === null) {
      const fresh = new TreeNode(track);
      rec.write(fresh.id);
      return fresh; // whoever called this attaches it to their left/right
    }
    rec.visit(node.id);
    const cmp = compareKeys(track.key, node.track.key);
    rec.compare(node.id, cmp);
    if (cmp < 0) this.#setChild(node, "left", this.#insert(node.left, track, rec), rec);
    else this.#setChild(node, "right", this.#insert(node.right, track, rec), rec); // equal goes right too

    updateHeight(node);
    return this.rebalance(node, rec);
  }

  // remove
  remove(key, rec = NULL_RECORDER) {
    const out = { track: null }; // the recursion puts the removed song in here so we can return it
    this.#setRoot(this.#remove(this.root, key, rec, out), rec);
    if (out.track === null) {
      rec.notFound();
      return null;
    }
    this._size--;
    return out.track;
  }

  /** Removes key from the subtree at node, returns that subtree's root (might be different now). */
  #remove(node, key, rec, out) {
    if (node === null) return null; // fell off the tree, so its not in here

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

      // Case 1 and 2: no kids or one kid. Just hand the kid (or null) back up,
      // the parent points at it instead and this node is gone. (#setChild records that link)
      if (node.left === null || node.right === null) {
        rec.removed(node.id);
        return node.left ?? node.right;
      }

      // Case 3: two kids. Find the in-order successor (go right once, then left as far as possible),
      // copy its song into this node, then delete the successor instead.
      // The successor never has a left kid, so deleting it is always case 1 or 2.
      rec.note("Two children: replace with the in-order successor (smallest song in the right subtree).");
      let succ = node.right;
      rec.visit(succ.id);
      while (succ.left !== null) {
        succ = succ.left;
        rec.visit(succ.id);
      }
      node.track = succ.track;
      rec.write(node.id); // successor's song moves up into this spot
      this.#setChild(node, "right", this.#removeMin(node.right, rec), rec);
    }

    updateHeight(node);
    return this.rebalance(node, rec);
  }

  /** Removes the leftmost node in this subtree (thats the successor), returns the new subtree root. */
  #removeMin(node, rec) {
    if (node.left === null) {
      rec.removed(node.id);
      return node.right;
    }
    this.#setChild(node, "left", this.#removeMin(node.left, rec), rec);
    updateHeight(node);
    return this.rebalance(node, rec);
  }

  // pointer helpers. only records a link if the pointer actually changed,
  // otherwise every level of the recursion would add fake steps on the way back up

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

  // removeFirst / removeLast dont really make sense for a BST

  removeFirst(rec = NULL_RECORDER) {
    rec.note("A BST is sorted by title, not playlist order — it has no first song.");
    return null;
  }

  removeLast(rec = NULL_RECORDER) {
    rec.note("A BST is sorted by title, not playlist order — it has no last song.");
    return null;
  }

  // A–Z, this is where the BST wins. Its already sorted so it just reads left, node, right

  inOrder(rec = NULL_RECORDER) {
    const out = [];
    const walk = (node) => {
      if (node === null) return;
      walk(node.left);
      rec.visit(node.id);
      out.push(node.track);
      rec.write(node.id); // 1 step per song output, same as how merge sort counts its writes
      walk(node.right);
    };
    walk(this.root);
    return out;
  }

  // renderer
  snapshot() {
    const nodes = []; // pre-order, root first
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
