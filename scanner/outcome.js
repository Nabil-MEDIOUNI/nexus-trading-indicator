// The one place that decides where a trade stands, from closed 5m candles. Pure, no network, no DOM.
// The table, the trade panel, the chart markers and the automatic settling all call tradeState, so they can never disagree.
//
// Rules, in plain words:
//  - The entry is the CLOSE of the confirmation candle (entryAt). Only 5m candles that open at or after entryAt count.
//    A candle that contains the entry moment is ignored, even if its wick touched the stop: that price may have come before the entry.
//  - Only closed candles decide. The forming candle and single prices are a hint (touching), never a result.
//  - When one candle reaches both the stop and the target, the stop counts first.
//  - No overnight: at 16:00 New York the trade ends at the last close before it.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./engine.js"));
  else root.NexusOutcome = factory(root.NexusEngine);
})(typeof self !== "undefined" ? self : this, function (E) {
  const HOUR = 3600000, MS5 = 300000, FEE = 0.0005;

  function dayEndUtc(t) {
    const off = E.nyOffsetHours(t), local = t - off * HOUR;
    return Math.floor(local / (24 * HOUR)) * 24 * HOUR + 16 * HOUR + off * HOUR;
  }

  // trade: { dir, entry, stop, target, entryAt } where entryAt is in ms. Older callers may pass entryTime (the OPEN of a 5m confirmation candle).
  const entryAtOf = (t) => (Number.isFinite(t.entryAt) ? t.entryAt : Number.isFinite(t.entryTime) ? t.entryTime + MS5 : NaN);

  const sortedByTime = (bars) => {
    for (let i = 1; i < bars.length; i++) if (bars[i].time < bars[i - 1].time) return bars.slice().sort((a, b) => a.time - b.time);
    return bars;
  };

  // Returns null while the trade is still running, else { outcome, rMultiple, resolvedTime, exit, exitPrice }.
  function resolveTrade(trade, bars, now) {
    const { dir, entry, stop, target } = trade, t0 = entryAtOf(trade);
    const risk = Math.abs(entry - stop);
    if (!Number.isFinite(t0) || !(risk > 0) || !Number.isFinite(target) || !bars || !bars.length) return null;
    const rr = Math.abs(target - entry) / risk, feeR = (2 * FEE * entry) / risk, endUtc = dayEndUtc(t0 - 1);
    let last = null;
    for (const b of sortedByTime(bars)) {
      if (b.time < t0 || b.time + MS5 > now) continue; // only candles that opened at or after the entry and have closed
      if (b.time >= endUtc) break;
      last = b;
      const hitStop = dir === 1 ? b.low <= stop : b.high >= stop;
      const hitTarget = dir === 1 ? b.high >= target : b.low <= target;
      if (hitStop) return { outcome: "loss", rMultiple: -1 - feeR, resolvedTime: b.time, exit: "stop", exitPrice: stop };
      if (hitTarget) return { outcome: "win", rMultiple: rr - feeR, resolvedTime: b.time, exit: "target", exitPrice: target };
    }
    if (now >= endUtc && last) { // no overnight: closed at the last candle before the day end
      const r = Math.max(-1, Math.min(rr - 0.001, ((last.close - entry) * dir) / risk)) - feeR;
      return { outcome: r >= 0 ? "win" : "loss", rMultiple: r, resolvedTime: last.time, exit: "day end", exitPrice: last.close };
    }
    return null;
  }

  // The state of a trade. live (optional) is { price } of the latest trade price or the forming candle: it only adds a hint.
  //   waiting  the entry moment has not come yet
  //   running  entered, no closed candle has reached the stop or the target (touching says if the live price is beyond one of them now)
  //   stop / target / dayend  decided by a closed candle (resolvedAt is the OPEN time of that 5m candle)
  //   unknown  the candles do not reach back to the entry, so nothing can be said from them
  function tradeState(trade, bars, now, live) {
    const entryAt = entryAtOf(trade);
    const base = { entryAt, resolvedAt: null, exitPrice: null, outcome: "open", rMultiple: null, touching: null, provisional: false };
    if (!Number.isFinite(entryAt)) return Object.assign(base, { state: "unknown" });
    if (now < entryAt) return Object.assign(base, { state: "waiting" });
    const res = resolveTrade(trade, bars, now);
    if (res) {
      const state = res.exit === "stop" ? "stop" : res.exit === "target" ? "target" : "dayend";
      return Object.assign(base, { state, resolvedAt: res.resolvedTime, exitPrice: res.exitPrice, outcome: res.outcome, rMultiple: res.rMultiple });
    }
    const sorted = bars && bars.length ? sortedByTime(bars) : [];
    // The candles must start at or before the entry moment (allowing the candle that contains it), else a hit could be missed.
    if (!sorted.length || sorted[0].time > entryAt) return Object.assign(base, { state: "unknown" });
    const out = Object.assign(base, { state: "running" });
    if (live && Number.isFinite(live.price)) {
      const p = live.price, dir = trade.dir;
      if (dir === 1 ? p <= trade.stop : p >= trade.stop) out.touching = "stop";
      else if (dir === 1 ? p >= trade.target : p <= trade.target) out.touching = "target";
      out.provisional = !!out.touching;
    }
    return out;
  }

  return { resolveTrade, tradeState, entryAtOf, dayEndUtc };
});
