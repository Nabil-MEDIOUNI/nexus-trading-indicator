// The reader over ten years of one market inside a time budget, the same answer twice (the old plan (git 118643b9^), phase 6,
// Stress). Ten years of made up 5m candles, a seeded random walk, with the timeframes above built from them and each 5m
// candle's minutes made from its own open, low, high and close. Measured on the trader's laptop on 2026-11-24: about 10 s
// to prepare the engine's events and 22 s to read, 1.1 GB. The budget is 90 s a run.
// Run with: npm run test:stress (part of each phase's finish, not of the unit tier)
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const K = require("../../tools/rule-kit.js");
const R = require("../../tools/condition-reader.js");

const MIN = 60000, M5 = 5 * MIN, DAY = 86400000, T0 = Date.UTC(2015, 0, 5), N = Math.floor(10 * 365.25 * 288);
function history() {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const b5 = new Array(N);
  let p = 100;
  for (let i = 0; i < N; i++) {
    const o = p, c = Math.max(1, o * (1 + (rnd() - 0.5) * 0.004));
    b5[i] = { time: T0 + i * M5, open: o, high: Math.max(o, c) * (1 + rnd() * 0.001), low: Math.min(o, c) * (1 - rnd() * 0.001), close: c, volume: 1 };
    p = c;
  }
  const agg = (ms) => {
    const out = [];
    let cur = null;
    for (const b of b5) {
      const t = Math.floor(b.time / ms) * ms;
      if (!cur || cur.time !== t) { cur = { time: t, open: b.open, high: b.high, low: b.low, close: b.close, volume: 1 }; out.push(cur); }
      else { cur.high = Math.max(cur.high, b.high); cur.low = Math.min(cur.low, b.low); cur.close = b.close; }
    }
    return out;
  };
  // a 5m candle's minutes: open, then its low, its high, its close, held for the last minute
  const minutes = (a, z) => {
    const out = [];
    for (let i = Math.max(0, Math.floor((a - T0) / M5)); i < N && T0 + i * M5 < z; i++) {
      const b = b5[i], path = [b.low, b.high, b.close, b.close, b.close];
      for (let k = 0; k < 5; k++) {
        const t = b.time + k * MIN, o = k ? path[k - 1] : b.open, cl = path[k];
        if (t >= a && t < z) out.push({ t, o, h: Math.max(o, cl), l: Math.min(o, cl), c: cl });
      }
    }
    return out;
  };
  return { b5, b15: agg(15 * MIN), b1h: agg(60 * MIN), htf: { "4h": agg(240 * MIN), "1d": agg(DAY), "1w": [] }, minutes };
}
const SW = { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } };
const SETUP = {
  side: "long", bind: { windows: ["London", "Out1"], weekdays: [1, 2, 3, 4, 5] },
  steps: [{ checks: [{ ref: { fact: "session" }, is: "London" }, { ref: SW, exists: true }], keep: { swept: SW } }, { checks: [{ ref: { tf: "15m", fact: "swingBias" }, is: 1 }], wait: 24 }],
  entry: { ref: { kept: "swept", field: "price" }, pct: 0.1 }, stop: { ref: { kept: "swept", field: "price" }, pct: -0.3 }, target: { r: 2 },
  cancel: [{ ref: { fact: "session" }, is: "NYAM" }],
};

test("the reader over ten years of one market, inside 90 s a run, the same answer twice", () => {
  const runs = [];
  for (let k = 0; k < 2; k++) {
    const c = history(), t0 = Date.now(); // a fresh history each time: the engine's events are prepared again
    runs.push({ got: R.run(K.handle(c, T0 + N * M5), SETUP, { from: T0 + 30 * DAY, to: T0 + N * M5 }), ms: Date.now() - t0 });
  }
  for (const r of runs) assert.ok(r.ms < 90000, `a run took ${r.ms} ms`);
  assert.ok(runs[0].got.events.length > 1000, `${runs[0].got.events.length} events`);
  assert.deepStrictEqual(runs[0].got, runs[1].got);
  console.log(`ten years: ${runs.map((r) => r.ms).join(" ms and ")} ms, ${runs[0].got.events.length} events`);
});
