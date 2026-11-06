// The level ledger (D183): one place that knows, for every level the system reads, when it was born and when price first
// touched it, by the trader's rules (research/autopsy/00_rules.md, section Levels):
//   1. a level is used the moment price touches it: a wick that reaches it counts (a high at or above it, a low at or below it);
//      touched and swept are one state, dead, for good
//   2. touches are seen on 1m candles whatever timeframe owns the level (the 5m candles are built from them, so a 5m high is the
//      highest 1m high of its five minutes: a test on 5m candles gives the same answer, the minute is read on the 1m when given)
//   3. an untouched level stays alive until it is touched
//   4. a zone (FVG, order block, S/R channel) is used on its first touch: a zone below price when a low reaches its top, a zone
//      above when a high reaches its bottom
// Touches count from the first candle that opens at or after the birth. The level itself (its price, its birth) is made where it
// always was (sessions, the previous day, 4H and week, fvg.js, order-blocks.js, sr-channels.js, liquidity-swings.js, concepts.js);
// its state is read here only. Pure: candles in, times out.
//
//   const L = ledger(b5, minutes)    b5 the 5m candles oldest first, minutes(from, to) the 1m candles of [from, to) (optional)
//   L.touch(price, high, born)       -> the time of the first touch at or after born (the 1m minute when minutes is given, else
//                                       the 5m candle's open), or null
//   L.zoneTouch(z)                   -> a zone's first touch from z.knownAt: { dir 1: a low reaching z.hi, dir -1: a high reaching z.lo }
//   L.alive(price, high, born, t)    -> born by t and not touched before t (t a candle's close, or a take's candle open)
//   L.zoneAlive(z, t)                -> the same for a zone
//   L.at(t)                          -> the index of the first 5m candle at or after t
//   channelTouch(...), channelTake(...) an S/R channel's first touch, and the same with the edge it reads (below)
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusLedger = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const M5 = 5 * 60000;

  function tree(vals, max) {
    let size = 1;
    while (size < vals.length) size *= 2;
    const t = new Float64Array(2 * size).fill(max ? -Infinity : Infinity);
    for (let i = 0; i < vals.length; i++) t[size + i] = vals[i];
    for (let i = size - 1; i >= 1; i--) t[i] = max ? Math.max(t[2 * i], t[2 * i + 1]) : Math.min(t[2 * i], t[2 * i + 1]);
    return { t, size };
  }
  // the first index >= from whose subtree value passes ok, or -1 (a descent that skips every subtree that cannot hold it)
  function first(tr, from, ok) {
    const { t, size } = tr;
    const go = (node, lo, hi) => {
      if (hi < from || !ok(t[node])) return -1;
      if (lo === hi) return lo;
      const mid = (lo + hi) >> 1, l = go(2 * node, lo, mid);
      return l >= 0 ? l : go(2 * node + 1, mid + 1, hi);
    };
    return go(1, 0, size - 1);
  }

  function ledger(b5, minutes = null) {
    const hiT = tree(b5.map((b) => b.high), true), loT = tree(b5.map((b) => b.low), false), memo = new Map();
    const at = (t) => { let lo = 0, hi = b5.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b5[m].time < t) lo = m + 1; else hi = m; } return lo; };
    function touch(price, high, born) {
      const key = `${high ? "h" : "l"}|${price}|${born}`;
      if (memo.has(key)) return memo.get(key);
      const i0 = at(born);
      let k = i0 < b5.length ? first(high ? hiT : loT, i0, high ? (v) => v >= price : (v) => v <= price) : -1;
      if (k >= b5.length) k = -1;
      let out = null;
      if (k >= 0) {
        out = b5[k].time;
        if (minutes) {
          const m = minutes(Math.max(b5[k].time, born), b5[k].time + M5).find((x) => (high ? x.high >= price : x.low <= price));
          if (m) out = m.time;
        }
      }
      if (memo.size > 400000) memo.clear();
      memo.set(key, out);
      return out;
    }
    const zoneTouch = (z) => (z.dir === 1 ? touch(z.hi, false, z.knownAt) : touch(z.lo, true, z.knownAt));
    const alive = (price, high, born, t) => { if (born > t) return false; const x = touch(price, high, born); return x == null || x >= t; };
    const zoneAlive = (z, t) => { if (z.knownAt > t) return false; const x = zoneTouch(z); return x == null || x >= t; };
    return { touch, zoneTouch, alive, zoneAlive, at };
  }

  // A level of any timeframe: its first touch on the 5m candles when they cover its birth; born before them, on its own candles,
  // then the 5m candle inside the touching one when the 5m candles reach it. One answer whatever the reader's window.
  //   const touch = multi({ "15m": b15, "1h": b1h, "4h": b4h }, b5)   -> touch(tf, price, high, born), tf "5m" read on the 5m
  function multi(tfBars, b5, minutes = null) {
    const L5 = b5 && b5.length ? ledger(b5, minutes) : null, start5 = L5 ? b5[0].time : Infinity, own = {};
    for (const [k, bars] of Object.entries(tfBars)) if (bars && bars.length) own[k] = ledger(bars);
    const touch = (tf, price, high, born) => {
      // the 5m candles cover the birth: they alone answer, exactly; before them the level's own candles (born on their closes)
      if (L5 && born >= start5) return L5.touch(price, high, born);
      if (tf === "5m" || !own[tf]) return L5 ? L5.touch(price, high, born) : null;
      const x = own[tf].touch(price, high, born);
      if (x == null || !L5 || x < start5) return x;
      const y = L5.touch(price, high, Math.max(x, born));
      return y == null ? x : y;
    };
    touch.L5 = L5;
    return touch;
  }

  // An S/R channel's first touch (rule 4): from the close at which the pine first drew it with these edges (the run of closes back
  // from k at which chansAt(j) holds the same channel, at most `look` candles), price reaching its near edge from the side that
  // close was on. A channel drawn around the close is untouched until price has left it (a 5m candle wholly outside it, or a
  // candle of its own timeframe before the 5m candles begin), its first touch the first return (D183, rule 7).
  function channelTouch(c, k, bars, ms, chansAt, touch, tf, b5, look = 600) {
    const x = channelTake(c, k, bars, ms, chansAt, touch, tf, b5, look);
    return x ? x.t : null;
  }
  // The same reading with the edge it reads: { t (the first touch or null), price (the near edge), high (true: the edge above
  // price, reached by a high), born (from when the edge counts) }, or null while price has not left a channel drawn around it.
  // The liquidity turn reads a channel's edge as a level of its own (02_common/lturn_levels.js)
  function channelTake(c, k, bars, ms, chansAt, touch, tf, b5, look = 600) {
    let j = k;
    while (j > 0 && k - j < look && chansAt(j - 1).some((q) => q.lo === c.lo && q.hi === c.hi)) j--;
    const born = bars[j].time + ms, cl = bars[j].close;
    if (cl < c.lo) return { t: touch(tf, c.lo, true, born), price: c.lo, high: true, born };
    if (cl > c.hi) return { t: touch(tf, c.hi, false, born), price: c.hi, high: false, born };
    const useFive = b5 && b5.length && b5[0].time <= born, src = useFive ? b5 : bars, step = useFive ? 5 * 60000 : ms;
    let q = 0, lo = 0, hi = src.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (src[m].time < born) lo = m + 1; else hi = m; }
    for (q = lo; q < src.length; q++) {
      const x = src[q];
      if (x.low > c.hi) return { t: touch(tf, c.hi, false, x.time + step), price: c.hi, high: false, born: x.time + step };
      if (x.high < c.lo) return { t: touch(tf, c.lo, true, x.time + step), price: c.lo, high: true, born: x.time + step };
    }
    return null;
  }
  return { ledger, multi, channelTouch, channelTake };
});
