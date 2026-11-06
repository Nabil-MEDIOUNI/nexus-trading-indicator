// The case file of idea 2 (research/ideas/idea-02/cases.js, docs/ideas/idea-02/rules.md 2026-11-06 15:17): the side that paid
// (1 Asia range first), the pullback and the level that held it, the move's end (0.5 range back) and the level it ended at,
// the hindsight trade, on made up candles.
//   node --test cockpit/tests/idea02-cases.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const CA = require("../research/ideas/idea-02/cases.js");

const MIN = 60000, T0 = Date.parse("2026-01-05T08:00:00Z");
const bars = (hl) => hl.map(([h, l], i) => ({ time: T0 + i * MIN, open: (h + l) / 2, high: h, low: l, close: (h + l) / 2 }));
const fill = (n, h, l) => Array.from({ length: n }, () => [h, l]);
// a high event at 100, Asia range 10 (low 90): beyond is up
const ev = { side: "high", level: 100, touchAt: T0, asia: { range: 10, high: 100, low: 90 }, london: { end: T0 + 180 * MIN } };

test("a continuation: back to 96.5 first (held by a level at 96.4), then 1 range beyond, the move ends at 116 (a level at 116.2)", () => {
  const m1 = bars([[100, 99], [99, 96.5], [104, 98], [110.5, 104], [116, 109], [115, 110.9], ...fill(1500, 111, 110.5)]);
  const levels = [["fvg15m", 96.4], ["pd", 116.2], ["sr1h", 80]];
  const a = CA.afterTouch(m1, [], ev, levels);
  assert.strictEqual(a.paid, "continuation");
  assert.strictEqual(a.pullback.depth, 0.35); // 3.5 inside the level, in ranges
  assert.strictEqual(a.pullback.heldBy, "fvg15m");
  assert.strictEqual(a.move.size, 1.6);
  assert.strictEqual(a.move.endedAt, "pd");
  assert.ok(a.move.closed); // 110.9 is 0.51 range back from 116
  // the hindsight trade: in at 96.5, the stop 0.05 range under the FVG (95.9), the target the previous day's level 116.2
  assert.strictEqual(a.hindsight.entry, 96.5);
  assert.strictEqual(Math.round(a.hindsight.stop * 100) / 100, 95.9);
  assert.strictEqual(a.hindsight.target, 116.2);
  assert.strictEqual(a.hindsight.R, Math.round(((116.2 - 96.5) / 0.6) * 1e4) / 1e4);
  assert.strictEqual(a.hindsight.entryInLondon, true);
});

test("a reversal pays when 1 range inside comes first, its pullback is the farthest price beyond before it", () => {
  const m1 = bars([[102, 99], [101, 95], [97, 89.5], ...fill(1500, 92, 91)]);
  const a = CA.afterTouch(m1, [], ev, []);
  assert.strictEqual(a.paid, "reversal");
  assert.strictEqual(a.pullback.depth, 0.2); // 102 is 0.2 range beyond, against a move down
  assert.strictEqual(a.pullback.heldBy, null);
  assert.strictEqual(Math.round(a.hindsight.stop * 100) / 100, 102.5); // beyond the extreme by 0.05 range
});

test("neither side in 24 hours is none, a silence before the decision unknown, both in one minute both", () => {
  assert.strictEqual(CA.afterTouch(bars(fill(1500, 101, 99)), [], ev, []).paid, "none");
  assert.strictEqual(CA.afterTouch(bars(fill(1500, 101, 99)), [[T0 + 30 * MIN, T0 + 40 * MIN]], ev, []).paid, "unknown");
  assert.strictEqual(CA.afterTouch(bars([[111, 89], ...fill(1500, 100, 99)]), [], ev, []).paid, "both");
});

test("a level holds the pullback only on its far side or on it, within 0.05 range", () => {
  assert.deepStrictEqual(CA.heldBy([["a", 96.0]], 96.3, 1, 10), ["a", 96.0]);
  assert.strictEqual(CA.heldBy([["a", 95.7]], 96.3, 1, 10), null); // 0.06 range away
  assert.strictEqual(CA.heldBy([["a", 96.5]], 96.3, 1, 10), null); // 0.02 range on the near side
});
