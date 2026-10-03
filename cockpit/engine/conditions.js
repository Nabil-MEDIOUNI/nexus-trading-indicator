// The features of the killzone lab as named conditions (docs/cockpit.md 0.9, D36, plan 8.4): every Nexus feature, and the
// measurable ideas of the narrative-trading transcript, each a yes or no about a candidate at its moment. Pure: a condition reads
// only the state (what was known by then, engine/strategy-run.js) and the candidate. The backtest records every condition on every
// trade, so "strategy alone" and "strategy with the feature" are compared on the same trades, each comparison counted.
//
//   CONDITIONS[name] = { label, group, test(state, candidate) -> true | false | null (cannot say) }
//   evaluate(state, candidate) -> { name: true | false | null }
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./rsi-divergence.js"), require("./sr-channels.js"), require("./liquidity-swings.js"));
  else root.NexusConditions = factory(root.NexusMarket, root.NexusRsiDivergence, root.NexusSR, root.NexusLiquidity);
})(typeof self !== "undefined" ? self : this, function (E, DV, SR, LQ) {
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const TF_MS = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY, "1w": 7 * DAY };
  const last = (s, tf, n) => { const { list, n: m } = s.bars(tf); return list.slice(Math.max(0, m - n), m); };
  const body = (c) => Math.abs(c.close - c.open);
  const mean = (l) => (l.length ? l.reduce((a, x) => a + x, 0) / l.length : null);

  // the last 1H impulse leg in the trade's direction and the pullback after it, from the 1H swing points
  function legAndPullback(s, side) {
    const sw = s.recent("1h", (e) => e.kind === "swing", s.t - 30 * DAY, 4);
    const top = sw.find((e) => e.side === (side === 1 ? "high" : "low")), bottom = top && sw.find((e) => e.drawnAt < top.drawnAt && e.side === (side === 1 ? "low" : "high"));
    if (!top || !bottom) return null;
    const bars = last(s, "1h", 24 * 30), leg = bars.filter((c) => c.time >= bottom.drawnAt && c.time <= top.drawnAt), back = bars.filter((c) => c.time > top.drawnAt);
    return leg.length && back.length ? { leg, back } : null;
  }

  const CONDITIONS = {
    bias4h: { label: "4H swing bias with the trade", group: "structure", test: (s, c) => s.bias("4h") === c.side },
    biasD: { label: "Daily swing bias with the trade", group: "structure", test: (s, c) => s.bias("1d") === c.side },
    biasW: { label: "Weekly swing bias with the trade (top-down)", group: "structure", test: (s, c) => s.bias("1w") === c.side },
    internal1h: { label: "1H internal structure with the trade", group: "structure", test: (s, c) => s.internal("1h") === c.side },
    internal4h: { label: "4H internal structure with the trade", group: "structure", test: (s, c) => s.internal("4h") === c.side },
    table: { label: "Nexus table aligned: 4H, 1H, 15m swing with the trade", group: "structure", test: (s, c) => ["4h", "1h", "15m"].every((tf) => s.bias(tf) === c.side) },
    ema15: { label: "15m EMA channel with the trade", group: "ema", test: (s, c) => s.ema("15m") === c.side },
    ema1h: { label: "1H EMA channel with the trade", group: "ema", test: (s, c) => s.ema("1h") === c.side },
    emaNotAgainst1h: { label: "1H EMA channel not against the trade", group: "ema", test: (s, c) => s.ema("1h") !== -c.side },
    firstHour: { label: "entry in the killzone's first hour", group: "time", test: (s) => { const k = s.killzone; let t = s.t - 1, n = 0; while (E.sessionOf(t - n * 5 * MIN) === k && n < 40) n++; return n <= 12; } },
    asiaTaken: { label: "the last Asia session level on the trade's side was already taken (Asia high for a long)", group: "sessions", test: (s, c) => {
      const asia = s.recent("5m", (e) => e.kind === "session" && e.key === "Asia", s.t - 2 * DAY, 1)[0];
      if (!asia) return null;
      return s.recent("5m", (e) => e.kind === "taken" && e.key === "Asia" && e.sessionStart === asia.drawnAt && e.side === (c.side === 1 ? "high" : "low"), asia.knownAt).length > 0;
    } },
    pdSide: { label: "entry on the trade's side of the previous day's middle (above it for a long)", group: "levels", test: (s, c) => { const d = s.candle("1d"); return d ? (c.entry - (d.high + d.low) / 2) * c.side > 0 : null; } },
    liquidityAtSetup: { label: "equal lows (long) or highs (short) rest near the setup's extreme (transcript: liquidity at the zone)", group: "liquidity", test: (s, c) => {
      const atr = s.atr("1h"); if (!atr) return null;
      const kind = c.side === 1 ? "eql" : "eqh";
      return ["15m", "1h"].some((tf) => s.recent(tf, (e) => e.kind === kind && Math.abs(e.level2 - c.stop) <= atr, s.t - 3 * DAY).length > 0);
    } },
    imbalanceFilled: { label: "every 1H FVG between the entry and the stop side was filled (transcript: imbalance as a magnet)", group: "fvg", test: (s, c) => {
      const bars = last(s, "1h", 240);
      const open = s.recent("1h", (e) => e.kind === "fvg" && (c.side === 1 ? e.hi < c.entry : e.lo > c.entry), s.t - 10 * DAY).filter((z) => !bars.some((b) => b.time >= z.knownAt && (c.side === 1 ? b.low <= z.lo : b.high >= z.hi)));
      return open.length === 0;
    } },
    impulseStronger: { label: "the 1H impulse candles are at least 1.5 times the pullback's (transcript: who is in control)", group: "momentum", test: (s, c) => { const lp = legAndPullback(s, c.side); return lp ? mean(lp.leg.map(body)) >= 1.5 * mean(lp.back.map(body)) : null; } },
    rsiDivergence: { label: "a 15m RSI regular divergence with the trade in the last 3 hours", group: "rsi", test: (s, c) => {
      const bars = last(s, "15m", 200); if (bars.length < 60) return null;
      const dv = DV.divergences(bars, E.rsiSeries(bars, 14), TF_MS["15m"]);
      return dv.some((d) => d.kind === (c.side === 1 ? "bull" : "bear") && d.knownAt <= s.t && d.knownAt > s.t - 3 * HOUR);
    } },
    rsiRoom: { label: "15m RSI not stretched against the entry (below 70 for a long, above 30 for a short)", group: "rsi", test: (s, c) => {
      const bars = last(s, "15m", 100), r = E.rsiSeries(bars, 14), v = r[r.length - 1];
      return v === null || v === undefined ? null : c.side === 1 ? v < 70 : v > 30;
    } },
    volumeSpike: { label: "the trigger candle's volume at least 1.5 times the 20 before it", group: "volume", test: (s, c) => {
      const b = last(s, c.trigTf, 21); if (b.length < 21 || b.some((x) => !Number.isFinite(x.volume))) return null;
      return b[20].volume >= 1.5 * mean(b.slice(0, 20).map((x) => x.volume));
    } },
    srClear: { label: "no 1H S/R channel between the entry and the target", group: "sr", test: (s, c) => {
      const bars = last(s, "1h", 400); if (bars.length < 300) return null;
      const ch = SR.srChannels(bars);
      return !ch.some((x) => (c.side === 1 ? x.bottom > c.entry && x.bottom < c.target : x.top < c.entry && x.top > c.target));
    } },
    liqSwingTaken: { label: "a 1H Liquidity Swings level on the stop side, near the stop, was taken (closed through)", group: "liquidity", test: (s, c) => {
      const bars = last(s, "1h", 300), atr = s.atr("1h"); if (bars.length < 60 || !atr) return null;
      const lq = LQ.liquiditySwings(bars), color = c.side === 1 ? LQ.SETTINGS.btm : LQ.SETTINGS.top;
      return (lq.levels || []).some((l) => l.color === color && l.dashed && Math.abs(l.y - c.stop) <= atr);
    } },
    zones2plus: { label: "two or more D15 zones touched (strategy C)", group: "zones", test: (s, c) => (c.zonesTouched ? c.zonesTouched >= 2 : null) },
  };

  function evaluate(s, c) {
    const out = {};
    for (const [k, d] of Object.entries(CONDITIONS)) { try { out[k] = d.test(s, c); } catch (e) { out[k] = null; } }
    return out;
  }
  return { CONDITIONS, evaluate };
});
