// What price did after a moment, for every idea (the skill studying-trade-ideas): read(ctx, T, level, high, range, atr,
// moments, opposite) gives the closes at the moments, the farthest each way within 24 hours, the opposite level, the first
// 1m, 5m and 15m change of character, a silence of the exchange making a reading unknown. prepare(c, silences) readies a
// coin once. chochList, silenceIn, atrSeries and rngOf (a random number generator seeded by a string, for a baseline that
// gives the same draw every run) beside it.
"use strict";
const M = require("../../../engine/market.js");
const O = require("../../../engine/nexus-overlay.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const HORIZON = 24 * HOUR, LEAVE = 0.25, ATR_LEN = 14;
const ST = O.SETTINGS;
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const r4 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4);

// the change of character list of a timeframe's candles: [{ close, dir }], each known at its candle's close
function chochList(bars, ms) {
  const it = M.internalStructureSeries(bars, ST.cbLength), out = [];
  for (let i = 0; i < bars.length; i++) if (it[i] && it[i].event && it[i].isChoch) out.push({ close: bars[i].time + ms, dir: it[i].dir });
  return out;
}
// the first silence overlapping [a, b], or null
function silenceIn(sil, a, b) {
  for (const s of sil) { if (s[0] > b) break; if (s[1] >= a && s[0] <= b) return s; }
  return null;
}

// a coin prepared once for the forward reading
function prepare(c, silences) {
  return { coin: c.coin, m1: c.m1, b5: c.b5, atr5: atrSeries(c.b5), choch: { "1m": chochList(c.m1, MIN), "5m": chochList(c.b5, 5 * MIN), "15m": chochList(c.b15, 15 * MIN) }, silences };
}

// the reading from a reference price `level` at minute T, beyond on `high` side (true: above), the units range and atr
function read(ctx, T, level, high, range, atr, moments, oppositeLevel) {
  const m1 = ctx.m1, i0 = at(m1, T), end = T + HORIZON, sideSign = high ? 1 : -1;
  const units = (d) => ({ range: range > 0 ? r4(d / range) : null, atr: atr > 0 ? r4(d / atr) : null });
  const sil = (a, b) => { const s = silenceIn(ctx.silences, a, b); return s ? { from: s[0], to: s[1] } : null; };
  const out = { at: {}, farthest: {}, opposite: null, choch: {}, left: null, back: null, unknown: {} };
  // the closes at the moments: the last 1m close within 60 minutes before the moment
  for (const [name, t] of Object.entries(moments)) {
    if (t == null) { out.at[name] = null; out.unknown[name] = "no moment"; continue; }
    const s = sil(T, t);
    if (s) { out.at[name] = null; out.unknown[name] = s; continue; }
    const k = at(m1, t - MIN + 1) - 1; // the last candle closed by t
    if (k < i0 || k < 0 || m1[k].time < t - HOUR) { out.at[name] = null; out.unknown[name] = "no candle"; continue; }
    const d = sideSign * (m1[k].close - level);
    out.at[name] = Object.assign({ label: d > 0 ? "continuation" : "reversal", close: m1[k].close, signed: units(d) }, {});
  }
  // the farthest extremes, the opposite level, the leave and the come back, over the minutes to the horizon
  // the minutes are read up to the horizon, or up to the first silence: what price did inside it is not known
  const s24 = sil(T, end), stopAt = s24 ? s24.from : end;
  let farBeyond = 0, farBeyondAt = null, farInside = 0, farInsideAt = null, opp = null, left = null, back = null, lastTime = null;
  for (let i = i0; i < m1.length && m1[i].time < stopAt; i++) {
    const b = m1[i], beyond = sideSign * ((high ? b.high : b.low) - level), inside = sideSign * (level - (high ? b.low : b.high));
    lastTime = b.time;
    if (beyond > farBeyond) { farBeyond = beyond; farBeyondAt = b.time; }
    if (inside > farInside) { farInside = inside; farInsideAt = b.time; }
    if (opp == null && oppositeLevel != null && (high ? b.low <= oppositeLevel : b.high >= oppositeLevel)) opp = b.time;
    if (left == null && range > 0 && Math.abs(b.close - level) >= LEAVE * range) left = { at: b.time, side: sideSign * (b.close - level) > 0 ? "beyond" : "inside", minutes: Math.round((b.time - T) / MIN) };
    else if (left != null && back == null && b.time > left.at && b.low <= level && b.high >= level) back = { at: b.time, minutes: Math.round((b.time - T) / MIN) };
  }
  const covered = lastTime != null && lastTime >= end - HOUR; // the candles reach the horizon
  if (s24 || !covered) {
    out.unknown.horizon = s24 || "candles end before the horizon";
    // what was read up to the silence or the end is kept as a lower bound, marked partial
    out.farthest = { partial: true, beyond: Object.assign({ minutes: farBeyondAt == null ? null : Math.round((farBeyondAt - T) / MIN) }, units(farBeyond)), inside: Object.assign({ minutes: farInsideAt == null ? null : Math.round((farInsideAt - T) / MIN) }, units(farInside)) };
    out.opposite = opp != null ? { reached: true, at: opp, minutes: Math.round((opp - T) / MIN) } : null;
  } else {
    out.farthest = { beyond: Object.assign({ minutes: farBeyondAt == null ? null : Math.round((farBeyondAt - T) / MIN) }, units(farBeyond)), inside: Object.assign({ minutes: farInsideAt == null ? null : Math.round((farInsideAt - T) / MIN) }, units(farInside)) };
    out.opposite = opp != null ? { reached: true, at: opp, minutes: Math.round((opp - T) / MIN) } : { reached: false };
  }
  out.left = left;
  out.back = left ? back || (s24 || !covered ? null : { at: null, minutes: null }) : null;
  if (left && !back && (s24 || !covered)) out.unknown.back = out.unknown.horizon;
  // the first closed change of character after the touch minute on each timeframe, within the horizon
  for (const tf of ["1m", "5m", "15m"]) {
    const list = ctx.choch[tf];
    let lo = 0, hi = list.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].close <= T) lo = m + 1; else hi = m; }
    const x = lo < list.length && list[lo].close <= end ? list[lo] : null;
    if (x) {
      const s = sil(T, x.close);
      out.choch[tf] = s ? null : { dir: x.dir, minutes: Math.round((x.close - T) / MIN), at: x.close, way: x.dir === -sideSign ? "rev" : "cont" };
      if (s) out.unknown[`choch${tf}`] = s;
    } else if (s24 || !covered) { out.choch[tf] = null; out.unknown[`choch${tf}`] = out.unknown.horizon; }
    else out.choch[tf] = { dir: 0, minutes: null, at: null, way: "none" };
  }
  if (!Object.keys(out.unknown).length) delete out.unknown;
  return out;
}

// mulberry32 seeded by a string (FNV-1a hash)
function rngOf(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// the ATR (Wilder) of a series, as engine/fvg.js reads it: NaN before `len` candles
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

module.exports = { prepare, read, chochList, silenceIn, atrSeries, rngOf, HORIZON, LEAVE };
