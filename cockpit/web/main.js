// Startup, the main tabs, the address bar and the keyboard shortcuts. The work is in ui-kit.js, chart.js, price-feed.js and journal-view.js.

// the pages of the dashboard (D91, docs/cockpit.md 0.11), in the order of a trading day; Settings sits behind the gear. Each has
// its own address; the Journal stays the first page shown (D47) until Today is built.
const MAIN_TABS = [["today", "tabTodayBtn", "todayTab"], ["chart", "tabChartBtn", "chartTab"], ["journal", "tabJournalBtn", "journalTab"], ["lab", "tabLabBtn", "labTab"], ["setups", "tabSetupsBtn", "setupsTab"], ["reports", "tabReportsBtn", "reportsTab"], ["research", "tabResearchBtn", "researchTab"], ["settings", "settingsBtn", "settingsTab"]];
const TAB_BAR = MAIN_TABS.filter(([n]) => n !== "settings"); // the tabs of the top bar; the gear is a button
const PAGE_PATH = { today: "/plan", chart: "/chart", journal: "/journal", setups: "/playbook", reports: "/analytics", research: "/research", settings: "/settings" };
const PAGE_ALIAS = { "/today": "today", "/setups": "setups", "/reports": "reports" }; // the names of D91, forwarding (D93)
const tabNow = () => (MAIN_TABS.find(([, , panel]) => !$(panel).hidden) || MAIN_TABS[2])[0];
function showTab(name, push) {
  if (!MAIN_TABS.some(([n]) => n === name)) name = "journal";
  for (const [n, btn, panel] of MAIN_TABS) {
    const on = n === name; $(panel).hidden = !on;
    if (n === "settings") { if (on) $(btn).setAttribute("aria-current", "page"); else $(btn).removeAttribute("aria-current"); continue; }
    $(btn).setAttribute("aria-selected", String(on)); $(btn).tabIndex = on ? 0 : -1;
  }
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
  if (push !== false) writeHash();
}
for (const [n, btn] of MAIN_TABS) $(btn).addEventListener("click", () => showTab(n));
$("mainTabs").addEventListener("keydown", (e) => {
  const i = Math.max(0, TAB_BAR.findIndex(([n]) => n === tabNow())), m = TAB_BAR.length;
  const n = e.key === "ArrowRight" ? (i + 1) % m : e.key === "ArrowLeft" ? (i + m - 1) % m : e.key === "Home" ? 0 : e.key === "End" ? m - 1 : -1;
  if (n < 0) return;
  e.preventDefault(); showTab(TAB_BAR[n][0]); $(TAB_BAR[n][1]).focus();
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
  return { tab: tabNow(), lab: LabView.path(), view: liveView, q: viewState.q, coin: viewState.coin, exit: viewState.exit, trade: detailRow ? detailRow.key : "", tf: chartTf };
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
function writeHash(kind) {
  if (applying) return;
  const st = stateNow(), h = serialize(st);
  const push = kind ? kind === "push" : !lastState || lastState.tab !== st.tab || lastState.view !== st.view || (st.trade && st.trade !== lastState.trade) || (st.tab === "lab" && st.lab !== lastState.lab);
  const sameTab = !lastState || lastState.tab === st.tab; // a page's own query (?f=, ?s=, ?setup=: D143) stays with its page
  lastState = st;
  // every page has its address (D91): the Review its own paths (/review/<trade>, D45), the Journal its state in the hash
  const settingsPath = st.tab === "settings" && location.pathname.startsWith("/settings") ? location.pathname : "/settings";
  const url = (st.tab === "lab" ? st.lab : st.tab === "settings" ? settingsPath : PAGE_PATH[st.tab]) + (sameTab ? location.search : "") + (st.tab === "journal" ? h : "");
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
    const inLab = location.pathname === "/review" || location.pathname.startsWith("/review/");
    // the page from the path; the old addresses (/ and /#tab=chart) still open their page and are written anew (D91)
    const byPath = Object.keys(PAGE_PATH).find((k) => location.pathname === PAGE_PATH[k] || (k === "settings" && location.pathname.startsWith("/settings/"))) || PAGE_ALIAS[location.pathname];
    const legacy = location.pathname === "/" ? pick("tab", MAIN_TABS.map((t) => t[0]), "journal") : "journal";
    showTab(inLab ? "lab" : byPath || legacy, false);
    if (inLab) LabView.route(location.pathname);
    setView(pick("view", VIEWS, "open"), false);
    toolsView = ""; renderTools(); syncFilterControls();
    hashTrade = (p.get("trade") || "").slice(0, 300) || null;
    if (!hashTrade && detailRow) { const dlg = $("drawer"); if (dlg.open) dlg.close(); else afterDetailClosed(); }
    restoreTradeFromHash();
  } finally { applying = false; }
  lastState = stateNow();
  if (location.pathname === "/" || location.hash.includes("tab=") || PAGE_ALIAS[location.pathname]) writeHash("replace"); // an old address: written as the page's own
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
