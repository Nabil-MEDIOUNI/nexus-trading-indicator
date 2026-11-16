// The candles of a coin for every idea (the skill studying-trade-ideas): load(db, coin, from, to) reads the raw Kraken 1m
// history and its 5m, 15m, 1H, 4H and Daily aggregates read only, with the warm up every series needs before `from` (BACK),
// and two days after `to`. lastClosed(bars, ms, T) is the index of the last candle closed by T (nothing that closes after T
// is ever read), nyamOpenOf(t) New York AM's open of t's New York date, TF_MS the timeframes' lengths. Moved here from the
// first study's finder, 2026-11-06.
"use strict";
const fs = require("fs");
const path = require("path");
const M = require("../../../engine/market.js");
const K = require("../../../engine/killzone-setups.js");
const LL = require("../../../engine/level-ledger.js");
const O = require("../../../engine/nexus-overlay.js");
const C = require("../../../engine/concepts.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const TF_MS = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY };
const ST = O.SETTINGS;
// what each timeframe of the direction table gives the rule (idea-01.json ranges.bias and ranges.ema)
const READ = { "1d": ["internal", "swing", "ema"], "4h": ["swing"], "1h": ["swing"], "15m": ["ema"], "5m": ["ema"], "1m": ["internal", "ema"] };
// how far back each timeframe is loaded before the first London: the warm ups of engine/concepts.js (swing 400, EMA 300,
// internal 50 candles) with room
const BACK = { "1m": 2 * DAY, "5m": 20 * DAY, "15m": 20 * DAY, "1h": 60 * DAY, "4h": 200 * DAY, "1d": 1000 * DAY };

const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
// the index of the last candle of the timeframe closed by T, -1 when none
const lastClosed = (bars, ms, T) => at(bars, T - ms + 1) - 1;
const iso = (t) => new Date(t).toISOString().slice(0, 16) + "Z";

// the direction table's columns of one timeframe, candle by candle (each value known at that candle's close)
function tableSeries(bars, tf) {
  const want = READ[tf], out = { bars, ms: TF_MS[tf] };
  if (want.includes("internal")) out.internal = M.internalStructureSeries(bars, ST.cbLength).map((x) => (x ? x.state : 0));
  if (want.includes("swing")) out.swing = Array.from(M.swingStructureSeries(bars, C.swingLen(tf)), (x) => (x ? x.bias : 0));
  if (want.includes("ema")) { out.emaRaw = M.emaChannelSeries(bars, ST.emaSlow, ST.emaFast); out.ema = out.emaRaw.map((x) => x.state); }
  return out;
}

// the EMA state of a timeframe at a moment T, as the chart's table reads it: the last candle closed by T, and when 1m
// candles closed by T lie after it, the candle forming from them (its close their last close), the state emaChannelSeries
// would give that forming candle (the same recursion, market.js ema: close * k + previous * (1 - k)). null when the
// timeframe has no closed candle yet.
function emaStateAt(s, T, minutes) {
  const i = lastClosed(s.bars, s.ms, T);
  if (i < 0) return null;
  const open = s.bars[i].time + s.ms, mins = minutes(open, T).filter((x) => x.time + MIN <= T);
  if (!mins.length) return s.ema[i];
  const close = mins[mins.length - 1].close, prev = s.emaRaw[i];
  const kS = 2 / (ST.emaSlow + 1), kF = 2 / (ST.emaFast + 1);
  const slow = close * kS + prev.slow * (1 - kS), fast = close * kF + prev.fast * (1 - kF);
  return fast > slow && close > fast && close > slow ? 1 : fast < slow && close < fast && close < slow ? -1 : 0;
}

// the table's values the rule reads at T: { d_internal, d_swing, d_ema, h4_swing, h1_swing, m15_ema, m5_ema, m1_internal,
// m1_ema }, each 1 up, -1 down, 0 flat, null when the timeframe has no closed candle yet
const KEY = { "1d": "d", "4h": "h4", "1h": "h1", "15m": "m15", "5m": "m5", "1m": "m1" };
function biasAt(S, T) {
  const out = {};
  for (const tf of Object.keys(READ)) {
    const s = S[tf], i = lastClosed(s.bars, s.ms, T);
    for (const col of READ[tf]) out[`${KEY[tf]}_${col}`] = i >= 0 ? s[col][i] : null;
  }
  return out;
}

// the 1m candles of [a, z) from the minutes held
function minutesOf(m1) {
  return (a, z) => { const out = []; for (let i = at(m1, a); i < m1.length && m1[i].time < z; i++) out.push(m1[i]); return out; };
}

// New York 09:30 of the New York date of t (New York AM's open, the wait's second value)
function nyamOpenOf(t) {
  const off = M.nyOffsetHours(t), d = new Date(t - off * HOUR), mid = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return mid + 9.5 * HOUR + M.nyOffsetHours(mid + 14 * HOUR) * HOUR;
}
const nyDate = (t) => new Date(t - M.nyOffsetHours(t) * HOUR).toISOString().slice(0, 10);

// prepare a coin's candles once: the boxes, the ledger, the 5m CHoCHs, the table's series
function prepare(c) {
  const ctx = { coin: c.coin, m1: c.m1, b5: c.b5, b4h: c.b4h };
  ctx.minutes = minutesOf(c.m1);
  ctx.L = LL.ledger(c.b5, ctx.minutes);
  ctx.boxes = K.sessionBoxes(c.b5);
  ctx.days = new Map(K.dayLevels(c.b5).map((d) => [d.day, d]));
  const it = M.internalStructureSeries(c.b5, ST.cbLength), ch = { 1: [], [-1]: [] };
  for (let i = 0; i < c.b5.length; i++) if (it[i] && it[i].event && it[i].isChoch) ch[it[i].dir].push(i);
  ctx.it5 = it; ctx.ch = ch;
  ctx.S = { "1d": tableSeries(c.b1d, "1d"), "4h": tableSeries(c.b4h, "4h"), "1h": tableSeries(c.b1h, "1h"), "15m": tableSeries(c.b15, "15m"), "5m": tableSeries(c.b5, "5m"), "1m": tableSeries(c.m1, "1m") };
  return ctx;
}

// the previous UTC day's extreme and the previous 4H candle's, as they stand at T: [{ name, price, born }]
function dayAnd4h(ctx, T, high) {
  const out = [], day = T - (T % DAY), d = ctx.days.get(day - DAY);
  if (d) out.push({ name: high ? "PDH" : "PDL", price: high ? d.high : d.low, born: day });
  const k = lastClosed(ctx.b4h, TF_MS["4h"], T);
  if (k >= 0) { const b = ctx.b4h[k]; out.push({ name: high ? "P4HH" : "P4HL", price: high ? b.high : b.low, born: b.time + TF_MS["4h"] }); }
  return out;
}

// one London box, one side: dir -1 a short after the Asia high, 1 a long after the Asia low. opts.emaAfterMin (round 2)
// adds the EMA reading that many minutes after the signal's close
function signalOf(ctx, asia, london, dir, opts = {}) {
  const high = dir === -1, price = high ? asia.high : asia.low;
  const base = { coin: ctx.coin, day: nyDate(london.start), side: dir, signal: false, asiaStart: asia.start, asiaEnd: asia.end, londonStart: london.start, londonEnd: london.end, nyamOpen: nyamOpenOf(london.start), asiaExtreme: price };
  const sweep = ctx.L.touch(price, high, asia.end);
  if (sweep == null) return Object.assign(base, { why: "the Asia extreme not touched yet" });
  if (sweep < london.start) return Object.assign(base, { why: "the Asia extreme touched before London opened", touchedAt: sweep });
  if (sweep >= london.end) return Object.assign(base, { why: "the Asia extreme not swept inside London", touchedAt: sweep });
  // the first CHoCH against the sweep closed after the sweep minute
  const list = ctx.ch[dir], b5 = ctx.b5, ms = TF_MS["5m"];
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (b5[list[m]].time + ms <= sweep) lo = m + 1; else hi = m; }
  const k = lo < list.length ? list[lo] : -1;
  if (k < 0 || b5[k].time + ms > london.end) return Object.assign(base, { why: "no 5m change of character against the sweep by London's close", sweepAt: sweep });
  const bar = b5[k], T = bar.time + ms, e = ctx.it5[k];
  let leg = high ? -Infinity : Infinity, legAt = null;
  for (const x of ctx.minutes(sweep, T)) if (high ? x.high > leg : x.low < leg) { leg = high ? x.high : x.low; legAt = x.time; }
  // the levels flag: the previous day's and the previous 4H candle's extreme on the swept side, both taken by the sweep minute
  // (a touch after the sweep minute is not known then: null, so the line never holds a later moment)
  const swept = dayAnd4h(ctx, sweep, high).map((lv) => { const t = lv.born <= sweep ? ctx.L.touch(lv.price, high, lv.born) : null; return Object.assign(lv, { touch: t != null && t <= sweep ? t : null }); });
  const levelsTaken = swept.length === 2 && swept.every((lv) => lv.touch != null);
  // the next levels the trade's way, untaken at the CHoCH's close
  const next = [{ name: high ? "Asia low" : "Asia high", price: high ? asia.low : asia.high, born: asia.end }].concat(dayAnd4h(ctx, T, !high))
    .filter((lv) => ctx.L.alive(lv.price, !high, lv.born, T)).map((lv) => ({ name: lv.name, price: lv.price }));
  const bias = biasAt(ctx.S, T);
  const out = Object.assign(base, {
    signal: true, why: null, sweepAt: sweep, chochOpen: bar.time, signalAt: T, close: bar.close, broken: e.level, brokenAt: b5[e.pivotIdx].time,
    leg, legAt, bias, levelsTaken, sweptLevels: swept, emaFlat: bias.m5_ema === 0 && bias.m15_ema === 0, nextLevels: next,
  });
  if (opts.emaAfterMin) {
    const T2 = T + opts.emaAfterMin * MIN, m5 = emaStateAt(ctx.S["5m"], T2, ctx.minutes), m15 = emaStateAt(ctx.S["15m"], T2, ctx.minutes);
    out.emaAt5 = { minutes: opts.emaAfterMin, at: T2, m5_ema: m5, m15_ema: m15 };
    out.emaFlat5 = m5 === 0 && m15 === 0;
  }
  return out;
}

// every signal line of a coin for the London boxes opening in [from, to). opts as signalOf
function find(c, from, to, opts = {}) {
  const ctx = prepare(c), out = [];
  const asias = ctx.boxes.filter((x) => x.key === "Asia");
  for (const london of ctx.boxes) {
    if (london.key !== "London" || london.start < from || london.start >= to) continue;
    // Asia of the same trading day: the box that ended last before London opened, within 12 hours
    let asia = null;
    for (const a of asias) if (a.end <= london.start && a.end > london.start - 12 * HOUR) asia = a;
    for (const dir of [-1, 1]) {
      if (!asia) { out.push({ coin: c.coin, day: nyDate(london.start), side: dir, signal: false, why: "no Asia box before this London", londonStart: london.start, londonEnd: london.end }); continue; }
      out.push(signalOf(ctx, asia, london, dir, opts));
    }
  }
  return out;
}

// ---- the candles from the history, read only
function load(db, coin, from, to) {
  const agg = db.prepare("SELECT t, o, h, l, c FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t");
  const bars = (rows) => rows.map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
  const until = to + 2 * DAY, c = { coin };
  c.m1 = bars(db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - BACK["1m"], until));
  for (const tf of ["5m", "15m", "1h", "4h", "1d"]) c[{ "5m": "b5", "15m": "b15", "1h": "b1h", "4h": "b4h", "1d": "b1d" }[tf]] = bars(agg.all(coin, tf, from - BACK[tf], until));
  return c;
}

// the candles of c closed by T (every timeframe), for the cut test
function cutAt(c, T) {
  const cut = (bars, ms) => bars.filter((b) => b.time + ms <= T);
  return { coin: c.coin, m1: cut(c.m1, MIN), b5: cut(c.b5, TF_MS["5m"]), b15: cut(c.b15, TF_MS["15m"]), b1h: cut(c.b1h, HOUR), b4h: cut(c.b4h, TF_MS["4h"]), b1d: cut(c.b1d, DAY) };
}

module.exports = { find, prepare, signalOf, biasAt, emaStateAt, tableSeries, load, cutAt, nyamOpenOf, lastClosed, iso, READ, BACK, TF_MS };
