// Classic Windows-style message boxes built on <dialog>.

const $ = (id) => document.getElementById(id);

/** Wire up every [data-close] button inside every dialog. Call once. */
export function initDialogs() {
  document.querySelectorAll("dialog").forEach((dlg) => {
    dlg.querySelectorAll("[data-close]").forEach((btn) => btn.addEventListener("click", () => dlg.close()));
  });
}

/**
 * Show a message box. `html` is trusted markup we write ourselves — never pass song
 * titles through here without escape(), since playlists can come from anywhere.
 * @returns Promise that resolves when the box is closed.
 */
export function message(title, html, { icon = "info" } = {}) {
  const dlg = $("dlg-message");
  $("msg-title").textContent = title;
  $("msg-text").innerHTML = html;
  const iconEl = $("msg-icon");
  iconEl.className = `msg-icon${icon === "error" ? " error" : ""}`;
  iconEl.textContent = icon === "error" ? "✕" : "i";
  return show(dlg);
}

/** Show a numbered list of tracks (used for A–Z). */
export function trackList(title, tracks) {
  const dlg = $("dlg-list");
  $("list-title").textContent = title;
  const ol = $("list-items");
  ol.replaceChildren(
    ...tracks.map((t) => {
      const li = document.createElement("li");
      li.textContent = `${t.title} — ${t.artist}`;
      return li;
    }),
  );
  return show(dlg);
}

export function show(dlg) {
  return new Promise((resolve) => {
    dlg.addEventListener("close", () => resolve(dlg.returnValue), { once: true });
    dlg.showModal();
  });
}

/** Escape text for use inside message() html. */
export function escape(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
