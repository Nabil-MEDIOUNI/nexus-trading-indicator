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
// A rule is given a handle, never the candles: it reads the chart only through the kit, and the kit's minutes never reach
// past the latest close the rule asked about (a review, 2026-11-23: a rule read the next 5m candle from the raw arrays)
const handles = new WeakMap(); // handle -> { candles, cursor, cap }
// `cap` is the moment the rule decides at: the kit refuses any time after it, so a rule can never read a later candle,
// whatever its code does (tools/rule-child.js gives a rule one capped handle at each 5m close)
function handle(candles, cap = Infinity) {
  const h = Object.freeze(Object.create(null));
  handles.set(h, { candles, cursor: -Infinity, cap });
  return h;
}
// the candles behind a handle (a raw candles object, for the engine's own callers, is taken as it is)
function src(h) {
  const x = handles.get(h);
  return x ? x : { candles: h, cursor: Infinity, cap: Infinity };
}

function prep(candles) {
  let p = prepared.get(candles);
  if (p) return p;
  p = {};
  for (const tf of Object.keys(TF_MS)) {
    const bars = (SOURCE[tf](candles) || []).filter((b) => b && Number.isFinite(b.close));
    p[tf] = bars.length ? split({ bars, evts: ME.events(bars, tf), ser: ME.series(bars, tf) }) : null;
  }
  prepared.set(candles, p);
  return p;
}

function closes(h, since, now) {
  const x = src(h), ms = TF_MS["5m"], bars = x.candles.b5 || [], end = Math.min(now, x.cap), out = [];
  let lo = 0, hi = bars.length; // the first bar closed after `since`: a binary search, the rule is asked at every close
  while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time + ms <= since) lo = m + 1; else hi = m; }
  for (let i = lo; i < bars.length && bars[i].time + ms <= end; i++) out.push({ t: bars[i].time + ms, bar: bars[i] });
  return out;
}

// the last index of a list sorted by knownAt whose knownAt is at or before t, plus one (a binary search: a backtest asks
// this at every 5m close of years)
function cutAt(list, t) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].knownAt <= t) lo = m + 1; else hi = m; }
  return lo;
}
// the last candle of a list (oldest first) closed at or before t, or null: a binary search, never a scan of the list
function lastClosed(bars, ms, t) {
  let lo = 0, hi = bars.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time + ms <= t) lo = m + 1; else hi = m; }
  return lo ? bars[lo - 1] : null;
}

// a timeframe's events split once by kind, each list sorted by knownAt, a gap carrying when it was closed through: every
// lookup at a close is then a binary search on a short list (a backtest asks at every 5m close of years)
function split(one) {
  const by = { bias: [], brk: [], swing: [], taken: [], equal: [], fvg: [] }, ends = new Map();
  for (const e of one.evts) if (e.kind === "fvg-end") ends.set(e.id.replace(/\|end$/, ""), e.knownAt);
  for (const e of one.evts) {
    if (e.kind === "bias") by.bias.push(e);
    else if (e.kind === "choch" || e.kind === "bos") by.brk.push(e);
    else if (e.kind === "swing") by.swing.push(e);
    else if (e.kind === "taken") by.taken.push(e);
    else if (e.layer === "equal") by.equal.push(e);
    else if (e.kind === "fvg") by.fvg.push({ ...e, endAt: ends.has(e.id) ? ends.get(e.id) : Infinity });
  }
  return { ...one, by };
}
const GAPS_BACK = 300; // gaps read back from the cut: an open gap older than the last 300 gaps of its timeframe is not named

function frameOf(one, t, ms) {
  if (!one) return null;
  const by = one.by, last = (list) => { const k = cutAt(list, t); return k ? list[k - 1] : null; };
  // the last n of a list known at t, and none known before `after` (the list is sorted: the walk stops there)
  const lastN = (list, n, after = -Infinity) => { const out = []; for (let i = cutAt(list, t) - 1; i >= 0 && out.length < n && list[i].knownAt > after; i--) out.push(list[i]); return out; };
  const bias = last(by.bias), brk = last(by.brk);
  const gaps = [];
  for (let i = cutAt(by.fvg, t) - 1, k = 0; i >= 0 && k < GAPS_BACK; i--, k++) { const e = by.fvg[i]; if (e.endAt > t) gaps.push({ dir: e.dir, lo: e.lo, hi: e.hi, at: e.knownAt }); }
  const ema = one.ser.ema, emaNow = last(ema);
  const lastBar = lastClosed(one.bars, ms, t), price = lastBar ? lastBar.close : null; // the last close of this timeframe known at t
  if (price != null) gaps.sort((a, b) => Math.min(Math.abs(price - a.lo), Math.abs(price - a.hi)) - Math.min(Math.abs(price - b.lo), Math.abs(price - b.hi)));
  return {
    swingBias: bias ? bias.dir : 0, internal: brk ? brk.dir : 0, ema: emaNow ? emaNow.state : null,
    lastBreak: brk ? { kind: brk.kind, dir: brk.dir, level: brk.level, at: brk.knownAt } : null,
    swings: lastN(by.swing, 4).map((e) => ({ label: e.label, side: e.side, price: e.price, at: e.knownAt })),
    gaps: gaps.slice(0, 6),
    taken: lastN(by.taken, 8, t - 6 * 60 * MIN).map((e) => ({ key: e.key, side: e.side, price: e.price, at: e.knownAt })),
    equal: lastN(by.equal, 2).map((e) => ({ side: e.kind === "eqh" ? "high" : "low", price: e.level2, at: e.knownAt })),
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

function at(h, t) {
  const x = src(h), candles = x.candles;
  if (!(t <= x.cap)) throw new Error("a rule may not read after the moment it decides at");
  if (handles.has(h)) x.cursor = Math.max(x.cursor, t);
  const p = prep(candles), tf = {};
  for (const k of Object.keys(TF_MS)) tf[k] = frameOf(p[k], t, TF_MS[k]);
  const last = lastClosed(candles.b5 || [], TF_MS["5m"], t);
  return { t, session: kzOf(t), price: last ? last.close : null, tf };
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

// the 1m candles from a to z, never past the latest close the rule asked about with at()
function minutes(h, a, z) {
  const x = src(h), end = Math.min(z, x.cursor, x.cap);
  return typeof x.candles.minutes === "function" && end > a ? x.candles.minutes(a, end) : [];
}

module.exports = { closes, at, trade, minutes, kzOf, handle, TF_MS };
