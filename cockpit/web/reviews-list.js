// Reviews, the list of the trader's trades: the filters, the day rows, the rows.
// One part of Reviews (reviews-view.js names every part). The parts share the object ReviewsParts (RV here): the page's
// state lives on it, and each part puts on it what the other parts use.
(function (RV) {
  const {
    berlin, esc, filter, rOf, titleOf, rText, filtered, isBacktest, loadBacktestTrades, dayName, paintWhen, pageOf, ICN, filtersOn, SKEL_COUNT,
    paintBacktestList
  } = RV;
  function paintFilters() {
    const bin = filter.source === "bin", gone = (RV.trades || []).filter((t) => t.deletedAt).length;
    $("reviewBinLink").textContent = bin ? "Back to all trades" : `Deleted trades${gone ? ` (${gone})` : ""}`;
    $("reviewsTab").classList.toggle("review-in-bin", bin);
    for (const b of document.querySelectorAll("#reviewsTab [data-source]")) b.setAttribute("aria-pressed", String(b.dataset.source === filter.source));
    for (const b of document.querySelectorAll("#reviewsTab [data-state]")) b.setAttribute("aria-pressed", String(b.dataset.state === filter.state));
    for (const b of document.querySelectorAll("#reviewsTab [data-backtest]")) b.setAttribute("aria-pressed", String(b.dataset.backtest === filter.backtest));
    for (const b of document.querySelectorAll("#reviewsTab [data-lock]")) b.setAttribute("aria-pressed", String(b.dataset.lock === filter.lock));
    $("reviewBacktestRow").hidden = !isBacktest() || !!filter.kind; // Forward and Backtest need no New, Taken or Not mine
    $("reviewStateRow").hidden = isBacktest(); $("reviewNewBtn").hidden = isBacktest(); $("reviewLockRow").hidden = isBacktest() || filter.state !== "todo"; // the Lock row belongs to To review
    $("reviewGrade").hidden = isBacktest(); for (const el of document.querySelectorAll("#reviewsTab [data-backtest-only]")) el.hidden = !isBacktest(); if (!isBacktest()) $("reviewCountSum").hidden = true; for (const o of $("reviewSort").options) o.hidden = isBacktest() && o.value === "grade";
    const n = ["reviewGrade", "reviewKz", "reviewTf", "reviewSetup", "reviewResult", "reviewYear", "reviewCoin", "reviewSide", "reviewDays", "reviewStyle"].filter((id) => $(id).value && !$(id).hidden).length + ($("reviewSort").value !== "new" ? 1 : 0);
    $("reviewFiltersOn").textContent = n ? String(n) : "";
  }
  // every list reads by day, the newest first: a day row between the days with the day's won, lost and R (its trades
  // when none has ended). A click on a day row stuck above its place scrolls back to it; in its place a click folds the day's
  // trades or opens them. Each list keeps its folded days while the page is open. The day rows stack under each other.
  const foldedDays = new Map();
  const folded = () => { const k = filter.kind || (isBacktest() ? "backtest list" : "reviews"); if (!foldedDays.has(k)) foldedDays.set(k, new Set()); return foldedDays.get(k); };
  function withDays(rows, timeOf, resultOf, item) {
    const days = new Map(), f = folded();
    for (const x of rows) { const d = dayName(timeOf(x)), y = days.get(d) || { n: 0, won: 0, lost: 0, R: 0 }, r = resultOf(x); y.n++; if (Number.isFinite(r)) { if (r > 0) y.won++; else y.lost++; y.R += r; } days.set(d, y); }
    let last = "", out = "";
    for (const x of rows) {
      const d = dayName(timeOf(x));
      if (d !== last) {
        last = d; const y = days.get(d), open = !f.has(d);
        const nums = y.won || y.lost ? `<span class="w">${y.won} won</span><span class="l">${y.lost} lost</span><span class="r ${y.R > 0 ? "pos" : y.R < 0 ? "neg" : ""}">${y.R > 0 ? "+" : ""}${+y.R.toFixed(2)}R</span>` : `<span class="w">${y.n} ${y.n === 1 ? "trade" : "trades"}</span>`;
        out += `<li class="review-day-row"><button type="button" class="review-day-btn" data-day="${esc(d)}" aria-expanded="${open}" aria-label="${esc(d)}, ${open ? "fold" : "open"} its trades">${ICN("down")}<span class="d">${esc(d)}</span>${nums}</button></li>`;
      }
      if (!f.has(d)) out += item(x);
    }
    return out;
  }
  // Live's sections: In trade (entered, or a limit order standing), then Forming, each with its count
  function withStages(rows, timeOf, resultOf, item) {
    const stage = (x) => (x.live && (x.live.state === "active" || x.live.state === "entry") ? "In trade" : "Setting up");
    const n = new Map(); for (const x of rows) n.set(stage(x), (n.get(stage(x)) || 0) + 1);
    let last = "", out = "";
    for (const x of rows) {
      const s = stage(x);
      if (s !== last) { last = s; out += `<li class="review-day-row review-stage-row" data-stage="${s === "In trade" ? "in" : "forming"}"><span class="d">${s}</span><span class="w">${n.get(s)}</span></li>`; }
      out += item(x);
    }
    return out;
  }
  const restackDays = () => { if (typeof stackRows === "function") stackRows(document.querySelectorAll("#reviewItems .review-day-row"), 36); };
  addEventListener("resize", () => { if (RV.active) restackDays(); });
  // the trader (2026-10-22): "the sidebar should be automatically have scrolled to where this trade is selected": the list
  // follows the open trade, through every repaint that adds rows above it (the data loading in), until the trader scrolls it
  RV.followCur = false;
  function showCur() {
    const list = $("reviewItems"), item = list && list.querySelector('button[aria-current="true"]');
    if (!item || !item.offsetParent) return;
    const l = list.getBoundingClientRect(), r = item.getBoundingClientRect(), head = [...list.querySelectorAll(".review-day-row")].filter((h) => getComputedStyle(h).position === "sticky" && h.getBoundingClientRect().top < r.top).reduce((m, h) => Math.max(m, h.getBoundingClientRect().bottom), l.top);
    if (r.top < head || r.bottom > l.bottom) list.scrollTop += r.top - (l.top + (l.height - r.height) / 2);
  }
  for (const k of ["wheel", "touchstart", "keydown"]) $("reviewItems").addEventListener(k, () => { RV.followCur = false; }, { passive: true });
  function paintList() {
    paintFilters();
    paintListBody();
    const box = $("reviewItems").closest(".review"); if (box) box.classList.toggle("review-is-empty", isBacktest() && !!filter.kind && RV.listEmpty); // the frame as tall as its words
    // the trade's place says why the list is empty: painted again when that changes and no trade is open
    const emptyKey = isBacktest() && filter.kind && RV.listEmpty ? `${filter.kind}|${filtersOn()}` : "";
    if (emptyKey !== RV.lastEmptyKey) { RV.lastEmptyKey = emptyKey; if (isBacktest() && filter.kind && !RV.curBacktestTrade && RV.active) RV.paintDetail(); }
    restackDays();
    if (RV.followCur) showCur();
  }
  function paintListBody() {
    if (isBacktest()) { paintBacktestList(); return; }
    if (!RV.backtestTrades && !RV.backtestLoading) RV.backtestLoading = loadBacktestTrades().then(() => { RV.backtestLoading = null; if (!isBacktest()) { paintList(); RV.paintDetail(); } }); // the origins, the setup's section
    if (!RV.trades) { $("reviewItems").innerHTML = Array.from({ length: 7 }, () => '<li class="review-skel" aria-hidden="true"><span class="skel-bar" style="width:55%"></span><span class="skel-bar" style="width:85%"></span><span class="skel-bar" style="width:40%"></span></li>').join(""); $("reviewCount").innerHTML = SKEL_COUNT; return; }
    const live = RV.trades.filter((t) => !t.deletedAt), list = filtered(false);
    paintWhen(live.map((t) => t.entryTime));
    const pg = pageOf(list, (t) => t.id);
    const sub = live.filter((t) => t.submitted).length, top = live.filter((t) => t.grade === "A+" || t.grade === "A").length;
    $("reviewCount").innerHTML = `<span>${ICN("list")}${list.length === live.length ? `${list.length} trade${list.length === 1 ? "" : "s"}` : `${list.length} of ${live.length} trades`}</span><span class="sep">, </span><span>${ICN("review")}${sub} submitted</span><span class="sep">, </span><span>${ICN("check")}${top} A+ or A</span>`; // the reviews' figures with icons
    $("reviewItems").innerHTML = withDays(pg.rows, (t) => t.entryTime, (t) => rOf(t), (t) => {
      const r = rOf(t);
      const grade = t.grade ? `<span class="review-grade g-${t.grade === "A+" ? "ap" : t.grade === "A" ? "a" : "skip"}">${esc(t.grade)}</span>` : "";
      const state = t.submitted ? '<span class="review-state done">Submitted</span>' : (t.dialog || []).length || t.grade || (t.drawings || []).length ? '<span class="review-state">Draft</span>' : "";
      return `<li><button type="button" data-trade="${esc(t.id)}" aria-current="${t.id === RV.cur}">` +
        `<span class="row1"><strong>${esc(t.coin)}</strong>${t.side === 1 || t.side === -1 ? `<span class="side ${t.side === 1 ? "buy" : "sell"}">${t.side === 1 ? "Buy" : "Sell"}</span>` : ""}<span class="tf">${esc(t.tf)}</span>${r == null ? "" : `<span class="res ${r > 0 ? "win" : "loss"}">${rText(r)}</span>`}</span>` +
        `<span class="row2"><span class="nm${t.name ? "" : " none"}">${esc(titleOf(t))}</span>${grade}</span>` +
        `<span class="row3"><span>${esc(berlin.format(new Date(t.entryTime)))}</span>${RV.originHtml(t)}${state}</span></button></li>`;
    }) + pg.pager || `<li class="review-empty">${filter.source === "bin" ? "No deleted trades." : filter.source === "mine" ? "No trades of your own yet. New trade starts one." : "No trade matches these filters."}</li>`;
  }
  Object.assign(RV, { paintFilters, folded, withDays, withStages, showCur, paintList });
})(ReviewsParts);
