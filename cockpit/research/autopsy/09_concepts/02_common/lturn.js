// The liquidity turn's table (FULL_RUN_PROMPT.md section 5, the trader's first family, docs/catalogue.json rows of kind
// liquidity_turn, part LT, rules.md 2026-10-31 16:30 points 4 to 10, and part LTX on the 1m and 4H CHoCH, rules.md 2026-11-01
// 15:40 point 1). For one set and one coin it reads the level, touch and
// window events of events.js, the 1m candles (read only, the bad prints cut, the exchange's silences as holes), the 5m and 15m
// candles rebuilt from the cut minutes and the master tables (edge-lib read) for the bias, and writes one row per take, window,
// CHoCH timeframe and play:
//   the take    a level's first 1m touch (events.js through engine/level-ledger.js: the take IS the level's first touch, a later
//               touch is never a second take), after the level's session ended and before the window closes
//   the window  London reads the Asia box, New York AM the London and Asia boxes, New York PM the New York AM, London and Asia
//               boxes (no Lunch, rules.md 16:30 point 6), each with the previous UTC day's high and low. AnyH and AnyL: the
//               window's highs (lows) taken by its close, the last of them taken by the CHoCH's close as the take, nTaken
//               counted to that close (rules.md 2026-10-31 22:00 point 2, a later take never changes an earlier row). At any
//               hour (w 0): every touch of a killzone box or of the previous day's high or low, the turn and the come back awaited
//               24 hours (rules.md 16:30 point 7)
//   the play    turn: against the take (a high taken, short). twin: with the take (a high taken, long), its own rows
//   the CHoCH   the first closed internal CHoCH (engine/market.js internalStructureSeries, pivots of 1, as the simulation) on
//               the 5m or 15m candles (part LT), or on the 1m or 4H candles (part LTX, the table lturnx-<coin>), in the play's
//               direction, whose close is after both the take and the window's open and at or before the next window's open
//               (it may come after the window closed). None: rowWhy says why. The 1m candles are the minutes after the bad
//               print cut, with the exchange's silences as holes: a minute is left out once a silence holding it is known,
//               at that minute's close (engine/silences.js cutAt), so a minute a feed read before the silence was known stays.
//               The 4H candles are the history's, rebuilt where a bad print was cut, like the 5m and 15m
//   entries     E1 a limit at the level the CHoCH broke, E2 a limit at the middle of the CHoCH candle, E3 a limit at the 0.5
//               between the extreme against the trade (from the take to the CHoCH close, the swept extreme on the turn) and the
//               CHoCH close, E4 a market at the next 1m open after the CHoCH close
//   stops       P1 one tick past the swept extreme (turn) or past the CHoCH candle (twin, "past the breakout candle"), P2 past
//               the 15 minutes before the signal, P3 and P4 past the last 5m and 15m swing point the chart draws, P5 past the 1H
//               swing leg, P6 (twin only) back inside the level by the sweep's depth: the same rules as touches.js
//   waits       touches.js playOne always cancels a limit whose target came first (resolve, why 10) and lets a limit live to
//               winClose plus 60 minutes, so winClose is passed as the expiry minus 60 minutes. W1: cancel on target plus the
//               expiry at the next window's open. W2: cancel on target, the expiry at the open of the window after the next one
//               (the order lives on while price has neither come back nor reached the target). E4 is a market: one block, W0
//   trades      T1 one trade per take. T2 the second trade: a second CHoCH in the play's direction against the same take,
//               closed after the first trade lost at 1.5R and at or before the next window's open, the same entry, wait and
//               stop rule read on it (its P1 past the new extreme). A T2 block with why 16 or 17 holds no second trade
// Every price is in ticks from the taken level's price, every time in minutes since 2017-01-01 UTC. Each block holds the
// fields of touches.js (resolve gives every target from them) and limT (the limit), sig (the signal minute), ranR (a limit
// never filled: how far price ran for the trade from the signal to the expiry, in R of that limit and stop), g4T and g5T (the
// next untouched level and the nearest liquidity at the signal) and g6aT and g6bT (the fib extensions 0.236 and 0.618 beyond
// the CHoCH leg, from the extreme against the trade to the best price before the CHoCH close).
// The bias, each a coded state known at the CHoCH close (the master row closed at or before it): 1 with the trade, -1
// against it, 0 mixed, NaN unknown. swing, internal and EMA of the Daily, 4H, 1H and 15m (the 5m row's sw_, in_, ema_), the
// last high or low broken (swTrend of that timeframe's own row), the previous UTC day's direction (the last closed Daily
// row's close against its open) and the previous session's (the last killzone window closed by then, its close against its
// open price, from the window events).
// Run:
//   node cockpit/research/autopsy/09_concepts/02_common/lturn.js <set> <coin> [--ltx | --part=LTA|LTAX|LTH|LTHX]
// Writes <E.OUT_ROOT>/<set>/lturn-<coin>.f32 (Float32, n rows times cols) and lturn-<coin>.json (the columns, the counts per
// reason, the runtime, the commit, the fingerprint). With --ltx the part LTX alone (the 1m and 4H CHoCH, chochTf 1 and 240),
// the same columns, written to lturnx-<coin>.f32 and lturnx-<coin>.json, so the table of LT is never touched. With --part the
// parts of task 3.8, the same columns, each its own table: LTA (all liquidity, the ten windows, specsAllOf) to lturna-<coin>,
// LTAX its 1m and 4H twin to lturnax-<coin>, LTH (the 20 levels of 1H and 4H at any hour on a 1H CHoCH, specsHtfOf) to
// lturnh-<coin>, LTHX its 1m and 4H twin to lturnhx-<coin>. With NEXUS_BUILD the events and master tables of that build are read and
// the files written beside them. A check on other dates: LTURN_FROM and LTURN_TO (YYYY-MM-DD) build the events in memory with
// events.js for those dates, and LTURN_OUT (required then) is the folder written.
"use strict";
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const E = require("./events.js");
const X = require("./touches.js");
const M = require("../../../../engine/market.js");
const CL = require("./clean.js");
const SIL = require("../../../../engine/silences.js");
const LV = require("./lturn_levels.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, H4 = 4 * HOUR, DAY = 24 * HOUR;
const EPOCH = X.EPOCH;
const TF_MS = { "1m": MIN, "5m": M5, "15m": M15, "1h": HOUR, "4h": H4, "1d": DAY };
const CHOCH_TFS = ["5m", "15m"]; // part LT, the table lturn-<coin>
const LTX_TFS = ["1m", "4h"]; // part LTX, the table lturnx-<coin> (rules.md 2026-11-01 15:40 point 1)
const LTH_TFS = ["1h"]; // part LTH, the table lturnh-<coin> (rules.md 2026-10-31 16:30 point 12)
// the parts and the tables they write. LTA (all liquidity) and LTH (the higher timeframe version) are task 3.8, LTAX and LTHX
// their 1m and 4H twins (rules.md 2026-11-01 15:40 point 1): each its own table, so no table of another part is touched
const PARTS = {
  LT: { tfs: CHOCH_TFS, prefix: "lturn" }, LTX: { tfs: LTX_TFS, prefix: "lturnx" },
  LTA: { tfs: CHOCH_TFS, prefix: "lturna" }, LTAX: { tfs: LTX_TFS, prefix: "lturnax" },
  LTH: { tfs: LTH_TFS, prefix: "lturnh" }, LTHX: { tfs: LTX_TFS, prefix: "lturnhx" },
};
const BASE_OF = { LT: "LT", LTX: "LT", LTA: "LTA", LTAX: "LTA", LTH: "LTH", LTHX: "LTH" }; // the rows a part reads: its base part's
const PART_OF_TF = { "5m": "LT", "15m": "LT", "1m": "LTX", "4h": "LTX" };
// the catalogue's part of a row from its base part and its CHoCH timeframe
const PART_ID = { LT: PART_OF_TF, LTA: { "5m": "LTA", "15m": "LTA", "1m": "LTAX", "4h": "LTAX" }, LTH: { "1h": "LTH", "1m": "LTHX", "4h": "LTHX" } };
const TF_OF_MIN = { 1: "1m", 5: "5m", 15: "15m", 60: "1h", 240: "4h" }; // chochTf, in minutes, to the catalogue's choch
const PLAYS = ["turn", "twin"];
const ENTRIES = ["E1", "E2", "E3", "E4"];
// the entry and wait pairs stored: a limit under each wait, the market once (W0, the wait does not touch it)
const COMBOS = [["E1", "W1"], ["E1", "W2"], ["E2", "W1"], ["E2", "W2"], ["E3", "W1"], ["E3", "W2"], ["E4", "W0"]];
const STOPS = ["P1", "P2", "P3", "P4", "P5", "P6"];
const TRADES = ["T1", "T2"];
const BF = X.FIELDS.concat(["limT", "sig", "ranR", "g4T", "g5T", "g6aT", "g6bT"]);
const TARGETS = X.TARGETS;
const RMULT = { G1: 1.5, "G2_1.2": 1.2, G2_2: 2, "G2_2.5": 2.5, G2_3: 3 };
// the level names (events.js), coded from 1, and the catalogue's codes
const LEVELS = ["Asia high", "Asia low", "London high", "London low", "NYAM high", "NYAM low", "Lunch high", "Lunch low", "NYPM high", "NYPM low", "PDH", "PDL", "AnyH", "AnyL"];
const CATALOGUE_LEVEL = { "Asia high": "AsiaH", "Asia low": "AsiaL", "London high": "LondonH", "London low": "LondonL", "NYAM high": "NYAMH", "NYAM low": "NYAML", "Lunch high": "LunchH", "Lunch low": "LunchL", "NYPM high": "NYPMH", "NYPM low": "NYPML", PDH: "PDH", PDL: "PDL", AnyH: "AnyH", AnyL: "AnyL" };
const CATALOGUE_WINDOW = { 0: "any", 3: "London", 5: "NYAM", 9: "NYPM" };
// the boxes each window reads (events.js BOX names), the next window and the one after it: [window code, days later]
const READS = { 3: ["Asia"], 5: ["London", "Asia"], 9: ["NYAM", "London", "Asia"], 0: ["Asia", "London", "NYAM", "Lunch", "NYPM"] };
const NEXT = { 3: [5, 0], 5: [9, 0], 9: [3, 1] };
const FOLLOW = { 3: [9, 0], 5: [3, 1], 9: [5, 1] };
const ANY_WAIT = DAY; // rules.md 16:30 point 7, the catalogue's lt_any_hour
const KZ = new Set([1, 3, 5, 7, 9]);
// ---- the parts LTA and LTH (docs/catalogue.json, rules.md 2026-10-31 16:30 points 11 and 12): the level codes after LT's 14,
// so a level keeps its code in every part, the events' levels of the previous 4H and week, then the chart levels of
// lturn_levels.js (the 26 other chart levels, the swing points, the previous 1H candle)
const ALL_LEVELS = LEVELS.concat(["P4HH", "P4HL", "PWH", "PWL"], LV.CODES);
const CATALOGUE_LEVEL_ALL = Object.assign(Object.fromEntries(ALL_LEVELS.map((x) => [x, x])), CATALOGUE_LEVEL);
const CATALOGUE_WINDOW_ALL = { 0: "any", 1: "Asia", 2: "Gap", 3: "London", 4: "AfterLondon", 5: "NYAM", 6: "BeforeLunch", 7: "Lunch", 8: "BeforePM", 9: "NYPM", 10: "AfterPM" };
const LEVEL_KIND = { kz: 1, daily: 2, chart: 3, swing: 4 };
// the boxes each of the ten windows reads (catalogue.py READS: Asia reads yesterday's New York PM)
const READS_ALL = { 1: ["NYPM"], 2: ["Asia"], 3: ["Asia"], 4: ["London", "Asia"], 5: ["London", "Asia"], 6: ["NYAM", "London", "Asia"], 7: ["NYAM", "London", "Asia"],
  8: ["Lunch", "NYAM", "London", "Asia"], 9: ["Lunch", "NYAM", "London", "Asia"], 10: ["NYPM", "Lunch", "NYAM", "London", "Asia"] };
// the events' levels a window reads as they stand at its open (born by then, not expired): the previous day, 4H candle and week
const STANDING = ["PDH", "PDL", "P4HH", "P4HL", "PWH", "PWL"];
// the chart levels of LTA in each window, and the 20 levels of LTH (1H and 4H)
const LTA_CHART = LV.CODES.filter((x) => x !== "P1HH" && x !== "P1HL");
const LTH_LEVELS = [];
for (const tf of ["1h", "4h"]) LTH_LEVELS.push(`SW${tf}_high`, `SW${tf}_low`, tf === "1h" ? "P1HH" : "P4HH", tf === "1h" ? "P1HL" : "P4HL", `FVG${tf}_above`, `FVG${tf}_below`, `SR${tf}_above`, `SR${tf}_below`, `LS${tf}_above`, `LS${tf}_below`);
// a level LT already reads in the same window is left out of LTA, so no cell is counted twice (rules.md 16:30 point 11)
const inLT = (w, name) => !!NEXT[w] && w !== 0 && (name === "PDH" || name === "PDL" || (LEVELS.includes(name) && READS[w].includes(boxOf(name))));
const SETCODE = { learning: 1, validation: 2, exam: 3, discovery: 4, confirmation: 5 };
const TAKE_REL = { before: 1, inside: 2, any: 3 };

const ROW_WHY = {
  0: "a CHoCH",
  1: "no closed CHoCH in the play's direction after the take and the window's open, by the next window's open",
  2: "the candles end before the next window's open, no CHoCH yet",
};
const WHY = {
  0: "a trade",
  1: "no CHoCH on this row (rowWhy)",
  6: "a limit at or beyond the signal's close on the trade's side",
  7: "a limit not filled before its wait ended (ranR says how far price ran meanwhile)",
  8: "a limit cancelled, a 1m close passed the stop before the fill",
  9: "no stop (no swing point or leg to put it past)",
  10: "a limit cancelled, the target was reached before the fill",
  11: "a price target missing, against the trade or under 1.2R",
  12: "unresolved within 30 days of candles",
  13: "no 1m candle after the signal",
  14: "the stop on the wrong side of the entry",
  15: "unknown: an exchange silence came before the trade was decided (rules.md 2026-10-31 13:30)",
  16: "T2: no second trade, the first trade did not lose at 1.5R (won, unresolved or no trade)",
  17: "T2: the first trade lost, no second CHoCH against the same take by the next window's open",
  19: "P6 is read on the twin only",
};

// ---- the columns
const BIAS_TFS = { "1D": "1d", "4H": "4h", "1H": "1h", "15m": "15m" };
const BIAS = [];
for (const m of ["swing", "internal", "ema", "break"]) for (const k of Object.keys(BIAS_TFS)) BIAS.push(`bias_${m}_${k}`);
BIAS.push("bias_prevday", "bias_prevsession");
const FACTS = ["coin", "set", "day", "w", "play", "levelName", "levelKind", "nTaken", "levelSide", "side", "levelPrice", "tick", "tTake", "takeRel", "takeMinIntoWindow",
  "tWinOpen", "tWinClose", "tNextOpen", "tFollowOpen", "chochTf", "rowWhy", "tChoch", "chochInside", "chochMinIntoWindow", "brokenT", "cHighT", "cLowT", "cCloseT", "extT", "sweptT", "g3T"];
const COLS = FACTS.concat(BIAS);
const BLOCKS = [];
for (const t of TRADES) for (const [en, wt] of COMBOS) for (const st of STOPS) {
  BLOCKS.push({ key: `${t}_${en}_${wt}_${st}`, t, en, wt, st, base: COLS.length });
  for (const f of BF) COLS.push(`${t}_${en}_${wt}_${st}_${f}`);
}
const CI = Object.fromEntries(COLS.map((c, i) => [c, i]));
const NC = COLS.length;
const BASE = Object.fromEntries(BLOCKS.map((b) => [b.key, b.base]));
// the stored block of a catalogue cell: E4 has one block whatever the wait
const blockKey = (trade, entry, wait, stop) => `${trade}_${entry}_${entry === "E4" ? "W0" : wait}_${stop}`;

const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const lastClosed = (bars, ms, T) => at(bars, T - ms + 1) - 1;
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (day, k) => isoDay(Date.parse(day + "T00:00:00Z") + k * DAY);
const boxOf = (name) => name.split(" ")[0];

// ---- the context
// the columns of a master table this file reads, copied out (a table of edge-lib read or of engine/features.js table)
function slim(tab, names) {
  const n = tab.n, nC = tab.cols.length, CIx = tab.CI || Object.fromEntries(tab.cols.map((c, i) => [c, i])), time = new Float64Array(n), cols = {};
  for (let r = 0; r < n; r++) time[r] = EPOCH + tab.rows[r * nC + CIx.tmin] * MIN;
  for (const name of names) { const a = new Float64Array(n).fill(NaN), k = CIx[name]; if (k != null) for (let r = 0; r < n; r++) a[r] = tab.rows[r * nC + k]; cols[name] = a; }
  return { n, time: (r) => time[r], get: (r, name) => (r < 0 || !cols[name] ? NaN : cols[name][r]) };
}
const LIQ = ["liqAbove_15m", "liqAbove_1h", "eqhDist_own", "eqhDist_15m", "eqhDist_1h", "liqBelow_15m", "liqBelow_1h", "eqlDist_own", "eqlDist_15m", "eqlDist_1h"];
const TAB_COLS = {
  "5m": ["close", "swLegFrom", "swLegTo", ...LIQ, ...Object.values(BIAS_TFS).flatMap((t) => [`sw_${t}`, `in_${t}`, `ema_${t}`])],
  "15m": ["swTrend"], "1h": ["swTrend", "swLegFrom", "swLegTo"], "4h": ["swTrend"], "1d": ["swTrend", "open", "close"],
};
const slimAll = (raw) => Object.fromEntries(Object.keys(TAB_COLS).map((tf) => [tf, raw[tf] ? slim(raw[tf], TAB_COLS[tf]) : null]));

// ctx from its parts. o: { coin, set, from, to (ms), c (touches.js minutesOf, its silences on c.silences), b5, b15 (candles
// oldest first), b4h (the 4H candles, read only for the 4H CHoCH), tabs ({ "5m", "15m", "1h", "4h", "1d" } slim tables or
// null), events (events.js events, any order), tfs (the CHoCH timeframes built, CHOCH_TFS when left out), base (the rows read:
// "LT" when left out, "LTA" or "LTH"), b1h and b1d (the 1H and Daily candles, read for LTA and LTH: their chart levels and the
// 1H CHoCH) }
function contextOf(o) {
  const levels = [], byId = new Map(), kzClose = [];
  for (const e of o.events) {
    if (e.kind === "level") { const lv = { id: e.id, name: e.name, levelKind: e.levelKind, price: e.price, side: e.side, born: e.born, expire: e.expire, ownerDay: e.ownerDay || null, touch: null, touchDay: null }; levels.push(lv); byId.set(lv.id, lv); }
    else if (e.kind === "window" && e.event === "close" && KZ.has(e.w) && e.openPrice != null && e.closePrice != null) kzClose.push({ close: e.knownAt, dir: Math.sign(e.closePrice - e.openPrice) });
  }
  for (const e of o.events) if (e.kind === "touch") { const lv = byId.get(e.level); if (lv) { lv.touch = e.tTouch; lv.touchDay = e.day; } }
  kzClose.sort((a, b) => a.close - b.close);
  const windows = new Map();
  for (const w of E.windowsBetween(o.from - 3 * DAY, o.to + 3 * DAY)) windows.set(`${w.w}|${w.day}`, w);
  const tabs = o.tabs || {};
  return { coin: o.coin, set: o.set, from: o.from, to: o.to, c: o.c, b5: o.b5, b15: o.b15, b4h: o.b4h || null, b1h: o.b1h || null, b1d: o.b1d || null, base: o.base || "LT",
    tfs: o.tfs || CHOCH_TFS, tabs, tab5: tabs["5m"] || null, tab1h: tabs["1h"] || null, levels, windows, kzClose, tick: o.tick || X.tickOf(o.c, o.from) };
}

// the 1m candles of the 1m CHoCH: the minutes of c (after the bad print cut) as candles, oldest first, with the exchange's
// silences (c.silences, engine/silences.js) as holes. A minute inside a silence is left out from the minute the silence is
// known on (cutAt at that minute's close holds it): the first 14 minutes of a BTC silence of 15 or more, or the first 2 of a
// BTC and ETH silence, were read by a feed then and stay, the later ones are gone. Nothing read later decides a candle
function minuteBars(c) {
  const sil = c.silences || [], both = sil.bothSilent || [], hole = new Uint8Array(c.n);
  for (const [a, b] of sil) {
    const one = [[a, b]];
    Object.defineProperty(one, "bothSilent", { value: both.filter(([p]) => p >= a && p <= b), enumerable: false });
    for (let i = c.idx(a); i < c.n && c.time[i] <= b; i++) {
      const t = c.time[i];
      if (SIL.cutAt(one, t + MIN).some(([p, q]) => p <= t && t <= q)) hole[i] = 1;
    }
  }
  const out = [];
  for (let i = 0; i < c.n; i++) if (!hole[i]) out.push({ time: c.time[i], open: c.open[i], high: c.high[i], low: c.low[i], close: c.close[i] });
  return out;
}

// the candles a CHoCH timeframe is read on
function chochBars(ctx, tf) {
  if (tf === "5m") return ctx.b5;
  if (tf === "15m") return ctx.b15;
  if (tf === "1m") return ctx.b1 || (ctx.b1 = minuteBars(ctx.c));
  if (tf === "4h" || tf === "1h") {
    // the history's 4H (1H for LTH) candles, rebuilt where a bad print was cut
    const key = `b${tf}Clean`;
    if (!ctx[key]) {
      const cuts = ctx.badPrintCuts || [], c = ctx.c, mins = [];
      if (cuts.length) for (let i = 0; i < c.n; i++) mins.push({ time: c.time[i], high: c.high[i], low: c.low[i] });
      ctx[key] = CL.rebar(ctx[`b${tf}`] || [], TF_MS[tf], mins, cuts);
    }
    return ctx[key];
  }
  throw new Error(`no CHoCH timeframe ${tf}`);
}

// the bad print cut, the swing points, the CHoCHs of the timeframes built (ctx.tfs), the level indexes touches.js reads
// (nearestLevel, otherSide)
function prepare(ctx) {
  X.cleanContext(ctx);
  ctx.sw5 = X.swingPointsOf(ctx.b5);
  ctx.sw15 = X.swingPointsOf(ctx.b15);
  ctx.horizon = ctx.c.n ? ctx.c.time[ctx.c.n - 1] + MIN : -Infinity;
  ctx.struct = {};
  for (const tf of ctx.tfs || CHOCH_TFS) {
    const bars = chochBars(ctx, tf), ms = TF_MS[tf], it = M.internalStructureSeries(bars, 1), ch = { 1: [], [-1]: [] };
    for (let i = 0; i < bars.length; i++) if (it[i] && it[i].event && it[i].isChoch) ch[it[i].dir].push(i);
    const index = (list) => ({ i: Int32Array.from(list), close: Float64Array.from(list.map((i) => bars[i].time + ms)) });
    ctx.struct[tf] = { tf, bars, ms, it, ch: { 1: index(ch[1]), [-1]: index(ch[-1]) }, lastClose: bars.length ? bars[bars.length - 1].time + ms : -Infinity };
  }
  ctx.levels.sort((a, b) => a.born - b.born || (a.id < b.id ? -1 : 1));
  ctx.levelBorn = ctx.levels.map((l) => l.born);
  ctx.levelById = new Map(ctx.levels.map((l) => [l.id, l]));
  const pd = (name) => { const l = ctx.levels.filter((x) => x.name === name); return { born: l.map((x) => x.born), price: l.map((x) => x.price) }; };
  ctx.pdh = pd("PDH"); ctx.pdl = pd("PDL");
  if (ctx.base === "LTA" || ctx.base === "LTH") ctx.chart = chartLevels(ctx);
  return ctx;
}

// the chart levels of LTA or LTH (lturn_levels.js) from the history's candles, each taken through the ledger on the cut 1m
// candles and the 5m candles rebuilt from them (as events.js reads its levels' touches). Kept apart from ctx.levels, so the
// targets (G4, the next untouched level) read the same levels in every part
function chartLevels(ctx) {
  const c = ctx.c, codes = new Set(ctx.base === "LTA" ? LTA_CHART : LTH_LEVELS.filter((x) => LV.CODES.includes(x)));
  const minutes = (a, z) => { const out = []; for (let i = c.idx(a); i < c.n && c.time[i] < z; i++) out.push({ time: c.time[i], high: c.high[i], low: c.low[i] }); return out; };
  const bars = { "5m": ctx.b5raw || ctx.b5, "15m": ctx.b15raw || ctx.b15, "1h": ctx.b1h || [], "4h": ctx.b4h || [], "1d": ctx.b1d || [] };
  return LV.instancesOf({ bars, b5: ctx.b5, minutes, since: ctx.from - 2 * DAY, horizon: ctx.horizon, codes });
}

// ---- the takes: one spec per take and window. { W: { w, day, open, close }, next, follow, lv, take, rel, nTaken }
function specsOf(ctx) {
  const kzByDay = new Map(), pdByBorn = new Map(), out = [], untaken = { 0: 0, 3: 0, 5: 0, 9: 0 };
  for (const lv of ctx.levels) {
    if (lv.levelKind === "kz") { if (!kzByDay.has(lv.ownerDay)) kzByDay.set(lv.ownerDay, []); kzByDay.get(lv.ownerDay).push(lv); }
    else if (lv.name === "PDH" || lv.name === "PDL") { if (!pdByBorn.has(lv.born)) pdByBorn.set(lv.born, []); pdByBorn.get(lv.born).push(lv); }
  }
  const order = (a, b) => LEVELS.indexOf(a.name) - LEVELS.indexOf(b.name);
  const wins = [...ctx.windows.values()].filter((w) => NEXT[w.w] && w.open >= ctx.from && w.open < ctx.to).sort((a, b) => a.open - b.open);
  for (const W of wins) {
    const nx = ctx.windows.get(`${NEXT[W.w][0]}|${addDays(W.day, NEXT[W.w][1])}`), fw = ctx.windows.get(`${FOLLOW[W.w][0]}|${addDays(W.day, FOLLOW[W.w][1])}`);
    if (!nx || !fw) continue;
    const reads = (kzByDay.get(W.day) || []).filter((lv) => READS[W.w].includes(boxOf(lv.name)))
      .concat((pdByBorn.get(W.open - (W.open % DAY)) || []).filter((lv) => lv.born < W.close && lv.expire > W.open)).sort(order);
    const base = { W: { w: W.w, day: W.day, open: W.open, close: W.close }, next: nx.open, follow: fw.open };
    for (const side of [1, -1]) {
      const taken = [];
      for (const lv of reads) {
        if (lv.side !== side) continue;
        if (lv.touch == null || lv.touch >= W.close) { untaken[W.w]++; continue; }
        taken.push(lv);
        out.push(Object.assign({ lv, take: lv.touch, rel: lv.touch < W.open ? "before" : "inside", nTaken: 1, anyName: null }, base));
      }
      // AnyH, AnyL: the window's highs (lows) taken by its close, the group. Each row's take is the last of them taken by its
      // CHoCH's close (anyTakeOf, rules.md 2026-10-31 22:00 point 2). The spec holds the earliest: the CHoCH is looked for after it
      if (taken.length) {
        const lv = taken.reduce((a, b) => (b.touch < a.touch ? b : a));
        out.push(Object.assign({ lv, take: lv.touch, rel: lv.touch < W.open ? "before" : "inside", nTaken: taken.length, anyName: side === 1 ? "AnyH" : "AnyL", group: taken }, base));
      }
    }
  }
  // at any hour: every touch of a killzone box or of the previous day's high or low
  const any = ctx.levels.filter((lv) => lv.touch != null && lv.touch >= ctx.from && lv.touch < ctx.to && (lv.levelKind === "kz" ? READS[0].includes(boxOf(lv.name)) : lv.name === "PDH" || lv.name === "PDL"))
    .sort((a, b) => a.touch - b.touch || order(a, b));
  for (const lv of any) out.push({ W: { w: 0, day: lv.touchDay, open: lv.touch, close: lv.touch + ANY_WAIT }, next: lv.touch + ANY_WAIT, follow: lv.touch + 2 * ANY_WAIT, lv, take: lv.touch, rel: "any", nTaken: 1, anyName: null });
  return { specs: out, untaken };
}

// the spec of an AnyH or AnyL row read at T: the last level of the group taken before T (its 1m touch closed by T), nTaken
// counted to T. With no CHoCH, T is the window's close (the whole group). A take after T changes nothing read at T. Two levels
// taken in the same minute: the first in LEVELS order (the group's order), as the simulation reads 23 Oct
function anyTakeOf(sp, T) {
  const taken = sp.group.filter((lv) => lv.touch < T), lv = taken.reduce((a, b) => (b.touch > a.touch ? b : a));
  return Object.assign({}, sp, { lv, take: lv.touch, rel: lv.touch < sp.W.open ? "before" : "inside", nTaken: taken.length });
}

// ---- the takes of LTA (all liquidity, rules.md 2026-10-31 16:30 point 11): the ten windows, each with the levels it reads, the
// levels LT already reads in the same window left out. The waits read the ten windows on the clock: the next window's open
// (W1, the CHoCH's deadline) and the open of the one after it (W2). The previous window bounds a chart level's take before
// the window. A level of the window:
//   a killzone box   its first 1m touch (the events' touch), after the box ended and before the window closes (as LT)
//   PDH to PWL       the events' level standing at the window's open (born by then, not expired), its first touch before
//                    the window closes (as LT reads the previous day's high and low)
//   a chart level    (lturn_levels.js) inside: the first take of that code inside the window, the level the rising (falling)
//                    price reaches first. before: the last take of that code in the window before, the freshest one taken
//                    before the window opens. A later take of the same code in the window is never a second row
const clockStep = (w, day, k) => { let x = w, d = day; for (let q = 0; q < Math.abs(k); q++) { if (k > 0) { if (x === 10) { x = 1; d = addDays(d, 1); } else x++; } else if (x === 1) { x = 10; d = addDays(d, -1); } else x--; } return `${x}|${d}`; };
// the levels a window of LTA reads, in the catalogue's order (its boxes, the standing levels, the chart levels), less LT's
function ltaLevelsOf(w) {
  return READS_ALL[w].flatMap((b) => [`${b} high`, `${b} low`]).concat(STANDING, LTA_CHART).filter((name) => !inLT(w, name));
}
// a level name's side: 1 a high (above price), -1 a low
const sideOfName = (name) => (/(high|_above|^PDH|^P4HH|^PWH|^P1HH|^AnyH)$/.test(name) ? 1 : -1);
function specsAllOf(ctx) {
  const out = [], untaken = {};
  const kzBy = new Map(), standing = [];
  for (const lv of ctx.levels) {
    if (lv.levelKind === "kz") { const k = `${lv.ownerDay}|${boxOf(lv.name)}`; if (!kzBy.has(k)) kzBy.set(k, []); kzBy.get(k).push(lv); }
    else if (STANDING.includes(lv.name)) standing.push(lv);
  }
  // the chart levels' takes by code, oldest first
  const takes = new Map();
  for (const x of ctx.chart || []) if (x.touch != null) { if (!takes.has(x.name)) takes.set(x.name, []); takes.get(x.name).push(x); }
  for (const list of takes.values()) list.sort((a, b) => a.touch - b.touch || (a.id < b.id ? -1 : 1));
  const firstIn = (list, a, z) => { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].touch < a) lo = m + 1; else hi = m; } return lo < list.length && list[lo].touch < z ? list[lo] : null; };
  const lastIn = (list, a, z) => { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].touch < z) lo = m + 1; else hi = m; } return lo > 0 && list[lo - 1].touch >= a ? list[lo - 1] : null; };
  const wins = [...ctx.windows.values()].filter((w) => w.w >= 1 && w.w <= 10 && w.open >= ctx.from && w.open < ctx.to).sort((a, b) => a.open - b.open);
  for (const W of wins) {
    const nx = ctx.windows.get(clockStep(W.w, W.day, 1)), fw = ctx.windows.get(clockStep(W.w, W.day, 2)), pv = ctx.windows.get(clockStep(W.w, W.day, -1));
    if (!nx || !fw) continue;
    const key = CATALOGUE_WINDOW_ALL[W.w], base = { W: { w: W.w, day: W.day, open: W.open, close: W.close }, next: nx.open, follow: fw.open };
    const miss = () => { untaken[key] = (untaken[key] || 0) + 1; };
    const ownerDay = W.w === 1 ? addDays(W.day, -1) : W.day;
    const fixed = READS_ALL[W.w].flatMap((b) => kzBy.get(`${ownerDay}|${b}`) || []).concat(standing.filter((lv) => lv.born <= W.open && lv.expire > W.open));
    for (const side of [1, -1]) {
      for (const name of ltaLevelsOf(W.w)) {
        if (sideOfName(name) !== side) continue;
        if (!LV.CODES.includes(name)) {
          const lv = fixed.find((x) => x.name === name);
          if (!lv) { miss(); continue; }
          if (lv.touch == null || lv.touch >= W.close) { miss(); continue; }
          out.push(Object.assign({ lv, take: lv.touch, rel: lv.touch < W.open ? "before" : "inside", nTaken: 1, anyName: null }, base));
          continue;
        }
        const list = takes.get(name) || [];
        const b = pv ? lastIn(list, pv.open, W.open) : null, i = firstIn(list, W.open, W.close);
        if (b) out.push(Object.assign({ lv: b, take: b.touch, rel: "before", nTaken: 1, anyName: null }, base)); else miss();
        if (i) out.push(Object.assign({ lv: i, take: i.touch, rel: "inside", nTaken: 1, anyName: null }, base)); else miss();
      }
    }
  }
  return { specs: out, untaken };
}

// the Nexus day of a moment: the day of the window it falls in
function dayAt(ctx, t) {
  if (!ctx.winList) ctx.winList = [...ctx.windows.values()].sort((a, b) => a.open - b.open);
  const L = ctx.winList;
  let lo = 0, hi = L.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].open <= t) lo = m + 1; else hi = m; }
  return lo > 0 && t < L[lo - 1].close ? L[lo - 1].day : isoDay(t);
}

// ---- the takes of LTH (the higher timeframe version, rules.md 2026-10-31 16:30 point 12): the 20 levels of 1H and 4H, every
// take at any hour, the turn and the come back awaited 24 hours (as LT at any hour). The previous 4H high and low are the events'
// levels, the others lturn_levels.js
function specsHtfOf(ctx) {
  const list = ctx.levels.filter((lv) => (lv.name === "P4HH" || lv.name === "P4HL") && lv.touch != null).map((lv) => ({ lv, day: lv.touchDay }))
    .concat((ctx.chart || []).filter((x) => x.touch != null && LTH_LEVELS.includes(x.name)).map((lv) => ({ lv, day: null })))
    .filter((x) => x.lv.touch >= ctx.from && x.lv.touch < ctx.to)
    .sort((a, b) => a.lv.touch - b.lv.touch || ALL_LEVELS.indexOf(a.lv.name) - ALL_LEVELS.indexOf(b.lv.name) || (a.lv.id < b.lv.id ? -1 : 1));
  const out = list.map(({ lv, day }) => ({ W: { w: 0, day: day || dayAt(ctx, lv.touch), open: lv.touch, close: lv.touch + ANY_WAIT }, next: lv.touch + ANY_WAIT, follow: lv.touch + 2 * ANY_WAIT, lv, take: lv.touch, rel: "any", nTaken: 1, anyName: null }));
  return { specs: out, untaken: {} };
}

// the takes of the context's base part
const specsFor = (ctx) => (ctx.base === "LTA" ? specsAllOf(ctx) : ctx.base === "LTH" ? specsHtfOf(ctx) : specsOf(ctx));

// the k-th CHoCH of a direction, the first whose close is after `after` and at or before `until`: -1 when none
function firstChoch(S, dir, after, until, horizon) {
  const cl = S.ch[dir].close;
  let lo = 0, hi = cl.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (cl[m] <= after) lo = m + 1; else hi = m; }
  return lo < cl.length && cl[lo] <= until && cl[lo] <= horizon ? lo : -1;
}

// ---- one signal: the CHoCH k of S in the direction dir after the take
function signalOf(ctx, S, dir, k, sp, play) {
  const c = ctx.c, tick = ctx.tick, i = S.ch[dir].i[k], bar = S.bars[i], sigAt = bar.time + S.ms, close = bar.close, lv = sp.lv, s = lv.side;
  const ia = c.idx(sp.take), iz = c.idx(sigAt);
  const ext = iz > ia ? X.range(dir === -1 ? c.hiT : c.loT, ia, iz) : NaN, swept = iz > ia ? X.range(s === 1 ? c.hiT : c.loT, ia, iz) : NaN;
  // the CHoCH leg: from the extreme against the trade to the best price for the trade after it, up to the CHoCH close
  const ie = Number.isNaN(ext) ? -1 : X.first(dir === -1 ? c.hiT : c.loT, ia, iz, ext);
  const legEnd = ie >= 0 ? X.range(dir === -1 ? c.loT : c.hiT, ie, iz) : NaN, legLen = Math.abs(ext - legEnd);
  const extAgainst = (a, z) => { const ja = c.idx(a), jz = c.idx(z); return jz > ja ? X.range(dir === 1 ? c.loT : c.hiT, ja, jz) : NaN; };
  const st = {};
  st.P1 = (play === "turn" ? ext : dir === 1 ? bar.low : bar.high) - dir * tick;
  st.P2 = extAgainst(sigAt - 15 * MIN, sigAt) - dir * tick;
  const j5 = lastClosed(ctx.b5, M5, sigAt), j15 = lastClosed(ctx.b15, M15, sigAt);
  st.P3 = (j5 >= 0 ? (dir === 1 ? ctx.sw5.lastLow[j5] : ctx.sw5.lastHigh[j5]) : NaN) - dir * tick;
  st.P4 = (j15 >= 0 ? (dir === 1 ? ctx.sw15.lastLow[j15] : ctx.sw15.lastHigh[j15]) : NaN) - dir * tick;
  st.P5 = NaN;
  const r1 = ctx.tab1h ? X.lastRow(ctx.tab1h, HOUR, sigAt) : -1;
  if (r1 >= 0) {
    const f1 = ctx.tab1h.get(r1, "swLegFrom"), t1 = ctx.tab1h.get(r1, "swLegTo"), ld = Math.sign(t1 - f1);
    if (!Number.isNaN(f1) && !Number.isNaN(t1) && ld !== 0) {
      if (ld === dir) st.P5 = f1 - dir * tick;
      else {
        const ja = c.idx(ctx.tab1h.time(r1) + HOUR), jz = c.idx(sigAt);
        const e1 = jz > ja ? X.range(ld === 1 ? c.hiT : c.loT, ja, jz) : t1;
        st.P5 = (ld === 1 ? Math.max(t1, e1) : Math.min(t1, e1)) - dir * tick;
      }
    }
  }
  st.P6 = NaN;
  if (play === "twin") {
    const t5 = sp.take - (sp.take % M5), j = at(ctx.b5, t5), tb = ctx.b5[j] && ctx.b5[j].time === t5 ? ctx.b5[j] : null;
    // the take's 5m candle as known at the signal: a 1m CHoCH may close before that candle does, then only its minutes
    // before the signal are read (a 5m or a 4H CHoCH always closes after it, the whole candle)
    let wick = tb ? (s === 1 ? tb.high : tb.low) : NaN;
    if (tb && sigAt < t5 + M5) { const ja = c.idx(t5), jz = c.idx(sigAt); wick = jz > ja ? X.range(s === 1 ? c.hiT : c.loT, ja, jz) : NaN; }
    if (tb) st.P6 = lv.price - dir * (s * (wick - lv.price));
  }
  for (const key of Object.keys(st)) st[key] = X.cleanPrice(st[key]);
  return {
    k, i, at: sigAt, close, bar, broken: S.it[i].level, ext, swept,
    limits: { E1: S.it[i].level, E2: X.snapTo((bar.high + bar.low) / 2, tick), E3: X.snapTo((ext + close) / 2, tick), E4: NaN },
    stops: st, g6a: legEnd + dir * 0.236 * legLen, g6b: legEnd + dir * 0.618 * legLen,
  };
}

// one play of a signal: the block in stored units
function playBlock(ctx, sig, dir, play, en, st, expiry, L) {
  const c = ctx.c, tick = ctx.tick, TK = (p) => (p - L) / tick, tmin = (t) => (t - EPOCH) / MIN;
  const limit = sig.limits[en], stop = sig.stops[st], isLimit = !Number.isNaN(limit);
  let b;
  if (st === "P6" && play === "turn") b = X.newBlock(19);
  else if (Number.isNaN(stop)) b = X.newBlock(9);
  else if (isLimit && dir * (limit - sig.close) >= 0) b = X.newBlock(6);
  else if (isLimit && dir * (limit - stop) <= 0) b = X.newBlock(14);
  else b = X.playOne(c, { dir, sigAt: sig.at, delay: 0, limit, stop, winClose: expiry - HOUR, tick, level: L });
  if (b.why) b.stopT = Number.isNaN(stop) ? NaN : TK(stop);
  b.limT = TK(limit); b.sig = tmin(sig.at); b.ranR = NaN;
  if (b.why === 7) {
    const i0 = c.idx(sig.at), i1 = Math.min(c.n, c.idx(expiry));
    const best = i1 > i0 ? X.range(dir === 1 ? c.hiT : c.loT, i0, i1) : NaN;
    b.ranR = (dir * (best - limit)) / Math.abs(limit - stop);
  }
  b.g4T = TK(X.nearestLevel(ctx, sig.at, dir, isLimit ? limit : sig.close));
  b.g5T = ctx.tab5 ? TK(X.nearestLiquidity(ctx.tab5, X.lastRow(ctx.tab5, M5, sig.at), dir)) : NaN;
  b.g6aT = TK(sig.g6a); b.g6bT = TK(sig.g6b);
  return b;
}

// the bias at T for a trade in the direction dir, coded 1 with, -1 against, 0 mixed, NaN unknown
function biasAt(ctx, T, dir) {
  const rel = (v) => (Number.isNaN(v) ? NaN : v === 0 ? 0 : Math.sign(v) * dir), out = {}, t5 = ctx.tabs["5m"];
  const r5 = t5 ? X.lastRow(t5, M5, T) : -1;
  for (const [k, tf] of Object.entries(BIAS_TFS)) {
    out[`bias_swing_${k}`] = rel(t5 ? t5.get(r5, `sw_${tf}`) : NaN);
    out[`bias_internal_${k}`] = rel(t5 ? t5.get(r5, `in_${tf}`) : NaN);
    out[`bias_ema_${k}`] = rel(t5 ? t5.get(r5, `ema_${tf}`) : NaN);
    const tab = ctx.tabs[tf];
    out[`bias_break_${k}`] = rel(tab ? tab.get(X.lastRow(tab, TF_MS[tf], T), "swTrend") : NaN);
  }
  const d = ctx.tabs["1d"], rd = d ? X.lastRow(d, DAY, T) : -1;
  out.bias_prevday = rel(rd >= 0 ? d.get(rd, "close") - d.get(rd, "open") : NaN);
  let lo = 0, hi = ctx.kzClose.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ctx.kzClose[m].close <= T) lo = m + 1; else hi = m; }
  out.bias_prevsession = rel(lo > 0 ? ctx.kzClose[lo - 1].dir : NaN);
  return out;
}

// ---- one row
function rowOf(ctx, sp0, tf, play, out, off, counts) {
  const s = sp0.lv.side, dir = play === "turn" ? -s : s, S = ctx.struct[tf];
  // AnyH and AnyL: the CHoCH after the group's first take, the take the last of the group taken by that CHoCH's close
  let sp = sp0;
  if (sp0.group) {
    const k0 = firstChoch(S, dir, Math.max(sp0.take, sp0.W.open), sp0.next, ctx.horizon);
    sp = anyTakeOf(sp0, k0 < 0 ? sp0.W.close : S.ch[dir].close[k0]);
  }
  const lv = sp.lv, L = lv.price, tick = ctx.tick;
  const TK = (p) => (p - L) / tick, tmin = (t) => (t - EPOCH) / MIN, set = (name, v) => { out[off + CI[name]] = v; };
  for (let k = 0; k < NC; k++) out[off + k] = NaN;
  const name = sp.anyName || lv.name;
  set("coin", E.COINS.indexOf(ctx.coin)); set("set", SETCODE[ctx.set] || 0); set("day", sp.W.day ? (Date.parse(sp.W.day + "T00:00:00Z") - EPOCH) / DAY : NaN); set("w", sp.W.w);
  set("play", play === "turn" ? 1 : 2); set("levelName", ALL_LEVELS.indexOf(name) + 1); set("levelKind", LEVEL_KIND[lv.levelKind] || 2); set("nTaken", sp.nTaken);
  set("levelSide", s); set("side", dir); set("levelPrice", L); set("tick", tick); set("tTake", tmin(sp.take)); set("takeRel", TAKE_REL[sp.rel]);
  if (sp.W.w) set("takeMinIntoWindow", (sp.take - sp.W.open) / MIN);
  set("tWinOpen", tmin(sp.W.open)); set("tWinClose", tmin(sp.W.close)); set("tNextOpen", tmin(sp.next)); set("tFollowOpen", tmin(sp.follow)); set("chochTf", S.ms / MIN);
  const k = firstChoch(S, dir, Math.max(sp.take, sp.W.open), sp.next, ctx.horizon);
  const noRow = (why) => { set("rowWhy", why); for (const b of BLOCKS) out[off + b.base] = 1; counts.rowWhy[why] = (counts.rowWhy[why] || 0) + 1; };
  if (k < 0) { noRow(Math.min(S.lastClose, ctx.horizon) < sp.next ? 2 : 1); return; }
  const sig = signalOf(ctx, S, dir, k, sp, play);
  set("rowWhy", 0); counts.rowWhy[0] = (counts.rowWhy[0] || 0) + 1;
  set("tChoch", tmin(sig.at)); set("chochInside", sig.at <= sp.W.close ? 1 : 0); if (sp.W.w) set("chochMinIntoWindow", (sig.at - sp.W.open) / MIN);
  set("brokenT", TK(sig.broken)); set("cHighT", TK(sig.bar.high)); set("cLowT", TK(sig.bar.low)); set("cCloseT", TK(sig.close)); set("extT", TK(sig.ext)); set("sweptT", TK(sig.swept));
  set("g3T", TK(X.otherSide(ctx, { levelKind: lv.levelKind, name: lv.name, level: lv.id, side: s }, sig.at)));
  const bias = biasAt(ctx, sig.at, dir);
  for (const b of BIAS) set(b, bias[b]);
  const sig2 = new Map();
  for (const { t, en, wt, st, base } of BLOCKS) {
    if (t !== "T1") continue;
    const expiry = wt === "W2" ? sp.follow : sp.next;
    const b1 = playBlock(ctx, sig, dir, play, en, st, expiry, L);
    for (let q = 0; q < BF.length; q++) out[off + base + q] = b1[BF[q]];
    counts.t1Why[b1.why] = (counts.t1Why[b1.why] || 0) + 1;
    // T2: the second CHoCH against the same take after the first trade lost at 1.5R, by the next window's open
    let b2;
    const r = X.resolve(b1, dir, 1.5);
    if (r.why || r.won) b2 = X.newBlock(16);
    else {
      const lossEnd = EPOCH + b1.stopAt * MIN + MIN, k2 = firstChoch(S, dir, lossEnd - 1, sp.next, ctx.horizon);
      if (k2 < 0) b2 = X.newBlock(17);
      else {
        if (!sig2.has(k2)) sig2.set(k2, signalOf(ctx, S, dir, k2, sp, play));
        b2 = playBlock(ctx, sig2.get(k2), dir, play, en, st, expiry, L);
      }
    }
    const base2 = BASE[`T2_${en}_${wt}_${st}`];
    for (let q = 0; q < BF.length; q++) out[off + base2 + q] = b2[BF[q]];
  }
}

// the whole table of a coin. Returns { rows (Float32Array), n, cols, counts }. With sink(rows), the rows are handed to it in
// blocks of CHUNK rows, oldest first, and rows is null (the table of LTA does not fit in one array)
const CHUNK = 2048;
function build(ctx, sink) {
  prepare(ctx);
  const tfs = ctx.tfs || CHOCH_TFS, { specs, untaken } = specsFor(ctx), n = specs.length * tfs.length * PLAYS.length;
  const counts = { rows: n, takes: specs.length, takesByWindow: {}, untakenByWindow: untaken, rowWhy: {}, t1Why: {} };
  for (const sp of specs) { const key = CATALOGUE_WINDOW_ALL[sp.W.w]; counts.takesByWindow[key] = (counts.takesByWindow[key] || 0) + 1; }
  if (!sink) {
    const rows = new Float32Array(n * NC);
    let r = 0;
    for (const sp of specs) for (const tf of tfs) for (const play of PLAYS) rowOf(ctx, sp, tf, play, rows, (r++) * NC, counts);
    return { rows, n, cols: COLS, counts };
  }
  const buf = new Float32Array(CHUNK * NC);
  let k = 0;
  for (const sp of specs) for (const tf of tfs) for (const play of PLAYS) { rowOf(ctx, sp, tf, play, buf, (k++) * NC, counts); if (k === CHUNK) { sink(buf); k = 0; } }
  if (k) sink(buf.subarray(0, k * NC));
  return { rows: null, n, cols: COLS, counts };
}

// ---- reading a table
function tableOf(rows, n, cols) {
  const ci = Object.fromEntries(cols.map((c, i) => [c, i])), nC = cols.length;
  const get = (r, name) => rows[r * nC + ci[name]];
  const block = (r, trade, entry, wait, stop) => { const b = {}, o = r * nC + ci[`${blockKey(trade, entry, wait, stop)}_why`]; for (let q = 0; q < BF.length; q++) b[BF[q]] = rows[o + q]; return b; };
  return { rows, n, cols, ci, get, block };
}
// a file of float32 read piece by piece: readFileSync refuses a file over 2 GiB, and a table of LTA or LTAX is about 2.2 GB
function readF32(file, piece = 1 << 30) {
  const size = fs.statSync(file).size, rows = new Float32Array(size / 4), bytes = new Uint8Array(rows.buffer), fd = fs.openSync(file, "r");
  try {
    for (let at = 0; at < size; ) {
      const got = fs.readSync(fd, bytes, at, Math.min(piece, size - at), at);
      if (got <= 0) throw new Error(`${file}: read stopped at byte ${at} of ${size}`);
      at += got;
    }
  } finally { fs.closeSync(fd); }
  return rows;
}
function readTable(set, coin, dir = path.join(E.OUT_ROOT, set), part = "LT") {
  const prefix = PARTS[part].prefix, meta = JSON.parse(fs.readFileSync(path.join(dir, `${prefix}-${coin}.json`), "utf8"));
  return Object.assign(tableOf(readF32(path.join(dir, `${prefix}-${coin}.f32`)), meta.n, meta.cols), { meta });
}
// the catalogue's id of a stored row (docs/catalogue.json rows of kind liquidity_turn): its part from the base part of the table
// (LT, LTA or LTH) and the CHoCH timeframe (LT on 5m and 15m, LTX on 1m and 4H, LTA and LTAX, LTH on 1H and LTHX), the window,
// the level, the take, the CHoCH and the side. LTX|NYAM|LondonH|inside|1m|short
function catalogueIdOf(tab, r, base = "LT") {
  const tf = TF_OF_MIN[tab.get(r, "chochTf")], take = Object.keys(TAKE_REL).find((k) => TAKE_REL[k] === tab.get(r, "takeRel"));
  const level = CATALOGUE_LEVEL_ALL[ALL_LEVELS[tab.get(r, "levelName") - 1]];
  return [PART_ID[base][tf], CATALOGUE_WINDOW_ALL[tab.get(r, "w")], level, take, tf, tab.get(r, "side") === 1 ? "long" : "short"].join("|");
}
// the target of a block as resolve takes it: a multiple of R, or { T } a price in ticks from the level
function targetOf(tab, r, b, target) {
  if (RMULT[target]) return RMULT[target];
  return { T: target === "G3" ? tab.get(r, "g3T") : target === "G4" ? b.g4T : target === "G5" ? b.g5T : target === "G6a" ? b.g6aT : b.g6bT };
}
// one block's result at a target (touches.js resolve)
function playOf(tab, r, trade, entry, wait, stop, target) {
  const b = tab.block(r, trade, entry, wait, stop);
  return X.resolve(b, tab.get(r, "side"), targetOf(tab, r, b, target));
}

// ---- loading a coin
function loadEvents(file) {
  const out = [], text = fs.readFileSync(file, "utf8");
  for (let a = 0; a < text.length;) {
    let z = text.indexOf("\n", a);
    if (z < 0) z = text.length;
    if (text.startsWith('{"kind":"level"', a) || text.startsWith('{"kind":"touch"', a) || text.startsWith('{"kind":"window","event":"close"', a)) out.push(JSON.parse(text.slice(a, z)));
    a = z + 1;
  }
  return out;
}
function loadContext(set, coin, from, to, inMemory, tfs = CHOCH_TFS, base = "LT") {
  const T = require("../../../../tools/find-setups.js");
  const Lb = require("../../../edge/lib/edge-lib.js");
  const { DatabaseSync } = require("node:sqlite");
  const until = to + 32 * DAY, db = new DatabaseSync(T.HISTORY, { readOnly: true }), chart = base !== "LT";
  let c, b5, b15, b4h = null, b1h = null, b1d = null, events, eventsFrom;
  try {
    c = X.minutesOf(db.prepare("SELECT t AS time, o AS open, h AS high, l AS low, c AS close FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 8 * DAY, until));
    c.silences = X.silencesFrom(db, from - 8 * DAY, until);
    b5 = T.load(db, coin, "5m", from - 20 * DAY, until);
    b15 = T.load(db, coin, "15m", from - 20 * DAY, until);
    if (tfs.includes("4h") || chart) b4h = T.load(db, coin, "4h", from - 120 * DAY, until); // the 4H CHoCH settles, as find-setups.js reads
    // the chart levels of LTA and LTH read the 1H, 4H and Daily candles (events.js loadCandles reads them as far back)
    if (chart) { b1h = T.load(db, coin, "1h", from - 40 * DAY, until); b1d = T.load(db, coin, "1d", from - 400 * DAY, until); }
    if (inMemory) { events = E.build(E.loadCandles(db, coin, from, to), { from, to }).events; eventsFrom = "events.js build, in memory"; }
  } finally { db.close(); }
  if (!inMemory) { eventsFrom = path.join(E.OUT_ROOT, set, `events-${coin}.jsonl`); events = loadEvents(eventsFrom); }
  const raw = {};
  for (const tf of Object.keys(TAB_COLS)) { try { raw[tf] = Lb.read(coin, tf, X.V2); } catch (e) { raw[tf] = null; } }
  const tabs = slimAll(raw);
  return { ctx: contextOf({ coin, set, from, to, c, b5, b15, b4h, b1h, b1d, tabs, events, tfs, base }), eventsFrom, tabsFound: Object.keys(raw).filter((k) => raw[k]) };
}

// the arguments: <set> <coin> [--ltx | --part=NAME]. { set, coin, part, tfs, prefix (of the files written) }, part null when the
// name is not a part
function argsOf(argv) {
  const flag = argv.find((a) => a.startsWith("--part=")), named = flag ? flag.slice("--part=".length) : null;
  const part = argv.includes("--ltx") ? "LTX" : named || "LT", [set, coin] = argv.filter((a) => !a.startsWith("--"));
  return PARTS[part] ? Object.assign({ set, coin, part }, PARTS[part]) : { set, coin, part: null };
}

function main() {
  const { set, coin, part, tfs, prefix } = argsOf(process.argv.slice(2));
  const custom = !!process.env.LTURN_FROM;
  if (!part || !set || !E.COINS.includes(coin) || (!custom && !E.SETS[set]) || (custom && (!process.env.LTURN_TO || !process.env.LTURN_OUT))) {
    console.error(`usage: node lturn.js <set> <coin> [--ltx | --part=${Object.keys(PARTS).join("|")}]   (LTURN_FROM, LTURN_TO and LTURN_OUT for dates outside events.js SETS)`);
    process.exit(2);
  }
  const base = BASE_OF[part], t0 = Date.now();
  const fromDay = custom ? process.env.LTURN_FROM : E.SETS[set][0], toDay = custom ? process.env.LTURN_TO : E.SETS[set][1];
  const from = Date.parse(fromDay + "T00:00:00Z"), to = Date.parse(toDay + "T00:00:00Z");
  const { ctx, eventsFrom, tabsFound } = loadContext(set, coin, from, to, custom, tfs, base);
  const loaded = Date.now();
  const dir = custom ? process.env.LTURN_OUT : path.join(E.OUT_ROOT, set);
  fs.mkdirSync(dir, { recursive: true });
  // the rows written in blocks as they are built: the same bytes as one array, in the memory of one block
  const file = path.join(dir, `${prefix}-${coin}.f32`), fd = fs.openSync(file, "w");
  let n, counts;
  try { ({ n, counts } = build(ctx, (rows) => fs.writeSync(fd, Buffer.from(rows.buffer, rows.byteOffset, rows.byteLength)))); } finally { fs.closeSync(fd); }
  const built = Date.now();
  const T = require("../../../../tools/find-setups.js");
  let commit = null, st = null;
  try { commit = execSync("git rev-parse --short HEAD", { cwd: path.join(__dirname, "..", "..", "..", ".."), stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { commit = null; }
  try { st = fs.statSync(T.HISTORY); } catch (e) { st = null; }
  const summary = {
    coin, set, part, chochTfs: tfs, from: fromDay, to: toDay, built: new Date().toISOString(), commit, seed: "none, deterministic",
    fingerprint: st ? { history: T.HISTORY, size: st.size, mtime: new Date(st.mtimeMs).toISOString(), master: X.V2, masterTables: tabsFound, events: eventsFrom } : null,
    n, tick: ctx.tick, minutes: ctx.c.n, levels: ctx.levels.length, badPrints: ctx.badPrints || 0,
    loadSec: +((loaded - t0) / 1000).toFixed(1), buildSec: +((built - loaded) / 1000).toFixed(1),
    counts: Object.assign({}, counts, { rowWhy: Object.fromEntries(Object.entries(counts.rowWhy).map(([k, v]) => [`${k} ${ROW_WHY[k]}`, v])), t1Why: Object.fromEntries(Object.entries(counts.t1Why).map(([k, v]) => [`${k} ${WHY[k]}`, v])) }),
    rowWhy: ROW_WHY, why: WHY, levels: LEVELS, catalogueLevel: CATALOGUE_LEVEL, catalogueWindow: CATALOGUE_WINDOW, blockFields: BF, cols: COLS,
  };
  // LTA and LTH: the level codes of every part, the ten windows, the chart levels read
  if (base !== "LT") Object.assign(summary, { base, levels: ALL_LEVELS, catalogueLevel: CATALOGUE_LEVEL_ALL, catalogueWindow: CATALOGUE_WINDOW_ALL, chartLevels: (ctx.chart || []).length });
  summary.runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(dir, `${prefix}-${coin}.json`), JSON.stringify(summary));
  console.log(`${set} ${coin} ${part}: ${n} rows (${counts.takes} takes), ${summary.runtimeSec}s (load ${summary.loadSec}, build ${summary.buildSec})`);
}

if (require.main === module) main();
module.exports = { build, prepare, contextOf, specsOf, specsAllOf, specsHtfOf, specsFor, chartLevels, minuteBars, chochBars, catalogueIdOf, argsOf, PARTS, BASE_OF, PART_ID, LTX_TFS, LTH_TFS, PART_OF_TF, TF_OF_MIN, anyTakeOf,
  ALL_LEVELS, CATALOGUE_LEVEL_ALL, CATALOGUE_WINDOW_ALL, READS_ALL, STANDING, LTA_CHART, LTH_LEVELS, inLT, ltaLevelsOf, sideOfName, clockStep, dayAt, signalOf, playBlock, biasAt, rowOf, firstChoch, slim, slimAll, tableOf, readF32, readTable, targetOf, playOf, blockKey, loadEvents, loadContext,
  COLS, CI, NC, BLOCKS, BASE, BF, FACTS, BIAS, LEVELS, CATALOGUE_LEVEL, CATALOGUE_WINDOW, ENTRIES, COMBOS, STOPS, TRADES, PLAYS, CHOCH_TFS, TARGETS, WHY, ROW_WHY, READS, NEXT, FOLLOW, TAB_COLS };
