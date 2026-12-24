// A turn that failed: a 15m turn closed at a 4H zone, buyers are in, then a 15m candle closes through the zone's far edge. Whoever bought the turn
// has to get out, so the trade goes with the break. The trader's B ("when price reach a place makes our theory wrong"). On trial, no setup.
//
//   the zone    a 4H zone by his rule, standing when the candle closes through it (lab/his-way.js pauses)
//   the turn    a 15m turn at that zone, closed in the two days before the break (his-way.js turns, no reason asked)
//   the entry   the close of the first 15m candle through the far edge, 08:00 to 22:00 Berlin
//   the stop    behind the whole zone, the target a little before the next 4H zone, or the last 4H swing, 1R or more
//   orders({ bars, from, use: { failed } }) -> the shape of lab/card.js. failed false: only the breaks no turn came before
"use strict";
const C = require("./card.js"), W = require("./his-way.js"), { TF } = require("./reader.js");
const Q = TF["15m"], OPEN = 8 * 60, SHUT = 22 * 60, LIFE = 2 * TF["1d"], STOP_ROOM = 0.02, TARGET_ROOM = 0.03;

// a demand that breaks: the sell. A supply is a demand on the market turned over
function sells(bars, from, use) {
  const b = bars["15m"], zones = W.pauses(bars["4h"], TF["4h"]), lows = C.swings(bars["4h"], TF["4h"], false), out = [];
  const turns = W.turns({ bars, from: from - LIFE, use: { place: false, reason: false } }).filter((e) => e.dir === 1 && e.tf === "15m" && e.place && e.place.tf === "4h" && e.place.what === "zone");
  const stands = (z, t) => z.knownAt <= t && (z.brokenAt === null || z.brokenAt >= t);
  for (const z of zones.filter((x) => x.dir === 1)) {
    const i = b.findIndex((c) => c.time >= z.knownAt && c.close < z.lo), t = i < 0 ? 0 : b[i].time + Q, now = C.minutes(t);
    if (i < 0 || t < from || now < OPEN || now >= SHUT || !stands(z, t)) continue;
    const turn = turns.findLast((e) => e.place.hi === z.hi && e.turnAt < t && t - e.turnAt <= LIFE);
    if (!!turn !== (use.failed !== false)) continue;
    const entry = b[i].close, stop = z.hi + STOP_ROOM * (z.hi - entry), risk = stop - entry;
    const next = zones.filter((x) => x.dir === 1 && x !== z && stands(x, t) && x.hi < entry).sort((x, y) => y.hi - x.hi)[0], swing = lows.findLast((s) => s.knownAt <= t && s.p < entry), aim = next ? next.hi : swing && swing.p;
    if (aim === undefined || entry - (aim + TARGET_ROOM * risk) < risk) continue;
    const target = aim + TARGET_ROOM * risk;
    out.push({ t, price: entry, way: "failed", dir: -1, line: z.lo, bias: { "1w": 0, "1d": 0, "4h": 0 }, until: t + (SHUT - now) * 60000, facts: { turnAt: turn ? turn.turnAt : null, lo: z.lo, hi: z.hi }, order: { entry, stop, target, r: (entry - target) / risk } });
  }
  return out;
}

const orders = ({ bars, from, use }) => {
  const over = (x) => ({ time: x.time, open: -x.open, high: -x.low, low: -x.high, close: -x.close });
  const up = sells(Object.fromEntries(Object.entries(bars).map(([tf, l]) => [tf, l.map(over)])), from, use || {});
  const back = (o) => ({ ...o, price: -o.price, dir: 1, line: -o.line, facts: { ...o.facts, lo: -o.facts.hi, hi: -o.facts.lo }, order: { entry: -o.order.entry, stop: -o.order.stop, target: -o.order.target, r: o.order.r } });
  return [...sells(bars, from, use || {}), ...up.map(back)].sort((x, y) => x.t - y.t);
};
module.exports = { orders };
