// The layout rules of every Simulator page (the old plan (git 118643b9^), phase 10, item 1), checked on the rendered page. The
// trader found these by eye, one by one: a border under a table's last row, an R value against a card's edge, figures with
// no gap between their rows, a line of text against a divider, a row that leads somewhere and cannot be clicked. Each rule
// returns the elements that break it, named so a failure says where.
//
//   const { layoutProblems } = require("./layout-rules");
//   expect(await layoutProblems(page, "#simulatorBody")).toEqual([]);
async function layoutProblems(page, root = "body", { skip = [], noUpper = true } = {}) {
  return page.evaluate(({ root, skip, noUpper }) => {
    const out = [];
    const scope = document.querySelector(root);
    if (!scope) return [`${root}: not on the page`];
    const SKIP = [".review-chart", "#simChart", ".cv-wrap", "canvas", "svg:not(.ic)", "dialog:not([open])", ...skip].join(", "); // an icon is drawn content, a chart is not
    // what a closed <details> holds is laid out by Chrome but never shown: only its summary is on the page
    const folded = (el) => { const d = el.closest("details:not([open])"); if (!d) return false; const sm = el.closest("summary"); return !(sm && sm.parentElement === d); };
    // text only for a screen reader (.sr: one pixel, clipped) is never on the page
    const hiddenForEyes = (el) => !!el.closest(".sr, .sr-only, .visually-hidden") || (() => { const r = el.getBoundingClientRect(); return r.width <= 1 || r.height <= 1; })();
    const seen = (el) => { if (folded(el) || hiddenForEyes(el)) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
    const name = (el) => { const id = el.id ? `#${el.id}` : ""; const cls = [...el.classList].slice(0, 2).map((c) => `.${c}`).join(""); const t = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40); return `${el.tagName.toLowerCase()}${id}${cls} "${t}"`; };
    const px = (v) => parseFloat(v) || 0;
    const textRects = (el) => {
      const rs = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!n.textContent.trim() || (n.parentElement && (n.parentElement.closest(SKIP) || !seen(n.parentElement)))) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        // text a scroll box hides (a wide table scrolled sideways) is not on the page where it would touch an edge
        let box = n.parentElement, clip = null;
        // every clipping box up to the element, not the first alone: a cell that hides its overflow inside a list that scrolls
        // shows only what both let through (2026-12-09: an empty state scrolled below the Live list was measured as on the page)
        for (; box && box !== el.parentElement; box = box.parentElement) {
          const cs = getComputedStyle(box);
          if (!/auto|scroll|hidden/.test(cs.overflowX + cs.overflowY)) continue;
          const b = box.getBoundingClientRect();
          clip = clip ? { left: Math.max(clip.left, b.left), right: Math.min(clip.right, b.right), top: Math.max(clip.top, b.top), bottom: Math.min(clip.bottom, b.bottom) } : { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
        }
        for (const b of r.getClientRects()) if (b.width > 0 && b.height > 0 && (!clip || (b.left >= clip.left - 1 && b.right <= clip.right + 1 && b.top >= clip.top - 1 && b.bottom <= clip.bottom + 1))) rs.push(b);
      }
      return rs;
    };
    // what is drawn of an element: its text and its controls, never its padding (a row's padding is a gap)
    const ink = (el) => {
      const rs = textRects(el);
      // a control counts by its box only when its box is drawn (a border or a background): a bare text button counts by its text
      const drawn = (c) => { if (c.matches("img, svg.ic, input, select, textarea")) return true; const cs = getComputedStyle(c); return parseFloat(cs.borderLeftWidth) > 0 || (cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent"); };
      for (const c of el.querySelectorAll("button, input, select, textarea, img, .btn, .pill, svg.ic")) if (seen(c) && !c.closest(SKIP) && drawn(c)) rs.push(c.getBoundingClientRect());
      if (el.matches("button, input, select, textarea, img, .btn, .pill") && drawn(el)) rs.push(el.getBoundingClientRect());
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
      // the rows of a list that scrolls inside this box run to the scroll box's edge by nature: never measured against it
      const scrollers = [...el.querySelectorAll("*")].filter((d) => { const c = getComputedStyle(d); return (/auto|scroll/.test(c.overflowY) && d.scrollHeight > d.clientHeight + 1) || (/auto|scroll/.test(c.overflowX) && d.scrollWidth > d.clientWidth + 1); }); // up and down, or sideways
      const rs = textRects(el).filter((b) => !scrollers.some((d) => { const r = d.getBoundingClientRect(); return b.top >= r.top - 1 && b.bottom <= r.bottom + 1 && b.left >= r.left - 1 && b.right <= r.right + 1; }));
      for (const [side, w] of sides) {
        const edge = side === "top" ? r.top + w : side === "bottom" ? r.bottom - w : side === "left" ? r.left + w : r.right - w;
        const near = rs.map((b) => (side === "top" ? b.top - edge : side === "bottom" ? edge - b.bottom : side === "left" ? b.left - edge : edge - b.right)).filter((d) => d > -2);
        const least = Math.min(...near);
        if (near.length && least < 8) { out.push(`text ${least.toFixed(0)}px from the ${side} border: ${name(el)}`); break; }
      }
    }
    // 4. a card's padding: the same left and right, the same top and bottom
    for (const el of all.filter((e) => e.matches(".rp-card, .sim-card, .set-card, .rp-tile, [class*='-card']"))) {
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
    // 8. a table's column lines up across its rows, at the edge its cells are set to (the trader, 2026-11-24: the "..."
    // of each row at another place). A table laid out as a list of rows on a phone has no columns to line up
    for (const t of all.filter((el) => el.matches("table"))) {
      const rows = [...t.querySelectorAll(":scope > tbody > tr")].filter((r) => seen(r) && getComputedStyle(r).display === "table-row");
      if (rows.length < 2) continue;
      const cols = Math.max(...rows.map((r) => r.children.length));
      for (let i = 0; i < cols; i++) {
        const cells = rows.map((r) => r.children[i]).filter((c) => c && seen(c) && c.colSpan === 1);
        const boxes = cells.map((c) => ({ c, r: ink(c), a: getComputedStyle(c).textAlign })).filter((x) => x.r);
        if (boxes.length < 2) continue;
        const side = /right|end/.test(boxes[0].a) ? "right" : /center/.test(boxes[0].a) ? "center" : "left";
        const at = (x) => (side === "right" ? x.r.right : side === "center" ? (x.r.left + x.r.right) / 2 : x.r.left);
        const xs = boxes.map(at), spread = Math.max(...xs) - Math.min(...xs);
        if (spread > 1.5) out.push(`column ${i + 1} not lined up at its ${side} edge (${spread.toFixed(0)}px): ${name(t)}`);
        // the controls of a column: the last button of each row's cell at one place (its left or its right edge)
        const lasts = cells.map((c) => [...c.querySelectorAll("button, a.btn, a.link")].filter(seen).pop()).filter(Boolean).map((b) => b.getBoundingClientRect());
        if (lasts.length >= 2) {
          const sl = Math.max(...lasts.map((r) => r.left)) - Math.min(...lasts.map((r) => r.left));
          const sr = Math.max(...lasts.map((r) => r.right)) - Math.min(...lasts.map((r) => r.right));
          if (sl > 1.5 && sr > 1.5) out.push(`the buttons of column ${i + 1} not lined up (${Math.min(sl, sr).toFixed(0)}px): ${name(t)}`);
        }
      }
    }
    // 9. no uppercase label (the Reviews page's small capitals are not the Simulator's look)
    if (noUpper) for (const el of all) {
      if (getComputedStyle(el).textTransform === "uppercase" && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { out.push(`an uppercase label: ${name(el)}`); }
    }
    // 10. the blocks of one column start at one left edge: a block standing in from its siblings by a few pixels is a slip
    // (the day's figures 20px in from their section). Lists, quotes, messages and form rows keep their own indent
    for (const el of all) {
      const cs = getComputedStyle(el);
      if (!(cs.display === "block" || cs.display === "grid" || (cs.display === "flex" && cs.flexDirection.startsWith("column")))) continue;
      if (el.matches("ul, ol, dl, li, table, tr, td, th, blockquote, .review-msg, .review-conv, form, fieldset, label, details, summary, .sim-acts, .review-btns, nav, .crumbs")) continue;
      const kids = [...el.children].filter((k) => seen(k) && !k.closest(SKIP) && !k.matches("ul, ol, dl, .review-msg, .review-conv, blockquote, hr, [role=separator]") && !k.querySelector(".empty-state") && !["absolute", "fixed"].includes(getComputedStyle(k).position)); // an empty state is centred, it has no left edge
      if (cs.textAlign === "center") continue; // centred text has no left edge to line up (an empty state)
      // a block drawn as a box (a border or a background) starts at its own edge, never at the text inside its padding
      const boxed = (k) => { const c = getComputedStyle(k); return parseFloat(c.borderLeftWidth) > 0 || (c.backgroundColor !== "rgba(0, 0, 0, 0)" && c.backgroundColor !== "transparent"); };
      // text with text: a block drawn as a box (a border or a background) is held by the box rules, never here
      // what is drawn of a block: its text, its icons, its drawn controls and the cards inside it (a card counts by its edge)
      const drawnLeft = (k) => {
        const rs = [...ink(k) ? [ink(k)] : []];
        for (const d of k.querySelectorAll(":scope > *, :scope > * > *")) if (seen(d) && boxed(d) && !d.matches("button, a, .btn, .pill, input, select, textarea")) rs.push(d.getBoundingClientRect());
        return rs.length ? { left: Math.min(...rs.map((b) => b.left)), right: Math.max(...rs.map((b) => b.right)), top: Math.min(...rs.map((b) => b.top)), bottom: Math.max(...rs.map((b) => b.bottom)) } : null;
      };
      const boxes = kids.filter((k) => getComputedStyle(k).textAlign !== "center" && !boxed(k)).map((k) => ({ k, r: drawnLeft(k) })).filter((x) => x.r);
      if (boxes.length < 2) continue;
      // only blocks one above the other (a row of things side by side has its own lefts)
      const stacked = boxes.every((x, i) => i === 0 || (x.r.top >= boxes[i - 1].r.top - 1 && !(x.r.top < boxes[i - 1].r.bottom - 1 && x.r.left > boxes[i - 1].r.right)));
      if (!stacked) continue;
      const base = Math.min(...boxes.map((x) => x.r.left));
      for (const x of boxes) {
        const d = x.r.left - base;
        if (d > 2.5 && d < 40 && el.getBoundingClientRect().width > 200) { out.push(`${d.toFixed(0)}px in from its column's left edge: ${name(x.k)}`); break; }
      }
    }
    // 11. two boxes side by side or one above the other (a border or a background each) never touch: 8px at least
    // between them (the trader, 2026-11-24: a card added beside a grid touched the card above it)
    // a box is a card: a border on all four sides, or a background other than its parent's (a strip of cells joined by
    // hairlines is one thing, never boxes touching)
    const bgOf = (e) => { for (; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; if (b !== "rgba(0, 0, 0, 0)" && b !== "transparent") return b; } return "rgb(255, 255, 255)"; };
    const boxedEl = (k) => { const c = getComputedStyle(k); const all4 = ["Top", "Right", "Bottom", "Left"].every((x) => parseFloat(c[`border${x}Width`]) > 0); const bg = c.backgroundColor; return all4 || (bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent" && bg !== bgOf(k.parentElement)); };
    // every two cards of the page, siblings or not (a card beside a grid touches a card inside it), neither inside the other
    {
      const kids = all.filter((k) => !k.closest(SKIP) && boxedEl(k) && k.getBoundingClientRect().height >= 24 && !k.matches("button, input, select, textarea, a, .btn, .pill, tr, td, th, li, hr, .skel-bar, i, .sk, svg, .review-seg, .seg, label, summary") && !k.closest("button, .btn, .pill, .review-seg") && !["absolute", "fixed", "sticky"].includes(getComputedStyle(k).position));
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
        if (kids[i].contains(kids[j]) || kids[j].contains(kids[i])) continue;
        const a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect();
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left), overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        const gapY = Math.max(b.top - a.bottom, a.top - b.bottom), gapX = Math.max(b.left - a.right, a.left - b.right);
        if ((overlapX > 8 && gapY >= -1 && gapY < 8) || (overlapY > 8 && gapX >= -1 && gapX < 8)) out.push(`two boxes ${Math.round(overlapX > 8 ? gapY : gapX)}px apart: ${name(kids[i])} and ${name(kids[j])}`);
      }
    }
    // 6. nothing wider than the page
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`the page scrolls sideways: ${document.documentElement.scrollWidth} > ${innerWidth}`);
    return [...new Set(out)];
  }, { root, skip, noUpper });
}

module.exports = { layoutProblems };
