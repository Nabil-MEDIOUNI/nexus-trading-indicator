// The touch outcomes of the killzone research (09_concepts/02_common/SPEC.md, section 2). For one set and one coin it reads the
// touch and level events of events.js, the 1m candles (read only), the 5m and 15m candles (tools/find-setups.js load) and the
// master table's 5m and 1H rows (research/edge/v2 through edge-lib's read), and plays every touch both ways: cont (with the
// touch's direction, entered on a deciding close beyond the level) and rev (against it, entered on a close back inside), on
// the entries N1 to N8, the stops P1 to P6 (P6 on cont only) and the fills (a market at the next 1m open and 1, 2 and 5
// minutes later, a limit placed at the signal and 2 minutes later). The play runs on the 1m candles through range trees (the
// first minute at or after the fill whose low reaches the stop, the run before it, the first minute trading through the 1.5R
// target, as engine/level-ledger.js descends its tree), so a play costs log(n). tests/concepts-touches.test.js confirms it
// against a naive walk on 1,000 random plays.
//
// One row per touch event, in the order of the events file (stage 3 joins the chart reading by this index). Every price is
// stored in ticks from the level's price ((price - level) / tick, exact in Float32 for prices on the tick grid), every time
// in minutes since 2017-01-01 UTC (the master table's tmin), the day in days since 2017-01-01 (the Nexus trading day). For every side, entry, stop and fill the row holds a block of 12
// columns named <side>_<entry>_<stop>_f<delay>_<field>:
//   why          0 a trade, else the reason there is none (WHY below)
//   fill         the fill minute                     fillT       the fill price
//   stopT        the stop price (set at the signal, never moved)
//   stopFillT    the stop's fill, the worse of the stop and the open of the stop minute
//   stopAt       the first minute at or after the fill whose low (a long) reaches the stop, NaN when none in 43,200 minutes
//   favT         the best price for the trade from the fill to the minute before stopAt (the fill minute of a limit not
//                counted, its order inside the minute is unknown)
//   stopMinFavT  the stop minute's own best price (a tie when it also traded through the target)
//   preFillFavT  a limit only: the best price for the trade between the order and the fill (the target reached first cancels)
//   g1At         the minute the 1.5R target traded through by one tick, NaN when the stop came first
//   advG1T       the worst price against the trade from the fill to g1At
//   yours        1 when the fill minute is inside 06:00 to 24:00 Berlin and the stop within 3 percent of the fill
// Every target follows from the block exactly (resolve): won when favT passes the target by one tick, else lost at stopFillT,
// a tie when stopMinFavT passes it too, unresolved when there is no stop. The targets G1 (1.5R), G2 (1.2, 2, 2.5, 3R), G3 (g3T,
// the box's other side), G4 (g4T_<side>_<entry>, the next alive level), G5 (g5T_<side>_<entry>, the nearest liquidity) and G6
// (g6aT, g6bT, the fib extensions) are read by playOf, a price target under 1.2R or against the trade gives no trade.
// Run:
//   node cockpit/research/autopsy/09_concepts/02_common/touches.js <set> <coin>      set: learning, validation or exam
// Writes %LOCALAPPDATA%/nexus-trading-indicator/research/concepts/<set>/touches-<coin>.f32 (Float32, n rows times cols) and
// touches-<coin>.json (the columns, the counts per target and reason, the raw rates of N1 with P1 at 1.5R per window, the
// runtime, the fingerprint). The history is opened read only.
//   node cockpit/research/autopsy/09_concepts/02_common/touches.js <set> <coin> --chart
// plays the touch events of the 26 other chart levels (chart_touches.js eventsc-<coin>.jsonl, rules.md 2026-11-04 00:20) the
// same way into touchesc-<coin>.f32 and .json: their levelName codes 17 on (NAMES_ALL), at any hour rel 0, the levels of G3
// and G4 still the events levels.
//
// The definitions made to match the Cockpit chart (rules.md and SPEC.md, 2026-10-27 03:15 Berlin):
//   bad prints  prepare cuts them from the 1m candles (clean.js, 10 percent) and rebuilds the 5m and 15m candles from the cut
//               minutes (rebar), so no stop, no N5 middle and no play reads a bad print (rule 9)
//   N6          the limit at the near edge of the nearest gap the 5m chart draws in the trade's direction at the signal: the 15m,
//               1H, 4H and Daily gaps of engine/fvg.js, valid, fresh (no 5m candle came back into it, engine/drawn.js D133), at
//               least 0.25 ATR 14 tall, the nearest per side per timeframe (drawn.js fvgShown, here as an index, drawnFvgIndex)
//   N8, G6      the 1H swing leg that ran into the level (legInto): the 1H master row at the last 1H close before the touch, its
//               leg moving toward the level, its end the extreme of the minutes up to the touch minute. No such leg, no N8 and
//               no G6. G6 lies beyond the leg's end
//   P3, P4      past the last 5m and 15m swing point the chart draws (engine/market.js swingStructureSeries, length 10, its
//               labels confirmed by the signal)
//   P5          past the far end of the 1H swing leg on the trade's protective side: its origin for a trade with the leg, its
//               running extreme up to the signal for a trade against it
"use strict";
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const E = require("./events.js");
const CL = require("./clean.js");
const CT = require("./chart_touches.js");
const M = require("../../../../engine/market.js");
const FVG = require("../../../../engine/fvg.js");
const DR = require("../../../../engine/drawn.js");
const Fe = require("../../../../engine/features.js");
const SIL = require("../../../../engine/silences.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
const CAPN = 43200; // 30 days of 1m candles, then no result (rules.md section 2)
const EPOCH = Fe.EPOCH;
const EPS = 0.02; // in ticks: the Float32 noise of a stored price, far under the quarter tick a real boundary case can sit at
const V2 = process.env.EDGE_OUT || require("../../../../tools/data-home.js").dataHome("research", "edge", "v2");
const SIDES = ["cont", "rev"], ENTRIES = ["N1", "N2", "N3", "N4", "N5", "N6", "N7", "N8"], STOPS = ["P1", "P2", "P3", "P4", "P5", "P6"];
const LIMIT = new Set(["N4", "N5", "N6", "N8"]);
const FILLS = (entry) => (LIMIT.has(entry) ? [0, 2] : [0, 1, 2, 5]);
const stopsOfSide = (side) => (side === "rev" || side === 1 ? STOPS.slice(0, 5) : STOPS);
const FIELDS = ["why", "fill", "fillT", "stopT", "stopFillT", "stopAt", "favT", "stopMinFavT", "preFillFavT", "g1At", "advG1T", "yours", "blindAt"];
const TARGETS = ["G1", "G2_1.2", "G2_2", "G2_2.5", "G2_3", "G3", "G4", "G5", "G6a", "G6b"];
const RMULT = { G1: 1.5, "G2_1.2": 1.2, G2_2: 2, "G2_2.5": 2.5, G2_3: 3 };
const WHY = {
  0: "a trade",
  1: "no signal on this side inside the window",
  2: "N3: the next 15m close is not on the same side or falls after the window",
  3: "N6: no FVG the 5m chart draws (15m, 1H, 4H, Daily) in the trade's direction at the signal",
  4: "N7: no 1m CHoCH in the trade's direction within 30 minutes",
  5: "N8: no 1H swing leg that ran into the level",
  6: "a limit at or beyond the signal's close on the trade's side",
  7: "a limit not filled before the window's close plus 60 minutes",
  8: "a limit cancelled, a 1m close passed the stop before the fill",
  9: "no stop (no swing point or leg to put it past)",
  10: "a limit cancelled, the target was reached before the fill",
  11: "a price target missing, against the trade or under 1.2R",
  12: "unresolved within 30 days of candles",
  13: "no 1m candle after the signal",
  14: "the stop on the wrong side of the entry",
  15: "unknown: an exchange silence came before the trade was decided (rules.md 2026-10-31 13:30)",
};
const NAMES = ["Asia high", "Asia low", "London high", "London low", "NYAM high", "NYAM low", "Lunch high", "Lunch low", "NYPM high", "NYPM low", "PDH", "PDL", "P4HH", "P4HL", "PWH", "PWL"];
// the levelName codes of every row: the 16 events levels, then the 26 other chart levels (chart_touches.js, codes 17 on, rules.md
// 2026-11-04 00:20 point 6), so no row of the events levels changes
const NAMES_ALL = NAMES.concat(CT.CODES);
// a chart level's take at any hour (chart_touches.js rel "any") is rel 0, as a level with no killzone window: no chart row is
// one of those
const REL = { none: 0, any: 0, before: 1, within: 2, after: 3 };
const SETCODE = { learning: 1, validation: 2, exam: 3, discovery: 4, confirmation: 5 };

// ---- the columns
const FACTS = ["coin", "set", "day", "w", "wPlay", "rel", "fromKz", "levelKind", "levelName", "side", "levelPrice", "tick", "tTouch", "tWinOpen", "tWinClose", "minIntoWindow",
  "tSignal5", "tSignal15", "beyond5", "beyond15", "firstSide", "firstSide15", "outcome", "whipsaw", "whipsaw15", "yours", "row5", "g3T", "g6aT", "g6bT"];
const COLS = FACTS.slice();
for (const side of SIDES) for (const en of ENTRIES) COLS.push(`sig_${side}_${en}`, `limT_${side}_${en}`, `g4T_${side}_${en}`, `g5T_${side}_${en}`);
for (const side of SIDES) for (const en of ENTRIES) for (const st of stopsOfSide(side)) for (const d of FILLS(en)) for (const f of FIELDS) COLS.push(`${side}_${en}_${st}_f${d}_${f}`);
const CI = Object.fromEntries(COLS.map((c, i) => [c, i]));
const NC = COLS.length;
// the blocks in column order: the first column of each (its 12 fields follow it)
const BLOCKS = [];
for (const side of SIDES) for (const en of ENTRIES) for (const st of stopsOfSide(side)) for (const d of FILLS(en)) BLOCKS.push({ key: `${side}_${en}_${st}_f${d}`, side, en, st, d, base: CI[`${side}_${en}_${st}_f${d}_why`] });
const BASE = Object.fromEntries(BLOCKS.map((b) => [b.key, b.base]));

// ---- the range trees (engine/level-ledger.js tree and first, here on typed arrays with a bounded range)
function tree(vals, isMax) {
  let size = 1;
  while (size < vals.length) size *= 2;
  const t = new Float64Array(2 * size).fill(isMax ? -Infinity : Infinity);
  for (let i = 0; i < vals.length; i++) t[size + i] = vals[i];
  for (let i = size - 1; i >= 1; i--) t[i] = isMax ? Math.max(t[2 * i], t[2 * i + 1]) : Math.min(t[2 * i], t[2 * i + 1]);
  return { t, size, n: vals.length, isMax };
}
const passes = (isMax, strict, v, x) => (isMax ? (strict ? v > x : v >= x) : strict ? v < x : v <= x);
function descend(t, isMax, strict, x, from, to, node, lo, hi) {
  if (hi < from || lo >= to || !passes(isMax, strict, t[node], x)) return -1;
  if (lo === hi) return lo;
  const mid = (lo + hi) >> 1, l = descend(t, isMax, strict, x, from, to, 2 * node, lo, mid);
  return l >= 0 ? l : descend(t, isMax, strict, x, from, to, 2 * node + 1, mid + 1, hi);
}
// the first index in [from, to) whose value reaches x: v >= x on a max tree, v <= x on a min tree (strict: > and <). -1 when
// none. A subtree whose aggregate cannot reach x is skipped whole.
function first(tr, from, to, x, strict = false) {
  if (from < 0) from = 0;
  if (to > tr.n) to = tr.n;
  if (from >= to) return -1;
  return descend(tr.t, tr.isMax, strict, x, from, to, 1, 0, tr.size - 1);
}
// the max (a max tree) or the min (a min tree) over [a, z), -Infinity or Infinity when empty
function range(tr, a, z) {
  const t = tr.t, isMax = tr.isMax;
  let res = isMax ? -Infinity : Infinity, l = Math.max(0, a) + tr.size, r = Math.min(z, tr.n) + tr.size;
  while (l < r) {
    if (l & 1) { res = isMax ? Math.max(res, t[l]) : Math.min(res, t[l]); l++; }
    if (r & 1) { r--; res = isMax ? Math.max(res, t[r]) : Math.min(res, t[r]); }
    l >>= 1; r >>= 1;
  }
  return res;
}

// the 1m candles as typed arrays with their trees. rows: [{ time, open, high, low, close }] oldest first
function minutesOf(rows) {
  const n = rows.length, c = { n, time: new Float64Array(n), open: new Float64Array(n), high: new Float64Array(n), low: new Float64Array(n), close: new Float64Array(n) };
  for (let i = 0; i < n; i++) { const r = rows[i]; c.time[i] = r.time; c.open[i] = r.open; c.high[i] = r.high; c.low[i] = r.low; c.close[i] = r.close; }
  c.hiT = tree(c.high, true); c.loT = tree(c.low, false); c.cHiT = tree(c.close, true); c.cLoT = tree(c.close, false);
  c.idx = (t) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (c.time[m] < t) lo = m + 1; else hi = m; } return lo; };
  return c;
}
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const bsearch = (arr, x) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; } return lo; };
// the index of the last candle of length ms closed at or before T, -1 when none
const lastClosed = (bars, ms, T) => at(bars, T - ms + 1) - 1;
// the last row of a master table closed at or before T, -1 when none
function lastRow(tab, ms, T) { let lo = 0, hi = tab.n; while (lo < hi) { const m = (lo + hi) >> 1; if (tab.time(m) + ms <= T) lo = m + 1; else hi = m; } return lo - 1; }

// ---- Berlin: UTC plus 1, plus 2 from the last Sunday of March 01:00 UTC to the last Sunday of October 01:00 UTC
function lastSunday(year, month) { const d = new Date(Date.UTC(year, month + 1, 0)); return Date.UTC(year, month, d.getUTCDate() - d.getUTCDay()); }
function berlinOffsetHours(t) { const y = new Date(t).getUTCFullYear(); return t >= lastSunday(y, 2) + HOUR && t < lastSunday(y, 9) + HOUR ? 2 : 1; }
// your hours: the minute's Berlin clock inside 06:00 to 24:00
function berlinOk(t) { return ((t + berlinOffsetHours(t) * HOUR) % DAY) / HOUR >= 6; }

// ---- the tick: the smallest positive difference of prices in the first month of candles at or after `from`, 6 digits
function tickOf(c, from) {
  const a = c.idx(from);
  if (a >= c.n) return 0;
  const z = c.idx(c.time[a] + 30 * DAY), vals = [];
  for (let i = a; i < z; i++) vals.push(c.open[i], c.high[i], c.low[i], c.close[i]);
  vals.sort((x, y) => x - y);
  let best = Infinity;
  for (let i = 1; i < vals.length; i++) { const d = vals[i] - vals[i - 1]; if (d > 0 && d < best) best = d; }
  return best === Infinity ? 0 : Number(best.toPrecision(6));
}
// a price sum without its float error (71.71 - 0.01 gives 71.69999999999999, read as 71.7): 12 significant digits, far finer
// than any tick, never a grid
const cleanPrice = (p) => (Number.isFinite(p) ? Number(p.toPrecision(12)) : p);
const snapTo = (p, tick) => (tick > 0 ? Number((Math.round(p / tick) * tick).toFixed(10)) : p);

// ---- the pivots of n, TradingView's rule as engine/market.js has it (an equal value on the left still makes a pivot, on the
// right it does not): lastHigh[j] and lastLow[j] are the last pivot high and low confirmed by candle j's close
function pivotsOf(bars, n) {
  const len = bars.length, lastHigh = new Float64Array(len).fill(NaN), lastLow = new Float64Array(len).fill(NaN);
  let h = NaN, l = NaN;
  for (let j = 0; j < len; j++) {
    const i = j - n;
    if (i - n >= 0) {
      let ph = bars[i].high, pl = bars[i].low;
      for (let k = i - n; k < i; k++) { if (ph !== null && bars[k].high > ph) ph = null; if (pl !== null && bars[k].low < pl) pl = null; }
      for (let k = i + 1; k <= j; k++) { if (ph !== null && bars[k].high >= ph) ph = null; if (pl !== null && bars[k].low <= pl) pl = null; }
      if (ph !== null) h = ph;
      if (pl !== null) l = pl;
    }
    lastHigh[j] = h; lastLow[j] = l;
  }
  return { lastHigh, lastLow };
}

// the 1m internal CHoCH (engine/market.js internalStructureSeries, pivots of 1): the candle's open time and direction
function chochsOf(c) {
  const bars = new Array(c.n);
  for (let i = 0; i < c.n; i++) bars[i] = { time: c.time[i], high: c.high[i], low: c.low[i], close: c.close[i] };
  const s = M.internalStructureSeries(bars, 1), time = [], dir = [];
  for (let i = 0; i < c.n; i++) if (s[i] && s[i].event && s[i].isChoch) { time.push(c.time[i]); dir.push(s[i].dir); }
  return { time: Float64Array.from(time), dir: Int8Array.from(dir) };
}

// ---- the swing points the chart draws (rule 4): engine/market.js swingStructureSeries with length 10, its labels (HH, LH,
// High above, HL, LL, Low below), lastHigh[j] and lastLow[j] the price of the last one confirmed by candle j's close
const SWING_LEN = 10;
function swingPointsOf(bars, len = SWING_LEN) {
  const n = bars.length, lastHigh = new Float64Array(n).fill(NaN), lastLow = new Float64Array(n).fill(NaN);
  if (!n) return { lastHigh, lastLow };
  const labels = M.swingStructureSeries(bars, len).labels;
  let h = NaN, l = NaN, k = 0;
  for (let j = 0; j < n; j++) {
    while (k < labels.length && labels[k].confirmedAt <= j) { const x = labels[k++]; if (/^(HH|LH|High)$/.test(x.text)) h = x.price; else l = x.price; }
    lastHigh[j] = h; lastLow[j] = l;
  }
  return { lastHigh, lastLow };
}

// ---- the gaps the 5m chart draws (rule 2): engine/drawn.js fvgShown on the 15m, 1H, 4H and Daily candles, as an index so a
// moment costs a day's bucket. A gap of fvg.js (the chart's FVG settings, drawn.js FVG) is drawn at the minute S when it is known
// (its third candle closed by S), not closed through by S, fresh (no own candle closed by S and no 5m candle opened before S came
// back into it, drawn.js touchedAfter, D133) and at least minAtr ATR 14 tall, and only the nearest to price per side per
// timeframe. sets: { "15m": bars, "1h": bars, "4h": bars, "1d": bars }, lower: the 5m candles. query(S, price) -> the drawn gaps
// [{ tf, dir, lo, hi, knownAt }]
const FVG_TFS = { "15m": M15, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY };
function drawnFvgIndex(sets, lower) {
  const S0 = DR.FVG, opt = { strongMult: S0.strongMult, lookback: S0.lookback, minGapPct: S0.minGapPct / 100 };
  const lo5 = lower && lower.length ? tree(lower.map((b) => b.low), false) : null, hi5 = lower && lower.length ? tree(lower.map((b) => b.high), true) : null;
  const buckets = new Map();
  for (const [tf, ms] of Object.entries(FVG_TFS)) {
    const bars = sets[tf];
    if (!bars || bars.length < 3) continue;
    for (const z of FVG.fvgs(bars, ms, opt)) {
      if (S0.minAtr > 0 && z.atr != null && z.hi - z.lo < S0.minAtr * z.atr) continue;
      // the first minute the gap is no longer drawn: the first 5m candle back into it (drawn from the next minute on, its open
      // is before any later moment), its own first touch or its close through (both at a candle's close)
      let end = Infinity;
      if (z.firstTouchAt != null) end = Math.min(end, z.firstTouchAt);
      if (z.closedThroughAt != null) end = Math.min(end, z.closedThroughAt);
      if (lo5) {
        const i0 = at(lower, z.knownAt), k = z.dir === 1 ? first(lo5, i0, lower.length, z.hi) : first(hi5, i0, lower.length, z.lo);
        if (k >= 0) end = Math.min(end, lower[k].time + 1);
      }
      if (end <= z.knownAt) continue;
      const g = { tf, dir: z.dir, lo: z.lo, hi: z.hi, knownAt: z.knownAt, end };
      const d1 = Math.floor(z.knownAt / DAY), d2 = Math.floor(Math.min(end, bars[bars.length - 1].time + 2 * DAY) / DAY);
      for (let d = d1; d <= d2; d++) { let b = buckets.get(d); if (!b) buckets.set(d, (b = [])); b.push(g); }
    }
  }
  const query = (S, price) => {
    const best = {};
    for (const g of buckets.get(Math.floor(S / DAY)) || []) {
      if (g.knownAt > S || S >= g.end) continue;
      const dist = price > g.hi ? price - g.hi : price < g.lo ? g.lo - price : 0, key = `${g.tf}|${g.dir}`;
      if (!best[key] || dist < best[key].dist) best[key] = { g, dist };
    }
    return Object.values(best).map((x) => x.g);
  };
  return { query };
}
// the nearest drawn gap in the direction dir at S (the near edge for a limit: the top of a bullish gap, the bottom of a bearish)
function nearestDrawnFvg(index, S, price, dir) {
  let best = null, bestD = Infinity;
  for (const g of index.query(S, price)) {
    if (g.dir !== dir) continue;
    const d = price > g.hi ? price - g.hi : price < g.lo ? g.lo - price : 0;
    if (d < bestD) { bestD = d; best = g; }
  }
  return best;
}

// ---- the 1H swing leg that ran into the level (rule 3): the 1H master row at the last 1H close at or before the touch, its leg
// (swLegFrom to swLegTo) moving toward the level (up into a high, down into a low), its end the extreme of the leg's running
// extreme and the minutes from that close to the touch minute. null when there is no such leg
function legInto(ctx, side, tTouch) {
  const r1 = lastRow(ctx.tab1h, HOUR, tTouch);
  if (r1 < 0) return null;
  const lf = ctx.tab1h.get(r1, "swLegFrom"), lt = ctx.tab1h.get(r1, "swLegTo");
  if (Number.isNaN(lf) || Number.isNaN(lt) || Math.sign(lt - lf) !== side) return null;
  const c = ctx.c, ia = c.idx(ctx.tab1h.time(r1) + HOUR), iz = c.idx(tTouch + MIN);
  const ext = iz > ia ? range(side === 1 ? c.hiT : c.loT, ia, iz) : lt;
  return { from: lf, to: side === 1 ? Math.max(lt, ext) : Math.min(lt, ext) };
}

// ---- the bad prints (rule 9): the 1m candles with every bad print cut (clean.js) and the 5m and 15m candles rebuilt from the
// cut minutes. Once per context: a second pass would cut what the first left sheltered
function cleanContext(ctx) {
  if (ctx.cleaned) return ctx;
  ctx.cleaned = true;
  ctx.b5raw = ctx.b5; ctx.b15raw = ctx.b15; // the gaps the chart draws read the history as it is
  const c = ctx.c, rows = new Array(c.n);
  for (let i = 0; i < c.n; i++) rows[i] = { time: c.time[i], open: c.open[i], high: c.high[i], low: c.low[i], close: c.close[i] };
  const { minutes, cuts } = CL.clean(rows, E.BAD_PRINT);
  ctx.badPrints = cuts.length;
  ctx.badPrintCuts = cuts; // lturn.js rebuilds its 4H candles of the CHoCH with them (clean.js rebar)
  if (!cuts.length) return ctx;
  const silences = ctx.c.silences;
  ctx.c = minutesOf(minutes);
  ctx.c.silences = silences; // the exchange's stops stay holes after the cut
  if (ctx.b5) ctx.b5 = CL.rebar(ctx.b5, M5, minutes, cuts);
  if (ctx.b15) ctx.b15 = CL.rebar(ctx.b15, M15, minutes, cuts);
  return ctx;
}

// ---- one play on the 1m candles. o: { dir (1 long, -1 short), sigAt (ms), delay (minutes), limit (NaN for a market), stop,
// winClose (ms, a limit lives to winClose plus 60 minutes), tick, level }. Returns the block in its stored units.
function newBlock(why = 0) { return { why, fill: NaN, fillT: NaN, stopT: NaN, stopFillT: NaN, stopAt: NaN, favT: NaN, stopMinFavT: NaN, preFillFavT: NaN, g1At: NaN, advG1T: NaN, yours: 0, blindAt: NaN }; }
// the index of the first minute of the first exchange silence (c.silences, engine/silences.js) not ended by time t, and the
// silence's first minute: the play knows nothing from there (rules.md 2026-10-31 13:30). { i: c.n, at: NaN } when none.
function blindOf(c, t) {
  const s = c.silences ? SIL.firstAt(c.silences, t) : null;
  return s ? { i: c.idx(s[0]), at: s[0] } : { i: c.n, at: NaN };
}
function playOne(c, o) {
  const { dir, stop, tick, level } = o, long = dir === 1, isLimit = !Number.isNaN(o.limit);
  const TK = (p) => (p - level) / tick, tmin = (t) => (t - EPOCH) / MIN;
  const b = newBlock();
  b.stopT = TK(stop);
  if (isLimit) b.preFillFavT = NaN;
  const iStart = c.idx(o.sigAt + o.delay * MIN), blind = blindOf(c, o.sigAt + o.delay * MIN);
  if (iStart >= blind.i && blind.i < c.n) { b.why = 15; return b; }
  if (iStart >= c.n) { b.why = 13; return b; }
  let iFill, fill, favStart;
  if (!isLimit) { iFill = iStart; fill = c.open[iFill]; favStart = iFill; }
  else {
    const iLife = Math.min(c.n, c.idx(o.winClose + HOUR)), iEnd = Math.min(iLife, blind.i);
    iFill = first(long ? c.loT : c.hiT, iStart, iEnd, o.limit, true);
    const iC = first(long ? c.cLoT : c.cHiT, iStart, iFill >= 0 ? iFill : iEnd, stop, true);
    if (iC >= 0) { b.why = 8; return b; }
    if (iFill < 0) { b.why = iEnd < iLife ? 15 : 7; return b; }
    const gap = long ? c.open[iFill] < o.limit : c.open[iFill] > o.limit;
    fill = gap ? c.open[iFill] : o.limit;
    favStart = gap ? iFill : iFill + 1;
    if (iFill > iStart) b.preFillFavT = TK(range(long ? c.hiT : c.loT, iStart, iFill));
  }
  if (dir * (fill - stop) <= 0) { b.why = 14; return b; }
  const risk = dir * (fill - stop), capN = Math.min(c.n, iFill + CAPN), cap = Math.min(capN, blind.i);
  if (blind.i < capN) b.blindAt = tmin(blind.at); // the play is cut there: what it did not decide before is unknown
  b.fill = tmin(c.time[iFill]); b.fillT = TK(fill);
  b.yours = berlinOk(c.time[iFill]) && risk / fill <= 0.03 ? 1 : 0;
  const iS = first(long ? c.loT : c.hiT, iFill, cap, stop);
  const end = iS >= 0 ? iS : cap;
  const fav = end > favStart ? range(long ? c.hiT : c.loT, favStart, end) : fill;
  b.favT = TK(fav);
  if (iS >= 0) {
    b.stopAt = tmin(c.time[iS]);
    b.stopFillT = TK(long ? Math.min(stop, c.open[iS]) : Math.max(stop, c.open[iS]));
    b.stopMinFavT = TK(long ? c.high[iS] : c.low[iS]);
  }
  const thr = fill + dir * 1.5 * risk + dir * tick * (1 - EPS);
  const iG = first(long ? c.hiT : c.loT, favStart, end, thr);
  if (iG >= 0) {
    b.g1At = tmin(c.time[iG]);
    b.advG1T = TK(range(long ? c.loT : c.hiT, iFill, iG + 1));
  }
  return b;
}

// a block's result at a target: tgt a multiple of R (a number) or { T } a price in ticks from the level. Returns { why } when no
// trade, else { why: 0, won, R, touch, tie, exitAt (minutes since 2017, NaN for a won target other than 1.5R), favR, advR }
function resolve(b, dir, tgt) {
  if (b.why) return { why: b.why };
  const riskT = dir * (b.fillT - b.stopT);
  let R, targetT;
  if (typeof tgt === "number") { R = tgt; targetT = b.fillT + dir * R * riskT; }
  else {
    if (!tgt || Number.isNaN(tgt.T)) return { why: 11 };
    R = (dir * (tgt.T - b.fillT)) / riskT;
    if (!(R >= 1.2 - 1e-9)) return { why: 11 };
    targetT = tgt.T;
  }
  if (!Number.isNaN(b.preFillFavT) && dir * (b.preFillFavT - targetT) >= 1 - EPS) return { why: 10 };
  const run = dir * (b.favT - targetT), favR = Math.max(0, (dir * (b.favT - b.fillT)) / riskT);
  if (run >= 1 - EPS) return { why: 0, won: 1, R, touch: 1, tie: 0, exitAt: tgt === 1.5 ? b.g1At : NaN, favR: R, advR: tgt === 1.5 ? Math.max(0, (dir * (b.fillT - b.advG1T)) / riskT) : NaN };
  if (Number.isNaN(b.stopAt)) return { why: Number.isNaN(b.blindAt) ? 12 : 15 };
  const lossR = (dir * (b.stopFillT - b.fillT)) / riskT;
  return { why: 0, won: 0, R: lossR, touch: run >= -EPS ? 1 : 0, tie: dir * (b.stopMinFavT - targetT) >= 1 - EPS ? 1 : 0, exitAt: b.stopAt, favR, advR: -lossR };
}

// ---- the context of one coin
// ctx: { coin, set, from, c (minutesOf), b5, b15, b1h, b4h, b1d (candles oldest first), tab5, tab1h ({ n, time(r), get(r,
//        name) }), levels [{ id, name, price, side, born, expire, touch }], windows (Map "w|day" -> { open, close }), tick }
function prepare(ctx) {
  cleanContext(ctx);
  ctx.sw5 = swingPointsOf(ctx.b5);
  ctx.sw15 = swingPointsOf(ctx.b15);
  ctx.fvgDrawn = drawnFvgIndex({ "15m": ctx.b15raw, "1h": ctx.b1h, "4h": ctx.b4h, "1d": ctx.b1d }, ctx.b5raw);
  ctx.choch = chochsOf(ctx.c);
  ctx.levels.sort((a, b) => a.born - b.born);
  ctx.levelBorn = ctx.levels.map((l) => l.born);
  ctx.levelById = new Map(ctx.levels.map((l) => [l.id, l]));
  const pd = (name) => { const l = ctx.levels.filter((x) => x.name === name); return { born: l.map((x) => x.born), price: l.map((x) => x.price) }; };
  ctx.pdh = pd("PDH"); ctx.pdl = pd("PDL");
  return ctx;
}

// the nearest level alive at T (born by T, not expired, not touched before T) beyond `price` in the direction dir, NaN when none
function nearestLevel(ctx, T, dir, price) {
  let best = NaN, bestD = Infinity;
  for (let i = bsearch(ctx.levelBorn, T - 8 * DAY); i < ctx.levels.length && ctx.levels[i].born <= T; i++) {
    const lv = ctx.levels[i];
    if (lv.expire <= T || (lv.touch != null && lv.touch < T)) continue;
    const d = dir * (lv.price - price);
    if (d > 0 && d < bestD) { bestD = d; best = lv.price; }
  }
  return best;
}
// the nearest liquidity in the trade's direction from the 5m row r: the Liquidity Swings 15m and 1H levels and the equal highs or
// lows (own, 15m, 1H), the nearest of them, as a price. NaN when none
const LIQ_UP = ["liqAbove_15m", "liqAbove_1h", "eqhDist_own", "eqhDist_15m", "eqhDist_1h"], LIQ_DN = ["liqBelow_15m", "liqBelow_1h", "eqlDist_own", "eqlDist_15m", "eqlDist_1h"];
function nearestLiquidity(tab, r, dir) {
  if (r < 0) return NaN;
  let best = NaN;
  for (const name of dir === 1 ? LIQ_UP : LIQ_DN) {
    const d = tab.get(r, name);
    if (Number.isNaN(d) || dir * d <= 0) continue;
    if (Number.isNaN(best) || Math.abs(d) < Math.abs(best)) best = d;
  }
  return Number.isNaN(best) ? NaN : tab.get(r, "close") * (1 + best / 100);
}
// the other side of the range a level belongs to (G3): a box's other side, for a daily level the other side of the previous
// UTC day's range standing at T
function otherSide(ctx, e, T) {
  if (e.levelKind === "kz") {
    const other = e.name.endsWith("high") ? e.name.replace(/high$/, "low") : e.name.replace(/low$/, "high");
    const lv = ctx.levelById.get(`${other}|${e.level.split("|")[1]}`);
    return lv ? lv.price : NaN;
  }
  const pd = e.side === 1 ? ctx.pdl : ctx.pdh, k = bsearch(pd.born, T + 1) - 1;
  return k >= 0 && T - pd.born[k] < DAY ? pd.price[k] : NaN;
}

// ---- one touch event to one row
function rowOf(ctx, e, out, off) {
  const c = ctx.c, L = e.price, s = e.side, tTouch = e.tTouch, tick = ctx.tick;
  const TK = (p) => (p - L) / tick, tmin = (t) => (t - EPOCH) / MIN, snap = (p) => snapTo(p, tick);
  const set = (name, v) => { out[off + CI[name]] = v; };
  for (let k = 0; k < NC; k++) out[off + k] = NaN;
  const before = e.rel === "before";
  const win = ctx.windows.get(before ? `${e.kz}|${e.kzDay}` : `${e.w}|${e.day}`) || null;
  const c5 = before ? e.kzClose5 : e.close5, c15 = before ? e.kzClose15 : e.close15;
  const beyond = (close) => (s === 1 ? close > L : close < L);
  set("coin", E.COINS.indexOf(ctx.coin)); set("set", SETCODE[ctx.set] || 0); set("day", (Date.parse(e.day + "T00:00:00Z") - EPOCH) / DAY); set("w", e.w); set("wPlay", before ? e.kz : e.w);
  set("rel", REL[e.rel] == null ? 0 : REL[e.rel]); set("fromKz", e.fromKz || 0); set("levelKind", e.levelKind === "kz" ? 1 : 2); set("levelName", NAMES_ALL.indexOf(e.name) + 1); set("side", s);
  set("levelPrice", L); set("tick", tick); set("tTouch", tmin(tTouch)); set("minIntoWindow", e.minIntoWindow);
  if (win) { set("tWinOpen", tmin(win.open)); set("tWinClose", tmin(win.close)); }
  const r5 = lastRow(ctx.tab5, M5, tTouch);
  set("row5", r5);
  // the 1H leg that ran into the level (rule 3): N8 at its 0.5, G6 beyond its end
  const leg1 = legInto(ctx, s, tTouch), leg = !!leg1, lf = leg ? leg1.from : NaN, lt = leg ? leg1.to : NaN;
  const g3 = otherSide(ctx, e, tTouch);
  set("g3T", TK(g3));
  if (leg) { set("g6aT", TK(lt + 0.236 * (lt - lf))); set("g6bT", TK(lt + 0.618 * (lt - lf))); }
  const whyBlocks = (side, en, why) => { for (const st of stopsOfSide(side)) for (const d of FILLS(en)) out[off + BASE[`${SIDES[side]}_${en}_${st}_f${d}`]] = why; };
  set("whipsaw", 0); set("whipsaw15", 0); set("yours", 0); set("outcome", 0);
  if (!win || !c5 || c.n === 0) { for (const side of [0, 1]) for (const en of ENTRIES) whyBlocks(side, en, 1); return; }

  const touchT5 = tTouch - (tTouch % M5), iT5 = at(ctx.b5, touchT5), touchBar = ctx.b5[iT5] && ctx.b5[iT5].time === touchT5 ? ctx.b5[iT5] : null;
  const dirOf = (side) => (side === 0 ? s : -s);
  const onSide = (side, close) => (side === 0 ? beyond(close) : !beyond(close));
  // the first close of a timeframe at or after notBefore, inside the window, on the side: { t, price } or null
  const nextClose = (bars, ms, side, notBefore) => {
    for (let i = Math.max(0, at(bars, notBefore - ms)); i < bars.length; i++) {
      const tc = bars[i].time + ms;
      if (tc < notBefore) continue;
      if (tc > win.close) return null;
      if (onSide(side, bars[i].close)) return { t: tc, price: bars[i].close };
    }
    return null;
  };
  // the stops of one side at its signal. decideBar: the candle whose close is the deciding close, sigAt the entry's signal
  const stopsOf = (side, decideBar, sigAt) => {
    const dir = dirOf(side), st = {};
    const extAgainst = (a, z) => { const ia = c.idx(a), iz = c.idx(z); return iz > ia ? range(dir === 1 ? c.loT : c.hiT, ia, iz) : NaN; };
    if (side === 0) st.P1 = decideBar ? (dir === 1 ? decideBar.low : decideBar.high) - dir * tick : NaN;
    else st.P1 = extAgainst(tTouch, sigAt) - dir * tick;
    st.P2 = extAgainst(sigAt - 15 * MIN, sigAt) - dir * tick;
    // P3 and P4: the last 5m and 15m swing point the chart draws against the trade, confirmed by the signal (rule 4)
    const j5 = lastClosed(ctx.b5, M5, sigAt), j15 = lastClosed(ctx.b15, M15, sigAt);
    st.P3 = (j5 >= 0 ? (dir === 1 ? ctx.sw5.lastLow[j5] : ctx.sw5.lastHigh[j5]) : NaN) - dir * tick;
    st.P4 = (j15 >= 0 ? (dir === 1 ? ctx.sw15.lastLow[j15] : ctx.sw15.lastHigh[j15]) : NaN) - dir * tick;
    // P5: the far end of the 1H leg on the protective side (rule 5), its origin with the leg, its running extreme to the signal
    // against it
    const r1 = lastRow(ctx.tab1h, HOUR, sigAt);
    st.P5 = NaN;
    if (r1 >= 0) {
      const f1 = ctx.tab1h.get(r1, "swLegFrom"), t1 = ctx.tab1h.get(r1, "swLegTo"), ld = Math.sign(t1 - f1);
      if (!Number.isNaN(f1) && !Number.isNaN(t1) && ld !== 0) {
        if (ld === dir) st.P5 = f1 - dir * tick;
        else {
          const ia = c.idx(ctx.tab1h.time(r1) + HOUR), iz = c.idx(sigAt);
          const ext = iz > ia ? range(ld === 1 ? c.hiT : c.loT, ia, iz) : t1;
          st.P5 = (ld === 1 ? Math.max(t1, ext) : Math.min(t1, ext)) - dir * tick;
        }
      }
    }
    if (side === 0) st.P6 = touchBar ? L - dir * (s * ((s === 1 ? touchBar.high : touchBar.low) - L)) : NaN;
    // rules.md 2026-10-27 05:05, rule 1: a stop is one tick past its extreme, never rounded to the tick grid. Only the float
    // error of the sum is removed (cleanPrice), so a candle at exactly the stop's price touches it
    for (const k of Object.keys(st)) st[k] = cleanPrice(st[k]);
    return st;
  };
  // play every stop and fill of one side and entry and write the blocks. Returns the blocks by "<stop>_f<delay>"
  const playEntry = (side, en, sigAt, sigClose, limit, decideBar) => {
    const dir = dirOf(side), name = SIDES[side], ref = Number.isNaN(limit) ? sigClose : limit, res = {};
    set(`sig_${name}_${en}`, tmin(sigAt));
    if (!Number.isNaN(limit)) set(`limT_${name}_${en}`, TK(limit));
    set(`g4T_${name}_${en}`, TK(nearestLevel(ctx, sigAt, dir, ref)));
    set(`g5T_${name}_${en}`, TK(nearestLiquidity(ctx.tab5, lastRow(ctx.tab5, M5, sigAt), dir)));
    const stops = stopsOf(side, decideBar, sigAt);
    for (const st of stopsOfSide(side)) {
      for (const d of FILLS(en)) {
        const stop = stops[st];
        let b;
        if (Number.isNaN(stop)) b = newBlock(9);
        else if (!Number.isNaN(limit) && dir * (limit - sigClose) >= 0) b = newBlock(6);
        else if (!Number.isNaN(limit) && dir * (limit - stop) <= 0) b = newBlock(14);
        else b = playOne(c, { dir, sigAt, delay: d, limit, stop, winClose: win.close, tick, level: L });
        if (b.why) b.stopT = Number.isNaN(stop) ? NaN : TK(stop);
        res[`${st}_f${d}`] = b;
        const base = off + BASE[`${name}_${en}_${st}_f${d}`];
        for (let k = 0; k < FIELDS.length; k++) out[base + k] = b[FIELDS[k]];
      }
    }
    return res;
  };
  // the 5m entries of one side (N1, N3 to N8) on its 5m signal S. Returns the reference trade, N1 with P1 at the next 1m open
  const side5 = (side, S) => {
    const dir = dirOf(side);
    let refBlock = null;
    for (const en of ENTRIES) {
      if (en === "N2") continue;
      if (!S) { whyBlocks(side, en, 1); continue; }
      const decideBar = ctx.b5[at(ctx.b5, S.t - M5)] || null;
      let sigAt = S.t, sigClose = S.price, limit = NaN;
      if (en === "N3") {
        const j = at(ctx.b15, S.t - M15 + 1), b = ctx.b15[j];
        if (!b || b.time + M15 > win.close || !onSide(side, b.close)) { whyBlocks(side, en, 2); continue; }
        sigAt = b.time + M15; sigClose = b.close;
      }
      if (en === "N4") limit = L;
      if (en === "N5") { if (!touchBar) { whyBlocks(side, en, 13); continue; } limit = snap((touchBar.high + touchBar.low) / 2); }
      if (en === "N6") {
        // the nearest gap the 5m chart draws in the trade's direction at the signal (rule 2)
        const z = nearestDrawnFvg(ctx.fvgDrawn, S.t, S.price, dir);
        if (!z) { whyBlocks(side, en, 3); continue; }
        limit = dir === 1 ? z.hi : z.lo;
      }
      if (en === "N7") {
        let q = bsearch(ctx.choch.time, S.t), found = -1;
        for (; q < ctx.choch.time.length && ctx.choch.time[q] + MIN <= S.t + 30 * MIN; q++) if (ctx.choch.dir[q] === dir) { found = q; break; }
        if (found < 0) { whyBlocks(side, en, 4); continue; }
        sigAt = ctx.choch.time[found] + MIN; sigClose = c.close[c.idx(ctx.choch.time[found])];
      }
      if (en === "N8") { if (!leg) { whyBlocks(side, en, 5); continue; } limit = snap((lf + lt) / 2); }
      const res = playEntry(side, en, sigAt, sigClose, limit, decideBar);
      if (en === "N1") refBlock = res.P1_f0;
    }
    return refBlock;
  };
  // N2 of one side on its 15m signal S. Returns its P1 block at the next 1m open
  const side15 = (side, S) => {
    if (!S) { whyBlocks(side, "N2", 1); return null; }
    return playEntry(side, "N2", S.t, S.price, NaN, ctx.b15[at(ctx.b15, S.t - M15)] || null).P1_f0;
  };
  // the minute from which the other side may trigger: after the reference trade ended (null when it is unresolved)
  const notBeforeOf = (ref, side, sigT) => {
    if (!ref || ref.why) return sigT + MIN;
    const r = resolve(ref, dirOf(side), 1.5);
    const t = r.why ? NaN : r.won ? ref.g1At : ref.stopAt;
    return Number.isNaN(t) ? null : EPOCH + t * MIN + MIN;
  };
  const lostAtG1 = (ref, side) => { if (!ref || ref.why) return false; const r = resolve(ref, dirOf(side), 1.5); return !r.why && r.won === 0; };

  const first5 = beyond(c5.price) ? 0 : 1, other5 = 1 - first5;
  set("tSignal5", tmin(c5.t)); set("beyond5", first5 === 0 ? 1 : 0); set("firstSide", first5 + 1);
  const ref5 = side5(first5, c5), nb5 = notBeforeOf(ref5, first5, c5.t), S5o = nb5 == null ? null : nextClose(ctx.b5, M5, other5, nb5);
  side5(other5, S5o);
  const whip = lostAtG1(ref5, first5) && S5o ? 1 : 0;
  set("whipsaw", whip); set("outcome", whip ? 3 : first5 + 1);
  set("yours", ref5 && !ref5.why ? ref5.yours : 0);
  if (c15) {
    const first15 = beyond(c15.price) ? 0 : 1, other15 = 1 - first15;
    set("tSignal15", tmin(c15.t)); set("beyond15", first15 === 0 ? 1 : 0); set("firstSide15", first15 + 1);
    const ref15 = side15(first15, c15), nb15 = notBeforeOf(ref15, first15, c15.t), S15o = nb15 == null ? null : nextClose(ctx.b15, M15, other15, nb15);
    side15(other15, S15o);
    set("whipsaw15", lostAtG1(ref15, first15) && S15o ? 1 : 0);
  } else { whyBlocks(0, "N2", 1); whyBlocks(1, "N2", 1); set("firstSide15", 0); }
}

// the whole table of a coin: touches the touch events of events.js, in their order. Returns { rows (Float32Array), n, cols }
function build(ctx, touches) {
  prepare(ctx);
  const n = touches.length, rows = new Float32Array(n * NC);
  for (let i = 0; i < n; i++) rowOf(ctx, touches[i], rows, i * NC);
  return { rows, n, cols: COLS };
}

// ---- reading a table
function tableOf(rows, n, cols) {
  const ci = Object.fromEntries(cols.map((c, i) => [c, i])), nC = cols.length;
  const get = (r, name) => rows[r * nC + ci[name]];
  const blockAt = (r, base) => { const b = {}, o = r * nC + base; for (let k = 0; k < FIELDS.length; k++) b[FIELDS[k]] = rows[o + k]; return b; };
  const block = (r, side, en, st, d) => blockAt(r, ci[`${side}_${en}_${st}_f${d}_why`]);
  return { rows, n, cols, ci, get, block, blockAt };
}
// prefix: "touches" (the events levels) or "touchesc" (the other chart levels, --chart)
function readTable(set, coin, dir = path.join(E.OUT_ROOT, set), prefix = "touches") {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, `${prefix}-${coin}.json`), "utf8"));
  const buf = fs.readFileSync(path.join(dir, `${prefix}-${coin}.f32`));
  return Object.assign(tableOf(new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4), meta.n, meta.cols), { meta });
}
// the target of a play as resolve takes it: a multiple of R, or { T } a price in ticks from the level
function targetOf(tab, r, side, en, target) {
  if (RMULT[target]) return RMULT[target];
  const col = target === "G3" ? "g3T" : target === "G4" ? `g4T_${side}_${en}` : target === "G5" ? `g5T_${side}_${en}` : target === "G6a" ? "g6aT" : "g6bT";
  return { T: tab.get(r, col) };
}
// one play's result with the box's other side and the next level reached before the stop (NaN when behind the fill)
function playOf(tab, r, side, en, st, d, target, b) {
  b = b || tab.block(r, side, en, st, d);
  const dir = tab.get(r, "side") * (side === "cont" ? 1 : -1), res = resolve(b, dir, targetOf(tab, r, side, en, target));
  if (res.why) return res;
  const reached = (T) => (Number.isNaN(T) || dir * (T - b.fillT) <= 0 ? NaN : dir * (b.favT - T) >= -EPS ? 1 : 0);
  res.boxOtherSide = reached(tab.get(r, "g3T"));
  res.nextLevelReached = reached(tab.get(r, `g4T_${side}_${en}`));
  res.tieMin = res.tie;
  res.minToTarget = target === "G1" && res.won ? b.g1At - b.fill : NaN;
  return res;
}

// the counts of a built table: per target the plays with a trade and without by reason, the outcomes, the raw rates of N1 with
// P1 at 1.5R at the next 1m open per side and window (all trades of the side, and the side as the first side only)
function summarize(tab) {
  const perTarget = {}, raw = {}, outcomes = { 0: 0, 1: 0, 2: 0, 3: 0 }, rel = { 0: 0, 1: 0, 2: 0, 3: 0 };
  let yoursRows = 0;
  for (const t of TARGETS) perTarget[t] = { plays: 0, trades: 0, won: 0, why: {} };
  const bump = (key, res, day) => { const o = raw[key] || (raw[key] = { n: 0, won: 0, touch: 0, tie: 0, sumR: 0, days: new Set() }); o.n++; o.won += res.won; o.touch += res.touch; o.tie += res.tie; o.sumR += res.R; o.days.add(day); };
  for (let r = 0; r < tab.n; r++) {
    outcomes[tab.get(r, "outcome")]++; rel[tab.get(r, "rel")]++;
    if (tab.get(r, "yours") === 1) yoursRows++;
    const w = tab.get(r, "wPlay"), day = tab.get(r, "day"), firstSide = tab.get(r, "firstSide");
    const precheck = [1, 3, 5, 7, 9].includes(tab.get(r, "w")) && (tab.get(r, "levelKind") === 1 || tab.get(r, "levelName") === 11 || tab.get(r, "levelName") === 12);
    const sideP = tab.get(r, "side");
    for (const { side, en, st, d, base } of BLOCKS) {
      const b = tab.blockAt(r, base), dir = sideP * (side === "cont" ? 1 : -1);
      for (const t of TARGETS) {
        const res = resolve(b, dir, targetOf(tab, r, side, en, t)), o = perTarget[t];
        o.plays++;
        if (res.why) { o.why[res.why] = (o.why[res.why] || 0) + 1; continue; }
        o.trades++; o.won += res.won;
        if (t === "G1" && en === "N1" && st === "P1" && d === 0) {
          const isFirst = firstSide === (side === "cont" ? 1 : 2);
          for (const k of [`${side}|all|all`, `${side}|all|${w}`]) bump(k, res, day);
          if (isFirst) for (const k of [`${side}|first|all`, `${side}|first|${w}`]) bump(k, res, day);
          if (precheck) bump(`${side}|precheck|all`, res, day);
          if (precheck && isFirst) bump(`${side}|precheckFirst|all`, res, day);
        }
      }
    }
  }
  for (const k of Object.keys(raw)) raw[k].days = raw[k].days.size;
  for (const t of TARGETS) perTarget[t].why = Object.fromEntries(Object.entries(perTarget[t].why).map(([k, v]) => [`${k} ${WHY[k]}`, v]));
  return { rows: tab.n, perTarget, outcomes, rel, yoursRows, rawN1P1G1: raw };
}

// ---- loading a coin
// the columns a master table gives this file, copied out so the big buffer is freed
function slimTable(tab, names) {
  const n = tab.n, nC = tab.cols.length, cols = {}, time = new Float64Array(n);
  for (let r = 0; r < n; r++) time[r] = EPOCH + tab.rows[r * nC + tab.CI.tmin] * MIN;
  for (const name of names) { const a = new Float64Array(n), k = tab.CI[name]; for (let r = 0; r < n; r++) a[r] = tab.rows[r * nC + k]; cols[name] = a; }
  return { n, time: (r) => time[r], get: (r, name) => cols[name][r] };
}
// the exchange's silences over [from, until), read from BTC's and ETH's minutes (rules.md 2026-10-31 13:30 and 22:00 point 3:
// 15 minutes of BTC, or 3 of both), for c.silences (its bothSilent kept for a cut, engine/silences.js cutAt). The end of the
// history is not a silence: the range stops at the earlier of the two coins' last minute
function silencesFrom(db, from, until) {
  const q = db.prepare("SELECT t FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const btc = q.all("BTC", from, until).map((r) => r.t), eth = q.all("ETH", from, until).map((r) => r.t);
  const end = (list) => (list.length ? list[list.length - 1] : from) + MIN;
  return SIL.silencesOfBoth(btc, eth, from, Math.min(until, end(btc), end(eth)));
}
// opts.chart: the touches are the other chart levels' (chart_touches.js eventsc-<coin>.jsonl), the levels of the context (G3,
// G4) stay the events levels, as lturn.js keeps its chart levels apart from them
function loadContext(set, coin, opts = {}) {
  const T = require("../../../../tools/find-setups.js");
  const L = require("../../../edge/lib/edge-lib.js");
  const { DatabaseSync } = require("node:sqlite");
  const from = Date.parse(E.SETS[set][0] + "T00:00:00Z"), to = Date.parse(E.SETS[set][1] + "T00:00:00Z"), until = to + 32 * DAY;
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  let c, b5, b15, b1h, b4h, b1d;
  try {
    c = minutesOf(db.prepare("SELECT t AS time, o AS open, h AS high, l AS low, c AS close FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 8 * DAY, until));
    c.silences = silencesFrom(db, from - 8 * DAY, until);
    b5 = T.load(db, coin, "5m", from - 20 * DAY, until);
    b15 = T.load(db, coin, "15m", from - 20 * DAY, until);
    // the higher timeframes of the gaps the 5m chart draws (N6), far enough back for an old gap still standing
    ({ b1h, b4h, b1d } = loadFvgCandles(db, coin, from, until));
  } finally { db.close(); }
  const levels = [], touches = [], touchOf = new Map();
  const file = path.join(E.OUT_ROOT, set, `events-${coin}.jsonl`);
  const text = fs.readFileSync(file, "utf8");
  for (let a = 0; a < text.length;) {
    let z = text.indexOf("\n", a);
    if (z < 0) z = text.length;
    if (text.startsWith('{"kind":"level"', a)) { const e = JSON.parse(text.slice(a, z)); levels.push({ id: e.id, name: e.name, price: e.price, side: e.side, born: e.born, expire: e.expire, touch: null }); }
    else if (text.startsWith('{"kind":"touch"', a)) { const e = JSON.parse(text.slice(a, z)); if (!opts.chart) touches.push(e); touchOf.set(e.level, e.tTouch); }
    a = z + 1;
  }
  if (opts.chart) for (const e of CT.readEvents(CT.fileOf(set, coin))) touches.push(e);
  for (const lv of levels) if (touchOf.has(lv.id)) lv.touch = touchOf.get(lv.id);
  const windows = new Map();
  for (const w of E.windowsBetween(from - 3 * DAY, to + 3 * DAY)) windows.set(`${w.w}|${w.day}`, w);
  const tab5 = slimTable(L.read(coin, "5m", V2), ["close", "swLegFrom", "swLegTo", ...LIQ_UP, ...LIQ_DN]);
  const tab1h = slimTable(L.read(coin, "1h", V2), ["swLegFrom", "swLegTo"]);
  return { ctx: { coin, set, from, to, c, b5, b15, b1h, b4h, b1d, tab5, tab1h, levels, windows, tick: tickOf(c, from) }, touches };
}
// the 1H, 4H and Daily candles of the drawn gaps: 60, 200 and 800 days before the set (a Daily gap can stand for years)
const FVG_BACK = { "1h": 60, "4h": 200, "1d": 800 };
function loadFvgCandles(db, coin, from, until) {
  const T = require("../../../../tools/find-setups.js");
  return { b1h: T.load(db, coin, "1h", from - FVG_BACK["1h"] * DAY, until), b4h: T.load(db, coin, "4h", from - FVG_BACK["4h"] * DAY, until), b1d: T.load(db, coin, "1d", from - FVG_BACK["1d"] * DAY, until) };
}

// the arguments: <set> <coin> [--chart]. prefix: the table written, touches or touchesc (the other chart levels)
function argsOf(argv) {
  const chart = argv.includes("--chart"), [set, coin] = argv.filter((a) => !a.startsWith("--"));
  return { set, coin, chart, prefix: chart ? "touchesc" : "touches" };
}

function main() {
  const { set, coin, chart, prefix } = argsOf(process.argv.slice(2));
  if (!E.SETS[set] || !E.COINS.includes(coin)) { console.error("usage: node touches.js <learning|validation|exam> <coin> [--chart]"); process.exit(2); }
  const t0 = Date.now();
  const { ctx, touches } = loadContext(set, coin, { chart });
  const loaded = Date.now();
  const { rows, n } = build(ctx, touches);
  const built = Date.now();
  const dir = path.join(E.OUT_ROOT, set);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${prefix}-${coin}.f32`), Buffer.from(rows.buffer, rows.byteOffset, rows.byteLength));
  const T = require("../../../../tools/find-setups.js");
  let commit = null, st = null;
  try { commit = execSync("git rev-parse --short HEAD", { cwd: path.join(__dirname, "..", "..", "..", ".."), stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { commit = null; }
  try { st = fs.statSync(T.HISTORY); } catch (e) { st = null; }
  const counts = summarize(tableOf(rows, n, COLS));
  const summary = Object.assign({ coin, set, from: E.SETS[set][0], to: E.SETS[set][1], built: new Date().toISOString(), commit, seed: "none, deterministic",
    fingerprint: st ? { history: T.HISTORY, size: st.size, mtime: new Date(st.mtimeMs).toISOString(), master: V2 } : null, n, tick: ctx.tick, minutes: ctx.c.n, levels: ctx.levels.length, badPrints: ctx.badPrints || 0,
    loadSec: +((loaded - t0) / 1000).toFixed(1), buildSec: +((built - loaded) / 1000).toFixed(1) }, counts, { why: WHY, cols: COLS });
  summary.runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
  if (chart) Object.assign(summary, { table: prefix, names: NAMES_ALL });
  fs.writeFileSync(path.join(dir, `${prefix}-${coin}.json`), JSON.stringify(summary));
  const g1 = counts.perTarget.G1;
  console.log(`${set} ${coin}${chart ? " " + prefix : ""}: ${n} rows, ${g1.trades} plays with a trade at 1.5R of ${g1.plays}, ${summary.runtimeSec}s (load ${summary.loadSec}, build ${summary.buildSec})`);
}

if (require.main === module) main();
module.exports = { argsOf, NAMES_ALL, REL, silencesFrom, swingPointsOf, drawnFvgIndex, nearestDrawnFvg, legInto, cleanContext, loadFvgCandles, FVG_TFS, FVG_BACK, SWING_LEN, BLOCKS, BASE, build, prepare, loadContext, rowOf, playOne, newBlock, resolve, playOf, targetOf, summarize, readTable, tableOf, minutesOf, tree, first, range, pivotsOf, chochsOf, tickOf, snapTo, cleanPrice, berlinOk, berlinOffsetHours, nearestLevel, nearestLiquidity, otherSide, lastRow, COLS, CI, NC, FIELDS, SIDES, ENTRIES, STOPS, TARGETS, FILLS, WHY, NAMES, EPS, CAPN, EPOCH, V2 };
