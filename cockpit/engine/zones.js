// Zones and sweeps for the killzone strategy lab (docs/cockpit.md 0.9, plan 8.1), as events in the market map's format: each
// carries knownAt, the close of the candle that made it known, so a strategy reading the state at t never sees what came later.
// Pure.
//
//   The order block (the trader's definition, engine/order-blocks.js, learned from the trader's examples): a strong candle (body at
//   least 1.3 times the average body of the 20 before it) closes beyond the highest high (bullish) or lowest low (bearish) of the
//   run of up to 4 opposite candles right before it. Zone: that run, wick to wick. Known at the strong candle's close. Valid until
//   a candle CLOSES through its far edge; a wick back into it is a touch, not the end.
//
//   obEvents(bars, tf)            -> [{ id, concept: "ob", kind: "ob" | "ob-touch" | "ob-end", tf, drawnAt, knownAt, dir, lo, hi }]
//   sweep(candle, level, side)    -> true when the candle wicks beyond the level and closes back inside it
//                                    (side "high": high > level and close < level; side "low": low < level and close > level)
//   half(origin, extreme)         -> the leg's 0.5 (equilibrium)
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./order-blocks.js"));
  else root.NexusZones = factory(root.NexusOrderBlocks);
})(typeof self !== "undefined" ? self : this, function (OB) {
  const MIN = 60000;
  const TF_MS = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN, "1w": 10080 * MIN };

  function obEvents(bars, tf) {
    const ms = TF_MS[tf];
    if (!ms) throw new Error("unknown timeframe " + tf);
    const out = [];
    for (const z of OB.annotate(OB.findOrderBlocks(bars, ms), bars, ms)) {
      const id = `ob|${tf}|${bars[z.firstIdx].time}|${z.dir}`, base = { concept: "ob", tf, drawnAt: bars[z.firstIdx].time, dir: z.dir, lo: z.lo, hi: z.hi, impulseAt: bars[z.impulseIdx].time };
      out.push(Object.assign({ id, kind: "ob", knownAt: z.formedTime }, base));
      if (z.firstTouchTime !== null) out.push(Object.assign({ id: id + "|touch", kind: "ob-touch", knownAt: z.firstTouchTime }, base));
      if (z.closedThroughTime !== null) out.push(Object.assign({ id: id + "|end", kind: "ob-end", knownAt: z.closedThroughTime }, base));
    }
    return out.sort((a, b) => a.knownAt - b.knownAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  const sweep = (c, level, side) => (side === "high" ? c.high > level && c.close < level : c.low < level && c.close > level);
  const half = (origin, extreme) => (origin + extreme) / 2;

  return { obEvents, sweep, half, TF_MS };
});
