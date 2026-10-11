// What a timeframe's chart draws (D111): the one copy of the rules that pick which FVGs, Liquidity Swings levels and S/R channels
// the chart shows. The chart (web/nexus-chart.js) draws from it and the entry read (engine/entry-state.js) reads from it, so
// nothing is told to Claude or the checklist that the chart does not draw (found 2026-10-11: the read put price inside a Daily
// FVG the Daily chart no longer drew). tests/drawn.test.js holds it on every timeframe. Pure.
//
//   FVG                      the chart's FVG settings' defaults (web/indicators.js has the same numbers, the test checks it)
//   fvgShown(bars, tfMs, { now, price, perSide, settings }) -> the gaps the chart draws: valid (not closed through), not come
//                            back into (fresh), at least minAtr ATRs tall, the nearest to price per direction, the forming one
//                            included (the chart fades it; a reader skips it)
//   liquidityShown(bars, opts) -> the Liquidity Swings levels the timeframe's own chart draws ({ y, t1, t2, live, ... })
//   srShown(bars, opts)      -> the S/R channels the timeframe's own chart draws ({ top, bottom, ... })
//   aroundPrice(list, lo, hi, p) -> on a lower chart, the higher timeframe's nearest one below price (or holding it) and above
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./fvg.js"), require("./liquidity-swings.js"), require("./sr-channels.js"));
  else root.NexusDrawn = factory(root.NexusFvg, root.NexusLiquidity, root.NexusSR);
})(typeof self !== "undefined" ? self : this, function (F, L, SR) {
  const FVG = Object.freeze({ strongMult: 1.3, lookback: 20, minGapPct: 0.1, fresh: true, minAtr: 0.25, perSide: 1, htfPerSide: 1 });

  function fvgShown(bars, tfMs, o = {}) {
    const s = Object.assign({}, FVG, o.settings || {});
    const opt = { strongMult: s.strongMult || FVG.strongMult, lookback: s.lookback || FVG.lookback, minGapPct: (s.minGapPct == null ? FVG.minGapPct : s.minGapPct) / 100, now: o.now };
    const perSide = o.perSide || s.perSide || FVG.perSide;
    return F.active(F.fvgs(bars, tfMs, opt), perSide, o.price == null ? null : o.price, { fresh: s.fresh !== false, minAtr: s.minAtr == null ? FVG.minAtr : s.minAtr });
  }
  const liquidityShown = (bars, opts) => L.liquiditySwings(bars, opts).levels;
  const srShown = (bars, opts) => SR.srChannels(bars, opts);
  function aroundPrice(list, lo, hi, p) {
    let below = null, above = null;
    for (const x of list) {
      if (lo(x) <= p) { if (!below || hi(x) > hi(below)) below = x; }
      else if (!above || lo(x) < lo(above)) above = x;
    }
    return [below, above].filter(Boolean);
  }
  return { FVG, fvgShown, liquidityShown, srShown, aroundPrice };
});
