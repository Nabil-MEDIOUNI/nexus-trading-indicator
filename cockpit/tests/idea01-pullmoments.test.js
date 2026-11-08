// The pullback entries of idea 1's round 5 (research/ideas/idea-01/pullmoments.js): the trader's fib drawn from the extreme
// behind the move (1) to the furthest price of the trade's way by the moment's close (0), limits at 0.5 to 0.79 that sit
// between the extreme and the close, the extensions -0.236 and -0.618 as targets.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { pullbacks } = require("../research/ideas/idea-01/pullmoments.js");

const M5 = 300000;
const bar = (i, o, h, l, c) => ({ time: i * M5, open: o, high: h, low: l, close: c, volume: 1 });

test("a long reversal: the fib from the sweep low to the leg high, entries below the close", () => {
  const bars = [bar(0, 100, 101, 95, 96), bar(1, 96, 97, 90, 92), bar(2, 92, 105, 92, 104), bar(3, 104, 110, 103, 108), bar(4, 108, 112, 107, 111)];
  const p = { coin: "X", day: "2024-01-01", side: 1, path: "5m", touchAt: 0, closeAt: 4 * M5, extreme: 90, line: 101, levels: [] };
  const out = pullbacks(p, bars, M5, [], []);
  const by = Object.fromEntries(out.map((x) => [x.path, x]));
  assert.strictEqual(by["5m fib 0.5"].line, 100);
  assert.ok(Math.abs(by["5m fib 0.618"].line - (110 - 0.618 * 20)) < 1e-9);
  assert.strictEqual(by["5m fib 0.5"].legEnd, 110); // the candle closing at the moment's close is the last one read, never the next
  const ext = by["5m fib 0.5"].levels.find((l) => l.kind === "fib -0.236");
  assert.ok(Math.abs(ext.price - (110 + 0.236 * 20)) < 1e-9);
});

test("a short continuation: the fib from the far side high down to the push low", () => {
  const bars = [bar(0, 100, 105, 99, 100), bar(1, 100, 101, 94, 95), bar(2, 95, 96, 85, 86)];
  const p = { coin: "X", day: "2024-01-01", side: -1, path: "first close", touchAt: 0, closeAt: 3 * M5, extreme: 105, line: 99, levels: [] };
  const out = pullbacks(p, bars, M5, [], []);
  assert.strictEqual(out.find((x) => x.path === "first close fib 0.5").line, 95);
  assert.ok(out.every((x) => x.line > 86 && x.line < 105));
});

test("no entry when the moment's candle is not in the list", () => {
  const bars = [bar(0, 100, 101, 95, 96)];
  assert.deepStrictEqual(pullbacks({ side: 1, touchAt: 0, closeAt: 9 * M5, extreme: 95, levels: [] }, bars, M5, [], []), []);
});
