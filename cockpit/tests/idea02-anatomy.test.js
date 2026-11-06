// The anatomy of idea 2's trade (research/ideas/idea-02/anatomy.js, docs/ideas/idea-02/rules.md 2026-11-06 12:53): the path
// after an entry as its new highs and new lows, cut by a silence, and the structures at the touch as prices on each side.
//   node --test cockpit/tests/idea02-anatomy.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const A = require("../research/ideas/idea-02/anatomy.js");

const MIN = 60000, T0 = Date.parse("2026-01-05T08:00:00Z");
const bars = (hl) => hl.map(([o, h, l], i) => ({ time: T0 + i * MIN, open: o, high: h, low: l, close: o }));

test("the path holds the entry's open, every new high and every new low with its minute", () => {
  const m1 = bars([[100, 101, 99], [100, 102, 99.5], [101, 101.5, 98], [100, 103, 98]]);
  const p = A.pathFrom(m1, [], T0);
  assert.strictEqual(p.price, 100);
  assert.deepStrictEqual(p.up, [[0, 101], [1, 102], [3, 103]]);
  assert.deepStrictEqual(p.down, [[0, 99], [2, 98]]);
  assert.strictEqual(p.cut, "candles end");
});

test("a silence of the exchange ends the path", () => {
  const m1 = bars(Array.from({ length: 30 }, () => [100, 101, 99]));
  const p = A.pathFrom(m1, [[T0 + 10 * MIN, T0 + 12 * MIN]], T0);
  assert.strictEqual(p.cut, "silence");
  assert.strictEqual(p.end, 9);
});

test("the structures: a level's kinds as prices beyond and inside, the nearest swing on each side", () => {
  const ev = { side: "high", level: 100, at: { levels: { kinds: { fvg1h: { nextBeyondPct: 1, nextInsidePct: 2 }, pd: { nextBeyondPct: null, nextInsidePct: 0.5 } } } } };
  const sig = { swings: { touch: { high5: 100.4, low5: 99.2, high15: 101, low15: 98 } } };
  const s = A.structures(ev, sig);
  assert.strictEqual(s.beyond.fvg1h, 101);
  assert.strictEqual(s.inside.fvg1h, 98);
  assert.strictEqual(s.inside.pd, 99.5);
  assert.strictEqual(s.beyond.swing5, 100.4);
  assert.strictEqual(s.inside.swing5, 99.2);
  assert.strictEqual(s.beyond.swing15, 101);
  const low = A.structures(Object.assign({}, ev, { side: "low" }), sig); // at a low, beyond is down
  assert.strictEqual(low.beyond.fvg1h, 99);
  assert.strictEqual(low.inside.swing5, 100.4);
});
