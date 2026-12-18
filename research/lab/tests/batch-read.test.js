// The read of a blind batch (research/lab/batch-read.js) on hand-made minutes, each answer worked out by hand first.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { levelsAt, play, sideOf } = require("../batch-read.js");

const MIN = 60000, T0 = Date.UTC(2024, 0, 10, 0, 0); // a Wednesday, 00:00 UTC
const bar = (m, h, l) => ({ time: T0 + m * MIN, open: l, high: h, low: l, close: h });

test("play: filled when a minute trades the entry, then the first of the stop and the target, never a later minute", () => {
  const bars = [bar(0, 101, 100.5), bar(1, 100.2, 99.8), bar(2, 100.4, 99.2), bar(3, 102.1, 100), bar(4, 103, 98)];
  // a long at 100, stop 99, target 102: filled in minute 1, minute 2 goes 0.8 against, minute 3 reaches the target
  const p = play(bars, { side: "long", entry: 100, stop: 99, target: 102, time: T0 }, T0 + 10 * MIN);
  assert.equal(p.result, "target");
  assert.equal(p.r, 2);
  assert.equal(p.filled, T0 + MIN);
  assert.equal(p.end, T0 + 3 * MIN);
  assert.ok(Math.abs(p.mae - 0.8) < 1e-9);
  // a short at 100, stop 100.5, target 98: minutes 1 and 2 stay under the stop, minute 3 reaches it
  const s = play(bars, { side: "short", entry: 100, stop: 100.5, target: 98, time: T0 }, T0 + 10 * MIN);
  assert.equal(s.result, "stop");
  assert.equal(s.end, T0 + 3 * MIN);
  // the same short with a target at 99.5: minute 2 reaches it first, a quarter of the risk of 2
  assert.equal(play(bars, { side: "short", entry: 100, stop: 102, target: 99.5, time: T0 }, T0 + 10 * MIN).r, 0.25);
});

test("play: a minute that reaches the stop and the target is said as both, never guessed, and no fill is no trade", () => {
  const bars = [bar(0, 100.1, 99.9), bar(1, 103, 98)];
  assert.equal(play(bars, { side: "long", entry: 100, stop: 99, target: 102, time: T0 }, T0 + 5 * MIN).result, "both");
  assert.equal(play(bars, { side: "long", entry: 90, stop: 89, target: 92, time: T0 }, T0 + 5 * MIN).result, "not filled");
  assert.equal(play(bars, { side: "long", entry: 100, stop: 101, target: 102, time: T0 }, T0 + 5 * MIN).result, "bad");
});

test("levelsAt: the previous day, 4H candle and week from closed time only, the Asia lines and the sweep's extreme", () => {
  const t = T0 + 9 * 3600000; // 09:00 UTC: the previous 4H candle is 04:00 to 08:00
  const bars = [
    { time: T0 - 3 * 3600000, high: 120, low: 110 }, // the day before
    { time: T0 - 3 * 86400000, high: 130, low: 90 }, // the week before (Sunday 7 January)
    { time: T0 + 2 * 3600000, high: 108, low: 104 }, // Asia
    { time: T0 + 5 * 3600000, high: 107, low: 103 }, // the 4H candle before
    { time: T0 + 8.5 * 3600000, high: 106, low: 101 }, // after the touch, before t
    { time: T0 + 9.5 * 3600000, high: 200, low: 1 }, // after t: never read
  ].map((x) => ({ ...x, open: x.low, close: x.high }));
  const lv = levelsAt(bars, { t, asiaFrom: T0 + 3600000, asiaTo: T0 + 4 * 3600000, touchAt: T0 + 8 * 3600000, side: "low" });
  const by = Object.fromEntries(lv.list.map((l) => [l.name, l.price]));
  assert.deepEqual(by, { "Asia high": 108, "Asia low": 104, PDH: 120, PDL: 110, P4HH: 107, P4HL: 103, PWH: 130, PWL: 90, "the sweep's low": 101 });
  assert.equal(lv.asiaRange, 4);
});

test("sideOf: the table turned to the trade", () => {
  assert.equal(sideOf("up", "long"), "with");
  assert.equal(sideOf("down", "long"), "against");
  assert.equal(sideOf("down", "short"), "with");
  assert.equal(sideOf("mixed", "short"), "mixed");
});
