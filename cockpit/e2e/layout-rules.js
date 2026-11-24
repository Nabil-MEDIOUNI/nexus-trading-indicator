// The layout rules of every Simulator page (docs/simulator-plan.md, phase 10, item 1), checked on the rendered page. The
// trader found these by eye, one by one: a border under a table's last row, an R value against a card's edge, figures with
// no gap between their rows, a line of text against a divider, a row that leads somewhere and cannot be clicked. Each rule
// returns the elements that break it, named so a failure says where.
//
//   const { layoutProblems } = require("./layout-rules");
//   expect(await layoutProblems(page, "#simulatorBody")).toEqual([]);
async function layoutProblems(page, root = "body", { skip = [] } = {}) {
  return page.evaluate(({ root, skip }) => {
    const out = [];
    const scope = document.querySelector(root);
    if (!scope) return [`${root}: not on the page`];
    const SKIP = [".review-chart", "#simChart", ".cv-wrap", "canvas", "svg", "dialog:not([open])", ...skip].join(", ");
    // what a closed <details> holds is laid out by Chrome but never shown: only its summary is on the page
    const folded = (el) => { const d = el.closest("details:not([open])"); if (!d) return false; const sm = el.closest("summary"); return !(sm && sm.parentElement === d); };
    const seen = (el) => { if (folded(el)) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
    const name = (el) => { const id = el.id ? `#${el.id}` : ""; const cls = [...el.classList].slice(0, 2).map((c) => `.${c}`).join(""); const t = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40); return `${el.tagName.toLowerCase()}${id}${cls} "${t}"`; };
    const px = (v) => parseFloat(v) || 0;
    const textRects = (el) => {
      const rs = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!n.textContent.trim() || (n.parentElement && (n.parentElement.closest(SKIP) || !seen(n.parentElement)))) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        // text a scroll box hides (a wide table scrolled sideways) is not on the page where it would touch an edge
        let box = n.parentElement, clip = null;
        for (; box && box !== el.parentElement; box = box.parentElement) { const o = getComputedStyle(box).overflowX; if (o === "auto" || o === "scroll" || o === "hidden") { clip = box.getBoundingClientRect(); break; } }
        for (const b of r.getClientRects()) if (b.width > 0 && b.height > 0 && (!clip || (b.left >= clip.left - 1 && b.right <= clip.right + 1))) rs.push(b);
      }
      return rs;
    };
    // what is drawn of an element: its text and its controls, never its padding (a row's padding is a gap)
    const ink = (el) => {
      const rs = textRects(el);
      for (const c of el.querySelectorAll("button, input, select, textarea, img, .btn, .pill")) if (seen(c) && !c.closest(SKIP)) rs.push(c.getBoundingClientRect());
      if (el.matches("button, input, select, textarea, img, .btn, .pill")) rs.push(el.getBoundingClientRect());
      if (!rs.length) return null;
      return { top: Math.min(...rs.map((r) => r.top)), bottom: Math.max(...rs.map((r) => r.bottom)), left: Math.min(...rs.map((r) => r.left)), right: Math.max(...rs.map((r) => r.right)) };
    };
    const all = [...scope.querySelectorAll("*")].filter((el) => !el.closest(SKIP) && seen(el));

    // 1. a table inside a card: no border under its last row, none over its first
    for (const t of all.filter((el) => el.matches("table") && el.closest(".rp-card, .sim-card"))) {
      const rows = [...t.querySelectorAll(":scope > tbody > tr")].filter(seen);
      const last = rows[rows.length - 1];
      if (last) for (const c of last.children) if (seen(c) && px(getComputedStyle(c).borderBottomWidth) > 0) { out.push(`border under the last row: ${name(c)}`); break; }
      if (last && px(getComputedStyle(last).borderBottomWidth) > 0) out.push(`border under the last row: ${name(last)}`);
    }
    // 2. a row that leads somewhere is clickable on its whole width
    for (const tr of all.filter((el) => el.matches("tbody tr") && el.querySelector("a[href]:not(.btn)"))) {
      if (!tr.matches("[data-open]") || getComputedStyle(tr).cursor !== "pointer") out.push(`a row with a link that is not clickable as a whole: ${name(tr)}`);
    }
    // 3. a container with a border keeps its text off that border: 8px at least (a card's edge, a divider)
    for (const el of all) {
      if (el.matches("button, input, select, textarea, a.btn, .btn, .pill, .chip, label, summary, .menu-item, th, td, tr, li, hr, .skel-bar, .kbd, kbd, code, mark") || el.closest(".pill, .btn")) continue;
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 28) continue;
      const sides = [["top", px(cs.borderTopWidth)], ["bottom", px(cs.borderBottomWidth)], ["left", px(cs.borderLeftWidth)], ["right", px(cs.borderRightWidth)]].filter(([, w]) => w > 0);
      if (!sides.length) continue;
      const rs = textRects(el);
      for (const [side, w] of sides) {
        const edge = side === "top" ? r.top + w : side === "bottom" ? r.bottom - w : side === "left" ? r.left + w : r.right - w;
        const near = rs.map((b) => (side === "top" ? b.top - edge : side === "bottom" ? edge - b.bottom : side === "left" ? b.left - edge : edge - b.right)).filter((d) => d > -2);
        const least = Math.min(...near);
        if (near.length && least < 8) { out.push(`text ${least.toFixed(0)}px from the ${side} border: ${name(el)}`); break; }
      }
    }
    // 4. a card's padding: the same left and right, the same top and bottom
    for (const el of all.filter((e) => e.matches(".rp-card, .sim-card"))) {
      const cs = getComputedStyle(el);
      if (px(cs.paddingLeft) !== px(cs.paddingRight) || px(cs.paddingTop) !== px(cs.paddingBottom)) out.push(`uneven padding (${cs.padding}): ${name(el)}`);
    }
    // 5. two blocks of text one above the other never touch: 4px at least between siblings
    for (const el of all) {
      const kids = [...el.children].filter((k) => seen(k) && !k.closest(SKIP) && k.textContent.trim() && !["absolute", "fixed"].includes(getComputedStyle(k).position));
      if (kids.length < 2 || el.matches("tr, thead, tbody, table, ol.steps, p, span, b, a, button, label, h1, h2, h3, h4, h5, h6, summary, .crumbs ol, .sim-acts, .review-btns, .btn, .pill")) continue;
      // a label over its value (a figure's name and its number) belongs together: 2px is its wireframe's gap
      const pair = kids.length === 2 && parseFloat(getComputedStyle(kids[0]).fontSize) !== parseFloat(getComputedStyle(kids[1]).fontSize); // or a heading over its note
      const least = pair ? 1.5 : 4;
      const boxes = kids.map((k) => ({ k, r: ink(k) })).filter((b) => b.r);
      for (const a of boxes) for (const b of boxes) {
        if (a === b) continue;
        const overlapX = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const gap = b.r.top - a.r.bottom;
        if (overlapX > 8 && gap >= -0.5 && gap < least && getComputedStyle(a.k).display !== "inline" && getComputedStyle(b.k).display !== "inline") { out.push(`${gap.toFixed(0)}px between ${name(a.k)} and ${name(b.k)}`); }
      }
    }
    // 7. a word is never split across lines (a squeezed column breaks "Day 1, Buy" a letter a line)
    {
      const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const el = n.parentElement;
        if (!el || el.closest(SKIP) || !seen(el) || !n.textContent.trim()) continue;
        const re = /\S+/g;
        let m;
        while ((m = re.exec(n.textContent))) {
          if (m[0].length < 2 || /[\/@.-]/.test(m[0])) continue; // a long address or a path may wrap where it must
          const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
          const rows = new Set([...r.getClientRects()].filter((b) => b.width > 0).map((b) => Math.round(b.top)));
          const wide = [...r.getClientRects()].reduce((t, b) => t + b.width, 0);
          const room = (el.closest("td, th, li, p, div, section") || el).clientWidth;
          if (rows.size > 1 && wide < room - 1) { out.push(`a word split across lines: "${m[0]}" in ${name(el)}`); break; }
        }
      }
    }
    // 6. nothing wider than the page
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`the page scrolls sideways: ${document.documentElement.scrollWidth} > ${innerWidth}`);
    return [...new Set(out)];
  }, { root, skip });
}

module.exports = { layoutProblems };
