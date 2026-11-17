// The Review's spacing audit (the trader, 2026-10-11: "all elements and text in review page has to have good spacing between
// other elements and good font size, don't let buttons or text etc. be touching or almost touching"). Runs in the page.
// For each pair of visible elements (not nested, not scrolled out of view) the gap between what the eye sees: an element with
// a border, a background or a shadow by its box, any other by its text's own lines (its padding is space). Returns the pairs
// closer than min px, every text under minFont px, and every text cut off with an ellipsis or by its box.
// Joined controls (a segmented switch, the grade buttons, the path's steps) and one line of inline text are skipped.
/* eslint-disable no-undef */
module.exports = function spacingAudit(root, min = 6, minFont = 11, skip = null) {
  // skip: a selector of parts drawn by a library of their own (the chart's canvas and axes), not measured
  const R = typeof root === "string" ? document.querySelector(root) : root;
  if (!R) return { near: [], small: [], cut: [] };
  const SEL = "button, input, textarea, select, a, summary, h3, h4, h5, h6, p, li, label, img, .review-grade, .review-res";
  const clipOk = (el, r) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|hidden|scroll)/.test(s.overflowY + s.overflowX)) { const q = p.getBoundingClientRect(); if (r.bottom <= q.top + 1 || r.top >= q.bottom - 1 || r.right <= q.left + 1 || r.left >= q.right - 1) return false; }
    }
    return true;
  };
  const vis = (el) => { if (skip && el.closest(skip)) return false; const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 2 && r.height > 2 && s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0" && !el.closest("[hidden]") && !(el.parentElement && el.parentElement.closest("details:not([open])") && !el.closest("summary")) && clipOk(el, r); };
  const painted = (s) => (s.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor)) || ["Top", "Right", "Bottom", "Left"].some((k) => parseFloat(s[`border${k}Width`]) > 0 && s[`border${k}Style`] !== "none") || s.boxShadow !== "none";
  const edge = (el) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (painted(s) || /INPUT|TEXTAREA|SELECT|IMG/.test(el.tagName)) return r;
    // what is seen of an unpainted element: its painted children and its text, by their own boxes
    const parts = [];
    for (const c of el.querySelectorAll("*")) { const cs = getComputedStyle(c); if ((painted(cs) || /INPUT|TEXTAREA|SELECT|IMG|svg/i.test(c.tagName)) && vis(c)) parts.push(c.getBoundingClientRect()); }
    const range = document.createRange(), walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const folded = (t) => { const p = t.parentElement; return !!(p && p.closest("details:not([open])") && !p.closest("summary")); }; // inside a closed fold: not on screen
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { if (!n.textContent.trim() || folded(n)) continue; range.selectNodeContents(n); for (const q of range.getClientRects()) if (q.width > 0) parts.push(q); }
    if (!parts.length) return r;
    return { left: Math.min(...parts.map((q) => q.left)), right: Math.max(...parts.map((q) => q.right)), top: Math.min(...parts.map((q) => q.top)), bottom: Math.max(...parts.map((q) => q.bottom)) };
  };
  const joined = (el) => el.closest(".review-seg, [role=tablist], .review-verdict, .review-path, .review-replies, .review-chips");
  // rows of one divided list (the trades: a line between rows, the padding inside each) meet edge to edge by design
  const rows = (el) => el.closest(".review-items, .day-log"); // Today's log is a divided list too
  const els = [...R.querySelectorAll(SEL)].filter(vis);
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : ""} "${(el.innerText || el.value || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 32)}"`;
  // only what is seen: an element half scrolled out of a scrolling parent counts by its visible part
  const clip = (el, q) => {
    let r = { left: q.left, right: q.right, top: q.top, bottom: q.bottom };
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|hidden|scroll)/.test(s.overflowY + s.overflowX)) { const c = p.getBoundingClientRect(); r = { left: Math.max(r.left, c.left), right: Math.min(r.right, c.right), top: Math.max(r.top, c.top), bottom: Math.min(r.bottom, c.bottom) }; }
    }
    return r;
  };
  const E = new Map(els.map((el) => [el, clip(el, edge(el))]));
  const near = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i], b = els[j];
    if (a.contains(b) || b.contains(a)) continue;
    if (joined(a) && joined(a) === joined(b) && a.tagName === "BUTTON" && b.tagName === "BUTTON") continue;
    if (rows(a) && rows(a) === rows(b)) continue;
    const A = E.get(a), B = E.get(b);
    const xo = Math.min(A.right, B.right) - Math.max(A.left, B.left), yo = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
    let gap = null;
    if (xo > 2 && yo <= 0) gap = Math.max(B.top - A.bottom, A.top - B.bottom);
    else if (yo > 2 && xo <= 0) gap = Math.max(B.left - A.right, A.left - B.right);
    else if (xo > 2 && yo > 2) gap = -1;
    if (gap === null || gap >= min - 0.5) continue;
    const sa = getComputedStyle(a), sb = getComputedStyle(b);
    if (Math.abs(A.top - B.top) < 2 && a.parentElement === b.parentElement && sa.display.startsWith("inline") && sb.display.startsWith("inline") && !/BUTTON|INPUT|SELECT/.test(a.tagName + b.tagName)) continue;
    near.push(`${gap.toFixed(1)}px ${name(a)} | ${name(b)}`);
  }
  const small = new Set(), cut = new Set();
  const walk = document.createTreeWalker(R, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const p = n.parentElement; if (!p || !n.textContent.trim() || !vis(p) || p.closest("svg")) continue;
    const s = getComputedStyle(p);
    if (parseFloat(s.fontSize) < minFont) small.add(`${s.fontSize} ${name(p)}`);
    if ((s.textOverflow === "ellipsis" && p.scrollWidth > p.clientWidth + 1) || (s.overflowX === "hidden" && p.scrollWidth > p.clientWidth + 1)) cut.add(name(p));
  }
  // an empty field's placeholder against its box (2026-10-12: "Add your own" stood as "Add your ow")
  for (const el of R.querySelectorAll("input[placeholder], textarea[placeholder]")) {
    if (!vis(el) || el.value || el.tagName === "TEXTAREA") continue;
    const s = getComputedStyle(el), c2 = document.createElement("canvas").getContext("2d"); c2.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    if (c2.measureText(el.placeholder).width > el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) + 1) cut.add(name(el) + ` placeholder "${el.placeholder}"`);
  }
  // a select's chosen text against its box
  const ctx = document.createElement("canvas").getContext("2d");
  for (const el of R.querySelectorAll("select")) {
    if (!vis(el)) continue;
    const s = getComputedStyle(el); ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const text = el.options[el.selectedIndex] ? el.options[el.selectedIndex].text : "";
    if (ctx.measureText(text).width > el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) + 1) cut.add(name(el) + ` "${text}"`);
  }
  // text out of its box (2026-10-11: "look on how text is broken", a wait line ran out of its card): every line of text lies
  // inside its nearest painted or clipping box
  const boxOf = (el) => { for (let p = el; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (painted(s) || /(auto|hidden|scroll|clip)/.test(s.overflowX)) return p; } return null; };
  const rg = document.createRange(), tw = document.createTreeWalker(R, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const p = n.parentElement; if (!p || !n.textContent.trim() || !vis(p) || p.closest("svg")) continue;
    const b = boxOf(p); if (!b) continue;
    const q = b.getBoundingClientRect(); rg.selectNodeContents(n);
    for (const r of rg.getClientRects()) if (r.width > 0 && (r.right > q.right + 1 || r.left < q.left - 1)) { cut.add(`out of its box: ${name(p)}`); break; }
  }
  // the room inside a card (2026-10-11: "no spacing being applied at the bottom, no breathing space"): a painted block that holds
  // other blocks keeps at least `min` px between its edge and what it holds, and about as much below as above
  const room = [];
  for (const c of R.querySelectorAll("div, section, article, aside, li, dialog, form, details")) {
    if (!vis(c) || joined(c) || c.matches("button, .review-msg *, [role=tabpanel], main, body > *, aside, .review")) continue; // a page or a tab panel is the frame, no card (the review page's frame too: since 2026-11-08 an empty list's frame on a tablet is as tall as its words, its panels run to its edges)
    const s = getComputedStyle(c); if (!/^(block|flex|grid|list-item)$/.test(s.display)) continue;
    // a card: a fill of its own, a border all round or a shadow (a section with a dividing line is no card)
    const fill = s.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor), ring = ["Top", "Right", "Bottom", "Left"].every((k) => parseFloat(s[`border${k}Width`]) > 0 && s[`border${k}Style`] !== "none");
    if (!(fill || ring || s.boxShadow !== "none") || c === R) continue;
    // whole in view only: a card half scrolled out is measured when it is scrolled in
    const cr = c.getBoundingClientRect(), vis2 = clip(c, cr); if (vis2.top > cr.top + 1 || vis2.bottom < cr.bottom - 1) continue;
    const kids = [...c.children].filter((k) => vis(k) && getComputedStyle(k).position !== "absolute"); if (!kids.length) continue;
    const r = c.getBoundingClientRect(); if (r.height < 36 || r.height > innerHeight * 0.5) continue; // a panel or the page's frame is no card
    const bt = parseFloat(s.borderTopWidth) || 0, bb = parseFloat(s.borderBottomWidth) || 0;
    const parts = kids.map((k) => edge(k));
    const top = Math.min(...parts.map((q) => q.top)) - (r.top + bt), bottom = r.bottom - bb - Math.max(...parts.map((q) => q.bottom));
    if (s.overflowY !== "visible" && c.scrollHeight > c.clientHeight + 1) continue; // a scrolling list: its room is its scroll
    if (top < min - 0.5 || bottom < min - 0.5) room.push(`${top.toFixed(0)}px above, ${bottom.toFixed(0)}px below: ${name(c)}`);
    else if (Math.abs(top - bottom) > 12) room.push(`uneven, ${top.toFixed(0)}px above and ${bottom.toFixed(0)}px below: ${name(c)}`);
  }
  return { near: [...new Set(near)], small: [...small], cut: [...cut], room: [...new Set(room)] };
};
