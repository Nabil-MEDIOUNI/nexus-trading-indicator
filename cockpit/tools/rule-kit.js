// The kit: what the chart showed at a 5m close, from the engine's own facts (docs/simulator-design.md, From a line to a
// condition). The reader of a setup's conditions is built on it, and tools/fact-catalogue.js lists what it gives. Nothing
// it says about a close changes when later candles arrive (tests/known-history.test.js).
//
//   const K = require("./rule-kit.js");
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
//   K.minutes(candles, a, z)            the 1m candles from a to z
//   K.handle(candles, cap)              the candles behind a handle that refuses any time after `cap`
//   K.capOf(handle)                     that moment
// Pure but for the candles it is given. No clock, no network.
"use strict";
const ME = require("../engine/map-events.js");
const MK = require("../engine/market.js");
const LS = require("../engine/liquidity-swings.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, TF_MS = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN };
const WEEK_MS = 7 * DAY;
const SOURCE = { "5m": (c) => c.b5, "15m": (c) => c.b15, "1h": (c) => c.b1h, "4h": (c) => (c.htf || {})["4h"], "1d": (c) => (c.htf || {})["1d"] };
const prepared = new WeakMap(); // candles -> { tf: { evts, ser } }, built once a run
// A reader can be given a handle in place of the candles: the kit's minutes then never reach past the latest close it
// asked about
const handles = new WeakMap(); // handle -> { candles, cursor, cap }
// `cap` is the moment a setup is read at: the kit refuses any time after it, so nothing later can be read,
// whatever its code does (the reader of a setup's conditions asks at one close at a time)
function handle(candles, cap = Infinity) {
  const h = Object.freeze(Object.create(null));
  handles.set(h, { candles, cursor: -Infinity, cap });
  return h;
}
// a second handle on the same candles and cap, with its own cursor: an idea read inside another (plan-additions A1,
// shape 4) runs on it, so the outer idea's cursor never moves past the close it is read at
function fork(h) {
  const x = src(h);
  return handle(x.candles, x.cap);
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
    // the facts index (tools/facts-index.js) holds what the engine says of these candles: read, never worked out again
    const kept = candles.facts && candles.facts[tf];
    p[tf] = bars.length ? split(kept ? { bars, evts: kept.evts, ser: kept.ser || ME.series(bars, tf), lq: kept.lq } : { bars, evts: ME.events(bars, tf), ser: ME.series(bars, tf), lq: LS.liquiditySwings(bars, { limit: Infinity }).levels /* every level: the chart's cap of 500 would make an early close depend on how much later history is loaded */ }, TF_MS[tf]) : null;
  }
  const week = ((candles.htf || {})["1w"] || []).filter((b) => b && Number.isFinite(b.close));
  const keptWeek = candles.facts && candles.facts["1w"];
  p.week = week.length ? split({ bars: week, evts: keptWeek ? keptWeek.evts : ME.events(week, "1w"), ser: { ema: [] }, lq: [] }, WEEK_MS) : null;
  p.days = days(candles.b5 || []);
  prepared.set(candles, p);
  return p;
}

// ---- Berlin's day, by the EU's clock change: the day a close belongs to (the candle that ends at midnight is the day
// before's) and its weekday, 1 Monday to 7 Sunday
const lastSunday = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, d.getUTCDate() - d.getUTCDay(), 1); };
const summers = new Map();
function berlinOffset(t) {
  const y = new Date(t).getUTCFullYear();
  let s = summers.get(y);
  if (!s) { s = [lastSunday(y, 2), lastSunday(y, 9)]; summers.set(y, s); }
  return t >= s[0] && t < s[1] ? 2 * HOUR : HOUR;
}
function berlin(t) {
  const day = Math.floor((t - 1 + berlinOffset(t - 1)) / DAY);
  return { day, weekday: ((new Date(day * DAY).getUTCDay() + 6) % 7) + 1 };
}
// each 5m candle's Berlin day, the day's high and low up to it, and each day's whole range
function days(b5) {
  const day = new Array(b5.length), hi = new Array(b5.length), lo = new Array(b5.length), whole = new Map();
  for (let i = 0; i < b5.length; i++) {
    const b = b5[i], d = berlin(b.time + TF_MS["5m"]).day, same = i > 0 && day[i - 1] === d;
    day[i] = d; hi[i] = same ? Math.max(hi[i - 1], b.high) : b.high; lo[i] = same ? Math.min(lo[i - 1], b.low) : b.low;
    whole.set(d, { high: hi[i], low: lo[i] });
  }
  return { day, hi, lo, whole };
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
function closedCount(bars, ms, t) {
  let lo = 0, hi = bars.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time + ms <= t) lo = m + 1; else hi = m; }
  return lo;
}
function lastClosed(bars, ms, t) { const k = closedCount(bars, ms, t); return k ? bars[k - 1] : null; }

// a timeframe's events split once by kind, each list sorted by knownAt, a gap carrying when it was closed through: every
// lookup at a close is then a binary search on a short list (a backtest asks at every 5m close of years)
function split(one, ms) {
  const by = { bias: [], brk: [], swing: [], taken: [], equal: [], fvg: [], session: [] }, ends = new Map();
  for (const e of one.evts) if (e.kind === "fvg-end") ends.set(e.id.replace(/\|end$/, ""), e.knownAt);
  for (const e of one.evts) {
    if (e.kind === "bias") by.bias.push(e);
    else if (e.kind === "choch" || e.kind === "bos") by.brk.push(e);
    else if (e.kind === "swing") by.swing.push(e);
    else if (e.kind === "taken") by.taken.push(e);
    else if (e.kind === "session") by.session.push(e);
    else if (e.layer === "equal") by.equal.push(e);
    else if (e.kind === "fvg") by.fvg.push({ ...e, endAt: ends.has(e.id) ? ends.get(e.id) : Infinity, touchAt: touched(one.bars, ms, e) });
  }
  // a taken level, by its session and side: when it was taken
  const takenAt = new Map(by.taken.map((e) => [`${e.key}|${e.sessionStart}|${e.side}`, e.knownAt]));
  // the Liquidity Swings levels as the spans each one is shown and not closed through, a side each. A new pivot ends the
  // level before it and a close through ends it too, so a side's spans never overlap: one binary search a close
  const live = { high: [], low: [] };
  for (const l of one.lq || []) {
    if (l.knownAt == null || l.shownAt == null) continue;
    const end = Math.min(l.crossAt ?? Infinity, l.endAt ?? Infinity);
    if (end > l.shownAt) live[l.high ? "high" : "low"].push({ from: l.shownAt, end, side: l.high ? "high" : "low", price: l.y, at: l.knownAt });
  }
  for (const k of ["high", "low"]) live[k].sort((a, b) => a.from - b.from);
  return { ...one, by, takenAt, live };
}
// the close of the first candle after a gap was known that traded into it, or Infinity
function touched(bars, ms, g) {
  for (let i = closedCount(bars, ms, g.knownAt); i < bars.length; i++) {
    const b = bars[i];
    if (b.low <= g.hi && b.high >= g.lo) return b.time + ms;
  }
  return Infinity;
}
const GAPS_BACK = 300; // gaps read back from the cut: an open gap older than the last 300 gaps of its timeframe is not named

function frameOf(one, t, ms) {
  if (!one) return null;
  const by = one.by, last = (list) => { const k = cutAt(list, t); return k ? list[k - 1] : null; };
  // the last n of a list known at t, and none known before `after` (the list is sorted: the walk stops there)
  const lastN = (list, n, after = -Infinity) => { const out = []; for (let i = cutAt(list, t) - 1; i >= 0 && out.length < n && list[i].knownAt > after; i--) out.push(list[i]); return out; };
  const bias = last(by.bias), brk = last(by.brk);
  const gaps = [];
  for (let i = cutAt(by.fvg, t) - 1, k = 0; i >= 0 && k < GAPS_BACK; i--, k++) { const e = by.fvg[i]; if (e.endAt > t) gaps.push({ dir: e.dir, lo: e.lo, hi: e.hi, at: e.knownAt, touched: e.touchAt <= t ? "yes" : "no", size: ((e.hi - e.lo) / e.lo) * 100 }); }
  const ema = one.ser.ema, emaNow = last(ema);
  const lastBar = lastClosed(one.bars, ms, t), price = lastBar ? lastBar.close : null; // the last close of this timeframe known at t
  if (price != null) gaps.sort((a, b) => Math.min(Math.abs(price - a.lo), Math.abs(price - a.hi)) - Math.min(Math.abs(price - b.lo), Math.abs(price - b.hi)));
  const swings = lastN(by.swing, 4).map((e) => ({ label: e.label, side: e.side, price: e.price, at: e.knownAt }));
  const k = closedCount(one.bars, ms, t), bar = k ? one.bars[k - 1] : null;
  // the sessions of each kind ended by t, newest first: the last one's own range, and the highs and lows of the last three
  // not taken by t
  const ended = lastN(by.session, 60), own = [], open = [], kinds = new Map();
  for (const e of ended) {
    const n = (kinds.get(e.key) || 0) + 1;
    kinds.set(e.key, n);
    if (n === 1) own.push({ key: e.key, high: e.high, low: e.low, of: e.drawnAt, end: e.end });
    if (n > 3) continue;
    for (const side of ["high", "low"]) {
      const at = one.takenAt.get(`${e.key}|${e.drawnAt}|${side}`);
      if (!(at <= t)) open.push({ key: e.key, side, price: side === "high" ? e.high : e.low, of: e.drawnAt });
    }
  }
  const liq = [];
  for (const side of ["high", "low"]) {
    const spans = one.live[side];
    let lo = 0, hi = spans.length; // the last span shown by t
    while (lo < hi) { const m = (lo + hi) >> 1; if (spans[m].from <= t) lo = m + 1; else hi = m; }
    const x = lo ? spans[lo - 1] : null;
    if (x && t < x.end) liq.push({ side: x.side, price: x.price, at: x.at });
  }
  liq.sort((a, b) => b.at - a.at); // newest first, as every list of the kit
  return {
    swingBias: bias ? bias.dir : 0, internal: brk ? brk.dir : 0, ema: emaNow ? emaNow.state : null,
    lastBreak: brk ? { kind: brk.kind, dir: brk.dir, level: brk.level, at: brk.knownAt } : null,
    swings,
    gaps: gaps.slice(0, 6),
    taken: lastN(by.taken, 8, t - 6 * 60 * MIN).map((e) => ({ key: e.key, side: e.side, price: e.price, at: e.knownAt, of: e.sessionStart })),
    equal: lastN(by.equal, 2).map((e) => ({ side: e.kind === "eqh" ? "high" : "low", price: e.level2, at: e.knownAt })),
    open: SESSION_TF.has(ms) ? open : [],
    sessions: SESSION_TF.has(ms) ? own : [],
    candle: bar ? { open: bar.open, high: bar.high, low: bar.low, close: bar.close, at: bar.time + ms } : null,
    leg: swings.length >= 2 ? legOf(swings[1], swings[0]) : null,
    liquidity: liq,
    emaPrices: emaNow && Number.isFinite(emaNow.fast) && Number.isFinite(emaNow.slow) ? { fast: emaNow.fast, slow: emaNow.slow } : null,
    biasSince: bias ? bias.knownAt : null,
  };
}
const SESSION_TF = new Set([TF_MS["5m"], TF_MS["15m"]]);
// the last leg: the two newest swings, its high, its low, its half, its direction (up when it ends on the high)
function legOf(a, b) {
  const high = Math.max(a.price, b.price), low = Math.min(a.price, b.price);
  const dir = b.price >= a.price ? 1 : -1;
  // its size in percent of where it started: of the high for a fall, of the low for a rise (plan-additions A1)
  return { high, low, half: (high + low) / 2, dir, at: b.at, size: ((high - low) / (dir < 0 ? high : low)) * 100 };
}

// A leg at a chosen pivot length (docs/simulator/plan-additions.md A2): the swing leg of the engine's swing structure
// (engine/market.js swingStructureSeries, a pivot known at the close of the candle that confirms it), or the internal leg
// (a high or low with `pivot` candles each side, by the engine's own rule: an equal value on the left still makes a pivot,
// on the right it does not, known when the last of those candles closes). Read once a run over every candle: a pivot is
// fixed by the candles up to the one that confirms it, so cutting the list at a close reads nothing later.
const HIGH_LABELS = new Set(["High", "HH", "LH"]); // the swing labels of a high (a low: Low, HL, LL)
const legPivots = new WeakMap(); // a timeframe's prepared candles -> Map("swing|10" -> pivots in the order they became known)
function pivotsOf(one, ms, kind, pivot) {
  let byKey = legPivots.get(one);
  if (!byKey) legPivots.set(one, (byKey = new Map()));
  const key = `${kind}|${pivot}`;
  if (byKey.has(key)) return byKey.get(key);
  const bars = one.bars, out = [];
  if (kind === "internal") {
    for (let i = pivot; i + pivot < bars.length; i++) {
      let hi = true, lo = true;
      for (let k = i - pivot; k < i && (hi || lo); k++) { if (bars[k].high > bars[i].high) hi = false; if (bars[k].low < bars[i].low) lo = false; }
      for (let k = i + 1; k <= i + pivot && (hi || lo); k++) { if (bars[k].high >= bars[i].high) hi = false; if (bars[k].low <= bars[i].low) lo = false; }
      const at = bars[i + pivot].time + ms;
      if (hi) out.push({ side: "high", price: bars[i].high, idx: i, at });
      if (lo) out.push({ side: "low", price: bars[i].low, idx: i, at });
    }
  } else {
    for (const l of MK.swingStructureSeries(bars, pivot).labels) {
      out.push({ side: HIGH_LABELS.has(l.text) ? "high" : "low", price: l.price, idx: l.idx, at: bars[l.confirmedAt].time + ms });
    }
  }
  byKey.set(key, out);
  return out;
}
// the last leg of that kind and pivot length known at t: its two newest pivots, one a high and one a low, in the order
// they stand on the chart, or null
function chosenLeg(one, ms, t, kind, pivot) {
  if (!one) return null;
  const ps = pivotsOf(one, ms, kind, pivot);
  let lo = 0, hi = ps.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ps[m].at <= t) lo = m + 1; else hi = m; }
  let lastHigh = null, lastLow = null;
  for (let i = lo - 1; i >= 0 && (!lastHigh || !lastLow); i--) {
    if (ps[i].side === "high" && !lastHigh) lastHigh = ps[i];
    if (ps[i].side === "low" && !lastLow) lastLow = ps[i];
  }
  if (!lastHigh || !lastLow) return null;
  const [a, b] = lastHigh.idx < lastLow.idx ? [lastHigh, lastLow] : [lastLow, lastHigh];
  return legOf(a, { ...b, at: Math.max(a.at, b.at) });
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
  if (!(t <= x.cap)) throw new Error("nothing may be read after the moment it is read at");
  if (handles.has(h)) x.cursor = Math.max(x.cursor, t);
  const p = prep(candles), tf = {};
  for (const k of Object.keys(TF_MS)) tf[k] = frameOf(p[k], t, TF_MS[k]);
  const b5 = candles.b5 || [], n = closedCount(b5, TF_MS["5m"], t), last = n ? b5[n - 1] : null;
  // a leg at a chosen pivot length, read at this close only (a condition's ref { tf, fact: "leg", kind, pivot })
  // A reader, not a fact: kept out of the chart's keys, so a chart still compares and lists as its facts alone
  const chart = { t, session: kzOf(t), price: last ? last.close : null, day: dayOf(p.days, n, t), weekly: weeklyOf(p.week, t), tf };
  Object.defineProperty(chart, "legAt", { value: (k, kind, pivot) => chosenLeg(p[k], TF_MS[k], t, kind || "swing", pivot), enumerable: false });
  return chart;
}
// today's high and low so far and the previous Berlin day's, from the 5m candles closed by t
function dayOf(d, n, t) {
  const today = berlin(t).day, i = n - 1;
  if (i < 0 || d.day[i] !== today) return null;
  const prev = d.whole.get(today - 1);
  if (!prev) return null;
  return { high: d.hi[i], low: d.lo[i], prevHigh: prev.high, prevLow: prev.low };
}
// the structure of the weekly timeframe at t
function weeklyOf(w, t) {
  if (!w) return null;
  const f = frameOf(w, t, WEEK_MS);
  return { swingBias: f.swingBias, internal: f.internal };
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

// the minutes up to t may be read from here (t at most the cap): a reader that looks between two closes, at the minutes
// closed by the moment it is read at (the near warning, tools/condition-reader.js)
function reach(h, t) {
  const x = src(h);
  if (!(t <= x.cap)) throw new Error("nothing may be read after the moment it is read at");
  if (handles.has(h)) x.cursor = Math.max(x.cursor, t);
}

// the last n 5m candles closed at or before t, oldest first: never a candle after the moment it is read at
function recent(h, t, n) {
  const x = src(h);
  if (!(t <= x.cap)) throw new Error("nothing may be read after the moment it is read at");
  const b5 = x.candles.b5 || [], k = closedCount(b5, TF_MS["5m"], t);
  return b5.slice(Math.max(0, k - n), k);
}

// the latest moment a handle may be read at (Infinity for raw candles)
const capOf = (h) => src(h).cap;

module.exports = { closes, at, trade, minutes, recent, reach, kzOf, handle, fork, capOf, berlin, TF_MS };
