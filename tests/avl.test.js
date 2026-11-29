// AVL tests. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { runContract } from "./contract.js";
import { Recorder } from "../js/model/recorder.js";
import { createTrack } from "../js/model/track.js";
import { sortedTracks, scrambledTracks, assertValidTree } from "./treeHelpers.js";

import { AVLTree } from "../js/structures/avl.js";
import { BST } from "../js/structures/bst.js";

runContract(AVLTree);

test("AVL: songs added in A–Z order stay balanced (the case that breaks a BST)", () => {
  const n = 100;
  const avl = new AVLTree().load(sortedTracks(n));
  const bst = new BST().load(sortedTracks(n));
  assertValidTree(avl, { balanced: true });
  assert.equal(bst.height, n);
  assert.ok(avl.height <= 8, `AVL height should be ~log n, got ${avl.height}`); // 1.44·log2(102) ≈ 9.6; exact for sorted input is 7

  const last = sortedTracks(n).at(-1).key;
  const rAvl = new Recorder();
  const rBst = new Recorder();
  avl.search(last, rAvl);
  bst.search(last, rBst);
  assert.equal(rBst.steps, n);
  assert.ok(rAvl.steps <= 8, `AVL search took ${rAvl.steps} steps`);
});

test("AVL: stays balanced through scrambled inserts and lots of deletes", () => {
  const tracks = scrambledTracks(200);
  const avl = new AVLTree().load(tracks);
  assertValidTree(avl, { balanced: true });
  for (let i = 0; i < tracks.length; i += 2) {
    assert.equal(avl.remove(tracks[i].key), tracks[i]);
    assertValidTree(avl, { balanced: true });
  }
  for (let i = 1; i < tracks.length; i += 2) assert.equal(avl.search(tracks[i].key), tracks[i]);
});

test("AVL: deleting from sorted input (all deletes on one side) keeps it balanced", () => {
  const tracks = sortedTracks(64);
  const avl = new AVLTree().load(tracks);
  for (let i = 0; i < 40; i++) {
    avl.remove(tracks[i].key);
    assertValidTree(avl, { balanced: true });
  }
});

test("AVL: each of the four cases fires and is recorded", () => {
  const t = (title) => createTrack({ title, artist: "x" });
  const cases = {
    "Right-Right": ["A", "B", "C"],
    "Left-Left": ["C", "B", "A"],
    "Left-Right": ["C", "A", "B"],
    "Right-Left": ["A", "C", "B"],
  };
  for (const [name, titles] of Object.entries(cases)) {
    const avl = new AVLTree();
    const rec = new Recorder();
    for (const title of titles) avl.append(t(title), rec);
    assert.ok(rec.events.some((e) => e.type === "note" && e.text.startsWith(name)), `${name} not recorded`);
    assert.ok(rec.events.some((e) => e.type === "rotate"), `${name}: no rotate event`);
    assert.equal(avl.snapshot().nodes[0].track.title, "B", `${name}: B should end up as the root`);
    assertValidTree(avl, { balanced: true });
  }
});

test("AVL: big sorted playlist doesn't blow the call stack (unlike a skewed BST)", () => {
  const avl = new AVLTree().load(sortedTracks(10000));
  assert.ok(avl.height <= 20, `height ${avl.height}`);
});
