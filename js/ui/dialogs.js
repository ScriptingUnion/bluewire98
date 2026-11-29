// The old school Windows popups. Built on the html <dialog> element.

const $ = (id) => document.getElementById(id);

/** Makes every close/OK button in every popup actually close it. Only needs to run once. */
export function initDialogs() {
  document.querySelectorAll("dialog").forEach((dlg) => {
    dlg.querySelectorAll("[data-close]").forEach((btn) => btn.addEventListener("click", () => dlg.close()));
  });
}

/**
 * Shows a popup. html is our own markup. Song titles HAVE to go through escape() first,
 * since a pasted or spotify playlist could have anything in it (security thing, html injection).
 * @returns a Promise that finishes when the popup is closed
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

/** Shows a numbered list of songs (for A–Z). */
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

/** Makes text safe to put inside message() html (turns < into &lt; etc). */
export function escape(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
