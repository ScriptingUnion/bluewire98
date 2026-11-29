// AVL tree: a BST that rebalances itself. Everything (search, insert, the three delete
// cases, in-order) is inherited from BST — this class only overrides the rebalance()
// hook, which BST calls on every node on the way back up from an insert or remove.
//
// Balance factor = height(left) - height(right). AVL keeps it in {-1, 0, 1} at every
// node, which caps the height at ~1.44 log2(n): search stays O(log n) even when songs
// arrive in A–Z order (the input that turns a plain BST into a linked list).

import { BST, height, updateHeight } from "./bst.js";
import { NULL_RECORDER } from "../model/recorder.js";

const balanceOf = (node) => height(node.left) - height(node.right);

export class AVLTree extends BST {
  static label = "AVL Tree";
  // `ordered = false` is inherited from BST.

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
   * The hook. `node`'s height is already up to date (BST calls updateHeight first).
   * Returns the subtree's new root — the parent re-points at it, and BST records that link.
   */
  rebalance(node, rec = NULL_RECORDER) {
    const bf = balanceOf(node);

    if (bf > 1) {
      // Left side too tall.
      if (balanceOf(node.left) < 0) {
        // LR case: left child leans right. Rotate it left first, turning LR into LL.
        rec.note(`Left-Right case at "${node.track.title}"`);
        node.left = this.#rotateLeft(node.left, rec);
        rec.link(node.id, "left", node.left.id);
      } else {
        rec.note(`Left-Left case at "${node.track.title}"`);
      }
      return this.#rotateRight(node, rec);
    }

    if (bf < -1) {
      // Right side too tall. Mirror image of the above.
      if (balanceOf(node.right) > 0) {
        // RL case: right child leans left. Rotate it right first, turning RL into RR.
        rec.note(`Right-Left case at "${node.track.title}"`);
        node.right = this.#rotateRight(node.right, rec);
        rec.link(node.id, "right", node.right.id);
      } else {
        rec.note(`Right-Right case at "${node.track.title}"`);
      }
      return this.#rotateLeft(node, rec);
    }

    return node; // already balanced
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
    updateHeight(y); // y is now below x, so fix y first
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
