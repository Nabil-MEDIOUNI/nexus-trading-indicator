// Startup, the main tabs, the address bar and the keyboard shortcuts. The work is in ui-kit.js, chart.js, price-feed.js and journal-view.js.

const MAIN_TABS = [["journal", "tabJournalBtn", "journalTab"], ["lab", "tabLabBtn", "labTab"], ["chart", "tabChartBtn", "chartTab"]]; // Journal first (D47)
const tabNow = () => (MAIN_TABS.find(([, , panel]) => !$(panel).hidden) || MAIN_TABS[0])[0];
function showTab(name, push) {
  if (!MAIN_TABS.some(([n]) => n === name)) name = "journal";
  for (const [n, btn, panel] of MAIN_TABS) { const on = n === name; $(panel).hidden = !on; $(btn).setAttribute("aria-selected", String(on)); $(btn).tabIndex = on ? 0 : -1; }
  document.documentElement.dataset.tab = name;
  if (name !== "journal" && detailRow) closeDetail();
  if (name === "lab") LabView.show(); else LabView.hide(); // the Lab borrows the chart and gives it back (lab-view.js)
  if (name === "chart") ChartView.show();
  if (push !== false) writeHash();
}
for (const [n, btn] of MAIN_TABS) $(btn).addEventListener("click", () => showTab(n));
$("mainTabs").addEventListener("keydown", (e) => {
  const i = MAIN_TABS.findIndex(([n]) => n === tabNow()), m = MAIN_TABS.length;
  const n = e.key === "ArrowRight" ? (i + 1) % m : e.key === "ArrowLeft" ? (i + m - 1) % m : e.key === "Home" ? 0 : e.key === "End" ? m - 1 : -1;
  if (n < 0) return;
  e.preventDefault(); showTab(MAIN_TABS[n][0]); $(MAIN_TABS[n][1]).focus();
});

// ---------------------------------------------------------------- page state in the address bar
// tab, list (view), History filters, the open trade and its chart timeframe. Back and Forward come back to the same screen.
// Anything invalid falls back to its default. Only what differs from the default is written.
let lastState = null, applying = false, hashTrade = null;
function stateNow() {
  return { tab: tabNow(), lab: LabView.path(), view: liveView, q: viewState.q, coin: viewState.coin, exit: viewState.exit, trade: detailRow ? detailRow.key : "", tf: chartTf };
}
function serialize(st) {
  const p = new URLSearchParams();
  if (st.tab !== "journal") p.set("tab", st.tab);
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
  lastState = st;
  // the Lab has paths of its own (/lab, /lab/<trade>, /lab/new, D45); the other tabs live at / with the hash
  const url = (st.tab === "lab" ? st.lab : "/") + location.search + (st.tab === "lab" ? "" : h);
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
    showTab(inLab ? "lab" : pick("tab", MAIN_TABS.map((t) => t[0]), "journal"), false);
    if (inLab) LabView.route(location.pathname);
    setView(pick("view", VIEWS, "open"), false);
    toolsView = ""; renderTools(); syncFilterControls();
    hashTrade = (p.get("trade") || "").slice(0, 300) || null;
    if (!hashTrade && detailRow) { const dlg = $("drawer"); if (dlg.open) dlg.close(); else afterDetailClosed(); }
    restoreTradeFromHash();
  } finally { applying = false; }
  lastState = stateNow();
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
