// The external swing (Justin Bennett, "Internal vs External Highs and Lows") and the bias it gives, for road A's step 1 on the
// 4H and the 1H (autolab/notes/video-pack.md S1, S2). Data a card reads, no trade rules. Pure, no DOM, no network, no clock.
//
// A leg's high is the highest high since the last swing low confirmed, and the pullback's low is the lowest low after it.
// The low is confirmed when a candle's body closes above that high (TJR: a body close, never a wick). The high to break is
// the leg's own high, not the latest small pivot: inside a sideways pullback the latest pivot is a lower high, and Bennett
// draws his break of structure at the leg's high (FRAMES3 S2, 1.1612). A confirmed low is EXTERNAL when its pullback took
// internal liquidity (autolab/notes/video-pack.md S2, autolab/theses/FRAMES3/note.md rows 14 to 16):
//   - the internal lows are the pivot lows the pullback built itself, after the leg's high and before the swing low
//     ("internal liquidity is this low right here", 06:14, the 1.1580 low between the 1.1612 high and the 1.15564 low),
//   - the pullback lasted at least minBuildMs from the high to the swing low ("an entire day of the market just going
//     sideways" on the 1H, 09:30 to 10:00, and a pullback of a few hours "is not enough", 10:17 to 10:29),
//   - it took one: a close under the internal low, or a low under it by takeDepth of the pullback's depth ("more than a
//     wick of a pip or two", 10:30: on his 56 pip pullback a pip or two is 2 to 4 percent).
// The mirror for a swing high. A swing that took nothing stays internal and gives no bias. When a low is confirmed the leg
// down starts from it, so the next high is the highest high after it, and the mirror for a high.
//
//   externalStructure(bars, { len, tfMs, minBuildMs, takeDepth }) -> one { bias, event } a candle, known at its close, and
//          .swings, every swing a break confirmed: { side, idx, at, price, fromIdx, breakIdx, breakAt, knownAt,
//          breakLevel, pullbackMs, tookInternal, external }. fromIdx: the leg's high (or low) the pullback ran from.
//          bias: 1 once an external low is confirmed, -1 once an external high is, 0 before either. A close past the latest
//          external swing the other way also turns it (event kind "external-break"). event: what turned the bias at that
//          candle, or null. len: the internal pivots' candles each side (1, the indicator's Structure Break Sensitivity).
//   EXTERNAL_DEFAULTS: { minBuildMs: 24 hours, takeDepth: 0.1 }, numbers fixed from Bennett's words before any data.
//   biasAt(series, bars, tfMs, t) -> "up", "down" or null, at the last candle closed by t. biasLabel(bias) the same for a value.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"));
  else root.NexusExternal = factory(root.NexusMarket);
})(typeof self !== "undefined" ? self : this, function (M) {
  const EXTERNAL_DEFAULTS = Object.freeze({ minBuildMs: 24 * 3600000, takeDepth: 0.1 });

  function externalStructure(bars, o = {}) {
    const len = o.len || 1, n = bars.length, tfMs = o.tfMs || (n > 1 ? bars[1].time - bars[0].time : 0);
    const minBuildMs = o.minBuildMs == null ? EXTERNAL_DEFAULTS.minBuildMs : o.minBuildMs;
    const takeDepth = o.takeDepth == null ? EXTERNAL_DEFAULTS.takeDepth : o.takeDepth;
    const piv = M.pivotPoints(bars, len);
    const lows = piv.filter((p) => p.side === "low"), highs = piv.filter((p) => p.side === "high"); // by idx
    const firstAfter = (ps, idx) => { let lo = 0, hi = ps.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ps[m].idx <= idx) lo = m + 1; else hi = m; } return lo; };
    const out = new Array(n), swings = [];
    // up: the leg's high (top) and the pullback's low after it (pull). down: the leg's low and the rally's high after it.
    const legs = { up: { top: 0, pull: -1 }, down: { top: 0, pull: -1 } };
    const higher = (up, a, b) => (up ? bars[a].high > bars[b].high : bars[a].low < bars[b].low); // a makes a new top
    const deeper = (up, a, b) => (up ? bars[a].low < bars[b].low : bars[a].high > bars[b].high); // a makes a new pullback end
    let bias = 0, extLow = null, extHigh = null;

    // the swing at pull, confirmed at i by a close past the top: which internal pivots of its pullback it took
    function swingOf(up, top, pull, i) {
      const price = up ? bars[pull].low : bars[pull].high, level = up ? bars[top].high : bars[top].low;
      const depth = Math.abs(level - price), list = up ? lows : highs;
      let took = 0;
      for (let k = firstAfter(list, top); k < list.length && list[k].idx < pull; k++) {
        const p = list[k];
        if (p.confirmedAt > i) continue;
        let taken = up ? p.price - price >= takeDepth * depth : price - p.price >= takeDepth * depth;
        for (let j = p.idx + 1; !taken && j <= i; j++) if (up ? bars[j].close < p.price : bars[j].close > p.price) taken = true;
        if (taken) took++;
      }
      const pullbackMs = bars[pull].time - bars[top].time;
      return { side: up ? "low" : "high", idx: pull, at: bars[pull].time, price, fromIdx: top, breakIdx: i, breakAt: bars[i].time, knownAt: bars[i].time + tfMs, breakLevel: level, pullbackMs, tookInternal: took, external: took > 0 && pullbackMs >= minBuildMs };
    }

    for (let i = 0; i < n; i++) {
      let event = null, broke = null;
      for (const up of [true, false]) {
        const L = legs[up ? "up" : "down"], c = bars[i].close;
        if (broke !== null || L.pull < 0 || !(up ? c > bars[L.top].high : c < bars[L.top].low)) continue;
        const w = swingOf(up, L.top, L.pull, i);
        swings.push(w);
        broke = up;
        if (w.external) {
          if (up) extLow = w; else extHigh = w;
          if (bias !== (up ? 1 : -1)) { bias = up ? 1 : -1; event = Object.assign({ kind: "external" }, w); }
        }
        // the new leg starts at the confirmed swing: the other way's top is the swing, its pullback the extreme since
        const other = legs[up ? "down" : "up"];
        other.top = w.idx;
        other.pull = -1;
        for (let j = w.idx + 1; j <= i; j++) if (other.pull < 0 || deeper(!up, j, other.pull)) other.pull = j;
        L.top = i;
        L.pull = -1;
      }
      // no break: the candle may make a new top or deepen the pullback (after a break both legs already hold it)
      if (broke === null) for (const L of [legs.up, legs.down]) {
        const up = L === legs.up;
        if (i === L.top) continue;
        if (higher(up, i, L.top)) { L.top = i; L.pull = -1; } else if (L.pull < 0 || deeper(up, i, L.pull)) L.pull = i;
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

  return { EXTERNAL_DEFAULTS, externalStructure, biasAt, biasLabel };
});
