// How the trader enters, and where his stop and target stand, as code. Measured from his own drawings, never from what others teach
// (.claude/skills/blind-trial/references/his-trades.md, his word of 23 Dec 2026: "we need accuracy and no mistakes. and setting SL and
// TP and where to enter need to be mastered"). On trial, no setup: only the lab and the playground read it.
//
//   1 the turn     on the 15m or the 4H, after a fall: a low, a bounce, a higher low, then a close over the bounce's high. That high is the line
//   2 the place    what carries the idea: a 1H or 4H zone or gap, known before the low, that price reached or all but reached
//   3 the reason   the 4H points the same way. Against it only once the low took yesterday's low and the 1H closed back over it. Taken
//                  but not closed back over yet is waited for: the turn is read again at each hour's close for four hours
//   4 the entry    one limit on the way back. Three prices offer themselves: the line, the half from the higher low to the high of
//                  the break, the near edge of the gap its candles left. "meet" takes the middle one of them
//   5 the stop     a little of the risk behind the low, and behind the whole place once price was in it: one that lies over it
//                  and ends a little further counts with it (his SOL short stood over two gaps). Never behind a nearer small low
//   6 the target   a little before the next 4H zone. A 1H zone on the way does not count: both his trades went past one, at 0.4R and
//                  at 0.8R. Nor does a 4H zone price was back in twice within a day: SOL had dipped twice into the nearer
//                  one, he aimed at the next. With no 4H zone within two daily ATRs, the last 4H swing high
//   7 the order    1R or more, set from 08:00 to 22:00 Berlin, taken off at 22:00. One order a low. Of the turns since midnight only the
//                  newest is read again at 08:00, when price has not been back to its entry since
//
//   turns({ bars, from, use }) -> every turn, oldest first, a sell is a buy on the market turned over:
//     { t, turnAt, tf, kind: "order" | "wait" | "skip", why, way, dir, line, low, higherLow, taken, place, facts, until, order }
//   orders(...) the ones with an order alone, the shape lab/card.js gives
//   use: { on, back, near, entry: "meet" | "line" | "half" | "gap", place, reason }
//     on      the timeframes a turn is read on. back: how many of its candles back the fall may have begun
//     near    how far price may stay off a place, in ATRs of the 4H
//     place   false takes a turn anywhere, its stop behind the low. reason: false asks for no level and no bias
// Every turn is known at its t: later candles never change it (lab/tests/his-way.test.js).
"use strict";
const M = require("../engine/map-events.js"), Z = require("../engine/supply-demand.js"), C = require("./card.js"), { TF } = require("./reader.js");

const Q = TF["15m"], H = TF["1h"], WAIT = 4 * H, OPEN = 8 * 60, SHUT = 22 * 60;
const HIS = Object.freeze({ on: ["15m", "4h"], back: 48, near: 0.25, entry: "meet", place: true, reason: true });
const STOP_ROOM = 0.02, TARGET_ROOM = 0.03; // of the risk: 2 percent behind the place, 2 to 4 before the zone, in both his trades
const REACH = 2;                            // daily ATRs: as far as a target may stand, hours to two days away
const JOIN = 0.25;                          // of the place's height: how much further another one may reach and still count with it
const LEFT = 0.5;                           // of an ATR: how far price must leave a pause for a zone
const TALL = 2.5;                           // ATRs of its timeframe: a taller one is an old wick, no place. His own target zone had 1.6
const BOUNCE = 1, RETURN = 0.25;            // a bounce is one ATR of the 15m, a higher low gives a quarter of it back

// the zones of one timeframe by his rule (engine/supply-demand.js baseOf): the whole pause, wicks included. A zone counts once price
// went half an ATR away from its near edge, and until a wick goes through its far edge: what rested there is taken. One that price
// made later inside an older one takes its place. Two blind readers drew 44 zones on six charts: this finds 34 of them, asking for a gap and
// a whole ATR found 19 (23 Dec 2026)
function pauses(bars, ms) {
  const atr = C.atrs(bars), out = [], seen = new Set();
  for (let i = 1; i < bars.length - 1; i++) for (const dir of [1, -1]) {
    const g = Z.baseOf(bars, i, dir), key = g && dir * g.leaves;
    if (!g || seen.has(key)) continue;
    seen.add(key);
    const up = dir === 1, a = atr[g.leaves - 1];
    let knownAt = null, brokenAt = null;
    for (let k = g.leaves; k < bars.length && brokenAt === null; k++) {
      const c = bars[k], t = c.time + ms;
      if (up ? c.low < g.lo : c.high > g.hi) brokenAt = t;
      else if (knownAt === null && (up ? c.high - g.hi : g.lo - c.low) >= LEFT * a) knownAt = t;
    }
    if (knownAt !== null && g.hi - g.lo <= TALL * a) out.push({ dir, lo: g.lo, hi: g.hi, t: bars[i].time, end: bars[g.leaves].time, knownAt, brokenAt });
  }
  // over once a newer one inside it is known, never before
  for (const z of out) for (const y of out) if (y.dir === z.dir && y.t >= z.end && y.lo >= z.lo && y.hi <= z.hi && (z.brokenAt === null || y.knownAt < z.brokenAt)) z.brokenAt = y.knownAt;
  return out;
}

// the gaps of one timeframe that stand under price: a candle whose neighbours do not touch. Over once a candle closes under it
function gaps(bars, ms) {
  const out = [];
  for (let i = 2; i < bars.length; i++) {
    const lo = bars[i - 2].high, hi = bars[i].low;
    if (hi <= lo) continue;
    const end = bars.findIndex((b, k) => k > i && b.close < lo);
    out.push({ dir: 1, lo, hi, t: bars[i - 1].time, knownAt: bars[i].time + ms, brokenAt: end < 0 ? null : bars[end].time + ms });
  }
  return out;
}
const standing = (p, t) => p.knownAt <= t && (p.brokenAt === null || p.brokenAt > t);
// how often price came into a zone over it, the candles oldest first. Out and back within an hour is one visit
function visits(z, bars) {
  let n = 0, left = -Infinity;
  bars.forEach((c, k) => { if (c.time < z.knownAt || c.high < z.lo) return; if (k - left > 4) n++; left = k; });
  return n;
}
const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];

// the turn that the candle i closed, or null: the newest bounce it closed over first. The bounce may start at the big low or at a
// higher low after it (his turn on chart 6 of the school did). The big low is the lowest since the top the fall began at
function turnAt(low, i, atr, back) {
  const c = low[i], first = Math.max(1, i - back);
  let higher = i, shut = -Infinity; // the lowest candle and the highest close between the bounce and this candle
  for (let k = i - 1; k > first; k--) {
    const line = low[k].high;
    if (k < i - 1 && line > shut && line < c.close && line > low[k + 1].high) {
      let top = k, from = low[k].low;
      for (let j = k - 1; j >= first; j--) if (low[j].high > low[top].high) top = j;
      for (let j = k - 1; j >= top; j--) { from = Math.min(from, low[j].low); if (low[j].high > line) break; }
      let at = k; for (let j = k; j > top; j--) if (low[j].low < low[at].low) at = j;
      const rose = at < k && (at === k - 1 || line >= low[k - 1].high);
      if (top < at && rose && line - from >= BOUNCE * atr && line - low[higher].low >= RETURN * (line - from) && low[higher].low > from) return { top, at, higher, line };
    }
    shut = Math.max(shut, low[k].close);
    if (higher === i || low[k].low < low[higher].low) higher = k;
  }
  return null;
}

function buys(bars, from, use) {
  const low = bars["15m"], h1 = bars["1h"], atr = Object.fromEntries(["15m", "1h", "4h", "1d"].map((tf) => [tf, C.atrs(bars[tf])])), lows1 = C.swings(h1, H, false), tops4 = C.swings(bars["4h"], TF["4h"], true), out = [], had = new Set();
  const fits = (tf) => (z) => { const a = atr[tf][C.count(bars[tf], TF[tf], z.knownAt) - 1]; return z.hi - z.lo <= TALL * a; };
  const zones = ["1h", "4h"].flatMap((tf) => pauses(bars[tf], TF[tf]).map((z) => ({ ...z, tf, what: "zone" })));
  const places = [...zones.filter((z) => z.dir === 1), ...["1h", "4h"].flatMap((tf) => gaps(bars[tf], TF[tf]).filter(fits(tf)).map((g) => ({ ...g, tf, what: "gap" })))];
  const breaks = Object.fromEntries(["1d", "4h", "1h"].map((tf) => [tf, M.events(bars[tf], tf, ["internal"]).filter((e) => e.kind === "choch" || e.kind === "bos").sort((a, b) => a.knownAt - b.knownAt)]));
  const side = (tf, t) => (breaks[tf].findLast((e) => e.knownAt <= t) || { dir: 0 }).dir;
  // the levels the fall took: they stood under price at its top, or in the hour of its low
  const taken = (turn) => [turn.topAt, turn.lowAt].map((t) => C.count(h1, H, t)).filter((k) => k > 0 && k < h1.length)
    .flatMap((k) => C.levelsUnder(bars, lows1, k)).filter((l) => turn.low < l.p);

  // the turn the last closed candle of a timeframe made, in prices and times
  function turnOn(tf, t) {
    const b = bars[tf], i = C.count(b, TF[tf], t) - 1;
    if (i < use.back || b[i].time + TF[tf] !== t) return null;
    const x = turnAt(b, i, atr[tf][i], use.back);
    if (!x) return null;
    let high = -Infinity, gap = null;
    for (let k = x.higher; k <= i; k++) { high = Math.max(high, b[k].high); if (k >= x.higher + 2 && b[k].low > b[k - 2].high) gap = b[k].low; }
    return { tf, t, topAt: b[x.top].time, lowAt: b[x.at].time, low: b[x.at].low, higherLow: b[x.higher].low, line: x.line, high, gap };
  }

  // the place that carries the turn, or null. One that lies over it and ends a little further makes it longer
  function placeOf(turn, t) {
    const off = use.near * atr["4h"][C.count(bars["4h"], TF["4h"], t) - 1];
    const there = places.filter((p) => p.knownAt <= turn.lowAt && standing(p, t)), first = there.filter((p) => turn.low <= p.hi + off && turn.low >= p.lo - off).sort((a, b) => b.lo - a.lo)[0];
    if (!first) return null;
    const lo = Math.max(...there.filter((p) => p.hi > first.lo && p.hi <= first.hi && p.lo < first.lo && first.lo - p.lo <= JOIN * (first.hi - first.lo)).map((p) => p.lo));
    return { tf: first.tf, what: first.what, lo: lo === -Infinity ? first.lo : lo, hi: first.hi, entered: turn.low <= first.hi };
  }

  // what is said of a turn at t, price closed at `price`
  function read(turn, t, price) {
    const now = C.minutes(t), place = placeOf(turn, t), hour = h1[C.count(h1, H, t) - 1], levels = taken(turn), back = levels.filter((x) => hour && hour.close > x.p);
    const bias = { "1w": 0, "1d": side("1d", t), "4h": side("4h", t) }, big = (x) => x.name === "day";
    const offers = { line: turn.line, half: (turn.higherLow + turn.high) / 2, gap: turn.gap };
    const entry = use.entry === "meet" ? middle(Object.values(offers).filter((p) => p !== null && p <= price)) : offers[use.entry];
    const said = { t, turnAt: turn.t, tf: turn.tf, way: "his", dir: 1, line: turn.line, low: turn.low, higherLow: turn.higherLow, bias, taken: [...new Set(back.map((x) => x.name))], place, facts: { internal1h: side("1h", t), gap: turn.gap !== null } };
    const no = (why, kind = "skip") => ({ ...said, kind, why, order: null });

    if (use.place && !place) return no("no place");
    if (use.reason && bias["4h"] !== 1 && !back.some(big)) return levels.some(big) ? no("the hour has not closed back over the level", "wait") : no("against the 4H, yesterday's level not taken");
    if (now < OPEN || now >= SHUT) return no("hours");
    if (entry === null || entry === undefined || entry > price) return no("no way back");
    const behind = place && place.entered ? Math.min(turn.low, place.lo) : turn.low, stop = behind - STOP_ROOM * (entry - behind), risk = entry - stop;
    const reach = REACH * atr["1d"][C.count(bars["1d"], TF["1d"], t) - 1], day = low.slice(C.count(low, Q, t - TF["1d"]), C.count(low, Q, t));
    const against = zones.filter((z) => z.dir === -1 && z.tf === "4h" && standing(z, t) && z.hi >= entry && z.lo - entry <= reach && visits(z, day) < 2).sort((a, b) => a.lo - b.lo);
    if (against.some((z) => z.lo <= entry)) return no("inside an opposite 4H zone");
    const next = against[0];
    const last = next ? null : tops4.findLast((s) => s.knownAt <= t && s.p > price && s.p - entry <= reach);
    if (!next && !last) return no("nothing to aim at");
    const target = (next ? next.lo : last.p) - TARGET_ROOM * risk, r = (target - entry) / risk;
    if (!(r >= 1) || !(target > price)) return no("under 1R");
    return { ...said, kind: "order", why: null, until: t + (SHUT - now) * 60000, order: { entry, stop, target, r } };
  }

  // each timeframe holds its newest turn while it waits. The night's newest is kept for 08:00
  const waits = {};
  let night = null;
  for (let i = C.count(low, Q, from); i < low.length; i++) {
    const c = low[i], t = c.time + Q, now = C.minutes(t);
    if (now === 0) night = null;
    if (night && c.low < night.low) night = null;
    if (now === OPEN && night) {
      const e = read(night, t, c.close), late = e.order && low.slice(C.count(low, Q, night.t), i + 1).some((x) => x.low <= e.order.entry);
      out.push({ ...e, night: true, ...(late ? { kind: "skip", why: "came back in the night", order: null } : {}) });
      if (e.order) had.add(night.low);
      night = null;
    }
    if (C.count(bars["4h"], TF["4h"], t) < 1) continue;
    for (const tf of use.on) {
      const fresh = turnOn(tf, t);
      let turn = fresh || waits[tf] || null;
      if (turn && (c.low < turn.low || t - turn.t > WAIT)) turn = null;
      waits[tf] = turn;
      if (!turn || had.has(turn.low) || !(fresh || t % H === 0)) continue;
      const e = read(turn, t, c.close);
      if (e.kind !== "wait") waits[tf] = null;
      if (e.order) had.add(turn.low);
      if (e.why === "hours" && now < OPEN) night = turn;
      if (fresh || e.kind !== "wait") out.push(e);
    }
  }
  return out;
}

const over = (b) => ({ time: b.time, open: -b.open, high: -b.low, low: -b.high, close: -b.close });
function turns({ bars, from, use }) {
  const u = { ...HIS, ...use }, down = Object.fromEntries(Object.entries(bars).map(([tf, b]) => [tf, b.map(over)]));
  const sells = buys(down, from, u).map((e) => ({
    ...e, dir: -1, line: -e.line, low: -e.low, higherLow: -e.higherLow,
    bias: Object.fromEntries(Object.entries(e.bias).map(([k, v]) => [k, -v || 0])), facts: { ...e.facts, internal1h: -e.facts.internal1h || 0 },
    place: e.place && { ...e.place, lo: -e.place.hi, hi: -e.place.lo },
    order: e.order && { entry: -e.order.entry, stop: -e.order.stop, target: -e.order.target, r: e.order.r },
  }));
  // of the night's two sides the newest turn stands, the other one is over
  const all = [...buys(bars, from, u), ...sells].sort((a, b) => a.t - b.t);
  return all.filter((e) => !e.night || !all.some((o) => o.night && o.t === e.t && o.turnAt > e.turnAt));
}
const orders = (ask) => turns(ask).filter((e) => e.kind === "order");
module.exports = { turns, orders, gaps, pauses, HIS };

if (require.main === module) {
  let s = "";
  process.stdin.on("data", (x) => { s += x; }).on("end", () => {
    const ask = JSON.parse(s), bars = Object.fromEntries(Object.entries(ask.bars).map(([tf, l]) => [tf, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close }))]));
    process.stdout.write(JSON.stringify(turns({ bars, from: ask.from, use: ask.use })));
  });
}
