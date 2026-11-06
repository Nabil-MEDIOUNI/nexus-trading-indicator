// The trader's idea factors (docs/catalogue.json kind trader_ideas, codes.ideas and codes.idea_states, rules.md 2026-11-01
// 15:40 point 3, tasks 3.14 to 3.22 of docs/tasks.json, 2026-11-04 03:54 for top down and the chain). For one set, one coin
// and one table (a part of the liquidity turn, lturn.js, the level geometry, touches.js, top down, topdown.js, or the chain,
// htfchain.js) it writes beside that table one row of idea states per row of it, every state read only from what is known at
// that row's signal candle close.
//
// The codes. Each factor's states in the catalogue's order, coded from 1 (STATES), 0 is unknown: the catalogue's own
// "unknown" state where it has one (I01, I03a, I03b, I11) and every other row whose data is missing (no signal, no candle, an
// ATR not yet warm). The state's words are the catalogue's idea_states.
//
// The rows written.
//   lturn   one row per lturn row, read at its CHoCH close (tChoch, the signal of the first trade). The second trade (T2) is
//           the second try on the same take and turn: it keeps the states read at the first signal, known before its own, so
//           nothing is read late. A row with no CHoCH (rowWhy not 0) is all unknown
//   touches one row per touch row, read at each side's and entry's own signal (sig_<side>_<entry>): a slot of columns
//           <side>_<entry>_<factor> per signal, all unknown where that side and entry have no signal. I11 once per row, at
//           the take's minute
//   topdown one row per topdown row, read at its trigger candle's close (tSig): the 14 factors the catalogue applies to top
//           down (TD_CODES and I07). The trigger candle is the trigger's own timeframe candle closing at tSig (the candles
//           topdown.js reads), I06a its body over that timeframe's 14 ATR, I06b an FVG of that timeframe from the leg's origin
//           candle (tOrigin) known by the signal. These rows have no take: the 15m ATR of I04 is read at the signal, and I11 at
//           the signal minute (the 1m candle closing at the signal)
//   htfchain one row per htfchain row, read at its CHoCH close (tChoch): the 12 factors of the chain (HC_CODES and I07), as
//           top down reads them. A row with no CHoCH (rowWhy not 0) is all unknown
// Two factors depend on the cell and not only on the row: I07 on the cell's stop (its R) and I10 on the cell's target. The row
// holds what they read at the signal and cellI07 and cellI10 below give a cell's code from it and the cell's block:
//   i07T   the nearest level untaken by the signal the trade's way beyond the entry, in ticks from the row's level (NaN none).
//          lturn: i07T_E1 to i07T_E4 for the first trade's entries (the limit, E4 the signal candle close), and
//          i07T_T2_<entry>_<wait>_<stop> for each second trade block, read at that block's own signal (sigC_T2_E4_W0_<stop> its
//          signal candle close for the market). touches: <side>_<entry>_i07T, <side>_<entry>_sigC the signal candle close.
//          topdown and htfchain: i07T_<entry> per entry (from refPrice), the entry the block's limit (limT, the same for
//          every stop of the entry) or for top down's market entry "close" the trigger candle close (cCloseT). The level
//          depends on the entry only, so one column per entry serves every stop: topdownCell and chainCell give a block's
//          I07 from it and the block's own stop
//   i10take 1 when the level taken lies near a round number, 0 when not. i10step: the round step's power of ten at the signal
//
// How each factor is read (the edges: lower bound included, upper bound left out. "Within" a time is at most that time):
//   I01  the reference coin (BTC, ETH for BTC) and its own level: an events level has the same id on every coin (its name and
//        its birth, the clock's), a chart level of LTA or LTH (lturn_levels.js) is the reference's take of the same code in
//        the same window, day and take relation, read from its own table of the part (at any hour: of the same code and day,
//        the take nearest to this coin's take among those by the signal). AnyH and AnyL read the window's group of levels on
//        that side. Only a touch whose minute closed by the signal counts. Unknown: the reference has no candle in the window
//        holding the take, or no such level
//   I02  the other coins with candles that Nexus day, each counted when a touch of its own same level lies within 15 minutes
//        of this coin's take and its minute closed by the signal
//   I03a BTC's master 5m row closed by the signal (sw_1d, sw_4h, sw_1h, the Daily, 4H and 1H swing). Unknown: no such row in
//        the 30 minutes before the signal (a BTC hole) or a value missing
//   I03b BTC's last 15m CHoCH closed by the signal (engine/market.js internalStructureSeries, pivots of 1, the 15m candles
//        with the bad prints cut, as lturn.js reads them). Recent: closed under 60 minutes before. Unknown: none in 7 days or
//        no BTC 15m candle closed in the 30 minutes before the signal
//   I04  the five opens, each the first 1m open at or after its moment and before the signal: New York midnight (the last
//        00:00 on the New York clock before the signal), the UTC Daily, Weekly (Monday) and Monthly candle's start, the
//        latest killzone window opened before the signal. Near: under 0.5 of the 15m ATR from New York midnight's open
//   I05a the 5m candles (the bad prints cut) from the one holding the take to the last closed by the signal
//   I05b the furthest 1m extreme beyond the level from the take's minute to the signal, over the 15m ATR
//   I05c the minutes from the take's minute to the CHoCH close
//   I06a the CHoCH candle's body over the 14 ATR of its own timeframe at that candle
//   I06b an FVG of the CHoCH's timeframe (engine/fvg.js, the trader's definition) in the trade's direction whose first candle
//        is at or after the candle holding the extreme against the trade (the swept extreme on the turn, from the take to the
//        signal) and whose third candle closed by the signal
//   I07  the events levels and the chart levels of every code (lturn_levels.js: the swing points of 5m to Daily among them),
//        each standing (born by the signal, not expired) and not touched before the signal by engine/level-ledger.js
//   I08a, I08b  the Daily and 4H 14 ATR (Wilder) of the history's candles, read back before the set's start
//   I08c the Asia boxes (engine/killzone-setups.js sessionBoxes on the history's 5m candles, read back before the set's start)
//   I09a, I09b  the events' PWH and PWL, PDH and PDL standing at the signal, touched before it
//   I09c the New York clock at the signal candle close
//   I09d the history's Daily candles closed by the signal
//   I10  the step from the signal candle close, near: under 5 percent of a step from a multiple of it
//   I11  the perpetual's 1m close against the spot 1m close at the take's minute, the perpetual candles opened read only from
//        perp_fetch.py's store (NEXUS_PERP overrides it). No store or no perpetual candle that minute: unknown. The validation
//        and the exam hold no perpetual candles: written, never judged (the file's judged list says so)
// Run:
//   node cockpit/research/autopsy/09_concepts/02_common/ideas.js <set> <coin> [--part=LT|LTX|LTA|LTAX|LTH|LTHX|touches|touchesc|
//     topdown|htfchain]
// (touchesc: the touch rows of the 26 other chart levels, touches.js --chart, read as touches, I01 and I02 by the other coins'
// chart_touches.js events)
// (topdown, htfchain: the table of topdown.js or htfchain.js, its candles loaded as topdown.js loads them, no other coin read)
// Reads <E.OUT_ROOT>/<set>/<table>-<coin>.f32 and .json, every coin's events-<coin>.jsonl of the set (and their tables of the
// part for the chart levels), the history read only, BTC's master table, and writes ideas-<table>-<coin>.f32 (Float32, n rows
// times cols) and ideas-<table>-<coin>.json (the columns, the codes, the counts per state). A table not built is skipped.
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("./events.js");
const X = require("./touches.js");
const LT = require("./lturn.js");
const CT = require("./chart_touches.js");
const LV = require("./lturn_levels.js");
const TD = require("./topdown.js");
const HC = require("./htfchain.js");
const M = require("../../../../engine/market.js");
const FVG = require("../../../../engine/fvg.js");
const K = require("../../../../engine/killzone-setups.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, H4 = 4 * HOUR, DAY = 24 * HOUR, WEEK = 7 * DAY;
const EPOCH = X.EPOCH;
const HOLE = 30 * MIN; // BTC with no closed row or candle in the 30 minutes before the signal: a hole, unknown

// ---- the states, in the catalogue's order (docs/catalogue.json codes.idea_states), coded from 1. 0 is unknown
const STATES = {
  I01: ["ref_first", "ref_later", "ref_not"],
  I02: ["alone", "few", "many", "most"],
  I03a: ["3", "2", "1", "0", "self"],
  I03b: ["with_recent", "with_old", "against_recent", "against_old", "self"],
  I04: ["near_midnight", "all5", "three_four", "one_two", "none"],
  I05a: ["wick", "closed_back", "closed_held"],
  I05b: ["u0.25", "0.25to0.5", "0.5to1", "o1"],
  I05c: ["u15", "15to60", "60to240", "o240"],
  I06a: ["u0.5", "0.5to1", "1to1.5", "o1.5"],
  I06b: ["yes", "no"],
  I07: ["u0.5", "0.5to1", "1to1.5", "1.5to2", "2to3", "o3", "none"],
  I08a: ["low", "normal", "high"],
  I08b: ["low", "normal", "high"],
  I08c: ["tight", "normal", "wide"],
  I09a: ["none", "high", "low", "both"],
  I09b: ["none", "high", "low", "both"],
  I09c: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
  I09d: ["with1", "with2", "with3plus", "against1", "against2", "against3plus", "flat"],
  I10: ["take", "target", "both", "neither"],
  I11: ["below_far", "below", "flat", "above", "above_far"],
};
const WITH_UNKNOWN = ["I01", "I03a", "I03b", "I11"]; // the factors whose catalogue list ends with its own "unknown" state
const code = (f, s) => { const k = STATES[f].indexOf(s); if (k < 0) throw new Error(`no state ${f}.${s}`); return k + 1; };
const stateOf = (f, k) => (k >= 1 && k <= STATES[f].length ? STATES[f][k - 1] : "unknown");
// a value in bands: edges ascending, the lower bound included, the upper left out. The k-th state (from 1), 0 when not a number
const band = (x, edges) => { if (!Number.isFinite(x)) return 0; let k = 0; while (k < edges.length && x >= edges[k]) k++; return k + 1; };

// ---- small readers
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const lastClosed = (bars, ms, T) => at(bars, T - ms + 1) - 1; // the last candle of length ms closed at or before T, -1 none
const lastAtOrBefore = (arr, T) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] <= T) lo = m + 1; else hi = m; } return lo - 1; };
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
// the 14 ATR (Wilder), as engine/features.js and engine/fvg.js: NaN in the first 14 candles
function atrSeries(bars, len = 14) {
  const out = new Float64Array(bars.length).fill(NaN);
  let a = null;
  for (let i = 1; i < bars.length; i++) {
    const tr = Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - bars[i - 1].close), Math.abs(bars[i].low - bars[i - 1].close));
    a = a === null ? tr : (a * (len - 1) + tr) / len;
    if (i >= len) out[i] = a;
  }
  return out;
}
// the 15m 14 ATR at the last 15m candle closed at or before t (rules.md 15:40 point 3), NaN when none
function atrAt(bars, atr, ms, t) { const k = lastClosed(bars, ms, t); return k >= 0 ? atr[k] : NaN; }
// the first 1m open at or after t and before T, NaN when none (c: touches.js minutesOf)
function openAt(c, t, T) { const i = c.idx(t); return i < c.n && c.time[i] < T ? c.open[i] : NaN; }
// the close of the last 1m candle before T (the signal candle's close: every candle is built from its minutes), NaN when none
function closeBefore(c, T) { const i = c.idx(T) - 1; return i >= 0 ? c.close[i] : NaN; }

// ---- I01 SMT divergence. ref: null (no reference coin) or { candle (a candle in the window of the take), exists (the level),
// touches (its touches of the matching level, ms, any order) }
function i01(ref, take, T) {
  if (!ref || !ref.candle || !ref.exists) return 0;
  const counted = ref.touches.filter((t) => t != null && t < T); // the touch minute closed by T
  if (!counted.length) return code("I01", "ref_not");
  return Math.min(...counted) <= take ? code("I01", "ref_first") : code("I01", "ref_later");
}
// ---- I02 the market wide take. others: for each other coin with candles that day, its touches of its own same level
function i02(others, take, T) {
  if (!others) return 0;
  let n = 0;
  for (const list of others) if (list.some((t) => t != null && t < T && Math.abs(t - take) <= 15 * MIN)) n++;
  return band(n, [1, 4, 8]);
}
// ---- I03a BTC's bias. row: null (no row) or { d, h4, h1 } the swing of BTC's last master row and its close time `closed`
function i03a(isBtc, row, T, dir) {
  if (isBtc) return code("I03a", "self");
  if (!row || !(T - row.closed < HOLE) || ![row.d, row.h4, row.h1].every(Number.isFinite)) return 0;
  const n = [row.d, row.h4, row.h1].filter((v) => Math.sign(v) === dir).length;
  return code("I03a", String(n));
}
// ---- I03b BTC's last 15m CHoCH. S: { barClose (the 15m candles' close times), close, dir (BTC's CHoCHs, oldest first) }
function i03b(isBtc, S, T, dir) {
  if (isBtc) return code("I03b", "self");
  if (!S) return 0;
  const kb = lastAtOrBefore(S.barClose, T);
  if (kb < 0 || !(T - S.barClose[kb] < HOLE)) return 0;
  const k = lastAtOrBefore(S.close, T);
  if (k < 0 || T - S.close[k] > 7 * DAY) return 0;
  const recent = T - S.close[k] < 60 * MIN, w = S.dir[k] === dir;
  return code("I03b", `${w ? "with" : "against"}_${recent ? "recent" : "old"}`);
}
// a CHoCH index of 15m candles (lturn.js prepare's way): the CHoCH closes and directions, oldest first
function chochIndex(bars, ms) {
  const it = M.internalStructureSeries(bars, 1), close = [], dir = [];
  for (let i = 0; i < bars.length; i++) if (it[i] && it[i].event && it[i].isChoch) { close.push(bars[i].time + ms); dir.push(it[i].dir); }
  return { barClose: Float64Array.from(bars.map((b) => b.time + ms)), close: Float64Array.from(close), dir: Int8Array.from(dir) };
}
// ---- I04 opening prices
// the last New York midnight strictly before T
function nyMidnightBefore(T) {
  const d = Date.parse(isoDay(T - M.nyOffsetHours(T) * HOUR) + "T00:00:00Z");
  const t = E.utcOf(d, 0);
  return t < T ? t : E.utcOf(d - DAY, 0);
}
// the moments of the five opens before T, in the catalogue's order: New York midnight, Daily, Weekly, Monthly, the killzone
function opensBefore(T, kzOpens) {
  const day = T - (T % DAY) < T ? T - (T % DAY) : T - (T % DAY) - DAY;
  const wk = (t) => t - ((t - 4 * DAY) % WEEK); // Monday 00:00 UTC, as events.js aggregate
  const week = wk(T) < T ? wk(T) : wk(T) - WEEK;
  const d0 = new Date(T), m0 = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1);
  const month = m0 < T ? m0 : Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() - 1, 1);
  const k = kzOpens ? (() => { let lo = 0, hi = kzOpens.length; while (lo < hi) { const m = (lo + hi) >> 1; if (kzOpens[m] < T) lo = m + 1; else hi = m; } return lo - 1; })() : -1;
  return [nyMidnightBefore(T), day, week, month, k >= 0 ? kzOpens[k] : NaN];
}
// opens: the five prices (NaN missing), close: the signal candle close, atr15: the 15m ATR at the take
function i04(opens, close, atr15, dir) {
  if (opens.length !== 5 || !opens.every(Number.isFinite) || !Number.isFinite(close) || !Number.isFinite(atr15)) return 0;
  if (Math.abs(close - opens[0]) < 0.5 * atr15) return code("I04", "near_midnight");
  const n = opens.filter((o) => dir * (o - close) > 0).length; // a long buys under the open, a short sells over it
  return code("I04", n === 5 ? "all5" : n >= 3 ? "three_four" : n >= 1 ? "one_two" : "none");
}
// ---- I05a the take's kind. b5: the 5m candles, L the level, side 1 a high, sigClose the signal candle close
function i05a(b5, L, side, take, T, sigClose) {
  if (!Number.isFinite(sigClose)) return 0;
  let closedBeyond = false;
  for (let j = at(b5, take - M5 + 1); j < b5.length && b5[j].time + M5 <= T; j++) if (side * (b5[j].close - L) > 0) { closedBeyond = true; break; }
  if (!closedBeyond) return code("I05a", "wick");
  return side * (sigClose - L) > 0 ? code("I05a", "closed_held") : code("I05a", "closed_back");
}
// ---- I05b the take's depth: the furthest 1m extreme beyond the level from the take's minute to T, over the 15m ATR
function i05b(c, L, side, take, T, atr15) {
  const ia = c.idx(take), iz = c.idx(T);
  if (iz <= ia || !(atr15 > 0)) return 0;
  const ext = X.range(side === 1 ? c.hiT : c.loT, ia, iz);
  return band(Math.max(0, side * (ext - L)) / atr15, [0.25, 0.5, 1]);
}
// ---- I05c the take to the turn
const i05c = (take, T) => (T >= take ? band((T - take) / MIN, [15, 60, 240]) : 0);
// ---- I06a the turn's body: the trigger candle i of bars, atr its timeframe's ATR series
const i06a = (bars, atr, i) => (i >= 0 && i < bars.length && atr[i] > 0 ? band(Math.abs(bars[i].close - bars[i].open) / atr[i], [0.5, 1, 1.5]) : 0);
// ---- I06b the turn's FVG. fvgs: engine/fvg.js fvgs of the trigger's timeframe, legFrom: the open of the candle holding the
// extreme against the trade
function i06b(fvgs, legFrom, T, dir) {
  if (!Number.isFinite(legFrom)) return 0;
  return fvgs.some((z) => z.dir === dir && z.t1 >= legFrom && z.knownAt <= T) ? code("I06b", "yes") : code("I06b", "no");
}
// ---- I07 room to run: levelT the nearest untaken level's price (NaN none), entry and stop prices (any unit, the same)
function i07Code(level, entry, stop, dir) {
  if (!Number.isFinite(entry) || !Number.isFinite(stop) || entry === stop) return 0;
  if (!Number.isFinite(level)) return code("I07", "none");
  return band((dir * (level - entry)) / Math.abs(entry - stop), [0.5, 1, 1.5, 2, 3]);
}
// the nearest level untaken at each query: pool [{ price, born, expire, touch (ms or null) }], queries [{ T, dir, price }].
// A level stands at T when born <= T < expire and it was not touched before T (its touch minute not closed by T: touch >= T).
// One sweep over the queries in time, the standing prices kept sorted. Returns the prices (NaN none) in the queries' order
function roomOf(pool, queries) {
  const out = new Float64Array(queries.length).fill(NaN);
  const gone = (lv) => Math.min(lv.expire == null ? Infinity : lv.expire, lv.touch == null ? Infinity : lv.touch + 1); // stands while T < gone
  const byBorn = pool.slice().sort((a, b) => a.born - b.born), byGone = pool.slice().sort((a, b) => gone(a) - gone(b));
  const order = queries.map((q, i) => i).sort((a, b) => queries[a].T - queries[b].T);
  const prices = [], added = new Set(), done = new Set();
  const pos = (p) => { let lo = 0, hi = prices.length; while (lo < hi) { const m = (lo + hi) >> 1; if (prices[m] < p) lo = m + 1; else hi = m; } return lo; };
  let ib = 0, ig = 0;
  for (const qi of order) {
    const q = queries[qi];
    while (ib < byBorn.length && byBorn[ib].born <= q.T) { const lv = byBorn[ib++]; if (!done.has(lv) && gone(lv) > q.T) { prices.splice(pos(lv.price), 0, lv.price); added.add(lv); } else done.add(lv); }
    while (ig < byGone.length && gone(byGone[ig]) <= q.T) { const lv = byGone[ig++]; if (added.has(lv)) { prices.splice(pos(lv.price), 1); added.delete(lv); } done.add(lv); }
    if (!Number.isFinite(q.price)) continue;
    if (q.dir === 1) { let lo = 0, hi = prices.length; while (lo < hi) { const m = (lo + hi) >> 1; if (prices[m] <= q.price) lo = m + 1; else hi = m; } if (lo < prices.length) out[qi] = prices[lo]; }
    else { const k = pos(q.price) - 1; if (k >= 0) out[qi] = prices[k]; }
  }
  return out;
}
// ---- I08 the volatility regime: the ATR at the last candle closed by T against the mean of the n before it
function regime(bars, atr, ms, T, n) {
  const k = lastClosed(bars, ms, T);
  if (k - n < 0) return NaN;
  let s = 0;
  for (let j = k - n; j < k; j++) { if (!Number.isFinite(atr[j])) return NaN; s += atr[j]; }
  return s > 0 && Number.isFinite(atr[k]) ? atr[k] / (s / n) : NaN;
}
const i08a = (b1d, atr1d, T) => band(regime(b1d, atr1d, DAY, T, 30), [0.8, 1.2]);
const i08b = (b4h, atr4h, T) => band(regime(b4h, atr4h, H4, T, 180), [0.8, 1.2]);
// boxes: the Asia boxes { end, high, low } oldest end first, ends their end times (made from boxes when left out)
function i08c(boxes, T, ends) {
  const k = lastAtOrBefore(ends || boxes.map((b) => b.end), T);
  if (k < 20) return 0;
  let s = 0;
  for (let j = k - 20; j < k; j++) s += boxes[j].high - boxes[j].low;
  return s > 0 ? band((boxes[k].high - boxes[k].low) / (s / 20), [0.7, 1.3]) : 0;
}
// ---- I09a, I09b the week's and the day's levels: hi and lo the levels of the high's and the low's name, oldest born first (one
// period after the other, so the last born by T is the one standing when it has not expired)
function i09ab(f, hi, lo, T) {
  const standing = (list) => { let lo2 = 0, hi2 = list.length; while (lo2 < hi2) { const m = (lo2 + hi2) >> 1; if (list[m].born <= T) lo2 = m + 1; else hi2 = m; } const lv = list[lo2 - 1]; return lv && T < lv.expire ? lv : null; };
  const h = standing(hi), l = standing(lo);
  if (!h || !l) return 0;
  const used = (lv) => lv.touch != null && lv.touch < T;
  return code(f, used(h) && used(l) ? "both" : used(h) ? "high" : used(l) ? "low" : "none");
}
// ---- I09c the New York day of T
const i09c = (T) => ((new Date(T - M.nyOffsetHours(T) * HOUR).getUTCDay() + 6) % 7) + 1;
// ---- I09d the Daily run
function i09d(b1d, T, dir) {
  const k = lastClosed(b1d, DAY, T);
  if (k < 0) return 0;
  const sg = (b) => Math.sign(b.close - b.open), s = sg(b1d[k]);
  if (s === 0) return code("I09d", "flat");
  let n = 1;
  while (n < 3 && k - n >= 0 && sg(b1d[k - n]) === s) n++;
  return code("I09d", `${s === dir ? "with" : "against"}${n === 3 ? "3plus" : n}`);
}
// ---- I10 round numbers: the step's power of ten from a price, near a multiple of the step
const stepPow = (close) => (close > 0 ? Math.floor(Math.log10(close) + 1e-12) - 1 : NaN);
const stepOf = (k) => Number(`1e${k}`);
function nearRound(p, k) {
  if (!Number.isFinite(p) || !Number.isFinite(k)) return NaN;
  const step = stepOf(k), d = Math.abs(p - Math.round(p / step) * step);
  return d < 0.05 * step - 1e-9 * step ? 1 : 0;
}
function i10Code(takeNear, targetNear) {
  if (!(takeNear === 0 || takeNear === 1) || !(targetNear === 0 || targetNear === 1)) return 0;
  return code("I10", takeNear && targetNear ? "both" : takeNear ? "take" : targetNear ? "target" : "neither");
}
// ---- I11 the perpetual's premium
const i11 = (perp, spot) => (Number.isFinite(perp) && spot > 0 ? band(((perp - spot) * 100) / spot, [-0.15, -0.05, 0.05, 0.15]) : 0);
// the factors judged on a set: I11 on the learning years only, the validation and the exam hold no perpetual candles (written,
// never judged), and only from a complete perpetual store (perpComplete, perpReader's complete). Every other factor on every set
const judgedOf = (set, perpComplete = true) =>
  Object.fromEntries(Object.keys(STATES).map((f) => [f, f !== "I11" || (perpComplete && ["learning", "discovery", "confirmation"].includes(set))]));

// ---- the cell's codes of I07 and I10 from a row of this table and the cell's block
// lturn: ideas (tableOf of this file), lt (lturn.js tableOf), r the row, the cell's trade, entry, wait, stop and target
function lturnCell(ideas, lt, r, trade, entry, wait, stop, target) {
  const b = lt.block(r, trade, entry, wait, stop), dir = lt.get(r, "side");
  if (b.why) return { I07: 0, I10: 0 };
  const key = LT.blockKey(trade, entry, wait, stop);
  const entryT = entry !== "E4" ? b.limT : trade === "T1" ? lt.get(r, "cCloseT") : ideas.get(r, `sigC_${key}`);
  const levelT = trade === "T1" ? ideas.get(r, `i07T_${entry}`) : ideas.get(r, `i07T_${key}`);
  const I07 = i07Code(levelT, entryT, b.stopT, dir);
  const tg = LT.targetOf(lt, r, b, target), tick = lt.get(r, "tick"), L = lt.get(r, "levelPrice");
  const targetT = typeof tg === "number" ? entryT + dir * tg * Math.abs(entryT - b.stopT) : tg.T;
  const I10 = i10Code(ideas.get(r, "i10take"), nearRound(L + targetT * tick, ideas.get(r, "i10step")));
  return { I07, I10 };
}
// touches: the same from the touch row, side (cont or rev), entry, stop, fill delay and target
function touchCell(ideas, tt, r, side, entry, stop, d, target) {
  const b = tt.block(r, side, entry, stop, d), dir = tt.get(r, "side") * (side === "cont" ? 1 : -1), s = `${side}_${entry}`;
  if (b.why) return { I07: 0, I10: 0 };
  const lim = tt.get(r, `limT_${s}`), entryT = Number.isFinite(lim) ? lim : ideas.get(r, `${s}_sigC`);
  const I07 = i07Code(ideas.get(r, `${s}_i07T`), entryT, b.stopT, dir);
  const tg = X.targetOf(tt, r, side, entry, target), tick = tt.get(r, "tick"), L = tt.get(r, "levelPrice");
  const targetT = typeof tg === "number" ? entryT + dir * tg * Math.abs(entryT - b.stopT) : tg.T;
  const I10 = i10Code(ideas.get(r, `${s}_i10take`), nearRound(L + targetT * tick, ideas.get(r, `${s}_i10step`)));
  return { I07, I10 };
}
// top down: ideas (tableOf of this file), td (topdown.js tableOf), r the row, the cell's entry and stop. The chain: hc
// (htfchain.js tableOf) and the cell's entry (its stop is the leg's origin). Neither reads I10 (not applied to these kinds)
function topdownCell(ideas, td, r, entry, stop) {
  const b = td.block(r, entry, stop);
  if (b.why) return { I07: 0 };
  const entryT = entry === "close" ? td.get(r, "cCloseT") : b.limT;
  return { I07: i07Code(ideas.get(r, `i07T_${entry}`), entryT, b.stopT, td.get(r, "side")) };
}
function chainCell(ideas, hc, r, entry) {
  const b = hc.block(r, entry);
  if (b.why) return { I07: 0 };
  return { I07: i07Code(ideas.get(r, `i07T_${entry}`), b.limT, b.stopT, hc.get(r, "side")) };
}

// ---- the columns
const LT_CODES = ["I01", "I02", "I03a", "I03b", "I04", "I05a", "I05b", "I05c", "I06a", "I06b", "I08a", "I08b", "I08c", "I09a", "I09b", "I09c", "I09d", "I11"];
const T2_KEYS = LT.BLOCKS.filter((b) => b.t === "T2").map((b) => b.key);
const LT_COLS = LT_CODES.concat(["i07T_E1", "i07T_E2", "i07T_E3", "i07T_E4"], T2_KEYS.map((k) => `i07T_${k}`), T2_KEYS.filter((k) => k.includes("_E4_")).map((k) => `sigC_${k}`), ["i10take", "i10step"]);
const TOUCH_SLOT = ["I01", "I02", "I03a", "I03b", "I04", "I05a", "I05b", "I08a", "I08b", "I08c", "I09a", "I09b", "I09c", "I09d", "i07T", "sigC", "i10take", "i10step"];
const SLOTS = [];
for (const side of X.SIDES) for (const en of X.ENTRIES) SLOTS.push(`${side}_${en}`);
const TOUCH_COLS = SLOTS.flatMap((s) => TOUCH_SLOT.map((f) => `${s}_${f}`)).concat(["I11"]);
// top down and the chain (rules.md 2026-11-04 03:54): the catalogue's factors of each kind, I07 per entry
const TD_CODES = ["I03a", "I03b", "I04", "I06a", "I06b", "I08a", "I08b", "I08c", "I09a", "I09b", "I09c", "I09d", "I11"];
const HC_CODES = TD_CODES.filter((f) => f !== "I06a" && f !== "I06b");
const TD_COLS = TD_CODES.concat(TD.ENTRIES.map((en) => `i07T_${en}`));
const HC_COLS = HC_CODES.concat(HC.ENTRIES.map((en) => `i07T_${en}`));
const factorOfCol = (col) => { const f = col.split("_").pop(); return STATES[f] ? f : null; };

// ---- the context of the ideas. ix: { coin, isBtc, tick, c (the 1m candles, bad prints cut, touches.js minutesOf), b5, b15
// (the 5m and 15m candles, bad prints cut), b4h, b1d (the history's, read back before the set), asia (the Asia boxes, oldest
// end first), levels (the events levels { id, name, levelKind, ownerDay, price, side, born, expire, touch }), chart (the chart
// levels of every code, lturn_levels.js instances), windows (lturn.js contextOf's Map "w|day"), struct (lturn.js prepare's,
// the CHoCH timeframes of the part), ref (the reference coin's matching data, see refData), others (the other coins'), btc
// ({ row(T) BTC's last master 5m row closed by T or null, s15 a chochIndex of its 15m candles }), perp (minute ms -> the
// perpetual's close or NaN, or null) }
function prepareIdeas(ix) {
  ix.atr15 = atrSeries(ix.b15);
  ix.atr4h = atrSeries(ix.b4h || []);
  ix.atr1d = atrSeries(ix.b1d || []);
  ix.kzOpens = Float64Array.from([...ix.windows.values()].filter((w) => w.kz || [1, 3, 5, 7, 9].includes(w.w)).map((w) => w.open).sort((a, b) => a - b));
  ix.winList = [...ix.windows.values()].sort((a, b) => a.open - b.open);
  ix.asiaEnd = Float64Array.from((ix.asia || []).map((b) => b.end));
  ix.byName = new Map();
  ix.kzByDay = new Map();
  for (const lv of ix.levels.slice().sort((a, b) => a.born - b.born)) {
    if (!ix.byName.has(lv.name)) ix.byName.set(lv.name, []);
    ix.byName.get(lv.name).push(lv);
    if (lv.levelKind === "kz") { if (!ix.kzByDay.has(lv.ownerDay)) ix.kzByDay.set(lv.ownerDay, []); ix.kzByDay.get(lv.ownerDay).push(lv); }
  }
  ix.byTouch = new Map();
  for (const lv of ix.levels.concat(ix.chart || [])) if (lv.touch != null) { if (!ix.byTouch.has(lv.touch)) ix.byTouch.set(lv.touch, []); ix.byTouch.get(lv.touch).push(lv); }
  ix.pool = ix.levels.concat(ix.chart || []);
  ix.fvg = {};
  ix.atrTf = {};
  return ix;
}
// the window (of the ten) holding t: "w|day", null when none
function windowKeyAt(ix, t) {
  const L = ix.winList;
  let lo = 0, hi = L.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].open <= t) lo = m + 1; else hi = m; }
  for (let k = lo - 1; k >= 0 && k >= lo - 3; k--) if (L[k].open <= t && t < L[k].close) return `${L[k].w}|${L[k].day}`;
  return null;
}
// a coin's matching data from its events (lturn.js loadEvents) and its table's chart takes: { touch: Map id -> ms, ids: Set,
// wins: Set "w|day" with candles, days: Set day with candles, chart: Map key -> takes (ms, sorted) }
function refData(events, chartTakes) {
  const out = { touch: new Map(), ids: new Set(), wins: new Set(), days: new Set(), chart: chartTakes || new Map() };
  for (const e of events) {
    if (e.kind === "level") out.ids.add(e.id);
    else if (e.kind === "touch") out.touch.set(e.level, e.tTouch);
    else if (e.kind === "window" && e.event === "close" && e.n > 0) { out.wins.add(`${e.w}|${e.day}`); out.days.add(e.day); }
  }
  return out;
}
// the key of a chart take: its code, window, day and take relation (lturn.js TAKE_REL), at any hour its code and day
const chartKey = (name, w, day, rel) => (w ? `${name}|${w}|${day}|${rel}` : `${name}|0|${day}`);
// the matching touches of a coin's data for a candidate { ids } (events levels) or { key } (a chart take)
function matchOf(o, cand, winKey, take, T) {
  if (!o) return null;
  const candle = winKey != null && o.wins.has(winKey);
  if (cand.ids) return { candle, exists: cand.ids.some((id) => o.ids.has(id)), touches: cand.ids.map((id) => o.touch.get(id)).filter((t) => t != null) };
  const list = (o.chart.get(cand.key) || []).filter((t) => t < T);
  if (!cand.any) return { candle, exists: true, touches: list };
  let best = null;
  for (const t of list) if (best == null || Math.abs(t - take) < Math.abs(best - take)) best = t;
  return { candle, exists: true, touches: best == null ? [] : [best] };
}
function i01i02(ix, cand, day, take, T) {
  const winKey = windowKeyAt(ix, take), ref = ix.ref ? matchOf(ix.ref, cand, winKey, take, T) : null;
  const others = [];
  for (const o of ix.others || []) if (o.days.has(day)) { const m = matchOf(o, cand, winKey, take, T); if (m && m.exists) others.push(m.touches); }
  return [i01(ref, take, T), ix.others ? i02(others, take, T) : 0];
}
// the states every kind reads at T for a trade of direction dir: I03a, I03b, I04 (with the signal close and the 15m ATR at
// the take), I08a to I09d
function common(ix, T, dir, close, atr15) {
  const kd = lastClosed(ix.b1d || [], DAY, T);
  const lv = (name) => ix.byName.get(name) || [];
  return {
    I03a: i03a(ix.isBtc, ix.btc ? ix.btc.row(T) : null, T, dir),
    I03b: i03b(ix.isBtc, ix.btc ? ix.btc.s15 : null, T, dir),
    I04: i04(opensBefore(T, ix.kzOpens).map((t) => (Number.isFinite(t) ? openAt(ix.c, t, T) : NaN)), close, atr15, dir),
    I08a: i08a(ix.b1d || [], ix.atr1d, T), I08b: i08b(ix.b4h || [], ix.atr4h, T), I08c: i08c(ix.asia || [], T, ix.asiaEnd),
    I09a: i09ab("I09a", lv("PWH"), lv("PWL"), T), I09b: i09ab("I09b", lv("PDH"), lv("PDL"), T), I09c: i09c(T), I09d: kd >= 0 ? i09d(ix.b1d, T, dir) : 0,
  };
}
const perpAt = (ix, t) => (ix.perp ? ix.perp(t) : NaN);
const spotAt = (c, t) => { const i = c.idx(t); return i < c.n && c.time[i] === t ? c.close[i] : NaN; };

// ---- the lturn rows. lt: lturn.js tableOf, base: "LT", "LTA" or "LTH". Returns { rows (Float32Array), n, cols }
function levelOfRow(ix, take, side, price, name) {
  const list = (ix.byTouch.get(take) || []).filter((lv) => lv.side === side && (!name || lv.name === name));
  let best = null;
  for (const lv of list) if (!best || Math.abs(lv.price - price) < Math.abs(best.price - price)) best = lv;
  return best;
}
// the levels of an AnyH or AnyL row's window (lturn.js specsOf): the boxes it reads on the day and the previous day's level
function groupOf(ix, w, day, side, open, close) {
  const boxes = LT.READS[w] || [], pd = (ix.byName.get(side === 1 ? "PDH" : "PDL") || []).filter((lv) => lv.born === open - (open % DAY) && lv.born < close && lv.expire > open);
  return (ix.kzByDay.get(day) || []).filter((lv) => lv.side === side && boxes.includes(lv.name.split(" ")[0])).concat(pd).map((lv) => lv.id);
}
function fvgOf(ix, tf, S) { if (!ix.fvg[tf]) ix.fvg[tf] = FVG.fvgs(S.bars, S.ms, {}); return ix.fvg[tf]; }
function atrOfTf(ix, tf, S) { if (!ix.atrTf[tf]) ix.atrTf[tf] = atrSeries(S.bars); return ix.atrTf[tf]; }

function buildLturn(ix, lt, base = "LT") {
  const NC = LT_COLS.length, CI = Object.fromEntries(LT_COLS.map((c, i) => [c, i])), rows = new Float32Array(lt.n * NC).fill(NaN);
  const c = ix.c, queries = [], qAt = [], tmsOf = (m) => EPOCH + m * MIN;
  for (let r = 0; r < lt.n; r++) {
    const off = r * NC, set = (k, v) => { rows[off + CI[k]] = v; };
    for (const f of LT_CODES) set(f, 0);
    const take = tmsOf(lt.get(r, "tTake")), s = lt.get(r, "levelSide"), dir = lt.get(r, "side"), tick = lt.get(r, "tick");
    const nameAll = LT.ALL_LEVELS[lt.get(r, "levelName") - 1], isGroup = nameAll === "AnyH" || nameAll === "AnyL", isChart = LV.CODES.includes(nameAll);
    const lv = levelOfRow(ix, take, s, lt.get(r, "levelPrice"), isGroup ? null : nameAll), L = lv ? lv.price : lt.get(r, "levelPrice");
    set("I11", i11(perpAt(ix, take), spotAt(c, take)));
    if (lt.get(r, "rowWhy") !== 0) continue;
    const T = tmsOf(lt.get(r, "tChoch")), tf = LT.TF_OF_MIN[lt.get(r, "chochTf")], S = ix.struct[tf];
    const iBar = at(S.bars, T - S.ms), bar = S.bars[iBar] && S.bars[iBar].time === T - S.ms ? S.bars[iBar] : null;
    const close = bar ? bar.close : closeBefore(c, T), atr15 = atrAt(ix.b15, ix.atr15, M15, take);
    const w = lt.get(r, "w"), day = isoDay(EPOCH + lt.get(r, "day") * DAY), rel = Object.keys({ before: 1, inside: 2, any: 3 })[lt.get(r, "takeRel") - 1];
    const cand = isChart ? { key: chartKey(nameAll, w, day, rel), any: !w } : isGroup ? { ids: groupOf(ix, w, day, s, tmsOf(lt.get(r, "tWinOpen")), tmsOf(lt.get(r, "tWinClose"))) } : { ids: lv ? [lv.id] : [] };
    const [a1, a2] = i01i02(ix, cand, day, take, T);
    set("I01", a1); set("I02", a2);
    const cm = common(ix, T, dir, close, atr15);
    for (const k of Object.keys(cm)) set(k, cm[k]);
    set("I05a", i05a(ix.b5, L, s, take, T, close));
    set("I05b", i05b(c, L, s, take, T, atr15));
    set("I05c", i05c(take, T));
    set("I06a", bar ? i06a(S.bars, atrOfTf(ix, tf, S), iBar) : 0);
    // the extreme against the trade from the take to the signal (lturn.js signalOf ext), its minute and that minute's candle
    const ia = c.idx(take), iz = c.idx(T), ext = iz > ia ? X.range(dir === -1 ? c.hiT : c.loT, ia, iz) : NaN;
    const ie = Number.isFinite(ext) ? X.first(dir === -1 ? c.hiT : c.loT, ia, iz, ext) : -1;
    const legFrom = ie >= 0 ? c.time[ie] - (c.time[ie] % S.ms) : NaN;
    set("I06b", i06b(fvgOf(ix, tf, S), legFrom, T, dir));
    const k = stepPow(close);
    set("i10step", k); set("i10take", nearRound(L, k));
    // I07: the first trade's entries at T, each second trade block at its own signal
    const TK = (p) => (p - L) / tick;
    for (const en of LT.ENTRIES) {
      const entry = en === "E4" ? close : L + lt.get(r, `T1_${en}_${en === "E4" ? "W0" : "W1"}_P1_limT`) * tick;
      queries.push({ T, dir, price: entry }); qAt.push([off + CI[`i07T_${en}`], L, tick]);
    }
    for (const key of T2_KEYS) {
      const sg = lt.get(r, `${key}_sig`);
      if (!Number.isFinite(sg)) continue;
      const T2 = tmsOf(sg), isE4 = key.includes("_E4_"), entry = isE4 ? closeBefore(c, T2) : L + lt.get(r, `${key}_limT`) * tick;
      if (isE4) set(`sigC_${key}`, TK(entry));
      queries.push({ T: T2, dir, price: entry }); qAt.push([off + CI[`i07T_${key}`], L, tick]);
    }
  }
  const room = roomOf(ix.pool, queries);
  for (let q = 0; q < queries.length; q++) { const [o, L, tick] = qAt[q]; rows[o] = Number.isFinite(room[q]) ? (room[q] - L) / tick : NaN; }
  return { rows, n: lt.n, cols: LT_COLS, base };
}

// ---- the touch rows. tt: touches.js tableOf, touches: the touch events in the table's order, chart: the touches are the other
// chart levels' (touchesc): I01 and I02 then read the other coins' take of the same code for the same window and relation
// (chartTakesOfTouches), as a chart level of LTA or LTH is read, since a chart level's id is the coin's own
function buildTouches(ix, tt, touches, chart = false) {
  const NC = TOUCH_COLS.length, CI = Object.fromEntries(TOUCH_COLS.map((c, i) => [c, i])), rows = new Float32Array(tt.n * NC).fill(NaN);
  const c = ix.c, queries = [], qAt = [], tmsOf = (m) => EPOCH + m * MIN;
  for (let r = 0; r < tt.n; r++) {
    const off = r * NC, e = touches[r], set = (k, v) => { rows[off + CI[k]] = v; };
    const take = e.tTouch, s = e.side, L = e.price, tick = tt.get(r, "tick"), atr15 = atrAt(ix.b15, ix.atr15, M15, take);
    set("I11", i11(perpAt(ix, take), spotAt(c, take)));
    for (const side of X.SIDES) for (const en of X.ENTRIES) {
      const p = `${side}_${en}`, sg = tt.get(r, `sig_${p}`);
      for (const f of TOUCH_SLOT) if (STATES[f]) set(`${p}_${f}`, 0);
      if (!Number.isFinite(sg)) continue;
      const T = tmsOf(sg), dir = s * (side === "cont" ? 1 : -1), close = closeBefore(c, T);
      const cand = chart ? { key: chartTouchKey(e), any: e.rel === "any" } : { ids: [e.level] };
      const [a1, a2] = i01i02(ix, cand, e.day, take, T);
      set(`${p}_I01`, a1); set(`${p}_I02`, a2);
      const cm = common(ix, T, dir, close, atr15);
      for (const k of Object.keys(cm)) set(`${p}_${k}`, cm[k]);
      set(`${p}_I05a`, i05a(ix.b5, L, s, take, T, close));
      set(`${p}_I05b`, i05b(c, L, s, take, T, atr15));
      const k = stepPow(close);
      set(`${p}_i10step`, k); set(`${p}_i10take`, nearRound(L, k)); set(`${p}_sigC`, (close - L) / tick);
      const lim = tt.get(r, `limT_${p}`), entry = Number.isFinite(lim) ? L + lim * tick : close;
      queries.push({ T, dir, price: entry }); qAt.push([off + CI[`${p}_i07T`], L, tick]);
    }
  }
  const room = roomOf(ix.pool, queries);
  for (let q = 0; q < queries.length; q++) { const [o, L, tick] = qAt[q]; rows[o] = Number.isFinite(room[q]) ? (room[q] - L) / tick : NaN; }
  return { rows, n: tt.n, cols: TOUCH_COLS };
}

// ---- the top down and chain rows. tab: topdown.js or htfchain.js tableOf, kind "topdown" or "htfchain". ix.struct holds the
// candles of each trigger and CHoCH timeframe as the table read them ({ bars, ms }, topdown.js prepare's ctx.bars)
function buildSignals(ix, tab, kind) {
  const isTd = kind === "topdown", cols = isTd ? TD_COLS : HC_COLS, codes = isTd ? TD_CODES : HC_CODES, entries = isTd ? TD.ENTRIES : HC.ENTRIES;
  const NC = cols.length, CI = Object.fromEntries(cols.map((c, i) => [c, i])), rows = new Float32Array(tab.n * NC).fill(NaN);
  const c = ix.c, queries = [], qAt = [], tmsOf = (m) => EPOCH + m * MIN;
  for (let r = 0; r < tab.n; r++) {
    const off = r * NC, set = (k, v) => { rows[off + CI[k]] = v; };
    for (const f of codes) set(f, 0);
    if (!isTd && tab.get(r, "rowWhy") !== 0) continue;
    const T = tmsOf(tab.get(r, isTd ? "tSig" : "tChoch")), dir = tab.get(r, "side"), tick = tab.get(r, "tick"), L = tab.get(r, "refPrice");
    const tf = isTd ? TD.TRIGGERS[tab.get(r, "trigger") - 1].tf : { 60: "1h", 240: "4h" }[tab.get(r, "chochTf")], S = ix.struct[tf];
    const iBar = at(S.bars, T - S.ms), bar = S.bars[iBar] && S.bars[iBar].time === T - S.ms ? S.bars[iBar] : null;
    const close = bar ? bar.close : closeBefore(c, T), atr15 = atrAt(ix.b15, ix.atr15, M15, T);
    const cm = common(ix, T, dir, close, atr15);
    for (const k of Object.keys(cm)) set(k, cm[k]);
    set("I11", i11(perpAt(ix, T - MIN), spotAt(c, T - MIN)));
    if (isTd) {
      set("I06a", bar ? i06a(S.bars, atrOfTf(ix, tf, S), iBar) : 0);
      const tO = tab.get(r, "tOrigin");
      set("I06b", i06b(fvgOf(ix, tf, S), Number.isFinite(tO) ? tmsOf(tO) : NaN, T, dir));
    }
    // I07: each entry's price at the signal, the market entry at the trigger candle close
    for (const en of entries) {
      const eT = isTd && en === "close" ? tab.get(r, "cCloseT") : isTd ? tab.block(r, en, TD.STOPS[0]).limT : tab.block(r, en).limT;
      queries.push({ T, dir, price: L + eT * tick }); qAt.push([off + CI[`i07T_${en}`], L, tick]);
    }
  }
  const room = roomOf(ix.pool, queries);
  for (let q = 0; q < queries.length; q++) { const [o, L, tick] = qAt[q]; rows[o] = Number.isFinite(room[q]) ? (room[q] - L) / tick : NaN; }
  return { rows, n: tab.n, cols };
}

// the counts per state of every code column
function countsOf(rows, n, cols) {
  const out = {};
  cols.forEach((col, j) => {
    const f = factorOfCol(col);
    if (!f) return;
    const o = (out[col] = {});
    for (let r = 0; r < n; r++) { const s = stateOf(f, rows[r * cols.length + j]); o[s] = (o[s] || 0) + 1; }
  });
  return out;
}
function tableOf(rows, n, cols) {
  const ci = Object.fromEntries(cols.map((c, i) => [c, i])), nC = cols.length;
  return { rows, n, cols, ci, get: (r, name) => rows[r * nC + ci[name]] };
}

// ---- loading (the run only: the tests build the context from hand made candles)
// the takes of chart levels in a coin's table of a liquidity turn part, read in blocks: Map chartKey -> sorted ms
function chartTakesOf(dir, prefix, coin) {
  const out = new Map(), jf = path.join(dir, `${prefix}-${coin}.json`), bf = path.join(dir, `${prefix}-${coin}.f32`);
  if (!fs.existsSync(jf) || !fs.existsSync(bf)) return out;
  const meta = JSON.parse(fs.readFileSync(jf, "utf8")), nC = meta.cols.length, ci = Object.fromEntries(meta.cols.map((c, i) => [c, i]));
  const fd = fs.openSync(bf, "r"), per = 4096, buf = Buffer.alloc(per * nC * 4), seen = new Set();
  try {
    for (let r0 = 0; r0 < meta.n; r0 += per) {
      const k = Math.min(per, meta.n - r0), got = fs.readSync(fd, buf, 0, k * nC * 4, r0 * nC * 4), a = new Float32Array(buf.buffer, buf.byteOffset, got / 4);
      for (let q = 0; q < k; q++) {
        const g = (name) => a[q * nC + ci[name]], name = LT.ALL_LEVELS[g("levelName") - 1];
        if (!LV.CODES.includes(name)) continue;
        const w = g("w"), day = isoDay(EPOCH + g("day") * DAY), rel = ["before", "inside", "any"][g("takeRel") - 1], t = EPOCH + g("tTake") * MIN, key = chartKey(name, w, day, rel);
        if (seen.has(`${key}|${t}`)) continue;
        seen.add(`${key}|${t}`);
        if (!out.has(key)) out.set(key, []);
        out.get(key).push(t);
      }
    }
  } finally { fs.closeSync(fd); }
  for (const l of out.values()) l.sort((x, y) => x - y);
  return out;
}
// the perpetual's closes, read only: perp_fetch.py's store in this repo's data home, or NEXUS_PERP. null when there is none.
// complete: perp_fetch.py's progress.json beside the store shows no day left (a store read while the fetch runs leaves the
// coins not fetched yet all unknown, so I11 is then written but not judged)
function perpReader(coin) {
  const DH = require("../../../../tools/data-home.js");
  const file = process.env.NEXUS_PERP || path.join(DH.DATA_HOME, "research", "concepts", "perp", "perp.sqlite");
  if (!fs.existsSync(file)) return { read: null, file: null, complete: false };
  let complete = false;
  try { complete = JSON.parse(fs.readFileSync(path.join(path.dirname(file), "progress.json"), "utf8")).days_left === 0; } catch (e) { complete = false; }
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: true }), st = db.prepare("SELECT c FROM m1 WHERE pair=? AND t=?");
  return { read: (t) => { const row = st.get(coin, t); return row ? row.c : NaN; }, file, complete, close: () => db.close() };
}
// the takes of the other chart levels in a coin's chart touch events (chart_touches.js eventsc-<coin>.jsonl): Map chartKey ->
// sorted ms, keyed by the window a take is read for and its relation (at any hour by the day of the window holding it)
const chartTouchKey = (e) => (e.rel === "any" ? chartKey(e.name, 0, e.day) : chartKey(e.name, e.kz, e.kzDay, e.rel));
function chartTakesOfTouches(events) {
  const out = new Map(), seen = new Set();
  for (const e of events) {
    const key = chartTouchKey(e);
    if (seen.has(`${key}|${e.tTouch}`)) continue;
    seen.add(`${key}|${e.tTouch}`);
    if (!out.has(key)) out.set(key, []);
    out.get(key).push(e.tTouch);
  }
  for (const l of out.values()) l.sort((x, y) => x - y);
  return out;
}
const TOUCH_PARTS = new Set(["touches", "touchesc"]);
const SIGNAL_PARTS = new Set(["topdown", "htfchain"]);
const TABLES = { touches: "touches", touchesc: "touchesc", LT: "lturn", LTX: "lturnx", LTA: "lturna", LTAX: "lturnax", LTH: "lturnh", LTHX: "lturnhx", topdown: "topdown", htfchain: "htfchain" };
function argsOf(argv) {
  const flag = argv.find((a) => a.startsWith("--part=")), part = flag ? flag.slice("--part=".length) : "LT", [set, coin] = argv.filter((a) => !a.startsWith("--"));
  return { set, coin, part: TABLES[part] ? part : null, prefix: TABLES[part] || null };
}
function main() {
  const { set, coin, part, prefix } = argsOf(process.argv.slice(2));
  if (!part || !E.SETS[set] || !E.COINS.includes(coin)) { console.error(`usage: node ideas.js <set> <coin> [--part=${Object.keys(TABLES).join("|")}]`); process.exit(2); }
  const t0 = Date.now(), dir = path.join(E.OUT_ROOT, set);
  if (!fs.existsSync(path.join(dir, `${prefix}-${coin}.json`))) { console.log(`${set} ${coin} ${part}: no ${prefix} table, skipped`); return; }
  const T = require("../../../../tools/find-setups.js"), Lb = require("../../../edge/lib/edge-lib.js"), { DatabaseSync } = require("node:sqlite");
  const BS = require("./build_set.js");
  const from = Date.parse(E.SETS[set][0] + "T00:00:00Z"), to = Date.parse(E.SETS[set][1] + "T00:00:00Z"), until = to + 32 * DAY;
  let ctx, touches = null, tab;
  if (TOUCH_PARTS.has(part)) { ({ ctx, touches } = X.loadContext(set, coin, { chart: part === "touchesc" })); X.prepare(ctx); tab = X.readTable(set, coin, dir, prefix); }
  else if (SIGNAL_PARTS.has(part)) {
    // the candles as topdown.js loads them (the bad print cut, the 1H and 4H rebuilt from the cut minutes), the events' levels
    const db0 = new DatabaseSync(T.HISTORY, { readOnly: true });
    let cand;
    try { cand = TD.loadCandles(db0, coin, from, to); } finally { db0.close(); }
    const evFile = path.join(dir, `events-${coin}.jsonl`);
    ctx = TD.prepare(TD.contextOf(Object.assign({ coin, set, from, to, events: fs.existsSync(evFile) ? LT.loadEvents(evFile) : [] }, cand)));
    tab = part === "topdown" ? TD.readTable(set, coin, dir) : HC.readTable(set, coin, dir);
    const bars = ctx.bars;
    ctx.struct = {};
    for (const tf of ["1m", "5m", "15m", "1h", "4h"]) Object.defineProperty(ctx.struct, tf, { enumerable: true, get: () => ({ bars: bars[tf], ms: TD.TF_MS[tf] }) });
  } else { const P = LT.PARTS[part]; ({ ctx } = LT.loadContext(set, coin, from, to, false, P.tfs, LT.BASE_OF[part])); LT.prepare(ctx); tab = LT.readTable(set, coin, dir, part); }
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  let b4h, b1d, b1h, b5box, btcRows = null, btcB15 = null;
  try {
    b4h = T.load(db, coin, "4h", from - 120 * DAY, until); b1d = T.load(db, coin, "1d", from - 400 * DAY, until); b1h = T.load(db, coin, "1h", from - 40 * DAY, until);
    b5box = T.load(db, coin, "5m", from - 40 * DAY, until);
    if (coin !== "BTC") {
      const bx = { c: X.minutesOf(db.prepare("SELECT t AS time, o AS open, h AS high, l AS low, c AS close FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all("BTC", from - 8 * DAY, until)), b5: T.load(db, "BTC", "5m", from - 20 * DAY, until), b15: T.load(db, "BTC", "15m", from - 20 * DAY, until) };
      X.cleanContext(bx);
      btcB15 = bx.b15;
    }
  } finally { db.close(); }
  if (coin !== "BTC") { try { btcRows = LT.slim(Lb.read("BTC", "5m", X.V2), ["sw_1d", "sw_4h", "sw_1h"]); } catch (e) { btcRows = null; } }
  const c = ctx.c, minutes = (a, z) => { const out = []; for (let i = c.idx(a); i < c.n && c.time[i] < z; i++) out.push({ time: c.time[i], high: c.high[i], low: c.low[i] }); return out; };
  const chart = LV.instancesOf({ bars: { "5m": ctx.b5raw || ctx.b5, "15m": ctx.b15raw || ctx.b15, "1h": b1h, "4h": b4h, "1d": b1d }, b5: ctx.b5, minutes, since: from - 2 * DAY, horizon: c.n ? c.time[c.n - 1] + MIN : -Infinity });
  const others = [], coins = (BS.COINS[set] || E.COINS).filter((x) => x !== coin), refCoin = coin === "BTC" ? "ETH" : "BTC";
  let ref = null;
  for (const o of SIGNAL_PARTS.has(part) ? [] : coins) { // I01 and I02 apply to neither top down nor the chain
    const f = path.join(dir, `events-${o}.jsonl`);
    if (!fs.existsSync(f)) continue;
    const fc = CT.fileOf(set, o, dir);
    const chartTakes = part === "touches" ? null : part === "touchesc" ? (fs.existsSync(fc) ? chartTakesOfTouches(CT.readEvents(fc)) : new Map()) : chartTakesOf(dir, prefix, o);
    const d = refData(LT.loadEvents(f), chartTakes);
    others.push(d);
    if (o === refCoin) ref = d;
  }
  const perp = perpReader(coin);
  const ix = prepareIdeas({
    coin, isBtc: coin === "BTC", tick: ctx.tick, c, b5: ctx.b5, b15: ctx.b15, b4h, b1d, asia: K.sessionBoxes(b5box).filter((b) => b.key === "Asia").sort((a, b) => a.end - b.end),
    levels: ctx.levels, chart, windows: ctx.windows, struct: ctx.struct || {}, ref, others: SIGNAL_PARTS.has(part) ? null : others,
    btc: coin === "BTC" ? null : { row: (Tm) => { if (!btcRows) return null; const r = X.lastRow(btcRows, M5, Tm); return r < 0 ? null : { closed: btcRows.time(r) + M5, d: btcRows.get(r, "sw_1d"), h4: btcRows.get(r, "sw_4h"), h1: btcRows.get(r, "sw_1h") }; }, s15: btcB15 ? chochIndex(btcB15, M15) : null },
    perp: perp.read,
  });
  const out = TOUCH_PARTS.has(part) ? buildTouches(ix, tab, touches, part === "touchesc") : SIGNAL_PARTS.has(part) ? buildSignals(ix, tab, part) : buildLturn(ix, tab, LT.BASE_OF[part]);
  if (perp.close) perp.close();
  const name = `ideas-${prefix}-${coin}`;
  fs.writeFileSync(path.join(dir, `${name}.f32`), Buffer.from(out.rows.buffer, out.rows.byteOffset, out.rows.byteLength));
  const summary = { coin, set, part, table: `${prefix}-${coin}`, n: out.n, cols: out.cols, states: STATES, unknown: 0, perp: perp.file, perpComplete: perp.complete, judged: judgedOf(set, perp.complete),
    counts: countsOf(out.rows, out.n, out.cols), chartLevels: chart.length, others: others.length, built: new Date().toISOString(), runtimeSec: +((Date.now() - t0) / 1000).toFixed(1) };
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(summary));
  console.log(`${set} ${coin} ${part}: ${out.n} rows of ideas, ${summary.runtimeSec}s`);
}

if (require.main === module) main();
module.exports = { STATES, WITH_UNKNOWN, code, stateOf, band, atrSeries, atrAt, openAt, closeBefore, i01, i02, i03a, i03b, chochIndex, nyMidnightBefore, opensBefore, i04, i05a, i05b, i05c, i06a, i06b,
  judgedOf, i07Code, roomOf, regime, i08a, i08b, i08c, i09ab, i09c, i09d, stepPow, stepOf, nearRound, i10Code, i11, lturnCell, touchCell, topdownCell, chainCell, prepareIdeas, refData, chartKey, matchOf, windowKeyAt, groupOf,
  buildLturn, buildTouches, buildSignals, countsOf, tableOf, chartTakesOf, chartTakesOfTouches, chartTouchKey, perpReader, argsOf, TABLES, LT_COLS, LT_CODES, TOUCH_COLS, TOUCH_SLOT, SLOTS, T2_KEYS, HOLE,
  TD_CODES, HC_CODES, TD_COLS, HC_COLS, SIGNAL_PARTS };
