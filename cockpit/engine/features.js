// The master dataset's features (D142, stage 0): every candle of a timeframe with what Nexus knew at its close. One pure module,
// built on the engine's own rules (market.js structure and EMA and RSI, fvg.js, order-blocks.js, sr-channels.js,
// liquidity-swings.js, concepts.js equal highs and lows, killzone-setups.js sessions, session-edge.js killzone labels): no rule
// is written a second time here, this module only reads them at each candle.
//
//   COLUMNS                              -> [{ name, what }] the columns, in order, with their meaning (the data dictionary)
//   series(bars, tf)                     -> the per timeframe series a table reads (swing, internal, EMA, RSI, the zones)
//   table(byTf, tf, opts)                -> { cols, rows: Float32Array(n * cols.length), n } the table of timeframe tf
//        byTf  { "5m": bars, "15m": bars, "1h": bars, "4h": bars, "1d": bars, "1w": bars } oldest first, the same coin
//        opts  { from, to } the candle times to keep (the warm up before `from` is read, not written)
//              { seed: { "<tf>": { day, fvgs, obs, eqs } } } D172: the zones standing at `day` from the whole history
//              (zonesOf on every candle before it, then standingAt): a zone stands until it is closed through or taken,
//              years later, so a short window cannot know the old ones. The window's own zones from `day` on are kept.
//   zonesOf(bars, tf)                    -> { fvgs, obs, eqs } the zones of a series, each { knownAt, endAt, ... }
//   standingAt(zones, day)               -> the zones known before `day` and not ended before it (endAt null from then on)
//   rollSeed(seed, bars, tf, day)        -> the seed carried to a later `day` over the candles between (ended ones out,
//                                           the new ones from these candles in)
//   Every value is known at the candle's close: a higher timeframe is read from its last candle closed by then, a zone or a
//   level from the moment it was known and until it ended. NaN where a value does not exist yet.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./fvg.js"), require("./order-blocks.js"), require("./sr-channels.js"), require("./liquidity-swings.js"), require("./concepts.js"), require("./killzone-setups.js"), require("./session-edge.js"), require("./level-ledger.js"));
  else root.NexusFeatures = factory(root.NexusMarket, root.NexusFvg, root.NexusOrderBlocks, root.NexusSR, root.NexusLiquidity, root.NexusConcepts, root.NexusKillzones, root.NexusSessionEdge, root.NexusLedger);
})(typeof self !== "undefined" ? self : this, function (M, F, OB, SR, LQ, C, K, E, LG) {
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const TF_MS = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY, "1w": 7 * DAY };
  const TFS = ["5m", "15m", "1h", "4h", "1d", "1w"];
  const SWING_LEN = 10, INTERNAL_LEN = 1;
  // the sessions and windows on the New York clock, coded
  const WINDOWS = [
    { code: 1, key: "Asia", from: 20 * 60, to: 24 * 60 }, { code: 2, key: "London", from: 2 * 60, to: 5 * 60 }, { code: 3, key: "Out1", from: 5 * 60, to: 9 * 60 + 30 },
    { code: 4, key: "NYAM", from: 9 * 60 + 30, to: 11 * 60 }, { code: 5, key: "Out2", from: 11 * 60, to: 13 * 60 + 30 }, { code: 6, key: "NYPM", from: 13 * 60 + 30, to: 16 * 60 }, { code: 7, key: "Out3", from: 16 * 60, to: 20 * 60 },
  ];
  const DURING = { nothing: 0, reversal: 1, continuation: 2, both: 3 };
  const KZ_PAIR = { London: "London|Asia", NYAM: "NYAM|London", NYPM: "NYPM|NYAM" };

  // ---- the columns
  const COLUMNS = [];
  const col = (name, what) => COLUMNS.push({ name, what });
  // the time as whole minutes since 2017-01-01 UTC: exact in 32 bits (a millisecond time is not; it lost up to a minute)
  const EPOCH = Date.UTC(2017, 0, 1);
  col("tmin", "the candle's open time as whole minutes since 2017-01-01 00:00 UTC (time = 2017-01-01 plus tmin minutes)"); col("open", "the open price"); col("high", "the high"); col("low", "the low"); col("close", "the close"); col("volume", "the volume");
  col("swTrend", "swing trend of this timeframe (Nexus, pivot length 10): 1 up, -1 down"); col("swBias", "swing bias: 1 HH and HL, -1 LH and LL, 0 mixed");
  col("swLegPos", "where the close sits in the live swing leg, 0 at the leg's start to 1 at its running extreme (premium or discount of the leg)");
  col("swLegFrom", "the live leg's start price"); col("swLegTo", "the live leg's running extreme");
  col("inState", "internal structure state (length 1): 1 bullish, -1 bearish, 0 none"); col("inEvent", "internal event on this candle: 1 bullish break, -1 bearish break, 0 none"); col("inChoch", "1 when the event is a change of character, 0 for a break of structure or none"); col("inLevel", "the level the event broke");
  col("emaFast", "the EMA of 8 closes (the Nexus fast line)"); col("emaSlow", "the EMA of 14 closes (the Nexus slow line)"); col("emaState", "EMA state: 1 close above both with the fast over the slow, -1 the mirror, 0 between");
  col("rsi", "RSI 14 (TradingView's)"); col("relVol", "volume against the mean of the 20 candles before"); col("atr", "ATR 14 (Wilder)"); col("atrPct", "ATR 14 as a percent of the close");
  for (const t of TFS) { col(`sw_${t}`, `swing bias of ${t} at the last ${t} candle closed by this close (NaN below this timeframe)`); col(`in_${t}`, `internal state of ${t} at that moment`); col(`ema_${t}`, `EMA state of ${t} at that moment`); col(`chochAge_${t}`, `candles of ${t} since its last change of character (NaN when none)`); }
  for (const nm of ["pdh", "pdl", "p4h", "p4l", "pwh", "pwl"]) { col(`${nm}Dist`, `distance to the ${nm.toUpperCase()} (previous day, previous 4H, previous week high or low) in percent of the close, positive above the close`); col(`${nm}Taken`, `1 when price traded beyond it since it stood, 0 while it stands`); }
  for (const t of ["own", "1h", "4h"]) for (const kind of ["fvg", "ob"]) for (const side of ["Above", "Below"]) { col(`${kind}${side}_${t}`, `distance in percent to the near edge of the nearest standing ${kind === "fvg" ? "FVG (the trader's definition)" : "order block (demand or supply)"} of ${t === "own" ? "this timeframe" : t} ${side.toLowerCase()} the close (NaN when none)`); col(`${kind}${side}Size_${t}`, `its height in percent`); }
  col("inZoneKind", "the close is inside a standing zone: 0 none, 1 FVG, 2 order block, 3 S/R channel (the nearest timeframe first)"); col("inZoneTf", "that zone's timeframe code: 1 own, 2 1H, 3 4H, 4 15m");
  for (const t of ["15m", "1h", "4h"]) { col(`srAbove_${t}`, `distance in percent to the nearest S/R channel edge of ${t} above the close (the trader's pine, as it stood)`); col(`srBelow_${t}`, `the same below`); col(`srInside_${t}`, `1 when the close is inside a ${t} channel`); }
  for (const t of ["15m", "1h"]) { col(`liqAbove_${t}`, `distance in percent to the nearest live Liquidity Swings level of ${t} above`); col(`liqBelow_${t}`, `the same below`); }
  for (const t of ["own", "15m", "1h"]) { col(`eqhDist_${t}`, `distance in percent to the nearest standing equal highs of ${t} above the close`); col(`eqlDist_${t}`, `the same for equal lows below`); }
  for (const s of ["asia", "london", "nyam", "nypm"]) { col(`${s}HighDist`, `distance in percent to today's ${s} session high (NaN before the session ends)`); col(`${s}HighTaken`, `1 once price traded beyond it after the session`); col(`${s}LowDist`, `the same for the low`); col(`${s}LowTaken`, `1 once taken`); }
  col("dayPos", "where the close sits in the previous day's range, 0 at its low to 1 at its high (above 1 or below 0 outside it)"); col("todayPos", "where the close sits in today's range so far (from Asia's start)");
  col("window", "the window on the New York clock: 1 Asia, 2 London, 3 after London, 4 New York AM, 5 between New York AM and PM, 6 New York PM, 7 after New York PM"); col("minIntoWindow", "minutes since the window started"); col("hourNY", "the hour on the New York clock, with minutes as a fraction"); col("weekday", "the trading day's weekday, 0 Sunday to 6 Saturday");
  col("kzBefore", "the last finished killzone today: 0 none yet, 2 London, 4 New York AM, 6 New York PM"); col("kzBeforeDid", "what it did against the session before it: 0 nothing, 1 reversal, 2 continuation, 3 both sides");
  const CI = Object.fromEntries(COLUMNS.map((c, i) => [c.name, i]));

  // ---- the per timeframe series
  function atrSeries(bars, len = 14) {
    const out = new Array(bars.length).fill(NaN); let a = null;
    for (let i = 1; i < bars.length; i++) { const tr = Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - bars[i - 1].close), Math.abs(bars[i].low - bars[i - 1].close)); a = a === null ? tr : (a * (len - 1) + tr) / len; if (i >= len) out[i] = a; }
    return out;
  }
  function relVolSeries(bars) {
    const out = new Array(bars.length).fill(NaN); let s = 0;
    for (let i = 0; i < bars.length; i++) { if (i >= 20) { const m = s / 20; out[i] = m > 0 ? (bars[i].volume || 0) / m : NaN; s -= bars[i - 20].volume || 0; } s += bars[i].volume || 0; }
    return out;
  }
  function series(bars, tf) {
    const ms = TF_MS[tf];
    const swing = M.swingStructureSeries(bars, SWING_LEN), internal = M.internalStructureSeries(bars, INTERNAL_LEN), ema = M.emaChannelSeries(bars, 14, 8), rsi = M.rsiSeries(bars, 14);
    // the live leg at each candle: the last confirmed pivot's price to the running extreme (as swingStructureSeries.live at a cut)
    const legFrom = new Array(bars.length).fill(NaN), legTo = new Array(bars.length).fill(NaN);
    { let lastHi = null, lastLo = null, runHi = -Infinity, runLo = Infinity, k = 0, trend = null; const labels = swing.labels;
      for (let i = 0; i < bars.length; i++) {
        while (k < labels.length && labels[k].confirmedAt <= i) { const l = labels[k++]; if (/^(HH|LH|High)$/.test(l.text)) { lastHi = l.price; runLo = Infinity; } else { lastLo = l.price; runHi = -Infinity; } }
        if (swing[i].trend !== trend) { trend = swing[i].trend; if (trend === 1) runHi = -Infinity; else runLo = Infinity; }
        if (trend === 1) { runHi = Math.max(runHi, bars[i].high); if (lastLo != null) { legFrom[i] = lastLo; legTo[i] = runHi; } }
        else { runLo = Math.min(runLo, bars[i].low); if (lastHi != null) { legFrom[i] = lastHi; legTo[i] = runLo; } }
      } }
    // the last change of character's index, per candle
    const chochAt = new Array(bars.length).fill(-1);
    for (let i = 0, last = -1; i < bars.length; i++) { if (internal[i].isChoch) last = i; chochAt[i] = last; }
    const { fvgs, obs, eqs } = zonesOf(bars, tf);
    return { bars, tf, ms, swing, internal, ema, rsi, atr: atrSeries(bars), relVol: relVolSeries(bars), legFrom, legTo, chochAt, fvgs, obs, eqs };
  }
  // the zones of a series: FVGs and order blocks until their first touch (D183, B3, rule 4: a low reaching a demand zone's top, a
  // high reaching a supply zone's bottom; here on the series' own candles, the table reads it on the 5m candles), equal highs and
  // lows until a wick takes them
  const zoneEnd = (L, z) => (z.dir === 1 ? L.touch(z.hi, false, z.knownAt) : L.touch(z.lo, true, z.knownAt));
  function zonesOf(bars, tf) {
    const ms = TF_MS[tf], L = LG.ledger(bars);
    const fvgs = F.fvgs(bars, ms).map((z) => ({ dir: z.dir, lo: z.lo, hi: z.hi, knownAt: z.knownAt })), obs = OB.annotate(OB.findOrderBlocks(bars, ms), bars, ms).map((z) => ({ dir: z.dir, lo: z.lo, hi: z.hi, knownAt: z.formedTime }));
    for (const z of fvgs.concat(obs)) z.endAt = zoneEnd(L, z);
    // D183 (B7): an equal high or low ends at its first touch (here on the series' own candles, the table reads it on the 5m)
    const eqs = C.events(bars, tf, ["equal"]).map((e) => { const high = e.kind === "eqh", lv = e.level2; return { high, level: lv, knownAt: e.knownAt, endAt: L.touch(lv, high, e.knownAt) }; });
    return { fvgs, obs, eqs };
  }
  // D172: the zones standing at `day` (known before it, not ended before it), their end left open: the candles from `day` on end them
  function standingAt(z, day) {
    // a zone that ended at the day itself (an FVG closed through by the candle that closes at midnight) does not stand at it: the
    // table's sweep drops a zone at its end (endAt <= t), and the candles from the day on cannot end it again (LTC 2026-09-27)
    const keep = (list) => list.filter((x) => x.knownAt < day && (x.endAt == null || x.endAt > day)).map((x) => ({ ...x, endAt: null }));
    // D183: a zone touched first in the day's first candle (its end the day itself) is untouched before the day: it stands
    const keepZ = (list) => list.filter((x) => x.knownAt < day && (x.endAt == null || x.endAt >= day)).map((x) => ({ ...x, endAt: null }));
    return { day, fvgs: keepZ(z.fvgs), obs: keepZ(z.obs), eqs: keepZ(z.eqs) };
  }
  // the end of a seeded zone on the candles from its day on, by the same rules as zonesOf: an FVG or an order block at its first
  // touch (D183, that candle's open time), an equal high or low when a wick takes it (at that candle's open time)
  function endSeeded(seed, bars, ms) {
    const j = firstAtOrAfter(bars, seed.day);
    const closeEnd = (z) => { for (let k = j; k < bars.length; k++) { const b = bars[k]; if (z.dir === 1 ? b.low <= z.hi : b.high >= z.lo) return b.time; } return null; };
    const wickEnd = (e) => { for (let k = j; k < bars.length; k++) if (e.high ? bars[k].high >= e.level : bars[k].low <= e.level) return bars[k].time; return null; }; // D183: a touch
    return { fvgs: seed.fvgs.map((z) => ({ ...z, endAt: closeEnd(z) })), obs: seed.obs.map((z) => ({ ...z, endAt: closeEnd(z) })), eqs: seed.eqs.map((e) => ({ ...e, endAt: wickEnd(e) })) };
  }
  // the zones of a window with the seed in place of the ones the window knew before the seed's day
  function seeded(own, seed, bars, ms) {
    const old = endSeeded(seed, bars, ms), fresh = (list) => list.filter((x) => x.knownAt >= seed.day);
    return { fvgs: old.fvgs.concat(fresh(own.fvgs)), obs: old.obs.concat(fresh(own.obs)), eqs: old.eqs.concat(fresh(own.eqs)) };
  }
  // the seed carried from its day to a later one over the window's candles: what stood and was not ended, and what the window
  // knew between the two days and did not end before the later one
  function rollSeed(seed, bars, tf, day) {
    if (!seed || day <= seed.day) return seed;
    const ms = TF_MS[tf], z = seeded(zonesOf(bars, tf), seed, bars, ms);
    return standingAt(z, day);
  }
  const firstAtOrAfter = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };

  // a sweep over the zones of one series: the standing ones at a time t (known by t, not ended by t), nearest above and below a
  // price, moving forward in time only. touchEnd (D183): an end that is a first touch, the zone standing at t while its touch is
  // at t or later (the candle opening at t has not touched it yet)
  function standing(list, touchEnd = false) {
    const byStart = list.slice().sort((a, z) => a.knownAt - z.knownAt);
    const gone = touchEnd ? (z, t) => z.endAt != null && z.endAt < t : (z, t) => z.endAt != null && z.endAt <= t;
    let k = 0, active = [];
    return (t) => {
      while (k < byStart.length && byStart[k].knownAt <= t) active.push(byStart[k++]);
      if (active.some((z) => gone(z, t))) active = active.filter((z) => !gone(z, t));
      return active;
    };
  }
  const pct = (p, close) => ((p - close) / close) * 100;
  function nearest(active, close, sideOf) {
    let above = null, below = null;
    for (const z of active) {
      const lo = z.lo != null ? z.lo : z.level, hi = z.hi != null ? z.hi : z.level;
      if (lo > close) { if (!above || lo < above.lo) above = { lo, hi }; }
      else if (hi < close) { if (!below || hi > below.hi) below = { lo, hi }; }
    }
    return { above, below };
  }
  // the S/R channels and the Liquidity Swings levels of a timeframe as they stood at a candle, worked out at that candle exactly
  // (the pines' loopback moves every bar; a cache per block of candles read channels up to nine candles stale, the cut test caught
  // it); the last answers kept for the lower timeframes that read the same candle several times
  function pinesAt(s) {
    const cache = { sr: new Map(), lq: new Map() };
    const memo = (m, k, f) => { if (!m.has(k)) { if (m.size > 8) m.clear(); m.set(k, f()); } return m.get(k); };
    return {
      sr: (k) => memo(cache.sr, k, () => (k < 40 ? [] : SR.srChannels(s.bars.slice(Math.max(0, k - 330), k + 1)))),
      lq: (k) => memo(cache.lq, k, () => (k < 60 ? [] : LQ.liquiditySwings(s.bars.slice(Math.max(0, k - 400), k + 1)).levels.filter((l) => l.live).map((l) => ({ level: l.y, high: l.high, born: l.t1 + (LQ.SETTINGS.length + 1) * s.ms })))),
    };
  }
  // the last candle of a series closed by t, moving forward only
  function closedPointer(s) { let k = -1; return (t) => { while (k + 1 < s.bars.length && s.bars[k + 1].time + s.ms <= t) k++; return k; }; }

  // the killzone labels of each trading day (session-edge's rules): what London, New York AM and New York PM did
  function killzoneDays(byTf, S) {
    const b5 = byTf["5m"], boxes = K.sessionBoxes(b5);
    const frame = (s) => ({ bars: s.bars, ms: s.ms, swing: s.swing, internal: s.internal, ema: s.ema });
    const ctx = { b5, boxes, dayHL: K.dayLevels(b5), f5: frame(S["5m"]), f15: frame(S["15m"]), f1h: frame(S["1h"]), f4h: frame(S["4h"]), f1d: frame(S["1d"]), eq: [], minutes: null, fvg: [], touch: LG.multi({}, b5) };
    const out = new Map();
    for (const d of E.days(ctx)) {
      const o = { day: d.day, boxes: d };
      for (const [kz, pk] of Object.entries(KZ_PAIR)) { const p = E.PAIRS.find((q) => q.key === pk), r = d[kz] && d[p.ref] ? E.label(ctx, d, p, null, { trades: false }) : null; o[kz] = r ? { end: d[kz].end, did: DURING[r.during] } : null; }
      out.set(d.day, o);
    }
    return { days: out, boxes, tradingDay: E.tradingDay };
  }

  // ---- the table of one timeframe
  function table(byTf, tf, opts = {}) {
    const S = {}; for (const t of TFS) if (byTf[t] && byTf[t].length) S[t] = series(byTf[t], t);
    // D172: the zones standing before the window, from the whole history
    if (opts.seed) for (const t of Object.keys(opts.seed)) if (S[t] && opts.seed[t]) Object.assign(S[t], seeded(S[t], opts.seed[t], S[t].bars, S[t].ms));
    // D183 (B3): the level ledger. Every zone's first touch read on the 5m candles where they reach (level-ledger.js multi), the S/R
    // channels and the Liquidity Swings levels used on their first touch too
    const tb = (t) => S[t] && S[t].bars;
    const touch = LG.multi({ "15m": tb("15m"), "1h": tb("1h"), "4h": tb("4h") }, tb("5m"));
    for (const t of ["5m", "15m", "1h", "4h"]) if (S[t]) for (const z of S[t].fvgs.concat(S[t].obs)) z.endAt = z.dir === 1 ? touch(t, z.hi, false, z.knownAt) : touch(t, z.lo, true, z.knownAt);
    for (const t of ["5m", "15m", "1h"]) if (S[t]) for (const e of S[t].eqs) e.endAt = touch(t, e.level, e.high, e.knownAt); // D183 (B7)
    const srMemo = {}, srTouch = new Map();
    const srList = (t, k) => { const m = srMemo[t] || (srMemo[t] = new Map()); if (!m.has(k)) m.set(k, k < 40 ? [] : SR.srChannels(S[t].bars.slice(Math.max(0, k - 330), k + 1)).map((c) => ({ lo: c.bottom, hi: c.top }))); return m.get(k); };
    const srAlive = (t, k, c, at) => { const key = `${t}|${k}|${c.lo}|${c.hi}`; if (!srTouch.has(key)) srTouch.set(key, LG.channelTouch(c, k, S[t].bars, S[t].ms, (j) => srList(t, j), touch, t, tb("5m"))); const x = srTouch.get(key); return x == null || x >= at; };
    const s = S[tf], bars = s.bars, ms = s.ms, nC = COLUMNS.length;
    const from = opts.from == null ? -Infinity : opts.from, to = opts.to == null ? Infinity : opts.to;
    const keep = []; for (let i = 0; i < bars.length; i++) if (bars[i].time >= from && bars[i].time < to) keep.push(i);
    const rows = new Float32Array(keep.length * nC).fill(NaN);
    const own = tf, ptr = {}, pines = {}, zoneFvg = {}, zoneOb = {}, eqOf = {}, inFvg = {}, inOb = {};
    for (const t of Object.keys(S)) { ptr[t] = closedPointer(S[t]); pines[t] = pinesAt(S[t]); zoneFvg[t] = standing(S[t].fvgs, true); zoneOb[t] = standing(S[t].obs, true); inFvg[t] = standing(S[t].fvgs, true); inOb[t] = standing(S[t].obs, true); eqOf[t] = standing(S[t].eqs, true); }
    const kzd = S["5m"] ? killzoneDays(byTf, S) : null;
    const days = K.dayLevels(bars.length && S["5m"] ? S["5m"].bars : bars);
    const dayAt = closedPointer({ bars: days.map((d) => ({ time: d.day })), ms: DAY });
    const sessBoxes = kzd ? kzd.boxes : [], boxPtr = (() => { let k = 0; return (t) => { while (k < sessBoxes.length && sessBoxes[k].end <= t) k++; return k; }; })();
    const weekOf = (t) => Math.floor((t - 4 * DAY) / (7 * DAY)); // weeks from Monday 00:00 UTC
    let r = 0;
    for (const i of keep) {
      const b = bars[i], T = b.time + ms, close = b.close, o = r * nC;
      const set = (name, v) => { rows[o + CI[name]] = v == null || Number.isNaN(v) ? NaN : v; };
      set("tmin", (b.time - EPOCH) / MIN); set("open", b.open); set("high", b.high); set("low", b.low); set("close", close); set("volume", b.volume || 0);
      set("swTrend", s.swing[i].trend); set("swBias", s.swing[i].bias);
      const lf = s.legFrom[i], lt = s.legTo[i];
      if (!Number.isNaN(lf) && lt !== lf) { set("swLegPos", (close - Math.min(lf, lt)) / Math.abs(lt - lf)); set("swLegFrom", lf); set("swLegTo", lt); }
      const st = s.internal[i];
      set("inState", st.state); set("inEvent", st.event ? st.dir : 0); set("inChoch", st.event && st.isChoch ? 1 : 0); set("inLevel", st.event ? st.level : NaN);
      set("emaFast", s.ema[i].fast); set("emaSlow", s.ema[i].slow); set("emaState", s.ema[i].state);
      set("rsi", s.rsi[i] == null ? NaN : s.rsi[i]); set("relVol", s.relVol[i]); set("atr", s.atr[i]); set("atrPct", (100 * s.atr[i]) / close);
      // the higher timeframes at this close (this timeframe itself included, at its own candle)
      for (const t of TFS) {
        if (!S[t] || TF_MS[t] < ms) continue;
        const k = t === tf ? i : ptr[t](T);
        if (k < 0) continue;
        set(`sw_${t}`, S[t].swing[k].bias); set(`in_${t}`, S[t].internal[k].state); set(`ema_${t}`, S[t].ema[k].state);
        const ca = S[t].chochAt[k]; if (ca >= 0) set(`chochAge_${t}`, k - ca);
      }
      // the previous day, 4H and week levels, standing or taken
      const b5 = S["5m"] ? S["5m"].bars : bars, j5 = firstAtOrAfter(b5, T);
      // D183 (B5, rule 1): a wick that reaches the level takes it
      const taken = (p, sinceT, high) => { const x = touch("5m", p, high, sinceT); return x != null && x < T ? 1 : 0; }; // the ledger's state at T
      // a level's state and its distance: D183 (B2, rule 5): a dead level is not there, its distance absent (its Taken column says
      // it is taken: a state a condition may read, never a level it may measure to)
      const level = (dist, tk, p, since, high) => { const x = taken(p, since, high); set(tk, x); set(dist, x ? NaN : pct(p, close)); };
      // the previous UTC day: dayAt(todayStart) is the last day closed by today's start, yesterday (D183, B6: it read days[... - 1],
      // the day before yesterday)
      const todayStart = T - (T % DAY), pd = days[dayAt(todayStart)];
      if (pd && pd.day < todayStart) { level("pdhDist", "pdhTaken", pd.high, pd.day + DAY, true); level("pdlDist", "pdlTaken", pd.low, pd.day + DAY, false); set("dayPos", (close - pd.low) / (pd.high - pd.low || NaN)); }
      if (S["4h"]) { const k4 = ptr["4h"](T); if (k4 >= 0) { const c4 = S["4h"].bars[k4], since = c4.time + 4 * HOUR; level("p4hDist", "p4hTaken", c4.high, since, true); level("p4lDist", "p4lTaken", c4.low, since, false); } }
      if (S["1w"]) { const kw = ptr["1w"](T); if (kw >= 0) { const cw = S["1w"].bars[kw], since = cw.time + 7 * DAY; level("pwhDist", "pwhTaken", cw.high, since, true); level("pwlDist", "pwlTaken", cw.low, since, false); } }
      // the zones: own, 1H, 4H
      let inKind = 0, inTf = 0;
      for (const [t, code] of [[own, 1], ["1h", 2], ["4h", 3]]) {
        if (!S[t] || (t !== own && TF_MS[t] < ms)) continue;
        const tag = t === own ? "own" : t;
        for (const [kind, sweep, sweepIn, kcode] of [["fvg", zoneFvg[t], inFvg[t], 1], ["ob", zoneOb[t], inOb[t], 2]]) {
          const act = sweep(T), nz = nearest(act, close);
          if (nz.above) { set(`${kind}Above_${tag}`, pct(nz.above.lo, close)); set(`${kind}AboveSize_${tag}`, pct(nz.above.hi, nz.above.lo)); }
          if (nz.below) { set(`${kind}Below_${tag}`, pct(nz.below.hi, close)); set(`${kind}BelowSize_${tag}`, pct(nz.below.hi, nz.below.lo)); }
          // inside a zone: one untouched before this candle (its touch now is its first, D183)
          if (!inKind && sweepIn(T - ms).some((z) => z.knownAt <= T && z.lo <= close && close <= z.hi)) { inKind = kcode; inTf = code; }
        }
      }
      // the S/R channels of 15m, 1H, 4H and the Liquidity Swings of 15m and 1H, as they stood
      for (const t of ["15m", "1h", "4h"]) {
        if (!S[t] || TF_MS[t] < ms) continue;
        const k = t === tf ? i : ptr[t](T); if (k < 0) continue;
        const chans = srList(t, k); let above = null, below = null, inside = 0;
        // inside a channel is the chart's state; a channel above or below counts while untouched (D183, B3)
        for (const c of chans) { if (c.lo <= close && close <= c.hi) inside = 1; else if (!srAlive(t, k, c, T)) continue; else if (c.lo > close) above = above == null ? c.lo : Math.min(above, c.lo); else below = below == null ? c.hi : Math.max(below, c.hi); }
        if (above != null) set(`srAbove_${t}`, pct(above, close)); if (below != null) set(`srBelow_${t}`, pct(below, close)); set(`srInside_${t}`, inside);
        if (inside && !inKind) { inKind = 3; inTf = t === "15m" ? 4 : t === "1h" ? 2 : 3; }
        if (t !== "4h") { const nz = nearest(pines[t].lq(k).filter((l) => { const x = touch(t, l.level, l.high, l.born); return x == null || x >= T; }), close); if (nz.above) set(`liqAbove_${t}`, pct(nz.above.lo, close)); if (nz.below) set(`liqBelow_${t}`, pct(nz.below.hi, close)); }
      }
      set("inZoneKind", inKind); set("inZoneTf", inTf);
      for (const [t, tag] of [[own, "own"], ["15m", "15m"], ["1h", "1h"]]) {
        if (!S[t] || (t !== own && TF_MS[t] < ms)) continue;
        const act = eqOf[t](T), nz = nearest(act.filter((e) => e.high && e.level > close), close), nl = nearest(act.filter((e) => !e.high && e.level < close), close);
        if (nz.above) set(`eqhDist_${tag}`, pct(nz.above.lo, close)); if (nl.below) set(`eqlDist_${tag}`, pct(nl.below.hi, close));
      }
      // the sessions and windows on the New York clock
      const nyMin = K.nyMin(b.time), w = WINDOWS.find((x) => nyMin >= x.from && nyMin < x.to) || WINDOWS[0];
      set("window", w.code); set("minIntoWindow", nyMin >= w.from ? nyMin - w.from : nyMin + 1440 - w.from); set("hourNY", nyMin / 60);
      const tday = kzd ? kzd.tradingDay(b.time) : Math.floor(b.time / DAY), dayRec = kzd ? kzd.days.get(tday) : null;
      set("weekday", new Date(tday * DAY).getUTCDay());
      if (dayRec) {
        let before = 0, did = NaN;
        for (const [kz, code] of [["London", 2], ["NYAM", 4], ["NYPM", 6]]) { const x = dayRec[kz]; if (x && x.end <= T) { before = code; did = x.did; } }
        set("kzBefore", before); set("kzBeforeDid", did);
        // today's session ranges once each session ended, taken or standing
        for (const [kz, tag] of [["Asia", "asia"], ["London", "london"], ["NYAM", "nyam"], ["NYPM", "nypm"]]) {
          const x = dayRec.boxes[kz]; if (!x || x.end > T) continue;
          level(`${tag}HighDist`, `${tag}HighTaken`, x.high, x.end, true); level(`${tag}LowDist`, `${tag}LowTaken`, x.low, x.end, false);
        }
        const asia = dayRec.boxes.Asia;
        if (asia && asia.start <= b.time) { let hi = -Infinity, lo = Infinity; for (let q = firstAtOrAfter(b5, asia.start); q < j5; q++) { hi = Math.max(hi, b5[q].high); lo = Math.min(lo, b5[q].low); } if (hi > lo) set("todayPos", (close - lo) / (hi - lo)); }
      }
      r++;
    }
    return { cols: COLUMNS.map((c) => c.name), rows, n: keep.length, tf };
  }

  // one row as an object (tests, probes)
  const rowOf = (t, r) => { const o = Object.fromEntries(t.cols.map((c, k) => [c, t.rows[r * t.cols.length + k]])); o.time = EPOCH + o.tmin * MIN; return o; };

  return { COLUMNS, TFS, TF_MS, WINDOWS, EPOCH, series, table, rowOf, zonesOf, standingAt, rollSeed };
});
