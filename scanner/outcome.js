// Decides how an open trade ended from closed 5m candles: stop or target first, or the 16:00 New York day end. Pure, no network.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./engine.js"));
  else root.NexusOutcome = factory(root.NexusEngine);
})(typeof self !== "undefined" ? self : this, function (E) {
  const HOUR = 3600000, MS5 = 300000, FEE = 0.0005;

  function dayEndUtc(t) {
    const off = E.nyOffsetHours(t), local = t - off * HOUR;
    return Math.floor(local / (24 * HOUR)) * 24 * HOUR + 16 * HOUR + off * HOUR;
  }

  // trade: { dir, entry, stop, target, entryTime }. Returns null while the trade is still running.
  function resolveTrade(trade, bars, now) {
    const { dir, entry, stop, target } = trade, t0 = trade.entryTime;
    const risk = Math.abs(entry - stop);
    if (!Number.isFinite(t0) || !(risk > 0) || !Number.isFinite(target) || !bars || !bars.length) return null;
    const rr = Math.abs(target - entry) / risk, feeR = (2 * FEE * entry) / risk, endUtc = dayEndUtc(t0);
    let last = null;
    for (const b of bars) {
      if (b.time <= t0 || b.time + MS5 > now) continue; // only candles that opened after the entry and have closed
      if (b.time >= endUtc) break;
      last = b;
      const hitStop = dir === 1 ? b.low <= stop : b.high >= stop;
      const hitTarget = dir === 1 ? b.high >= target : b.low <= target;
      if (hitStop) return { outcome: "loss", rMultiple: -1 - feeR, resolvedTime: b.time, exit: "stop" };
      if (hitTarget) return { outcome: "win", rMultiple: rr - feeR, resolvedTime: b.time, exit: "target" };
    }
    if (now >= endUtc && last) { // no overnight: closed at the last candle before the day end
      const r = Math.max(-1, Math.min(rr - 0.001, ((last.close - entry) * dir) / risk)) - feeR;
      return { outcome: r >= 0 ? "win" : "loss", rMultiple: r, resolvedTime: last.time, exit: "day end" };
    }
    return null;
  }

  return { resolveTrade, dayEndUtc };
});
