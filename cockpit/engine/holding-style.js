// The style label of a trade with a result, worked out from how long it was held (its entry to its exit). The three
// standard names by holding time: Scalping (minutes), Day trading (opened and closed the same day), Swing trading (days to
// weeks). A label only: nothing reads it for a decision, a risk, a timeframe or a detection. The thresholds live here and
// nowhere else. The pages filter and group by it (Backtest, Forward, Statistics, Accounts).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusHoldingStyle = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const MIN = 60000;
  // The thresholds. Under SCALP_UNDER_MIN minutes: Scalping. Else closed within the Berlin calendar day it was entered,
  // or held under DAY_UNDER_H hours: Day trading. Longer: Swing trading.
  const SCALP_UNDER_MIN = 60, DAY_UNDER_H = 24;
  const NAMES = { scalp: "Scalping", day: "Day trading", swing: "Swing trading" };
  const WHAT = { scalp: "held under 60 minutes", day: "closed the same Berlin day or held under 24 hours", swing: "held longer" };
  const KEYS = Object.keys(NAMES);
  // the Berlin calendar day by the real time zone rules, so a day of 23 or 25 hours (a clock change) is still one day
  const berlinDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });
  const dayOf = (ms) => berlinDay.format(new Date(ms));

  // of(entryMs, exitMs): "scalp", "day" or "swing", or null for a trade with no exit yet (it has no label)
  function of(entryMs, exitMs) {
    if (!Number.isFinite(entryMs) || !Number.isFinite(exitMs) || exitMs < entryMs) return null;
    const held = exitMs - entryMs;
    if (held < SCALP_UNDER_MIN * MIN) return "scalp";
    if (held < DAY_UNDER_H * 60 * MIN || dayOf(entryMs) === dayOf(exitMs)) return "day";
    return "swing";
  }
  const name = (key) => NAMES[key] || "";
  // The Accounts page by style. One account holds every style, so a style's line says its own closed trades (how many, how
  // many won, the R) and the accounts it has a trade in: how many, and how many of them passed or failed.
  // list: [{result, trades: [{orderAt, exitAt, R}]}]
  function accounts(list) {
    return KEYS.map((key) => {
      const mine = (list || []).map((a) => ({ a, trades: (a.trades || []).filter((t) => Number.isFinite(t.R) && of(t.orderAt, t.exitAt) === key) })).filter((x) => x.trades.length);
      const closed = mine.flatMap((x) => x.trades), R = closed.reduce((s, t) => s + t.R, 0);
      return {
        key, name: NAMES[key], trades: closed.length, won: closed.filter((t) => t.R > 0).length,
        totalR: Math.round(R * 100) / 100, avgR: closed.length ? Math.round((R / closed.length) * 100) / 100 : null,
        accounts: mine.length, passed: mine.filter((x) => x.a.result === "passed").length, failed: mine.filter((x) => x.a.result === "failed").length,
      };
    }).filter((s) => s.trades);
  }
  return { KEYS, NAMES, WHAT, SCALP_UNDER_MIN, DAY_UNDER_H, of, name, accounts };
});
