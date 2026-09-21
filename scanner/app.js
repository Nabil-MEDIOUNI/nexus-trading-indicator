// Startup, the two main tabs and the keyboard shortcuts. The work is in ui-core.js, chart.js, live-feed.js, journal-ui.js, live-ui.js and backtest-ui.js.

const tabLiveBtn = $("tabLiveBtn"), tabBacktestBtn = $("tabBacktestBtn");
function showTab(name, push) {
  const isLive = name !== "backtest";
  $("liveTab").hidden = !isLive; $("backtestTab").hidden = isLive;
  for (const [btn, on] of [[tabLiveBtn, isLive], [tabBacktestBtn, !isLive]]) { btn.setAttribute("aria-selected", String(on)); btn.tabIndex = on ? 0 : -1; }
  if (detailRow && (isLive === !!detailRow.backtest)) closeDetail();
  if (!isLive) renderBtTable();
  if (push !== false) writeHash();
}
tabLiveBtn.addEventListener("click", () => showTab("live"));
tabBacktestBtn.addEventListener("click", () => showTab("backtest"));
$("mainTabs").addEventListener("keydown", (e) => {
  const order = [tabLiveBtn, tabBacktestBtn], i = order.findIndex((b) => b.getAttribute("aria-selected") === "true");
  const n = e.key === "ArrowRight" ? (i + 1) % 2 : e.key === "ArrowLeft" ? (i + 1) % 2 : e.key === "Home" ? 0 : e.key === "End" ? 1 : -1;
  if (n < 0) return;
  e.preventDefault(); showTab(n === 0 ? "live" : "backtest"); order[n].focus();
});

// ---------------------------------------------------------------- dialogs opened from the top bar
function openDialog(id) { const d = $(id); if (!d.open) d.showModal(); }
$("shortcutsBtn").addEventListener("click", () => openDialog("shortcutsDialog"));
$("helpBtn").addEventListener("click", () => openDialog("helpDialog"));
$("footHelpBtn").addEventListener("click", () => openDialog("helpDialog"));


// ---------------------------------------------------------------- keyboard shortcuts
// They never fire while you type in a field, with a modifier key held, or while a dialog other than the trade panel is open.
let goPending = 0;
const focusedRowKey = () => { const tr = document.activeElement && document.activeElement.closest && document.activeElement.closest("tr[data-k]"); return tr ? tr.dataset.k : null; };
function goView(v) { showTab("live"); if (detailRow) closeDetail(); setView(v); const tab = document.querySelector(`#viewTabs [data-view="${v}"]`); if (tab) tab.focus(); }
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t && t.closest && t.closest("input, textarea, select, [contenteditable='true']")) return;
  const dlg = document.querySelector("dialog[open]");
  if (dlg && dlg.id !== "drawer") return;
  if (t && t.closest && t.closest("#chartWrap") && ["+", "-", "=", "_", "0", "f", "F", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return; // the chart has its own keys
  const k = e.key;
  if (goPending && Date.now() < goPending) {
    goPending = 0;
    const v = { l: "live", j: "journaled" }[k.toLowerCase()];
    if (v) { e.preventDefault(); goView(v); return; }
  }
  const row = detailRow || (focusedRowKey() && findRow(focusedRowKey()));
  if (k === "?") { e.preventDefault(); openDialog("shortcutsDialog"); }
  else if (k === "g") { goPending = Date.now() + 1200; }
  else if (k === "s") { e.preventDefault(); toggleLive(); }
  else if (k === "/") { e.preventDefault(); if (dlg) closeDetail(); goView("journaled"); const f = $("fSearch"); if (f) f.focus(); }
  else if (k === "c" && row) { e.preventDefault(); copyText(tradeText(row), "the trade"); }
  else if (k === "d" && row && !row.pending) { e.preventDefault(); drawOnTradingView(row); }
  else if (k === "e" && row && journalById[row.key]) { e.preventDefault(); openEdit(row.key); }
  else if (k === "Delete" && row && journalById[row.key]) { e.preventDefault(); openDelete(row.key); }
});

// Test hook, only active with ?asof (see asof.js): ?coins=ALGO limits the watchlist so the tests only need fixtures for those coins.
if (window.__asof) { const c = new URLSearchParams(location.search).get("coins"); if (c) { const keep = c.split(",").filter((x) => KRAKEN_PAIRS[x]); WATCHLIST.length = 0; WATCHLIST.push(...keep); } }

// Boot in two steps. Everything that can be drawn from what this browser already knows is drawn in the same task as the scripts,
// so the first paint is complete (tab, list, killzones, cached journal). Then the server answers and the page only updates what changed.
function firstRender() {
  updateRiskBudget();
  readHash();
  renderAll();
  renderBtTable();
  restoreTradeFromHash();
}

(async function start() {
  updateNotifyChip();
  const cached = readJournalCache();
  if (cached) applyJournal(cached);
  firstRender();
  await Promise.all([loadJournal(), loadTvDrawings()]);
  updateRiskBudget(); renderAll(); restoreTradeFromHash(); // rows update in place by key, so an unchanged journal touches no DOM
  let scanWillRun = false; try { scanWillRun = localStorage.getItem("nexusLiveRunning") === "1"; } catch (e) { /* storage blocked */ }
  if (hashTrade && !scanWillRun) dropStaleTrade(); // a trade in the address that nothing shows any more

  // Auto-journal detections on startup (silent, no UI)
  try {
    await batchAutoJournal(null, { quiet: true });
  } catch (e) {
    console.warn("auto-journal on startup failed (non-critical)", e);
  }
  // Stops and take profits are saved from candles every minute, with or without the chart open.
  settleOpenTrades();
  setInterval(settleOpenTrades, 60000);

  try { if (localStorage.getItem("nexusLiveRunning") === "1") startLive(); } catch (e) { /* storage blocked */ }
})();
