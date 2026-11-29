# BlueWire98.exe

**One playlist, five data structures, every step counted.**

BlueWire98 is a Windows 2000 style music player that runs your playlist through an array list, a doubly linked list, a hash map, a binary search tree and an AVL tree at the same time. Every search, add or remove happens on all five at once, and each window replays exactly what its structure did, step by step, so you can watch Big-O happen instead of just reading about it.

**▶ Try it: [scriptingunion.github.io/bluewire98](https://scriptingunion.github.io/bluewire98/)**

![BlueWire98 searching an A–Z playlist: the BST walks 38 steps down one long branch while the AVL tree needs 4](docs/screenshot.png)

*A 40-song playlist loaded in A–Z order. The plain BST turned into a straight line (height 40, 38 steps to find "Take On Me") while the AVL tree stayed balanced (height 6, 4 steps). The hash map found it in 2.*

Made for a Data Structure's Project for NYU's Computer and Data Science Program (Fall 2026).

---

## How to use it

1. A playlist is already loaded. Type a song in **Search** (it autocompletes) and press **▶ Play**.
2. Watch all five windows race. The step counters and the **Step Analyzer** bars at the top show who's winning.
3. Press **(i)** in any window to see the Big-O for what just happened and why.

| Button | What it does | Good for seeing |
| --- | --- | --- |
| ▶ Play | Search for the song, then play it | O(n) vs O(log n) vs O(1) search |
| + Add... | Add a song to the end | Array resizing (watch it double), hash map rehashing |
| − Remove | Remove the song in the search box | Array shifting vs pointer rewiring, the 3 BST delete cases |
| − Last | Remove the last song | Why removing from the end is cheap for both lists |
| ⏭ Next | Play the next song (removes the first one) | Array shifting everything left; the hash map and trees can't do it at all |
| A–Z | List every song alphabetically | BSTs are already sorted, everyone else has to merge sort |

**Pause**, **Step** and **Skip** control the replay, and the speed slider goes from Slow to Instant. **Help → How Steps Are Counted** has the color key. The `_` and `x` buttons on each window collapse or hide it, and the taskbar brings it back.

### The demo worth trying

**File → Open Playlist**, pick a playlist, check **"Load in A–Z order"**, then search for a song near the end of the alphabet. The plain BST becomes a linked list and loses badly to the AVL tree. That's the whole reason self-balancing trees exist.

---

## Loading your own music

- **Built-in playlists:** two are included (12 and 40 songs).
- **Paste your own:** File → Open → paste one song per line as `Title - Artist`.
- **Spotify:** File → Open → Log in with Spotify, then pick one of your playlists. If you have Premium, the song actually plays after the search, and clicking the LCD pauses it.

**Spotify login only works for invited accounts.** Spotify limits student/hobby apps (Development Mode) to 5 allow-listed users, and only shares songs from playlists you own or collaborate on. Playback also needs Premium and a browser with DRM support (Chrome, Edge or Firefox; Brave blocks it). Everything else works for everyone without logging in.

---

## How steps are counted

Every structure counts its own work with one rule:

> **1 step** = one comparison, one element shifted, one hash computed, one pointer changed, or one element written.

Just moving to an element is free, so finding the 5th song by walking a list costs exactly 5 steps. The counts come from the real implementations recording what they do (not from a formula), which is why they line up with the Big-O.

| | Search | Add (end) | Remove first | Remove last | Remove song | A–Z |
| --- | --- | --- | --- | --- | --- | --- |
| Array list | O(n) | O(1) amortized | O(n) | O(1) | O(n) | O(n log n) |
| Doubly linked list | O(n) | O(1) | O(1) | O(1) | O(n) | O(n log n) |
| Hash map | O(1) avg | O(1) avg | n/a | n/a | O(1) avg | O(n log n) |
| BST | O(log n) avg, O(n) worst | O(log n) avg, O(n) worst | n/a | n/a | O(log n) avg, O(n) worst | O(n) |
| AVL tree | O(log n) | O(log n) | n/a | n/a | O(log n) | O(n) |

"n/a" means the structure doesn't store playlist order, so it has no first or last song. The app shows an error box explaining that instead of faking it.

---

## Running it locally

Needs [Node.js](https://nodejs.org/) 22 or newer. There are no packages to install.

```
npm start     # serves the site at http://127.0.0.1:8098
npm test      # runs the 68 automated tests
```

Use `127.0.0.1`, not `localhost`: Spotify only accepts the numeric address as a login redirect. Opening `index.html` directly from the file doesn't work, because browsers block modules on `file://` pages.

---

## How it's built

Plain JavaScript (ES modules), HTML and CSS. No frameworks, no build step.

```
index.html, css/style.css       the Windows 2000 look (the bevels are just layered box-shadows)
js/structures/                  the five data structures, written from scratch
  arrayList.js, linkedList.js, hashMap.js, bst.js, avl.js, sortUtil.js
js/model/recorder.js            the "notebook" each structure writes its steps into
js/ui/replay.js                 turns those recordings into the animations
js/render/views.js              draws each structure
js/ui/analyzer.js               the Step Analyzer meter (Canvas)
js/sources/                     built-in playlists, pasted text, Spotify login + playback
tests/                          contract tests every structure must pass, plus Big-O step checks
```

- **No shortcuts in the structures.** They don't use built-ins that secretly do work (`splice`, `indexOf`, `sort`, `Map`), so one step is really one step.
- **Record, then replay.** Each structure logs its work into a recorder; the UI replays the log. The data structure code never touches the animation code.
- **The AVL tree extends the BST** and only overrides its rebalance method. Rotations animate because tree nodes slide to their new positions with CSS transitions.
- **Spotify** uses the Web API with an OAuth 2.0 PKCE login (no client secret, since the code is public) and the Web Playback SDK. Spotify's audio is DRM-protected and can't be analyzed, so the meter shows step counts instead of reacting to the music.

---

## Credits

Built for a Data Structures Project, with Anthropic's Claude as a coding partner and debugger. I wrote the array list and hash map, and directed the design, features and testing. Claude wrote the starter code, the trees, and most of the UI and Spotify code, which I reviewed, edited and tested.

Song data and playback come from Spotify. BlueWire98 isn't affiliated with Spotify, Microsoft, or any real software from 1999.
