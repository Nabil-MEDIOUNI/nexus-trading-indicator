// The one place that decides where a trade stands. Pure, no network, no DOM.
// The tables, the trade panel, the chart markers, the automatic settling and the backtest all read it, so they can never disagree.
//
// Rules, in plain words:
//  - The entry is the CLOSE of the confirmation candle (entryAt). Only 5m candles that open at or after entryAt count.
//    A candle that contains the entry moment is ignored, even if its wick touched the stop: that price may have come before the entry.
//  - A trade is closed the moment price TOUCHES its stop or its take profit. The forming 5m candle counts (its high and low are
//    prices that really traded), and so does a live price after the entry. Nobody waits for a candle to close.
//  - When one candle reaches both the stop and the target, the stop counts first (the order inside a candle is unknown).
//  - There is no time limit. A trade that passes midnight or the New York day end keeps running until its stop or target is touched.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusTradeState = factory();
})(typeof self !== "undefined" ? self : this, function () {
  // D179, the trader's permanent rule: everything is in R, and no fee is ever modeled, said or suggested (the trader turns R
  // into dollars). FEE stays 0 for the callers that still read it.
  const MS5 = 300000, FEE = 0;

  // trade: { dir, entry, stop, target, entryAt } where entryAt is in ms. Older callers may pass entryTime (the OPEN of a 5m confirmation candle).
  const entryAtOf = (t) => (Number.isFinite(t.entryAt) ? t.entryAt : Number.isFinite(t.entryTime) ? t.entryTime + MS5 : NaN);

  const sortedByTime = (bars) => {
    for (let i = 1; i < bars.length; i++) if (bars[i].time < bars[i - 1].time) return bars.slice().sort((a, b) => a.time - b.time);
    return bars;
  };

  // a trade with gross: true (the research candidates, tested and recorded in gross R) pays no fee, like the backtest that chose it
  const feeROf = (t) => (t.gross ? 0 : (2 * FEE * t.entry) / Math.abs(t.entry - t.stop));
  const valid = (t) => [t.entry, t.stop, t.target].every(Number.isFinite) && Math.abs(t.entry - t.stop) > 0 && (t.dir === 1 || t.dir === -1);
  const exitAt = (t, kind, time) => {
    const rr = Math.abs(t.target - t.entry) / Math.abs(t.entry - t.stop), feeR = feeROf(t);
    return kind === "stop"
      ? { outcome: "loss", rMultiple: -1 - feeR, resolvedTime: time, exit: "stop", exitPrice: t.stop }
      : { outcome: "win", rMultiple: rr - feeR, resolvedTime: time, exit: "target", exitPrice: t.target };
  };
  // Which level a price range reached, stop first.
  const touched = (t, high, low) => (t.dir === 1 ? (low <= t.stop ? "stop" : high >= t.target ? "target" : null) : high >= t.stop ? "stop" : low <= t.target ? "target" : null);

  // Returns null while the trade is still running, else { outcome, rMultiple, resolvedTime, exit, exitPrice }.
  // bars: 5m candles, the forming one included. resolvedTime is the OPEN time of the 5m candle that touched the level.
  // live (optional): { price, time } a traded price. It closes the trade when it is at or beyond a level after the entry.
  function resolveTrade(trade, bars, now, live) {
    const t0 = entryAtOf(trade);
    if (!Number.isFinite(t0) || !valid(trade)) return null;
    for (const b of sortedByTime(bars || [])) {
      if (b.time < t0 || b.time > now) continue; // only candles that opened at or after the entry, and not in the future
      const kind = touched(trade, b.high, b.low);
      if (kind) return exitAt(trade, kind, b.time);
    }
    if (live && Number.isFinite(live.price)) {
      const at = Number.isFinite(live.time) ? live.time : now;
      if (at >= t0) {
        const kind = touched(trade, live.price, live.price);
        if (kind) return exitAt(trade, kind, Math.floor(at / MS5) * MS5);
      }
    }
    return null;
  }

  // The state of a trade:
  //   waiting  the entry moment has not come yet
  //   running  entered, price has not touched the stop or the target
  //   stop / target  price touched that level (resolvedAt is the OPEN time of the 5m candle that touched it)
  //   unknown  the candles do not reach back to the entry, so nothing can be said from them
  function tradeState(trade, bars, now, live) {
    const entryAt = entryAtOf(trade);
    const base = { entryAt, resolvedAt: null, exitPrice: null, outcome: "open", rMultiple: null };
    if (!Number.isFinite(entryAt)) return Object.assign(base, { state: "unknown" });
    if (now < entryAt) return Object.assign(base, { state: "waiting" });
    const res = resolveTrade(trade, bars, now, live);
    if (res) return Object.assign(base, { state: res.exit, resolvedAt: res.resolvedTime, exitPrice: res.exitPrice, outcome: res.outcome, rMultiple: res.rMultiple });
    const sorted = bars && bars.length ? sortedByTime(bars) : [];
    // The candles must start at or before the entry moment (allowing the candle that contains it), else a touch could be missed.
    if (!sorted.length || sorted[0].time > entryAt) return Object.assign(base, { state: "unknown" });
    return Object.assign(base, { state: "running" });
  }

  // The open result of a trade at a price: what it would be if it were closed right now, in R.
  // trade: { dir, entry, stop, target, riskUsd }. Returns null when the numbers cannot give a result.
  //   r, usd     the result in R and in dollars (usd is null without riskUsd)
  //   pct        the price move in percent, positive when it goes the trade's way (no fee)
  //   distToStop, distToTarget   percent of the price still to go, negative once the level is passed
  //   progress   0 at the stop and 1 at the target, clamped for a gauge. progressRaw keeps the unclamped value
  //   entryProgress  where the entry sits on the same scale
  //   beyond     'stop' or 'target' when the price is at or past a level: the trade is closed at that level (see resolveTrade)
  function openPnl(trade, price) {
    if (!trade || !Number.isFinite(price) || price <= 0) return null;
    const { dir, entry, stop, target } = trade, risk = Math.abs(entry - stop);
    if ((dir !== 1 && dir !== -1) || ![entry, stop, target].every(Number.isFinite) || !(entry > 0) || !(risk > 0)) return null;
    if (dir === 1 ? !(stop < entry && entry < target) : !(target < entry && entry < stop)) return null;
    const feeR = trade.gross ? 0 : (2 * FEE * entry) / risk, r = ((price - entry) * dir) / risk - feeR;
    const span = (target - stop) * dir, raw = ((price - stop) * dir) / span;
    const clamp = (x) => Math.max(0, Math.min(1, x));
    const distToStop = (((price - stop) * dir) / price) * 100, distToTarget = (((target - price) * dir) / price) * 100;
    return {
      r, usd: Number.isFinite(trade.riskUsd) ? r * trade.riskUsd : null, pct: (((price - entry) * dir) / entry) * 100,
      distToStop, distToTarget, progress: clamp(raw), progressRaw: raw, entryProgress: ((entry - stop) * dir) / span,
      beyond: distToStop <= 0 ? "stop" : distToTarget <= 0 ? "target" : null,
    };
  }

  return { resolveTrade, tradeState, openPnl, entryAtOf, FEE };
});
