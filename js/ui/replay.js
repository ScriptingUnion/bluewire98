// Replay engine. This takes a recorder's list of events and turns it into the animation.
//
// Every operation, each window gets a "run":
//   { before, after, events, steps, result, unsupported }
// It draws the "before" state, goes through the events one at a time (highlighting
// whatever each event's ref points to), then draws the "after" state and highlights
// what was found/added again so you can still see it.
// All 5 windows share one clock, so the faster structures actually finish first on screen.

/** One clock for all 5 windows, so speed/pause/step/skip affect all of them at once. */
export class ReplayClock {
  constructor() {
    this.paused = false;
    this.skipping = false;
    this.waiters = [];
  }

  /** Waits between events. Normally waits ms, if paused waits for the Step button, if skipping doesnt wait. */
  wait(ms) {
    if (this.skipping) return Promise.resolve();
    if (this.paused) return new Promise((resolve) => this.waiters.push(resolve));
    if (ms <= 0) return new Promise((resolve) => requestAnimationFrame(() => resolve()));
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /** Lets every window move forward one event. */
  step() {
    const waiting = this.waiters;
    this.waiters = [];
    waiting.forEach((resolve) => resolve());
  }

  skip() {
    this.skipping = true;
    this.step();
  }

  reset() {
    this.skipping = false;
    this.step();
  }
}

const STATE_CLASSES = ["is-cursor", "is-hit", "is-miss", "is-move", "is-fresh", "is-found", "is-removed", "is-pulse"];

/** Finds the box on screen for a ref, or null if it doesnt exist (like a node that hasnt been added yet). */
function find(canvas, ref) {
  if (ref === null || ref === undefined) return null;
  return canvas.querySelector(`[data-ref="${CSS.escape(String(ref))}"]`);
}

function clearStates(canvas) {
  for (const cls of STATE_CLASSES) {
    canvas.querySelectorAll(`.${cls}`).forEach((el) => el.classList.remove(cls));
  }
}

/** Scrolls the window so el is visible, but only if its not already on screen. */
function keepInView(canvas, el, smooth) {
  const c = canvas.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const margin = 24;
  const outside =
    r.left < c.left + margin || r.right > c.right - margin || r.top < c.top + margin || r.bottom > c.bottom - margin;
  if (!outside) return;
  canvas.scrollTo({
    left: canvas.scrollLeft + (r.left - c.left) - c.width / 2 + r.width / 2,
    top: canvas.scrollTop + (r.top - c.top) - c.height / 2 + r.height / 2,
    behavior: smooth ? "smooth" : "auto",
  });
}

function pulse(el) {
  if (!el) return;
  el.classList.remove("is-pulse");
  void el.offsetWidth; // restart the CSS animation
  el.classList.add("is-pulse");
}

/**
 * Shows one event on screen. Returns text for the status bar (or null).
 * If you want to change what an event LOOKS like, this is the only place to do it.
 */
function applyEvent(panel, ev, smooth) {
  const { canvas } = panel;
  const el = find(canvas, ev.ref);

  switch (ev.type) {
    case "visit":
      canvas.querySelectorAll(".is-cursor").forEach((n) => n.classList.remove("is-cursor"));
      if (el) {
        el.classList.add("is-cursor");
        keepInView(canvas, el, smooth);
      }
      return null;

    case "compare":
      if (el) el.classList.add(ev.result === 0 ? "is-hit" : "is-miss");
      return null;

    case "found":
      if (el) {
        el.classList.add("is-found");
        keepInView(canvas, el, smooth);
      }
      return "Found it!";

    case "notFound":
      return "Not found.";

    case "shift": {
      // array shift: copy the song name over to the next slot so you can actually see it move
      const from = find(canvas, ev.from);
      const to = find(canvas, ev.to);
      if (from && to) {
        to.querySelector(".label").textContent = from.querySelector(".label").textContent;
        to.querySelector(".sub").textContent = from.querySelector(".sub").textContent;
        to.classList.remove("empty", "is-removed");
        to.classList.add("is-move");
        keepInView(canvas, to, smooth);
      }
      return `Shift slot ${ev.from} → ${ev.to}`;
    }

    case "write":
      if (el) {
        el.classList.add("is-fresh");
        keepInView(canvas, el, smooth);
      }
      return null;

    case "link":
      if (el) {
        el.classList.add("is-move");
        pulse(el);
      }
      return `${labelForRef(ev.ref)}.${ev.field} → ${ev.target === null ? "null" : labelForRef(ev.target)}`;

    case "hash": {
      canvas.querySelectorAll(".is-cursor").forEach((n) => n.classList.remove("is-cursor"));
      const bucket = find(canvas, `b${ev.bucket}`);
      if (bucket) {
        bucket.classList.add("is-cursor");
        keepInView(canvas, bucket, smooth);
      }
      return `hash("${ev.key}") → bucket ${ev.bucket}`;
    }

    case "grow":
      pulse(canvas);
      return `Full! Resizing ${ev.oldCapacity} → ${ev.newCapacity} (copying ${ev.copied})`;

    case "removed":
      if (el) el.classList.add("is-removed");
      return "Removed.";

    case "rotate":
      if (el) {
        el.classList.add("is-move");
        pulse(el);
      }
      return `Rotate ${ev.direction}`;

    case "note":
      return ev.text;

    default:
      return null;
  }
}

/** Makes refs like "b3" read nicer in the status bar ("bucket[3]"). */
function labelForRef(ref) {
  if (ref === "list") return "list";
  if (ref === "tree") return "tree";
  if (typeof ref === "string" && /^b\d+$/.test(ref)) return `bucket[${ref.slice(1)}]`;
  return typeof ref === "number" ? `slot ${ref}` : "node";
}

/**
 * Plays back one run in one window.
 * @param panel     the window ({ canvas, view, setSteps, setNote, setInfo })
 * @param run       { op, before, after, events, steps }
 * @param clock     the shared clock
 * @param delayMs   how long to wait between events
 * @param onEvent   gets called after every event (for the progress bar)
 */
export async function replay(panel, run, clock, delayMs, onEvent) {
  const smooth = delayMs >= 120;

  panel.view.render(panel.canvas, run.before, panel);
  clearStates(panel.canvas);
  panel.setSteps(0);
  panel.setNote("");

  for (const ev of run.events) {
    if (clock.skipping) break;
    const msg = applyEvent(panel, ev, smooth);
    if (msg) panel.setNote(msg);
    panel.setSteps(ev.total);
    onEvent();
    await clock.wait(delayMs);
  }

  // draw the final state, then highlight the found song (or the new one, for adds) again so it stays visible
  panel.view.render(panel.canvas, run.after, panel);
  clearStates(panel.canvas);
  for (const ev of run.events) {
    if (ev.type === "found" || (ev.type === "write" && run.op === "append")) {
      const el = find(panel.canvas, ev.ref);
      if (el) {
        el.classList.add(ev.type === "found" ? "is-found" : "is-fresh");
        keepInView(panel.canvas, el, false);
      }
    }
  }
  panel.setSteps(run.steps);
}
