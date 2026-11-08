// The reclaim of idea 1's round 7 (research/ideas/idea-01/reclaim.js, rules.md 2026-11-08 16:34): the first 5m candle from
// the touch that closes back inside the Asia range, with the sweep's extreme up to that candle only.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { reclaimOf } = require("../research/ideas/idea-01/reclaim.js");

const M5 = 300000;
const bar = (i, h, l, c) => ({ time: i * M5, open: c, high: h, low: l, close: c, volume: 1 });

test("a high sweep: the first close back under the level, the extreme up to it and never after", () => {
  const b5 = [bar(0, 99, 98, 99), bar(1, 101.5, 99, 101), bar(2, 102, 100.5, 101.2), bar(3, 101, 99, 99.5), bar(4, 110, 99, 100)];
  const r = reclaimOf({ side: "high", level: 100, touchAt: 1 * M5, londonEnd: 10 * M5 }, b5);
  assert.strictEqual(r.side, -1);
  assert.strictEqual(r.closeAt, 4 * M5);
  assert.strictEqual(r.extreme, 102);
});

test("no reclaim when London closes first", () => {
  const b5 = [bar(0, 99, 98, 99), bar(1, 101.5, 99, 101), bar(2, 102, 100.5, 101.2), bar(3, 101, 99, 99.5)];
  assert.strictEqual(reclaimOf({ side: "high", level: 100, touchAt: 1 * M5, londonEnd: 3 * M5 }, b5), null);
});
