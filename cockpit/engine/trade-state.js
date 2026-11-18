// The open result of a running trade at a price, in R. Pure, no network, no DOM. Live reads it for its gauge and its open result.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusTradeState = factory();
})(typeof self !== "undefined" ? self : this, function () {
  // The open result of a trade at a price: what it would be if it were closed right now, in R.
  // trade: { dir, entry, stop, target, riskUsd }. Returns null when the numbers cannot give a result.
  //   r, usd     the result in R and in dollars (usd is null without riskUsd)
  //   pct        the price move in percent, positive when it goes the trade's way
  //   distToStop, distToTarget   percent of the price still to go, negative once the level is passed
  //   progress   0 at the stop and 1 at the target, clamped for a gauge. progressRaw keeps the unclamped value
  //   entryProgress  where the entry sits on the same scale
  //   beyond     'stop' or 'target' when the price is at or past a level: the trade has reached that level
  function openPnl(trade, price) {
    if (!trade || !Number.isFinite(price) || price <= 0) return null;
    const { dir, entry, stop, target } = trade, risk = Math.abs(entry - stop);
    if ((dir !== 1 && dir !== -1) || ![entry, stop, target].every(Number.isFinite) || !(entry > 0) || !(risk > 0)) return null;
    if (dir === 1 ? !(stop < entry && entry < target) : !(target < entry && entry < stop)) return null;
    const r = ((price - entry) * dir) / risk;
    const span = (target - stop) * dir, raw = ((price - stop) * dir) / span;
    const clamp = (x) => Math.max(0, Math.min(1, x));
    const distToStop = (((price - stop) * dir) / price) * 100, distToTarget = (((target - price) * dir) / price) * 100;
    return {
      r, usd: Number.isFinite(trade.riskUsd) ? r * trade.riskUsd : null, pct: (((price - entry) * dir) / entry) * 100,
      distToStop, distToTarget, progress: clamp(raw), progressRaw: raw, entryProgress: ((entry - stop) * dir) / span,
      beyond: distToStop <= 0 ? "stop" : distToTarget <= 0 ? "target" : null,
    };
  }

  return { openPnl };
});
