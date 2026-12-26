// The exact edges of the passed concepts: a rule broken by a hair has to be noticed (the critic, 26 December 2026: seven of twelve were not).
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { read, kind } = require("../concepts.js"), L = require("../levels.js"), DAY = 86400000, MIN = 60000, T0 = Date.UTC(2001, 0, 8);

const k = (...x) => kind([0, ...x]);
const past = (...x) => read({ concept: "candles", tf: "1d", moment: T0 + 3 * DAY, bars: { "1d": [[T0, 10, 12, 8, 11], [T0 + DAY, 10, 12, 8, 11], [T0 + 2 * DAY, ...x]] } }).past;
test("exactly half is enough for the body and for each wick", () => assert.deepEqual([k(0, 4, 0, 2), k(1, 4, 0, 2), k(3, 4, 0, 2)], ["strength", "shift down", "shift up"]));
test("a hair under half is indecision", () => assert.deepEqual([k(1.01, 4, 0, 2.01), k(2.99, 4, 0, 1.99)], ["indecision", "indecision"]));
test("the price of the candle before is not past it", () => assert.deepEqual([past(10, 12, 8, 11), past(10, 13, 8, 12), past(10, 12, 7, 8), past(10, 13, 9, 12.01)], ["inside", "wick over", "wick under", "closed over"]));
test("a close exactly on a level came back", () => assert.deepEqual(["high", "low"].map((side) => L.met({ side, p: 10 }, { high: 11, low: 8, close: 10 })), ["wick", "wick"]));

// a Tuesday at 13:05 UTC, no session open. The 4H before it and Monday share one high, 12. Their lows are 9 and 8
const at = T0 + DAY + 13 * 60 * MIN, bar = (time, open, high, low, close) => ({ time, open, high, low, close, volume: 0 });
const day = (close) => L.read({ tf: "5m", moment: at + 5 * MIN, bars: {
  "5m": Array.from({ length: 13 }, (_, i) => bar(at + (i - 12) * 5 * MIN, 10, 10.5, 9.8, i === 12 ? close : 10)),
  "4h": Array.from({ length: 9 }, (_, i) => bar(T0 + i * 240 * MIN, 10, 12, i < 8 ? 8 : 9, 10)), "1h": [], "1d": [bar(T0, 10, 12, 8, 10)], "1w": [],
} });
test("two levels at one price: both names, and the price holds until the first of them ends", () => {
  assert.deepEqual(day(10).over, { p: 12, names: ["P4HH", "PDH"], until: T0 + DAY + 16 * 60 * MIN });
  assert.deepEqual(day(8.5).under, { p: 8, names: ["PDL"], until: T0 + 2 * DAY });
});
test("a level exactly at the close is neither over nor under price", () => {
  assert.equal(day(12).over, null); assert.equal(day(9).under.p, 8); assert.equal(day(8).under, null);
});
