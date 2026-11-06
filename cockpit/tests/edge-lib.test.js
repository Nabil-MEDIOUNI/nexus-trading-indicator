// The edge program's shared library (D142, research/edge/lib/edge-lib.js): a trade played by the trading rules on given candles.
// Run: node --test cockpit/tests/edge-lib.test.js
const test = require("node:test");
const assert = require("node:assert");
const L = require("../research/edge/lib/edge-lib.js");

const MIN = 60000, M5 = 5 * MIN;
const flat = (t0, n, p) => Array.from({ length: n }, (_, i) => ({ time: t0 + i * M5, open: p, high: p, low: p, close: p, volume: 1 }));
const noMinutes = () => [];

test("the first of stop or target ends the trade, with its R", () => {
  const b5 = flat(0, 50, 100);
  b5[3] = { time: 3 * M5, open: 100, high: 101.6, low: 100, close: 101.5, volume: 1 };
  const o = L.playOn({ b5, m1: noMinutes }, 1, M5, 100, 99, 101.5);
  assert.deepStrictEqual([o.exit, o.R, o.exitAt], ["target", 1.5, 3 * M5]);
  b5[3] = { time: 3 * M5, open: 100, high: 100, low: 98.9, close: 99, volume: 1 };
  const s = L.playOn({ b5, m1: noMinutes }, 1, M5, 100, 99, 101.5);
  assert.deepStrictEqual([s.exit, s.R], ["stop", -1]);
});

test("a candle reaching both is read by its minutes, and counts the stop when the minutes cannot say", () => {
  const b5 = flat(0, 50, 100);
  b5[2] = { time: 2 * M5, open: 100, high: 101.6, low: 98.9, close: 100, volume: 1 };
  const targetFirst = (a) => (a === 2 * M5 ? [{ time: a, high: 101.6, low: 100, close: 101 }, { time: a + MIN, high: 101, low: 98.9, close: 99 }] : []);
  const stopFirst = (a) => (a === 2 * M5 ? [{ time: a, high: 100, low: 98.9, close: 99 }, { time: a + MIN, high: 101.6, low: 99, close: 101 }] : []);
  assert.strictEqual(L.playOn({ b5, m1: targetFirst }, 1, M5, 100, 99, 101.5).exit, "target");
  assert.strictEqual(L.playOn({ b5, m1: stopFirst }, 1, M5, 100, 99, 101.5).exit, "stop");
  assert.strictEqual(L.playOn({ b5, m1: noMinutes }, 1, M5, 100, 99, 101.5).exit, "stop"); // the Journal's rule
});

test("no time exit: a trade that reaches neither stays open, however long (D160, the trading rules)", () => {
  const b5 = flat(0, 1000, 100);
  for (let i = 300; i < 1000; i++) b5[i] = { ...b5[i], close: 100.5 };
  assert.strictEqual(L.playOn({ b5, m1: noMinutes }, 1, M5, 100, 99, 103), null); // 83 hours, still running
  b5.push({ time: 1000 * M5, open: 100.5, high: 103.2, low: 100.4, close: 101 }); // a wick reaches the target
  const o = L.playOn({ b5, m1: noMinutes }, 1, M5, 100, 99, 103);
  assert.strictEqual(o.exit, "target");
  assert.ok(o.hours > 80, `${o.hours} hours`);
});

test("R only (CLAUDE.md, FULL_RUN_PROMPT.md section 11): no fee or slippage in any research result", () => {
  assert.strictEqual(L.feeR(100, 99), 0);
  assert.strictEqual(L.feeR(100, 99.7), 0);
  const m = L.measure([{ R: 1.5, time: 1 }, { R: -1, time: 2, feeR: 0.3 }]);
  assert.strictEqual(m.avgRnet, m.avgR, "a fee carried on a trade is never taken off");
  assert.ok(!/fee/i.test(L.fmt(m)));
});

test("the measures: win rate, the longest losing run, the deepest fall", () => {
  const m = L.measure([{ R: 1.5, time: 1 }, { R: -1, time: 2 }, { R: -1, time: 3 }, { R: -1, time: 4 }, { R: 2, time: 5 }]);
  assert.deepStrictEqual([m.n, m.win, m.longestLosing, m.maxDrawdownR], [5, 0.4, 3, 3]);
  assert.ok(Math.abs(m.avgR - 0.1) < 1e-9);
});
