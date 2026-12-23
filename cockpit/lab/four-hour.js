// A 4H candle closes past a 4H swing: the one close that said something about what comes next (references/features.md, 23 Dec 2026).
// His own words for the trade, 23 Dec 2026: "that was a clean 4h choch and then waited for price to go back". On trial, no setup.
//
//   the break   the first 4H candle past a swing high (two candles on each side) that also closes over it
//   the entry   "line": one limit at the swing's price, on the way back. "now": the price of the close
//   the stop    "swing": a little behind the last 4H swing low. "size": one average 4H candle behind the entry
//   the target  `r` times the risk
//   the hours   set from 08:00 to 22:00 Berlin, taken off at 22:00
//   orders({ bars, from, use: { entry, stop, r } }) -> the shape of lab/card.js. A sell is a buy on the market turned over.
"use strict";
const E = require("../engine/market.js"), C = require("./card.js"), { TF } = require("./reader.js");
const F = TF["4h"], OPEN = 8 * 60, SHUT = 22 * 60, ROOM = 0.02, HIS = Object.freeze({ entry: "line", stop: "swing", r: 2, n: 2 });

function buys(bars, from, use) {
  const b = bars["4h"], atr = C.atrs(b), tops = C.swings(b, F, true, use.n), lows = C.swings(b, F, false, use.n), daily = E.emaChannelSeries(bars["1d"]), four = E.emaChannelSeries(b), inner = E.internalStructureSeries(b, 5), out = [], open = [];
  let n = 0;
  for (let i = 0; i < b.length; i++) {
    const c = b[i], t = c.time + F;
    while (n < tops.length && tops[n].knownAt <= c.time) open.push(tops[n++].p);
    const past = open.filter((p) => c.high > p);
    for (const p of past) open.splice(open.indexOf(p), 1);
    const line = Math.max(...past), now = C.minutes(t);
    if (!past.length || c.close <= line || t < from || now < OPEN || now >= SHUT) continue;
    const entry = use.entry === "now" ? c.close : line, low = lows.findLast((s) => s.knownAt <= t && s.p < entry);
    if (use.stop === "swing" && !low) continue;
    const stop = use.stop === "swing" ? low.p - ROOM * (entry - low.p) : entry - atr[i], risk = entry - stop, d = C.count(bars["1d"], TF["1d"], t) - 1;
    out.push({ t, price: c.close, way: "4h break", dir: 1, line, low: low ? low.p : null, bias: { "1w": 0, "1d": daily[d].state, "4h": four[i].state }, until: t + (SHUT - now) * 60000,
      facts: { daily: daily[d].state === 1, choch: inner[i].event && inner[i].isChoch && inner[i].dir === 1, wide: risk > 2 * atr[i], size: risk / atr[i], hour: now }, order: { entry, stop, target: entry + use.r * risk, r: use.r } });
  }
  return out;
}
const orders = ({ bars, from, use }) => {
  const u = { ...HIS, ...use }, over = (x) => ({ time: x.time, open: -x.open, high: -x.low, low: -x.high, close: -x.close });
  const down = buys(Object.fromEntries(Object.entries(bars).map(([tf, l]) => [tf, l.map(over)])), from, u);
  const back = (o) => ({ ...o, price: -o.price, dir: -1, line: -o.line, low: o.low === null ? null : -o.low, bias: Object.fromEntries(Object.entries(o.bias).map(([k, v]) => [k, -v || 0])), order: { entry: -o.order.entry, stop: -o.order.stop, target: -o.order.target, r: o.order.r } });
  return [...buys(bars, from, u), ...down.map(back)].sort((x, y) => x.t - y.t);
};
module.exports = { orders };
