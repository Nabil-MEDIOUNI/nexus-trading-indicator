// The look, measured on the rendered page (look-sweep.spec.js), beside the layout rules of layout-rules.js: what an eye
// finds in a screenshot and a rule on one element's style does not. Each rule returns the elements that break it, named.
//   1. no text over another text   2. no text cut without an ellipsis, by its own box or its panel   3. no box that scrolls by a few pixels only
//   4. a row's buttons one height, 8 px apart   5. the cards of one row one height   6. every control inside its panel
//   7. a number in a table at its right edge, in tabular figures   8. no row or tile that says a dash and nothing else
//   9. an icon beside words that wrap sits on their first line   10. no page wider than the window   11. a table row's words on one line
//   12. a target 24 by 24 px, or alone in its place (WCAG 2.5.8)
//
//   const { lookProblems } = require("./look-rules");
//   expect(await lookProblems(page, "main")).toEqual([]);
async function lookProblems(page, root = "body", { skip = [] } = {}) {
  return page.evaluate(({ root, skip }) => {
    const out = [], scope = document.querySelector(root);
    if (!scope) return [`${root}: not on the page`];
    // the chart and its own controls are drawn and tested by the chart's files
    const SKIP = ["canvas", ".cv-wrap", ".cv-bar", ".cv-foot", ".cv-rail", ".dt-bar", "#dtBar", "#cvChart", "#cvTableWrap", ".sr", ".skip", "dialog:not([open])", "[hidden]", "option", "script", "style", ...skip].join(", ");
    const px = (v) => parseFloat(v) || 0;
    const name = (el) => { const t = (el.textContent || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 40); return `<${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${typeof el.className === "string" && el.className ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}` : ""}> "${t}"`; };
    const shown = (el) => { if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest(SKIP)) return false; const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
    // what every clipping box around an element lets through
    const clipOf = (el) => { const c = { left: -1e9, right: 1e9, top: -1e9, bottom: 1e9 }; for (let p = el; p && p !== document.documentElement; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(s.overflowX + s.overflowY)) { const b = p.getBoundingClientRect(); c.left = Math.max(c.left, b.left); c.right = Math.min(c.right, b.right); c.top = Math.max(c.top, b.top); c.bottom = Math.min(c.bottom, b.bottom); } if (s.position === "fixed") break; } return c; };
    // the layer an element is painted in: a sticky header or an overlay lies over what scrolls under it on purpose
    const layer = (el) => { for (let p = el; p && p !== scope; p = p.parentElement) { const s = getComputedStyle(p); if (/fixed|sticky/.test(s.position) || (s.position === "absolute" && +s.zIndex > 0)) return p; } return null; };
    const all = [...scope.querySelectorAll("*")].filter(shown);

    // 1. text over text
    const lines = [];
    const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const el = n.parentElement;
      if (!n.textContent.trim() || !el || !shown(el)) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      const c = clipOf(el), lay = layer(el);
      // words that run past a box that hides them, with no ellipsis and no way to scroll there
      const cutBy = (b) => { for (let p = el; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.textOverflow === "ellipsis" || /auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1 || s.position === "fixed") return null; if (/hidden|clip/.test(s.overflowX) && b.right > p.getBoundingClientRect().right + 2) return p; } return null; };
      for (const b of r.getClientRects()) {
        if (b.width > 2 && b.height > 4 && b.bottom > c.top && b.top < c.bottom && b.left < c.right && cutBy(b)) out.push(`words cut at their panel's edge: ${name(el)} in ${name(cutBy(b))}`);
        const t = { left: Math.max(b.left, c.left), right: Math.min(b.right, c.right), top: Math.max(b.top, c.top), bottom: Math.min(b.bottom, c.bottom) };
        if (t.right - t.left > 2 && t.bottom - t.top > 4) lines.push({ el, lay, ...t });
      }
    }
    lines.sort((a, b) => a.top - b.top);
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length && lines[j].top < lines[i].bottom - 4; j++) {
      const a = lines[i], b = lines[j];
      if (a.el === b.el || a.lay !== b.lay) continue;
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) out.push(`text over text: ${name(a.el)} and ${name(b.el)}`);
    }
    for (const el of all) {
      const s = getComputedStyle(el), own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      // 2. text cut by its own box with no ellipsis to say so
      if (/hidden|clip/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1 && s.textOverflow !== "ellipsis" && el.textContent.trim() && own) out.push(`text cut at its side: ${name(el)}`);
      if (/hidden|clip/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 3 && s.webkitLineClamp === "none" && own) out.push(`text cut at its foot: ${name(el)}`);
      // 3. a box that scrolls by a few pixels scrolls for no reason
      const upDown = el.scrollHeight - el.clientHeight, side = el.scrollWidth - el.clientWidth;
      if (/auto|scroll/.test(s.overflowY) && upDown > 0 && upDown <= 24 && !el.matches("textarea")) out.push(`scrolls ${upDown}px up and down for no reason: ${name(el)}`);
      if (/auto|scroll/.test(s.overflowX) && side > 0 && side <= 24) out.push(`scrolls ${side}px sideways for no reason: ${name(el)}`);
      // only a table, a row of tabs or a strip of cards may scroll sideways: a panel that scrolls both ways hides words (WCAG 1.4.10, Reflow)
      else if (/auto|scroll/.test(s.overflowX) && side > 24 && !el.matches(".tbl-wrap, .review-seg, .seg, .tabs, [role=tablist], nav, .kz-cards, #mkStats") && !(el.matches("#liveTab .views") && el.querySelector("tr[data-id]"))) out.push(`scrolls ${side}px sideways: ${name(el)}`);
    }
    // 4. the buttons of one row: one height, 8 px apart (a segmented switch and a list's joined rows are one control)
    const JOINED = ".review-seg, .seg, .tabs, [role=tablist], [role=group].joined, .review-grade, .review-path, nav, ol, ul, table .grp-row, .menu, [role=menu], .day-seg, .stepper, [role=radiogroup]";
    const drawn = (e) => { const s = getComputedStyle(e); return px(s.borderTopWidth) > 0 && s.borderTopColor !== "rgba(0, 0, 0, 0)" || (s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.backgroundColor !== "transparent"); };
    const btns = all.filter((e) => e.matches("button.btn, a.btn, button.icon-btn, select, input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden])") && drawn(e) && !e.closest(JOINED));
    for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) {
      const a = btns[i], b = btns[j];
      const near = a.parentElement === b.parentElement || a.parentElement.parentElement === b.parentElement.parentElement;
      if (!near) continue;
      const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(), overY = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top), overX = Math.min(p.right, q.right) - Math.max(p.left, q.left);
      const gapX = Math.max(p.left, q.left) - Math.min(p.right, q.right), gapY = Math.max(p.top, q.top) - Math.min(p.bottom, q.bottom);
      if (overY > 8 && gapX > -1 && gapX < 7.5) out.push(`controls ${gapX.toFixed(0)}px apart: ${name(a)} and ${name(b)}`);
      if (overX > 8 && gapY > -1 && gapY < 7.5) out.push(`controls ${gapY.toFixed(0)}px apart, one above the other: ${name(a)} and ${name(b)}`);
      if (overY > 8 && gapX < 40 && Math.abs(p.height - q.height) > 1) out.push(`controls of ${p.height.toFixed(0)} and ${q.height.toFixed(0)}px in one row: ${name(a)} and ${name(b)}`);
    }
    // 5. the cards of one row have one height
    const CARD = ".rp-card, .rp-tile, .sim-card, .set-card, .ac-lane, .kz, .acct-cell, .tr-ex";
    for (const el of all) {
      if (!/grid|flex/.test(getComputedStyle(el).display)) continue;
      const cards = [...el.children].filter((k) => k.matches(CARD) && shown(k)).map((k) => ({ k, r: k.getBoundingClientRect() }));
      for (let i = 1; i < cards.length; i++) { const a = cards[i - 1], b = cards[i]; if (Math.abs(a.r.top - b.r.top) < 2 && Math.abs(a.r.bottom - b.r.bottom) > 1.5) out.push(`cards of one row ${Math.abs(a.r.bottom - b.r.bottom).toFixed(0)}px unlike in height: ${name(a.k)} and ${name(b.k)}`); }
    }
    // 6. a control stays inside its panel and the window (a row of tabs that scrolls sideways on a phone holds its own)
    const inScroller = (el, end) => { for (let p = el.parentElement; p && p !== end; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 24) return true; return false; };
    const vw = document.documentElement.clientWidth;
    for (const el of all.filter((e) => e.matches("button, a.btn, input, select, textarea, .pill"))) {
      const p = el.parentElement.closest(`${CARD}, dialog, td, .empty-state, main`); if (!p || inScroller(el, p)) continue;
      const r = el.getBoundingClientRect(), b = p.getBoundingClientRect();
      if (p.matches("main") ? r.right > vw + 1 && clipOf(el).right > vw + 1 : (r.left < b.left - 1 || r.right > b.right + 1 || r.bottom > b.bottom + 1 && !p.matches("td") && getComputedStyle(p).overflowY === "visible")) if (clipOf(el.parentElement).right >= r.right || !el.closest(".tbl-wrap")) out.push(`leaves its panel: ${name(el)} in ${name(p)}`);
    }
    // 7. numbers of a table, 8. a lonely dash
    for (const el of all.filter((e) => e.matches("td, .rp-v, dd"))) {
      const t = el.textContent.trim();
      // a dash beside other values reads as "none" (its aria-label says so). A row or a tile that says a dash and nothing else is blank
      if (/^[-\u2212\u2013\u2014]$/.test(t) && (el.matches(".rp-v") || (el.closest("tr, dl") || el).textContent.trim() === t)) out.push(`a lonely dash: ${name(el)}`);
      const s = getComputedStyle(el);
      if (el.matches("td") && s.display === "table-cell" && /^[+\u2212-]?\d[\d,]*(\.\d+)?\s?(R|%)?$/.test(t)) {
        if (!/right|end/.test(s.textAlign)) out.push(`a number not at its column's right: ${name(el)} in ${name(el.closest("table"))}`);
        const deep = getComputedStyle(el.querySelector("*") || el);
        if (!/tabular/.test(s.fontVariantNumeric + deep.fontVariantNumeric)) out.push(`a number not in tabular figures: ${name(el)} in ${name(el.closest("table"))}`);
      }
    }
    // 9. an icon beside words that wrap
    for (const ic of all.filter((e) => e.matches("svg.ic"))) {
      const p = ic.parentElement; if (getComputedStyle(p).display.indexOf("flex") < 0 || getComputedStyle(p).flexDirection.startsWith("column") || p.matches(".empty-state-ic")) continue;
      const mine = lines.filter((l) => p.contains(l.el)); if (mine.length < 2) continue;
      const tops = [...new Set(mine.map((l) => Math.round(l.top / 6)))]; if (tops.length < 2) continue;
      const one = mine[0].el; if (!mine.every((l) => l.el === one)) continue; // one text that wraps, never a title over its note
      const r = ic.getBoundingClientRect(), mid = (r.top + r.bottom) / 2; if (mid < mine[0].top - 2 || mid > mine[0].bottom + 2) out.push(`an icon off the first line of its words: ${name(p)}`);
    }
    // 11. a row's words stand on one line: in cells with one line of the same size, the line's middle is the same
    for (const tr of all.filter((e) => e.matches("tbody tr") && getComputedStyle(e).display === "table-row")) {
      const ones = [...tr.children].map((c) => { const l = lines.filter((x) => c.contains(x.el)); return l.length && l.every((x) => Math.abs(x.top - l[0].top) < 6) ? { c, l: l[0], fs: getComputedStyle(l[0].el).fontSize, ff: getComputedStyle(l[0].el).fontFamily } : null; }).filter(Boolean);
      for (let i = 1; i < ones.length; i++) { const a = ones[0], b = ones[i]; if (a.fs !== b.fs || a.ff !== b.ff) continue; const d = Math.abs((a.l.top + a.l.bottom) / 2 - (b.l.top + b.l.bottom) / 2); if (d > 1.2) { out.push(`a row's words ${d.toFixed(1)}px off one line: ${name(b.c)} in ${name(tr.closest("table"))}`); break; } }
    }
    // 12. a target is 24 by 24 px or more (WCAG 2.5.8), a link inside a sentence is not held to it
    for (const el of all.filter((e) => e.matches("button, [role=button], select, summary, input[type=checkbox], input[type=radio]"))) {
      const label = el.matches("input") && el.closest("label"), r = (label || el).getBoundingClientRect(), s = getComputedStyle(el);
      if ((r.height < 23.5 || r.width < 23.5) && s.display !== "inline") {
        // a small target passes when a circle of 24 px on its middle meets no other target
        const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
        const near = all.some((o) => o !== el && o.matches("button, a, select, summary, input") && !o.contains(el) && !el.contains(o) && (() => { const b = o.getBoundingClientRect(), dx = Math.max(b.left - x, 0, x - b.right), dy = Math.max(b.top - y, 0, y - b.bottom); return Math.hypot(dx, dy) < 12; })());
        if (near) out.push(`a target of ${r.width.toFixed(0)} by ${r.height.toFixed(0)}px beside another: ${name(el)}`);
      }
    }
    // 10. the page
    const de = document.documentElement;
    if (de.scrollWidth > de.clientWidth + 1) out.push(`the page scrolls sideways by ${de.scrollWidth - de.clientWidth}px`);
    // on a phone the bar at the foot lies over the page: its last lines are scrolled clear of it, whatever their height
    const down = de.scrollHeight - de.clientHeight; if (down > 0 && down <= 24 && innerWidth > 767) out.push(`the page scrolls ${down}px for no reason`);
    return [...new Set(out)];
  }, { root, skip });
}
module.exports = { lookProblems };
