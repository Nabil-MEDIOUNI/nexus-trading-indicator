// A simulator condition, run by the live detector (tools/detect-live.js, a setup of setups.json whose module is this
// file): the same reader as the search (tools/search.js) and the backtest (tools/scout.js), so Live finds the windows
// they find (docs/simulator/plan-additions.md A8, tests/slow/one-condition.test.js).
//
// A setup of setups.json: { key, name, module: "cockpit/tools/condition-live.js", condition: <the reader's setup>, since }
//   since    the moment the system went live. The condition is read from there, as its backtest reads it, never from the
//            detector's moving two days: a plan can stand for days, read again each morning until it fills, and a run
//            started elsewhere starts another chain of plans (tests/slow/one-condition.test.js found it, 2026-11-25).
//            Without it, the detector's own `since`
//   scan({ coin, candles, now, since, setup, near }) -> [trade]: every plan the reader formed from `since` to `now`, keyed by
//   the moment it formed, its state the last the reader reached: "forming" while the limit waits to fill, "active" once it
//   filled (live.order "limit": the server plays it as a limit from the forming close, as the reader fills it), "expired"
//   once called off. A forming row carries its plan: { entry, stop, target, expected, formedAt, readAt, endsBy, atMarket,
//   nearAt, nearMin, nearAtr, nearPrice, movedFrom }, what the alert says (notify.py, web/alerts.js).
//   near   the trader's near setting (tools/trader-settings.js), read from his settings when not given
"use strict";
const R = require("./condition-reader.js");
const K = require("./rule-kit.js");
const TS = require("./trader-settings.js");

// the plan a forming row shows and the alert says: its levels read at `e`, when it formed, the latest it stands
function planOf(e, formedAt, extra = {}) {
  return {
    entry: e.entry, stop: e.stop, target: e.target, level: e.entry, expected: true, key: "limit",
    formedAt, readAt: e.t, endsBy: e.endsBy, ...(e.atMarket ? { atMarket: true } : {}), ...extra,
  };
}

function scan({ candles, now, since, setup, near }) {
  const cond = setup && setup.condition;
  if (!cond) return [];
  const from = Number.isFinite(setup.since) ? setup.since : since;
  // the detector gives its modules the minutes as { time, open, high, low, close }, the reader reads { t, o, h, l, c }
  // (the search's and the backtest's form): handed over as the reader reads them, or no limit plan would ever fill
  // live (tests/slow/one-condition.test.js found it, 2026-11-25)
  const raw = candles.minutes;
  const c = typeof raw === "function"
    ? { ...candles, minutes: (a, z) => raw(a, z).map((m) => ("t" in m ? m : { t: m.time, o: m.open, h: m.high, l: m.low, c: m.close })) }
    : candles;
  const events = R.run(K.handle(c, now), cond, { from, to: now, near: near === undefined ? TS.nearOf() : near }).events;
  const dir = cond.side === "long" ? 1 : -1;
  const plans = new Map(), byPlan = new Map();
  let carried = null; // the window a plan called off at the day's end leaves to the plan read again after it
  for (const e of events) {
    if (e.kind === "forming") {
      if (e.again && carried) {
        // the same window, its plan read again at a new day's first close: its levels as read now, and its fill to come
        // the plan moved: said on the row and in its alert ("plan moved from X to Y")
        const was = carried.plan || {}, moved = Math.abs(was.entry - e.entry) > 1e-12 * Math.abs(was.entry) ? { movedFrom: was.entry } : {};
        Object.assign(carried, { entry: e.entry, stop: e.stop, target: e.target, live: { state: "forming", since: e.t }, plan: planOf(e, was.formedAt || carried.orderAt, moved) });
        byPlan.set(e.plan, carried);
        carried = null;
        continue;
      }
      const trade = {
        key: String(e.t), side: cond.side === "long" ? 1 : -1, orderAt: e.t, entry: e.entry, stop: e.stop, target: e.target,
        live: { state: "forming", since: e.t }, tf: "5m", plan: planOf(e, e.t),
      };
      plans.set(trade.key, trade);
      byPlan.set(e.plan, trade);
    } else if (e.kind === "near") {
      const trade = byPlan.get(e.plan);
      if (trade && trade.plan) Object.assign(trade.plan, { nearAt: e.t, nearMin: e.minutes, nearAtr: e.atr, nearPrice: trade.plan.entry + dir * e.distance });
    } else if (e.kind === "entry") {
      // filled: in the trade since the fill minute. Its order was a limit placed at the forming close
      const trade = byPlan.get(e.plan);
      // (an entry at the close is a market order: filled at the open of the minute after the close, as the scout plays it)
      if (trade) trade.live = { state: "active", since: e.t, ...(cond.entry.at === "close" ? {} : { order: "limit" }) };
    } else if (e.kind === "cancel") {
      const trade = byPlan.get(e.plan);
      if (trade && trade.live.state === "forming") trade.live = { state: "expired", since: e.t };
      carried = trade && e.why === "day" ? trade : null;
    }
  }
  return [...plans.values()];
}

// an idea's windows as Live sees them (PLAN.md Chapter 3, c3-003): the reader's windows mode on the candles the detector
// had closed by `now` (detect-live.js candlesOf), read from `setup.since` (when it went live) or the detector's own since.
//   windows({ candles, now, since, setup: { idea, since } }) -> [{ t, known, kept }]
function windows({ candles, now, since, setup }) {
  const idea = setup && setup.idea;
  if (!idea) return [];
  const from = Number.isFinite(setup.since) ? setup.since : since, raw = candles.minutes;
  const c = typeof raw === "function"
    ? { ...candles, minutes: (a, z) => raw(a, z).map((m) => ("t" in m ? m : { t: m.time, o: m.open, h: m.high, l: m.low, c: m.close })) }
    : candles;
  // warm two days, as the scout reads (search.js ideaWindows): the same windows from `from` on
  return R.run(K.handle(c, now), idea, { from: from - 2 * 86400000, to: now, windowsOnly: true }).events.filter((e) => e.t >= from).map(({ t, known, kept }) => ({ t, known, kept }));
}

module.exports = { scan, windows };
