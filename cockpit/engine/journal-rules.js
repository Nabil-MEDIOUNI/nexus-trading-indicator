// The journal entry lifecycle in one place: who counts toward risk, what shows where, and how an open trade is settled.
// Pure, no DOM and no network. The UI, the review script and the tests all call this.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./trade-state.js"));
  else root.NexusJournalRules = factory(root.NexusMarket, root.NexusTradeState);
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

  // A setup found by the Cockpit keeps the sweep time in its snapshot. Everything else (added by hand, older entries) holds the exact entry moment.
  const isExactEntry = (e) => !(e.snapshot && e.snapshot.sweepTime != null);
  // The moment the trade was entered: the CLOSE of the confirmation candle for a detected setup. Same rule as confirmedAt in the page.
  const entryAt = (e) => { const t = entryMs(e); return t == null ? null : t + (isExactEntry(e) ? 0 : TF_MS[e.tf] || 900000); };
  // A detection that is about to be saved, as an entry the state rules understand: the confirmation candle closes at entryTime + its timeframe.
  const probeOf = (d) => ({ status: "open", dir: d.dir, entry: d.entry, stop: d.stop, target: d.target, riskUsd: d.riskUsd, tf: d.tf, time: d.entryTime || d.time, snapshot: { sweepTime: d.time, entryTime: d.entryTime || d.time } });
  const tradeOf = (e) => ({ dir: e.dir, entry: e.entry, stop: e.stop, target: e.target, entryAt: entryAt(e), gross: !!e.grossR });

  const nyDayOf = (ms) => new Date(ms - E.nyOffsetHours(ms) * 3600000).toISOString().slice(0, 10);

  // How much of the day's 1 percent is in use (since engine 2026-09-25-a, like the four-year account test): the risk of EVERY open
  // trade you took, whatever day it opened, minus the result of your trades that closed today (a win gives room back, a loss uses
  // it). A new trade fits when this plus its own risk stays within the day's 1 percent, so the day can never lose more than that.
  function riskUsedToday(entries, now) {
    const today = nyDayOf(now);
    let open = 0, closed = 0;
    for (const e of entries) {
      if (!countsTowardRisk(e) || !Number.isFinite(e.riskUsd)) continue;
      if (e.status !== "closed") { open += e.riskUsd; continue; }
      const t = Number.isFinite(e.resolvedTime) ? e.resolvedTime : e.closedAt ? e.closedAt * 1000 : null;
      if (t && nyDayOf(t) === today && Number.isFinite(e.rMultiple)) closed += e.rMultiple * e.riskUsd;
    }
    return Math.max(0, open - closed);
  }

  // How a trade ended: 'stop' or 'target' (no day end, no time limit), or null for a trade the trader closed by hand at another price.
  const exitKindName = (exit) => (exit === "stop" || exit === "target" ? exit : null);
  function exitKindOf(e) {
    if (!e || e.status !== "closed") return null;
    if (e.exitKind === "stop" || e.exitKind === "target") return e.exitKind;
    if (e.manualOverride) return null; // closed or edited by hand: no level was touched
    return e.outcome === "win" ? "target" : e.outcome === "loss" ? "stop" : null;
  }

  // The close request for an open entry, or null while it is still running.
  // candles: 5m candles, the forming one included (a touch counts at once). live (optional): { price, time } a traded price.
  function settlement(e, candles, now, live) {
    if (!isOpen(e) || ![e.entry, e.stop, e.target].every(Number.isFinite)) return null;
    const res = Outcome.resolveTrade(tradeOf(e), candles, now, live);
    if (!res) return null;
    const kind = exitKindName(res.exit);
    return {
      result: res,
      body: {
        id: e.id, status: "closed", autoSettled: true, outcome: res.outcome, rMultiple: res.rMultiple,
        resolvedTime: res.resolvedTime, exitPrice: res.exitPrice, exitKind: kind,
        dollarResult: Number.isFinite(e.riskUsd) ? res.rMultiple * e.riskUsd : null,
        exitNote: `Closed automatically: price touched the ${kind === "target" ? "take profit" : "stop loss"}.`,
        followedRules: e.followedRules !== false,
      },
    };
  }

  // ---------------------------------------------------------------- Enter now: one lifecycle rule (since 2026-09-27)
  // A confirmed setup is valid, and listed in Enter now, while BOTH hold:
  //   1. its killzone still runs (the clock, never a fixed "60 minutes after the confirmation"), and
  //   2. price is still close to the planned entry: not more than BAND.chase R beyond it (the move is gone, chasing is not allowed)
  //      and not more than BAND.adverse R against it. Once outside, it stays out until price comes back inside the inner band
  //      (BAND.rechase, BAND.readverse), so a price flickering around the edge cannot make the row blink in and out.
  // A limit order that waits for its retest ends with its limit window too (limitUntil). What is no longer valid leaves Enter now
  // by itself: it is a trade that runs (Open) or it is gone (a cancelled order).
  const MIN_RR = 1.5;
  const BAND = { chase: 0.3, adverse: 0.6, rechase: 0.2, readverse: 0.45 };
  // The end of the killzone named sess that holds the moment at (by the clock: a running killzone has no last candle yet).
  function kzEndOf(sess, at) {
    if (!sess || !Number.isFinite(at)) return null;
    const step = 5 * 60000;
    let e = Math.floor((at - 1) / step) * step;
    if (E.sessionOf(e) !== sess) return null;
    for (let k = 0; k < 96 && E.sessionOf(e) === sess; k++) e += step;
    return e;
  }
  // When the entry window ends: the end of the setup's own killzone (kept on the row, or worked out from its session and moment),
  // shortened by the limit window of an order that waits for its retest.
  function enterUntil(r, confirmedAtMs) {
    let end = Number.isFinite(r.kzEnd) ? r.kzEnd : kzEndOf(r.sess, confirmedAtMs);
    if (!Number.isFinite(end)) end = confirmedAtMs + 60 * 60000; // a row without a killzone (added by hand): one hour
    if (Number.isFinite(r.limitUntil)) end = Math.min(end, r.limitUntil);
    return end;
  }
  // How far price is from the planned entry, in R, positive toward the target.
  const distanceR = (r, price) => (Number.isFinite(price) && r.entry !== r.stop ? ((price - r.entry) * r.dir) / Math.abs(r.entry - r.stop) : null);
  // The price band with its memory. latched: the setup was outside the band before. Returns { valid, latched, d }.
  function bandState(r, price, latched) {
    const d = distanceR(r, price);
    if (d === null) return { valid: true, latched: !!latched, d: null };
    const valid = latched ? d >= -BAND.readverse && d <= BAND.rechase : d >= -BAND.adverse && d <= BAND.chase;
    return { valid, latched: !valid, d };
  }
  // hit: the trade already touched a level (it is closed). price: the live price. latched: see bandState.
  function enterState(r, now, confirmedAtMs, hit, price, latched) {
    const endsAt = enterUntil(r, confirmedAtMs);
    const base = { ok: false, reason: null, endsAt, leftMs: endsAt - now, latched: !!latched, d: null };
    if (!(r.outcome === "open" && !hit && Number.isFinite(r.rewardR) && r.rewardR >= MIN_RR - 1e-6)) return Object.assign(base, { reason: "closed" });
    if (now >= endsAt) return Object.assign(base, { reason: "killzone over" });
    const b = bandState(r, price, latched);
    if (!b.valid) return Object.assign(base, { reason: b.d > 0 ? "price moved away" : "price moved against", latched: true, d: b.d });
    return Object.assign(base, { ok: true, latched: false, d: b.d });
  }
  const isEnterable = (r, now, confirmedAtMs, freshMs, hit, price, latched) => enterState(r, now, confirmedAtMs, hit, price, latched).ok;

  // Which tab a trade belongs to. x: { outcome, enterable, blockedBy }.
  //   enter    Enter now: a setup you could take right now
  //   open     Open: entered (or no longer enterable) and neither the stop nor the target was touched yet
  //   history  History: the stop or the target was touched
  //   hidden   a setup that came while another trade on the same coin was still open. It is kept for the review, never shown or alerted.
  function phaseOf(x) {
    if (x.blockedBy) return "hidden";
    if (x.outcome === "win" || x.outcome === "loss" || x.outcome === "breakeven") return "history";
    return x.enterable ? "enter" : "open";
  }

  // One trade per coin at a time: a trade is blocked when an earlier trade on the same coin was still open at its entry moment.
  // items: { key, coin, entryAt, closedAt } where closedAt is when the earlier trade ended (null while it runs).
  // Every source counts (auto setups, missed trades, trades you took), like a real account that never stacks two trades on one coin.
  // A blocked trade never blocks another one. Returns Map key -> the key of the trade that blocked it.
  // Since engine 2026-09-25-a also at most KZ_CAP coins in the same killzone (items with sess): coins move together, and the four-year
  // test kept the drawdown safe only with this cap. A setup over the cap is blocked with "killzone-full|<day>|<killzone>".
  const KZ_CAP = 3;
  const isKillzoneFull = (b) => typeof b === "string" && b.startsWith("killzone-full");
  // Since 2026-09-27 one trade per coin is back, as the trader asked: while a trade on a coin is open (Enter now, or running) no new
  // setup on that coin is shown, alerted or journaled, on any day; it counts again the moment the earlier trade has closed. There is
  // no limit on the number of coins in a killzone any more (the 3 coin cap is only there with { kzCap: 3 }, for legacy studies).
  // { suppress: false } switches the rule off (research on overlaps).
  function onePerCoin(items, opts) {
    if (opts && opts.suppress === false) return new Map();
    const cap = opts && Number.isFinite(opts.kzCap) ? opts.kzCap : Infinity;
    const out = new Map(), openUntil = new Map(), who = new Map(), perKz = new Map();
    const list = items.filter((x) => Number.isFinite(x.entryAt)).slice().sort((a, b) => a.entryAt - b.entryAt || String(a.key).localeCompare(String(b.key)));
    for (const x of list) {
      const until = openUntil.get(x.coin);
      if (until !== undefined && x.entryAt < until) { out.set(x.key, who.get(x.coin)); continue; }
      const kz = x.sess ? `${nyDayOf(x.entryAt)}|${x.sess}` : null;
      if (kz && (perKz.get(kz) || 0) >= cap) { out.set(x.key, "killzone-full|" + kz); continue; }
      if (kz) perKz.set(kz, (perKz.get(kz) || 0) + 1);
      openUntil.set(x.coin, Number.isFinite(x.closedAt) ? x.closedAt : Infinity);
      who.set(x.coin, x.key);
    }
    return out;
  }

  // The same rule for engine setups (backtest and tournament). Each setup needs coin, key, time (the OPEN of its confirmation candle),
  // execTf and resolvedTime (the OPEN of the candle that decided it, null while open). tfMs: { m5, m15 } in ms.
  // A trade counts as over at the close of the candle that decided it. Returns { kept, blocked } in time order.
  function keepOnePerCoin(setups, tfMs, opts) {
    const id = (s) => s.coin + "|" + s.key;
    const blockedBy = onePerCoin(setups.map((s) => ({ key: id(s), coin: s.coin, sess: s.sess, entryAt: s.time + tfMs[s.execTf], closedAt: s.resolvedTime != null ? s.resolvedTime + tfMs[s.execTf] : null })), opts);
    const kept = [], blocked = [];
    for (const s of setups.slice().sort((a, b) => a.time - b.time)) (blockedBy.has(id(s)) ? blocked : kept).push(s);
    return { kept, blocked };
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

  // The journal entry for a detection. The page and the watcher both call this, so their entries are the same.
  // ctx: { now, candles5m, context (trade-context.js contextAt at the entry), rules, engineVersion, berlinTime, result (settlement result or null) }
  // Everything is taken as it was at the entry moment: the 50 5m candles that closed before it, and the levels of the context.
  function buildAutoEntry(d, ctx) {
    const entryTime = d.entryTime || d.time, res = ctx.result || null, cx = ctx.context || null, lv = (cx && cx.levels) || {};
    const at = confirmedAtMs(d);
    const entryCandles = (ctx.candles5m || []).filter((b) => b.time + 300000 <= at).slice(-50);
    const entry = {
      id: d.key, coin: d.coin, tf: d.tf || (d.execTf === "m5" ? "5m" : "15m"), time: entryTime, sess: d.sess, pattern: d.pattern, dir: d.dir, grade: d.grade,
      entry: d.entry, stop: d.stop, target: d.target, rewardR: d.rewardR, riskUsd: d.riskUsd,
      status: res ? "closed" : "open", source: "auto", autoJournaledAt: ctx.now, detectionSnapshot: d, grossR: d.grossR ? true : undefined,
      entryCandles, atrAtEntry: atrOf(entryCandles),
      prevDailyHigh: lv.prevDayHigh ?? null, prevDailyLow: lv.prevDayLow ?? null,
      prevH4High: lv.prev4hHigh ?? null, prevH4Low: lv.prev4hLow ?? null,
      prevWeekHigh: lv.prevWeekHigh ?? null, prevWeekLow: lv.prevWeekLow ?? null,
      snapshot: {
        styleId: d.styleId, style: d.pattern, zone: d.zone, targetKind: d.targetKind, scenario: d.scenario, confluences: d.confluences,
        gradePoints: d.points, execTf: d.execTf, riskPct: d.riskPct, prevCloseLoc: d.prevCloseLoc, sweptLabel: d.sweptLabel,
        sweepTime: d.time, entryTime, berlinTime: ctx.berlinTime, rules: ctx.rules, engineVersion: ctx.engineVersion,
        facts: d.facts || null, feeR: Number.isFinite(d.feeR) ? d.feeR : null, expR: Number.isFinite(d.expR) ? d.expR : null, trust: d.trust || null,
        // the killzone system (engine 2026-09-25-a): the setup, every check it passed, its Nexus group and labels
        setupId: d.setupId || null, setupName: d.setupName || null, checks: d.checks || null, group: d.group || null, state: d.state || null,
        move: d.move || null, stopKind: d.stopKind || null, labels: d.labels || null,
        // Why the stop and target sit where they do, in the trader's own words (2026-09-28). The provisional candidates carry a
        // real sentence from specs.js; the killzone system's rule is fixed (the Nexus protected level, a flat 2.5R) so the page
        // supplies that fallback itself instead of the engine repeating the same sentence on every one of its setups.
        stopRationale: d.stopRationale || null, targetRationale: d.targetRationale || null,
      },
    };
    if (cx) entry.context = cx;
    if (res) {
      entry.outcome = res.outcome; entry.rMultiple = res.rMultiple; entry.resolvedTime = res.resolvedTime; entry.exitPrice = res.exitPrice; entry.exitKind = exitKindName(res.exit); entry.autoSettled = true;
      entry.dollarResult = Number.isFinite(d.riskUsd) ? res.rMultiple * d.riskUsd : null; entry.closedAt = ctx.now;
    }
    return entry;
  }

  // One watcher decision, pure. rows: the scanned setups as table rows. journalIds: ids already saved. ledger: an alert ledger.
  // blocked (optional): keys of setups that came while another trade on the same coin was open (see onePerCoin). They never alert.
  // Returns which setups alert, which are only remembered (first run), and which detections of today still need saving.
  function planWatch({ rows, journalIds, ledger, now, freshMs, blocked, priceOf }) {
    const valid = rows.filter((r) => isEnterable(r, now, confirmedAtMs(r), freshMs, undefined, r.waiting || !priceOf ? undefined : priceOf(r)) && !(blocked && blocked.has(r.key)));
    const first = ledger.isFirstRun();
    const alerts = first ? [] : valid.filter((r) => !ledger.has(r.key));
    const seed = first ? valid : [];
    const today = berlinDayOf(now);
    const toJournal = rows.filter((r) => !journalIds.has(r.key) && berlinDayOf(confirmedAtMs(r)) === today);
    return { alerts, seed, toJournal, first, valid };
  }

  return { exitKindOf, exitKindName, probeOf, entryAt, tradeOf, isExactEntry, confirmedAtMs, heartbeatFresh, atrOf, buildAutoEntry, planWatch, berlinDayOf, dayNumbers, isEnterable, enterState, enterUntil, kzEndOf, bandState, distanceR, BAND, MIN_RR, phaseOf, onePerCoin, keepOnePerCoin, KZ_CAP, isKillzoneFull, createAlertLedger, MIN_RR, isAuto, isOpen, isClosed, countsTowardRisk, isMissed, entryMs, riskUsedToday, settlement, nyDayOf };
});
