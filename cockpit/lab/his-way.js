// How the trader enters, and where his stop and target stand, as code. Measured from his own drawings, never from what others teach
// (.claude/skills/blind-trial/references/his-trades.md, his word of 23 Dec 2026: "we need accuracy and no mistakes. and setting SL and
// TP and where to enter need to be mastered"). On trial, no setup: only the lab and the playground read it.
//
//   1 the turn     on the 15m a low, a bounce, a higher low, then a close over the bounce's high. That high is the line
//   2 the place    what carries the idea: a 1H or 4H zone or gap, known before the low, that price reached or all but reached
//   3 the entry    one limit on the way back. Three prices offer themselves: the line, the half from the higher low to the high of
//                  the break, the near edge of the gap its candles left. "meet" takes the middle one of them
//   4 the stop     behind the whole place and the low, a little of the risk further. Never behind a nearer small low
//   5 the target   a little before the next 4H zone. Not the nearest high
//   6 the order    1R or more, set from 08:00 to 22:00 Berlin, taken off at 22:00. One order a low
//
//   turns({ bars, from, use }) -> every turn, oldest first, a sell is a buy on the market turned over:
//     { t, kind: "order" | "skip", why, way, dir, line, low, higherLow, place, facts, until, order: { entry, stop, target, r } | null }
//   orders(...) the ones with an order alone, the shape lab/card.js gives
//   use: { back, near, entry: "meet" | "line" | "half" | "gap", place }
//     back    how many 15m candles the low must be the lowest of
//     near    how far price may stay off a place, in ATRs of the 4H
//     place   false takes a turn anywhere, its stop behind the low
// Every turn is known at its t: later candles never change it (lab/tests/his-way.test.js).
"use strict";
const M = require("../engine/map-events.js"), Z = require("../engine/supply-demand.js"), C = require("./card.js"), { TF } = require("./reader.js");

const Q = TF["15m"], OPEN = 8 * 60, SHUT = 22 * 60;
const HIS = Object.freeze({ back: 48, near: 0.25, entry: "meet", place: true });
const STOP_ROOM = 0.02, TARGET_ROOM = 0.03; // of the risk: 2 percent behind the place, 2 to 4 before the zone, in both his trades
const BOUNCE = 1, RETURN = 0.25;            // a bounce is one ATR of the 15m, a higher low gives a quarter of it back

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
const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];

// the turn that the candle i closed, or null: the newest bounce it closed over first. The bounce may start at the big low or at a
// higher low after it (his turn on chart 6 of the school did). `at` is the big low, it carries the stop
function turnAt(low, i, atr, back) {
  const c = low[i];
  let at = i;
  for (let k = i; k > i - back && k >= 0; k--) if (low[k].low < low[at].low) at = k;
  let higher = i, shut = -Infinity; // the lowest candle and the highest close between the bounce and this candle
  for (let k = i - 1; k > at; k--) {
    const line = low[k].high;
    if (k < i - 1 && line > shut && line < c.close && line > low[k + 1].high && (k - 1 === at || line >= low[k - 1].high)) {
      let from = low[k].low;
      for (let j = k - 1; j >= at; j--) { from = Math.min(from, low[j].low); if (low[j].high > line) break; }
      if (line - from >= BOUNCE * atr && line - low[higher].low >= RETURN * (line - from) && low[higher].low > from) return { at, higher, line };
    }
    shut = Math.max(shut, low[k].close);
    if (higher === i || low[k].low < low[higher].low) higher = k;
  }
  return null;
}

function buys(bars, from, use) {
  const low = bars["15m"], a15 = C.atrs(low), a4 = C.atrs(bars["4h"]), out = [], had = new Set();
  const zones = ["1h", "4h"].flatMap((tf) => Z.zones(bars[tf], TF[tf]).map((z) => ({ ...z, tf, what: "zone" })));
  const places = [...zones.filter((z) => z.dir === 1), ...["1h", "4h"].flatMap((tf) => gaps(bars[tf], TF[tf]).map((g) => ({ ...g, tf, what: "gap" })))];
  const breaks = Object.fromEntries(["1d", "4h", "1h"].map((tf) => [tf, M.events(bars[tf], tf, ["internal"]).filter((e) => e.kind === "choch" || e.kind === "bos").sort((a, b) => a.knownAt - b.knownAt)]));
  const side = (tf, t) => (breaks[tf].findLast((e) => e.knownAt <= t) || { dir: 0 }).dir;

  for (let i = Math.max(use.back, C.count(low, Q, from)); i < low.length; i++) {
    const turn = turnAt(low, i, a15[i], use.back);
    if (!turn || had.has(low[turn.at].time)) continue;
    const c = low[i], t = c.time + Q, l = low[turn.at], now = C.minutes(t), four = C.count(bars["4h"], TF["4h"], t) - 1;
    if (four < 0) continue;

    const off = use.near * a4[four];
    const carried = places.filter((p) => p.knownAt <= l.time && standing(p, t) && l.low <= p.hi + off && l.low >= p.lo - off).sort((a, b) => b.lo - a.lo)[0] || null;
    let high = -Infinity, gap = null;
    for (let k = turn.higher; k <= i; k++) { high = Math.max(high, low[k].high); if (k >= turn.higher + 2 && low[k].low > low[k - 2].high) gap = low[k].low; }
    const offers = { line: turn.line, half: (low[turn.higher].low + high) / 2, gap };
    const entry = use.entry === "meet" ? middle(Object.values(offers).filter((p) => p !== null && p <= c.close)) : offers[use.entry];
    const said = { t, way: "his", dir: 1, line: turn.line, low: l.low, higherLow: low[turn.higher].low, bias: { "1w": 0, "1d": side("1d", t), "4h": side("4h", t) },
      place: carried && { tf: carried.tf, what: carried.what, lo: carried.lo, hi: carried.hi }, facts: { internal1h: side("1h", t), gap: gap !== null } };
    const skip = (why) => out.push({ ...said, kind: "skip", why, order: null });

    if (use.place && !carried) { skip("no place"); continue; }
    if (now < OPEN || now >= SHUT) { skip("hours"); continue; }
    if (entry === null || entry === undefined || entry > c.close) { skip("no way back"); continue; }
    const behind = Math.min(l.low, carried ? carried.lo : l.low), stop = behind - STOP_ROOM * (entry - behind), risk = entry - stop;
    const next = zones.filter((z) => z.dir === -1 && z.tf === "4h" && standing(z, t) && z.hi > entry).sort((a, b) => a.lo - b.lo)[0];
    if (!next) { skip("no zone to aim at"); continue; }
    const target = next.lo - TARGET_ROOM * risk, r = (target - entry) / risk;
    if (!(r >= 1) || !(target > c.close)) { skip("under 1R"); continue; }
    had.add(l.time);
    out.push({ ...said, kind: "order", why: null, until: t + (SHUT - now) * 60000, order: { entry, stop, target, r } });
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
  return [...buys(bars, from, u), ...sells].sort((a, b) => a.t - b.t);
}
const orders = (ask) => turns(ask).filter((e) => e.kind === "order");
module.exports = { turns, orders, gaps, HIS };

if (require.main === module) {
  let s = "";
  process.stdin.on("data", (x) => { s += x; }).on("end", () => {
    const ask = JSON.parse(s), bars = Object.fromEntries(Object.entries(ask.bars).map(([tf, l]) => [tf, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close }))]));
    process.stdout.write(JSON.stringify(turns({ bars, from: ask.from, use: ask.use })));
  });
}
