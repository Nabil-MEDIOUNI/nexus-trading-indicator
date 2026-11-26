// A simulator condition, run by the live detector (tools/detect-live.js, a setup of setups.json whose module is this
// file): the same reader as the search (tools/search.js) and the backtest (tools/scout.js), so Live finds the windows
// they find (docs/simulator/plan-additions.md A8, tests/slow/one-condition.test.js).
//
// A setup of setups.json: { key, name, module: "cockpit/tools/condition-live.js", condition: <the reader's setup>, since }
//   since    the moment the system went live. The condition is read from there, as its backtest reads it, never from the
//            detector's moving two days: a plan can stand for days, read again each morning until it fills, and a run
//            started elsewhere starts another chain of plans (tests/slow/one-condition.test.js found it, 2026-11-25).
//            Without it, the detector's own `since`
//   scan({ coin, candles, now, since, setup }) -> [trade]: every plan the reader formed from `since` to `now`, keyed by the
//   moment it formed, its state the last the reader reached: "forming", "entry" once filled, "expired" once called off
"use strict";
const R = require("./condition-reader.js");
const K = require("./rule-kit.js");

function scan({ candles, now, since, setup }) {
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
  const events = R.run(K.handle(c, now), cond, { from, to: now }).events;
  const plans = new Map(), byPlan = new Map();
  let carried = null; // the window a plan called off at the day's end leaves to the plan read again after it
  for (const e of events) {
    if (e.kind === "forming") {
      if (e.again && carried) {
        // the same window, its plan read again at a new day's first close: its levels as read now, and its fill to come
        Object.assign(carried, { entry: e.entry, stop: e.stop, target: e.target, live: { state: "forming", since: e.t } });
        byPlan.set(e.plan, carried);
        carried = null;
        continue;
      }
      const trade = {
        key: String(e.t), side: cond.side === "long" ? 1 : -1, orderAt: e.t, entry: e.entry, stop: e.stop, target: e.target,
        live: { state: "forming", since: e.t }, tf: "5m",
      };
      plans.set(trade.key, trade);
      byPlan.set(e.plan, trade);
    } else if (e.kind === "entry") {
      const trade = byPlan.get(e.plan);
      if (trade) trade.live = { state: "entry", since: e.t };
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
