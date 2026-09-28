// Journal: server calls, risk budget, and the edit and delete dialogs.
// Calls afterJournalChange() (defined in trades-view.js) whenever the saved trades change.

let journalById = {};
const scannedByKey = new Map(); // latest scan result per setup key, so a saved trade can borrow its chart data

// The page speaks R only. Fixed numbers stay only for the old browser backtest and the archived journal fields.
function readLiveInputs() { return { accountSize: 5000, riskPct: 0.0033 }; }

// The last journal is kept in this browser, so the first frame after a reload already shows the trades while the server answers.
const JOURNAL_CACHE_KEY = "nexusJournalCache", JOURNAL_CACHE_MAX = 150;
function readJournalCache() {
  try { const a = JSON.parse(localStorage.getItem(JOURNAL_CACHE_KEY) || "null"); return Array.isArray(a) ? a : null; } catch (e) { return null; }
}
let cacheTimer = 0;
function saveJournalCache() {
  clearTimeout(cacheTimer);
  cacheTimer = setTimeout(() => {
    const slim = Object.values(journalById).sort((a, b) => (b.time || 0) - (a.time || 0)).slice(0, JOURNAL_CACHE_MAX).map((e) => {
      const { entryCandles, detectionSnapshot, ...rest } = e;
      if (rest.snapshot && rest.snapshot.rules) rest.snapshot = { ...rest.snapshot, rules: undefined };
      return rest;
    });
    try { localStorage.setItem(JOURNAL_CACHE_KEY, JSON.stringify(slim)); } catch (err) { /* storage full or blocked, the next load just waits for the server */ }
  }, 300);
}
// Detections the trader deleted. The scan and the watcher never save them again unless the trader restores them.
let dismissedIds = new Set();
function applyJournal(entries, dismissed) {
  journalById = {};
  (entries || []).forEach((e) => { journalById[e.id] = e; });
  if (Array.isArray(dismissed)) dismissedIds = new Set(dismissed);
}

async function loadJournal() {
  try {
    const data = await (await fetch("/api/journal", { cache: "no-store" })).json();
    applyJournal(data.entries, data.dismissed);
    saveJournalCache();
  } catch (e) { console.warn("could not load trade journal", e); toast("Could not load the journal, is the server running?", true); }
}

const nyDayOf = NexusJournalRules.nyDayOf;


async function journalRequest(method, body, query) {
  const res = await fetch("/api/journal" + (query || ""), { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  let data = {};
  try { data = await res.json(); } catch (e) { /* empty body */ }
  if (!res.ok || data.error) throw new Error(data.error || `The server answered ${res.status}`);
  return data;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => { const rd = new FileReader(); rd.onload = () => resolve(rd.result); rd.onerror = reject; rd.readAsDataURL(file); });
}

// The market at a trade's entry (trade-context.js), from the scan's prepared candles of that coin. null when the scan has none.
function contextFor(r) {
  const res = typeof lastResults !== "undefined" && lastResults.get(r.coin), at = confirmedAt(r);
  if (!res || !res.c || !Number.isFinite(at) || !res.data.m5.length || res.data.m5[0].time > at) return null;
  try { return NexusTradeContext.contextAt(res.c, at, { dir: r.dir, entry: r.entry, stop: r.stop, target: r.target }); } catch (e) { console.warn("no context for", r.key, e); return null; }
}

async function openJournalTrade(r, note, screenshot) {
  const existing = journalById[r.key];
  const data = await journalRequest("POST", {
    id: r.key, coin: r.coin, tf: r.tf, time: r.entryTime != null ? r.entryTime : r.time, sess: r.sess, pattern: r.pattern,
    dir: r.dir, grade: r.grade, entry: r.entry, stop: r.stop, target: r.target,
    rewardR: r.rewardR, riskUsd: r.riskUsd, source: "manual", status: "open", entryNote: note || "", entryScreenshot: screenshot || null,
    context: (existing && existing.context) || contextFor(r) || undefined,
    snapshot: {
      styleId: r.styleId, style: r.pattern, zone: r.zone, targetKind: r.targetKind, scenario: r.scenario, confluences: r.confluences, gradePoints: r.points,
      execTf: r.execTf, riskPct: r.riskPct, prevCloseLoc: r.prevCloseLoc, sweptLabel: r.sweptLabel, sweepTime: r.time, entryTime: r.entryTime,
      berlinTime: fmtBerlin(confirmedAt(r)), rules: NexusDetector.effectiveOptions(), styles: NexusDetector.liveStyles().map((s) => s.id), engineVersion: NexusDetector.ENGINE_VERSION,
    },
  });
  journalById[r.key] = data.entry;
  return data.entry;
}

// Closed by hand before the stop or take profit. The result was worked out from the exit price.
async function closeJournalTrade(key, f) {
  const data = await journalRequest("POST", {
    id: key, status: "closed", outcome: f.outcome, rMultiple: f.rMultiple, dollarResult: f.dollarResult, exitPrice: f.exitPrice,
    resolvedTime: Math.floor(Date.now() / 300000) * 300000, // the 5m candle it was closed in, so the chart and one trade per coin know when it ended
    exitNote: f.note || "Closed by hand.", exitScreenshot: f.screenshot || null, followedRules: f.followedRules,
  });
  journalById[key] = data.entry;
  return data.entry;
}

// ---------------------------------------------------------------- auto-journaling
let batching = false;
async function batchAutoJournal(dateRangeMs, opts) {
  const quiet = !!(opts && opts.quiet);
  if (batching) return { ok: true, count: 0 };
  batching = true;
  try { return await runAutoJournal(dateRangeMs, quiet); } finally { batching = false; }
}
async function runAutoJournal(dateRangeMs, quiet) {
  // Every detection of the range (today by default) that is not in the journal yet, saved with the market at its entry
  // (engine/trade-context.js) and settled at once when price already touched its stop or take profit.
  const now = Date.now(), start = (dateRangeMs && dateRangeMs.start) || berlinMidnight(now), end = (dateRangeMs && dateRangeMs.end) || now + 86400000;
  const toProcess = Object.entries(detLog || {})
    .filter(([key, l]) => l && l.snap && !journalById[key] && !dismissedIds.has(key))
    .map(([key, l]) => Object.assign({}, l.snap, { key }))
    .filter((d) => Number.isFinite(d.time) && d.time >= start && d.time <= end);
  if (!toProcess.length) { if (!quiet) toast("No detections to journal"); return { ok: true, count: 0 }; }
  const C = typeof classify === "function" ? classify(now) : null;
  let journaled = 0;
  const errors = [];
  for (const d of toProcess) {
    try {
      const at = confirmedAt(d);
      let bars = fiveFor(d.coin, now);
      if (!bars.length || bars[0].time > at) bars = (await storeCandles(d.coin, "5m", at - 4 * 3600000, now, true)).bars;
      const lp = livePrice.get(d.coin);
      const s = NexusJournalRules.settlement(NexusJournalRules.probeOf(d), bars, now, lp ? { price: lp.price, time: lp.time } : null);
      // the trust the list gave it (the detection log keeps the setup as it was found, before the ranking)
      const ranked = C && C.byKey.get(d.key), dd = ranked && ranked.trust ? Object.assign({}, d, { trust: ranked.trust, expR: ranked.expR }) : d;
      const entry = NexusJournalRules.buildAutoEntry(dd, {
        now, candles5m: bars, context: contextFor(d), result: s ? s.result : null,
        rules: NexusDetector.effectiveOptions(), styles: NexusDetector.liveStyles().map((s) => s.id), engineVersion: NexusDetector.ENGINE_VERSION, berlinTime: fmtBerlin(at),
      });
      const row = C && C.byKey.get(d.key);
      if (row && row.blockedBy) entry.blockedBy = row.blockedBy;
      const data = await journalRequest("POST", entry);
      if (data.entry) { journalById[d.key] = data.entry; journaled++; }
    } catch (err) {
      errors.push(`${d.key}: ${err.message}`);
      console.error("auto-journal error", err);
    }
  }
  afterJournalChange();
  if (errors.length) { console.warn("auto-journal errors:", errors); if (!quiet) toast(`Journaled ${journaled} of ${toProcess.length} (${errors.length} errors)`, true); }
  else if (!quiet && journaled) toast(`Journaled ${journaled} detections`);
  return { ok: true, count: journaled, errors };
}

// ---------------------------------------------------------------- edit dialog
let editingKey = null;
const EF = () => ({
  coin: $("edCoin"), dir: $("edDir"), sess: $("edSess"), grade: $("edGrade"), pattern: $("edPattern"), time: $("edTime"),
  entry: $("edEntry"), stop: $("edStop"), target: $("edTarget"), risk: $("edRisk"), status: $("edStatus"), outcome: $("edOutcome"),
  r: $("edR"), usd: $("edUsd"), verdict: $("edVerdict"), followed: $("edFollowed"), entryNote: $("edEntryNote"), exitNote: $("edExitNote"),
});


// ---------------------------------------------------------------- live summary and warnings for the add and edit dialogs
// p: { dir, entry, stop, target, riskUsd, status, outcome, rMultiple, dollarResult, used (risk already used today, without this trade), counts (does this trade use risk) }
function paintTradeSummary(prefix, p) {
  const n = (v) => Number.isFinite(v), set = (id, t) => setText($(prefix + id), t);
  const have = n(p.entry) && n(p.stop) && n(p.target) && p.entry > 0 && p.stop > 0 && p.target > 0;
  const risk = have ? Math.abs(p.entry - p.stop) : NaN;
  const okSide = have && (p.dir === 1 ? p.stop < p.entry && p.target > p.entry : p.stop > p.entry && p.target < p.entry);
  const rr = have && risk > 0 ? Math.abs(p.target - p.entry) / risk : NaN;
  set("SumRR", n(rr) && okSide ? `${fmtNum(rr, 2)}R` : "-");
  set("SumStop", have && okSide ? pct(p.entry, p.stop) + (p.dir === 1 ? " below" : " above") : "-");
  let result = "Running";
  if (p.status === "closed") result = n(p.rMultiple) ? pnlR(p.rMultiple) : "Closed";
  else if (prefix === "ad") result = "Set by price";
  set("SumResult", result);
  const warns = [];
  if (!have) { /* nothing to warn about yet, the strip shows dashes until the prices are filled in */ }
  else if (!okSide) warns.push(`For a ${p.dir === 1 ? "long" : "short"} the stop must be ${p.dir === 1 ? "below" : "above"} the entry and the take profit ${p.dir === 1 ? "above" : "below"} it.`);
  else if (n(rr) && rr < 1.5 - 1e-6) warns.push(`Reward to risk is ${fmtNum(rr, 2)}R. Your rules need at least 1.5R, so they would not allow this trade.`);
  const list = $(prefix + "Warn");
  setHTML(list, warns.map((w) => `<li>${esc(w)}</li>`).join(""));
  list.hidden = !warns.length;
  const sum = $(prefix + "Sum"); sum.classList.toggle("bad", have && !okSide);
  return { ok: have && okSide, rr };
}

function updateEditRR() {
  const f = EF(), e = journalById[editingKey], val = (x) => (x.value === "" ? NaN : parseFloat(x.value));
  paintTradeSummary("ed", { dir: +f.dir.value, entry: val(f.entry), stop: val(f.stop), target: val(f.target), status: f.status.value, outcome: f.outcome.value, rMultiple: val(f.r) });
}

function openEdit(key) {
  const e = journalById[key];
  if (!e) return toast("That trade is not in the journal", true);
  editingKey = key;
  const f = EF();
  f.coin.value = e.coin || ""; f.dir.value = String(e.dir === -1 ? -1 : 1); f.sess.value = e.sess || ""; f.grade.value = e.grade || "-";
  f.pattern.value = e.pattern || ""; f.time.value = Number.isFinite(e.time) ? berlinInputValue(e.time) : "";
  f.entry.value = e.entry ?? ""; f.stop.value = e.stop ?? ""; f.target.value = e.target ?? ""; f.risk.value = e.riskUsd ?? "";
  f.status.value = e.status === "closed" ? "closed" : "open"; f.outcome.value = e.outcome || "";
  f.r.value = e.rMultiple ?? ""; f.usd.value = e.dollarResult ?? ""; f.verdict.value = e.detectionVerdict || "";
  f.followed.checked = e.followedRules !== false; f.entryNote.value = e.entryNote || ""; f.exitNote.value = e.exitNote || "";
  for (const [tag, img] of [["Entry", $("edEntryShot")], ["Exit", $("edExitShot")]]) {
    const p = e[tag.toLowerCase() + "Screenshot"];
    img.hidden = !p; if (p) img.src = "/" + p + "?t=" + Date.now();
    $("ed" + tag + "File").value = ""; $("ed" + tag + "Remove").checked = false;
  }
  $("edError").hidden = true;
  updateEditRR();
  $("editDialog").showModal();
  $("edEntry").focus({ preventScroll: true });
}

function showEditError(msg) { const b = $("edError"); b.textContent = msg; b.hidden = false; b.scrollIntoView({ block: "nearest" }); }

async function saveEdit(ev) {
  ev.preventDefault();
  const f = EF(), e = journalById[editingKey];
  if (!e) return;
  const nums = { entry: f.entry.value, stop: f.stop.value, target: f.target.value };
  for (const [k, v] of Object.entries(nums)) if (v === "" || !(parseFloat(v) > 0)) return showEditError(`${k === "target" ? "Take profit" : k === "stop" ? "Stop loss" : "Entry"} must be a number above zero.`);
  if (!f.coin.value.trim()) return showEditError("Coin is required.");
  if (f.status.value === "closed" && !f.outcome.value) return showEditError("A closed trade needs an outcome (win, loss or breakeven).");
  const time = berlinInputToMs(f.time.value);
  const fields = {
    coin: f.coin.value.trim().toUpperCase(), dir: +f.dir.value, sess: f.sess.value, grade: f.grade.value, pattern: f.pattern.value,
    entry: nums.entry, stop: nums.stop, target: nums.target, riskUsd: f.risk.value, status: f.status.value,
    outcome: f.status.value === "open" ? "" : f.outcome.value, rMultiple: f.status.value === "open" ? "" : f.r.value, dollarResult: f.status.value === "open" ? "" : f.usd.value,
    detectionVerdict: f.verdict.value, followedRules: f.followed.checked, entryNote: f.entryNote.value, exitNote: f.exitNote.value,
  };
  if (time != null) fields.time = time;
  const body = { edit: true, id: editingKey, fields };
  try {
    for (const tag of ["Entry", "Exit"]) {
      const file = $("ed" + tag + "File").files[0];
      if (file) body[tag.toLowerCase() + "Screenshot"] = await fileToBase64(file);
      else if ($("ed" + tag + "Remove").checked) body["remove" + tag + "Screenshot"] = true;
    }
    $("edSaveBtn").disabled = true;
    const data = await journalRequest("POST", body);
    journalById[editingKey] = data.entry;
    $("editDialog").close();
    toast("Journal entry saved");
    afterJournalChange(editingKey);
  } catch (err) { showEditError(err.message); }
  finally { $("edSaveBtn").disabled = false; }
}

// ---------------------------------------------------------------- delete dialog
let deletingKey = null;
function openDelete(key) {
  const e = journalById[key];
  if (!e) return toast("That trade is not in the journal", true);
  deletingKey = key;
  $("confirmLead").textContent = `This permanently removes ${e.coin} ${e.dir === 1 ? "long" : "short"}, ${fmtBerlin(e.time)} Berlin, from the journal.`;
  const items = ["The journal entry with its notes and prices."];
  if (e.entryScreenshot) items.push("The entry screenshot, " + e.entryScreenshot.split("/").pop() + ".");
  if (e.exitScreenshot) items.push("The exit screenshot, " + e.exitScreenshot.split("/").pop() + ".");
  $("confirmList").innerHTML = items.map((t) => `<li>${esc(t)}</li>`).join("");
  $("confirmError").hidden = true;
  $("confirmAuto").hidden = !NexusJournalRules.isAuto(e);
  $("confirmDialog").showModal();
  $("confirmCancel").focus();
}
async function confirmDelete() {
  try {
    $("confirmOk").disabled = true;
    await journalRequest("DELETE", null, "?id=" + encodeURIComponent(deletingKey));
    delete journalById[deletingKey];
    dismissedIds.add(deletingKey);
    $("confirmDialog").close();
    toast("Journal entry deleted");
    afterJournalChange(deletingKey, true);
  } catch (err) { $("confirmError").textContent = err.message; $("confirmError").hidden = false; }
  finally { $("confirmOk").disabled = false; }
}

function exportJournal() {
  const blob = new Blob([JSON.stringify(Object.values(journalById).map((e) => (e.status === "closed" ? Object.assign({}, e, { exitKind: NexusJournalRules.exitKindOf(e) }) : e)), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = `nexus-journal-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("Journal exported");
}

$("editForm").addEventListener("submit", saveEdit);
["edEntry", "edStop", "edTarget", "edDir", "edRisk", "edStatus", "edOutcome", "edR", "edUsd"].forEach((id) => { $(id).addEventListener("input", updateEditRR); $(id).addEventListener("change", updateEditRR); });
$("confirmOk").addEventListener("click", confirmDelete);
$("confirmCancel").addEventListener("click", () => $("confirmDialog").close());

// A journal entry as a row the tickets and chart understand. A scanned setup with the same key lends its zone and outcome data.
function journalToRow(e) {
  const scanned = scannedByKey.get(e.id) || {};
  return Object.assign({}, scanned, {
    key: e.id, coin: e.coin, tf: e.tf || scanned.tf || "15m", time: e.time, entryTime: e.time, sess: e.sess, pattern: e.pattern, dir: e.dir, grade: e.grade,
    entry: e.entry, stop: e.stop, target: e.target, rewardR: e.rewardR,
    zone: scanned.zone || (e.snapshot && e.snapshot.zone) || null, outcome: e.status === "closed" ? (e.outcome || "closed") : "open",
    rMultiple: e.rMultiple, fromJournal: true,
    paper: !Number.isFinite(e.riskUsd),
    // The marker on the chart comes from the saved result, never from a scan that may use other candles.
    resolvedTime: Number.isFinite(e.resolvedTime) ? e.resolvedTime : null,
    exitKind: NexusJournalRules.exitKindOf(e), exitPrice: Number.isFinite(e.exitPrice) ? e.exitPrice : null,
    endAt: e.status === "closed" ? (Number.isFinite(e.resolvedTime) ? e.resolvedTime : Number.isFinite(e.closedAt) ? e.closedAt * 1000 : null) : null,
    closedAtMs: e.status === "closed" && Number.isFinite(e.closedAt) ? e.closedAt * 1000 : null,
    styleId: scanned.styleId || (e.snapshot && e.snapshot.styleId) || null, afterExit: e.afterExit || null,
    // Why the stop and target sit where they do. scanned only holds today's fresh detections, so a saved trade past that
    // window reads it back from its own snapshot instead (found 2026-09-28: this was recorded but never read back at all).
    stopMethod: scanned.stopMethod || (e.snapshot && e.snapshot.stopKind) || null, targetMethod: scanned.targetMethod || (e.snapshot && e.snapshot.targetKind) || null,
    stopRationale: scanned.stopRationale || (e.snapshot && e.snapshot.stopRationale) || null, targetRationale: scanned.targetRationale || (e.snapshot && e.snapshot.targetRationale) || null,
    // the trust the setup had when the Cockpit found it (older trades have none)
    trust: scanned.trust || (e.snapshot && e.snapshot.trust) || (e.context && e.context.trust) || null,
    expR: Number.isFinite(scanned.expR) ? scanned.expR : e.snapshot && Number.isFinite(e.snapshot.expR) ? e.snapshot.expR : e.context && Number.isFinite(e.context.expR) ? e.context.expR : null,
    rankWhy: scanned.rankWhy || null,
    // the market at the entry as the Cockpit saw it (trade-context.js), and at the exit
    context: e.context || null, exitContext: e.exitContext || null,
    source: e.source, origin: e.origin, taken: e.taken, grossR: !!e.grossR,
    exactEntry: !scanned.key && !(e.snapshot && e.snapshot.sweepTime != null),
  });
}

// Warn before leaving the page with unsaved changes in the edit dialog.
let editDirty = false;
$("editForm").addEventListener("input", () => { editDirty = true; });
$("editDialog").addEventListener("close", () => { editDirty = false; for (const id of ["edEntryShot", "edExitShot"]) { $(id).removeAttribute("src"); $(id).hidden = true; } });
window.addEventListener("beforeunload", (e) => { if (editDirty && $("editDialog").open) { e.preventDefault(); e.returnValue = ""; } });

// Settles every open journal trade the moment price touches its stop or take profit (the forming 5m candle and the live price count),
// and follows every closed trade for a while after its exit (12 hours after a stop, 3 after a take profit) to judge the stop and the target (engine/after-exit.js followUp).
// Runs on startup and every minute, with or without a chart open. The background watcher does the same while the page is closed.
let settling = false;
async function settleOpenTrades() {
  if (settling) return 0;
  settling = true;
  let closed = 0, annotated = 0;
  try {
    const now = Date.now();
    // one request per coin for all its open trades the scan window does not reach, from the oldest entry on (the cache in
    // storeCandles then answers every trade of that coin)
    const oldest = new Map();
    for (const e of Object.values(journalById)) {
      if (!NexusJournalRules.isOpen(e)) continue;
      const row = journalToRow(e), at = confirmedAt(row), scan = fiveForRow(row, now);
      if (scan.length && scan[0].time <= at) continue;
      const from = Math.max(at - 3 * MS5_UI, now - 4900 * MS5_UI);
      if (!oldest.has(e.coin) || from < oldest.get(e.coin)) oldest.set(e.coin, from);
    }
    await Promise.allSettled([...oldest].map(([coin, from]) => storeCandles(coin, "5m", from, now, true)));
    for (const e of Object.values(journalById)) {
      try {
        if (NexusJournalRules.isOpen(e)) {
          const row = journalToRow(e), at = confirmedAt(row);
          let bars = fiveForRow(row, now);
          if (!bars.length || bars[0].time > at) {
            bars = (await storeCandles(e.coin, "5m", Math.max(at - 3 * MS5_UI, now - 4900 * MS5_UI), now, true)).bars;
            rowFive.set(e.id, { bars, at: now });
          }
          const lp = livePrice.get(e.coin);
          const s = NexusJournalRules.settlement(e, bars, now, lp ? { price: lp.price, time: lp.time } : null);
          if (!s) continue;
          journalById[e.id] = (await journalRequest("POST", s.body)).entry; closed++;
          if (typeof announceResolved === "function") announceResolved(journalById[e.id]);
        } else if (needsFollowUp(e, now) && (await followUpOne(e, now))) annotated++;
      } catch (err) { console.warn("could not settle", e.id, err); }
    }
  } finally { settling = false; }
  if (closed || annotated) afterJournalChange();
  return closed;
}
// A closed trade is followed after its exit until a verdict or the end of its follow window. A trade closed by hand has no level to judge.
const autoExitOf = (e) => (e.manualOverride ? null : NexusJournalRules.exitKindOf(e));
const needsFollowUp = (e, now) => e.status === "closed" && !!autoExitOf(e) && Number.isFinite(e.resolvedTime) &&
  !(e.afterExit && Number.isFinite(e.afterExit.endAt)) && now >= e.resolvedTime + 2 * MS5_UI;
async function followUpOne(e, now) {
  const to = Math.min(now, e.resolvedTime + NexusAfterExit.followMsOf(NexusJournalRules.exitKindOf(e)) + MS5_UI);
  const { bars } = await storeCandles(e.coin, "5m", e.resolvedTime, to, to === now);
  const f = NexusAfterExit.followUp({ dir: e.dir, entry: e.entry, stop: e.stop, target: e.target }, { exit: autoExitOf(e), resolvedTime: e.resolvedTime }, bars, now);
  if (!f || f.verdict === "watching") return false;
  // the market when the trade closed, saved next to the verdict so the journal tells what had changed since the entry
  let exitContext;
  try { const c = e.exitContext ? null : await marketAt(e.coin, e.resolvedTime); if (c) exitContext = NexusTradeStory.exitContextAt(NexusTradeContext, c, e.resolvedTime, { dir: e.dir, entry: e.entry, stop: e.stop, target: e.target }, e.context); } catch (err) { console.warn("no exit context for", e.id, err); }
  const res = await fetch("/api/journal/annotate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ id: e.id, afterExit: f }, exitContext ? { exitContext } : {})) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.entry) return false;
  journalById[e.id] = data.entry;
  return true;
}

// ---------------------------------------------------------------- add a trade the Cockpit missed
// You give the side, the prices and the time (a screenshot and notes if you like). The Cockpit works out the rest from the candles of
// that moment: its own detection when it found one, else the killzone scenario, the style it fits, the grade by that style's rule,
// why, and which of its rules would have stopped it. The market at the entry is saved with it, like every other trade.
function riskFor() {
  return null; // R only: no dollar risk is written any more
}
function updateAddRR() {
  const dir = +$("adDir").value, took = false;
  const val = (id) => ($(id).value === "" ? NaN : parseFloat($(id).value));
  return paintTradeSummary("ad", { dir, entry: val("adEntry"), stop: val("adStop"), target: val("adTarget"), status: "open" });
}
function showAddError(msg) { const b = $("addError"); b.textContent = msg; b.hidden = false; b.scrollIntoView({ block: "nearest" }); }
function openAddDialog() {
  $("adCoin").innerHTML = WATCHLIST.map((c) => `<option>${c}</option>`).join("");
  for (const id of ["adEntry", "adStop", "adTarget", "adNote", "adShot"]) $(id).value = "";
  setText($("adShotName"), "No screenshot yet");
  $("adTime").value = berlinInputValue(Date.now() - 30 * 60000);
  $("adDir").value = "1";
  $("addError").hidden = true; updateAddRR();
  $("addDialog").showModal();
  $("adCoin").focus({ preventScroll: true });
}
// The candles around a moment, from the server's store, prepared like the scan (null when the store has too few).
// Only candles closed by that moment are used for a context: contextAt reads nothing later.
async function marketAt(coin, at) {
  const plan = { m5: ["5m", 3], m15: ["15m", 8], h1: ["1h", 30], h4: ["4h", 120], d: ["1d", 260] }, data = {};
  const to = Math.min(Date.now(), at + 3600000);
  await Promise.all(Object.entries(plan).map(async ([k, [tf, days]]) => {
    const got = await storeCandles(coin, tf, at - days * 86400000, to, false);
    data[k] = got.bars;
  }));
  if (data.m5.length < 300 || data.m15.length < 300 || data.h1.length < 100 || data.h4.length < 100 || data.d.length < 60) return null;
  // every grade and no filter: a trade you add by hand is described even when the live rules would not have shown it
  return NexusDetector.prepare(data, { fee: 0.0005, onlyWhen: [], skipWhen: [] });
}
const TRADER_SETUPS = ["killzone-sweep", "killzone-level-retest", "continuation", "poi-reversal"];
async function describeTrade(t) {
  const sess = NexusMarket.sessionOf(t.entryAt - 1), c = await marketAt(t.coin, t.entryAt);
  if (!c) {
    return { context: null, classified: { matched: false, pattern: "New pattern", grade: "-", sess, why: [], blockers: ["Not enough stored candles around that time to describe the setup."] } };
  }
  // every setup of the trader's system, live or not, so your trade lands in the right place
  const styles = NexusDetector.STYLES_ALL.filter((s) => TRADER_SETUPS.includes(s.id));
  const setups = NexusDetector.scan(c, styles, { fromTime: t.entryAt - 86400000 }).setups;
  const classified = NexusTradeContext.classifyTrade(c, t, setups), context = NexusTradeContext.contextAt(c, t.entryAt, t);
  // the market conditions at the entry and the trust they have, like every trade the Cockpit found
  const i5 = NexusDetector.lastClosedIdx(c.data.m5, 300000, t.entryAt), facts = i5 >= 0 ? NexusDetector.factsAt(c, "m5", i5, t.entryAt) : null;
  if (facts) {
    const ex = NexusRanking.expectedR(rankingModel, { styleId: classified.styleId, grade: classified.grade, sess: classified.sess, coin: t.coin, dir: t.dir, facts });
    Object.assign(context, { facts, trust: NexusRanking.trustOf(ex.expR), expR: Math.round(ex.expR * 1000) / 1000 });
  }
  return { classified, context };
}
async function saveAdded(ev) {
  ev.preventDefault();
  const dir = +$("adDir").value, entry = parseFloat($("adEntry").value), stop = parseFloat($("adStop").value), target = parseFloat($("adTarget").value);
  const time = berlinInputToMs($("adTime").value), took = false, coin = $("adCoin").value;
  if (![entry, stop, target].every((v) => v > 0)) return showAddError("Entry, stop loss and take profit must be numbers above zero.");
  if (dir === 1 ? !(stop < entry && entry < target) : !(target < entry && entry < stop)) return showAddError(`For a ${dir === 1 ? "long" : "short"} the stop and take profit must sit on the correct sides of the entry.`);
  if (!Number.isFinite(time) || time > Date.now()) return showAddError("Choose an entry time that has already happened.");
  const rr = Math.abs(target - entry) / Math.abs(entry - stop);
  const id = `MISSED|${coin}|${time}|${dir === 1 ? "long" : "short"}|${Date.now().toString(36)}`;
  const file = $("adShot").files[0];
  try {
    await Activity.run(`Working out the ${coin} setup and the market at that moment`, async () => {
      const { classified: k, context } = await describeTrade({ coin, dir, entry, stop, target, entryAt: time });
      const grade = k.grade === "A+" || k.grade === "A" ? k.grade : "-";
      const data = await journalRequest("POST", {
        id, coin, tf: "5m", time, sess: k.sess || NexusMarket.sessionOf(time - 1) || "", pattern: k.pattern, dir, grade, entry, stop, target, rewardR: rr,
        source: "manual", origin: "missed", taken: took, status: "open", entryNote: $("adNote").value.trim(),
        entryScreenshot: file ? await fileToBase64(file) : null, context: context || undefined,
        snapshot: {
          style: k.pattern, styleId: k.styleId || null, scenario: k.scenario || null, confluences: k.confluences || null, execTf: k.execTf || null,
          entryTime: time, berlinTime: fmtBerlin(time), engineVersion: NexusDetector.ENGINE_VERSION, detected: !!k.matched,
          classified: { matched: !!k.matched, why: k.why || [], blockers: k.blockers || [] },
        },
      });
      journalById[id] = data.entry;
      $("addDialog").close();
      afterJournalChange(id);
      toast(`${coin} added: ${k.matched ? "the Cockpit had found it too" : k.pattern}${grade !== "-" ? ", " + grade : ""}${took ? ", counted toward your risk" : ", paper"}`);
    }, $("adSaveBtn"));
    settleOpenTrades();
  } catch (err) { showAddError(err.message); }
}
$("addForm").addEventListener("submit", saveAdded);
$("addForm").addEventListener("input", updateAddRR);
$("addForm").addEventListener("change", updateAddRR);

// ---------------------------------------------------------------- dismissed trades: the ones you deleted, with a way back
function renderDismissed() {
  const ids = [...dismissedIds], list = $("dismissedList");
  $("dismissedEmpty").hidden = ids.length > 0;
  setHTML(list, ids.map((id) => {
    const d = detLog[id] && detLog[id].snap, name = d ? `${d.coin} ${d.dir === 1 ? "long" : "short"}, ${SESS_NAME[d.sess] || d.sess || ""}, ${fmtBerlin(d.entryTime || d.time)} Berlin` : id.replace(/\|/g, " ").slice(0, 60);
    return `<li><span class="dn">${esc(name)}</span><button class="btn" type="button" data-restore="${esc(id)}">Restore</button></li>`;
  }).join(""));
}
function openDismissed() { renderDismissed(); $("dismissedDialog").showModal(); }
$("dismissedList").addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-restore]"); if (!b) return;
  b.disabled = true;
  try {
    await journalRequest("POST", { id: b.dataset.restore }, "/restore");
    dismissedIds.delete(b.dataset.restore);
    toast("Trade restored. The Cockpit can save it again.");
    renderDismissed(); afterJournalChange(); if (typeof renderTools === "function") { toolsView = ""; renderList(); }
  } catch (err) { b.disabled = false; toast(err.message, true); }
});

// The chosen screenshot's name next to the picker, so it is clear what will be saved.
$("adShot").addEventListener("change", () => { const f = $("adShot").files[0]; setText($("adShotName"), f ? f.name : "No screenshot yet"); });
