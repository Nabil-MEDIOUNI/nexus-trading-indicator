const test = require("node:test");
const assert = require("node:assert");
const { resolveTrade, dayEndUtc } = require("../outcome.js");

const MS5 = 300000;
const T0 = Date.UTC(2026, 8, 20, 8, 0); // 10:00 Berlin, well before 16:00 New York
const bar = (i, o, h, l, c) => ({ time: T0 + i * MS5, open: o, high: h, low: l, close: c });
const long = { dir: 1, entry: 100, stop: 99, target: 101.5, entryTime: T0 };
const short = { dir: -1, entry: 100, stop: 101, target: 98.5, entryTime: T0 };
const now = T0 + 3600000;

test("outcome: a target touch after the entry is a win at the planned reward minus fees", () => {
  const r = resolveTrade(long, [bar(0, 100, 100, 100, 100), bar(1, 100, 100.4, 99.8, 100.2), bar(2, 100.2, 101.6, 100, 101.5)], now);
  assert.strictEqual(r.outcome, "win");
  assert.strictEqual(r.resolvedTime, T0 + 2 * MS5);
  assert.ok(r.rMultiple > 1.3 && r.rMultiple < 1.5);
});

test("outcome: a stop touch is a loss of about minus one R", () => {
  const r = resolveTrade(short, [bar(1, 100, 101.2, 99.9, 100.5)], now);
  assert.strictEqual(r.outcome, "loss");
  assert.ok(r.rMultiple < -1 && r.rMultiple > -1.2);
});

test("outcome: one candle touching both counts the stop first", () => {
  assert.strictEqual(resolveTrade(long, [bar(1, 100, 102, 98.5, 100)], now).outcome, "loss");
});

test("outcome: the entry candle and older candles are ignored", () => {
  assert.strictEqual(resolveTrade(long, [bar(-3, 100, 102, 98, 100), bar(0, 100, 102, 98, 100)], now), null);
});

test("outcome: a candle that has not closed yet is ignored", () => {
  assert.strictEqual(resolveTrade(long, [bar(1, 100, 102, 100, 101)], T0 + MS5 + 1000), null);
});

test("outcome: nothing hit and the day is still running keeps the trade open", () => {
  assert.strictEqual(resolveTrade(long, [bar(1, 100, 100.5, 99.5, 100.2)], now), null);
});

test("outcome: nothing hit by 16:00 New York closes at the last close with fractional R", () => {
  const end = dayEndUtc(T0), b = { time: end - MS5, open: 100, high: 100.4, low: 99.6, close: 100.5 };
  const r = resolveTrade(long, [bar(1, 100, 100.5, 99.5, 100.2), b], end + 1000);
  assert.strictEqual(r.exit, "day end");
  assert.strictEqual(r.outcome, "win");
  assert.ok(r.rMultiple > 0 && r.rMultiple < 0.5);
});

test("outcome: candles after the day end never settle the trade", () => {
  const end = dayEndUtc(T0);
  assert.strictEqual(resolveTrade(long, [{ time: end + MS5, open: 100, high: 105, low: 100, close: 104 }], end + 3600000), null);
});
