// RSI divergence exactly as TradingView's built-in RSI draws it (indicator/rsi.pine, "Calculate Divergence"): regular divergences
// only (the built-in has no hidden ones). Pure.
//   Pivots of the RSI, 5 bars left and 5 right (ta.pivotlow / ta.pivothigh: an equal value on the left still makes a pivot, on the
//   right it does not), so a pivot is known 5 bars after it.
//   Regular bullish: at a new RSI pivot low, the RSI is higher than at the previous RSI pivot low (5 to 60 bars before the
//   current bar, ta.barssince(plBacktest[1])) while the low of price is lower than at that previous pivot.
//   Regular bearish: the mirror image on RSI pivot highs and the high of price.
//   TradingView draws a line from the previous pivot to this one (green or red when it is a divergence, invisible otherwise) and
//   a " Bull " / " Bear " label at the pivot.
//
//   divergences(bars, rsi) -> [{ kind: "bull" | "bear", t1, v1, t2, v2, knownAt }]   rsi: the RSI per bar (null before it exists)
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusRsiDivergence = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const LEFT = 5, RIGHT = 5, RANGE_LOWER = 5, RANGE_UPPER = 60;

  function pivot(rsi, i, low) {
    if (i - LEFT < 0 || i + RIGHT >= rsi.length || rsi[i] == null) return false;
    for (let k = i - LEFT; k < i; k++) { if (rsi[k] == null) return false; if (low ? rsi[k] < rsi[i] : rsi[k] > rsi[i]) return false; }
    for (let k = i + 1; k <= i + RIGHT; k++) { if (rsi[k] == null) return false; if (low ? rsi[k] <= rsi[i] : rsi[k] >= rsi[i]) return false; }
    return true;
  }

  function divergences(bars, rsi, tfMs) {
    const out = [], step = tfMs || (bars.length > 1 ? bars[1].time - bars[0].time : 0);
    for (const low of [true, false]) {
      let prev = null; // the bar n of the previous pivot found, with its RSI and price at n - RIGHT
      for (let n = RIGHT; n < bars.length; n++) {
        const c = n - RIGHT;
        if (!pivot(rsi, c, low)) continue;
        const v = rsi[c], price = low ? bars[c].low : bars[c].high;
        if (prev) {
          const since = n - prev.n - 1; // ta.barssince(found[1]) at bar n
          const inRange = RANGE_LOWER <= since && since <= RANGE_UPPER;
          const rsiOk = low ? v > prev.v : v < prev.v, priceOk = low ? price < prev.price : price > prev.price;
          if (inRange && rsiOk && priceOk) out.push({ kind: low ? "bull" : "bear", t1: bars[prev.c].time, v1: prev.v, t2: bars[c].time, v2: v, knownAt: bars[n].time + step });
        }
        prev = { n, c, v, price };
      }
    }
    return out.sort((a, b) => a.knownAt - b.knownAt);
  }

  return { divergences };
});
