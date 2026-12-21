// The external swing (Justin Bennett) and the bias it gives: a swing low is external once a candle's body closes above the
// high before it (TJR's break of structure, never a wick), and only when the pullback to it took at least one internal low
// of the leg that made that high. Made up candles, no network, no history.
//   node --test cockpit/tests/external-swing.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const X = require("../engine/external-swing.js");
const M = require("../engine/market.js");

const H4 = 4 * 3600000, T0 = Date.UTC(2026, 0, 5);
// candles from [open, high, low, close] rows, one every 4 hours
const mk = (rows) => rows.map(([o, h, l, c], i) => ({ time: T0 + i * H4, open: o, high: h, low: l, close: c }));
// candles from a path of closes: each candle opens at the last close, its wicks a little past its body
const path = (closes) => mk(closes.map((c, i) => { const o = i ? closes[i - 1] : c; return [o, Math.max(o, c) * 1.002, Math.min(o, c) * 0.998, c]; }));

// a leg up from 99 to 110 with two internal lows (101.2 at candle 3, 103.6 at candle 6), the high 110 at candle 9, a pullback
// to 103.0 (candle 13) that runs under the internal low 103.6, then a body close above 110 at candle 17
const LEG = [
  [100, 101, 99, 100.5], [100.5, 102, 100, 101.8], [101.8, 103, 101.5, 102.8], [102.8, 102.9, 101.2, 101.5],
  [101.5, 104, 101.4, 103.8], [103.8, 105, 103.7, 104.8], [104.8, 104.9, 103.6, 104], [104, 106.5, 104.2, 106.3],
  [106.3, 108, 106, 107.8], [107.8, 110, 107.5, 109.8], [109.8, 109.9, 108, 108.2],
];
const UP = LEG.concat([
  [108.2, 108.4, 106, 106.3], [106.3, 106.5, 104.5, 104.7], [104.7, 105, 103, 103.3], [103.3, 105.5, 103.2, 105.3],
  [105.3, 107.5, 105, 107.3], [107.3, 109.5, 107, 109.3], [109.3, 111, 109, 110.8], [110.8, 112, 110.5, 111.8],
]);
// the same leg, but the pullback stops at 104.0, above both internal lows: it takes nothing, then a close above 110
const SHALLOW = LEG.concat([
  [108.2, 108.4, 106, 106.3], [106.3, 106.5, 104, 104.4], [104.4, 106, 104.2, 105.8], [105.8, 108, 105.5, 107.8],
  [107.8, 110.8, 107.5, 110.6],
]);

test("an external low: the pullback took an internal low, then a body close broke the high before it", () => {
  const bars = mk(UP);
  const s = X.externalStructure(bars);
  const low = s.swings.find((w) => w.side === "low" && w.breakLevel === 110);
  assert.ok(low, "the break of 110 is seen");
  assert.deepStrictEqual([low.external, low.price, low.at, low.tookInternal], [true, 103, bars[13].time, 1]);
  assert.strictEqual(low.breakAt, bars[17].time); // 110.8 is the first close above 110
  assert.strictEqual(low.knownAt, bars[17].time + H4);
  // on the way down the pullback closed under the internal low 103.6: the high 110 was confirmed external then, as it took
  // both internal highs of its leg (103 and 105), and the bias turned down until the close above 110
  const high = s.swings.find((w) => w.side === "high" && w.breakLevel === 103.6);
  assert.deepStrictEqual([high.external, high.price, high.at, high.tookInternal, high.breakAt], [true, 110, bars[9].time, 2, bars[13].time]);
  assert.deepStrictEqual([s[12].bias, s[13].bias, s[16].bias, s[17].bias], [0, -1, -1, 1]);
  assert.deepStrictEqual([X.biasLabel(s[13].bias), X.biasLabel(s[17].bias), X.biasLabel(0)], ["down", "up", null]);
});

test("a pullback that took no internal low leaves the low internal, and the bias does not come from it", () => {
  const s = X.externalStructure(mk(SHALLOW));
  const low = s.swings.find((w) => w.side === "low" && w.breakLevel === 110);
  assert.ok(low, "the break of 110 is seen");
  assert.deepStrictEqual([low.external, low.tookInternal, low.price], [false, 0, 104]);
  assert.strictEqual(s[15].bias, 0);
});

test("a wick past the high is no break: only a body close is", () => {
  const rows = UP.slice(0, 15).concat([[109, 111, 108.5, 110], [110, 111, 108.5, 109], [109, 111, 108.5, 110], [110, 111, 108.5, 110]]);
  const s = X.externalStructure(mk(rows));
  assert.ok(!s.swings.some((w) => w.breakLevel === 110), "a wick broke nothing");
  assert.strictEqual(s[rows.length - 1].bias, -1);
});

test("the bias turns down when a body closes under the external low, and a label is read at a time", () => {
  const rows = UP.concat([[111.8, 112, 109, 109.5], [109.5, 109.8, 106, 106.5], [106.5, 107, 103.5, 103.8], [103.8, 104, 102.5, 102.9]]);
  const bars = mk(rows);
  const s = X.externalStructure(bars);
  assert.strictEqual(s[21].bias, 1);
  assert.strictEqual(s[22].bias, -1); // 102.9 closes under the external low 103.0
  assert.deepStrictEqual([s[22].event.kind, s[22].event.price], ["external-break", 103]);
  // a close at the line is not under it
  const atLine = X.externalStructure(mk(rows.slice(0, 22).concat([[103.8, 104, 102.5, 103]])));
  assert.strictEqual(atLine[22].bias, 1);
  // at a time: the last candle closed by then
  assert.strictEqual(X.biasAt(s, bars, H4, bars[22].time + H4), "down");
  assert.strictEqual(X.biasAt(s, bars, H4, bars[22].time + H4 - 1), "up");
  assert.strictEqual(X.biasAt(s, bars, H4, T0), null);
});

test("pivot points are the same pivots the internal structure breaks", () => {
  const bars = mk(UP.concat(SHALLOW, UP));
  const piv = M.pivotPoints(bars, 1);
  const s = M.internalStructureSeries(bars, 1);
  for (const e of s.filter((x) => x && x.event)) {
    const p = piv.find((q) => q.idx === e.pivotIdx && q.side === (e.dir === 1 ? "high" : "low"));
    assert.ok(p, "every broken pivot is a pivot point");
    assert.strictEqual(p.price, e.level);
  }
});

test("no lookahead: the bias and every swing known at a candle's close never change when later candles arrive", () => {
  let a = 5;
  const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  const closes = [100];
  for (let i = 1; i < 1500; i++) closes.push(closes[i - 1] * (1 + (rnd() - 0.5) * 0.03));
  const bars = path(closes);
  for (const len of [1, 2, 3]) {
    const full = X.externalStructure(bars, { len });
    assert.ok(full.swings.filter((w) => w.external).length > 10, "the walk holds external swings");
    for (const cut of [50, 400, 777, 1200]) {
      const part = X.externalStructure(bars.slice(0, cut), { len });
      assert.deepStrictEqual(Array.from(part), Array.from(full).slice(0, cut), `len ${len} cut ${cut}`);
      assert.deepStrictEqual(part.swings, full.swings.filter((w) => w.breakIdx < cut), `swings len ${len} cut ${cut}`);
    }
  }
});
