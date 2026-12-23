// Reviews (ReviewsView in the code): the center of observations. Every trade the trader reviews, in one list (/api/reviews/trades, server/reviews_store.py); one trade at a time beside the chart,
// which Reviews borrows from the Chart tab (chart-view.js openTrade), replayed from its entry. The review is the setup's name,
// the trader's lessons (their own positions on the trade) and the conversation with Claude: the trader's
// first message is the why, every message can be edited or deleted, Claude (Opus 5.5, high effort) reads the trade, the entry read
// and the chart as the trader sees it (server/reviews_claude.py). Submit closes the review. New trade: pick the coin, the timeframe and
// the moment, draw a long or a short, and the trade is the trader's own. Deleting always asks; a trade goes to the bin.
// Addresses: /reviews, /trade/<trade id>, /trade/new (main.js routes them, and /review/<id> of before).
// The page is ten scripts, loaded in this order (index.html): reviews-core.js, reviews-backtest.js, reviews-list.js,
// reviews-trade-parts.js, reviews-story.js, reviews-trade.js, reviews-claude.js, reviews-events.js, reviews-flags.js and this
// one, which loads the trades, shows and hides the page, knows its addresses and gives the other scripts ReviewsView.
// They share the object ReviewsParts (RV in each): the page's state lives on it, and each part puts on it what the others use.
const ReviewsView = (function (RV) {
  const {
    api, filter, byId, current, isBacktest, backtestTradeById, loadBacktestTrades, openEarly, fromQuery, backtestChart, backtestHandlers,
    selectBacktestTrade, paintFilters, paintList, paintDetail, chartTrade, handlers, select, openNew, startNew, source, setSource, setPanel,
    loadFlags
  } = RV;
  // ---- data, showing and hiding, the address
  async function loadTrades() {
    loadFlags();
    try { RV.trades = (await api("GET", "/api/reviews/trades")).trades; RV.trades.forEach(RV.withDrawings); RV.sendKept(); RV.failedReviews = false; }
    catch (e) { RV.trades = []; RV.failedReviews = true; RV.hint("The trades could not be loaded: " + e.message); }
    paintList();
    const want = RV.pendingRoute; RV.pendingRoute = null;
    if (want) route(want);
    else if (!isBacktest() && !RV.cur && !RV.draft && !RV.picking) paintDetail(); // nothing opens by itself, the trader picks
  }
  // the failed list's Try again
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-review-reload]")) { loadTrades(); loadBacktestTrades(); } });
  function show() {
    fromQuery();
    document.documentElement.classList.add("review-on"); // before the return: from Reviews to Backtest the page stays, and the Simulator's hide took its full width layout off
    if (RV.active) return;
    RV.active = true;
    setPanel(RV.panelW);
    ChartView.mount($("reviewChart"));
    // a system list (live, forward, backtest) shows its own trade on the chart, never the last review's
    if (isBacktest()) { const f = RV.curBacktestTrade && backtestTradeById(RV.curBacktestTrade); if (f) ChartView.openTrade(backtestChart(f), backtestHandlers); else ChartView.closeTrade(); if (RV.trades === null) loadTrades(); return; }
    if (RV.trades === null) { paintList(); loadTrades(); return; }
    const t = current();
    if (t) ChartView.openTrade(chartTrade(t), handlers);
    else if (RV.draft) startNew(RV.draft);
  }
  function hide() {
    document.documentElement.classList.remove("review-on"); // the boot script sets it for a page it does not know, before Reviews ever showed
    if (!RV.active) return;
    RV.active = false;
    ChartView.unmount(); ChartView.closeTrade(); // the chart is back in its place first: its cover is sized for it
  }
  // the trade page's address: a taken trade at /trade/<id>, a found trade at /backtest/trade/<id>, the lists at their view's address
  function path() {
    // each list its own address: the live trades /live/trade, the forward test /forward/trade, the backtest /backtest/trade
    const base = { live: "/live/trade/", forward: "/forward/trade/", backtest: "/backtest/trade/" }[filter.kind] || (String(RV.curBacktestTrade).startsWith("live|") ? "/forward/trade/" : "/backtest/trade/");
    if (isBacktest()) return RV.curBacktestTrade ? base + encodeURIComponent(RV.curBacktestTrade) : filter.kind === "live" ? "/" : filter.kind === "forward" ? "/forward" : "/backtest";
    return RV.cur ? "/trade/" + encodeURIComponent(RV.cur) : RV.draft || RV.picking ? "/trade/new" : "/reviews";
  }
  function route(pathname) {
    if (RV.trades === null) { RV.pendingRoute = pathname; return; }
    const m = /^\/(?:review|trade|backtest\/trade|forward\/trade|live\/trade)\/?(.*)$/.exec(pathname), rest = decodeURIComponent(m ? m[1] : "");
    if (pathname.startsWith("/backtest/trade/") || pathname.startsWith("/forward/trade/") || pathname.startsWith("/live/trade/")) { if (rest && backtestTradeById(rest)) { if (rest !== RV.curBacktestTrade) selectBacktestTrade(rest); } else if (!RV.backtestTrades) { RV.pendingBacktestRoute = rest; loadBacktestTrades(); if (rest && /^\/(live|forward)\/trade\//.test(pathname)) openEarly(rest); } return; }
    if (rest === "new") { if (!RV.draft && !RV.picking) openNew(); return; }
    if (rest && byId(rest)) { if (rest !== RV.cur) select(rest, SystemPath.path().startsWith("/trade/") ? "none" : "replace"); return; } // an old address (/review/<id>) is written as the trade page's own
    if (!rest && !RV.cur && !RV.draft && !RV.picking) paintDetail(); // nothing opens by itself
  }
  // the open trade in the browser's title: "BTC buy, 3 Nov" (main.js paintTitle puts the page after it)
  const titleDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short" });
  function titlePart() {
    const one = (coin, side, at) => `${coin} ${side === 1 ? "buy" : "sell"}${Number.isFinite(at) ? ", " + titleDay.format(new Date(at)) : ""}`;
    if (isBacktest()) { const f = RV.curBacktestTrade && backtestTradeById(RV.curBacktestTrade); return f ? one(f.coin, f.side, f.orderAt || f.touchAt) : ""; }
    if (RV.draft || RV.picking) return "New trade";
    const t = current(); return t ? one(t.coin, t.side, t.entryTime) : "";
  }
  paintFilters();
  return { show, hide, path, route, source, setSource, titlePart };
})(ReviewsParts);
