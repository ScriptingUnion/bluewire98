// Helper functions for the BST and AVL tests (this file isnt a test itself).
import assert from "node:assert/strict";
import { createTrack, compareKeys } from "../js/model/track.js";

/** Makes n fake songs already in A–Z order. */
export function sortedTracks(n) {
  return Array.from({ length: n }, (_, i) =>
    createTrack({ title: `Song ${String(i).padStart(5, "0")}`, artist: "Test" }),
  );
}

/** Makes n fake songs in a scrambled order (same scramble every time). */
export function scrambledTracks(n) {
  const t = sortedTracks(n);
  const out = [];
  for (let i = 0; i < n; i++) out.push(t[(i * 7919) % n]); // 7919 is prime → visits every index once
  return out;
}

/**
 * Goes through the whole tree and checks: BST order is right, stored heights are right, size is right.
 * With { balanced: true } it also checks the AVL rule (sides differ by at most 1) at every node.
 * Returns the real height.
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
