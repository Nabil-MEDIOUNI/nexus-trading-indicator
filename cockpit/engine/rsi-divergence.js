// RSI divergence: the real definitions (regular and hidden), never the retired "RSI crosses 50" rule. Pure, no network.
//   A pivot is a local high or low over `pivotLen` bars each side, the same wick-based pivot the market structure modules use.
//   A divergence compares one RSI pivot against the previous RSI pivot of the same kind (high vs high, low vs low), and the
//   price at each of those two bars, within `maxSpacing` bars of each other (closer than that and it is not one move any more,
//   it is two unrelated swings that happen to share a direction). How far apart the two pivots sit is reported as `spacing`
//   ("tight": at most `tightSpacing` bars apart, the faster and more reliable read; "wide": further than that but still inside
//   `maxSpacing`), since a divergence found a long time after its first pivot carries less weight than one found soon after.
//   regular bullish:  price lower low,  RSI higher low   -> the down move is running out of momentum, a reversal up
//   regular bearish:  price higher high, RSI lower high  -> the up move is running out of momentum, a reversal down
//   hidden bullish:   price higher low, RSI lower low    -> a pullback low in an uptrend, momentum says the trend continues up
//   hidden bearish:   price lower high, RSI higher high  -> a pullback high in a downtrend, momentum says the trend continues down
//   A pivot is only known once its lookforward window has closed (a discrete event, shown on a confirmed bar only, same rule
//   as CHoCH / BOS): divergenceAt(bars, i, ...) answers only for a bar old enough that its pivot (if any) is already confirmed.
//   recentDivergence(bars, i, ...) is what a live check at a trigger candle asks instead: the most recent divergence already
//   confirmed by bar i, as long as it confirmed within freshWithin bars of i (a trigger is never itself an RSI pivot).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"));
  else root.NexusRsiDivergence = factory(root.NexusMarket);
})(typeof self !== "undefined" ? self : this, function (E) {
  const DEFAULTS = { pivotLen: 5, maxSpacing: 60, tightSpacing: 15, rsiLen: 14, freshWithin: 20 };

  // Local highs and lows of an arbitrary numeric series (price or RSI), wick-based: a pivot needs pivotLen bars strictly
  // beyond it on both sides, and every one of those bars must be a real value. A null anywhere in the window disqualifies the
  // candidate rather than being silently skipped: skipping would let a value sitting right next to a null run (RSI's warm-up,
  // or the running edge of the series) pass as a pivot just because there is nothing real on that side to contradict it.
  // Returns { i, value, kind: "high" | "low" }[] in bar order.
  function findPivots(values, pivotLen) {
    const out = [];
    for (let i = pivotLen; i < values.length - pivotLen; i++) {
      const v = values[i];
      if (v == null) continue;
      let isHigh = true, isLow = true, complete = true;
      for (let k = i - pivotLen; k <= i + pivotLen; k++) {
        if (k === i) continue;
        if (values[k] == null) { complete = false; break; }
        if (values[k] >= v) isHigh = false;
        if (values[k] <= v) isLow = false;
        if (!isHigh && !isLow) break;
      }
      if (!complete) continue;
      if (isHigh) out.push({ i, value: v, kind: "high" });
      else if (isLow) out.push({ i, value: v, kind: "low" });
    }
    return out;
  }

  // Every divergence confirmed at the bar where an RSI pivot completes, across the whole series: { i, kind, dir, spacing,
  // priorI, price: { prior, now }, rsi: { prior, now } }. dir is 1 for a bullish read (regular or hidden), -1 for bearish.
  function rsiDivergenceSeries(bars, opts) {
    const o = Object.assign({}, DEFAULTS, opts);
    const rsi = o.rsi || E.rsiSeries(bars, o.rsiLen);
    const highs = findPivots(bars.map((b) => b.high), o.pivotLen);
    const lows = findPivots(bars.map((b) => b.low), o.pivotLen);
    const rsiPivots = findPivots(rsi, o.pivotLen);
    const priceAt = new Map(highs.concat(lows).map((p) => [p.i + "|" + p.kind, p.value]));
    const out = [];
    let priorHigh = null, priorLow = null;
    for (const p of rsiPivots) {
      const prior = p.kind === "high" ? priorHigh : priorLow;
      if (prior) {
        const spacing = p.i - prior.i;
        if (spacing > 0 && spacing <= o.maxSpacing) {
          const priceNow = priceAt.get(p.i + "|" + p.kind), pricePrior = priceAt.get(prior.i + "|" + p.kind);
          if (priceNow != null && pricePrior != null) {
            const priceUp = priceNow > pricePrior, rsiUp = p.value > prior.value;
            let kind = null, dir = 0;
            if (p.kind === "high") { if (priceUp && !rsiUp) { kind = "regular"; dir = -1; } else if (!priceUp && rsiUp) { kind = "hidden"; dir = -1; } }
            else if (!priceUp && rsiUp) { kind = "regular"; dir = 1; } else if (priceUp && !rsiUp) { kind = "hidden"; dir = 1; }
            if (kind) out.push({ i: p.i, kind, dir, spacing, spacingKind: spacing <= o.tightSpacing ? "tight" : "wide", priorI: prior.i, price: { prior: pricePrior, now: priceNow }, rsi: { prior: prior.value, now: p.value } });
          }
        }
      }
      if (p.kind === "high") priorHigh = p; else priorLow = p;
    }
    return out;
  }

  // The divergence (if any) whose RSI pivot completes exactly at bar i, for a hand-picked bar. i must be old enough for a
  // pivot centred there to already be confirmed (i <= bars.length - 1 - pivotLen), same as any other confirmed-bar event in
  // this codebase: a pivot is never guessed before its lookforward window has closed.
  function divergenceAt(bars, i, opts) {
    const o = Object.assign({}, DEFAULTS, opts);
    if (i > bars.length - 1 - o.pivotLen) return null;
    const cut = i + o.pivotLen + 1;
    // opts.rsi (when passed) is one series aligned to the full bars array: truncate it the same way bars is truncated below,
    // or a caller's injected RSI would run past the bars it is being read against.
    const so = o.rsi ? Object.assign({}, o, { rsi: o.rsi.slice(0, cut) }) : o;
    const all = rsiDivergenceSeries(bars.slice(0, cut), so);
    return all.find((d) => d.i === i) || null;
  }

  // What a live check at a trigger candle actually asks: not "did a pivot confirm on this exact bar" (a CHoCH / BOS trigger is
  // not itself an RSI pivot, it comes some bars after one), but "is there a divergence still fresh enough to be part of this
  // move." The most recent divergence already confirmed by bar i (its pivot's lookforward window closed on or before i), only
  // if that confirmation is within freshWithin bars of i; older than that, the divergence belongs to a move this trigger is no
  // longer part of. Slicing to i + 1 before scanning means findPivots itself only ever considers pivots already confirmed.
  function recentDivergence(bars, i, opts) {
    const o = Object.assign({}, DEFAULTS, opts);
    const cut = i + 1;
    const so = o.rsi ? Object.assign({}, o, { rsi: o.rsi.slice(0, cut) }) : o;
    const all = rsiDivergenceSeries(bars.slice(0, cut), so);
    const fresh = o.freshWithin != null ? o.freshWithin : o.maxSpacing;
    let best = null;
    for (const d of all) if (i - d.i <= fresh && (!best || d.i > best.i)) best = d;
    return best;
  }

  // The cheap form of recentDivergence, for a caller that already has the whole series precomputed once (candidates.js /
  // detector.js prepare() compute rsiDivergenceSeries once per timeframe, over the whole data set, the same way they compute
  // RSI itself once): the most recent entry of a precomputed, ascending-by-i list that is both fresh and, just as important,
  // already knowable at bar i. A divergence entry's pivot bar being <= i is not enough on its own to mean it was known at i:
  // computed once over the whole (possibly much longer) data set, a pivot near the end of that set can sit at d.i <= i while
  // its own confirmation still needed pivotLen bars that, at bar i, have not happened yet. Requiring d.i + pivotLen <= i is
  // the same rule recentDivergence enforces by truncating the bars it is given before scanning them at all; this is the exact
  // same guard, restated for a series precomputed once and reused at many query points instead of recomputed per point.
  function mostRecent(all, i, pivotLen, freshWithin) {
    for (let k = all.length - 1; k >= 0; k--) {
      const d = all[k];
      if (d.i > i) continue;
      if (d.i + pivotLen > i) continue; // known only in hindsight from here: not yet confirmable at bar i, a lookahead risk otherwise
      return i - d.i <= freshWithin ? d : null;
    }
    return null;
  }

  return { DEFAULTS, findPivots, rsiDivergenceSeries, divergenceAt, recentDivergence, mostRecent };
});
