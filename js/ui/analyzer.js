// Step Analyzer, the old stereo-style meter. Drawn on a <canvas>.
//
//   Bars = REAL data. One bar per structure, it climbs with that structure's step count
//          while the replay runs, then stays there. Log scale, otherwise the hash map's
//          2 steps would be invisible next to 976. The little white caps fall slowly after.
//   Line = just for looks. Oscilloscope wave behind the bars, moves while a song is playing
//          and goes almost flat when stopped. It can't react to the real music because
//          spotify's audio is DRM protected, the browser isnt allowed to read it.

const SEGMENT = 3;   // px per LED segment
const GAP = 1;       // px between segments
const LABEL_H = 11;  // room for labels under the bars
const TOP_PAD = 10;  // room for the numbers above the bars

export class StepAnalyzer {
  /**
   * @param canvas  the <canvas> it draws on
   * @param labels  short names for under each bar ("ARR", "LIST", ...)
   */
  constructor(canvas, labels) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.labels = labels;
    this.target = labels.map(() => 0);  // real step counts
    this.shown = labels.map(() => 0);   // eased value actually drawn (in 0..1 bar height)
    this.peak = labels.map(() => 0);    // peak cap position (0..1)
    this.peakHold = labels.map(() => 0); // frames to hold the peak before it falls
    this.scale = 1;                     // step count that fills a bar (playlist size, or more)
    this.playing = false;
    this.phase = 0;
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    this.colors = readColors();

    new ResizeObserver(() => this.#resize()).observe(canvas);
    this.#resize();
    requestAnimationFrame((t) => this.#frame(t));
  }

  /** Updates one bar's step count. */
  set(index, steps) {
    this.target[index] = steps;
    if (steps > this.scale) this.scale = steps; // never clip: grow the scale instead
  }

  /** New operation, bars go back to 0 (the caps stay and fall on their own). */
  reset(scale) {
    this.target.fill(0);
    this.scale = Math.max(1, scale);
  }

  setPlaying(playing) {
    this.playing = playing;
  }

  // drawing
  #resize() {
    const dpr = window.devicePixelRatio || 1;
    const { width, height } = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, Math.round(width));
    this.h = Math.max(1, Math.round(height));
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  /** Log scale. 0 steps = empty bar, `scale` steps = full bar. */
  #level(steps) {
    if (steps <= 0) return 0;
    return Math.min(1, Math.log1p(steps) / Math.log1p(this.scale));
  }

  #frame(t) {
    requestAnimationFrame((next) => this.#frame(next));
    const { ctx, w, h, colors } = this;
    if (!w || !h) return;

    ctx.clearRect(0, 0, w, h);
    this.#drawScope(t);

    const n = this.labels.length;
    const plotH = h - LABEL_H - TOP_PAD;
    const segments = Math.max(1, Math.floor(plotH / (SEGMENT + GAP)));
    const slot = w / n;
    const barW = Math.max(6, Math.floor(slot * 0.56));

    for (let i = 0; i < n; i++) {
      // move a bit closer to the target each frame so it glides like a real meter
      const goal = this.#level(this.target[i]);
      this.shown[i] += (goal - this.shown[i]) * (this.reducedMotion ? 1 : 0.25);

      // peak cap: jumps up right away, waits ~0.7s, then slowly falls
      if (this.shown[i] >= this.peak[i]) {
        this.peak[i] = this.shown[i];
        this.peakHold[i] = 40;
      } else if (this.peakHold[i] > 0) {
        this.peakHold[i]--;
      } else {
        this.peak[i] = Math.max(this.shown[i], this.peak[i] - 0.006);
      }

      const x = Math.round(i * slot + (slot - barW) / 2);
      const lit = Math.round(this.shown[i] * segments);

      // LED blocks: unlit ones are faint, lit ones go from navy at the bottom to neon at the top
      for (let s = 0; s < segments; s++) {
        const y = TOP_PAD + plotH - (s + 1) * (SEGMENT + GAP) + GAP;
        if (s < lit) {
          ctx.fillStyle = mix(colors.low, colors.high, s / Math.max(1, segments - 1));
        } else {
          ctx.fillStyle = colors.off;
        }
        ctx.fillRect(x, y, barW, SEGMENT);
      }

      // peak cap
      const peakSeg = Math.round(this.peak[i] * segments);
      if (peakSeg > 0) {
        const y = TOP_PAD + plotH - peakSeg * (SEGMENT + GAP) + GAP;
        ctx.save();
        ctx.shadowColor = colors.high;
        ctx.shadowBlur = 6;
        ctx.fillStyle = colors.peak;
        ctx.fillRect(x, y, barW, 2);
        ctx.restore();
      }

      // step number above the bar, name below it
      ctx.font = "9px " + colors.mono;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      if (this.target[i] > 0) {
        ctx.fillStyle = colors.text;
        ctx.fillText(String(this.target[i]), x + barW / 2, 8);
      }
      ctx.fillStyle = colors.dim;
      ctx.fillText(this.labels[i], x + barW / 2, h - 1);
    }
  }

  /** The oscilloscope line behind the bars (just decoration). */
  #drawScope(t) {
    const { ctx, w, h, colors } = this;
    const mid = TOP_PAD + (h - LABEL_H - TOP_PAD) / 2;
    const amp = this.playing ? (h - LABEL_H - TOP_PAD) * 0.32 : 1.5;
    if (!this.reducedMotion) this.phase = t / 1000;

    ctx.save();
    ctx.strokeStyle = colors.scope;
    ctx.lineWidth = 1;
    ctx.shadowColor = colors.high;
    ctx.shadowBlur = 4;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 2) {
      const u = x / w;
      // a few sine waves mixed together so it looks kind of like music (its not the real audio)
      const y =
        Math.sin(u * 9 + this.phase * 2.1) * 0.55 +
        Math.sin(u * 23 - this.phase * 3.3) * 0.3 +
        Math.sin(u * 51 + this.phase * 5.7) * 0.15;
      const envelope = Math.sin(u * Math.PI); // taper at both edges
      const py = Math.round(mid + y * amp * envelope) + 0.5;
      if (x === 0) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.stroke();
    ctx.restore();
  }
}

// colors come from the CSS variables, so all the colors stay in style.css
function readColors() {
  const css = getComputedStyle(document.documentElement);
  const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  return {
    low: v("--meter-low", "#0a246a"),
    high: v("--meter-high", "#3cf0ff"),
    peak: v("--meter-peak", "#e6fdff"),
    off: v("--meter-off", "#0c1a33"),
    scope: v("--meter-scope", "rgba(60, 240, 255, .28)"),
    text: v("--lcd-fg", "#3cf0ff"),
    dim: v("--lcd-dim", "#1f6f88"),
    mono: v("--mono", "monospace"),
  };
}

/** Mixes two colors. t = 0 is all a, t = 1 is all b. */
function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (p, shift) => (p >> shift) & 255;
  const lerp = (x, y) => Math.round(x + (y - x) * t);
  const r = lerp(ch(pa, 16), ch(pb, 16));
  const g = lerp(ch(pa, 8), ch(pb, 8));
  const bl = lerp(ch(pa, 0), ch(pb, 0));
  return `rgb(${r}, ${g}, ${bl})`;
}
