// The kit a system's rule module is built on (docs/simulator.md, After graduation). A rule module is the trader's setup,
// written as code by Claude from his own words, for the detector (tools/detect-live.js) and the backtest
// (tools/rule-backtest.js). The kit gives it what the chart showed at a candle's close, from the engine's own facts, so a rule
// never reads a candle after the moment it decides at, and builds the rows the detector and the Backtest page take.
//
//   const K = require("<repo>/cockpit/tools/rule-kit.js");
//   K.closes(candles, since, now)       the 5m closes to decide at, oldest first: [{ t, bar }] (t: the candle's close)
//   K.at(candles, t)                     the chart at t: {
//       t, session ("Asia", "London", "Out1", "NYAM", "Out2", "NYPM" or "Out3"), price (the last 5m close),
//       tf: { "5m" | "15m" | "1h" | "4h" | "1d": {
//         swingBias (1 up, -1 down, 0), internal (the last CHoCH or BOS direction: 1, -1, 0), ema (1 bullish, -1 bearish, 0 neutral, or null),
//         lastBreak { kind "choch" | "bos", dir, level, at } | null,
//         swings: the last 4 confirmed swing points [{ label "HH" | "HL" | "LH" | "LL" | "High" | "Low", side, price, at }],
//         gaps: the fair value gaps known and not closed through, nearest first [{ dir, lo, hi, at }],
//         taken: session highs and lows taken in the last 6 hours [{ key, side "high" | "low", price, at }],
//         equal: the last equal highs or lows [{ side, price, at }] } } }
//   K.trade({ key, side, t, entry, stop, target, facts })   a detector row: a market entry at the close t
//   K.minutes(candles, a, z)            the 1m candles from a to z, for a rule that reads the last minutes
// Pure but for the candles it is given. No clock, no network.
"use strict";
const ME = require("../engine/map-events.js");
const MK = require("../engine/market.js");

const MIN = 60000, TF_MS = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN };
const SOURCE = { "5m": (c) => c.b5, "15m": (c) => c.b15, "1h": (c) => c.b1h, "4h": (c) => (c.htf || {})["4h"], "1d": (c) => (c.htf || {})["1d"] };
const prepared = new WeakMap(); // candles -> { tf: { evts, ser } }, built once a run

function prep(candles) {
  let p = prepared.get(candles);
  if (p) return p;
  p = {};
  for (const tf of Object.keys(TF_MS)) {
    const bars = (SOURCE[tf](candles) || []).filter((b) => b && Number.isFinite(b.close));
    p[tf] = bars.length ? { bars, evts: ME.events(bars, tf), ser: ME.series(bars, tf) } : null;
  }
  prepared.set(candles, p);
  return p;
}

function closes(candles, since, now) {
  const ms = TF_MS["5m"];
  return (candles.b5 || []).filter((b) => b.time + ms > since && b.time + ms <= now).map((b) => ({ t: b.time + ms, bar: b }));
}

// the last index of a list sorted by knownAt whose knownAt is at or before t, plus one (a binary search: a backtest asks
// this at every 5m close of years)
function cutAt(list, t) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].knownAt <= t) lo = m + 1; else hi = m; }
  return lo;
}
const BACK = 4000; // events read back from the cut: far more than the last swings, breaks, gaps and takes a frame names

function frameOf(one, t, ms) {
  if (!one) return null;
  const ev = one.evts, cut = cutAt(ev, t), from = Math.max(0, cut - BACK);
  let bias = null, brk = null;
  const swings = [], taken = [], equal = [], gaps = [], ended = new Set();
  for (let i = cut - 1; i >= from; i--) {
    const e = ev[i];
    if (e.kind === "bias") { if (!bias) bias = e; }
    else if (e.kind === "choch" || e.kind === "bos") { if (!brk) brk = e; }
    else if (e.kind === "swing") { if (swings.length < 4) swings.push({ label: e.label, side: e.side, price: e.price, at: e.knownAt }); }
    else if (e.kind === "taken") { if (taken.length < 8 && e.knownAt > t - 6 * 60 * MIN) taken.push({ key: e.key, side: e.side, price: e.price, at: e.knownAt }); }
    else if (e.layer === "equal") { if (equal.length < 2) equal.push({ side: e.kind === "eqh" ? "high" : "low", price: e.level2, at: e.knownAt }); }
    else if (e.kind === "fvg-end") ended.add(e.id.replace(/\|end$/, ""));
    else if (e.kind === "fvg" && !ended.has(e.id) && gaps.length < 40) gaps.push({ dir: e.dir, lo: e.lo, hi: e.hi, at: e.knownAt });
  }
  const ema = one.ser.ema, k = cutAt(ema, t), last = k ? ema[k - 1] : null;
  let price = null; // the last close of this timeframe known at t
  for (let i = one.bars.length - 1; i >= 0; i--) if (one.bars[i].time + ms <= t) { price = one.bars[i].close; break; }
  if (price != null) gaps.sort((a, b) => Math.min(Math.abs(price - a.lo), Math.abs(price - a.hi)) - Math.min(Math.abs(price - b.lo), Math.abs(price - b.hi)));
  return {
    swingBias: bias ? bias.dir : 0, internal: brk ? brk.dir : 0, ema: last ? last.state : null,
    lastBreak: brk ? { kind: brk.kind, dir: brk.dir, level: brk.level, at: brk.knownAt } : null,
    swings, gaps: gaps.slice(0, 6), taken, equal,
  };
}

// the window of the day a close falls in, by the New York clock the sessions are anchored to: the killzones, and the
// stretches between them as the Backtest names them (Out1 London to NY AM, Out2 NY AM to NY PM, Out3 after NY PM)
function kzOf(t) {
  const s = MK.sessionOf(t - 1);
  if (s && s !== "NYLunch") return s;
  const d = new Date(t - 1 - MK.nyOffsetHours(t - 1) * 3600000), h = d.getUTCHours() + d.getUTCMinutes() / 60;
  return h >= 5 && h < 9.5 ? "Out1" : h >= 11 && h < 13.5 ? "Out2" : "Out3";
}

function at(candles, t) {
  const p = prep(candles), tf = {};
  for (const k of Object.keys(TF_MS)) tf[k] = frameOf(p[k], t, TF_MS[k]);
  const five = (candles.b5 || []).filter((b) => b.time + TF_MS["5m"] <= t);
  return { t, session: kzOf(t), price: five.length ? five[five.length - 1].close : null, tf };
}

// a market entry at the close t: the detector's row (the server plays it with the strict player, as every position)
function trade({ key, side, t, entry, stop, target, facts }) {
  const s = side === "long" || side === 1 ? 1 : -1;
  if (!(s * (entry - stop) > 0) || !(s * (target - entry) > 0)) return null; // a stop or a target on the wrong side: no trade
  return {
    key: String(key || t), side: s, orderAt: t, entry, stop, target, tf: "5m", kz: kzOf(t),
    facts: (facts || []).slice(0, 12).map((x) => ({ t, text: String(x).slice(0, 300) })),
    live: { state: "active", since: t },
  };
}

const minutes = (candles, a, z) => (typeof candles.minutes === "function" ? candles.minutes(a, z) : []);

module.exports = { closes, at, trade, minutes, kzOf, TF_MS };
