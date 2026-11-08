// The hand-built categories of idea 1's round 10 (research/ideas/idea-01/handcat.js, rules.md 2026-11-08 17:09): the
// search reads the history's rows (.t) and the minutes (.time) alike, and the worst move before a target is read only up to
// the minute the target trades. The first run found no trade at all: the search read .time on rows that carry .t.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const H = require("../research/ideas/idea-01/handcat.js");
const { pathOf } = require("../research/ideas/idea-01/search.js");

test("the search finds the history's 15m rows by their .t", () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({ t: i * 900000, h: 101, l: 99, c: 100 }));
  assert.strictEqual(H.at(rows, 10 * 900000), 10);
  assert.ok(H.atrAt(rows, 20 * 900000) > 0);
});

test("the worst move before the target, never after it", () => {
  const m1 = [[100, 100.5, 99.5], [99.6, 99.8, 98], [99, 103, 98.5], [102, 102, 90]].map(([o, h, l], i) => ({ time: i * 60000, open: o, high: h, low: l }));
  const P = pathOf(m1, [], 0, 0, 1);
  assert.strictEqual(H.adverseBefore(P, 1, 100, 102.5), 2); // the low of 98 before the high of 103, not the 90 after
  assert.strictEqual(H.adverseBefore(P, 1, 100, 110), null);
});
