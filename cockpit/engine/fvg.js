// Fair value gaps, the trader's definition (decision D19, learned from the trader's own examples and confirmed 8 of 8; the
// 4-year study of docs/cockpit.md 0.5.2 kept it). Pure.
//
//   A candle is STRONG when its body is at least 1.3 times the average body of the 20 candles before it.
//   Bullish FVG: three candles, the middle one strong and bullish, the third candle's low above the first candle's high, the
//   gap at least 0.1 percent of the middle candle's close. Zone: first high to third low. Bearish is the mirror image.
//   Known when the third candle closes. While the third candle is still open the gap is FORMING: shown faded, never an event
//   (decision D11). Valid until a candle CLOSES through its far edge; a wick back into it is a retest, not the end.
//
//   fvgs(bars, tfMs, { strongMult, lookback, minGapPct, now }) -> [{ dir, lo, hi, t1, tImpulse, t3, knownAt, forming,
//                                                                    firstTouchAt, closedThroughAt, atr }]
//     bars    oldest first, { time, open, high, low, close }; the last one may still be open (its time + tfMs > now)
//     atr     ATR(14) (Wilder) at the third candle, null in the first 14 candles: for the drawing filter below, not the definition
//
//   active(list, max, price, { fresh, minAtr }) -> what the chart draws (2026-10-03, the trader: the layer was too noisy)
//     the gaps not closed through, the nearest to price first, at most `max` per side; fresh: only gaps price has not come back
//     into yet (the studies measure the first return, 0.5); minAtr: only gaps at least that many ATRs tall
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusFvg = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const DEFAULTS = { strongMult: 1.3, lookback: 20, minGapPct: 0.001 };
  const body = (b) => Math.abs(b.close - b.open);

  function fvgs(bars, tfMs, opts) {
    const o = Object.assign({}, DEFAULTS, opts), out = [], n = bars.length;
    if (n < 3) return out;
    const now = o.now == null ? Infinity : o.now;
    // the average body of the `lookback` candles before each candle, summed afresh each time (a running sum drifts in the last
    // decimal and could flip a borderline "strong" between a full run and a window run)
    const avg = new Array(n).fill(0), atr = new Array(n).fill(null);
    for (let i = 1, a = null; i < n; i++) {
      const tr = Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - bars[i - 1].close), Math.abs(bars[i].low - bars[i - 1].close));
      a = a === null ? tr : (a * 13 + tr) / 14;
      if (i >= 14) atr[i] = a;
    }
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - o.lookback); k < i; k++) { s += body(bars[k]); c++; } avg[i] = c ? s / c : 0; }
    for (let i = 1; i < n - 1; i++) {
      const a = bars[i - 1], m = bars[i], c = bars[i + 1];
      if (!(body(m) >= o.strongMult * avg[i])) continue; // strong (as the archived, validated order-blocks.js: an average of 0 counts)
      let z = null;
      if (m.close > m.open && c.low > a.high && (c.low - a.high) / m.close >= o.minGapPct) z = { dir: 1, lo: a.high, hi: c.low };
      if (m.close < m.open && a.low > c.high && (a.low - c.high) / m.close >= o.minGapPct) z = { dir: -1, lo: c.high, hi: a.low };
      if (!z) continue;
      const knownAt = c.time + tfMs;
      Object.assign(z, { t1: a.time, tImpulse: m.time, t3: c.time, knownAt, forming: knownAt > now, firstTouchAt: null, closedThroughAt: null, atr: atr[i + 1] });
      if (!z.forming) {
        for (let k = i + 2; k < n; k++) {
          const b = bars[k];
          if (b.time + tfMs > now) break; // an open candle neither touches nor ends a gap yet
          if (z.firstTouchAt === null && (z.dir === 1 ? b.low <= z.hi : b.high >= z.lo)) z.firstTouchAt = b.time + tfMs;
          if (z.dir === 1 ? b.close < z.lo : b.close > z.hi) { z.closedThroughAt = b.time + tfMs; break; }
        }
      }
      out.push(z);
    }
    return out;
  }

  // the gaps still valid (not closed through), the nearest to price first, at most `max` per side
  function active(list, max = 6, price = null, opts = {}) {
    const keep = (z) => z.closedThroughAt === null && !(opts.fresh && z.firstTouchAt !== null) && !(opts.minAtr > 0 && z.atr != null && z.hi - z.lo < opts.minAtr * z.atr);
    const live = list.filter(keep).reverse(); // newest first when there is no price
    const dist = (z) => (price == null ? 0 : price > z.hi ? price - z.hi : price < z.lo ? z.lo - price : 0);
    if (price != null) live.sort((a, z) => dist(a) - dist(z));
    return [...live.filter((z) => z.dir === 1).slice(0, max), ...live.filter((z) => z.dir === -1).slice(0, max)];
  }

  return { fvgs, active, DEFAULTS };
});
