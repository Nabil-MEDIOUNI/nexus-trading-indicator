// Startup, the main tabs, the address bar and the keyboard shortcuts. The work is in ui-kit.js, chart.js, price-feed.js and journal-view.js.

// The panels of the page, each its own section (D91). Since D146 they sit under five tabs: Trade (the Chart, the Plan), Setups (the
// setups, Found, Live now), Journal (your trades, their reviews, the statistics), Research and Settings (behind the gear). A view
// is a panel, for the Review with the list it shows ("lab:found": the Found list, "lab:live": what is forming now, "lab:all": your
// own trades). Each view has its own address; the old addresses forward.
const MAIN_TABS = [["today", "tabTradeBtn", "todayTab"], ["chart", "tabTradeBtn", "chartTab"], ["journal", "tabJournalBtn", "journalTab"], ["lab", "tabJournalBtn", "labTab"], ["setups", "tabSetupsBtn", "setupsTab"], ["reports", "tabJournalBtn", "reportsTab"], ["research", "tabResearchBtn", "researchTab"], ["settings", "settingsBtn", "settingsTab"]];
const TOPS = {
  trade: { btn: "tabTradeBtn", views: [["chart", "Chart", "/trade"], ["today", "Plan", "/trade/plan"]] },
  setups: { btn: "tabSetupsBtn", views: [["setups", "Rules", "/setups"], ["lab:found", "Found", "/setups/found"], ["lab:live", "Live now", "/setups/live"]] },
  journal: { btn: "tabJournalBtn", views: [["journal", "Trades", "/journal"], ["lab:all", "Reviews", "/journal/reviews"], ["reports", "Statistics", "/journal/stats"]] },
  research: { btn: "tabResearchBtn", views: [["research", "Research", "/research"]] },
  settings: { btn: "settingsBtn", views: [["settings", "Settings", "/settings"]] },
};
const TOP_BAR = ["trade", "setups", "journal", "research"]; // the tabs of the top bar; the gear is a button
const PATH_VIEW = {}; // "/trade/plan" -> "today", ...
for (const t of Object.values(TOPS)) for (const [view, , p] of t.views) PATH_VIEW[p] = view;
// the addresses of before D146, forwarded (D91, D93 and D146)
const PAGE_ALIAS = { "/plan": "today", "/today": "today", "/chart": "chart", "/playbook": "setups", "/analytics": "reports", "/reports": "reports", "/review": "lab" };
const tabNow = () => (MAIN_TABS.find(([, , panel]) => !$(panel).hidden) || MAIN_TABS[2])[0];
// the view on screen: the panel, for the Review with its list
function viewNow() {
  const tab = tabNow();
  if (tab !== "lab") return tab;
  const src = typeof LabView !== "undefined" && LabView.source ? LabView.source() : {}; // LabView is a const of lab-view.js, not a window property
  return src.source === "found" ? (src.found === "live" ? "lab:live" : "lab:found") : "lab:all";
}
const topOf = (view) => Object.keys(TOPS).find((k) => TOPS[k].views.some(([v]) => v === view)) || "journal";
function showView(view, push) {
  const [panel, list] = view.split(":");
  if (panel === "lab" && typeof LabView !== "undefined" && LabView.setSource) LabView.setSource(list === "found" ? { source: "found", found: "new" } : list === "live" ? { source: "found", found: "live" } : { source: "all" });
  showTab(panel, push);
}
function showTab(name, push) {
  if (!MAIN_TABS.some(([n]) => n === name)) name = "journal";
  for (const [n, , panel] of MAIN_TABS) $(panel).hidden = n !== name;
  if (name === "settings" && window.SettingsView) SettingsView.show();
  if (name === "reports" && window.ReportsView) ReportsView.show();
  if (name === "research" && window.ResearchView) ResearchView.show(); // D143: the research folder, read
  if (name === "setups" && window.PlaybookView) PlaybookView.show();
  if (window.PlanView) { if (name === "today") PlanView.show(); else PlanView.hide(); }
  document.documentElement.dataset.tab = name;
  if (name !== "journal" && detailRow) closeDetail();
  if (name === "lab") LabView.show(); else LabView.hide(); // the Lab borrows the chart and gives it back (lab-view.js)
  if (name === "chart") ChartView.show();
  if (typeof WatchList !== "undefined") { if (name === "chart") WatchList.show(); else WatchList.hide(); } // its prices only while the Chart is on screen
  paintTop();
  if (push !== false) writeHash();
}
// the top bar and the row of views under it follow the panel on screen
function paintTop() {
  const view = viewNow(), top = topOf(view);
  document.documentElement.dataset.top = top;
  for (const [k, t] of Object.entries(TOPS)) {
    const b = $(t.btn), on = k === top;
    if (k === "settings") { if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); continue; }
    b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1;
  }
  const row = $("subTabs"), views = TOPS[top].views, show = views.length > 1; // the row stays, empty, when a tab has one view: nothing moves (D56)
  row.innerHTML = show ? views.map(([v, label]) => `<button type="button" role="tab" data-view="${v}" aria-selected="${v === view}" tabindex="${v === view ? 0 : -1}">${label}</button>`).join("") : "";
}
$("subTabs").addEventListener("click", (e) => { const b = e.target.closest("button[data-view]"); if (b) showView(b.dataset.view); });
$("subTabs").addEventListener("keydown", (e) => {
  const tabs = [...$("subTabs").querySelectorAll("button[role=tab]")], i = Math.max(0, tabs.findIndex((b) => b.getAttribute("aria-selected") === "true")), m = tabs.length;
  const n = e.key === "ArrowRight" ? (i + 1) % m : e.key === "ArrowLeft" ? (i + m - 1) % m : e.key === "Home" ? 0 : e.key === "End" ? m - 1 : -1;
  if (n < 0 || !m) return;
  e.preventDefault(); showView(tabs[n].dataset.view); $("subTabs").querySelector(`[data-view="${tabs[n].dataset.view}"]`).focus();
});
for (const [, t] of Object.entries(TOPS)) $(t.btn).addEventListener("click", () => showView(t.views[0][0])); // a tab opens its first view
$("mainTabs").addEventListener("keydown", (e) => {
  const i = Math.max(0, TOP_BAR.indexOf(topOf(viewNow()))), m = TOP_BAR.length;
  const n = e.key === "ArrowRight" ? (i + 1) % m : e.key === "ArrowLeft" ? (i + m - 1) % m : e.key === "Home" ? 0 : e.key === "End" ? m - 1 : -1;
  if (n < 0) return;
  e.preventDefault(); showView(TOPS[TOP_BAR[n]].views[0][0]); $(TOPS[TOP_BAR[n]].btn).focus();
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
const pathOfView = (view) => { for (const t of Object.values(TOPS)) for (const [v, , p] of t.views) if (v === view) return p; return "/journal"; };
function writeHash(kind) {
  if (applying) return;
  const st = stateNow(), h = serialize(st);
  const push = kind ? kind === "push" : !lastState || lastState.view_ !== st.view_ || lastState.view !== st.view || (st.trade && st.trade !== lastState.trade) || (st.tab === "lab" && st.lab !== lastState.lab);
  const sameTab = !lastState || lastState.view_ === st.view_; // a page's own query (?f=, ?s=, ?setup=: D143) stays with its page
  lastState = st;
  // every view has its address (D91, D146): a review keeps its own (/review/<trade>, D45), the Journal its state in the hash
  const settingsPath = st.tab === "settings" && location.pathname.startsWith("/settings") ? location.pathname : "/settings";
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
    const path = location.pathname, inReview = path.startsWith("/review/");
    // the view from the path; the old addresses (/, /#tab=chart, /plan, /chart, /playbook, /analytics, /review) still open their page and are written anew
    const byPath = PATH_VIEW[path] || (path.startsWith("/settings/") ? "settings" : null) || PAGE_ALIAS[path];
    const legacy = path === "/" ? pick("tab", MAIN_TABS.map((t) => t[0]), "journal") : "journal";
    const view = inReview ? "lab" : byPath || legacy;
    if (view.startsWith("lab:")) showView(view, false); else showTab(view, false);
    if (inReview) LabView.route(path);
    setView(pick("view", VIEWS, "open"), false);
    toolsView = ""; renderTools(); syncFilterControls();
    hashTrade = (p.get("trade") || "").slice(0, 300) || null;
    if (!hashTrade && detailRow) { const dlg = $("drawer"); if (dlg.open) dlg.close(); else afterDetailClosed(); }
    restoreTradeFromHash();
  } finally { applying = false; }
  lastState = stateNow();
  if (location.pathname === "/" || location.hash.includes("tab=") || PAGE_ALIAS[location.pathname]) writeHash("replace"); // an old address: written as the view's own
}
function restoreTradeFromHash() {
  if (!hashTrade) return;
  if (detailRow && detailRow.key === hashTrade) { hashTrade = null; return; }
  const r = findRow(hashTrade);
  if (r) { hashTrade = null; openDetail(r); }
}
window.addEventListener("popstate", () => readHash());

// ---------------------------------------------------------------- dialogs opened from the top bar
function openDialog(id) { const d = $(id); if (!d.open) d.showModal(); }
$("shortcutsBtn").addEventListener("click", () => openDialog("shortcutsDialog"));
$("helpBtn").addEventListener("click", () => openDialog("helpDialog"));
$("footHelpBtn").addEventListener("click", () => openDialog("helpDialog"));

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
  if (document.documentElement.dataset.tab === "lab" && k !== "?") return; // Review has its own keys (lab-view.js): n is the name there, not Add trade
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
  else if (k === "d" && row) { e.preventDefault(); drawOnTradingView(row); }
  else if (k === "e" && row) { e.preventDefault(); openEdit(row.key); }
  else if (k === "Delete" && row) { e.preventDefault(); openDelete(row.key); }
});

// Boot in two steps: first everything this browser already knows (the cached journal), then the server's answer.
(async function start() {
  const cached = readJournalCache();
  if (cached) applyJournal(cached);
  readHash();
  renderAll();
  await Promise.all([loadJournal(), loadTvDrawings()]);
  renderAll(); restoreTradeFromHash();
  // shown once filled in with the server's journal (index.html): a first frame of the loading state, replaced a moment later,
  // moved the footer (2026-10-04, a layout shift only under load)
  requestAnimationFrame(() => document.documentElement.classList.remove("booting"));
  if (hashTrade) { hashTrade = null; writeHash("replace"); } // a trade in the address that is not in the journal
  renderFeedState();
  if (window.Notification && Notification.permission === "default") document.addEventListener("click", () => Notification.requestPermission().catch(() => {}), { once: true });
  // The server's code on disk can be newer than the code running (a change of cockpit/server needs a restart): say so.
  const checkVersion = () => fetch("/api/version", { cache: "no-store" }).then((r) => (r.ok ? r.json() : r.status === 404 ? { stale: true } : null)).then((v) => { const el = $("staleNote"); if (el && v) el.hidden = !v.stale; }).catch(() => { /* the server is not there: other parts of the page say so */ }); // 404: a server from before this notice, older code too
  checkVersion(); setInterval(checkVersion, 60000);
  // Every minute, with or without a chart open: open trades are closed the moment price touched a level.
  settleOpenTrades();
  setInterval(settleOpenTrades, 60000);
  // Another tab or a restore may change the journal: read it again every 10 seconds while the Journal is on screen.
  setInterval(() => { if (!$("journalTab").hidden && !document.hidden) loadJournal().then(() => renderAll()); }, 10000);
})();
