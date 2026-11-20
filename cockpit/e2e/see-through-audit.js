// What shows through a see-through fill (the trader, 2026-11-20, a picture of the Simulator's gold check with the path's
// line visible through it: "make sure mistakes like elements visible behind transparent colors never happen again ever").
// Runs in the page. An element whose own background is see-through (alpha above 0 and under 1) must have nothing painted
// under it but its own ancestors' plain backgrounds: no other element, and no line or shape an ancestor draws with ::before
// or ::after. Returns one line a fault, empty when nothing shows through.
/* eslint-disable no-undef */
module.exports = function seeThroughAudit(root, skip = null) {
  const R = typeof root === "string" ? document.querySelector(root) : root;
  if (!R) return [];
  const alpha = (c) => {
    if (!c || c === "transparent") return 0;
    let m = c.match(/^rgba?\(([^)]+)\)$/);
    if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean); return p.length > 3 ? parseFloat(p[3]) : 1; }
    m = c.match(/\/\s*([\d.]+%?)\s*\)$/); // color(srgb ...  / a), oklab(... / a)
    if (m) return m[1].endsWith("%") ? parseFloat(m[1]) / 100 : parseFloat(m[1]);
    return 1;
  };
  const vis = (el) => { if (skip && el.closest(skip)) return false; const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none" && parseFloat(s.opacity) > 0 && !el.closest("[hidden]"); };
  const painted = (s) => alpha(s.backgroundColor) > 0 || s.backgroundImage !== "none" || ["Top", "Right", "Bottom", "Left"].some((k) => parseFloat(s[`border${k}Width`]) > 0 && s[`border${k}Style`] !== "none" && alpha(s[`border${k}Color`]) > 0);
  const meets = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : ""} "${(el.innerText || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 24)}"`;
  // the box of an element's ::before or ::after placed by position absolute or fixed, from its computed edges and its move
  const pseudoBox = (a, which) => {
    const s = getComputedStyle(a, which);
    if (!s || s.content === "none" || s.content === "normal" || s.display === "none" || !/absolute|fixed/.test(s.position) || !painted(s)) return null;
    const box = a.getBoundingClientRect(), px = (v) => (/px$/.test(v) ? parseFloat(v) : null);
    const w = px(s.width), h = px(s.height);
    if (w === null || h === null) return null;
    const l = px(s.left), r = px(s.right), t = px(s.top), b = px(s.bottom);
    let left = l !== null ? box.left + l : r !== null ? box.right - r - w : box.left;
    let top = t !== null ? box.top + t : b !== null ? box.bottom - b - h : box.top;
    if (s.transform && s.transform !== "none") { const m = new DOMMatrix(s.transform); left += m.e; top += m.f; } // a translate(-50%) moves it
    return { left, top, right: left + w, bottom: top + h };
  };
  // 2026-11-20, a fresh review: points are only found inside the window (each fill is brought into view first), a layer with
  // pointer-events none is not found by a point (they all take points while the audit runs), and a line drawn by a sibling
  // before it counts as much as an ancestor's
  const lift = document.createElement("style");
  lift.textContent = "*, *::before, *::after { pointer-events: auto !important; scroll-behavior: auto !important; }";
  document.head.appendChild(lift);
  const sx = scrollX, sy = scrollY;
  const all = [...document.querySelectorAll("*")];
  const lines = [];
  for (const p of all) for (const which of ["::before", "::after"]) if (getComputedStyle(p, which).content !== "none") lines.push([p, which]);
  const out = [];
  try {
    for (const el of R.querySelectorAll("*")) {
      if (!vis(el)) continue;
      const a = alpha(getComputedStyle(el).backgroundColor);
      if (!(a > 0 && a < 1)) continue;
      el.scrollIntoView({ block: "center", inline: "center" });
      const box = el.getBoundingClientRect();
      // another element painted under it, seen at points inside its box
      const pts = [[0.5, 0.5], [0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].map(([x, y]) => [box.left + x * box.width, box.top + y * box.height]);
      const under = new Set();
      for (const [x, y] of pts) {
        const stack = document.elementsFromPoint(x, y), i = stack.indexOf(el);
        if (i < 0) continue;
        for (const b of stack.slice(i + 1)) { if (b.contains(el) || b === lift) continue; if (painted(getComputedStyle(b)) && vis(b)) under.add(b); }
      }
      for (const b of under) out.push(`${name(el)} shows ${name(b)} through its fill`);
      // a line or a shape drawn by an ancestor or by an element before it, never by its own children
      for (const [p, which] of lines) {
        if (el.contains(p)) continue;
        if (!p.contains(el) && !(p.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
        const q = pseudoBox(p, which);
        if (q && meets(q, box)) out.push(`${name(el)} shows ${name(p)}${which} through its fill`);
      }
    }
  } finally {
    lift.remove();
    scrollTo(sx, sy);
  }
  return [...new Set(out)];
};
