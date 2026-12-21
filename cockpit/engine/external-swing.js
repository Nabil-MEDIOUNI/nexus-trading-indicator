// The external swing (Justin Bennett, "Internal vs External Highs and Lows") and the bias it gives, for road A's step 1 on the
// 4H and the 1H (autolab/notes/video-pack.md S1, S2). Data a card reads, no trade rules. Pure, no DOM, no network, no clock.
//
// The breaks are market.js internalStructureSeries: a candle's close past the last pivot (TJR: a body close, never a wick).
// When a close breaks a pivot high, the lowest low after that high is the swing low it confirmed. That low is EXTERNAL when
// it traded under at least one internal low: a pivot low of the leg that made the broken high (after the last external low,
// before the high). The mirror for a break down. A swing that took nothing stays internal and gives no bias.
//
//   externalStructure(bars, { len, tfMs }) -> one { bias, event } a candle, known at its close, and .swings, every swing a
//          break confirmed: { side, idx, at, price, breakIdx, breakAt, knownAt, breakLevel, tookInternal, external }.
//          bias: 1 once an external low is confirmed, -1 once an external high is, 0 before either. A close past the latest
//          external swing the other way also turns it (event kind "external-break"). event: what turned the bias at that
//          candle, or null. len: the pivots' candles each side (1, the indicator's Structure Break Sensitivity).
//   biasAt(series, bars, tfMs, t) -> "up", "down" or null, at the last candle closed by t. biasLabel(bias) the same for a value.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"));
  else root.NexusExternal = factory(root.NexusMarket);
})(typeof self !== "undefined" ? self : this, function (M) {
  function externalStructure(bars, o = {}) {
    const len = o.len || 1, n = bars.length, tfMs = o.tfMs || (n > 1 ? bars[1].time - bars[0].time : 0);
    const s = M.internalStructureSeries(bars, len), piv = M.pivotPoints(bars, len);
    const lows = piv.filter((p) => p.side === "low"), highs = piv.filter((p) => p.side === "high"); // by idx, as known
    const out = new Array(n), swings = [];
    let bias = 0, extLow = null, extHigh = null;
    for (let i = 0; i < n; i++) {
      let event = null;
      const e = s[i];
      if (e && e.event && e.pivotIdx != null) {
        const up = e.dir === 1;
        let k = e.pivotIdx + 1; // the swing after the broken pivot: the lowest low (a break up) or the highest high, first on ties
        for (let j = k + 1; j <= i; j++) if (up ? bars[j].low < bars[k].low : bars[j].high > bars[k].high) k = j;
        const price = up ? bars[k].low : bars[k].high, last = up ? extLow : extHigh, legStart = last ? last.idx : -1;
        let took = 0;
        for (const p of up ? lows : highs) {
          if (p.idx >= e.pivotIdx) break;
          if (p.idx > legStart && (up ? price < p.price : price > p.price)) took++;
        }
        const w = { side: up ? "low" : "high", idx: k, at: bars[k].time, price, breakIdx: i, breakAt: bars[i].time, knownAt: bars[i].time + tfMs, breakLevel: e.level, tookInternal: took, external: took > 0 };
        swings.push(w);
        if (w.external) {
          if (up) extLow = w; else extHigh = w;
          if (bias !== (up ? 1 : -1)) { bias = up ? 1 : -1; event = Object.assign({ kind: "external" }, w); }
        }
      }
      // TJR: a body close past the latest external swing the other way breaks the structure
      const c = bars[i].close;
      if (extLow && bias !== -1 && c < extLow.price) { bias = -1; event = { kind: "external-break", side: "low", price: extLow.price, at: bars[i].time }; }
      else if (extHigh && bias !== 1 && c > extHigh.price) { bias = 1; event = { kind: "external-break", side: "high", price: extHigh.price, at: bars[i].time }; }
      out[i] = { bias, event };
    }
    out.swings = swings;
    return out;
  }

  const biasLabel = (b) => (b === 1 ? "up" : b === -1 ? "down" : null);
  function biasAt(series, bars, tfMs, t) {
    let lo = 0, hi = bars.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time + tfMs <= t) lo = m + 1; else hi = m; }
    return lo ? biasLabel(series[lo - 1].bias) : null;
  }

  return { externalStructure, biasAt, biasLabel };
});
