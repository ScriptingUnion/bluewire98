// BlueWire98: wires the player window to the five structure windows.
//
// Every user action becomes ONE operation (search / append / remove / removeFirst /
// removeLast / inOrder) run on ALL FIVE structures, each with its own Recorder.
// The five recordings then replay side by side.

import { ArrayList } from "./structures/arrayList.js";
import { DoublyLinkedList } from "./structures/linkedList.js";
import { HashMap } from "./structures/hashMap.js";
import { BST } from "./structures/bst.js";
import { AVLTree } from "./structures/avl.js";
import { Recorder } from "./model/recorder.js";
import { createTrack, makeKey, normalize } from "./model/track.js";
import { arrayView, listView, hashView, treeView } from "./render/views.js";
import { ReplayClock, replay } from "./ui/replay.js";
import { StepAnalyzer } from "./ui/analyzer.js";
import { initDialogs, message, trackList, show, escape } from "./ui/dialogs.js";
import { MAX_SONGS, loadPreloaded, preloadedNames, parsePasted, sortedAZ } from "./sources/playlists.js";
import * as spotify from "./sources/spotify.js";

const $ = (id) => document.getElementById(id);

// Which structures exist, how to draw them, and how wide their window is.
const STRUCTURES = [
  { Class: ArrayList, short: "ARR", view: arrayView, icon: "▦" },
  { Class: DoublyLinkedList, short: "LIST", view: listView, icon: "⇄" },
  { Class: HashMap, short: "HASH", view: hashView, icon: "#" },
  { Class: BST, short: "BST", view: treeView, icon: "⋔", wide: true },
  { Class: AVLTree, short: "AVL", view: treeView, icon: "⋔", wide: true },
];

// Speed slider positions → base delay per event (ms). Long operations get squeezed
// so no single replay runs past MAX_REPLAY_MS.
const SPEEDS = [
  { label: "Slow", ms: 700 },
  { label: "Relaxed", ms: 380 },
  { label: "Normal", ms: 180 },
  { label: "Fast", ms: 50 },
  { label: "Instant", ms: 0 },
];
const MAX_REPLAY_MS = 15000;

const OP_NAMES = {
  search: "Search & Play",
  append: "Add",
  remove: "Remove",
  removeFirst: "Next (remove first)",
  removeLast: "Remove last",
  inOrder: "A–Z",
};

const state = {
  playlistName: "",
  panels: [],          // one per STRUCTURES entry
  clock: new ReplayClock(),
  busy: false,
  keyByLabel: new Map(), // datalist label -> track key
  analyzer: null,        // StepAnalyzer in the player window
};

// ---------------------------------------------------------------------------
// Building the structure windows
// ---------------------------------------------------------------------------

function buildPanels() {
  const grid = $("ds-grid");
  const template = $("ds-window-template");

  STRUCTURES.forEach((spec, index) => {
    const win = template.content.firstElementChild.cloneNode(true);
    win.querySelector(".title-text").textContent = `${spec.Class.label}.exe`;
    win.querySelector(".title-icon").textContent = spec.icon;
    win.dataset.title = spec.Class.label;
    if (spec.wide) win.classList.add("wide");
    grid.append(win);

    const panel = {
      spec,
      win,
      instance: new spec.Class(),
      canvas: win.querySelector(".ds-canvas"),
      view: spec.view,
      lastOp: null,
      lastSteps: 0,
      setSteps: (n) => {
        win.querySelector(".steps").textContent = String(n);
        state.analyzer?.set(index, n);
      },
      setNote: (text) => (win.querySelector(".ds-note").textContent = text),
      setInfo: (html) => (win.querySelector(".ds-info").innerHTML = html),
    };

    const whyBtn = win.querySelector(".why-btn");
    whyBtn.addEventListener("click", () => explainBigO(panel));

    wireWindowButtons(win);
    state.panels.push(panel);
  });
}

/** Title-bar buttons: _ collapses, x hides (bring it back from the taskbar). */
function wireWindowButtons(win) {
  win.querySelectorAll(".tb-btn[data-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.action;
      if (action === "minimize") win.classList.toggle("minimized");
      if (action === "close") win.hidden = true;
      if (action === "about") showAbout();
      renderTaskbar();
    });
  });
}

function renderTaskbar() {
  const bar = $("taskbar-items");
  const windows = [$("win-player"), ...state.panels.map((p) => p.win)];
  bar.replaceChildren(
    ...windows.map((win) => {
      const btn = document.createElement("button");
      const visible = !win.hidden && !win.classList.contains("minimized");
      btn.className = `btn task-btn${visible ? " on" : ""}`;
      btn.textContent = win.dataset.title;
      btn.title = visible ? "Click to minimize" : "Click to restore";
      btn.addEventListener("click", () => {
        if (visible) win.classList.add("minimized");
        else {
          win.hidden = false;
          win.classList.remove("minimized");
          win.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
        renderTaskbar();
      });
      return btn;
    }),
  );
}

// ---------------------------------------------------------------------------
// Loading a playlist
// ---------------------------------------------------------------------------

async function loadPlaylist({ name, tracks }, { sorted = false } = {}) {
  if (tracks.length === 0) {
    await message("Open Playlist", "That playlist has no songs in it.", { icon: "error" });
    return;
  }
  let list = tracks;
  let capped = false;
  if (list.length > MAX_SONGS) {
    list = list.slice(0, MAX_SONGS);
    capped = true;
  }
  if (sorted) list = sortedAZ(list);

  state.playlistName = sorted ? `${name} (A–Z)` : name;
  state.analyzer?.reset(list.length);
  for (const panel of state.panels) {
    panel.instance = new panel.spec.Class().load(list);
    panel.canvas.scrollTo(0, 0);
    panel.view.render(panel.canvas, panel.instance.snapshot(), panel);
    panel.setSteps(0);
    panel.setNote(`Loaded ${list.length} songs.`);
    panel.win.querySelector(".bigo").textContent = "–";
    panel.win.querySelector(".why-btn").disabled = true;
    panel.lastOp = null;
  }

  $("player-title").textContent = `BlueWire98.exe - ${state.playlistName}.m3u`;
  $("tray-playlist").textContent = `${state.playlistName}.m3u`;
  refreshSongList();
  setLcd("STOPPED", `${state.playlistName}: ${list.length} songs loaded. Pick one and press Play.`);
  setStatus(
    sorted
      ? "Loaded in A–Z order. Look at the Binary Search Tree window: it's a straight line."
      : "Ready. Search for a song and press Play.",
  );

  if (capped) {
    await message(
      "Open Playlist",
      `Only the first ${MAX_SONGS} songs were loaded.<br><br>A skewed BST goes one level deeper per song, ` +
        `and past a few thousand levels the browser runs out of call stack.`,
    );
  }
}

/** Rebuild the search box's autocomplete from the playlist as it is now. */
function refreshSongList() {
  const tracks = currentTracks();
  state.keyByLabel.clear();
  const options = tracks.map((t) => {
    const label = `${t.title} — ${t.artist}`;
    state.keyByLabel.set(label, t.key);
    const opt = document.createElement("option");
    opt.value = label;
    return opt;
  });
  $("song-list").replaceChildren(...options);
  $("player-count").textContent = `${tracks.length} song${tracks.length === 1 ? "" : "s"}`;
}

/** Playlist order, read from the array (all five structures hold the same songs). */
function currentTracks() {
  const array = state.panels[0].instance.snapshot();
  return array.slots.filter((t) => t !== null);
}

/** Turn the search box text into a track key. Unknown text still searches (and is not found). */
function keyFromSearchBox() {
  const text = $("search").value.trim();
  if (!text) return null;
  if (state.keyByLabel.has(text)) return state.keyByLabel.get(text);
  // Typed a bare title? Use the first song with that title.
  const match = currentTracks().find((t) => normalize(t.title) === normalize(text));
  return match ? match.key : makeKey(text, "");
}

// ---------------------------------------------------------------------------
// Running one operation on all five structures
// ---------------------------------------------------------------------------

async function runOperation(op, arg) {
  if (state.busy) return;
  setBusy(true);
  setStatus(`${OP_NAMES[op]}: running on all ${state.panels.length} structures...`);

  // 1. Run it for real on every structure, recording what each one does.
  const runs = state.panels.map((panel) => {
    const before = panel.instance.snapshot();
    const rec = new Recorder();
    const result = arg === undefined ? panel.instance[op](rec) : panel.instance[op](arg, rec);
    const after = panel.instance.snapshot();
    const unsupported = !panel.spec.Class.ordered && (op === "removeFirst" || op === "removeLast");
    return { op, before, after, events: rec.events, steps: rec.steps, result, unsupported };
  });

  // 2. Replay all five at once.
  const base = SPEEDS[Number($("speed").value)].ms;
  const totalEvents = runs.reduce((sum, r) => sum + r.events.length, 0) || 1;
  let played = 0;
  const onEvent = () => {
    played++;
    $("progress-fill").style.width = `${Math.round((played / totalEvents) * 100)}%`;
  };

  state.clock.reset();
  state.analyzer?.reset(state.panels[0].instance.size);
  await Promise.all(
    state.panels.map((panel, i) => {
      const run = runs[i];
      const delay = Math.min(base, run.events.length ? MAX_REPLAY_MS / run.events.length : base);
      panel.win.classList.add("busy");
      return replay(panel, run, state.clock, delay, onEvent).then(() => {
        panel.win.classList.remove("busy");
        finishPanel(panel, op, run);
      });
    }),
  );
  $("progress-fill").style.width = "100%";

  // 3. Results.
  refreshSongList();
  await reportResults(op, runs);
  setBusy(false);
}

function finishPanel(panel, op, run) {
  panel.lastOp = op;
  panel.lastSteps = run.steps;
  const { bigO } = panel.spec.Class.complexity[op];
  panel.win.querySelector(".bigo").textContent = bigO;
  panel.win.querySelector(".why-btn").disabled = false;
  if (run.unsupported) panel.setNote("Not supported.");
}

async function reportResults(op, runs) {
  // Scoreboard: fewest steps wins (only structures that could do the operation).
  const scored = runs
    .map((run, i) => ({ name: state.panels[i].spec.Class.label, steps: run.steps, run }))
    .filter((s) => !s.run.unsupported);
  const steps = (n) => `${n} step${n === 1 ? "" : "s"}`;
  if (scored.length) {
    const best = scored.reduce((a, b) => (b.steps < a.steps ? b : a));
    const worst = scored.reduce((a, b) => (b.steps > a.steps ? b : a));
    setStatus(
      scored.length > 1 && best.steps !== worst.steps
        ? `${OP_NAMES[op]} done. ★ Fastest: ${best.name} (${steps(best.steps)}). Slowest: ${worst.name} (${steps(worst.steps)}).`
        : `${OP_NAMES[op]} done in ${steps(best.steps)}.`,
    );
  }

  const result = runs.find((r) => !r.unsupported)?.result ?? null;

  if (op === "search") {
    if (result) setLcd("PLAYING", `${result.title} — ${result.artist}`, true);
    else setLcd("STOPPED", `"${$("search").value}" isn't in this playlist.`);
  }
  if (op === "removeFirst") {
    if (result) setLcd("PLAYING", `${result.title} — ${result.artist}  (up next, removed from the queue)`, true);
    else setLcd("STOPPED", "The queue is empty.");
  }
  if ((op === "remove" || op === "removeLast") && !result) {
    setLcd("STOPPED", "Nothing to remove.");
  }

  // One error box for everyone who couldn't do it: a hash map and a BST have no "first" song.
  const refused = runs
    .map((run, i) => ({ run, panel: state.panels[i] }))
    .filter(({ run }) => run.unsupported);
  if (refused.length) {
    await message(
      "BlueWire98 - Not Supported",
      `<p><b>${refused.map(({ panel }) => escape(panel.spec.Class.label)).join(", ")}</b> can't do "${OP_NAMES[op]}".</p>` +
        `<p>${escape(refused[0].panel.spec.Class.complexity[op].why)}</p>` +
        `<p>Choosing a data structure decides which operations are cheap, and which ones you can do at all.</p>`,
      { icon: "error" },
    );
  }

  if (op === "inOrder" && result) {
    await trackList(`A–Z: ${result.length} songs`, result);
  }
}

function explainBigO(panel) {
  if (!panel.lastOp) return;
  const { bigO, why } = panel.spec.Class.complexity[panel.lastOp];
  const n = panel.instance.size;
  message(
    `${panel.spec.Class.label} - ${OP_NAMES[panel.lastOp]}`,
    `<p class="big">${escape(bigO)}</p><p>${escape(why)}</p>` +
      `<p>This time: <b>${panel.lastSteps} steps</b> with <b>${n} songs</b> in the playlist.</p>`,
  );
}

// ---------------------------------------------------------------------------
// Player chrome: LCD, status, busy state, speed, pause/step/skip
// ---------------------------------------------------------------------------

function setLcd(label, text, playing = false) {
  $("lcd-label").textContent = label;
  $("lcd-label").classList.toggle("playing", playing);
  state.analyzer?.setPlaying(playing);
  $("lcd-time").textContent = playing ? "00:00" : "--:--";
  const span = $("lcd-text");
  span.textContent = text;
  // restart the marquee from the right edge
  span.style.animation = "none";
  void span.offsetWidth;
  span.style.animation = "";
}

function setStatus(text) {
  $("player-status").textContent = text;
}

const ACTION_BUTTONS = ["btn-play", "btn-add", "btn-remove", "btn-remove-last", "btn-next", "btn-sort", "menu-open"];

function setBusy(busy) {
  state.busy = busy;
  for (const id of ACTION_BUTTONS) $(id).disabled = busy;
  $("btn-step").disabled = !busy || !state.clock.paused;
  $("btn-skip").disabled = !busy;
  if (!busy) $("progress-fill").style.width = "0%";
}

function applySpeed() {
  const speed = SPEEDS[Number($("speed").value)];
  $("speed-label").textContent = speed.label;
  document.documentElement.style.setProperty("--speed", `${Math.max(speed.ms * 1.6, 120)}ms`);
}

function togglePause() {
  const clock = state.clock;
  clock.paused = !clock.paused;
  $("btn-pause").textContent = clock.paused ? "▶ Resume" : "❚❚ Pause";
  $("btn-step").disabled = !state.busy || !clock.paused;
  if (!clock.paused) clock.step(); // let everyone who was waiting continue
}

// ---------------------------------------------------------------------------
// Dialogs: open, add, about, help
// ---------------------------------------------------------------------------

async function openPlaylistDialog() {
  if (state.busy) return;
  const dlg = $("dlg-open");
  const select = $("open-preloaded");
  if (!select.options.length) {
    for (const { id, label } of await preloadedNames()) select.add(new Option(label, id));
  }
  show(dlg);
  refreshSpotifySection();
}

/** Spotify part of the Open dialog: a login button, or your playlists once logged in. */
async function refreshSpotifySection() {
  const loggedIn = spotify.isLoggedIn();
  const hint = $("spotify-hint");
  $("open-spotify").hidden = loggedIn;
  $("spotify-logout").hidden = !loggedIn;
  $("spotify-load").hidden = !loggedIn;
  $("spotify-pick").hidden = !loggedIn;
  if (!loggedIn) return;

  $("spotify-load").disabled = true;
  hint.textContent = "Asking Spotify for your playlists...";
  try {
    const { user, playlists } = await spotify.myPlaylists();
    const pick = $("spotify-pick");
    pick.replaceChildren(
      ...playlists.map((p) => new Option(p.total === null ? p.name : `${p.name} (${p.total} songs)`, p.id)),
    );
    pick.dataset.names = JSON.stringify(Object.fromEntries(playlists.map((p) => [p.id, p.name])));
    hint.textContent = playlists.length
      ? `Signed in as ${user}. Showing playlists you own or collaborate on (the only ones Spotify shares with student apps).`
      : `Signed in as ${user}, but you don't own any playlists. Spotify only shares songs from playlists you own or collaborate on.`;
    $("spotify-load").disabled = playlists.length === 0;
  } catch (err) {
    hint.textContent = err.message;
  }
}

async function loadSpotifyChosen() {
  const pick = $("spotify-pick");
  const id = pick.value;
  if (!id) return;
  const name = JSON.parse(pick.dataset.names || "{}")[id] ?? "Spotify playlist";
  const hint = $("spotify-hint");
  $("spotify-load").disabled = true;
  try {
    const tracks = await spotify.playlistTracks(id, MAX_SONGS + 1, (n) => {
      hint.textContent = `Loading "${name}"... ${n} songs so far`;
    });
    $("dlg-open").close();
    await loadPlaylist({ name, tracks }, { sorted: $("open-sorted").checked });
  } catch (err) {
    hint.textContent = err.message;
  } finally {
    $("spotify-load").disabled = false;
  }
}

/** On startup: if we just came back from Spotify's login page, finish logging in. */
async function finishSpotifyLogin() {
  let outcome;
  try {
    outcome = await spotify.handleRedirect();
  } catch (err) {
    outcome = `error: ${err.message}`;
  }
  if (outcome === null) return;
  if (outcome === "logged-in") {
    setStatus("Logged in to Spotify. Choose your playlist.");
    await openPlaylistDialog();
  } else if (outcome === "denied") {
    setStatus("Spotify login cancelled.");
  } else {
    await message("Spotify", escape(outcome.replace(/^error: /, "Login failed: ")), { icon: "error" });
  }
}

async function openPreloadedChosen() {
  const dlg = $("dlg-open");
  try {
    const playlist = await loadPreloaded($("open-preloaded").value);
    dlg.close();
    await loadPlaylist(playlist, { sorted: $("open-sorted").checked });
  } catch (err) {
    message("Open Playlist", escape(err.message), { icon: "error" });
  }
}

async function openPastedChosen() {
  const playlist = parsePasted($("open-paste").value);
  $("dlg-open").close();
  await loadPlaylist(playlist, { sorted: $("open-sorted").checked });
}

async function addSongDialog() {
  const form = $("add-form");
  form.reset();
  const result = await show($("dlg-add"));
  if (result !== "ok") return;
  const title = $("add-title").value.trim();
  if (!title) return;
  const track = createTrack({ title, artist: $("add-artist").value.trim() || "Unknown artist" });
  await runOperation("append", track);
}

function showAbout() {
  message(
    "About BlueWire98",
    `<p><b>BlueWire98.exe</b> v1.0</p>` +
      `<p>Web App showcasing the speed and efficiency of different data structures when handling various playlist requests.</p>` +
      `<p>CSCI-UA 102 Data Structures project (NYU, Fall 2026).</p>` +
      `<p>Not affiliated with any real software from 1999.</p>`,
  );
}

function showStepsHelp() {
  message(
    "Counting Steps",
    `<p>Every structure runs the same operation on the same playlist and counts its own work. ` +
      `<b>One step</b> = An iteration; one comparison, one element shifted, one hash computed, one pointer rewired, or one element written.</p>` +
      `<p>Just moving to an element is free, so finding the 5th song by walking a list costs exactly 5 steps.</p>` +
      `<p><span style="background:var(--cursor);padding:0 4px">yellow</span> looking here · ` +
      `<span style="background:var(--miss);padding:0 4px">red</span> compared, not it · ` +
      `<span style="background:var(--hit);padding:0 4px">green</span> found · ` +
      `<span style="background:var(--move);padding:0 4px">blue</span> moved / pointer changed · ` +
      `<span style="background:var(--fresh);padding:0 4px">orange</span> written</p>`,
  );
}

// ---------------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------------

function tickClock() {
  $("clock").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function requireSong(fn) {
  return () => {
    const key = keyFromSearchBox();
    if (!key) {
      message("BlueWire98", "Type a song in the Search box first.");
      $("search").focus();
      return;
    }
    fn(key);
  };
}

async function main() {
  initDialogs();
  buildPanels();
  state.analyzer = new StepAnalyzer($("analyzer"), STRUCTURES.map((spec) => spec.short));
  wireWindowButtons($("win-player"));
  renderTaskbar();

  $("btn-play").addEventListener("click", requireSong((key) => runOperation("search", key)));
  $("btn-remove").addEventListener("click", requireSong((key) => runOperation("remove", key)));
  $("btn-remove-last").addEventListener("click", () => runOperation("removeLast"));
  $("btn-next").addEventListener("click", () => runOperation("removeFirst"));
  $("btn-sort").addEventListener("click", () => runOperation("inOrder"));
  $("btn-add").addEventListener("click", addSongDialog);
  $("search").addEventListener("keydown", (e) => {
    if (e.key === "Enter") $("btn-play").click();
  });

  $("speed").addEventListener("input", applySpeed);
  $("btn-pause").addEventListener("click", togglePause);
  $("btn-step").addEventListener("click", () => state.clock.step());
  $("btn-skip").addEventListener("click", () => state.clock.skip());

  $("menu-open").addEventListener("click", openPlaylistDialog);
  $("start-btn").addEventListener("click", openPlaylistDialog);
  $("open-preloaded-go").addEventListener("click", openPreloadedChosen);
  $("open-paste-go").addEventListener("click", openPastedChosen);
  $("open-spotify").addEventListener("click", () => spotify.login());
  $("spotify-load").addEventListener("click", loadSpotifyChosen);
  $("spotify-logout").addEventListener("click", () => {
    spotify.logout();
    $("spotify-hint").textContent = "Logged out of Spotify.";
    refreshSpotifySection();
  });
  $("menu-windows").addEventListener("click", () => {
    for (const win of document.querySelectorAll(".window")) {
      win.hidden = false;
      win.classList.remove("minimized");
    }
    renderTaskbar();
  });
  $("menu-steps").addEventListener("click", showStepsHelp);
  $("menu-about").addEventListener("click", showAbout);

  applySpeed();
  tickClock();
  setInterval(tickClock, 15000);

  await loadPlaylist(await loadPreloaded("mixtape"));
  await finishSpotifyLogin();
}

main().catch((err) => {
  console.error(err);
  setStatus(`Error: ${err.message}`);
});
