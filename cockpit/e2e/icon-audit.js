// The trader, 2026-10-24: "make sure the icons are perfectly well aligned center with text next to it". Every visible icon
// beside text: its vertical centre against the centre of the text line next to it (the text of the same parent, on the icon's
// own line, hidden labels left out). Run in the page: page.evaluate(`(${iconAudit.toString()})()`), each place more than 1px off.
module.exports = function iconAudit() {
  const out = [];
  const name = (e) => { let s = e.tagName.toLowerCase(); if (e.id) s += "#" + e.id; else if (typeof e.className === "string" && e.className.trim()) s += "." + e.className.trim().split(/\s+/).slice(0, 2).join("."); return s; };
  const pathOf = (e) => { const p = []; for (let x = e; x && x !== document.body && p.length < 4; x = x.parentElement) p.unshift(name(x)); return p.join(" > "); };
  for (const ic of document.querySelectorAll("svg")) {
    if (!(ic.classList.contains("ic") || ic.closest("button, a, .pill, .side, .day-st, .day-foot-i, .sec-name, label"))) continue;
    if (ic.closest("symbol, defs, .hc, .acct-chart, .ac-chart, .rp-chart, #cvChart, .review-setup-pic, canvas")) continue;
    const r = ic.getBoundingClientRect(); if (r.width < 6 || r.height < 6 || r.width > 40) continue;
    const st = getComputedStyle(ic); if (st.visibility === "hidden" || ic.closest("[hidden]") || !ic.getClientRects().length) continue;
    // the text beside it: the text nodes of its parent (and the parent's next text children) on the icon's own line
    const host = ic.parentElement; if (!host) continue;
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    let best = null;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim() || (n.parentElement && n.parentElement.closest("svg, .sr"))) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      for (const b of range.getClientRects()) {
        if (b.height < 4) continue;
        const overlap = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top);
        if (overlap <= 0) continue;
        const dx = b.left >= r.right ? b.left - r.right : r.left >= b.right ? r.left - b.right : 0;
        if (dx > 16) continue;
        if (!best || dx < best.dx) best = { dx, mid: (b.top + b.bottom) / 2, text: n.textContent.trim().slice(0, 24) };
      }
    }
    if (!best) continue;
    const off = (r.top + r.bottom) / 2 - best.mid;
    if (Math.abs(off) > 1) out.push({ where: pathOf(ic), off: Math.round(off * 10) / 10, text: best.text, icon: (ic.querySelector("use") || {}).getAttribute ? ic.querySelector("use").getAttribute("href") : "" });
  }
  return out;
};