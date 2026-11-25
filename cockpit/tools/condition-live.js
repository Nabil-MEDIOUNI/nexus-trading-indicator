// A simulator condition, run by the live detector (tools/detect-live.js, a setup of setups.json whose module is this
// file): the same reader as the search (tools/search.js) and the backtest (tools/scout.js), so Live finds the windows
// they find (docs/simulator/plan-additions.md A8, tests/slow/one-condition.test.js).
//
// A setup of setups.json: { key, name, module: "cockpit/tools/condition-live.js", condition: <the reader's setup> }
//   scan({ coin, candles, now, since, setup }) -> [trade]: every plan the reader formed from `since` to `now`, keyed by the
//   moment it formed, its state the last the reader reached: "forming", "entry" once filled, "expired" once called off
"use strict";
const R = require("./condition-reader.js");
const K = require("./rule-kit.js");

function scan({ candles, now, since, setup }) {
  const cond = setup && setup.condition;
  if (!cond) return [];
  const events = R.run(K.handle(candles, now), cond, { from: since, to: now }).events;
  const plans = new Map(), byPlan = new Map();
  for (const e of events) {
    if (e.kind === "forming") {
      if (e.again) continue; // the same plan read again at a new day's first close: one trade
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
    }
  }
  return [...plans.values()];
}

module.exports = { scan };
