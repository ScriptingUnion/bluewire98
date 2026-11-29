// BST tests. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { runContract } from "./contract.js";
import { Recorder } from "../js/model/recorder.js";
import { createTrack } from "../js/model/track.js";
import { sortedTracks, scrambledTracks, assertValidTree } from "./treeHelpers.js";
import { sampleTracks } from "./fixtures.js";

import { BST } from "../js/structures/bst.js";

runContract(BST);

test("BST: stays a valid BST through inserts and all three delete cases", () => {
  const tracks = scrambledTracks(60);
  const tree = new BST().load(tracks);
  assertValidTree(tree);
  for (let i = 0; i < tracks.length; i += 3) {
    assert.equal(tree.remove(tracks[i].key), tracks[i]);
    assertValidTree(tree);
  }
});

test("BST: songs added in A–Z order degrade it into a linked list", () => {
  const n = 100;
  const skewed = new BST().load(sortedTracks(n));
  const bushy = new BST().load(scrambledTracks(n));
  assert.equal(skewed.height, n, "sorted input should give height n");
  assert.ok(bushy.height < 20, `scrambled input should stay shallow, got ${bushy.height}`);

  const last = sortedTracks(n).at(-1).key;
  const r1 = new Recorder();
  const r2 = new Recorder();
  skewed.search(last, r1);
  bushy.search(last, r2);
  assert.equal(r1.steps, n, "skewed search for the last song walks every node");
  assert.ok(r2.steps < 20);
});

test("BST: inOrder costs exactly n steps (no sorting needed)", () => {
  const tree = new BST().load(sampleTracks());
  const rec = new Recorder();
  tree.inOrder(rec);
  assert.equal(rec.steps, tree.size);
});

test("BST: two-children delete pulls up the in-order successor", () => {
  const t = (title) => createTrack({ title, artist: "x" });
  const [m, e, r, p, z] = [t("M"), t("E"), t("R"), t("P"), t("Z")];
  const tree = new BST().load([m, e, r, p, z]); //   M  →  root has two children
  const rec = new Recorder();
  assert.equal(tree.remove(m.key, rec), m);
  const snap = tree.snapshot();
  assert.equal(snap.nodes[0].track, p, "successor P should take M's place");
  assert.ok(rec.events.some((ev) => ev.type === "note"));
  assertValidTree(tree);
});
