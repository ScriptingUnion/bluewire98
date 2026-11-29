// Run with:  npm test   (or: node --test tests/*.test.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { runContract } from "./contract.js";
import { Recorder } from "../js/model/recorder.js";
import { sampleTracks, songA } from "./fixtures.js";

import { DoublyLinkedList } from "../js/structures/linkedList.js";
import { ArrayList } from "../js/structures/arrayList.js";
import { HashMap } from "../js/structures/hashMap.js";
// import { BST } from "../js/structures/bst.js";

runContract(DoublyLinkedList);
runContract(ArrayList);
runContract(HashMap);
// runContract(BST);

// linked list specific tests: checking the step counts actually match the Big-O

test("DLL: finding the k-th song costs exactly k steps", () => {
  const tracks = sampleTracks();
  const list = new DoublyLinkedList().load(tracks);
  tracks.forEach((t, i) => {
    const rec = new Recorder();
    list.search(t.key, rec);
    assert.equal(rec.steps, i + 1, `song #${i + 1}`);
  });
});

test("DLL: append and removeFirst/Last cost the same no matter how long the list is", () => {
  const small = new DoublyLinkedList().load(sampleTracks().slice(0, 2));
  const big = new DoublyLinkedList().load([...sampleTracks(), ...sampleTracks(), ...sampleTracks()]);
  for (const op of ["append", "removeFirst", "removeLast"]) {
    const r1 = new Recorder();
    const r2 = new Recorder();
    if (op === "append") { small.append(songA, r1); big.append(songA, r2); }
    else { small[op](r1); big[op](r2); }
    assert.equal(r1.steps, r2.steps, `${op} should be O(1)`);
  }
});

test("DLL: prev/next pointers stay consistent after mixed operations", () => {
  const tracks = sampleTracks();
  const list = new DoublyLinkedList().load(tracks);
  list.remove(tracks[3].key);
  list.removeFirst();
  list.append(songA);
  list.removeLast();
  const { nodes, headId, tailId } = list.snapshot();
  assert.equal(nodes.length, list.size);
  assert.equal(headId, nodes[0].id);
  assert.equal(tailId, nodes.at(-1).id);
  nodes.forEach((n, i) => {
    assert.equal(n.prevId, i > 0 ? nodes[i - 1].id : null);
    assert.equal(n.nextId, i < nodes.length - 1 ? nodes[i + 1].id : null);
  });
});

test("ArrayList: removeFirst grows with n, removeLast doesn't", () => {
  const small = new ArrayList().load(sampleTracks().slice(0, 2));
  const big = new ArrayList().load([...sampleTracks(), ...sampleTracks()]);
  const [a, b, c, d] = [new Recorder(), new Recorder(), new Recorder(), new Recorder()];
  small.removeFirst(a); big.removeFirst(b);
  small.removeLast(c);  big.removeLast(d);
  assert.ok(b.steps > a.steps, "removeFirst should cost more on a longer array");
  assert.equal(c.steps, d.steps, "removeLast should cost the same at any size");
});
