// Startup, the areas of the desk, the address bar and the keyboard shortcuts. The work is in ui-kit.js, chart.js, price-feed.js and journal-view.js.

// The panels of the page, each its own section. They sit in five areas behind a left rail: Forward test (home, the
// detector's trades), Backtest (the families and the found trades), Reviews (the trader's own trades), Chart and
// Statistics, with Settings behind the gear. A trade of any list opens the same review page (the Review's panel, "reviews"):
// /forward/trade/<id>, /backtest/trade/<id>, /trade/<id>. The Journal of hand logged trades keeps its address, out of the rail.
const MAIN_TABS = [["live", "railLive", "liveTab"], ["plan", "railChart", "planTab"], ["chart", "railChart", "chartTab"], ["journal", "railForward", "journalTab"], ["reviews", "railReviews", "reviewsTab"], ["statistics", "railStatistics", "statisticsTab"], ["help", "helpBtn", "helpTab"], ["improve", "railImprove", "improveTab"], ["accounts", "railAccounts", "accountsTab"], ["settings", "settingsBtn", "settingsTab"]];
// the three lists of trades share the review page (the trader, 2026-10-18: "the chart next to the trades, I can switch between
// trades fast"): Forward test the detector's trades, Backtest the found ones, Reviews the trader's own
const AREAS = {
  live: { btn: "railLive", views: [["live", "/"], ["reviews:live", "/"]] }, // Live: the detector's open trades, each opens at /live/trade/<id>
  forward: { btn: "railForward", views: [["reviews:forward", "/forward"], ["journal", "/journal"]] },
  backtest: { btn: "railBacktest", views: [["reviews:backtest", "/backtest"]] },
  reviews: { btn: "railReviews", views: [["reviews:all", "/reviews"]] },
  chart: { btn: "railChart", views: [["chart", "/chart"], ["plan", "/chart"]] },
  statistics: { btn: "railStatistics", views: [["statistics", "/statistics"]] },
  improve: { btn: "railImprove", views: [["improve", "/improve"]] }, // the trader improves the system by buttons
  accounts: { btn: "railAccounts", views: [["accounts", "/accounts"]] }, // every account the book played
  settings: { btn: "settingsBtn", views: [["settings", "/settings"]] },
  help: { btn: "helpBtn", views: [["help", "/help"]] }, // Help is a page, each setup family with its picture and its words
};
const PATH_VIEW = { "/": "live", "/live": "live", "/forward": "reviews:forward", "/journal": "journal", "/backtest": "reviews:backtest", "/backtest/found": "reviews:backtest", "/reviews": "reviews:all", "/review": "reviews:all", "/chart": "chart", "/statistics": "statistics", "/improve": "improve", "/accounts": "accounts", "/settings": "settings", "/stats": "statistics" };
// the addresses of before (the server forwards them, a link inside the page lands here): written anew as the page's own
const OLD_PATHS = ["/review", "/stats", "/backtest/found"];
// the tab names of before in an old /#tab= address
const OLD_TABS = { day: "live", today: "plan", lab: "reviews", reports: "statistics" };
// the one address of before that the page itself still links to (Settings, Help): the families page, now the trade list
const PAGE_ALIAS = { "/backtest/setups": "reviews:backtest" };
const tabNow = () => (MAIN_TABS.find(([, , panel]) => !$(panel).hidden) || MAIN_TABS[2])[0];
// the view on screen: the panel, for the Review's panel with its list
function viewNow() {
  const tab = tabNow();
  if (tab !== "reviews") return tab;
  const src = typeof ReviewsView !== "undefined" && ReviewsView.source ? ReviewsView.source() : {}; // ReviewsView is a const of reviews-view.js, not a window property
  return src.source === "backtest" ? (src.kind === "forward" ? "reviews:forward" : src.kind === "live" ? "reviews:live" : "reviews:backtest") : "reviews:all";
}
const areaOf = (view) => {
  if (view === "reviews:forward") return "forward";
  if (view === "reviews:live") return "live";
  if (view === "reviews:backtest") return "backtest";
  if (view === "reviews:all") return "reviews";
  return Object.keys(AREAS).find((k) => AREAS[k].views.some(([v]) => v === view)) || "forward";
};
function showView(view, push) {
  const [panel, list] = view.split(":");
  if (panel === "reviews" && typeof ReviewsView !== "undefined" && ReviewsView.setSource) ReviewsView.setSource(list === "forward" ? { source: "backtest", backtest: "", kind: "forward" } : list === "live" ? { source: "backtest", backtest: "", kind: "live" } : list === "backtest" ? { source: "backtest", backtest: "", kind: "backtest" } : { source: "all" });
  showTab(panel, push);
}
function showTab(name, push) {
  if (!MAIN_TABS.some(([n]) => n === name)) name = "reviews";
  for (const [n, , panel] of MAIN_TABS) $(panel).hidden = n !== name;
  if (window.LiveView) { if (name === "live") LiveView.show(); else LiveView.hide(); } // the trades of today
  if (name === "settings" && window.SettingsView) SettingsView.show();
  if (name === "statistics" && window.StatisticsView) StatisticsView.show();
  if (window.ImproveView) { if (name === "improve") ImproveView.show(); else ImproveView.hide(); }
  if (window.AccountsView) { if (name === "accounts") AccountsView.show(); else AccountsView.hide(); }
  if (window.HelpView) { if (name === "help") HelpView.show(); else HelpView.hide(); }
  if (window.PlanView) { if (name === "plan" || (name === "chart" && window.ChartDesk && ChartDesk.panel === "plan")) PlanView.show(); else PlanView.hide(); } // the plan lives in the Chart's Plan panel
  document.documentElement.dataset.tab = name;
  if (name !== "journal" && detailRow) closeDetail();
  if (name === "reviews") ReviewsView.show(); else ReviewsView.hide(); // Reviews borrows the chart and gives it back (reviews-view.js)
  if (name === "chart") ChartView.show();
  if (typeof WatchList !== "undefined") { if (name === "chart") WatchList.show(); else WatchList.hide(); } // its prices only while the Chart is on screen
  paintRail();
  if (push !== false) writeHash();
}
// the rail follows the panel on screen
function paintRail() {
  const area = areaOf(viewNow());
  document.documentElement.dataset.area = area;
  for (const [k, a] of Object.entries(AREAS)) { const b = $(a.btn); if (!b) continue; if (k === area) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
  paintTitle();
}
// the browser's title follows the page on screen (setTitle in ui-kit.js): "<part> | <page> | Nexus Cockpit"
const AREA_TITLE = { live: "Live", forward: "Forward", backtest: "Backtest", reviews: "Reviews", chart: "Chart", statistics: "Statistics", improve: "Improve", accounts: "Accounts", settings: "Settings", help: "Help" };
const CHART_TF_NAME = { "1h": "1H", "4h": "4H", "1d": "D", "1w": "W", "1M": "M" };
function paintTitle() {
  const tab = tabNow();
  if (tab === "settings" || tab === "help") return; // these pages name their part themselves
  if (tab === "journal") return setTitle("Journal");
  if (tab === "chart" || tab === "plan") { const v = typeof ChartView !== "undefined" && ChartView.view; return setTitle(v && v.coin ? `${v.coin}USD ${CHART_TF_NAME[v.tf] || v.tf}` : "", "Chart"); }
  if (tab === "reviews") return setTitle(typeof ReviewsView !== "undefined" && ReviewsView.titlePart ? ReviewsView.titlePart() : "", AREA_TITLE[areaOf(viewNow())]);
  setTitle(AREA_TITLE[areaOf(viewNow())]);
}
for (const [k, a] of Object.entries(AREAS)) { const b = $(a.btn); if (b) b.addEventListener("click", (e) => { e.preventDefault(); showView(a.views[0][0]); }); }
$("rail").addEventListener("keydown", (e) => {
  const keys = ["live", "chart", "accounts", "forward", "reviews", "statistics", "backtest", "improve"], i = Math.max(0, keys.indexOf(areaOf(viewNow()))), m = keys.length;
  const n = e.key === "ArrowDown" ? (i + 1) % m : e.key === "ArrowUp" ? (i + m - 1) % m : e.key === "Home" ? 0 : e.key === "End" ? m - 1 : -1;
  if (n < 0) return;
  e.preventDefault(); showView(AREAS[keys[n]].views[0][0]); $(AREAS[keys[n]].btn).focus();
});
// the Berlin clock of the top bar (the trader's clock: every time in the Cockpit is Berlin time)
(function () {
  const el = $("berlinClock"); if (!el) return;
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const tick = () => { const now = new Date(); el.textContent = fmt.format(now); el.dateTime = now.toISOString(); el.setAttribute("aria-label", `Berlin time ${fmt.format(now)}`); };
  tick(); setInterval(tick, 15000);
})();

// ---------------------------------------------------------------- page state in the address bar
// tab, list (view), History filters, the open trade and its chart timeframe. Back and Forward come back to the same screen.
// Anything invalid falls back to its default. Only what differs from the default is written.
let lastState = null, applying = false, hashTrade = null;
function stateNow() {
  return { tab: tabNow(), view_: viewNow(), review: ReviewsView.path(), view: liveView, q: viewState.q, coin: viewState.coin, exit: viewState.exit, trade: detailRow ? detailRow.key : "", tf: chartTf };
}
function serialize(st) {
  const p = new URLSearchParams(); // the page is in the path; the hash holds the Journal's own state
  if (st.tab === "journal") {
    if (st.view !== "open") p.set("view", st.view);
    if (st.view === "history") for (const k of ["q", "coin", "exit"]) if (st[k]) p.set(k, st[k]);
    if (st.trade) { p.set("trade", st.trade); if (st.tf !== "15m") p.set("tf", st.tf); }
  }
  const s = p.toString();
  return s ? "#" + s : "";
}
const pathOfView = (view) => { for (const a of Object.values(AREAS)) for (const [v, p] of a.views) if (v === view) return p; return "/"; };
function writeHash(kind) {
  if (applying) return;
  paintTitle();
  const st = stateNow(), h = serialize(st);
  const push = kind ? kind === "push" : !lastState || lastState.view_ !== st.view_ || lastState.view !== st.view || (st.trade && st.trade !== lastState.trade) || (st.tab === "reviews" && st.review !== lastState.review);
  const sameTab = !lastState || lastState.view_ === st.view_; // a page's own query (?f=, ?s=, ?setup=:) stays with its page
  lastState = st;
  // every view has its address: a trade page keeps its own (/trade/<id>, /backtest/trade/<id>), the Journal its state in the hash
  const settingsPath = st.tab === "settings" && location.pathname.startsWith("/settings") ? location.pathname : "/settings";
  if (st.tab === "help" && location.pathname.startsWith("/help")) { if (lastState && lastState.view_ !== "help" && push) history.pushState({ nx: 1 }, "", location.pathname); return; } // Help writes its own part's address
  if (st.view_ === "chart" && location.pathname.startsWith("/chart/")) return; // the Chart writes its own address (coin, timeframe, replay)
  const reviewPath = st.tab === "reviews" && st.review && st.review !== "/reviews" ? st.review : null;
  const url = (reviewPath || (st.tab === "settings" ? settingsPath : pathOfView(st.view_))) + (sameTab ? location.search : "") + (st.tab === "journal" ? h : "");
  if (location.pathname + location.search + location.hash === url) return;
  if (push) history.pushState({ nx: 1, trade: !!st.trade }, "", url); else history.replaceState(history.state, "", url);
}
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1)), pick = (k, allowed, d) => (allowed.includes(p.get(k)) ? p.get(k) : d);
  applying = true;
  try {
    const coin = (p.get("coin") || "").toUpperCase();
    Object.assign(viewState, { q: (p.get("q") || "").slice(0, 80), coin: WATCHLIST.includes(coin) ? coin : "", exit: pick("exit", ["stop", "target"], "") });
    let saved = null; try { saved = localStorage.getItem("nexusChartTf"); } catch (e) { /* storage blocked */ }
    chartTf = p.has("tf") ? pick("tf", CHART_TFS, "15m") : CHART_TFS.includes(saved) ? saved : "15m";
    paintTfTabs();
    const path = location.pathname;
    // a trade page: a taken trade (/trade/<id>, /review/<id> of before) or a found trade (/backtest/trade/<id>)
    const tradePage = PAGE_ALIAS[path] ? null : /^\/(trade|review)\/.+/.test(path) ? "reviews:all" : /^\/forward\/trade\/.+/.test(path) ? "reviews:forward" : /^\/live\/trade\/.+/.test(path) ? "reviews:live" : /^\/backtest\/trade\/.+/.test(path) ? "reviews:backtest" : null;
    // the view from the path; /#tab=chart, /review, /stats and /backtest/setups still open their page and are written anew
    const byPath = (path === "/" && p.get("tab") ? null : PATH_VIEW[path]) || (path.startsWith("/settings/") ? "settings" : null) || (path === "/help" || path.startsWith("/help/") ? "help" : null) || (path.startsWith("/chart/") ? "chart" : null) || PAGE_ALIAS[path]; // /chart/<coin>/<tf>
    const tabAsked = OLD_TABS[p.get("tab")] || p.get("tab");
    const legacy = path === "/" && tabAsked && MAIN_TABS.some((t) => t[0] === tabAsked) ? tabAsked : "live";
    const view = tradePage || byPath || legacy;
    if (view.startsWith("reviews:")) showView(view, false); else showTab(view, false);
    if (tradePage) ReviewsView.route(path); else if (view === "reviews:all") ReviewsView.route("/trade/"); // your trades open on the newest // /review of before: your newest trade
    setView(path === "/journal/closed" ? "history" : pick("view", VIEWS, "open"), false);
    toolsView = ""; renderTools(); syncFilterControls();
    hashTrade = (p.get("trade") || "").slice(0, 300) || null;
    if (!hashTrade && detailRow) { const dlg = $("drawer"); if (dlg.open) dlg.close(); else afterDetailClosed(); }
    restoreTradeFromHash();
  } finally { applying = false; }
  lastState = stateNow();
  paintTitle();
  if (location.hash.includes("tab=") || PAGE_ALIAS[location.pathname] || location.pathname.startsWith("/review/") || OLD_PATHS.includes(location.pathname)) writeHash("replace"); // an old address: written as the view's own
}
function restoreTradeFromHash() {
  if (!hashTrade) return;
  if (detailRow && detailRow.key === hashTrade) { hashTrade = null; return; }
  const r = findRow(hashTrade);
  if (r) { hashTrade = null; openDetail(r); }
}
window.addEventListener("popstate", () => readHash());

// ---------------------------------------------------------------- links inside the desk stay inside it
// a plain link to one of the desk's own addresses changes the page in place, so the chart and the lists keep their state
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest("a[href]");
  if (!a || a.target || a.hasAttribute("download") || a.origin !== location.origin) return;
  const p = a.pathname;
  if (p.startsWith("/api/") || p.startsWith("/screenshots/") || /\.[a-z0-9]+$/i.test(p)) return;
  if (a.getAttribute("href").startsWith("#")) return; // an anchor on the page
  e.preventDefault();
  if (a.href === location.href) return;
  const block = a.hash && /^#jr[A-Z]\w*$/.test(a.hash) ? a.hash.slice(1) : null; // a block of the Journal: the address stays clean, the page scrolls
  history.pushState({ nx: 1 }, "", a.pathname + a.search + (block ? "" : a.hash));
  readHash();
  if (block) requestAnimationFrame(() => { const el = $(block); if (el) el.scrollIntoView({ block: "start", behavior: "smooth" }); });
  if (a.hash && a.hash.includes("coin=") && typeof ChartView !== "undefined" && ChartView.openCoinFromHash) ChartView.openCoinFromHash();
});


// ---------------------------------------------------------------- dialogs opened from the top bar
function openDialog(id) { const d = $(id); if (!d.open) d.showModal(); }
$("shortcutsBtn").addEventListener("click", () => openDialog("shortcutsDialog"));
// Help is a page (web/help-view.js); the rail's Help opens it on The cycle, the Journal's How it works too
$("footHelpBtn").addEventListener("click", () => { history.pushState({ nx: 1 }, "", "/help"); showView("help", false); });

// ---------------------------------------------------------------- keyboard shortcuts
// They never fire while you type in a field, with a modifier key held, or while a dialog other than the trade panel is open.
let goPending = 0;
const focusedRowKey = () => { const tr = document.activeElement && document.activeElement.closest && document.activeElement.closest("tr[data-k]"); return tr ? tr.dataset.k : null; };
function goView(v) { showTab("journal"); if (detailRow) closeDetail(); setView(v); const tab = document.querySelector(`#viewTabs [data-view="${v}"]`); if (tab) tab.focus(); }
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t && t.closest && t.closest("input, textarea, select, [contenteditable='true']")) return;
  const dlg = document.querySelector("dialog[open]");
  if (dlg && dlg.id !== "drawer") return;
  if (t && t.closest && t.closest("#chartWrap") && ["+", "-", "=", "_", "0", "f", "F", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return; // the chart has its own keys
  const k = e.key;
  if (document.documentElement.dataset.tab === "reviews" && k !== "?") return; // the trade page has its own keys (reviews-view.js): n is the name there, not Add trade
  if (goPending && Date.now() < goPending) {
    goPending = 0;
    const v = { o: "open", h: "history" }[k.toLowerCase()];
    if (v) { e.preventDefault(); goView(v); return; }
  }
  const row = detailRow || (focusedRowKey() && findRow(focusedRowKey()));
  if (k === "?") { e.preventDefault(); openDialog("shortcutsDialog"); }
  else if (k === "g") { goPending = Date.now() + 1200; }
  else if (k === "n" && !dlg) { e.preventDefault(); showTab("journal"); openAddDialog(); }
  else if (k === "/") { e.preventDefault(); if (dlg) closeDetail(); goView("history"); const f = $("fSearch"); if (f) f.focus(); }
  else if (k === "c" && row) { e.preventDefault(); copyText(tradeText(row), "the trade"); }
  else if (k === "e" && row) { e.preventDefault(); openEdit(row.key); }
  else if (k === "Delete" && row) { e.preventDefault(); openDelete(row.key); }
});

// Boot in two steps: first everything this browser already knows (the cached journal), then the server's answer.
(async function start() {
  const cached = readJournalCache();
  if (cached) applyJournal(cached);
  readHash();
  renderAll();
  await loadJournal();
  renderAll(); restoreTradeFromHash();
  // shown once filled in with the server's journal (index.html): a first frame of the loading state, replaced a moment later,
  // moved the footer (2026-10-04, a layout shift only under load)
  requestAnimationFrame(() => document.documentElement.classList.remove("booting"));
  if (hashTrade) { hashTrade = null; writeHash("replace"); } // a trade in the address that is not in the journal
  renderFeedState();
  if (window.Notification && Notification.permission === "default") document.addEventListener("click", () => Notification.requestPermission().catch(() => {}), { once: true });
  // The server's code on disk can be newer than the code running (a change of cockpit/server needs a restart): say so.
  let staleSeen = 0;
  const checkVersion = () => fetch("/api/version", { cache: "no-store" }).then((r) => (r.ok ? r.json() : r.status === 404 ? { stale: true } : null)).then((v) => { const el = $("staleNote"); if (!el || !v) return; if (!v.stale) { el.hidden = true; staleSeen = 0; return; } /* the server starts itself again within seconds of a change: the note shows only when it is still old 20 seconds later */ if (++staleSeen >= 2) el.hidden = false; else setTimeout(checkVersion, 20000); }).catch(() => { /* the server is not there: other parts of the page say so */ }); // 404: a server from before this notice, older code too
  checkVersion(); setInterval(checkVersion, 60000);
  // Every minute, with or without a chart open: open trades are closed the moment price touched a level.
  settleOpenTrades();
  setInterval(settleOpenTrades, 60000);
  // Another tab or a restore may change the journal: read it again every 10 seconds while the Journal is on screen.
  setInterval(() => { if (!$("journalTab").hidden && !document.hidden) loadJournal().then(() => renderAll()); }, 10000);
})();
