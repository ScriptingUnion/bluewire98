import { compareKeys } from "../model/track.js";
import { NULL_RECORDER } from "../model/recorder.js";
import { mergeSortRecorded } from "./sortUtil.js";


const CAPACITY = 4; //for visual of resizing

    export class ArrayList {

        static label = "ArrayList";
        static ordered = true;
        static complexity = Object.freeze({
        search: {
        bigO: "O(n)",
        why: "Indexes let you jump to a position, but you don't know the song's position, so you check slots one by one.",
        },
        append: {
        bigO: "O(1) amortized",
        why: "Usually just a write into the next free slot. When the array is full it doubles and copies everything, but that's rare enough to average out to constant.",
        },
        removeFirst: {
        bigO: "O(n)",
        why: "Every song after slot 0 has to shift one slot left to close the gap.",
        },
        removeLast: {
        bigO: "O(1)",
        why: "Nothing comes after the last slot, so nothing has to shift.",
        },
        remove: {
        bigO: "O(n)",
        why: "O(n) to find the song, plus O(n) shifts to close the gap.",
        },
        inOrder: {
        bigO: "O(n log n)",
        why: "The array keeps playlist order, so it has to merge-sort a copy of the indices.",
        },
    });

    load(tracks) {
        for (const t of tracks) this.append(t, NULL_RECORDER);
        return this;
    }

    constructor() {
        this.slots = new Array(CAPACITY).fill(null);   // .fill(null) so empty slots are null, not "holes"
        this._size = 0;
    }

    inOrder(rec = NULL_RECORDER) {
        const idx = [];
        for (let i = 0; i < this._size; i++) idx.push(i);
        const sorted = mergeSortRecorded(idx, rec, (i) => this.slots[i].key, (i) => i);
        return sorted.map((i) => this.slots[i]);
    }

    get size() {
        return this._size;
    }

    append(track, rec = NULL_RECORDER) {
        if (this._size === this.slots.length) this.#grow(rec);
        this.slots[this._size] = track;
        rec.write(this._size);          // "I wrote into slot 7"
        this._size++;
    }

    get(index){
        if(index < 0 || index >= this._size){
            throw new Error("Index out of bounds");
        }

        return this.slots[index];
    }

    #removeAt(index, rec = NULL_RECORDER){
        const removed = this.slots[index];
        this.slots[index] = null;
        this._size--;
        rec.removed(index);
        for(let i = index; i < this._size; i++){
            this.slots[i] = this.slots[i + 1];
            rec.shift(i+1,i);
        }
        this.slots[this._size] = null;
        rec.write(this._size);
        return removed;
    }

    removeFirst(rec = NULL_RECORDER){
        if(this._size === 0){
            return null;
        }
        return this.#removeAt(0, rec);
    }
    removeLast(rec = NULL_RECORDER){
        if(this._size === 0){
            return null;
        }   
        return this.#removeAt(this._size - 1, rec);

    }
    remove(key, rec = NULL_RECORDER){
        const index = this.#indexOf(key, rec);
        if(index === -1){
            return null;
        }
        return this.#removeAt(index, rec);
    }

    addAt(index, element, rec = NULL_RECORDER){
        if(index < 0 || index > this._size){
            throw new Error("Index out of bounds");
        }

        if(this._size === this.slots.length){
            this.#grow(rec);
        }

        for(let i = this._size; i > index; i--){
            this.slots[i] = this.slots[i - 1];
        }
        this.slots[index] = element;
        this._size++;
    }

    #grow(rec = NULL_RECORDER){
        let newList = new Array(this.slots.length * 2).fill(null);
            for(let i = 0; i < this.slots.length; i++){
                newList[i] = this.slots[i];
            }
        rec.grow(this.slots.length, newList.length, this._size);
        this.slots = newList;
    }

    #indexOf(key, rec){
        for(let i = 0; i < this._size; i++){
            rec.visit(i);
            const cmp = compareKeys(key, this.slots[i].key);
            rec.compare(i, cmp);
            
            if (cmp === 0){
                rec.found(i);
                return i;
            } 
        }
        rec.notFound();
        return -1;
    }
    snapshot() {
        return { kind: "arrayList", capacity: this.slots.length, size: this._size, slots: [...this.slots] };
    }
    search(key, rec = NULL_RECORDER){
        const index = this.#indexOf(key, rec);
        return index === -1 ? null : this.slots[index];
    }

}
