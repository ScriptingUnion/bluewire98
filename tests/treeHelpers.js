// Shared helpers for BST and AVL tests (not a test file itself).
import assert from "node:assert/strict";
import { createTrack, compareKeys } from "../js/model/track.js";

/** n songs whose keys are already in A–Z order. */
export function sortedTracks(n) {
  return Array.from({ length: n }, (_, i) =>
    createTrack({ title: `Song ${String(i).padStart(5, "0")}`, artist: "Test" }),
  );
}

/** n songs in a scrambled (deterministic) order. */
export function scrambledTracks(n) {
  const t = sortedTracks(n);
  const out = [];
  for (let i = 0; i < n; i++) out.push(t[(i * 7919) % n]); // 7919 is prime → visits every index once
  return out;
}

/**
 * Walk the snapshot and check BST ordering, stored heights and size.
 * With { balanced: true } also checks the AVL rule at every node.
 * Returns the true height.
 */
export function assertValidTree(tree, { balanced = false } = {}) {
  const { nodes, rootId, size } = tree.snapshot();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  assert.equal(nodes.length, size, "snapshot node count != size");
  const check = (id, lo, hi) => {
    if (id === null) return 0;
    const n = byId.get(id);
    if (lo !== null) assert.ok(compareKeys(n.track.key, lo) >= 0, `${n.track.title} is left of something smaller`);
    if (hi !== null) assert.ok(compareKeys(n.track.key, hi) < 0, `${n.track.title} is right of something bigger`);
    const hl = check(n.leftId, lo, n.track.key);
    const hr = check(n.rightId, n.track.key, hi);
    assert.equal(n.height, 1 + Math.max(hl, hr), `stale height on ${n.track.title}`);
    if (balanced) assert.ok(Math.abs(hl - hr) <= 1, `${n.track.title} is out of balance (${hl} vs ${hr})`);
    return n.height;
  };
  return check(rootId, null, null);
}
