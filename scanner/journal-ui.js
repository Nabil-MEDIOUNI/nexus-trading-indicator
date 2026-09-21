// Journal: server calls, risk budget, and the edit and delete dialogs.
// Calls afterJournalChange() (defined in live-ui.js) whenever the saved trades change.

let journalById = {};
const scannedByKey = new Map(); // latest scan result per setup key, so a saved trade can borrow its chart data

function readLiveInputs() {
  return {
    accountSize: Math.max(1, +$("accountSize").value || 5000),
    riskPctA: Math.max(0, +$("riskPctA").value || 0.5) / 100,
    riskPctAPlus: Math.max(0, +$("riskPctAPlus").value || 1) / 100,
  };
}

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

const nyDayOf = NexusJournal.nyDayOf;
const riskUsedToday = () => NexusJournal.riskUsedToday(Object.values(journalById), Date.now());
function updateRiskBudget() {
  const cap = readLiveInputs().accountSize * 0.01, used = riskUsedToday();
  $("budgetText").textContent = `$${fmtNum(used, 0, true)} of $${fmtNum(cap, 0, true)}`;
  $("budgetChip").classList.toggle("low", used >= cap);
}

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

async function openJournalTrade(r, note, screenshot) {
  const data = await journalRequest("POST", {
    id: r.key, coin: r.coin, tf: r.tf, time: r.entryTime != null ? r.entryTime : r.time, sess: r.sess, pattern: r.pattern,
    dir: r.dir, grade: r.grade, entry: r.entry, stop: r.stop, target: r.target,
    rewardR: r.rewardR, riskUsd: r.riskUsd, source: "manual", status: "open", entryNote: note || "", entryScreenshot: screenshot || null,
    snapshot: {
      styleId: r.styleId, style: r.pattern, zone: r.zone, targetKind: r.targetKind, scenario: r.scenario, confluences: r.confluences, gradePoints: r.points,
      execTf: r.execTf, riskPct: r.riskPct, prevCloseLoc: r.prevCloseLoc, sweptLabel: r.sweptLabel, sweepTime: r.time, entryTime: r.entryTime,
      berlinTime: fmtBerlin(confirmedAt(r)), rules: { ...NexusSetups.DEFAULTS }, engineVersion: NexusSetups.ENGINE_VERSION,
    },
  });
  journalById[r.key] = data.entry;
  return data.entry;
}

async function closeJournalTrade(key, f) {
  const num = (v) => (v === "" || v == null ? null : +v);
  const data = await journalRequest("POST", {
    id: key, status: "closed", outcome: f.outcome, rMultiple: num(f.rMultiple), dollarResult: num(f.dollarResult),
    exitNote: f.note || "", exitScreenshot: f.screenshot || null, followedRules: f.followedRules, detectionVerdict: f.detectionVerdict,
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
  // Auto-journal all unprocessed detections from detLog within a date range.
  // dateRangeMs: { start: timestamp, end: timestamp } or null for today.

  if (!detLog || typeof detLog !== "object") {
    toast("Detection log is empty", true);
    return { ok: false, count: 0 };
  }

  const now = Date.now();
  let start = dateRangeMs?.start || berlinMidnight(now);
  let end = dateRangeMs?.end || (now + 86400000);

  const toProcess = [];
  for (const [key, logEntry] of Object.entries(detLog)) {
    if (!logEntry.snap || journalById[key] || dismissedIds.has(key)) continue; // already journaled, or deleted by the trader
    const time = logEntry.snap.time || logEntry.snap.sweepTime;
    if (time && time >= start && time <= end) {
      toProcess.push({ key, logEntry, detection: logEntry.snap });
    }
  }

  if (!toProcess.length) {
    if (!quiet) toast("No detections to journal");
    return { ok: true, count: 0 };
  }

  // Show progress
  $("scanBar").classList.add("on");

  let journaled = 0;
  const errors = [];
  const seriesCache = new Map(); // one Kraken request per coin and timeframe in this run, not one per detection
  const series = (coin, tf, days) => {
    const k = `${coin}|${tf}|${days}`;
    if (!seriesCache.has(k)) seriesCache.set(k, fetchSeries("kraken", coin, tf, days));
    return seriesCache.get(k);
  };

  for (const item of toProcess) {
    try {
      const d = item.detection;
      const entryTime = d.entryTime || d.time;

      // Fetch candlestick data around entry time to analyze TP/SL placement
      let entryCandles = [];
      let atrAtEntry = null;
      let prevDailyHigh = null, prevDailyLow = null;
      let prevH4High = null, prevH4Low = null;
      let prevWeekHigh = null, prevWeekLow = null;
      let outcome = "open", rMultiple = null, bars5m = [];

      try {
        // Get 5m bars around entry for TP/SL analysis
        bars5m = await series(d.coin, "5m", 3);
        if (bars5m && bars5m.length) {
          entryCandles = bars5m.slice(-50); // last 50 bars (250 min window)

          // Calculate ATR at entry (using last 14 bars)
          const atrBars = entryCandles.slice(-14);
          if (atrBars.length >= 14) {
            const trs = atrBars.map((bar, i, arr) => {
              if (i === 0) return bar.high - bar.low;
              return Math.max(bar.high - bar.low, Math.abs(bar.high - arr[i-1].close), Math.abs(bar.low - arr[i-1].close));
            });
            atrAtEntry = trs.reduce((a, b) => a + b, 0) / trs.length;
          }
        }

        // Get previous level data (Daily, 4H, 1W)
        const daily = await series(d.coin, "1d", 2);
        if (daily && daily.length >= 2) {
          const prevBar = daily[daily.length - 2];
          prevDailyHigh = prevBar.high;
          prevDailyLow = prevBar.low;
        }

        const h4 = await series(d.coin, "4h", 2);
        if (h4 && h4.length >= 2) {
          const prevBar = h4[h4.length - 2];
          prevH4High = prevBar.high;
          prevH4Low = prevBar.low;
        }

        const week = await series(d.coin, "1w", 2);
        if (week && week.length >= 2) {
          const prevBar = week[week.length - 2];
          prevWeekHigh = prevBar.high;
          prevWeekLow = prevBar.low;
        }

        // Settle from the 5m candles after the entry, the same rule the live watch uses
        const s = NexusJournal.settlement(NexusJournal.probeOf(d), bars5m, Date.now());
        if (s) { outcome = s.result.outcome; rMultiple = s.result.rMultiple; }
      } catch (err) {
        console.warn(`could not fetch data for ${d.coin}`, err);
        // continue with whatever data we have
      }

      // Create journal entry
      const entry = {
        id: item.key,
        coin: d.coin,
        tf: d.tf || "1h",
        time: entryTime,
        sess: d.sess,
        pattern: d.pattern,
        dir: d.dir,
        grade: d.grade,
        entry: d.entry,
        stop: d.stop,
        target: d.target,
        rewardR: d.rewardR,
        riskUsd: d.riskUsd,
        status: outcome === "open" ? "open" : "closed",
        source: "auto",
        autoJournaledAt: now,
        detectionSnapshot: d,
        entryCandles: entryCandles,
        atrAtEntry: atrAtEntry,
        prevDailyHigh, prevDailyLow,
        prevH4High, prevH4Low,
        prevWeekHigh, prevWeekLow,
        snapshot: {
          styleId: d.styleId,
          style: d.pattern,
          zone: d.zone,
          targetKind: d.targetKind,
          scenario: d.scenario,
          confluences: d.confluences,
          gradePoints: d.points,
          execTf: d.execTf,
          riskPct: d.riskPct,
          prevCloseLoc: d.prevCloseLoc,
          sweptLabel: d.sweptLabel,
          sweepTime: d.time,
          entryTime: entryTime,
          berlinTime: fmtBerlin(entryTime),
          rules: { ...NexusSetups.DEFAULTS },
          engineVersion: NexusSetups.ENGINE_VERSION,
        }
      };

      if (outcome !== "open") {
        entry.outcome = outcome;
        entry.rMultiple = rMultiple;
        entry.dollarResult = Number.isFinite(d.riskUsd) ? rMultiple * d.riskUsd : null;
        entry.closedAt = now;
      }

      // Send to server
      const data = await journalRequest("POST", entry);
      journalById[item.key] = data.entry;
      journaled++;
    } catch (err) {
      errors.push(`${item.key}: ${err.message}`);
      console.error("auto-journal error", err);
    }
  }

  $("scanBar").classList.remove("on");

  afterJournalChange();

  if (errors.length) {
    console.warn("auto-journal errors:", errors);
    if (!quiet) toast(`Journaled ${journaled}/${toProcess.length} (${errors.length} errors)`, true);
  } else {
    if (!quiet && journaled) toast(`Journaled ${journaled} detections`);
  }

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
  set("SumRisk", n(p.riskUsd) ? `$${fmtNum(p.riskUsd, 2, true)}` : "Not counted");
  let result = "Running";
  if (p.status === "closed") {
    const o = p.outcome === "win" ? "Win" : p.outcome === "loss" ? "Loss" : p.outcome === "breakeven" ? "Breakeven" : "Closed";
    result = o + (n(p.rMultiple) ? ` ${fmtR(p.rMultiple)}` : "") + (n(p.dollarResult) ? ` (${fmtUsd(p.dollarResult)})` : "");
  } else if (prefix === "ad") result = "By price";
  set("SumResult", result);
  const cap = readLiveInputs().accountSize * 0.01, warns = [];
  if (!have) { /* nothing to warn about yet, the strip shows dashes until the prices are filled in */ }
  else if (!okSide) warns.push(`For a ${p.dir === 1 ? "long" : "short"} the stop must be ${p.dir === 1 ? "below" : "above"} the entry and the take profit ${p.dir === 1 ? "above" : "below"} it.`);
  else if (n(rr) && rr < 1.5 - 1e-6) warns.push(`Reward to risk is ${fmtNum(rr, 2)}R. Your rules need at least 1.5R, so they would not allow this trade.`);
  if (p.counts && n(p.riskUsd) && p.used + p.riskUsd > cap + 1e-6) warns.push(`This trade takes today's risk to $${fmtNum(p.used + p.riskUsd, 0, true)}. Your daily limit is $${fmtNum(cap, 0, true)}.`);
  const list = $(prefix + "Warn");
  setHTML(list, warns.map((w) => `<li>${esc(w)}</li>`).join(""));
  list.hidden = !warns.length;
  const sum = $(prefix + "Sum"); sum.classList.toggle("bad", have && !okSide);
  return { ok: have && okSide, rr };
}

function updateEditRR() {
  const f = EF(), e = journalById[editingKey], val = (x) => (x.value === "" ? NaN : parseFloat(x.value));
  const counts = !!e && NexusJournal.countsTowardRisk(e);
  const used = NexusJournal.riskUsedToday(Object.values(journalById).filter((x) => x.id !== editingKey), Date.now());
  paintTradeSummary("ed", { dir: +f.dir.value, entry: val(f.entry), stop: val(f.stop), target: val(f.target), riskUsd: val(f.risk), status: f.status.value, outcome: f.outcome.value, rMultiple: val(f.r), dollarResult: val(f.usd), used, counts });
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
  $("confirmAuto").hidden = !NexusJournal.isAuto(e);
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
  const blob = new Blob([JSON.stringify(Object.values(journalById), null, 2)], { type: "application/json" });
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
  const size = Number.isFinite(e.riskUsd) && e.entry !== e.stop ? Math.abs(e.riskUsd / (e.entry - e.stop)) : null;
  return Object.assign({}, scanned, {
    key: e.id, coin: e.coin, tf: e.tf || scanned.tf || "15m", time: e.time, entryTime: e.time, sess: e.sess, pattern: e.pattern, dir: e.dir, grade: e.grade,
    entry: e.entry, stop: e.stop, target: e.target, rewardR: e.rewardR, riskUsd: e.riskUsd, positionSize: size,
    zone: scanned.zone || (e.snapshot && e.snapshot.zone) || null, outcome: e.status === "closed" ? (e.outcome || "closed") : "open",
    rMultiple: e.rMultiple, dollarResult: e.dollarResult, fromJournal: true,
    // The marker on the chart comes from the saved result, never from a scan that may use other candles.
    resolvedTime: Number.isFinite(e.resolvedTime) ? e.resolvedTime : null,
    endAt: e.status === "closed" ? (Number.isFinite(e.resolvedTime) ? e.resolvedTime : Number.isFinite(e.closedAt) ? e.closedAt * 1000 : null) : null,
    source: e.source, origin: e.origin, taken: e.taken,
    exactEntry: !scanned.key && !(e.snapshot && e.snapshot.sweepTime != null),
  });
}

// Warn before leaving the page with unsaved changes in the edit dialog.
let editDirty = false;
$("editForm").addEventListener("input", () => { editDirty = true; });
$("editDialog").addEventListener("close", () => { editDirty = false; for (const id of ["edEntryShot", "edExitShot"]) { $(id).removeAttribute("src"); $(id).hidden = true; } });
window.addEventListener("beforeunload", (e) => { if (editDirty && $("editDialog").open) { e.preventDefault(); e.returnValue = ""; } });

// Settles every open journal trade from candles, so a stop or take profit is saved even when no chart is open.
let settling = false;
async function settleOpenTrades() {
  if (settling) return 0;
  settling = true;
  let closed = 0, refreshed = false;
  try {
    const barsByCoin = {};
    for (const e of Object.values(journalById).filter(NexusJournal.isOpen)) {
      try {
        if (!barsByCoin[e.coin]) {
          barsByCoin[e.coin] = await fetchSeries("kraken", e.coin, "5m", 3);
          // Keep the closed candles for the table and the chart, so every open trade has a state even when it is not being scanned.
          const closedNow = barsByCoin[e.coin].filter((b) => b.time + 300000 <= Date.now()), have = barsByCoinTf[e.coin + "|5m"];
          if (!have || !have.length || closedNow.length >= have.length) { barsByCoinTf[e.coin + "|5m"] = closedNow; refreshed = true; }
        }
        const s = NexusJournal.settlement(e, barsByCoin[e.coin], Date.now());
        if (!s) continue;
        s.body.exitNote = `Closed automatically: ${s.result.exit} at ${fmtBerlin(s.result.resolvedTime)} Berlin.`;
        journalById[e.id] = (await journalRequest("POST", s.body)).entry; closed++;
        if (typeof announceResolved === "function") announceResolved(journalById[e.id]);
      } catch (err) { console.warn("could not settle", e.id, err); }
    }
  } finally { settling = false; }
  if (closed) afterJournalChange(); else if (refreshed && typeof renderList === "function") renderList();
  return closed;
}

// ---------------------------------------------------------------- add a trade the app missed
function updateAddRR() {
  const dir = +$("adDir").value, took = $("adTook").checked, grade = $("adGrade").value, inputs = readLiveInputs();
  const val = (id) => ($(id).value === "" ? NaN : parseFloat($(id).value));
  const riskUsd = took ? Math.round(inputs.accountSize * (grade === "A+" ? inputs.riskPctAPlus : inputs.riskPctA) * 100) / 100 : NaN;
  const r = paintTradeSummary("ad", { dir, entry: val("adEntry"), stop: val("adStop"), target: val("adTarget"), riskUsd, status: "open", used: riskUsedToday(), counts: took });
  const t = $("adRR"); t.hidden = true; setText(t, "");
  return r;
}
function showAddError(msg) { const b = $("addError"); b.textContent = msg; b.hidden = false; b.scrollIntoView({ block: "nearest" }); }
function openAddDialog() {
  $("adCoin").innerHTML = WATCHLIST.map((c) => `<option>${c}</option>`).join("");
  for (const id of ["adEntry", "adStop", "adTarget", "adNote"]) $(id).value = "";
  $("adTime").value = berlinInputValue(Date.now() - 30 * 60000);
  $("adDir").value = "1"; $("adGrade").value = "A"; $("adTook").checked = false;
  $("addError").hidden = true; updateAddRR();
  $("addDialog").showModal();
  $("adCoin").focus({ preventScroll: true });
}
async function saveAdded(ev) {
  ev.preventDefault();
  const dir = +$("adDir").value, entry = parseFloat($("adEntry").value), stop = parseFloat($("adStop").value), target = parseFloat($("adTarget").value);
  const time = berlinInputToMs($("adTime").value), took = $("adTook").checked, grade = $("adGrade").value, coin = $("adCoin").value;
  if (![entry, stop, target].every((v) => v > 0)) return showAddError("Entry, stop loss and take profit must be numbers above zero.");
  if (dir === 1 ? !(stop < entry && entry < target) : !(target < entry && entry < stop)) return showAddError(`For a ${dir === 1 ? "long" : "short"} the stop and take profit must sit on the correct sides of the entry.`);
  if (!Number.isFinite(time) || time > Date.now()) return showAddError("Choose an entry time that has already happened.");
  const inputs = readLiveInputs(), riskUsd = took ? Math.round(inputs.accountSize * (grade === "A+" ? inputs.riskPctAPlus : inputs.riskPctA) * 100) / 100 : null;
  const rr = Math.abs(target - entry) / Math.abs(entry - stop);
  const id = `MISSED|${coin}|${time}|${dir === 1 ? "long" : "short"}|${Date.now().toString(36)}`;
  $("adSaveBtn").disabled = true;
  try {
    const data = await journalRequest("POST", {
      id, coin, tf: "5m", time, sess: $("adSess").value, pattern: "Your own setup", dir, grade, entry, stop, target, rewardR: rr, riskUsd,
      source: "manual", origin: "missed", taken: took, status: "open", entryNote: $("adNote").value.trim(),
      snapshot: { style: "Your own setup", entryTime: time, berlinTime: fmtBerlin(time), engineVersion: NexusSetups.ENGINE_VERSION, detected: false },
    });
    journalById[id] = data.entry;
    $("addDialog").close();
    afterJournalChange(id);
    toast(took ? "Trade added and counted toward your risk" : "Missed trade added");
    settleOpenTrades();
  } catch (err) { showAddError(err.message); } finally { $("adSaveBtn").disabled = false; }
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
    toast("Trade restored. The scanner can save it again.");
    renderDismissed(); afterJournalChange(); if (typeof renderTools === "function") { toolsView = ""; renderList(); }
  } catch (err) { b.disabled = false; toast(err.message, true); }
});
