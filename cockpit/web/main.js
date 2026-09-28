// Startup, the two main tabs and the keyboard shortcuts. The work is in ui-kit.js, chart.js, price-feed.js, journal-dialogs.js, trades-view.js and backtest-view.js.

const tabLiveBtn = $("tabLiveBtn"), tabBacktestBtn = $("tabBacktestBtn"), tabProgressBtn = $("tabProgressBtn");
const MAIN_TABS = [["live", tabLiveBtn, "liveTab"], ["backtest", tabBacktestBtn, "backtestTab"], ["progress", tabProgressBtn, "progressTab"]];
function showTab(name, push) {
  if (!MAIN_TABS.some(([n]) => n === name)) name = "live";
  for (const [n, btn, panel] of MAIN_TABS) { const on = n === name; $(panel).hidden = !on; btn.setAttribute("aria-selected", String(on)); btn.tabIndex = on ? 0 : -1; }
  if (detailRow && (name === "progress" || (name === "live") === !!detailRow.backtest)) closeDetail();
  if (name === "backtest") renderBtTable();
  if (name === "progress") { progressData = null; renderProgress(); }
  if (push !== false) writeHash();
}
tabLiveBtn.addEventListener("click", () => showTab("live"));
tabBacktestBtn.addEventListener("click", () => showTab("backtest"));
tabProgressBtn.addEventListener("click", () => showTab("progress"));
$("mainTabs").addEventListener("keydown", (e) => {
  const i = MAIN_TABS.findIndex(([, b]) => b.getAttribute("aria-selected") === "true"), m = MAIN_TABS.length;
  const n = e.key === "ArrowRight" ? (i + 1) % m : e.key === "ArrowLeft" ? (i + m - 1) % m : e.key === "Home" ? 0 : e.key === "End" ? m - 1 : -1;
  if (n < 0) return;
  e.preventDefault(); showTab(MAIN_TABS[n][0]); MAIN_TABS[n][1].focus();
});

// ---------------------------------------------------------------- dialogs opened from the top bar
function openDialog(id) { const d = $(id); if (!d.open) d.showModal(); }
$("shortcutsBtn").addEventListener("click", () => openDialog("shortcutsDialog"));
// "Right now" in How it works follows the system as it learns: the live setups, what you approved, the numbers from the last
// research run (run by hand; there is no automatic schedule since it was retired 2026-09-27).
async function paintHelpNow() {
  if (typeof progressData !== "undefined" && !progressData && typeof loadProgress === "function") { try { await loadProgress(); } catch (e) { /* shown without the research numbers */ } }
  const live = NexusDetector.liveStyles().map((s) => s.name), a = NexusDetector.approved(), opt = a.options || {};
  const snaps = (typeof progressData !== "undefined" && progressData && progressData.progress) || [], last = snaps.slice().sort((x, y) => String(x.date).localeCompare(String(y.date))).pop();
  const decisions = (typeof progressData !== "undefined" && progressData && progressData.decisions) || [], lastDec = decisions[decisions.length - 1];
  let cands = [];
  try { const d = (typeof NexusCandidateRows !== "undefined" && (await NexusCandidateRows.refresh())) || null; cands = ((d && d.candidates) || []).filter((c) => c.live).map((c) => c.livePattern || c.label); } catch (e) { /* shown without the candidates */ }
  const bits = [`<b>Right now</b>: the live setups are ${esc(live.join(" and "))}${cands.length ? `, and ${cands.length} provisional candidate${cands.length === 1 ? "" : "s"} (${esc(cands.join("; "))})` : ""}.`];
  const filters = [].concat(opt.skipWhen ? ["skip when " + opt.skipWhen.join(" or ")] : [], opt.onlyWhen ? ["only when " + opt.onlyWhen.join(" or ")] : [], opt.entryMode && opt.entryMode !== "close" ? ["entry " + opt.entryMode] : []);
  bits.push(filters.length ? `You approved: ${esc(filters.join("; "))}.` : "No idea approved yet: the Cockpit runs its own defaults.");
  if (last) bits.push(`Last research run, by hand (${esc(last.date)}${last.engineVersion ? ", engine " + esc(last.engineVersion) : ""}): the live rule made ${last.backtest.netR >= 0 ? "+" : ""}${Number(last.backtest.netR).toFixed(2)}R a trade on the last year${Number.isFinite(last.backtest.winRate) ? `, win rate ${Math.round(last.backtest.winRate * 100)}%` : ""}${last.study && Number.isFinite(last.study.ready) ? `, ${last.study.ready} ideas ready for your decision` : ""}.`);
  if (lastDec) bits.push(`Your last decision: ${esc(lastDec.name)} (${lastDec.verdict === "valid" ? "valid" : "not valid"}).`);
  setHTML($("helpNow"), bits.join(" "));
}
const openHelp = () => { openDialog("helpDialog"); paintHelpNow(); };
$("helpBtn").addEventListener("click", openHelp);
$("footHelpBtn").addEventListener("click", openHelp);
// How it works: the "In words" and "In pictures" tabs, with arrow keys like every tab list
function setHelpTab(pics, focus) {
  $("helpTabWords").setAttribute("aria-selected", String(!pics)); $("helpTabPics").setAttribute("aria-selected", String(pics));
  $("helpTabWords").tabIndex = pics ? -1 : 0; $("helpTabPics").tabIndex = pics ? 0 : -1;
  $("helpWords").hidden = pics; $("helpPics").hidden = !pics;
  if (focus) (pics ? $("helpTabPics") : $("helpTabWords")).focus();
}
$("helpTabWords").addEventListener("click", () => setHelpTab(false));
$("helpTabPics").addEventListener("click", () => setHelpTab(true));
document.querySelector(".help-tabs").addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setHelpTab($("helpTabPics").getAttribute("aria-selected") !== "true", true); } });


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
    const v = { e: "enter", o: "open", h: "history" }[k.toLowerCase()];
    if (v) { e.preventDefault(); goView(v); return; }
  }
  const row = detailRow || (focusedRowKey() && findRow(focusedRowKey()));
  if (k === "?") { e.preventDefault(); openDialog("shortcutsDialog"); }
  else if (k === "g") { goPending = Date.now() + 1200; }
  else if (k === "s") { e.preventDefault(); toggleLive(); }
  else if (k === "/") { e.preventDefault(); if (dlg) closeDetail(); goView("history"); const f = $("fSearch"); if (f) f.focus(); }
  else if (k === "c" && row) { e.preventDefault(); copyText(tradeText(row), "the trade"); }
  else if (k === "d" && row && !row.pending) { e.preventDefault(); drawOnTradingView(row); }
  else if (k === "e" && row && journalById[row.key]) { e.preventDefault(); openEdit(row.key); }
  else if (k === "Delete" && row && journalById[row.key]) { e.preventDefault(); openDelete(row.key); }
});

// Test hook, only active with ?asof (see fake-clock.js): ?coins=ALGO limits the watchlist so the tests only need fixtures for those coins.
if (window.__asof) { const c = new URLSearchParams(location.search).get("coins"); if (c) { const keep = c.split(",").filter((x) => KRAKEN_PAIRS[x]); WATCHLIST.length = 0; WATCHLIST.push(...keep); } }

// Boot in two steps. Everything that can be drawn from what this browser already knows is drawn in the same task as the scripts,
// so the first paint is complete (tab, list, killzones, cached journal). Then the server answers and the page only updates what changed.
function firstRender() {
  readHash();
  renderAll();
  renderBtTable();
  restoreTradeFromHash();
}

// The settings the trader approved on the Evidence page (the detector reads them before the first scan).
async function loadApprovedSettings() {
  try { NexusDetector.applyApproved(await (await fetch("/api/settings", { cache: "no-store" })).json()); } catch (e) { /* the defaults stay */ }
  if (typeof btDefaultStyles === "function") btDefaultStyles(); // the Backtest page starts from the live setups
}

(async function start() {
  updateNotifyChip();
  const cached = readJournalCache();
  if (cached) applyJournal(cached);
  firstRender();
  await Promise.all([loadJournal(), loadTvDrawings(), loadApprovedSettings()]);
  renderAll(); restoreTradeFromHash(); // rows update in place by key, so an unchanged journal touches no DOM
  let scanWillRun = false; try { scanWillRun = localStorage.getItem("nexusLiveRunning") === "1"; } catch (e) { /* storage blocked */ }
  if (hashTrade && !scanWillRun) dropStaleTrade(); // a trade in the address that nothing shows any more

  // Auto-journal detections on startup (silent, no UI)
  try {
    await batchAutoJournal(null, { quiet: true });
  } catch (e) {
    console.warn("auto-journal on startup failed (non-critical)", e);
  }
  // Every minute, with or without a chart open: open trades are closed the moment price touched a level, and closed trades are
  // followed for up to 24 hours after their exit.
  settleOpenTrades();
  setInterval(settleOpenTrades, 60000);

  try { if (localStorage.getItem("nexusLiveRunning") === "1") startLive(); } catch (e) { /* storage blocked */ }
})();
