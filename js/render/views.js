// Views = the drawing code. Each one takes a structure's snapshot() and draws it in its window.
// Every box gets a data-ref="..." so the replay engine can find it when an event points at it:
// array slots use their index, nodes/entries use their id, hash buckets use "b" + index.
//
// Each view has render(canvas, snapshot, panel). It draws (or updates) the picture,
// then calls panel.setInfo() for the little summary line above it.

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Song title + artist, used inside every box. */
function songLabel(track) {
  const frag = document.createDocumentFragment();
  frag.append(el("span", "label", track ? track.title : "—"), el("span", "sub", track ? track.artist : "empty"));
  return frag;
}

function emptyMessage(canvas, text) {
  canvas.replaceChildren(el("div", "empty-msg", text));
}

// ===== array: one row of slots, the empty ones are striped =====
export const arrayView = {
  render(canvas, snap, panel) {
    const strip = el("div", "arr");
    snap.slots.forEach((track, i) => {
      const cell = el("div", `item arr-cell${track ? "" : " empty"}`);
      cell.dataset.ref = String(i);
      cell.title = track ? `[${i}] ${track.title} — ${track.artist}` : `[${i}] empty`;
      cell.append(el("span", "arr-idx", `[${i}]`), songLabel(track));
      strip.append(cell);
    });
    canvas.replaceChildren(strip);
    panel.setInfo(`size <b>${snap.size}</b> · capacity <b>${snap.capacity}</b> · ${snap.capacity - snap.size} empty slots`);
  },
};

// ===== linked list: [node] ⇄ [node] ⇄ ... with HEAD and TAIL labels =====
export const listView = {
  render(canvas, snap, panel) {
    panel.setInfo(`size <b>${snap.nodes.length}</b> · head → … → tail, walk only from the ends`);
    if (snap.nodes.length === 0) return emptyMessage(canvas, "head → null (empty list)");

    const row = el("div", "ll");
    row.append(el("span", "ll-end", "null ⇠"));
    snap.nodes.forEach((n, i) => {
      if (i > 0) row.append(el("span", "ll-arrow", "⇄"));
      const box = el("div", "item ll-node");
      box.dataset.ref = n.id;
      box.title = `${n.track.title} — ${n.track.artist}`;
      if (n.id === snap.headId) box.append(el("span", "ll-tag", "HEAD"));
      if (n.id === snap.tailId) box.append(el("span", "ll-tag", n.id === snap.headId ? "HEAD/TAIL" : "TAIL"));
      box.append(songLabel(n.track));
      row.append(box);
    });
    row.append(el("span", "ll-end", "⇢ null"));
    canvas.replaceChildren(row);
  },
};

// ===== hash map: one row per bucket, [3] → entry → entry → null =====
export const hashView = {
  render(canvas, snap, panel) {
    let longest = 0;
    const list = el("div", "hm");
    snap.buckets.forEach((chain, b) => {
      longest = Math.max(longest, chain.length);
      const row = el("div", "hm-row");
      const bucket = el("div", "item hm-bucket", `[${b}]`);
      bucket.dataset.ref = `b${b}`;
      row.append(bucket);
      if (chain.length === 0) row.append(el("span", "hm-null", "→ null"));
      for (const entry of chain) {
        row.append(el("span", "hm-arrow", "→"));
        const box = el("div", "item hm-entry");
        box.dataset.ref = entry.id;
        box.title = `${entry.track.title} — ${entry.track.artist}`;
        box.append(songLabel(entry.track));
        row.append(box);
      }
      list.append(row);
    });
    canvas.replaceChildren(list);
    const load = snap.capacity ? (snap.size / snap.capacity).toFixed(2) : "0";
    panel.setInfo(
      `size <b>${snap.size}</b> · <b>${snap.capacity}</b> buckets · load <b>${load}</b> · longest chain <b>${longest}</b>`,
    );
  },
};

// ===== trees (BST and AVL) =====
// x position = where the node is in A–Z order, y position = how deep it is.
// The node boxes get reused between drawings (matched by id) instead of rebuilt,
// so CSS transitions make them SLIDE to their new spot. Thats how the AVL rotations animate.
const MAX_X_GAP = 92;
const MIN_X_GAP = 50; // neighbors in A–Z order are never on the same level, so the boxes can overlap sideways without touching
const Y_GAP = 52;
const PAD = 52;

export const treeView = {
  render(canvas, snap, panel) {
    const n = snap.nodes.length;
    const best = n === 0 ? 0 : Math.ceil(Math.log2(n + 1));
    const skewed = n > 3 && snap.height > 2 * best;
    panel.setInfo(
      `size <b>${n}</b> · height <b>${snap.height}</b> · best possible <b>${best}</b> ` +
        (n === 0 ? "" : skewed ? `<span class="warn">⚠ skewed: search is O(n)</span>` : `<span class="ok">✓ bushy</span>`),
    );

    // keep the same tree container between drawings so the nodes can slide
    let wrap = canvas.querySelector(":scope > .tree");
    if (!wrap) {
      wrap = el("div", "tree");
      wrap.append(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
      canvas.replaceChildren(wrap);
      wrap._nodes = new Map(); // id -> element
    }
    if (n === 0) {
      wrap._nodes.forEach((node) => node.remove());
      wrap._nodes.clear();
      wrap.querySelector("svg").replaceChildren();
      wrap.style.width = wrap.style.height = "0px";
      if (!canvas.querySelector(".empty-msg")) canvas.append(el("div", "empty-msg", "root → null (empty tree)"));
      return;
    }
    canvas.querySelector(".empty-msg")?.remove();

    // squeeze it to fit the window if possible, otherwise it scrolls
    const avail = canvas.clientWidth - 16;
    const X_GAP =
      n > 1 && avail > 0 ? Math.max(MIN_X_GAP, Math.min(MAX_X_GAP, (avail - 2 * PAD) / (n - 1))) : MAX_X_GAP;

    // in-order walk gives each node its x spot, depth gives the y
    const byId = new Map(snap.nodes.map((node) => [node.id, node]));
    const pos = new Map();
    let slot = 0;
    let maxDepth = 0;
    const stack = [];
    let cur = snap.rootId;
    // in-order walk with a loop + stack instead of recursion (a skewed tree can be really deep)
    const depthOf = new Map([[snap.rootId, 0]]);
    while (cur !== null || stack.length) {
      while (cur !== null) {
        stack.push(cur);
        const node = byId.get(cur);
        if (node.leftId !== null) depthOf.set(node.leftId, depthOf.get(cur) + 1);
        cur = node.leftId;
      }
      cur = stack.pop();
      const node = byId.get(cur);
      const depth = depthOf.get(cur);
      maxDepth = Math.max(maxDepth, depth);
      pos.set(cur, { x: PAD + slot * X_GAP, y: 10 + depth * Y_GAP });
      slot++;
      if (node.rightId !== null) depthOf.set(node.rightId, depth + 1);
      cur = node.rightId;
    }

    wrap.style.width = `${PAD * 2 + (n - 1) * X_GAP}px`;
    wrap.style.height = `${(maxDepth + 1) * Y_GAP + 10}px`;

    // nodes: move the ones that exist, make the new ones, delete removed ones
    const seen = new Set();
    for (const node of snap.nodes) {
      seen.add(node.id);
      let box = wrap._nodes.get(node.id);
      if (!box) {
        box = el("div", "item tree-node");
        box.dataset.ref = node.id;
        wrap.append(box);
        wrap._nodes.set(node.id, box);
        const p = pos.get(node.id);
        box.style.left = `${p.x}px`; // appear in place, no slide-in from 0,0
        box.style.top = `${p.y}px`;
      }
      box.replaceChildren(el("span", "label", node.track.title), el("span", "h", `h=${node.height}`));
      box.title = `${node.track.title} — ${node.track.artist} (height ${node.height})`;
      const p = pos.get(node.id);
      box.style.left = `${p.x}px`;
      box.style.top = `${p.y}px`;
    }
    for (const [id, box] of wrap._nodes) {
      if (!seen.has(id)) {
        box.remove();
        wrap._nodes.delete(id);
      }
    }

    // lines between nodes
    const svg = wrap.querySelector("svg");
    svg.setAttribute("width", wrap.style.width);
    svg.setAttribute("height", wrap.style.height);
    const lines = [];
    for (const node of snap.nodes) {
      const a = pos.get(node.id);
      for (const childId of [node.leftId, node.rightId]) {
        if (childId === null) continue;
        const b = pos.get(childId);
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", a.x);
        line.setAttribute("y1", a.y + 30);
        line.setAttribute("x2", b.x);
        line.setAttribute("y2", b.y);
        lines.push(line);
      }
    }
    svg.replaceChildren(...lines);
  },
};
