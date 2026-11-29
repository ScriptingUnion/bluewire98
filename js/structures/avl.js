// AVL tree = a BST that rebalances itself. Search, insert, the 3 delete cases and A–Z
// all come from BST (extends). The only thing this class changes is rebalance(),
// which BST calls on every node on the way back up after an insert or remove.
//
// Balance factor = height(left) - height(right). AVL keeps it at -1, 0 or 1 for every
// node, so the height can never get past about 1.44 * log2(n). Search stays O(log n)
// even when songs come in A–Z order, which is exactly what breaks the plain BST.

import { BST, height, updateHeight } from "./bst.js";
import { NULL_RECORDER } from "../model/recorder.js";

const balanceOf = (node) => height(node.left) - height(node.right);

export class AVLTree extends BST {
  static label = "AVL Tree";
  // ordered = false comes from BST already

  static complexity = Object.freeze({
    search: {
      bigO: "O(log n) guaranteed",
      why: "Rotations keep the two sides of every node within 1 level of each other, so the tree can never get taller than about 1.44·log₂ n.",
    },
    append: {
      bigO: "O(log n) guaranteed",
      why: "Walk down like a BST, then on the way back up fix any node that tipped out of balance with one or two rotations.",
    },
    removeFirst: {
      bigO: "n/a",
      why: "Like any BST, an AVL tree is sorted by title, not playlist position, so there's no first or last song.",
    },
    removeLast: {
      bigO: "n/a",
      why: "Like any BST, an AVL tree is sorted by title, not playlist position, so there's no first or last song.",
    },
    remove: {
      bigO: "O(log n) guaranteed",
      why: "The usual three BST delete cases, then rebalance every node on the way back up — a delete can trigger a rotation at each level.",
    },
    inOrder: {
      bigO: "O(n)",
      why: "Rotations never break BST order, so left → node → right still reads it A–Z with no sorting.",
    },
  });

  /**
   * This is the override. node's height is already updated by the time we get here (BST does it).
   * Returns whatever the subtree's root is now. The parent points at that, and BST records the link.
   */
  rebalance(node, rec = NULL_RECORDER) {
    const bf = balanceOf(node);

    if (bf > 1) {
      // left side is too tall
      if (balanceOf(node.left) < 0) {
        // LR case: left kid leans right. rotate the kid left first, now its just an LL case
        rec.note(`Left-Right case at "${node.track.title}"`);
        node.left = this.#rotateLeft(node.left, rec);
        rec.link(node.id, "left", node.left.id);
      } else {
        rec.note(`Left-Left case at "${node.track.title}"`);
      }
      return this.#rotateRight(node, rec);
    }

    if (bf < -1) {
      // right side is too tall, same thing but mirrored
      if (balanceOf(node.right) > 0) {
        // RL case: right kid leans left. rotate the kid right first, now its an RR case
        rec.note(`Right-Left case at "${node.track.title}"`);
        node.right = this.#rotateRight(node.right, rec);
        rec.link(node.id, "right", node.right.id);
      } else {
        rec.note(`Right-Right case at "${node.track.title}"`);
      }
      return this.#rotateLeft(node, rec);
    }

    return node; // already balanced, nothing to do
  }

  /**
   *        y                x
   *       / \              / \
   *      x   C    →       A   y
   *     / \                  / \
   *    A   B                B   C
   */
  #rotateRight(y, rec) {
    const x = y.left;
    const b = x.right;
    rec.rotate(y.id, "right");
    y.left = b;
    rec.link(y.id, "left", b?.id ?? null);
    x.right = y;
    rec.link(x.id, "right", y.id);
    updateHeight(y); // y is under x now, so y's height has to be fixed first
    updateHeight(x);
    return x;
  }

  /**
   *      x                    y
   *     / \                  / \
   *    A   y      →         x   C
   *       / \              / \
   *      B   C            A   B
   */
  #rotateLeft(x, rec) {
    const y = x.right;
    const b = y.left;
    rec.rotate(x.id, "left");
    x.right = b;
    rec.link(x.id, "right", b?.id ?? null);
    y.left = x;
    rec.link(y.id, "left", x.id);
    updateHeight(x);
    updateHeight(y);
    return y;
  }
}
