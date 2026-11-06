// Every indicator on every timeframe at a moment (D103): what Claude and the system read at a trade's entry, independent of
// what the chart happened to draw. For each timeframe it takes the candles that closed at or before the moment (never one
// that closes after it), runs the same ports the chart runs (structure, EMA, RSI and its divergence, the trader's FVG,
// Liquidity Swings, S/R channels; all parity-tested against TradingView) and states what each says at that moment.
// Pure: no I/O. The tool cockpit/tools/entry-state.js feeds it from the history.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./nexus-overlay.js"), require("./drawn.js"), require("./rsi-divergence.js"));
  else root.NexusEntryState = factory(root.NexusMarket, root.NexusOverlay, root.NexusDrawn, root.NexusRsiDivergence);
})(typeof self !== "undefined" ? self : this, function (M, O, D, DV) {
  const MIN = 60000;
  const TFS = [["1m", 1], ["5m", 5], ["15m", 15], ["1h", 60], ["4h", 240], ["1d", 1440], ["1w", 10080]];
  const r6 = (x) => (x == null || !Number.isFinite(x) ? null : Number(x.toPrecision(8)));
  const dir = (s) => (s > 0 ? "up" : s < 0 ? "down" : "mixed");

  // one timeframe: bars [{time, open, high, low, close, volume}] in time order, ms its candle length, at the moment
  // minutes (D133): the 1m candles up to the moment, read for what happened inside the candle still forming (a sweep, a return
  // into a gap) that the closed candles cannot know yet
  function frame(barsAll, ms, at, price, minutes) {
    const bars = barsAll.filter((b) => b.time + ms <= at); // closed by the moment: nothing after it is read
    if (bars.length < 30) return null;
    const n = bars.length, last = bars[n - 1], close = price == null ? last.close : price;
    const st = O.SETTINGS, swingLen = ms < 60 * MIN ? st.lowerLen : st.swingLen;
    // structure: the swing bias and its last two pivots, the internal state and its last break
    const sw = M.swingStructureSeries(bars, swingLen), labels = (sw.labels || []).filter((x) => x.confirmedAt < n).slice(-2);
    const it = M.internalStructureSeries(bars, st.cbLength);
    let lastBreak = null;
    for (let i = n - 1; i >= 0 && !lastBreak; i--) if (it[i] && it[i].event) lastBreak = { kind: it[i].isChoch ? "CHoCH" : "BOS", dir: dir(it[i].dir), level: r6(it[i].level), candle: bars[i].time, at: bars[i].time + ms }; // candle: its open, as the line of moments names a candle
    // EMA channel and RSI with its last divergence
    const em = M.emaChannelSeries(bars, st.emaSlow, st.emaFast)[n - 1];
    const rsi = M.rsiSeries(bars, 14), divs = DV.divergences(bars, rsi, ms).filter((d) => d.knownAt <= at);
    const dv = divs[divs.length - 1];
    // the trader's FVG as this timeframe's chart draws it (D111, engine/drawn.js): complete by the moment, not closed through, not
    // come back into, tall enough, the nearest per direction; nothing the chart does not draw
    const formingFrom = last.time + ms, early = (minutes || []).filter((m) => m.time < at);
    // D133: the minutes of the candle still forming say a return into a gap its close has not shown yet
    const gaps = D.fvgShown(bars, ms, { now: at, price: close, lower: ms > MIN ? early.filter((m) => m.time >= formingFrom) : null }).filter((z) => !z.forming && z.knownAt <= at);
    const near = (list, above) => list.filter((z) => (above ? z.lo > close : z.hi < close)).sort((a, b) => (above ? a.lo - b.lo : b.hi - a.hi))[0] || null;
    const inside = gaps.filter((z) => z.lo <= close && close <= z.hi).sort((a, b) => b.knownAt - a.knownAt)[0] || null;
    const gap = (z) => (z ? { dir: z.dir > 0 ? "bullish" : "bearish", lo: r6(z.lo), hi: r6(z.hi), from: z.t1, known: z.knownAt, touched: z.firstTouchAt !== null } : null);
    // Liquidity Swings: the levels still live (not traded through), the nearest above and below
    // D133: a level price traded beyond is swept (its liquidity taken), though the pine's line runs on until a close; said apart
    const ls = D.liquidityShown(bars).filter((x) => x.live).map((x) => Object.assign({}, x, { sweptAt: D.sweptAt(x, bars, ms, early, at) }));
    const lv = (above) => ls.filter((x) => x.sweptAt === null && (above ? x.y > close : x.y < close)).sort((a, b) => (above ? a.y - b.y : b.y - a.y))[0] || null;
    const level = (x) => (x ? { price: r6(x.y), since: x.t1, side: x.high ? "high" : "low" } : null);
    const swept = ls.filter((x) => x.sweptAt !== null).map((x) => Object.assign(level(x), { sweptAt: x.sweptAt }));
    // S/R channels (the last 290 candles, as the indicator): the one price stands in, the nearest above and below
    const ch = D.srShown(bars.slice(-600));
    const chIn = ch.find((c) => c.bottom <= close && close <= c.top) || null;
    const chUp = ch.filter((c) => c.bottom > close).sort((a, b) => a.bottom - b.bottom)[0] || null;
    const chDn = ch.filter((c) => c.top < close).sort((a, b) => b.top - a.top)[0] || null;
    const zone = (c) => (c ? { top: r6(c.top), bottom: r6(c.bottom) } : null);
    // volume: the last candle against the 20 before it, and the last swing leg against the one before it (D98: a description)
    const v20 = bars.slice(-21, -1).reduce((s, b) => s + (b.volume || 0), 0) / 20;
    const legs = [];
    const all = (sw.labels || []).filter((x) => x.confirmedAt < n);
    for (let k = Math.max(1, all.length - 2); k < all.length; k++) {
      const a = all[k - 1], z = all[k]; let v = 0, c = 0;
      for (let i = a.idx + 1; i <= z.idx; i++) { v += bars[i].volume || 0; c++; }
      if (c) legs.push({ dir: z.price > a.price ? "up" : "down", perCandle: v / c });
    }
    return {
      closedTo: last.time + ms,
      swing: { bias: dir(sw[n - 1].bias), last: labels.map((x) => ({ label: x.text, price: r6(x.price), at: bars[x.idx].time })) },
      internal: { state: dir(it[n - 1].state), lastBreak },
      ema: { state: dir(em.state), fast: r6(em.fast), slow: r6(em.slow) },
      rsi: { value: rsi[n - 1] == null ? null : Math.round(rsi[n - 1] * 10) / 10, divergence: dv ? { kind: dv.kind === "bull" ? "bullish" : "bearish", known: dv.knownAt } : null },
      fvg: { inside: gap(inside), above: gap(near(gaps, true)), below: gap(near(gaps, false)) },
      liquidity: { above: level(lv(true)), below: level(lv(false)), swept },
      sr: { inside: zone(chIn), above: zone(chUp), below: zone(chDn) },
      volume: { lastVsAverage: v20 > 0 ? Math.round(((last.volume || 0) / v20) * 100) / 100 : null, legs: legs.length === 2 ? { last: legs[1].dir, ratio: legs[0].perCandle > 0 ? Math.round((legs[1].perCandle / legs[0].perCandle) * 100) / 100 : null } : null },
    };
  }

  // byTf: { "1m": bars, "5m": bars, ... } (any subset); at: the moment (ms); price: the entry price (where "above" and "below" are read from)
  function stateAt(byTf, at, price) {
    const out = {};
    // D133: the finest candles held for every stretch (the minutes of the last day, then 5m, 15m and 1H before them): a sweep or
    // a return into a gap is timed by them, the hour at worst (a Daily liquidity swept at 17:54 was said at the Daily's open)
    const fine = [];
    let until = Infinity;
    for (const tf of ["1m", "5m", "15m", "1h"]) {
      const xs = byTf[tf] || [];
      if (!xs.length) continue;
      for (const b of xs) if (b.time < until) fine.push(b);
      until = Math.min(until, xs[0].time);
    }
    fine.sort((a, z) => a.time - z.time);
    for (const [tf, mins] of TFS) if (byTf[tf]) { const f = frame(byTf[tf], mins * MIN, at, price, fine); if (f) out[tf] = f; }
    return out;
  }

  return { stateAt, frame, TFS };
});
