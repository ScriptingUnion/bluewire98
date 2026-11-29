import { compareKeys } from "../model/track.js";
import { NULL_RECORDER } from "../model/recorder.js";
import { mergeSortRecorded } from "./sortUtil.js";

const INITIAL_CAPACITY = 8;
const MAX_LOAD = 0.75;

let nextEntryId = 1;

class Entry {
  constructor(track) {
    this.id = `e${nextEntryId++}`;
    this.track = track;
    this.next = null;
  }
}

export class HashMap {
  static label = "Hash Map";
  static ordered = false;
  static complexity = Object.freeze({
    search: {
        bigO: "O(1) average",
        why: "The hash says which bucket the song is in, so you only check the few songs in that one bucket. Worst case O(n) if every song collides into the same bucket.",
    },
    append: {
        bigO: "O(1) average",
        why: "Hash to the bucket and insert at the front of its chain: no walking. Occasionally the table doubles and rehashes every song, which averages out to constant.",
    },
    removeFirst: {
        bigO: "n/a",
        why: "A hash map scatters songs by hash, so it doesn't know which song is first in the playlist.",
    },
    removeLast: {
        bigO: "n/a",
        why: "A hash map scatters songs by hash, so it doesn't know which song is last in the playlist.",
    },
    remove: {
        bigO: "O(1) average",
        why: "Hash to the bucket, then unlink the song from a short chain. Same worst case as search.",
    },
    inOrder: {
        bigO: "O(n log n)",
        why: "Buckets are ordered by hash, not A–Z, so every song has to be collected and merge-sorted.",
    },
})

  constructor() {
    this.buckets = new Array(INITIAL_CAPACITY).fill(null);
    this._size = 0;
  }

  get size() { return this._size; }

  load(tracks) {
        for (const t of tracks) this.append(t, NULL_RECORDER); 
        return this; 
    }

  #indexFor(key, capacity) { 
        let h = 0;
        for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
        return h % capacity;
    }

  append(track, rec = NULL_RECORDER) { 
        if ((this._size + 1) / this.buckets.length > MAX_LOAD) this.#resize(rec);
        const b = this.#indexFor(track.key, this.buckets.length);
        rec.hash(track.key, b);
        const entry = new Entry(track);
        rec.write(entry.id);
        entry.next = this.buckets[b];
        rec.link(entry.id, "next", entry.next?.id ?? null);
        this.buckets[b] = entry;
        rec.link("b" + b, "head", entry.id);
        this._size++;
   }
    search(key, rec = NULL_RECORDER) {
        const idx = this.#indexFor(key, this.buckets.length);
        rec.hash(key, idx);                                  // after computing idx, and pass idx
        let entry = this.buckets[idx];
        while (entry !== null) {
            rec.visit(entry.id);
            const cmp = compareKeys(key, entry.track.key);     // fresh comparison for THIS entry
            rec.compare(entry.id, cmp);
            if (cmp === 0) {
                rec.found(entry.id);
                return entry.track;
            }
            entry = entry.next;
        }
        rec.notFound();
        return null;
    }


  remove(key, rec = NULL_RECORDER) { 
        const idx = this.#indexFor(key, this.buckets.length);
        rec.hash(key, idx);
        let prev = null;
        let entry = this.buckets[idx];
        while (entry !== null) {
            rec.visit(entry.id);
            const cmp = compareKeys(key, entry.track.key);     // fresh comparison for THIS entry
            rec.compare(entry.id, cmp);
            if (cmp === 0) {
                rec.found(entry.id);
                if (prev === null) {                  // first in bucket
                this.buckets[idx] = entry.next;
                rec.link("b" + idx, "head", entry.next?.id ?? null);
                } else {                              // middle or end
                prev.next = entry.next;
                rec.link(prev.id, "next", entry.next?.id ?? null);
                }
                this._size--;
                rec.removed(entry.id);
                return entry.track;
            }
            prev = entry;
            entry = entry.next;
        }
        rec.notFound();
        return null;
    }
  removeFirst(rec = NULL_RECORDER) { 
        rec.note("A hash map has no first or last song: it doesn't store playlist order.");
        return null; 
    }
  removeLast(rec = NULL_RECORDER) { 
        rec.note("A hash map has no first or last song: it doesn't store playlist order.");
        return null; 
    }
  
  inOrder(rec = NULL_RECORDER) {
    const entries = [];
    for (let b = 0; b < this.buckets.length; b++) {        // every bucket...
        let entry = this.buckets[b];
        while (entry !== null) {                             // ...every entry in its chain
        rec.visit(entry.id);
        entries.push(entry);
        entry = entry.next;
        }
    }
    const sorted = mergeSortRecorded(entries, rec, (e) => e.track.key, (e) => e.id);
    return sorted.map((e) => e.track);
    }
  snapshot() {
    const buckets = [];
    for (let b = 0; b < this.buckets.length; b++) {
        const chain = [];
        for (let e = this.buckets[b]; e !== null; e = e.next) {
        chain.push({ id: e.id, track: e.track });
        }
        buckets.push(chain);
    }
    return { kind: "hashMap", capacity: this.buckets.length, size: this._size, buckets };
    }
    #resize(rec = NULL_RECORDER) {
    const oldBuckets = this.buckets;
    const newCapacity = oldBuckets.length * 2;
    this.buckets = new Array(newCapacity).fill(null);

    for (let b = 0; b < oldBuckets.length; b++) {
        let entry = oldBuckets[b];
        while (entry !== null) {
        const next = entry.next;                               // SAVE next before rewiring!
        const nb = this.#indexFor(entry.track.key, newCapacity); // rehash with the NEW capacity
        entry.next = this.buckets[nb];                          // insert at front of new bucket
        this.buckets[nb] = entry;
        entry = next;                                           // continue down the OLD chain
        }
    }
    rec.grow(oldBuckets.length, newCapacity, this._size);
    }

}
