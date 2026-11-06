// The journal of trades the trader logs by hand: when a trade was entered, the trade as the state rules see it, and how an open
// trade is settled when price touches its stop or take profit. Pure, no DOM and no network.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./trade-state.js"));
  else root.NexusJournal = factory(root.NexusTradeState);
})(typeof self !== "undefined" ? self : this, function (Outcome) {
  const TF_MS = { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 };
  const isOpen = (e) => !!e && e.status === "open";
  const isClosed = (e) => !!e && e.status === "closed";

  // The time stored on the entry. An edit of the time in the journal wins over an older snapshot.
  const entryMs = (e) => (Number.isFinite(e.time) ? e.time : (e.snapshot && e.snapshot.entryTime) || (e.openedAt ? e.openedAt * 1000 : null));
  // A trade logged by hand holds the exact entry moment. Entries made before the 2026-09-28 reset by the old detector kept the
  // sweep time in their snapshot and were entered at the close of their confirmation candle.
  const isExactEntry = (e) => !(e.snapshot && e.snapshot.sweepTime != null);
  const entryAt = (e) => { const t = entryMs(e); return t == null ? null : t + (isExactEntry(e) ? 0 : TF_MS[e.tf] || 900000); };
  const tradeOf = (e) => ({ dir: e.dir, entry: e.entry, stop: e.stop, target: e.target, entryAt: entryAt(e) });

  // How a trade ended: 'stop' or 'target' (no day end, no time limit), or null for a trade closed by hand at another price.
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
        exitNote: `Closed automatically: price touched the ${kind === "target" ? "take profit" : "stop loss"}.`,
        followedRules: e.followedRules !== false,
      },
    };
  }

  const BERLIN_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });
  const berlinDayOf = (ms) => BERLIN_DAY.format(ms);

  return { TF_MS, isOpen, isClosed, entryMs, isExactEntry, entryAt, tradeOf, exitKindName, exitKindOf, settlement, berlinDayOf };
});
