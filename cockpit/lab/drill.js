// The answer key of the backbone drills (lab/drill.py): one concept, one moment, one exact answer, from closed candles only. The words
// of each definition are in the blind-trial skill, references/backbone.md. The key says what that page says, nothing else.
//   bend: the limits in average candles held that much harder or softer (1), to see whether a question sits on one
//   flat: every zone measured with today's average candle, not with the one it formed in
//   moments: the same question at many moments of one day, a list of keys (to look for one worth asking)
//   stdin { concept, tf, moment, bend, flat, bars: { "15m": [[t, o, h, l, c]], "1h", "4h", "1d" } }   -> { key, unit }, unit an average candle, for topdown and ways units too: those of the 4H and the 1H
"use strict";
const M = require("../engine/market.js"), O = require("../engine/nexus-overlay.js"), C = require("./card.js"), W = require("./his-way.js");
const MIN = 60000, TF = { "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN };
const SEEN = 200; // candles a zone may start in: as many as `candles` prints
const LOOK = 48, GAP = 0.25; // candles of `extremes` and `gap`, and the smallest gap in average candles

const candle = ({ b }) => {
  const c = b.at(-1), p = b.at(-2), over = c.high > p.high, under = c.low < p.low;
  const past = c.close > p.high ? "closed over" : c.close < p.low ? "closed under" : over && under ? "both wicks" : over ? "wick over" : under ? "wick under" : "inside";
  return { side: c.close > c.open ? "up" : c.close < c.open ? "down" : "flat", past };
};
const extremes = ({ b }) => { const l = b.slice(-LOOK); return { high: Math.max(...l.map((c) => c.high)), low: Math.min(...l.map((c) => c.low)) }; };
// the newest close past a swing of three candles, each swing broken once. Against the break before it a CHoCH, with it a BOS
const lastBreak = ({ b }) => {
  const s = M.internalStructureSeries(b, 1), i = s.findLastIndex((e) => e && e.event); if (i < 0) return null;
  return { kind: s[i].isChoch ? "CHoCH" : "BOS", dir: s[i].dir === 1 ? "up" : "down", line: s[i].level, ago: b.length - 1 - i };
};
// the newest gap between the wicks of the candles beside one candle
const gap = ({ b, unit, bend }) => {
  for (let i = b.length - 1; i >= Math.max(2, b.length - LOOK); i--) {
    const [x, , z] = b.slice(i - 2, i + 1), up = z.low - x.high, down = x.low - z.high;
    if (Math.max(up, down) >= GAP * bend * unit) return up > down ? { dir: "up", high: z.low, low: x.high } : { dir: "down", high: x.low, low: z.high };
  }
  return null;
};
// the zones of one timeframe that stand at the moment, by his rule, none a wick went through (his-way.js pauses)
const standing = (all, tf, moment, bend, flat) => {
  const b = all.slice(-SEEN), unit = C.atrs(all).at(-1), atr = flat ? b.map(() => unit) : C.atrs(all).slice(-SEEN);
  return W.pauses(b, TF[tf], 0.5 * bend, 2.5 / bend, atr).filter((z) => z.knownAt <= moment && (z.brokenAt === null || z.brokenAt > moment)).map((z) => ({ ...z, tf }));
};
const best = (l, worth) => l.reduce((a, z) => (a && worth(a) >= worth(z) ? a : z), null);
// the nearest demand and supply
const zone = ({ b, tf, moment, bend, flat }, first = false) => {
  const price = b.at(-1).close, all = standing(b, tf, moment, bend, flat);
  const say = (z) => z && { high: z.hi, low: z.lo, ...(first && { first: String(z.t) }) };
  return { demand: say(best(all.filter((z) => z.dir === 1 && z.lo <= price), (z) => z.hi)), supply: say(best(all.filter((z) => z.dir === -1 && z.hi >= price), (z) => -z.lo)) };
};
// the daily and the 4H together, then where price stands and the two places it can go to: a 4H zone stays whole, a 1H zone counts only
// where no 4H zone stands, and a place to go to lies wholly over or under price and touches none price stands in: that is the same place
const topDown = ({ all, moment, bend, flat }) => {
  const daily = lastBreak({ b: all["1d"] }), four = lastBreak({ b: all["4h"] }), price = all["15m"].at(-1).close;
  const h4 = standing(all["4h"], "4h", moment, bend, flat), h1 = standing(all["1h"], "1h", moment, bend, flat).filter((z) => !h4.some((y) => y.lo <= z.hi && y.hi >= z.lo)), places = [...h4, ...h1];
  const say = (z) => z && { tf: z.tf, high: z.hi, low: z.lo }, here = places.filter((z) => z.lo <= price && z.hi >= price), inside = new Set(here.map((z) => z.dir)), apart = (z) => !here.some((y) => y.lo <= z.hi && y.hi >= z.lo);
  const above = best(places.filter((z) => z.dir === -1 && z.lo > price && apart(z)), (z) => -z.lo), below = best(places.filter((z) => z.dir === 1 && z.hi < price && apart(z)), (z) => z.hi);
  return { daily: daily && daily.dir, four: four && four.dir, bias: daily && four && daily.dir === four.dir ? daily.dir : "split", inside: inside.size === 2 ? "both" : inside.has(1) ? "demand" : inside.has(-1) ? "supply" : "none", above: say(above), below: say(below), here, places };
};
const topdown = (q) => { const { here, places, ...said } = topDown(q); return said; };
// A and B at the one place price stands in. A: it holds, price goes back to the clean place on that side. B: it breaks, price goes on to the
// clean place behind it. Each only when it pays 1R (the trader: "can't win less than 1R"): A from price with the stop behind the place, B from
// the far edge with the stop behind the near one. turn: the 15m broke A's way since the last close outside the place
const ways = (q) => {
  const t = topDown(q), price = q.all["15m"].at(-1).close;
  if (!t.here.length) return { place: null, a: null, b: null, turn: "no" };
  if (t.here.length > 1) return { place: "several" };
  const [z] = t.here, up = z.dir === 1, [far, near] = up ? [z.lo, z.hi] : [z.hi, z.lo], goal = (p, to) => p && (to ? p.low : p.high);
  // a place on the way that touches this one: price meets it first, so there is no clean way past it
  const blocked = (dir) => t.places.some((y) => y !== z && y.dir === -dir && y.lo <= z.hi && y.hi >= z.lo && (dir === 1 ? y.hi > price : y.lo < price));
  const a = blocked(z.dir) ? null : goal(up ? t.above : t.below, up), b = blocked(-z.dir) ? null : goal(up ? t.below : t.above, !up), pays = (to, from, stop) => (to !== null && Math.abs(to - from) >= q.bend * Math.abs(from - stop) ? to : null);
  const l = q.all["15m"], out = l.findLastIndex((c) => c.close < z.lo || c.close > z.hi), turn = lastBreak({ b: l });
  return { place: { tf: z.tf, side: up ? "demand" : "supply", high: z.hi, low: z.lo }, a: pays(a, price, far), b: pays(b, far, near), turn: turn && turn.dir === (up ? "up" : "down") && l.length - 1 - turn.ago > out ? "yes" : "no" };
};
// yesterday's high and low (the chart's daily candle) and what the hours of today did with them
const levels = ({ all, moment }) => {
  const day = Math.floor(moment / TF["1d"]) * TF["1d"], y = all["1d"].findLast((c) => c.time < day), hours = all["1h"].filter((c) => c.time >= day);
  const state = (level, up) => { const past = (p) => (up ? p > level : p < level); return !hours.some((c) => past(up ? c.high : c.low)) ? "not reached" : past(hours.at(-1).close) ? "closed past" : "closed back"; };
  return { pdh: y.high, pdl: y.low, pdh_state: state(y.high, true), pdl_state: state(y.low, false) };
};
const session = ({ all, moment }) => {
  const S = O.SETTINGS.sessions, now = S.find((s) => O.inSession(moment, s)), boxes = O.overlay({ tfMin: 15, candles: all["15m"], h1: all["1h"], h4: all["4h"], d: all["1d"], w: [] }).sessions.boxes;
  const last = boxes.filter((x) => !(now && x.key === now.key && x.t2 + TF["15m"] >= moment)).reduce((a, x) => (a && a.t1 >= x.t1 ? a : x), null);
  return { now: now ? now.name : "none", last: last.name, high: last.top, low: last.bottom };
};
// bend other than 1: a close or a line within a tenth of an average candle of a line is no plain answer, so the question is left out
const ema = ({ b, unit, bend }) => {
  const e = M.emaChannelSeries(b, O.SETTINGS.emaSlow, O.SETTINGS.emaFast).at(-1), c = b.at(-1).close, over = [e.fast, e.slow].filter((x) => c > x).length;
  if (bend !== 1 && Math.min(Math.abs(e.fast - e.slow), Math.abs(c - e.fast), Math.abs(c - e.slow)) < unit / 10) return { fast: "too close", price: "too close" };
  return { fast: e.fast > e.slow ? "over" : "under", price: ["under both", "between", "over both"][over] };
};
const CONCEPTS = { candle, extremes, break: lastBreak, gap, zone, draw: (q) => zone(q, true), levels, session, ema, topdown, ways };

function key({ concept, tf, moment, bend = 1, flat = false, bars }) {
  const all = Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close })).filter((c) => c.time + TF[k] <= moment)]));
  const b = all[tf], unit = C.atrs(b).at(-1);
  return { key: CONCEPTS[concept]({ all, b, tf, moment, unit, bend, flat }), unit, ...(["topdown", "ways"].includes(concept) && { units: { "4h": C.atrs(all["4h"]).at(-1), "1h": C.atrs(all["1h"]).at(-1) } }) };
}
if (require.main === module) { let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => { const q = JSON.parse(s); process.stdout.write(JSON.stringify(q.moments ? q.moments.map((moment) => key({ ...q, moment }).key) : key(q))); }); }
module.exports = { key, CONCEPTS };
