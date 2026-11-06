// The top down table (docs/catalogue.json rows of kind top_down, rules.md 2026-10-31 16:30 points 14 and 15, 2026-11-01 15:40
// point 1, 2026-11-03 23:09 step (e)). For one set and one coin it reads the 1m candles (read only, the bad prints cut, the
// exchange's silences as holes), the 5m, 15m, 1H, 4H and Daily candles of the history (rebuilt from the cut minutes where a bad
// print was cut, as lturn.js reads its CHoCH candles) and writes one row per trigger event:
//   the triggers  CHoCH5m, BOS5m, CHoCH15m, BOS15m, CHoCH1m, BOS1m and CHoCH4h: an internal structure break (engine/market.js
//                 internalStructureSeries, pivots of 1, as the liquidity turn reads its CHoCH) on the closed candle of that
//                 timeframe, a CHoCH when it changes the state, a BOS when it does not. SWB1h and SWB4h: the swing break of that
//                 timeframe (swingStructureSeries length 10, its trend flips at the candle's close, the master table's swTrend,
//                 rules.md 2026-10-31 17:30 point 7). The trade goes the way of the break
//   the window    the one of the ten windows (events.js) that holds the trigger candle's last minute. Every row is also a row
//                 of the cell "any"
//   the bias      the Cockpit's Daily, 4H and 1H swing bias (swingStructureSeries length 10, its bias, as the master table's
//                 sw_1d, sw_4h, sw_1h) at the last candle of each closed by the signal, read on the history's candles as they
//                 are (as the master table reads them): bias_1D, bias_4H and bias_1H each 1 with the trade, -1 against, 0
//                 mixed, NaN unknown. biasRel 1 when all three are with the trade (the catalogue's "with"), -1 when all three
//                 are against it ("against"), 0 otherwise (in neither cell), NaN when one is unknown
//   the leg       from the extreme against the trade to the best price for it, on the trigger's own candles: a CHoCH or BOS
//                 from the extreme between the broken pivot's candle and the trigger candle, a swing break from the swing point
//                 its flip confirms. g6aT and g6bT the fib extensions 0.236 and 0.618 beyond it
//   entries       close: a market at the next 1m open. half: a limit at the leg's 0.5. fvg: a limit at the near edge of the
//                 FVG of the trigger's timeframe the leg left (engine/fvg.js, the definition idea I06b reads: middle candle
//                 inside the leg, known and untouched at the signal), the nearest to the close. ema: a limit at the near edge of
//                 the EMA channel of the trigger's timeframe (emaChannelSeries 14 and 8) at the trigger candle. zone: a limit at
//                 the near edge of the nearest zone standing on the trade's protective side at the signal: an FVG the chart
//                 draws (15m, 1H, 4H, Daily, the 0.25 ATR floor) or an S/R channel the pine draws (15m, 1H, 4H), each used at its
//                 first 1m touch through engine/level-ledger.js (order blocks are not built, rules.md 2026-11-03 23:49)
//   stops         P3 and P4 one tick past the last 5m and 15m swing point the chart draws, P1h past the last 1H swing point
//                 (rules.md 16:30 point 15), P2 past the far side of the 15 minutes before the signal. Never rounded
//   the wait      a limit lives to the window's close plus 60 minutes and is cancelled when its target trades first or a 1m
//                 close passes its stop (touches.js playOne, the rule of the level geometry)
// Every price is in ticks from the trigger candle's close (refPrice), every time in minutes since 2017-01-01 UTC. Each block holds
// touches.js FIELDS and limT, sig, ranR, g4T (the next untouched level, the events' levels, when read) and g5T (the nearest
// liquidity, the master 5m row, when read). resolve gives every target from a block (G3 is not read here: no box, why 11).
// Nothing in a row reads a candle that closes after the signal, the play of a block aside.
// Run:
//   node cockpit/research/autopsy/09_concepts/02_common/topdown.js <set> <coin>
// Writes <E.OUT_ROOT>/<set>/topdown-<coin>.f32 (Float32, n rows times cols) and topdown-<coin>.json (the columns, the counts
// per trigger and reason, the runtime, the commit, the fingerprint). The history is opened read only.
"use strict";
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const E = require("./events.js");
const X = require("./touches.js");
const LT = require("./lturn.js");
const CL = require("./clean.js");
const M = require("../../../../engine/market.js");
const FVG = require("../../../../engine/fvg.js");
const DR = require("../../../../engine/drawn.js");
const SR = require("../../../../engine/sr-channels.js");
const LG = require("../../../../engine/level-ledger.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, H4 = 4 * HOUR, DAY = 24 * HOUR;
const EPOCH = X.EPOCH;
const TF_MS = { "1m": MIN, "5m": M5, "15m": M15, "1h": HOUR, "4h": H4, "1d": DAY };
const SWING_LEN = 10;
// the catalogue's triggers (codes td_triggers, then td_added), coded from 1 in this order
const TRIGGERS = [
  { code: "CHoCH5m", tf: "5m", kind: "choch" }, { code: "BOS5m", tf: "5m", kind: "bos" }, { code: "CHoCH15m", tf: "15m", kind: "choch" },
  { code: "BOS15m", tf: "15m", kind: "bos" }, { code: "SWB1h", tf: "1h", kind: "swb" }, { code: "SWB4h", tf: "4h", kind: "swb" },
  { code: "CHoCH1m", tf: "1m", kind: "choch" }, { code: "BOS1m", tf: "1m", kind: "bos" }, { code: "CHoCH4h", tf: "4h", kind: "choch" },
];
const KIND = { choch: 1, bos: 2, swb: 3 };
const ENTRIES = ["close", "half", "fvg", "ema", "zone"];
const STOPS = ["P3", "P4", "P1h", "P2"];
const BF = X.FIELDS.concat(["limT", "sig", "ranR", "g4T", "g5T"]);
const TARGETS = X.TARGETS;
const RMULT = { G1: 1.5, "G2_1.2": 1.2, G2_2: 2, "G2_2.5": 2.5, G2_3: 3 };
const WINDOW_NAME = LT.CATALOGUE_WINDOW_ALL;
// the zones of the entry zone: the FVG levels and the S/R channels the chart draws (lturn_levels.js KINDS)
const ZONE_TFS = { FVG: ["15m", "1h", "4h", "1d"], SR: ["15m", "1h", "4h"] };
const SETCODE = { learning: 1, validation: 2, exam: 3, discovery: 4, confirmation: 5 };

const ROW_WHY = {
  0: "the Daily, 4H and 1H swing bias known",
  1: "a swing bias unknown (no closed candle or no swing yet on the Daily, 4H or 1H)",
};
const WHY = {
  0: "a trade",
  6: "a limit at or beyond the signal's close on the trade's side",
  7: "a limit not filled before its wait ended (ranR says how far price ran meanwhile)",
  8: "a limit cancelled, a 1m close passed the stop before the fill",
  9: "no stop (no swing point to put it past)",
  10: "a limit cancelled, the target was reached before the fill",
  11: "a price target missing, against the trade or under 1.2R",
  12: "unresolved within 30 days of candles",
  13: "no 1m candle after the signal",
  14: "the stop on the wrong side of the entry",
  15: "unknown: an exchange silence came before the trade was decided (rules.md 2026-10-31 13:30)",
  20: "half: no leg before the trigger",
  21: "fvg: the leg left no FVG of the trigger's timeframe standing at the signal",
  22: "ema: no EMA channel at the trigger candle",
  23: "zone: no FVG or S/R channel standing on the trade's protective side at the signal",
};

// ---- the columns
const FACTS = ["coin", "set", "day", "w", "trigger", "tf", "kind", "side", "refPrice", "tick", "tSig", "tWinOpen", "tWinClose", "minIntoWindow", "rowWhy",
  "brokenT", "cOpenT", "cHighT", "cLowT", "cCloseT", "tOrigin", "originT", "legEndT", "legFvgs", "emaState", "bias_1D", "bias_4H", "bias_1H", "biasRel", "g3T", "g6aT", "g6bT"];
const COLS = FACTS.slice();
const BLOCKS = [];
for (const en of ENTRIES) for (const st of STOPS) {
  BLOCKS.push({ key: `${en}_${st}`, en, st, base: COLS.length });
  for (const f of BF) COLS.push(`${en}_${st}_${f}`);
}
const CI = Object.fromEntries(COLS.map((c, i) => [c, i]));
const NC = COLS.length;
const BASE = Object.fromEntries(BLOCKS.map((b) => [b.key, b.base]));

const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
// the index of the last candle of length ms closed at or before T, -1 when none
const lastClosed = (bars, ms, T) => at(bars, T - ms + 1) - 1;
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const tmin = (t) => (t - EPOCH) / MIN;

// ---- the context
// o: { coin, set, from, to (ms), c (touches.js minutesOf, its silences on c.silences), b5, b15, b1h, b4h, b1d (the history's
// candles oldest first), events (events.js events, optional: the levels of G4), tab5 (a slim master 5m table, optional: G5),
// tick, triggers (the codes built, every one when left out), zoneTfs ({ FVG, SR } the zone timeframes, ZONE_TFS when left out) }
function contextOf(o) {
  const levels = [], byId = new Map();
  for (const e of o.events || []) if (e.kind === "level") { const lv = { id: e.id, name: e.name, levelKind: e.levelKind, price: e.price, side: e.side, born: e.born, expire: e.expire, touch: null }; levels.push(lv); byId.set(lv.id, lv); }
  for (const e of o.events || []) if (e.kind === "touch") { const lv = byId.get(e.level); if (lv) lv.touch = e.tTouch; }
  const windows = E.windowsBetween(o.from - 3 * DAY, o.to + 3 * DAY).sort((a, b) => a.open - b.open);
  return { coin: o.coin, set: o.set, from: o.from, to: o.to, c: o.c, b5: o.b5, b15: o.b15, b1h: o.b1h || [], b4h: o.b4h || [], b1d: o.b1d || [], tab5: o.tab5 || null,
    levels, windows, tick: o.tick || X.tickOf(o.c, o.from), triggers: o.triggers || TRIGGERS.map((t) => t.code), zoneTfs: o.zoneTfs || ZONE_TFS };
}

// the bad print cut (touches.js cleanContext: the 1m, 5m and 15m), the 1H, 4H and Daily candles rebuilt where a print was cut (as
// lturn.js chochBars), the swing points of the stops, the swing bias series, the level ledger of the zones. Once per context
function prepare(ctx) {
  if (ctx.prepared) return ctx;
  ctx.prepared = true;
  // the history's candles as they are: the bias (as the master table reads them), the zones (as lturn_levels.js reads them)
  ctx.raw = { "5m": ctx.b5, "15m": ctx.b15, "1h": ctx.b1h, "4h": ctx.b4h, "1d": ctx.b1d };
  X.cleanContext(ctx);
  const cuts = ctx.badPrintCuts || [], c = ctx.c, mins = [];
  if (cuts.length) for (let i = 0; i < c.n; i++) mins.push({ time: c.time[i], high: c.high[i], low: c.low[i] });
  ctx.bars = { "5m": ctx.b5, "15m": ctx.b15 };
  for (const tf of ["1h", "4h", "1d"]) ctx.bars[tf] = CL.rebar(ctx.raw[tf], TF_MS[tf], mins, cuts);
  Object.defineProperty(ctx.bars, "1m", { enumerable: true, configurable: true, get() { const b = LT.minuteBars(ctx.c); Object.defineProperty(ctx.bars, "1m", { value: b, enumerable: true }); return b; } });
  ctx.horizon = c.n ? c.time[c.n - 1] + MIN : -Infinity;
  ctx.sw = { "5m": X.swingPointsOf(ctx.b5), "15m": X.swingPointsOf(ctx.b15), "1h": X.swingPointsOf(ctx.bars["1h"]) };
  ctx.bias = {};
  for (const tf of ["1d", "4h", "1h"]) ctx.bias[tf] = M.swingStructureSeries(ctx.raw[tf], SWING_LEN);
  ctx.levels.sort((a, b) => a.born - b.born || (a.id < b.id ? -1 : 1));
  ctx.levelBorn = ctx.levels.map((l) => l.born);
  ctx.minutes = (a, z) => { const out = []; for (let i = c.idx(a); i < c.n && c.time[i] < z; i++) out.push({ time: c.time[i], high: c.high[i], low: c.low[i] }); return out; };
  const own = {};
  for (const tf of ["15m", "1h", "4h", "1d"]) if (ctx.raw[tf] && ctx.raw[tf].length) own[tf] = ctx.raw[tf];
  ctx.touch = LG.multi(own, ctx.b5, ctx.minutes);
  ctx.series = {};
  return ctx;
}

// the structure of one timeframe on the candles the triggers read (rebuilt from the cut minutes): its internal and swing
// series, its EMA channel and its FVGs (fvg.js defaults, the definition I06b reads), each made once
function series(ctx, tf) {
  if (ctx.series[tf]) return ctx.series[tf];
  const bars = ctx.bars[tf], ms = TF_MS[tf], S = { tf, bars, ms };
  S.it = M.internalStructureSeries(bars, 1);
  Object.defineProperty(S, "sw", { configurable: true, get() { const v = M.swingStructureSeries(bars, SWING_LEN); Object.defineProperty(S, "sw", { value: v }); return v; } });
  Object.defineProperty(S, "ema", { configurable: true, get() { const v = M.emaChannelSeries(bars, 14, 8); Object.defineProperty(S, "ema", { value: v }); return v; } });
  Object.defineProperty(S, "fvgs", { configurable: true, get() { const v = FVG.fvgs(bars, ms); Object.defineProperty(S, "fvgs", { value: v }); return v; } });
  // the internal events by direction: their candle indexes and closes, oldest first
  const ev = { 1: [], [-1]: [] }, ch = { 1: [], [-1]: [] };
  for (let i = 0; i < bars.length; i++) if (S.it[i] && S.it[i].event) { ev[S.it[i].dir].push(i); if (S.it[i].isChoch) ch[S.it[i].dir].push(i); }
  const index = (list) => ({ i: Int32Array.from(list), close: Float64Array.from(list.map((i) => bars[i].time + ms)) });
  S.ev = { 1: index(ev[1]), [-1]: index(ev[-1]) };
  S.ch = { 1: index(ch[1]), [-1]: index(ch[-1]) };
  ctx.series[tf] = S;
  return S;
}
// the first entry of an index { i, close } whose close is after `after`, -1 when none
function firstAfter(idx, after) {
  const cl = idx.close;
  let lo = 0, hi = cl.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (cl[m] <= after) lo = m + 1; else hi = m; }
  return lo < cl.length ? lo : -1;
}

// ---- the leg: from the extreme against the trade over the candles a to i to the best price for the trade after it, up to i
function legOf(bars, a, i, dir) {
  if (a == null || a < 0 || a > i) return null;
  let o = a;
  for (let k = a; k <= i; k++) if (dir === 1 ? bars[k].low < bars[o].low : bars[k].high > bars[o].high) o = k;
  let e = o;
  for (let k = o; k <= i; k++) if (dir === 1 ? bars[k].high > bars[e].high : bars[k].low < bars[e].low) e = k;
  return { oi: o, ei: e, origin: dir === 1 ? bars[o].low : bars[o].high, end: dir === 1 ? bars[e].high : bars[e].low, tOrigin: bars[o].time };
}
// the FVGs of a series in the direction dir whose middle candle lies in [tStart, tEnd], known by T and not touched or closed
// through by T, the nearest to the trade first (the highest top of a bullish gap)
function legFvgsOf(S, tStart, tEnd, dir, T) {
  const list = S.fvgs, out = [];
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].tImpulse < tStart) lo = m + 1; else hi = m; }
  for (let k = lo; k < list.length && list[k].tImpulse <= tEnd; k++) {
    const z = list[k];
    if (z.dir !== dir || z.knownAt > T) continue;
    if (z.firstTouchAt != null && z.firstTouchAt <= T) continue;
    if (z.closedThroughAt != null && z.closedThroughAt <= T) continue;
    out.push(z);
  }
  return out.sort((a, b) => (dir === 1 ? b.hi - a.hi : a.lo - b.lo));
}

// ---- the trigger events of one trigger: { i (the candle on its timeframe), dir, at (the signal: the candle's close), bar,
// broken (the price the close broke), a (the first candle of the leg's search) }, oldest first, the signal in [from, to) and
// closed by the horizon
function eventsOf(ctx, trig) {
  const S = series(ctx, trig.tf), bars = S.bars, ms = S.ms, out = [];
  const keep = (i) => { const t = bars[i].time + ms; return t >= ctx.from && t < ctx.to && t <= ctx.horizon; };
  if (trig.kind === "swb") {
    const sw = S.sw, conf = new Map();
    for (const l of sw.labels) conf.set(l.confirmedAt, l);
    for (let i = SWING_LEN; i < bars.length; i++) {
      if (sw[i].trend === sw[i - 1].trend || !keep(i)) continue;
      const dir = sw[i].trend, l = conf.get(i);
      let broken = dir === 1 ? -Infinity : Infinity;
      for (let k = i - SWING_LEN + 1; k < i; k++) broken = dir === 1 ? Math.max(broken, bars[k].high) : Math.min(broken, bars[k].low);
      out.push({ i, dir, at: bars[i].time + ms, bar: bars[i], broken, a: l ? l.idx : null });
    }
    return out;
  }
  const idx = [];
  for (const d of [1, -1]) { const x = trig.kind === "choch" ? S.ch[d] : S.ev[d]; for (const i of x.i) if (trig.kind === "choch" || !S.it[i].isChoch) idx.push(i); }
  idx.sort((a, b) => a - b);
  for (const i of idx) if (keep(i)) out.push({ i, dir: S.it[i].dir, at: bars[i].time + ms, bar: bars[i], broken: S.it[i].level, a: S.it[i].pivotIdx });
  return out;
}

// the window holding the moment t's last minute (open < t <= close), null when none
function windowAt(ctx, t) {
  const L = ctx.windows;
  let lo = 0, hi = L.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].open < t) lo = m + 1; else hi = m; }
  return lo > 0 && t <= L[lo - 1].close ? L[lo - 1] : null;
}

// the swing bias of the Daily, 4H and 1H at T (the last candle of each closed by T, the history's candles): raw values 1, -1,
// 0, NaN when none
function swingBiasAt(ctx, T) {
  const out = {};
  for (const [k, tf] of [["1D", "1d"], ["4H", "4h"], ["1H", "1h"]]) { const j = lastClosed(ctx.raw[tf], TF_MS[tf], T); out[k] = j >= 0 ? ctx.bias[tf][j].bias : NaN; }
  return out;
}
// relative to the trade: 1 with, -1 against, 0 mixed, NaN unknown, and the three together
function biasRelOf(raw, dir) {
  const rel = (v) => (Number.isNaN(v) ? NaN : v === 0 ? 0 : Math.sign(v) * dir);
  const b = { bias_1D: rel(raw["1D"]), bias_4H: rel(raw["4H"]), bias_1H: rel(raw["1H"]) }, v = Object.values(b);
  b.biasRel = v.some(Number.isNaN) ? NaN : v.every((x) => x === 1) ? 1 : v.every((x) => x === -1) ? -1 : 0;
  return b;
}

// ---- the zones: the FVGs the chart draws and the S/R channels the pine draws, each { kind, tf, side (1 above price, supply,
// -1 below, demand), lo, hi, near (the edge price meets first), far, born, until (no longer drawn from then), touch (its first
// 1m touch through the level ledger, null when none) }
function fvgZones(ctx, tf) {
  // the chart's FVG settings and its 0.25 ATR floor (lturn_levels.js fvgs)
  const bars = ctx.raw[tf], ms = TF_MS[tf], S0 = DR.FVG, opt = { strongMult: S0.strongMult, lookback: S0.lookback, minGapPct: S0.minGapPct / 100 }, out = [];
  if (!bars || bars.length < 3) return out;
  for (const z of FVG.fvgs(bars, ms, opt)) {
    if (S0.minAtr > 0 && z.atr != null && z.hi - z.lo < S0.minAtr * z.atr) continue;
    const side = z.dir === -1 ? 1 : -1, near = side === 1 ? z.lo : z.hi, far = side === 1 ? z.hi : z.lo;
    out.push({ kind: "FVG", tf, side, lo: z.lo, hi: z.hi, near, far, born: z.knownAt, until: z.closedThroughAt == null ? Infinity : z.closedThroughAt, touch: ctx.touch(tf, near, side === 1, z.knownAt) });
  }
  return out;
}
// the S/R channels the pine draws on one timeframe, from the candle k0 on, each with both edges and the span it is drawn. Copied
// from 02_common/lturn_levels.js channels (not exported, it keeps the near edge only), with the edges, the side and the end of
// the drawing added
function channelZones(ctx, tf, k0) {
  const bars = ctx.raw[tf], ms = TF_MS[tf], lists = new Map(), out = [];
  if (!bars || !bars.length) return out;
  const chansAt = (k) => { if (!lists.has(k)) lists.set(k, k < 40 ? [] : SR.srChannels(bars.slice(Math.max(0, k - 330), k + 1)).map((c) => ({ lo: c.bottom, hi: c.top }))); return lists.get(k); };
  const drawn = (k, c) => chansAt(k).some((q) => q.lo === c.lo && q.hi === c.hi);
  const start = Math.max(1, k0);
  for (let k = start; k < bars.length; k++) {
    for (const c of chansAt(k)) {
      if (k > start && drawn(k - 1, c)) continue;
      const x = LG.channelTake(c, k, bars, ms, chansAt, ctx.touch, tf, ctx.b5);
      if (!x) continue;
      let k2 = k + 1;
      while (k2 < bars.length && drawn(k2, c)) k2++;
      // the take counts while the pine still draws the channel: at the last candle closed by the take
      let t = x.t;
      if (t != null) { const kk = at(bars, t - ms + 1) - 1; if (kk < k || !drawn(kk, c)) t = null; }
      out.push({ kind: "SR", tf, side: x.high ? 1 : -1, lo: c.lo, hi: c.hi, near: x.price, far: x.high ? c.hi : c.lo, born: x.born, until: k2 < bars.length ? bars[k2].time + ms : Infinity, touch: t });
    }
  }
  return out;
}
// every zone of the context's zone timeframes, oldest born first, with a day index for the zones standing at a moment
function zonesOf(ctx) {
  if (ctx.zones) return ctx.zones;
  const since = ctx.from - 2 * DAY, list = [];
  for (const tf of ctx.zoneTfs.FVG || []) list.push(...fvgZones(ctx, tf));
  for (const tf of ctx.zoneTfs.SR || []) list.push(...channelZones(ctx, tf, at(ctx.raw[tf] || [], since - TF_MS[tf])));
  ctx.zones = indexZones(ctx, list);
  return ctx.zones;
}
function indexZones(ctx, list) {
  list.sort((a, b) => a.born - b.born || a.near - b.near);
  const buckets = new Map(), cap = ctx.horizon + DAY;
  for (const z of list) {
    const end = Math.min(z.until, z.touch == null ? Infinity : z.touch + 1, cap);
    for (let d = Math.floor(z.born / DAY); d <= Math.floor(end / DAY); d++) { let b = buckets.get(d); if (!b) buckets.set(d, (b = [])); b.push(z); }
  }
  return { list, buckets };
}
// a zone standing at T: born by T, still drawn, not touched before T
const standing = (z, T) => z.born <= T && T < z.until && (z.touch == null || z.touch >= T);
// the nearest zone standing at T on the protective side of price for a trade in the direction dir (a demand zone below price for
// a long), its near edge strictly past price. null when none
function nearestZone(zs, T, price, dir) {
  let best = null, bestD = Infinity;
  for (const z of zs.buckets.get(Math.floor(T / DAY)) || []) {
    if (z.side !== -dir || !standing(z, T)) continue;
    const d = dir * (price - z.near);
    if (d > 0 && d < bestD) { bestD = d; best = z; }
  }
  return best;
}

// ---- one play: the block in stored units. o: { dir, sigAt, close (the signal's close), limit (NaN for a market), stop,
// expiry (ms: the limit no longer fills from then), L (the reference price), why (a reason known before the play, or 0) }
function playBlock(ctx, o) {
  const c = ctx.c, tick = ctx.tick, TK = (p) => (p - o.L) / tick, dir = o.dir, limit = o.limit, stop = o.stop, isLimit = !Number.isNaN(limit);
  let b;
  if (o.why) b = X.newBlock(o.why);
  else if (Number.isNaN(stop)) b = X.newBlock(9);
  else if (isLimit && dir * (limit - o.close) >= 0) b = X.newBlock(6);
  else if (isLimit && dir * (limit - stop) <= 0) b = X.newBlock(14);
  else b = X.playOne(c, { dir, sigAt: o.sigAt, delay: 0, limit, stop, winClose: o.expiry - HOUR, tick, level: o.L });
  if (b.why) b.stopT = Number.isNaN(stop) ? NaN : TK(stop);
  b.limT = TK(limit); b.sig = tmin(o.sigAt); b.ranR = NaN;
  if (b.why === 7) {
    const i0 = c.idx(o.sigAt), i1 = Math.min(c.n, c.idx(o.expiry));
    const best = i1 > i0 ? X.range(dir === 1 ? c.hiT : c.loT, i0, i1) : NaN;
    b.ranR = (dir * (best - limit)) / Math.abs(limit - stop);
  }
  b.g4T = TK(X.nearestLevel(ctx, o.sigAt, dir, isLimit ? limit : o.close));
  b.g5T = ctx.tab5 ? TK(X.nearestLiquidity(ctx.tab5, X.lastRow(ctx.tab5, M5, o.sigAt), dir)) : NaN;
  return b;
}

// the stops at a signal: one tick past the last 5m, 15m and 1H swing point the chart draws against the trade, confirmed by the
// signal, and past the far side of the 15 minutes before it
function stopsAt(ctx, sigAt, dir) {
  const c = ctx.c, tick = ctx.tick, st = {};
  const swing = (tf) => { const bars = ctx.bars[tf], j = lastClosed(bars, TF_MS[tf], sigAt); return j >= 0 ? (dir === 1 ? ctx.sw[tf].lastLow[j] : ctx.sw[tf].lastHigh[j]) : NaN; };
  st.P3 = swing("5m") - dir * tick;
  st.P4 = swing("15m") - dir * tick;
  st.P1h = swing("1h") - dir * tick;
  const ia = c.idx(sigAt - 15 * MIN), iz = c.idx(sigAt);
  st.P2 = (iz > ia ? X.range(dir === 1 ? c.loT : c.hiT, ia, iz) : NaN) - dir * tick;
  for (const k of Object.keys(st)) st[k] = X.cleanPrice(st[k]);
  return st;
}

// ---- one row
function rowOf(ctx, trig, ev, out, off, counts) {
  const S = series(ctx, trig.tf), dir = ev.dir, bar = ev.bar, sigAt = ev.at, L = bar.close, tick = ctx.tick;
  const TK = (p) => (p - L) / tick, set = (name, v) => { out[off + CI[name]] = v; };
  for (let k = 0; k < NC; k++) out[off + k] = NaN;
  const W = windowAt(ctx, sigAt);
  set("coin", E.COINS.indexOf(ctx.coin)); set("set", SETCODE[ctx.set] || 0); set("w", W ? W.w : 0);
  if (W) { set("day", (Date.parse(W.day + "T00:00:00Z") - EPOCH) / DAY); set("tWinOpen", tmin(W.open)); set("tWinClose", tmin(W.close)); set("minIntoWindow", (sigAt - W.open) / MIN); }
  set("trigger", TRIGGERS.indexOf(trig) + 1); set("tf", S.ms / MIN); set("kind", KIND[trig.kind]); set("side", dir); set("refPrice", L); set("tick", tick); set("tSig", tmin(sigAt));
  set("brokenT", TK(ev.broken)); set("cOpenT", TK(bar.open)); set("cHighT", TK(bar.high)); set("cLowT", TK(bar.low)); set("cCloseT", TK(bar.close));
  const bias = biasRelOf(swingBiasAt(ctx, sigAt), dir);
  for (const k of ["bias_1D", "bias_4H", "bias_1H", "biasRel"]) set(k, bias[k]);
  const rowWhy = Number.isNaN(bias.biasRel) ? 1 : 0;
  set("rowWhy", rowWhy); counts.rowWhy[rowWhy] = (counts.rowWhy[rowWhy] || 0) + 1;
  const em = S.ema[ev.i];
  set("emaState", em ? (em.state === 0 ? 0 : em.state * dir) : NaN);
  // the leg, its FVGs, the fib extensions
  const leg = legOf(S.bars, ev.a, ev.i, dir);
  let fvgs = [];
  if (leg) {
    set("tOrigin", tmin(leg.tOrigin)); set("originT", TK(leg.origin)); set("legEndT", TK(leg.end));
    const len = Math.abs(leg.end - leg.origin);
    set("g6aT", TK(leg.end + dir * 0.236 * len)); set("g6bT", TK(leg.end + dir * 0.618 * len));
    fvgs = legFvgsOf(S, leg.tOrigin, bar.time, dir, sigAt);
  }
  set("legFvgs", fvgs.length);
  // the entries: a limit price or NaN (the market), or the reason there is none
  const lim = { close: { limit: NaN, why: 0 } };
  lim.half = leg ? { limit: X.snapTo((leg.origin + leg.end) / 2, tick), why: 0 } : { limit: NaN, why: 20 };
  lim.fvg = fvgs.length ? { limit: dir === 1 ? fvgs[0].hi : fvgs[0].lo, why: 0 } : { limit: NaN, why: 21 };
  lim.ema = em && Number.isFinite(em.fast) && Number.isFinite(em.slow) ? { limit: X.snapTo(dir === 1 ? Math.max(em.fast, em.slow) : Math.min(em.fast, em.slow), tick), why: 0 } : { limit: NaN, why: 22 };
  const z = nearestZone(zonesOf(ctx), sigAt, L, dir);
  lim.zone = z ? { limit: z.near, why: 0 } : { limit: NaN, why: 23 };
  const stops = stopsAt(ctx, sigAt, dir), expiry = (W ? W.close : sigAt) + HOUR;
  for (const { en, st, base } of BLOCKS) {
    const b = playBlock(ctx, { dir, sigAt, close: L, limit: lim[en].limit, stop: stops[st], expiry, L, why: lim[en].why });
    for (let q = 0; q < BF.length; q++) out[off + base + q] = b[BF[q]];
    const key = `${en}_${st}`;
    if (!counts.why[key]) counts.why[key] = {};
    counts.why[key][b.why] = (counts.why[key][b.why] || 0) + 1;
  }
}

// the whole table of a coin. Returns { rows (Float32Array, or null with sink), n, cols, counts }. With sink(rows), the rows are
// handed to it in blocks of CHUNK rows, oldest first within each trigger, the triggers in their order
const CHUNK = 4096;
function build(ctx, sink) {
  prepare(ctx);
  const trigs = TRIGGERS.filter((t) => ctx.triggers.includes(t.code)), all = trigs.map((t) => [t, eventsOf(ctx, t)]);
  const n = all.reduce((s, [, evs]) => s + evs.length, 0);
  const counts = { rows: n, byTrigger: Object.fromEntries(all.map(([t, evs]) => [t.code, evs.length])), rowWhy: {}, why: {} };
  if (!sink) {
    const rows = new Float32Array(n * NC);
    let r = 0;
    for (const [t, evs] of all) for (const ev of evs) rowOf(ctx, t, ev, rows, (r++) * NC, counts);
    return { rows, n, cols: COLS, counts };
  }
  const buf = new Float32Array(CHUNK * NC);
  let k = 0;
  for (const [t, evs] of all) for (const ev of evs) { rowOf(ctx, t, ev, buf, (k++) * NC, counts); if (k === CHUNK) { sink(buf); k = 0; } }
  if (k) sink(buf.subarray(0, k * NC));
  return { rows: null, n, cols: COLS, counts };
}

// ---- reading a table
function tableOf(rows, n, cols) {
  const ci = Object.fromEntries(cols.map((c, i) => [c, i])), nC = cols.length;
  const get = (r, name) => rows[r * nC + ci[name]];
  const block = (r, entry, stop) => { const b = {}, o = r * nC + ci[`${entry}_${stop}_why`]; for (let q = 0; q < BF.length; q++) b[BF[q]] = rows[o + q]; return b; };
  return { rows, n, cols, ci, get, block };
}
function readTable(set, coin, dir = path.join(E.OUT_ROOT, set)) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, `topdown-${coin}.json`), "utf8"));
  return Object.assign(tableOf(LT.readF32(path.join(dir, `topdown-${coin}.f32`)), meta.n, meta.cols), { meta });
}
// the target of a block as resolve takes it: a multiple of R, or { T } a price in ticks from the reference price
function targetOf(tab, r, b, target) {
  if (RMULT[target]) return RMULT[target];
  return { T: target === "G3" ? tab.get(r, "g3T") : target === "G4" ? b.g4T : target === "G5" ? b.g5T : target === "G6a" ? tab.get(r, "g6aT") : tab.get(r, "g6bT") };
}
function playOf(tab, r, entry, stop, target) {
  const b = tab.block(r, entry, stop);
  return X.resolve(b, tab.get(r, "side"), targetOf(tab, r, b, target));
}
// the catalogue's rows of kind top_down a stored row belongs to: the window's and "any", with or against (none when the three
// swings disagree or one is unknown). TD|London|CHoCH5m|with
function catalogueIdsOf(tab, r) {
  const rel = tab.get(r, "biasRel");
  if (rel !== 1 && rel !== -1) return [];
  const trig = TRIGGERS[tab.get(r, "trigger") - 1].code, b = rel === 1 ? "with" : "against", w = tab.get(r, "w"), out = [`TD|any|${trig}|${b}`];
  if (w) out.push(`TD|${WINDOW_NAME[w]}|${trig}|${b}`);
  return out;
}

// ---- loading a coin
// the candles of a coin around [from, to): the 1m (8 days before, 32 after), the 5m and 15m (20 days before), the 1H, 4H and
// Daily far enough back for their swing bias and the zones still standing (touches.js FVG_BACK)
function loadCandles(db, coin, from, to) {
  const T = require("../../../../tools/find-setups.js");
  const until = to + 32 * DAY;
  const c = X.minutesOf(db.prepare("SELECT t AS time, o AS open, h AS high, l AS low, c AS close FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 8 * DAY, until));
  c.silences = X.silencesFrom(db, from - 8 * DAY, until);
  return { c, b5: T.load(db, coin, "5m", from - 20 * DAY, until), b15: T.load(db, coin, "15m", from - 20 * DAY, until), ...X.loadFvgCandles(db, coin, from, until) };
}
function loadContext(set, coin, from, to, extra = {}) {
  const T = require("../../../../tools/find-setups.js");
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  let cand;
  try { cand = loadCandles(db, coin, from, to); } finally { db.close(); }
  // the events' levels (G4) and the master 5m row (G5), when the build has them
  let events = [], tab5 = null, eventsFrom = null;
  const evFile = path.join(E.OUT_ROOT, set, `events-${coin}.jsonl`);
  if (fs.existsSync(evFile)) { events = LT.loadEvents(evFile); eventsFrom = evFile; }
  try { const Lb = require("../../../edge/lib/edge-lib.js"); tab5 = LT.slim(Lb.read(coin, "5m", X.V2), LT.TAB_COLS["5m"]); } catch (e) { tab5 = null; }
  return { ctx: contextOf(Object.assign({ coin, set, from, to, events, tab5 }, cand, extra)), eventsFrom, master: !!tab5 };
}
function commitOf() {
  try { return execSync("git rev-parse --short HEAD", { cwd: path.join(__dirname, "..", "..", "..", ".."), stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { return null; }
}
function fingerprint(extra) {
  const T = require("../../../../tools/find-setups.js");
  let st = null;
  try { st = fs.statSync(T.HISTORY); } catch (e) { st = null; }
  return st ? Object.assign({ history: T.HISTORY, size: st.size, mtime: new Date(st.mtimeMs).toISOString() }, extra) : null;
}
const setDates = (set) => [Date.parse(E.SETS[set][0] + "T00:00:00Z"), Date.parse(E.SETS[set][1] + "T00:00:00Z")];

function main() {
  const [set, coin] = process.argv.slice(2);
  if (!E.SETS[set] || !E.COINS.includes(coin)) { console.error("usage: node topdown.js <set> <coin>"); process.exit(2); }
  const t0 = Date.now(), [from, to] = setDates(set);
  const { ctx, eventsFrom, master } = loadContext(set, coin, from, to);
  const loaded = Date.now(), dir = path.join(E.OUT_ROOT, set);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `topdown-${coin}.f32`), fd = fs.openSync(file, "w");
  let n, counts;
  try { ({ n, counts } = build(ctx, (rows) => fs.writeSync(fd, Buffer.from(rows.buffer, rows.byteOffset, rows.byteLength)))); } finally { fs.closeSync(fd); }
  const built = Date.now();
  const summary = {
    coin, set, from: E.SETS[set][0], to: E.SETS[set][1], built: new Date().toISOString(), commit: commitOf(), seed: "none, deterministic",
    fingerprint: fingerprint({ events: eventsFrom, master: master ? X.V2 : null }), n, tick: ctx.tick, minutes: ctx.c.n, badPrints: ctx.badPrints || 0, zones: zonesOf(ctx).list.length,
    loadSec: +((loaded - t0) / 1000).toFixed(1), buildSec: +((built - loaded) / 1000).toFixed(1),
    counts: Object.assign({}, counts, { rowWhy: Object.fromEntries(Object.entries(counts.rowWhy).map(([k, v]) => [`${k} ${ROW_WHY[k]}`, v])) }),
    triggers: TRIGGERS.map((t) => t.code), entries: ENTRIES, stops: STOPS, rowWhy: ROW_WHY, why: WHY, windows: WINDOW_NAME, blockFields: BF, cols: COLS,
  };
  summary.runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(dir, `topdown-${coin}.json`), JSON.stringify(summary));
  console.log(`${set} ${coin} top down: ${n} rows, ${summary.runtimeSec}s (load ${summary.loadSec}, build ${summary.buildSec})`);
}

if (require.main === module) main();
module.exports = { build, prepare, contextOf, series, firstAfter, legOf, legFvgsOf, eventsOf, windowAt, swingBiasAt, biasRelOf, fvgZones, channelZones, zonesOf, indexZones, standing, nearestZone,
  playBlock, stopsAt, rowOf, tableOf, readTable, targetOf, playOf, catalogueIdsOf, loadCandles, loadContext, commitOf, fingerprint, setDates, lastClosed, at,
  TRIGGERS, KIND, ENTRIES, STOPS, BF, TARGETS, RMULT, ZONE_TFS, WHY, ROW_WHY, FACTS, COLS, CI, NC, BLOCKS, BASE, TF_MS, SWING_LEN, SETCODE, EPOCH, MIN, HOUR, DAY };
