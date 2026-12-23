// Supply and demand zones, as the trader draws them (his words, 22 and 23 Dec 2026: "supply zone is a combination of candles
// ... i pick their highest wick and lowest wick"). The first version of his rule in code. It measures, it decides nothing.
//
//   The base    (his words, 23 Dec 2026: "zones are a mix of candles high and lows", "it's sometimes more than 2 candles, can be
//               range and we pick their highest and lowest"). A candle comes in with force: it closes beyond the candle before it.
//               Price then pauses for as many candles as it likes, none closing past the far edge. Then one closes out of the
//               pause: it leaves. The far edge is the furthest wick of them all, the one that came in and the one that leaves
//               too. The near edge is the furthest near wick of the pause alone, never the long body that came in or left.
//               When price turns at once, or came in the way it leaves, the candle that came in is part of the pause. A run
//               that never paused leaves no base.
//   The move    within 3 candles after the base a candle closes at least 1 ATR(14) beyond the near edge, and the move left a
//               gap (three candles whose first and third wicks do not meet). ATR is the one known at the base.
//   Known       at the close of the candle that completes both. Before that the zone does not exist.
//   Fresh       until price first comes back to its near edge. A wick counts.
//   Broken      once a candle closes beyond its far edge. A broken zone is gone.
//
//   zones(bars, tfMs, { reach, atrs, now }) -> [{ dir, lo, hi, t, knownAt, touchedAt, brokenAt }], oldest first
//     bars { time, open, high, low, close }, oldest first. An open last candle (its end after now) makes no zone and breaks none,
//     its wick is a return.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusZones = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const DEFAULTS = Object.freeze({ reach: 3, atrs: 1 });
  // the base that starts at the candle i, or null: { lo, hi, leaves }, leaves the index of the candle that closes out of it
  function baseOf(bars, i, dir, shut = (k) => k < bars.length) {
    const a = bars[i], p = bars[i - 1]; if (!p || (a.close <= p.high && a.close >= p.low)) return null; // it did not come in with force
    const up = dir === 1, near = (b) => (up ? b.high : b.low), out = (b) => (up ? b.low : b.high), past = (x, y) => (up ? x > y : x < y), more = (x, y) => (past(x, y) ? x : y), less = (x, y) => (past(x, y) ? y : x);
    const turned = up ? a.close < a.open : a.close > a.open; let edge = near(a), far = out(a), paused = false;
    for (let k = i + 1; shut(k); k++) {
      const c = bars[k];
      if (past(c.close, edge)) { if (!turned && !paused) return null; far = less(far, out(c)); return { lo: up ? far : edge, hi: up ? edge : far, leaves: k }; }
      if (past(far, c.close)) return null; // price went on through the far edge
      edge = turned && !paused ? near(c) : more(edge, near(c)); far = less(far, out(c)); paused = true;
    }
    return null;
  }
  function zones(bars, tfMs, opts) {
    const o = Object.assign({}, DEFAULTS, opts), now = o.now == null ? Infinity : o.now, n = bars.length, out = [], atr = [];
    for (let i = 0, a = null; i < n; i++) {
      const b = bars[i], p = bars[i - 1], tr = p ? Math.max(b.high - b.low, Math.abs(b.high - p.close), Math.abs(b.low - p.close)) : b.high - b.low;
      a = a === null ? tr : (a * 13 + tr) / 14; atr[i] = i >= 14 ? a : null;
    }
    const shut = (k) => k < n && bars[k].time + tfMs <= now;
    const taken = new Set(); // one zone a leaving candle and side: the first candle that came in, so the whole range
    for (let i = 1; i < n - 1; i++) for (const dir of [1, -1]) {
      const g = baseOf(bars, i, dir, shut); if (!g || taken.has(dir * g.leaves)) continue;
      taken.add(dir * g.leaves); const { lo, hi } = g, was = g.leaves - 1; if (atr[was] === null) continue;
      let far = false, gap = false, at = -1;
      for (let k = g.leaves; k < g.leaves + o.reach && shut(k); k++) {
        const c = bars[k];
        if (dir === 1 ? c.close < lo : c.close > hi) break; // the move failed first
        if (dir === 1 ? c.close >= hi + o.atrs * atr[was] : c.close <= lo - o.atrs * atr[was]) far = true;
        if (k >= 2 && k > i + 1 && (dir === 1 ? c.low > bars[k - 2].high : c.high < bars[k - 2].low)) gap = true;
        if (far && gap) { at = k; break; }
      }
      if (at < 0) continue;
      const z = { dir, lo, hi, t: bars[i].time, knownAt: bars[at].time + tfMs, touchedAt: null, brokenAt: null };
      for (let k = at + 1; k < n; k++) {
        const c = bars[k];
        if (z.touchedAt === null && (dir === 1 ? c.low <= z.hi : c.high >= z.lo)) z.touchedAt = c.time;
        if (shut(k) && (dir === 1 ? c.close < z.lo : c.close > z.hi)) { z.brokenAt = c.time + tfMs; break; }
      }
      out.push(z);
    }
    return out;
  }
  // the zones still standing, the nearest to price first, at most `max` a side
  function standing(list, price, max = 2) {
    const far = (z) => (price > z.hi ? price - z.hi : price < z.lo ? z.lo - price : 0), live = list.filter((z) => z.brokenAt === null).sort((a, b) => far(a) - far(b));
    return [...live.filter((z) => z.dir === 1).slice(0, max), ...live.filter((z) => z.dir === -1).slice(0, max)];
  }
  // the zone that holds the candle open at t, for a drawing: the first base it lies in, whatever the strength of the move
  function around(bars, dir, t) {
    const j = bars.findIndex((b) => b.time === t); if (j < 0) return null;
    for (let i = 1; i <= j; i++) { const g = baseOf(bars, i, dir); if (g && g.leaves > j) return { lo: g.lo, hi: g.hi, t: bars[i].time, n: g.leaves - i + 1 }; }
    return null;
  }
  // the closest demand and the closest supply to price now (his word, 23 Dec 2026: "what's relevant to the current price, i don't
  // need to check history"): { demand, supply }, each { lo, hi, t, n, tested } or null. bars: closed candles only. The demand lies
  // under price, the supply over it: a zone price stands in says nothing of where it goes next. A zone counts once price went at
  // least 1 ATR(14) away from its near edge, and until a wick goes through its far edge: what rested there is taken. Of two at
  // the same distance the newer one. tested: how often price came back to it from outside
  function nearest(bars, price) {
    const n = bars.length, best = { 1: null, "-1": null }, taken = new Set(); let atr = null;
    const atrs = bars.map((b, i) => { const p = bars[i - 1], tr = p ? Math.max(b.high - b.low, Math.abs(b.high - p.close), Math.abs(b.low - p.close)) : b.high - b.low; atr = atr === null ? tr : (atr * 13 + tr) / 14; return i >= 14 ? atr : null; });
    for (let i = 1; i < n - 1; i++) for (const dir of [1, -1]) {
      const g = baseOf(bars, i, dir); if (!g || taken.has(dir * g.leaves)) continue; taken.add(dir * g.leaves);
      const up = dir === 1, a = atrs[g.leaves - 1]; if (a === null || (up ? price <= g.hi : price >= g.lo)) continue;
      let went = false, broken = false, tested = 0, inside = false;
      for (let k = g.leaves; k < n && !broken; k++) {
        const c = bars[k]; broken = up ? c.low < g.lo : c.high > g.hi;
        const back = up ? c.low <= g.hi : c.high >= g.lo; if (went && back && !inside) tested++; inside = back;
        if (up ? c.high >= g.hi + a : c.low <= g.lo - a) went = true;
      }
      if (broken || !went) continue;
      const far = up ? price - g.hi : g.lo - price, was = best[dir];
      if (!was || far <= was.far) best[dir] = { lo: g.lo, hi: g.hi, t: bars[i].time, n: g.leaves - i + 1, tested, far };
    }
    const say = (z) => z && { lo: z.lo, hi: z.hi, t: z.t, n: z.n, tested: z.tested };
    return { demand: say(best[1]), supply: say(best[-1]) };
  }
  return { zones, standing, baseOf, around, nearest, DEFAULTS };
});
