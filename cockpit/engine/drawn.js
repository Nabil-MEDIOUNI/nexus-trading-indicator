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
//   sweptAt(level, bars, tfMs, lower, upTo) -> D133: when price first traded beyond a Liquidity Swings level after its swing: the
//                                wicks of the timeframe's own candles closed by upTo, then the lower candles (`lower`, any
//                                timeframe under it) after them; null while untouched
//   touchedAfter(gap, lower, from, upTo) -> D133: the first lower candle from `from` to upTo that came back into a gap
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./fvg.js"), require("./liquidity-swings.js"), require("./sr-channels.js"));
  else root.NexusDrawn = factory(root.NexusFvg, root.NexusLiquidity, root.NexusSR);
})(typeof self !== "undefined" ? self : this, function (F, L, SR) {
  const FVG = Object.freeze({ strongMult: 1.3, lookback: 20, minGapPct: 0.1, fresh: true, minAtr: 0.25, perSide: 1, htfPerSide: 1 });

  function fvgShown(bars, tfMs, o = {}) {
    const s = Object.assign({}, FVG, o.settings || {});
    const opt = { strongMult: s.strongMult || FVG.strongMult, lookback: s.lookback || FVG.lookback, minGapPct: (s.minGapPct == null ? FVG.minGapPct : s.minGapPct) / 100, now: o.now };
    const perSide = o.perSide || s.perSide || FVG.perSide;
    const list = F.fvgs(bars, tfMs, opt);
    // D133: o.lower, the candles under this timeframe (the chart's own on a lower chart, the minutes in the entry read): a return
    // into a gap they show counts before the gap's own candle closes, ahead of the nearest per side being picked
    if (o.lower) for (const z of list) if (!z.forming && z.firstTouchAt === null) { const t = touchedAfter(z, o.lower, z.knownAt, o.now == null ? Infinity : o.now); if (t !== null) z.firstTouchAt = t; }
    return F.active(list, perSide, o.price == null ? null : o.price, { fresh: s.fresh !== false, minAtr: s.minAtr == null ? FVG.minAtr : s.minAtr });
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
  // D133 (the trader, 2026-10-16: "why liq (4h) is shown in smaller timeframes ... when it was already swept, where candles
  // touched it"): the pine crosses a level only by a close of its own timeframe, so a 4H line runs on through every wick under
  // it; the liquidity is taken at the first price beyond it. A wick to the tick takes nothing (as a session level, D114).
  const beyond = (high, y, b) => (high ? b.high > y : b.low < y);
  function sweptAt(level, bars, tfMs, lower, upTo = Infinity) {
    const from = level.t1 + tfMs; // the swing candle itself never goes beyond its own extreme
    let rest = from; // the lower candles are read from the start of the last candle read: it may still be forming (the chart's
    // last higher timeframe candle is, its high and low from before the newest lower candle)
    for (const b of bars || []) {
      if (b.time < from) continue;
      if (b.time + tfMs > upTo) break; // a candle still forming at upTo: its minutes say it
      if (beyond(level.high, level.y, b)) {
        // the minute inside that candle when the lower candles hold it
        const m = (lower || []).find((x) => x.time >= b.time && x.time < b.time + tfMs && beyond(level.high, level.y, x));
        return m ? m.time : b.time;
      }
      rest = b.time;
    }
    const m = (lower || []).find((x) => x.time >= rest && x.time < upTo && beyond(level.high, level.y, x));
    return m ? m.time : null;
  }
  function touchedAfter(gap, lower, from, upTo = Infinity) {
    const m = (lower || []).find((x) => x.time >= from && x.time < upTo && (gap.dir === 1 ? x.low <= gap.hi : x.high >= gap.lo));
    return m ? m.time : null;
  }
  return { FVG, fvgShown, liquidityShown, srShown, aroundPrice, sweptAt, touchedAfter };
});
