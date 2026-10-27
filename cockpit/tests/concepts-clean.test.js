// The bad print cut of the killzone research (research/autopsy/09_concepts/02_common/clean.js, rules.md "A bad print"): the
// BTC candle of 2019-09-13 20:38 UTC with its real neighbours is cut on both sides, a 9 percent wick is kept, the real flash
// move of XRP 2020-03-12 10:46 UTC is kept because the next minute traded there too, an empty minute makes the candle's own
// open and close the reference, the 5 and 20 percent thresholds behave, and rebar rebuilds the 5m candle that holds a cut.
// The real candles are copied from the Kraken history.
//   node --test cockpit/tests/concepts-clean.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { clean, rebar } = require("../research/autopsy/09_concepts/02_common/clean.js");

const MIN = 60000;
const bar = (time, o, h, l, c) => ({ time, open: o, high: h, low: l, close: c });
const seq = (t0, rows) => rows.map((r, i) => (r ? bar(t0 + i * MIN, ...r) : null)).filter(Boolean);

// BTC 2019-09-13 20:36 to 20:41 UTC
const BTC = seq(1568406960000, [
  [10238.5, 10238.5, 10238.4, 10238.5],
  [10238.5, 10238.5, 10238.5, 10238.5],
  [10238.5, 12000.0, 8000.0, 10260.5],
  [10264.9, 10264.9, 10255.2, 10258.1],
  [10258.5, 10260.0, 10258.5, 10259.4],
  [10259.4, 10260.0, 10258.2, 10259.9],
]);

test("the BTC 2019-09-13 20:38 print is cut on both sides to its neighbours' range", () => {
  const { minutes, cuts } = clean(BTC);
  assert.strictEqual(cuts.length, 1);
  assert.strictEqual(cuts[0].time, 1568407080000);
  assert.deepStrictEqual(cuts[0].high, [12000, 10264.9]);
  assert.deepStrictEqual(cuts[0].low, [8000, 10238.5]);
  assert.strictEqual(minutes[2].high, 10264.9);
  assert.strictEqual(minutes[2].low, 10238.5);
  assert.strictEqual(minutes[2].open, 10238.5);
  assert.strictEqual(minutes[2].close, 10260.5);
  assert.strictEqual(BTC[2].high, 12000, "the input is not changed");
  for (const i of [0, 1, 3, 4, 5]) assert.strictEqual(minutes[i], BTC[i], "an uncut candle is the same object");
});

test("a 9 percent wick is kept, a wick just over 10 percent is cut", () => {
  const nine = BTC.map((b) => b);
  nine[2] = bar(BTC[2].time, 10238.5, 10264.9 * 1.09, 10238.4 * 0.91, 10260.5);
  assert.strictEqual(clean(nine).cuts.length, 0);
  const edge = BTC.map((b) => b);
  edge[2] = bar(BTC[2].time, 100, 110, 90, 100);
  edge[1] = bar(BTC[1].time, 100, 100, 100, 100);
  edge[3] = bar(BTC[3].time, 100, 100, 100, 100);
  assert.strictEqual(clean(edge).cuts.length, 0, "exactly 10 percent is not more than 10 percent");
  edge[2] = bar(BTC[2].time, 100, 110.01, 89.99, 100);
  const c = clean(edge).cuts;
  assert.strictEqual(c.length, 1);
  assert.deepStrictEqual(c[0].high, [110.01, 100]);
  assert.deepStrictEqual(c[0].low, [89.99, 100]);
});

test("the real flash move of XRP 2020-03-12 10:46 is kept, the next minute traded there too", () => {
  const XRP = seq(1584009900000, [
    [0.16168, 0.16187, 0.15, 0.15717],
    [0.15844, 0.15846, 0.12, 0.14893],
    [0.14893, 0.15557, 0.12001, 0.14551],
  ]);
  const { minutes, cuts } = clean(XRP);
  assert.strictEqual(cuts.length, 0);
  assert.strictEqual(minutes[1].low, 0.12);
  // the same wick with a next minute back at the old prices is a bad print
  const back = XRP.slice(0, 2).concat([bar(XRP[2].time, 0.149, 0.1559, 0.148, 0.155)]);
  assert.deepStrictEqual(clean(back).cuts[0].low, [0.12, 0.148]);
});

test("an empty minute makes the candle's own open and close the reference on that side", () => {
  const t = 1568406960000;
  // no minute before: the reference is the larger of the body (101) and the next high (102)
  let { cuts, minutes } = clean([bar(t, 100, 130, 99, 101), bar(t + MIN, 101, 102, 100, 101)]);
  assert.deepStrictEqual(cuts[0].high, [130, 102]);
  assert.strictEqual(cuts[0].low, null);
  // a gap of one minute on both sides: the body alone
  ({ cuts, minutes } = clean([bar(t, 100, 100, 100, 100), bar(t + 2 * MIN, 100, 125, 80, 102), bar(t + 4 * MIN, 100, 100, 100, 100)]));
  assert.deepStrictEqual(cuts[0].high, [125, 102]);
  assert.deepStrictEqual(cuts[0].low, [80, 100]);
  assert.strictEqual(minutes[1].high, 102);
  // a lone candle with a wick inside 10 percent of its body is kept
  assert.strictEqual(clean([bar(t, 100, 109, 92, 100)]).cuts.length, 0);
  // the cut never goes inside the body: the neighbours' highs under the close
  ({ minutes } = clean([bar(t, 90, 90, 89, 90), bar(t + MIN, 90, 120, 90, 100), bar(t + 2 * MIN, 99, 99, 98, 99)]));
  assert.strictEqual(minutes[1].high, 100);
});

test("the 5 and 20 percent thresholds behave", () => {
  const t = 1568406960000, flat = (k) => bar(t + k * MIN, 100, 100, 100, 100);
  const seven = [flat(0), bar(t + MIN, 100, 107, 93, 100), flat(2)];
  const fifteen = [flat(0), bar(t + MIN, 100, 115, 85, 100), flat(2)];
  const twentyOne = [flat(0), bar(t + MIN, 100, 121, 100, 100), flat(2)];
  assert.strictEqual(clean(seven, 0.05).cuts.length, 1);
  assert.strictEqual(clean(seven).cuts.length, 0);
  assert.strictEqual(clean(seven, 0.2).cuts.length, 0);
  assert.strictEqual(clean(fifteen, 0.05).cuts.length, 1);
  assert.strictEqual(clean(fifteen).cuts.length, 1);
  assert.strictEqual(clean(fifteen, 0.2).cuts.length, 0);
  assert.strictEqual(clean(twentyOne, 0.2).cuts.length, 1);
  assert.strictEqual(clean(twentyOne, 0.2).cuts[0].low, null);
});

test("rebar rebuilds only the 5m candle that holds a cut minute", () => {
  const t0 = 1568406900000, M5 = 5 * MIN;
  const m1 = [];
  for (let i = 0; i < 10; i++) m1.push(bar(t0 + i * MIN, 100, 101, 99, 100));
  m1[7] = bar(t0 + 7 * MIN, 100, 150, 99, 100);
  const b5 = [bar(t0, 100, 101, 99, 100), bar(t0 + M5, 100, 150, 99, 100)];
  const { minutes, cuts } = clean(m1);
  const r = rebar(b5, M5, minutes, cuts);
  assert.strictEqual(r[0], b5[0]);
  assert.strictEqual(r[1].high, 101);
  assert.strictEqual(r[1].low, 99);
  assert.strictEqual(b5[1].high, 150, "the input is not changed");
  assert.strictEqual(rebar(b5, M5, m1, []), b5);
});

// s2.2b: the cut wired into the readers (rules.md 2026-10-27 03:15, rule 9). The 15m candles touches.js plays are rebuilt the
// same way, and a 15m candle rebuilt from the cut minutes equals the candle aggregated from them
test("rebar on the 15m candles equals the 15m candles of the cut minutes", () => {
  const E = require("../research/autopsy/09_concepts/02_common/events.js");
  const t0 = 1568406600000, M15 = 15 * MIN, m1 = [];
  for (let i = 0; i < 45; i++) m1.push(bar(t0 + i * MIN, 100 + (i % 3) * 0.1, 100.5 + (i % 3) * 0.1, 99.5, 100 + (i % 3) * 0.1));
  m1[20] = bar(t0 + 20 * MIN, 100.2, 140, 60, 100.1);
  const { minutes, cuts } = clean(m1, E.BAD_PRINT);
  assert.strictEqual(cuts.length, 1);
  assert.deepStrictEqual(rebar(E.aggregate(m1, M15), M15, minutes, cuts).map((b) => [b.time, b.high, b.low]), E.aggregate(minutes, M15).map((b) => [b.time, b.high, b.low]));
  assert.strictEqual(E.BAD_PRINT, 0.1, "the readers cut at the rules' 10 percent");
});
