// The journal entry lifecycle in one place: who counts toward risk, what shows where, and how an open trade is settled.
// Pure, no DOM and no network. The UI, the review script and the tests all call this.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./engine.js"), require("./outcome.js"));
  else root.NexusJournal = factory(root.NexusEngine, root.NexusOutcome);
})(typeof self !== "undefined" ? self : this, function (E, Outcome) {
  const isAuto = (e) => !!e && e.source === "auto";
  const isOpen = (e) => !!e && e.status === "open";
  const isClosed = (e) => !!e && e.status === "closed";

  // A trade you spotted yourself that the app missed. It uses your risk only when you say you took it.
  const isMissed = (e) => !!e && e.origin === "missed";
  // Only trades you took use your risk. An auto detection, or a missed trade you did not take, never does.
  const countsTowardRisk = (e) => !isAuto(e) && e.taken !== false;

  // The time stored on the entry: the OPEN of the confirmation candle for a detected setup, the typed moment for a trade added by hand.
  // An edit of the time in the journal wins over the frozen snapshot.
  const entryMs = (e) => (Number.isFinite(e.time) ? e.time : (e.snapshot && e.snapshot.entryTime) || (e.openedAt ? e.openedAt * 1000 : null));

  // A setup found by the scanner keeps the sweep time in its snapshot. Everything else (added by hand, older entries) holds the exact entry moment.
  const isExactEntry = (e) => !(e.snapshot && e.snapshot.sweepTime != null);
  // The moment the trade was entered: the CLOSE of the confirmation candle for a detected setup. Same rule as confirmedAt in the page.
  const entryAt = (e) => { const t = entryMs(e); return t == null ? null : t + (isExactEntry(e) ? 0 : TF_MS[e.tf] || 900000); };
  // A detection that is about to be saved, as an entry the state rules understand: the confirmation candle closes at entryTime + its timeframe.
  const probeOf = (d) => ({ status: "open", dir: d.dir, entry: d.entry, stop: d.stop, target: d.target, riskUsd: d.riskUsd, tf: d.tf, time: d.entryTime || d.time, snapshot: { sweepTime: d.time, entryTime: d.entryTime || d.time } });
  const tradeOf = (e) => ({ dir: e.dir, entry: e.entry, stop: e.stop, target: e.target, entryAt: entryAt(e) });

  const nyDayOf = (ms) => new Date(ms - E.nyOffsetHours(ms) * 3600000).toISOString().slice(0, 10);

  function riskUsedToday(entries, now) {
    const today = nyDayOf(now);
    let used = 0;
    for (const e of entries) {
      if (!countsTowardRisk(e) || !Number.isFinite(e.riskUsd)) continue;
      const opened = e.openedAt ? e.openedAt * 1000 : e.time;
      if (opened && nyDayOf(opened) === today) used += e.riskUsd;
    }
    return used;
  }

  // A saved entry leaves the Live list when you took it, or when it is closed. An open auto entry stays in Live.
  const leavesLive = (e) => !!e && (!isAuto(e) || isClosed(e));

  // A saved entry that still belongs in the Live list: a running auto setup you could still take, or a running trade you took.
  // Missed trades you did not take only live in Journaled. enterable: whether an auto setup is still inside its window.
  const staysInLive = (e, enterable) => isOpen(e) && (isAuto(e) ? !!enterable : e.taken !== false);

  // The close request for an open entry, or null while it is still running. candles: closed 5m candles.
  function settlement(e, candles, now) {
    if (!isOpen(e) || ![e.entry, e.stop, e.target].every(Number.isFinite)) return null;
    const res = Outcome.resolveTrade(tradeOf(e), candles, now);
    if (!res) return null;
    return {
      result: res,
      body: {
        id: e.id, status: "closed", autoSettled: true, outcome: res.outcome, rMultiple: res.rMultiple,
        resolvedTime: res.resolvedTime, exitPrice: res.exitPrice,
        dollarResult: Number.isFinite(e.riskUsd) ? res.rMultiple * e.riskUsd : null,
        exitNote: `Closed automatically: ${res.exit}.`,
        followedRules: e.followedRules !== false,
        detectionVerdict: res.outcome === "win" ? "The setup was right" : "The setup was wrong",
      },
    };
  }

  // A setup you could still take right now: running, not yet at its stop or target, inside the fresh window, with a valid reward to risk.
  const MIN_RR = 1.5;
  function isEnterable(r, now, confirmedAtMs, freshMs, hit) {
    return r.outcome === "open" && !hit && Number.isFinite(r.rewardR) && r.rewardR >= MIN_RR - 1e-6 && now - confirmedAtMs <= freshMs;
  }

  // Remembers which trades already raised an alert, across page reloads. storage: anything with getItem and setItem.
  function createAlertLedger(storage, key, keepMs) {
    let seen = {};
    let fresh = false;
    try { const raw = storage.getItem(key); if (raw === null) fresh = true; else seen = JSON.parse(raw) || {}; } catch (e) { fresh = true; }
    const save = () => { try { storage.setItem(key, JSON.stringify(seen)); } catch (e) { /* storage full or blocked */ } };
    return {
      // With no saved ledger yet (first run or cleared storage) what is on screen now is remembered silently, so nothing old fires.
      isFirstRun: () => fresh,
      has: (k) => Object.prototype.hasOwnProperty.call(seen, k),
      add(k, now) { seen[k] = now; for (const o of Object.keys(seen)) if (now - seen[o] > keepMs) delete seen[o]; save(); fresh = false; },
    };
  }

  // The calendar day in Berlin, the clock the trader reads the table in.
  const BERLIN_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }); // built once, it is slow to create
  const berlinDayOf = (ms) => BERLIN_DAY.format(ms);

  // Trades of the same coin on the same Berlin day, numbered by time, so two trades never look alike.
  // rows: anything with key and coin. atMs(row) gives its entry time. Returns Map key -> { n, total }.
  function dayNumbers(rows, atMs) {
    const groups = new Map(), seen = new Set(), out = new Map();
    for (const r of rows) {
      if (seen.has(r.key)) continue;
      seen.add(r.key);
      const k = r.coin + "|" + berlinDayOf(atMs(r));
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    for (const list of groups.values()) {
      list.sort((a, b) => atMs(a) - atMs(b) || String(a.key).localeCompare(String(b.key)));
      list.forEach((r, i) => out.set(r.key, { n: i + 1, total: list.length }));
    }
    return out;
  }

  // ---------------------------------------------------------------- shared by the background watcher (tools/watch.js)
  const TF_MS = { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 };
  // A scanned setup is confirmed when its candle closes.
  const confirmedAtMs = (r) => (r.entryTime != null ? r.entryTime : r.time) + (r.exactEntry ? 0 : TF_MS[r.tf] || 900000);

  // The watcher writes a heartbeat every loop. It counts as alive while the beat is recent.
  const heartbeatFresh = (hb, now, maxAgeMs) => !!hb && Number.isFinite(hb.updatedAt) && hb.alive !== false && now - hb.updatedAt <= (maxAgeMs || 120000);

  // Average true range of the last 14 candles, saved with each entry for the review.
  function atrOf(bars) {
    const last = (bars || []).slice(-14);
    if (last.length < 14) return null;
    const trs = last.map((b, i, a) => (i === 0 ? b.high - b.low : Math.max(b.high - b.low, Math.abs(b.high - a[i - 1].close), Math.abs(b.low - a[i - 1].close))));
    return trs.reduce((x, y) => x + y, 0) / trs.length;
  }

  // The journal entry for a detection. Same fields the page saves when it auto-journals, so a watcher entry and a page entry are the same.
  // ctx: { now, candles5m, levels: { prevDailyHigh, ... }, rules, engineVersion, berlinTime, result (settlement result or null) }
  function buildAutoEntry(d, ctx) {
    const entryTime = d.entryTime || d.time, res = ctx.result || null, lv = ctx.levels || {};
    const entryCandles = (ctx.candles5m || []).slice(-50);
    const entry = {
      id: d.key, coin: d.coin, tf: d.tf || "1h", time: entryTime, sess: d.sess, pattern: d.pattern, dir: d.dir, grade: d.grade,
      entry: d.entry, stop: d.stop, target: d.target, rewardR: d.rewardR, riskUsd: d.riskUsd,
      status: res ? "closed" : "open", source: "auto", autoJournaledAt: ctx.now, detectionSnapshot: d,
      entryCandles, atrAtEntry: atrOf(entryCandles),
      prevDailyHigh: lv.prevDailyHigh ?? null, prevDailyLow: lv.prevDailyLow ?? null,
      prevH4High: lv.prevH4High ?? null, prevH4Low: lv.prevH4Low ?? null,
      prevWeekHigh: lv.prevWeekHigh ?? null, prevWeekLow: lv.prevWeekLow ?? null,
      snapshot: {
        styleId: d.styleId, style: d.pattern, zone: d.zone, targetKind: d.targetKind, scenario: d.scenario, confluences: d.confluences,
        gradePoints: d.points, execTf: d.execTf, riskPct: d.riskPct, prevCloseLoc: d.prevCloseLoc, sweptLabel: d.sweptLabel,
        sweepTime: d.time, entryTime, berlinTime: ctx.berlinTime, rules: ctx.rules, engineVersion: ctx.engineVersion,
      },
    };
    if (res) {
      entry.outcome = res.outcome; entry.rMultiple = res.rMultiple; entry.resolvedTime = res.resolvedTime; entry.exitPrice = res.exitPrice; entry.autoSettled = true;
      entry.dollarResult = Number.isFinite(d.riskUsd) ? res.rMultiple * d.riskUsd : null; entry.closedAt = ctx.now;
    }
    return entry;
  }

  // One watcher decision, pure. rows: the scanned setups as table rows. journalIds: ids already saved. ledger: an alert ledger.
  // Returns which setups alert, which are only remembered (first run), and which detections of today still need saving.
  function planWatch({ rows, journalIds, ledger, now, freshMs }) {
    const valid = rows.filter((r) => isEnterable(r, now, confirmedAtMs(r), freshMs, undefined));
    const first = ledger.isFirstRun();
    const alerts = first ? [] : valid.filter((r) => !ledger.has(r.key));
    const seed = first ? valid : [];
    const today = berlinDayOf(now);
    const toJournal = rows.filter((r) => !journalIds.has(r.key) && berlinDayOf(confirmedAtMs(r)) === today);
    return { alerts, seed, toJournal, first };
  }

  return { probeOf, entryAt, tradeOf, isExactEntry, confirmedAtMs, heartbeatFresh, atrOf, buildAutoEntry, planWatch, berlinDayOf, dayNumbers, isEnterable, createAlertLedger, MIN_RR, isAuto, isOpen, isClosed, countsTowardRisk, isMissed, staysInLive, entryMs, riskUsedToday, leavesLive, settlement, nyDayOf };
});
