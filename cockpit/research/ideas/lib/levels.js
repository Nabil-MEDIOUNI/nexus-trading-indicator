// The shared readings of a session level and its touch, for every idea (the skill studying-trade-ideas). Every reading is the
// engine's, the same code the Cockpit chart draws with, never a second copy:
//   cores(c, from, to)        the Asia box of every London and the first 1m touch of its high and low (engine/level-ledger.js)
//   prepare(c, from, to)      a coin's ledger, session boxes, day levels, direction table series, ATRs and drawings
//   lineOf(ctx, core, side)   everything known at the touch minute's open: the direction table on six timeframes, the
//                             previous day's and 4H levels, the opens, the ranges and ATRs, every chart level kind near
//                             (drawn.js fvgShown, srShown, liquidityShown, concepts.js equal levels), the wide reach, SMT
//   cutAt, cutCores, known    the cut test: the candles and the other coins' touches known at a moment
// Known at the touch means every candle closed by the touch minute's open, and of the touch minute only that it reached the
// level (docs/ideas/README.md lesson 2). Moved here from the first study's lib/levels.js, 2026-11-06.
"use strict";
const fs = require("fs");
const path = require("path");
const M = require("../../../engine/market.js");
const K = require("../../../engine/killzone-setups.js");
const LL = require("../../../engine/level-ledger.js");
const O = require("../../../engine/nexus-overlay.js");
const C = require("../../../engine/concepts.js");
const DR = require("../../../engine/drawn.js");
const F = require("./find.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const TF_MS = F.TF_MS;
const ST = O.SETTINGS;
const SETS = { discovery: ["2022-04-25", "2024-10-25"], confirmation: ["2024-10-25", "2026-04-25"], check: ["2026-11-01", "2026-11-02"] };
const COINS = M.WATCHLIST;
const GROUP_A = new Set(["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"]);
// the thresholds of rules.md point 3
const NEAR_PCT = 0.25, RANGE_DAYS = 20, RANGE_LEAST = 10, RANGE_TIGHT = 0.75, RANGE_WIDE = 1.25;
const ATR_LEN = 14, ATR_DAYS = 30, ATR_LEAST = 15, ATR_LOW = 0.75, ATR_HIGH = 1.25;
const WIDE_MIN = 15 * MIN, REF_CHOCH_MAX = 7 * DAY;
const TFS = ["1d", "4h", "1h", "15m", "5m", "1m"];
const KEY = { "1d": "d", "4h": "h4", "1h": "h1", "15m": "m15", "5m": "m5", "1m": "m1" };
const BARS = { "1d": "b1d", "4h": "b4h", "1h": "b1h", "15m": "b15", "5m": "b5", "1m": "m1" };
const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const lastClosed = F.lastClosed; // the index of the last candle of length ms closed by T, -1 when none
const median = (xs) => { const a = xs.filter((x) => Number.isFinite(x)).sort((p, q) => p - q); return a.length ? (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : null; };
const pct = (price, ref) => (ref ? Math.round(((price - ref) / ref) * 1e6) / 1e4 : null); // percent of ref, 4 decimals
const sgn = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);
const band3 = (rel, lo, hi) => (rel == null ? null : rel < lo ? "low" : rel > hi ? "high" : "normal");
const nyDate = (t) => new Date(t - M.nyOffsetHours(t) * HOUR).toISOString().slice(0, 10);

// the 14 ATR (Wilder) of a series, as engine/fvg.js and 02_common/ideas.js: NaN before `len` changes
function atrSeries(bars, len = ATR_LEN) {
  const out = new Float64Array(bars.length).fill(NaN);
  let a = null;
  for (let i = 1; i < bars.length; i++) {
    const tr = Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - bars[i - 1].close), Math.abs(bars[i].low - bars[i - 1].close));
    a = a === null ? tr : (a * (len - 1) + tr) / len;
    if (i >= len) out[i] = a;
  }
  return out;
}

// the direction table's three columns of one timeframe, candle by candle, each known at its candle's close
function tableSeries(bars, tf) {
  const out = { bars, ms: TF_MS[tf] };
  out.internal = M.internalStructureSeries(bars, ST.cbLength).map((x) => (x ? x.state : 0));
  const sw = M.swingStructureSeries(bars, C.swingLen(tf));
  out.swing = Array.from(sw, (x) => (x ? x.bias : 0));
  out.trend = Array.from(sw, (x) => (x ? x.trend : 0)); // the last break of the swing structure (the catalogue's bias:break)
  out.ema = M.emaChannelSeries(bars, ST.emaSlow, ST.emaFast).map((x) => x.state);
  return out;
}
// the table at a moment T: { d_internal, d_swing, d_ema, h4_..., h1_..., m15_..., m5_..., m1_... }, null when no candle closed
function tableAt(S, T) {
  const out = {};
  for (const tf of TFS) {
    const s = S[tf], i = lastClosed(s.bars, s.ms, T);
    for (const col of ["internal", "swing", "ema", "trend"]) out[`${KEY[tf]}_${col}`] = i >= 0 ? s[col][i] : null;
  }
  return out;
}

function minutesOf(m1) {
  return (a, z) => { const out = []; for (let i = at(m1, a); i < m1.length && m1[i].time < z; i++) out.push(m1[i]); return out; };
}

// ---- the cores: the Asia box of every London, both levels and their first touch. Cheap, read for every coin first so
// each coin's lines can count the other coins' touches (the market wide reach, SMT)
function cores(c, from, to) {
  const minutes = minutesOf(c.m1), L = LL.ledger(c.b5, minutes), boxes = K.sessionBoxes(c.b5);
  const asias = boxes.filter((x) => x.key === "Asia"), out = [];
  for (const london of boxes) {
    if (london.key !== "London" || london.start < from || london.start >= to) continue;
    let asia = null;
    for (const a of asias) if (a.end <= london.start && a.end > london.start - 12 * HOUR) asia = a;
    const day = nyDate(london.start);
    if (!asia) { out.push({ coin: c.coin, day, london, asia: null }); continue; }
    const touch = { high: L.touch(asia.high, true, asia.end), low: L.touch(asia.low, false, asia.end) };
    out.push({ coin: c.coin, day, london, asia, touch });
  }
  return { list: out, L, boxes, asias, minutes };
}
const stateOf = (t, london) => (t == null || t >= london.end ? "never reached" : t < london.start ? "set aside" : "event");

// ---- a coin prepared once: the cores, the ledger, the table series, the ATRs, the drawings' series
function prepare(c, from, to) {
  const ctx = Object.assign({ coin: c.coin }, c), k = cores(c, from, to);
  Object.assign(ctx, { cores: k.list, L: k.L, boxes: k.boxes, asias: k.asias, minutes: k.minutes });
  ctx.days = K.dayLevels(c.b5);
  ctx.S = Object.fromEntries(TFS.map((tf) => [tf, tableSeries(c[BARS[tf]], tf)]));
  ctx.atr = { "5m": atrSeries(c.b5), "4h": atrSeries(c.b4h), "1d": atrSeries(c.b1d) };
  ctx.eq = Object.fromEntries(["5m", "15m", "1h"].map((tf) => [tf, C.events(c[BARS[tf]], tf, ["equal"])]));
  ctx.memo = { sr: new Map(), lq: new Map(), fvg: new Map() };
  return ctx;
}
// the reference coin's series (BTC, ETH for BTC): the swing table and the 15m change of character list, no 1m needed
function reference(c) {
  const S = { "1d": tableSeries(c.b1d, "1d"), "4h": tableSeries(c.b4h, "4h"), "1h": tableSeries(c.b1h, "1h") };
  const it = M.internalStructureSeries(c.b15, ST.cbLength), choch = [];
  for (let i = 0; i < c.b15.length; i++) if (it[i] && it[i].event && it[i].isChoch) choch.push({ close: c.b15[i].time + TF_MS["15m"], dir: it[i].dir });
  return { coin: c.coin, S, choch };
}

// ---- the readings at the touch, each known at T (the touch minute's open)
// the previous UTC day's and the previous 4H candle's extremes, with their first touch by the ledger and whether taken by T
function dayAnd4h(ctx, T) {
  const out = {}, day = T - (T % DAY);
  let d = null;
  for (const x of ctx.days) if (x.day === day - DAY) d = x;
  const k = lastClosed(ctx.b4h, TF_MS["4h"], T), b = k >= 0 ? ctx.b4h[k] : null;
  for (const [name, lv, born] of [["pd", d, day], ["p4h", b, b ? b.time + TF_MS["4h"] : null]]) {
    if (!lv) { out[name] = null; continue; }
    const hi = ctx.L.touch(lv.high, true, born), lo = ctx.L.touch(lv.low, false, born);
    out[name] = { high: lv.high, low: lv.low, born, highTakenByTouch: hi != null && hi < T, lowTakenByTouch: lo != null && lo < T, highTouchAt: hi != null && hi < T ? hi : null, lowTouchAt: lo != null && lo < T ? lo : null };
  }
  return out;
}
const dirOf = (open, close) => (close > open ? "up" : close < open ? "down" : "flat");
// the first 1m open at or after t0 and at or before T (the touch minute's own open is known at T), null when none
function openFrom(ctx, t0, T) {
  const m = ctx.minutes(t0, T + MIN);
  return m.length ? m[0].open : null;
}
function nyMidnight(T) {
  const off = M.nyOffsetHours(T), d = new Date(T - off * HOUR), mid = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return mid + M.nyOffsetHours(mid + 12 * HOUR) * HOUR;
}
function opens(ctx, asia, london, T, level) {
  const d = new Date(T), utcDay = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const monday = utcDay - ((d.getUTCDay() + 6) % 7) * DAY, month = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const dailyOpen = (t0) => { const i = at(ctx.b1d, t0); return i < ctx.b1d.length && ctx.b1d[i].time <= T ? ctx.b1d[i].open : null; };
  const raw = { nyMidnight: openFrom(ctx, nyMidnight(T), T), day: openFrom(ctx, utcDay, T), week: dailyOpen(monday), month: dailyOpen(month), asia: openFrom(ctx, asia.start, asia.end - MIN), london: openFrom(ctx, london.start, T) };
  const out = {};
  for (const [k, p] of Object.entries(raw)) out[k] = p == null ? null : { price: p, side: sgn(level - p), pct: pct(level, p) };
  return out;
}
// the Asia range against the median of the last 20 Asia boxes' ranges (at least 10 of them)
function asiaRangeRel(ctx, asia) {
  const i = ctx.asias.indexOf(asia), prev = ctx.asias.slice(Math.max(0, i - RANGE_DAYS), i).map((a) => a.high - a.low);
  if (prev.length < RANGE_LEAST) return { median20: null, rel: null, state: null };
  const med = median(prev), rel = med > 0 ? (asia.high - asia.low) / med : null;
  return { median20: med, rel: rel == null ? null : Math.round(rel * 1e4) / 1e4, state: band3(rel, RANGE_TIGHT, RANGE_WIDE) };
}
// an ATR at the last candle closed by T against the median of its last 30 days of candles (at least 15 values)
function atrRel(bars, atr, ms, T) {
  const k = lastClosed(bars, ms, T);
  if (k < 0 || !Number.isFinite(atr[k])) return { atr: null, rel: null, state: null };
  const n = Math.round((ATR_DAYS * DAY) / ms), prev = Array.from(atr.slice(Math.max(0, k - n), k)).filter(Number.isFinite);
  if (prev.length < ATR_LEAST) return { atr: atr[k], rel: null, state: null };
  const med = median(prev), rel = med > 0 ? atr[k] / med : null;
  return { atr: atr[k], rel: rel == null ? null : Math.round(rel * 1e4) / 1e4, state: band3(rel, ATR_LOW, ATR_HIGH) };
}
// the S/R channels and the Liquidity Swings levels the timeframe's chart draws at its last closed candle (memoized by candle)
function srAt(ctx, tf, T) {
  const bars = ctx[BARS[tf]], k = lastClosed(bars, TF_MS[tf], T);
  if (k < 40) return [];
  const m = ctx.memo.sr;
  const key = `${tf}|${k}`;
  if (!m.has(key)) m.set(key, DR.srShown(bars.slice(Math.max(0, k - 330), k + 1)).map((c) => ({ lo: c.bottom, hi: c.top })));
  return m.get(key);
}
function lqAt(ctx, tf, T) {
  const bars = ctx[BARS[tf]], ms = TF_MS[tf], k = lastClosed(bars, ms, T);
  if (k < 60) return [];
  const m = ctx.memo.lq, key = `${tf}|${k}`;
  if (!m.has(key)) m.set(key, DR.liquidityShown(bars.slice(Math.max(0, k - 400), k + 1)).filter((l) => l.live).map((l) => ({ price: l.y, high: l.high, born: l.t1 + (ms * 15) })));
  return m.get(key);
}
// the FVGs the timeframe's chart draws at its last candle closed by T (drawn.js fvgShown: valid, fresh by the 5m candles,
// at least 0.25 ATR tall, the nearest per side to the level), memoized by candle (rules.md 2026-11-06 round 2 point 4)
// the lower candles known at T for a return into a gap: the 5m candles closed by T from `from` on, then the 1m candles of
// the 5m period still forming at T, before T (the 5m candle holding T also holds minutes after it, a leak)
function lowerAt(ctx, from, T) {
  const p = T - (T % TF_MS["5m"]), out = [];
  for (let i = at(ctx.b5, from); i < ctx.b5.length && ctx.b5[i].time < p; i++) out.push(ctx.b5[i]);
  for (const m of ctx.minutes(p, T)) out.push(m);
  return out;
}
function fvgAt(ctx, tf, T, level) {
  const bars = ctx[BARS[tf]], ms = TF_MS[tf], k = lastClosed(bars, ms, T);
  if (k < 25) return [];
  const m = ctx.memo.fvg, key = `${tf}|${T}|${level}`;
  // the last 2,000 candles of the timeframe, the chart's own reach (20 days of 15m, 5 years of Daily): the whole series per event is too slow
  const k0 = Math.max(0, k - 1999);
  if (!m.has(key)) m.set(key, DR.fvgShown(bars.slice(k0, k + 1), ms, { now: T, price: level, perSide: 1, lower: lowerAt(ctx, bars[k0].time, T) }).filter((z) => !z.forming));
  return m.get(key);
}
// every chart level standing and untaken at T, each { kind, price, side (1 above the level, -1 below, 0 at it), high }
function chartLevels(ctx, asia, T, level, high, other, pd4h) {
  const L = ctx.L, out = [];
  const add = (kind, price, isHigh, born) => { if (price == null || !(born <= T)) return; if (!L.alive(price, isHigh, born, T)) return; out.push({ kind, price, high: isHigh }); };
  // the opposite Asia level, the previous day's and 4H extremes
  add("asiaOpposite", other.level, !high, asia.end);
  for (const [name, lv] of [["pd", pd4h.pd], ["p4h", pd4h.p4h]]) {
    if (!lv) continue;
    add(name + "High", lv.high, true, lv.born);
    add(name + "Low", lv.low, false, lv.born);
  }
  // the FVGs the chart draws at T (drawn.js fvgShown), the near edge toward the level
  for (const tf of ["15m", "1h", "4h", "1d"]) {
    for (const z of fvgAt(ctx, tf, T, level)) {
      // the zone's near edge as a level: a zone above the level is reached by a high at its bottom, one below by a low at its top
      if (z.lo > level) out.push({ kind: `fvg${tf}`, price: z.lo, high: true, hi: z.hi, lo: z.lo });
      else if (z.hi < level) out.push({ kind: `fvg${tf}`, price: z.hi, high: false, hi: z.hi, lo: z.lo });
      else out.push({ kind: `fvg${tf}`, price: level, high, hi: z.hi, lo: z.lo, holds: true });
    }
  }
  // the S/R channels as the chart draws them (their birth is not one moment, so no touch state: rules.md 08:20)
  for (const tf of ["15m", "1h", "4h"]) {
    for (const ch of srAt(ctx, tf, T)) {
      if (ch.lo > level) out.push({ kind: `sr${tf}`, price: ch.lo, high: true, hi: ch.hi, lo: ch.lo });
      else if (ch.hi < level) out.push({ kind: `sr${tf}`, price: ch.hi, high: false, hi: ch.hi, lo: ch.lo });
      else out.push({ kind: `sr${tf}`, price: level, high, hi: ch.hi, lo: ch.lo, holds: true });
    }
  }
  // the Liquidity Swings levels, live on their chart and untaken by the ledger
  for (const tf of ["15m", "1h", "4h"]) for (const l of lqAt(ctx, tf, T)) add(`lq${tf}`, l.price, l.high, l.born);
  // the equal highs and lows known by T, untaken (the second pivot's price)
  for (const tf of ["5m", "15m", "1h"]) for (const e of ctx.eq[tf]) if (e.knownAt <= T) add(`eq${tf}`, e.level2, e.kind === "eqh", e.knownAt);
  for (const x of out) x.side = x.holds ? 0 : sgn(x.price - level);
  return out;
}
// the summary of the chart levels for a side: per kind "at the level", the next untaken beyond the level and back inside
function nearby(levels, level, high, range) {
  const beyondSide = high ? 1 : -1;
  const within = (x) => x.side === 0 || Math.abs(pct(x.price, level)) <= NEAR_PCT;
  const dist = (x) => Math.abs(x.price - level);
  const nearest = (list, dir) => { let b = null; for (const x of list) if (x.side === dir && (!b || dist(x) < dist(b))) b = x; return b; };
  const describe = (x) => (x ? { kind: x.kind, price: x.price, pct: Math.abs(pct(x.price, level)), inRange: range > 0 ? Math.round((dist(x) / range) * 1e4) / 1e4 : null } : null);
  const kinds = {};
  for (const x of levels) {
    const k = kinds[x.kind] || (kinds[x.kind] = { atLevel: false, nextBeyondPct: null, nextInsidePct: null });
    if (within(x)) k.atLevel = true;
  }
  for (const k of Object.keys(kinds)) {
    const mine = levels.filter((x) => x.kind === k), b = nearest(mine, beyondSide), i = nearest(mine, -beyondSide);
    kinds[k].nextBeyondPct = b ? Math.abs(pct(b.price, level)) : null;
    kinds[k].nextInsidePct = i ? Math.abs(pct(i.price, level)) : null;
  }
  return { kinds, nextBeyond: describe(nearest(levels, beyondSide)), nextInside: describe(nearest(levels, -beyondSide)), anyAtLevel: levels.some(within) };
}
// round numbers (02_common/ideas.js I10): the step is the power of ten one under the price's, near within 5 percent of it
function roundNear(price) {
  if (!(price > 0)) return null;
  const step = Number(`1e${Math.floor(Math.log10(price) + 1e-12) - 1}`), d = Math.abs(price - Math.round(price / step) * step);
  return { step, near: d < 0.05 * step - 1e-9 * step };
}
// the other coins that reached the same side's Asia level inside London within 15 minutes of T, by T
function wideReach(others, coin, day, side, T) {
  let coinsWithAsia = 0, within15 = 0, byNow = 0;
  for (const [k, list] of Object.entries(others)) {
    if (k === coin) continue;
    const core = list.find((x) => x.day === day);
    if (!core || !core.asia) continue;
    coinsWithAsia++;
    const t = core.touch[side];
    if (t == null || t < core.london.start || t >= core.london.end || t >= T) continue; // strictly before the touch minute
    byNow++;
    if (T - t <= WIDE_MIN) within15++;
  }
  return { coinsWithAsia, sameSideByNow: byNow, sameSideWithin15: within15 };
}
// the reference coin's state at T: its Daily, 4H and 1H swing, its last closed 15m change of character, and SMT
function refState(ref, others, day, side, T) {
  if (!ref) return null;
  const out = { coin: ref.coin, swing: {}, choch: null, smt: "unknown", smtTouchAt: null, smtBeforeLondon: null };
  for (const tf of ["1d", "4h", "1h"]) { const s = ref.S[tf], i = lastClosed(s.bars, s.ms, T); out.swing[KEY[tf]] = i >= 0 ? s.swing[i] : null; }
  let k = -1;
  { let lo = 0, hi = ref.choch.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ref.choch[m].close <= T) lo = m + 1; else hi = m; } k = lo - 1; }
  if (k >= 0 && T - ref.choch[k].close <= REF_CHOCH_MAX) out.choch = { dir: ref.choch[k].dir, minutesAgo: Math.round((T - ref.choch[k].close) / MIN) };
  const core = (others[ref.coin] || []).find((x) => x.day === day);
  if (core && core.asia) {
    const t = core.touch[side];
    out.smt = t != null && t < T ? "reached" : "not yet"; // strictly before the touch minute
    out.smtTouchAt = t != null && t < T ? t : null;
    out.smtBeforeLondon = t != null && t < T ? t < core.london.start : null;
  }
  return out;
}

// ---- one line: a coin, a London day, one Asia level
function lineOf(ctx, core, side, others, ref) {
  const { asia, london } = core, high = side === "high";
  const base = { coin: ctx.coin, day: core.day, side, london: { start: london.start, end: london.end }, nyamOpen: F.nyamOpenOf(london.start) };
  if (!asia) return Object.assign(base, { state: "no Asia box" });
  const level = high ? asia.high : asia.low, otherLevel = high ? asia.low : asia.high;
  const aOpen = openFrom(ctx, asia.start, asia.end - MIN), aMin = ctx.minutes(asia.start, asia.end), aClose = aMin.length ? aMin[aMin.length - 1].close : null;
  Object.assign(base, { asia: { start: asia.start, end: asia.end, high: asia.high, low: asia.low, open: aOpen, close: aClose, range: asia.high - asia.low }, level });
  const T = core.touch[side], tOther = core.touch[side === "high" ? "low" : "high"];
  base.state = stateOf(T, london);
  base.touchAt = T;
  if (base.state !== "event") return base;
  base.minutesIntoLondon = Math.round((T - london.start) / MIN);
  base.weekday = WEEKDAY[new Date(london.start - M.nyOffsetHours(london.start) * HOUR).getUTCDay()];
  const other = { level: otherLevel, touchedBeforeLondon: tOther != null && tOther < london.start, touchedByTouch: tOther != null && tOther < T, touchAtByTouch: tOther != null && tOther < T ? tOther : null };
  base.other = other;
  // not known at the touch: the other level's later touch inside London
  base.later = { otherTouchAt: tOther != null && tOther >= T ? tOther : null, otherReachedLaterInLondon: tOther != null && tOther >= T && tOther < london.end };
  // the first closed 5m candle after the touch minute (the one holding the touch): its close beyond or back inside
  { const k5 = at(ctx.b5, T - TF_MS["5m"] + 1); if (k5 < ctx.b5.length) { const b = ctx.b5[k5], d = high ? b.close - level : level - b.close; base.later.firstClose5m = { at: b.time + TF_MS["5m"], close: b.close, where: d > 0 ? "beyond" : "inside" }; } else base.later.firstClose5m = null; }
  const pd4h = dayAnd4h(ctx, T), kd = lastClosed(ctx.b1d, DAY, T);
  const levels = chartLevels(ctx, asia, T, level, high, other, pd4h);
  base.at = {
    table: tableAt(ctx.S, T),
    pd: pd4h.pd, p4h: pd4h.p4h,
    prevDayDir: kd >= 0 ? dirOf(ctx.b1d[kd].open, ctx.b1d[kd].close) : null,
    asiaDir: aOpen != null && aClose != null ? dirOf(aOpen, aClose) : null,
    opens: opens(ctx, asia, london, T, level),
    asiaRange: asiaRangeRel(ctx, asia),
    atrDay: atrRel(ctx.b1d, ctx.atr["1d"], DAY, T),
    atr4h: atrRel(ctx.b4h, ctx.atr["4h"], TF_MS["4h"], T),
    atr5m: (() => { const k = lastClosed(ctx.b5, TF_MS["5m"], T); return k >= 0 && Number.isFinite(ctx.atr["5m"][k]) ? ctx.atr["5m"][k] : null; })(),
    levels: nearby(levels, level, high, asia.high - asia.low),
    round: roundNear(level),
    wide: wideReach(others, ctx.coin, core.day, side, T),
    ref: refState(ref, others, core.day, side, T),
  };
  // the take itself: the touch minute's wick beyond the level (known at the touch minute's close, which the cut keeps)
  { const m = ctx.minutes(T, T + MIN)[0], atr = base.at.atr5m, d = m ? (high ? m.high - level : level - m.low) : null; base.at.atClose = { wickBeyond: d, wickBeyondAtr: d != null && atr > 0 ? Math.round((d / atr) * 1e4) / 1e4 : null, wickBeyondRange: d != null && asia.high - asia.low > 0 ? Math.round((d / (asia.high - asia.low)) * 1e4) / 1e4 : null }; }
  // the level in yesterday's range (the catalogue's F06)
  { const pd = pd4h.pd; base.at.pdPosition = !pd ? null : level > pd.high ? "above" : level < pd.low ? "below" : level >= (pd.high + pd.low) / 2 ? "upper half" : "lower half"; }
  return base;
}

// every line of a coin: others { coin: cores list } of every coin (this one included), ref the reference coin's series
function lines(ctx, others, ref) {
  const out = [];
  for (const core of ctx.cores) for (const side of ["high", "low"]) out.push(lineOf(ctx, core, side, others, ref));
  return out;
}

// the candles known at the touch minute's open T plus that minute (the cut test): the 1m candles up to and including the
// touch minute, every higher timeframe candle closed by T, and the one forming at T rebuilt from the minutes before T
// (what a live feed holds then). The readings read only closed candles, the ledger needs the forming 5m candle to hold
// the touch
function cutAt(c, T) {
  const m1 = c.m1.filter((b) => b.time <= T), out = { coin: c.coin, m1 };
  for (const [key, tf] of [["b5", "5m"], ["b15", "15m"], ["b1h", "1h"], ["b4h", "4h"], ["b1d", "1d"]]) {
    // the forming candle is the one of the period holding T (a thin coin has periods with no candle at all, and a candle
    // rebuilt from the last closed one onward would span them and move a touch)
    const ms = TF_MS[tf], closed = c[key].filter((b) => b.time + ms <= T), open = T - (T % ms);
    const mins = m1.filter((b) => b.time >= open);
    if (mins.length) closed.push({ time: open, open: mins[0].open, high: Math.max(...mins.map((x) => x.high)), low: Math.min(...mins.map((x) => x.low)), close: mins[mins.length - 1].close });
    out[key] = closed;
  }
  return out;
}
// the cores of the other coins as known at T: a touch after T is not known yet
function cutCores(others, T) {
  const out = {};
  for (const [k, list] of Object.entries(others)) out[k] = list.map((x) => (x.asia ? Object.assign({}, x, { touch: { high: x.touch.high != null && x.touch.high < T ? x.touch.high : null, low: x.touch.low != null && x.touch.low < T ? x.touch.low : null } }) : x));
  return out;
}
// a line without what is not known at the touch, for the cut test's comparison
const known = (line) => { const x = Object.assign({}, line); delete x.later; return x; };

// the reference coin of SMT and BTC's state: BTC, and ETH for BTC itself
function refCoinOf(coin) { return coin === "BTC" ? "ETH" : "BTC"; }

module.exports = { lowerAt, chartLevels, dayAnd4h, openFrom, SETS, COINS, GROUP_A, cores, prepare, reference, lines, lineOf, cutAt, cutCores, known, tableAt, tableSeries, atrSeries, nearby, roundNear, stateOf, refCoinOf, NEAR_PCT };
