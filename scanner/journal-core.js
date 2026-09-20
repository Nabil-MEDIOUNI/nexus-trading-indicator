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

  // When the trade was entered (the confirmation candle), not when the app saved it.
  const entryMs = (e) => (e.snapshot && e.snapshot.entryTime) || e.time || (e.openedAt ? e.openedAt * 1000 : null);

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
    const res = Outcome.resolveTrade({ dir: e.dir, entry: e.entry, stop: e.stop, target: e.target, entryTime: entryMs(e) }, candles, now);
    if (!res) return null;
    return {
      result: res,
      body: {
        id: e.id, status: "closed", outcome: res.outcome, rMultiple: res.rMultiple,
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
  const berlinDayOf = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);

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

  return { berlinDayOf, dayNumbers, isEnterable, createAlertLedger, MIN_RR, isAuto, isOpen, isClosed, countsTowardRisk, isMissed, staysInLive, entryMs, riskUsedToday, leavesLive, settlement, nyDayOf };
});
