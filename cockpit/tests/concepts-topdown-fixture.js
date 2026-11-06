// The hand made candles of the top down, chain and named family tests (tests/concepts-topdown.test.js,
// concepts-htfchain.test.js, concepts-named-e.test.js): 1m candles from 2024-01-01 to 2024-03-02 through key points, a seeded
// zigzag of legs from 20 minutes to 4 hours riding a 12 day wave and a slow climb, on a 0.5 grid, so every trigger, swing bias
// and zone appears. The higher timeframes are aggregated from the minutes (events.js aggregate), as the history's agg table
// holds them. A cut at T keeps the minutes before T and aggregates again: the candle forming at T is in, as a feed sees it.
"use strict";
const E = require("../research/autopsy/09_concepts/02_common/events.js");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const TD = require("../research/autopsy/09_concepts/02_common/topdown.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, TICK = 0.5;
const T = (s) => Date.parse(s + ":00Z");
const START = T("2024-01-01T00:00"), END = T("2024-03-02T00:00");
const FROM = T("2024-02-01T00:00"), TO = T("2024-03-01T00:00");

// a small seeded generator (the same numbers on every run)
function seeded(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

function keys(seed = 20240101) {
  const rnd = seeded(seed), out = [];
  let t = START, p = 1000, up = true;
  while (t < END) {
    out.push([t, p]);
    const len = (20 + Math.floor(rnd() * 220)) * MIN, amp = 2 + rnd() * 26;
    const wave = 120 * Math.sin((2 * Math.PI * (t - START)) / (12 * DAY)), drift = ((t - START) / DAY) * 1.5;
    const base = 1000 + wave + drift;
    // a leg toward the wave's line, its size random, so the zigzag climbs and falls with the wave
    let next = p + (up ? amp : -amp) + (base - p) * 0.15;
    next = Math.round(next / TICK) * TICK;
    t += len; p = next; up = !up;
  }
  out.push([END, p]);
  return out;
}
function minutes(seed) {
  const K = keys(seed), rows = [];
  let prev = K[0][1];
  for (let k = 0; k + 1 < K.length; k++) {
    const [t0, p0] = K[k], [t1, p1] = K[k + 1];
    for (let t = t0; t < t1 && t < END; t += MIN) {
      const p = Math.round((p0 + ((p1 - p0) * (t + MIN - t0)) / (t1 - t0)) / TICK) * TICK;
      rows.push({ time: t, open: prev, high: Math.max(prev, p), low: Math.min(prev, p), close: p, volume: 1 });
      prev = p;
    }
  }
  return rows;
}
// the parts of a context from 1m candles: the minutes as touches.js reads them and every timeframe aggregated
function partsOf(m1) {
  const agg = (ms) => E.aggregate(m1, ms);
  return { c: X.minutesOf(m1), b5: agg(5 * MIN), b15: agg(15 * MIN), b1h: agg(HOUR), b4h: agg(4 * HOUR), b1d: agg(DAY) };
}
function contextFrom(m1, extra = {}) {
  return TD.contextOf(Object.assign({ coin: "BTC", set: "learning", from: FROM, to: TO, tick: TICK }, partsOf(m1), extra));
}
// a context cut at T: the minutes before T only
const cutAt = (m1, T, extra) => contextFrom(m1.filter((b) => b.time < T), extra);

module.exports = { minutes, keys, partsOf, contextFrom, cutAt, seeded, T, MIN, HOUR, DAY, TICK, START, END, FROM, TO };
