// Tests that EVERY structure has to pass (basically checking they all follow the same "interface").
// To test a new structure just call runContract(YourClass), no need to rewrite these each time.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Recorder } from "../js/model/recorder.js";
import { compareKeys } from "../js/model/track.js";
import { sampleTracks, songA, songB } from "./fixtures.js";

const OPS = ["search", "append", "removeFirst", "removeLast", "remove", "inOrder"];

export function runContract(S) {
  const name = S.label ?? S.name;
  const fresh = () => new S().load(sampleTracks());

  test(`${name}: declares label, ordered flag and complexity for every op`, () => {
    assert.equal(typeof S.label, "string");
    assert.equal(typeof S.ordered, "boolean");
    for (const op of OPS) {
      assert.ok(S.complexity?.[op], `missing complexity.${op}`);
      assert.equal(typeof S.complexity[op].bigO, "string");
      assert.ok(S.complexity[op].why.length > 10, `complexity.${op}.why is too short`);
    }
  });

  test(`${name}: empty structure behaves`, () => {
    const s = new S();
    assert.equal(s.size, 0);
    assert.equal(s.search(songA.key), null);
    assert.equal(s.remove(songA.key), null);
    assert.deepEqual(s.inOrder(), []);
    assert.equal(s.removeFirst(), null);
    assert.equal(s.removeLast(), null);
    assert.equal(s.size, 0);
  });

  test(`${name}: load + search finds every track`, () => {
    const tracks = sampleTracks();
    const s = new S().load(tracks);
    assert.equal(s.size, tracks.length);
    for (const t of tracks) assert.equal(s.search(t.key), t);
    assert.equal(s.search("not a song|nobody"), null);
  });

  test(`${name}: append then search`, () => {
    const s = fresh();
    const before = s.size;
    s.append(songA);
    assert.equal(s.size, before + 1);
    assert.equal(s.search(songA.key), songA);
  });

  test(`${name}: remove by key`, () => {
    const tracks = sampleTracks();
    const s = new S().load(tracks);
    const target = tracks[2];
    assert.equal(s.remove(target.key), target);
    assert.equal(s.size, tracks.length - 1);
    assert.equal(s.search(target.key), null);
    assert.equal(s.remove(target.key), null, "removing twice should find nothing");
    for (const t of tracks) if (t !== target) assert.equal(s.search(t.key), t, `lost ${t.title}`);
  });

  test(`${name}: remove every track, in a scrambled order`, () => {
    const tracks = sampleTracks();
    const s = new S().load(tracks);
    const order = [3, 0, 5, 1, 4, 2, 6, 7].filter((i) => i < tracks.length);
    for (const i of order) assert.equal(s.remove(tracks[i].key), tracks[i]);
    assert.equal(s.size, 0);
    assert.deepEqual(s.inOrder(), []);
  });

  test(`${name}: duplicates are kept and removed one at a time`, () => {
    const s = new S().load([songA, songB, songA]);
    assert.equal(s.size, 3);
    assert.equal(s.remove(songA.key), songA);
    assert.equal(s.size, 2);
    assert.equal(s.search(songA.key), songA, "second copy should still be there");
  });

  test(`${name}: inOrder is A–Z and does not change the structure`, () => {
    const tracks = sampleTracks();
    const s = new S().load(tracks);
    const sorted = s.inOrder();
    assert.equal(sorted.length, tracks.length);
    for (let i = 1; i < sorted.length; i++) {
      assert.ok(compareKeys(sorted[i - 1].key, sorted[i].key) <= 0, "not sorted");
    }
    assert.equal(s.size, tracks.length);
    for (const t of tracks) assert.equal(s.search(t.key), t);
  });

  if (S.ordered) {
    test(`${name}: removeFirst / removeLast follow playlist order`, () => {
      const tracks = sampleTracks();
      const s = new S().load(tracks);
      assert.equal(s.removeFirst(), tracks[0]);
      assert.equal(s.removeLast(), tracks[tracks.length - 1]);
      assert.equal(s.size, tracks.length - 2);
      assert.equal(s.removeFirst(), tracks[1]);
    });
  } else {
    test(`${name}: unordered structure refuses removeFirst / removeLast`, () => {
      const s = fresh();
      const before = s.size;
      const rec = new Recorder();
      assert.equal(s.removeFirst(rec), null);
      assert.equal(s.removeLast(rec), null);
      assert.equal(s.size, before);
      assert.ok(rec.events.some((e) => e.type === "note"), "should leave a note explaining why");
    });
  }

  test(`${name}: recorder totals are consistent`, () => {
    const s = fresh();
    const rec = new Recorder();
    s.search(sampleTracks()[3].key, rec);
    s.append(songA, rec);
    s.remove(songA.key, rec);
    s.inOrder(rec);
    let sum = 0;
    for (const e of rec.events) {
      sum += e.cost;
      assert.equal(e.total, sum, `bad running total at ${e.type}`);
    }
    assert.equal(rec.steps, sum);
    assert.ok(rec.steps > 0);
  });

  test(`${name}: snapshot() returns plain data with a kind`, () => {
    const snap = fresh().snapshot();
    assert.equal(typeof snap.kind, "string");
    assert.doesNotThrow(() => JSON.stringify(snap));
  });
}
