// Startup, the areas of the desk, the address bar and the keyboard shortcuts. The work is in ui-kit.js, chart.js, price-feed.js and journal-view.js.

// The panels of the page, each its own section (D91). Since D153 they sit in five areas behind a left rail: Forward test (home, the
// detector's trades), Backtest (the families, the found trades, the research), Reviews (the trader's own trades), Chart and
// Statistics, with Settings behind the gear. A trade of any list opens the same review page (the Review's panel, "lab"):
// /forward/trade/<id>, /backtest/trade/<id>, /trade/<id>. The Journal of hand logged trades keeps its address, out of the rail.
const MAIN_TABS = [["day", "railToday", "dayTab"], ["today", "railChart", "todayTab"], ["chart", "railChart", "chartTab"], ["journal", "railForward", "journalTab"], ["lab", "railReviews", "labTab"], ["setups", "railBacktest", "setupsTab"], ["reports", "railStats", "reportsTab"], ["help", "helpBtn", "helpTab"], ["improve", "railImprove", "improveTab"], ["accounts", "railAccounts", "accountsTab"], ["research", "railBacktest", "researchTab"], ["settings", "settingsBtn", "settingsTab"]];
// the three lists of trades share the review page (the trader, 2026-10-18: "the chart next to the trades, I can switch between
// trades fast"): Forward test the detector's trades, Backtest the found ones, Reviews the trader's own
const AREAS = {
  today: { btn: "railToday", views: [["day", "/"], ["lab:live", "/"]] }, // Live: the detector's open trades, each opens at /live/trade/<id>
  forward: { btn: "railForward", views: [["lab:forward", "/forward"], ["journal", "/journal"]] },
  backtest: { btn: "railBacktest", views: [["lab:found", "/backtest"], ["research", "/backtest/research"], ["setups", "/backtest/setups"]] },
  reviews: { btn: "railReviews", views: [["lab:all", "/reviews"]] },
  chart: { btn: "railChart", views: [["chart", "/chart"], ["today", "/chart"]] },
  stats: { btn: "railStats", views: [["reports", "/stats"]] },
  improve: { btn: "railImprove", views: [["improve", "/improve"]] }, // D168: the trader improves the system by buttons
  accounts: { btn: "railAccounts", views: [["accounts", "/accounts"]] }, // D179: every account the book played
  settings: { btn: "settingsBtn", views: [["settings", "/settings"]] },
  help: { btn: "helpBtn", views: [["help", "/help"]] }, // D182: Help is a page, each setup family with its picture and its words
};
const PATH_VIEW = { "/": "day", "/live": "day", "/forward": "lab:forward", "/journal": "journal", "/backtest": "lab:found", "/backtest/found": "lab:found", "/backtest/research": "research", "/backtest/setups": "setups", "/reviews": "lab:all", "/review": "lab:all", "/chart": "chart", "/stats": "reports", "/improve": "improve", "/accounts": "accounts", "/settings": "settings" };
// the addresses of before D153, forwarded (D91, D93, D146, D148)
const PAGE_ALIAS = { "/plan": "day", "/today": "day", "/trade/plan": "day", "/setups/live": "day", "/journal/reviews": "lab:all", "/trade": "chart", "/playbook": "lab:found", "/setups": "lab:found", "/setups/found": "lab:found", "/research": "research", "/analytics": "reports", "/reports": "reports", "/journal/stats": "reports" };
const tabNow = () => (MAIN_TABS.find(([, , panel]) => !$(panel).hidden) || MAIN_TABS[2])[0];
// the view on screen: the panel, for the Review's panel with its list
function viewNow() {
  const tab = tabNow();
  if (tab !== "lab") return tab;
  const src = typeof LabView !== "undefined" && LabView.source ? LabView.source() : {}; // LabView is a const of lab-view.js, not a window property
  return src.source === "found" ? (src.kind === "forward" ? "lab:forward" : src.kind === "live" ? "lab:live" : "lab:found") : "lab:all";
}
const areaOf = (view) => {
  if (view === "lab:forward") return "forward";
  if (view === "lab:live") return "today";
  if (view === "lab:found") return "backtest";
  if (view === "lab:all") return "reviews";
  return Object.keys(AREAS).find((k) => AREAS[k].views.some(([v]) => v === view)) || "forward";
};
function showView(view, push) {
  const [panel, list] = view.split(":");
  if (panel === "lab" && typeof LabView !== "undefined" && LabView.setSource) LabView.setSource(list === "forward" ? { source: "found", found: "", kind: "forward" } : list === "live" ? { source: "found", found: "", kind: "live" } : list === "found" ? { source: "found", found: "", kind: "backtest" } : { source: "all" });
  showTab(panel, push);
}
function showTab(name, push) {
  if (!MAIN_TABS.some(([n]) => n === name)) name = "lab";
  for (const [n, , panel] of MAIN_TABS) $(panel).hidden = n !== name;
  if (window.TodayView) { if (name === "day") TodayView.show(); else TodayView.hide(); } // D153: the trades of today
  if (name === "settings" && window.SettingsView) SettingsView.show();
  if (name === "reports" && window.ReportsView) ReportsView.show();
  if (window.ImproveView) { if (name === "improve") ImproveView.show(); else ImproveView.hide(); }
  if (window.AccountsView) { if (name === "accounts") AccountsView.show(); else AccountsView.hide(); } // D179
  if (name === "research" && window.ResearchView) ResearchView.show(); // D143: the research folder, read
  if (name === "setups" && window.PlaybookView) PlaybookView.show();
  if (window.HelpView) { if (name === "help") HelpView.show(); else HelpView.hide(); } // D182
  if (window.PlanView) { if (name === "today" || (name === "chart" && window.ChartDesk && ChartDesk.panel === "plan")) PlanView.show(); else PlanView.hide(); } // D148: the plan lives in the Chart's Plan panel
  document.documentElement.dataset.tab = name;
  if (name !== "journal" && detailRow) closeDetail();
  if (name === "lab") LabView.show(); else LabView.hide(); // the Lab borrows the chart and gives it back (lab-view.js)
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
const AREA_TITLE = { today: "Live", forward: "Forward", backtest: "Backtest", reviews: "Reviews", chart: "Chart", stats: "Statistics", improve: "Improve", accounts: "Accounts", settings: "Settings", help: "Help" };
const CHART_TF_NAME = { "1h": "1H", "4h": "4H", "1d": "D", "1w": "W", "1M": "M" };
function paintTitle() {
  const tab = tabNow();
  if (tab === "settings" || tab === "help" || tab === "setups" || tab === "research") return; // these pages name their part themselves
  if (tab === "journal") return setTitle("Journal");
  if (tab === "chart" || tab === "today") { const v = typeof ChartView !== "undefined" && ChartView.view; return setTitle(v && v.coin ? `${v.coin}USD ${CHART_TF_NAME[v.tf] || v.tf}` : "", "Chart"); }
  if (tab === "lab") return setTitle(typeof LabView !== "undefined" && LabView.titlePart ? LabView.titlePart() : "", AREA_TITLE[areaOf(viewNow())]);
  setTitle(AREA_TITLE[areaOf(viewNow())]);
}
for (const [k, a] of Object.entries(AREAS)) { const b = $(a.btn); if (b) b.addEventListener("click", (e) => { e.preventDefault(); showView(a.views[0][0]); }); }
$("rail").addEventListener("keydown", (e) => {
  const keys = ["today", "chart", "accounts", "forward", "reviews", "stats", "backtest", "improve"], i = Math.max(0, keys.indexOf(areaOf(viewNow()))), m = keys.length;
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
  return { tab: tabNow(), view_: viewNow(), lab: LabView.path(), view: liveView, q: viewState.q, coin: viewState.coin, exit: viewState.exit, trade: detailRow ? detailRow.key : "", tf: chartTf };
}
function serialize(st) {
  const p = new URLSearchParams(); // the page is in the path (D91); the hash holds the Journal's own state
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
  const push = kind ? kind === "push" : !lastState || lastState.view_ !== st.view_ || lastState.view !== st.view || (st.trade && st.trade !== lastState.trade) || (st.tab === "lab" && st.lab !== lastState.lab);
  const sameTab = !lastState || lastState.view_ === st.view_; // a page's own query (?f=, ?s=, ?setup=: D143) stays with its page
  lastState = st;
  // every view has its address (D91, D148): a trade page keeps its own (/trade/<id>, /backtest/trade/<id>), the Journal its state in the hash
  const settingsPath = st.tab === "settings" && location.pathname.startsWith("/settings") ? location.pathname : "/settings";
  if (st.tab === "help" && location.pathname.startsWith("/help")) { if (lastState && lastState.view_ !== "help" && push) history.pushState({ nx: 1 }, "", location.pathname); return; } // D182: Help writes its own part's address
  if (st.view_ === "chart" && location.pathname.startsWith("/chart/")) return; // D159: the Chart writes its own address (coin, timeframe, replay)
  const labPath = st.tab === "lab" && st.lab && st.lab !== "/review" ? st.lab : null;
  const url = (labPath || (st.tab === "settings" ? settingsPath : pathOfView(st.view_))) + (sameTab ? location.search : "") + (st.tab === "journal" ? h : "");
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
    const tradePage = PAGE_ALIAS[path] ? null : /^\/(trade|review)\/.+/.test(path) ? "lab:all" : /^\/forward\/trade\/.+/.test(path) ? "lab:forward" : /^\/live\/trade\/.+/.test(path) ? "lab:live" : /^\/backtest\/trade\/.+/.test(path) ? "lab:found" : null;
    // the view from the path; the old addresses (/#tab=chart, /plan, /playbook, /analytics, /review, ...) still open their page and are written anew
    const byPath = (path === "/" && p.get("tab") ? null : PATH_VIEW[path]) || (path.startsWith("/settings/") ? "settings" : null) || (path === "/help" || path.startsWith("/help/") ? "help" : null) || (path.startsWith("/chart/") ? "chart" : null) || PAGE_ALIAS[path]; // D159: /chart/<coin>/<tf>
    const legacy = path === "/" && p.get("tab") ? pick("tab", MAIN_TABS.map((t) => t[0]), "day") : "day";
    const view = tradePage || byPath || legacy;
    if (view.startsWith("lab:")) showView(view, false); else showTab(view, false);
    if (tradePage) LabView.route(path); else if (view === "lab:all") LabView.route("/trade/"); // your trades open on the newest // /review of before: your newest trade
    setView(path === "/journal/closed" ? "history" : pick("view", VIEWS, "open"), false);
    toolsView = ""; renderTools(); syncFilterControls();
    hashTrade = (p.get("trade") || "").slice(0, 300) || null;
    if (!hashTrade && detailRow) { const dlg = $("drawer"); if (dlg.open) dlg.close(); else afterDetailClosed(); }
    restoreTradeFromHash();
  } finally { applying = false; }
  lastState = stateNow();
  paintTitle();
  if (location.hash.includes("tab=") || PAGE_ALIAS[location.pathname] || location.pathname.startsWith("/review/")) writeHash("replace"); // an old address: written as the view's own
}
function restoreTradeFromHash() {
  if (!hashTrade) return;
  if (detailRow && detailRow.key === hashTrade) { hashTrade = null; return; }
  const r = findRow(hashTrade);
  if (r) { hashTrade = null; openDetail(r); }
}
window.addEventListener("popstate", () => readHash());

// ---------------------------------------------------------------- links inside the desk stay inside it (D148)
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
// D182: Help is a page (web/help-view.js); the rail's Help opens it on The cycle, the Journal's How it works too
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
  if (document.documentElement.dataset.tab === "lab" && k !== "?") return; // the trade page has its own keys (lab-view.js): n is the name there, not Add trade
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
