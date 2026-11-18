// The trader, 2026-10-19: "make sure there's no double border in the table, everything one line of border, no overlapping
// borders at all, top, left, right, bottom, everywhere". Every line an element draws (its borders, an inset shadow used as a
// line, an outline is not counted) is collected with where it lies on screen; two lines of different elements that lie on the
// same pixel row (or column) side by side, or one pixel apart, over more than 8 pixels, are a double line. Run in the page:
// page.evaluate(`(${lineAudit.toString()})("#liveTab")`) returns the doubles as words, empty when every line is single.
module.exports = function lineAudit(rootSel) {
  const root = document.querySelector(rootSel);
  if (!root) return ["no " + rootSel];
  const lines = [];
  // what the eye sees: not hidden, not inside a closed panel, not the 1px box of a screen reader text (.sr)
  const visible = (el) => { const r = el.getBoundingClientRect(); if (r.width <= 1 || r.height <= 1 || el.closest(".sr")) return null; if (el.checkVisibility && !el.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true })) return null; return r; };
  const solid = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return false; const p = m[1].split(",").map(Number); return p.length < 4 || p[3] > 0.05; };
  const name = (el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.classList.length ? "." + [...el.classList].slice(0, 2).join(".") : "") + (el.closest("tr") && el.tagName !== "TR" ? ` in tr${el.closest("tr").className ? "." + el.closest("tr").className.split(" ")[0] : ""}` : "");
  for (const el of [root, ...root.querySelectorAll("*")]) {
    const r = visible(el); if (!r) continue;
    const s = getComputedStyle(el);
    const side = (w, st, col) => parseFloat(w) > 0 && st !== "none" && st !== "hidden" && solid(col);
    if (side(s.borderTopWidth, s.borderTopStyle, s.borderTopColor)) lines.push({ el, dir: "h", at: r.top, a: r.left, b: r.right, what: "top border" });
    if (side(s.borderBottomWidth, s.borderBottomStyle, s.borderBottomColor)) lines.push({ el, dir: "h", at: r.bottom - parseFloat(s.borderBottomWidth), a: r.left, b: r.right, what: "bottom border" });
    if (side(s.borderLeftWidth, s.borderLeftStyle, s.borderLeftColor)) lines.push({ el, dir: "v", at: r.left, a: r.top, b: r.bottom, what: "left border" });
    if (side(s.borderRightWidth, s.borderRightStyle, s.borderRightColor)) lines.push({ el, dir: "v", at: r.right - parseFloat(s.borderRightWidth), a: r.top, b: r.bottom, what: "right border" });
    // inset shadows drawn as lines: "inset 0 1px 0 color" (top), "inset 0 -1px 0" (bottom), "inset 1px 0 0" (left), "inset -1px 0 0" (right)
    if (s.boxShadow && s.boxShadow !== "none") {
      for (const part of s.boxShadow.split(/,(?![^(]*\))/)) {
        if (!/inset/.test(part)) continue;
        const nums = (part.replace(/rgba?\([^)]*\)/, "").match(/-?\d+(\.\d+)?px/g) || []).map(parseFloat), [x, y, blur = 0, spread = 0] = nums;
        // a line is 1px; a thicker inset (the 3px bar of the chosen row) is a marker, not a border
        if (blur || spread || Math.max(Math.abs(x), Math.abs(y)) > 1 || !solid((part.match(/rgba?\([^)]*\)/) || ["rgb(0,0,0)"])[0])) continue;
        if (y > 0) lines.push({ el, dir: "h", at: r.top, a: r.left, b: r.right, what: "top inset line" });
        if (y < 0) lines.push({ el, dir: "h", at: r.bottom - 1, a: r.left, b: r.right, what: "bottom inset line" });
        if (x > 0) lines.push({ el, dir: "v", at: r.left, a: r.top, b: r.bottom, what: "left inset line" });
        if (x < 0) lines.push({ el, dir: "v", at: r.right - 1, a: r.top, b: r.bottom, what: "right inset line" });
      }
    }
  }
  // a line under another element (a row scrolled under a sticky footer) is not seen: it counts only where the element is on top
  const shown = (l) => { for (const f of [0.25, 0.5, 0.75]) { const m = l.a + (l.b - l.a) * f, x = l.dir === "h" ? m : l.at + 0.5, y = l.dir === "h" ? l.at + 0.5 : m, hit = document.elementFromPoint(x, y); if (hit && (l.el === hit || l.el.contains(hit) || hit.contains(l.el))) return true; } return false; };
  for (let i = lines.length - 1; i >= 0; i--) if (!shown(lines[i])) lines.splice(i, 1);
  const out = [], seen = new Set();
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const p = lines[i], q = lines[j];
    if (p.dir !== q.dir || p.el === q.el || Math.abs(p.at - q.at) > 1.5) continue;
    if (Math.min(p.b, q.b) - Math.max(p.a, q.a) <= 8) continue;
    // two cells of a table that merges its borders (border-collapse) share one line
    const merged = (el) => /^T[DH]$/.test(el.tagName) && getComputedStyle(el.closest("table")).borderCollapse === "collapse";
    if (merged(p.el) && merged(q.el) && p.el.closest("table") === q.el.closest("table")) continue;
    // a cell's line and its own row's line are one line drawn twice only if both show: a table cell paints over its row
    if (p.el.contains(q.el) || q.el.contains(p.el)) { const outer = p.el.contains(q.el) ? p : q, inner = outer === p ? q : p; if (getComputedStyle(inner.el).backgroundColor !== "rgba(0, 0, 0, 0)" && outer.el.tagName === "TR") continue; }
    const k = `${name(p.el)} ${p.what} | ${name(q.el)} ${q.what}`;
    if (!seen.has(k)) { seen.add(k); out.push(`${Math.round(p.at)}px: ${k}`); }
  }
  return out;
};
