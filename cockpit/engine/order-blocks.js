// Zone blocks: order blocks, fair value gaps, their status, their link to a CHoCH, and the leg they belong to.
// Definitions (learned from the trader's own examples, see docs/cockpit.md, section 5):
//  - A candle is STRONG when its body is at least 1.3 times the average body of the previous 20 candles.
//  - FVG (bullish): three candles where the third candle's low is above the first candle's high and the middle
//    candle is a strong bullish candle. The gap must be at least 0.1 percent of price. Zone = first high to third low.
//    Bearish is the mirror image.
//  - ORDER BLOCK (bullish): a strong bullish candle closes above the highest high of the run of consecutive bearish
//    candles right before it (at most 4). Zone = that run, wick to wick. Bearish is the mirror image.
//  - A zone is known only when its last candle has closed. It stays VALID until a candle CLOSES through its far edge.
//    A wick through it does not end it. A wick back into it is a retest.
//  - CHoCH link: "origin" when a CHoCH in the zone's direction is printed within 3 candles of the impulse candle,
//    "continuation" when the latest CHoCH before the impulse points the same way as the zone.
//    chochTime is when the link became known, so a setup never uses a CHoCH that had not printed yet.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusOrderBlocks = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const body = (b) => Math.abs(b.close - b.open);

  function avgBody(bars, i, n) {
    let s = 0, c = 0;
    for (let k = Math.max(0, i - n); k < i; k++) { s += body(bars[k]); c++; }
    return c ? s / c : 0;
  }
  function isStrong(bars, i, mult, lookback) {
    return body(bars[i]) >= mult * avgBody(bars, i, lookback);
  }

  function findFVGs(bars, tfMs, opts) {
    const o = Object.assign({ strongMult: 1.3, lookback: 20, minGapPct: 0.001 }, opts);
    const out = [];
    for (let i = 1; i < bars.length - 1; i++) {
      const a = bars[i - 1], b = bars[i], c = bars[i + 1];
      if (!isStrong(bars, i, o.strongMult, o.lookback)) continue;
      if (b.close > b.open && c.low > a.high && (c.low - a.high) / b.close >= o.minGapPct)
        out.push({ kind: "FVG", dir: 1, lo: a.high, hi: c.low, firstIdx: i - 1, impulseIdx: i, formedIdx: i + 1, formedTime: c.time + tfMs });
      if (b.close < b.open && a.low > c.high && (a.low - c.high) / b.close >= o.minGapPct)
        out.push({ kind: "FVG", dir: -1, lo: c.high, hi: a.low, firstIdx: i - 1, impulseIdx: i, formedIdx: i + 1, formedTime: c.time + tfMs });
    }
    return out;
  }

  function findOrderBlocks(bars, tfMs, opts) {
    const o = Object.assign({ strongMult: 1.3, lookback: 20, maxRun: 4 }, opts);
    const out = [];
    for (let i = 1; i < bars.length; i++) {
      const b = bars[i];
      if (!isStrong(bars, i, o.strongMult, o.lookback)) continue;
      const dir = b.close > b.open ? 1 : b.close < b.open ? -1 : 0;
      if (!dir) continue;
      const run = [];
      let k = i - 1;
      while (k >= 0 && (bars[k].close - bars[k].open) * dir < 0 && run.length < o.maxRun) { run.unshift(k); k--; }
      if (!run.length) continue;
      const lo = Math.min(...run.map((x) => bars[x].low)), hi = Math.max(...run.map((x) => bars[x].high));
      if (dir === 1 ? b.close <= hi : b.close >= lo) continue;
      out.push({ kind: "OB", dir, lo, hi, firstIdx: run[0], impulseIdx: i, formedIdx: i, formedTime: b.time + tfMs });
    }
    return out;
  }

  // Adds firstTouchTime (first wick back into the zone) and closedThroughTime (first close beyond the far edge).
  function annotate(zones, bars, tfMs) {
    for (const z of zones) {
      z.firstTouchTime = null; z.closedThroughTime = null;
      for (let k = z.formedIdx + 1; k < bars.length; k++) {
        const b = bars[k];
        if (z.firstTouchTime === null && (z.dir === 1 ? b.low <= z.hi : b.high >= z.lo)) z.firstTouchTime = b.time + tfMs;
        if (z.dir === 1 ? b.close < z.lo : b.close > z.hi) { z.closedThroughTime = b.time + tfMs; break; }
      }
    }
    return zones;
  }

  // events: [{ time, dir }] of CHoCHs (time = the time the CHoCH candle closed), from the leg timeframe and the one below it.
  function attachChoch(zones, bars, tfMs, events) {
    const ev = events.slice().sort((a, b) => a.time - b.time);
    for (const z of zones) {
      const impOpen = bars[z.impulseIdx].time, impClose = impOpen + tfMs;
      z.chochType = null; z.chochTime = null;
      const found = ev.find((e) => e.dir === z.dir && e.time >= impOpen && e.time <= impClose + 2 * tfMs);
      if (found) { z.chochType = "origin"; z.chochTime = found.time; continue; }
      let last = null;
      for (const e of ev) { if (e.time <= impClose) last = e; else break; }
      if (last && last.dir === z.dir) { z.chochType = "continuation"; z.chochTime = impClose; }
    }
    return zones;
  }

  function validAt(z, tMs, maxAgeMs) {
    if (z.formedTime > tMs) return false;
    if (z.closedThroughTime !== null && z.closedThroughTime <= tMs) return false;
    if (maxAgeMs && tMs - z.formedTime > maxAgeMs) return false;
    return true;
  }

  // The leg that a zone started: origin is the zone's far edge, extreme is the furthest price reached since,
  // using only candles closed by tMs. Returns null when there is no move yet.
  function legAt(z, bars, tfMs, tMs) {
    let ext = null;
    for (let k = z.impulseIdx; k < bars.length && bars[k].time + tfMs <= tMs; k++) {
      const v = z.dir === 1 ? bars[k].high : bars[k].low;
      if (ext === null || (z.dir === 1 ? v > ext : v < ext)) ext = v;
    }
    if (ext === null) return null;
    const origin = z.dir === 1 ? z.lo : z.hi;
    if ((ext - origin) * z.dir <= 0) return null;
    return { origin, extreme: ext, half: (origin + ext) / 2 };
  }

  // The fair value gap the break leg itself left behind, if any: the trader's own ICT-style idea (docs/cockpit.md, the AI review
  // research) is that a genuine reversal or breakout candle often leaves a gap, and the real entry is the retracement into that
  // gap, not an arbitrary fraction of the leg. Scans findFVGs on the full bars array (never a slice: isStrong's own average body
  // needs the real history before it, a sliced array would answer wrong) and keeps only a gap in the trade's direction, formed
  // inside the leg (from the broken pivot to the trigger candle) and already known by the trigger's close. The most recent one:
  // a leg spanning several candles can leave more than one gap, and the latest is the one price is retracing from right now.
  function legFvg(bars, tfMs, pivotIdx, triggerIdx, dir, opts) {
    const all = findFVGs(bars, tfMs, opts);
    const inLeg = all.filter((z) => z.dir === dir && z.impulseIdx >= pivotIdx && z.formedIdx <= triggerIdx);
    if (!inLeg.length) return null;
    return inLeg.reduce((a, b) => (b.formedIdx > a.formedIdx ? b : a));
  }

  return { findFVGs, findOrderBlocks, annotate, attachChoch, validAt, legAt, legFvg, isStrong };
});
