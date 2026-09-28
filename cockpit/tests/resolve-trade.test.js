const test = require("node:test");
const assert = require("node:assert");
const { resolveTrade } = require("../engine/trade-state.js");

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

test("outcome: a touch inside the forming candle counts at once, nobody waits for the close", () => {
  const r = resolveTrade(long, [bar(1, 100, 102, 100, 101)], T0 + MS5 + 1000);
  assert.strictEqual(r.outcome, "win");
  assert.strictEqual(r.resolvedTime, T0 + MS5);
});

test("outcome: a candle that opens after now is ignored (clock skew or a bad feed never settles a trade early)", () => {
  assert.strictEqual(resolveTrade(long, [bar(3, 100, 102, 100, 101)], T0 + 2 * MS5), null);
});

test("outcome: a live price at or beyond a level after the entry closes the trade, before any candle shows it", () => {
  const quiet = [bar(1, 100, 100.4, 99.6, 100)];
  const r = resolveTrade(long, quiet, T0 + MS5 + 90000, { price: 98.99, time: T0 + MS5 + 80000 });
  assert.strictEqual(r.outcome, "loss");
  assert.strictEqual(r.exitPrice, 99);
  assert.strictEqual(r.resolvedTime, T0 + MS5); // the open of the 5m candle the price traded in
  assert.strictEqual(resolveTrade(long, quiet, T0 + MS5 + 90000, { price: 101.5, time: T0 + MS5 + 80000 }).outcome, "win");
  assert.strictEqual(resolveTrade(long, quiet, T0 + MS5 + 90000, { price: 100.2, time: T0 + MS5 + 80000 }), null);
});

test("outcome: a live price from before the entry never counts", () => {
  assert.strictEqual(resolveTrade(long, [], T0 + MS5 + 1000, { price: 98, time: T0 + MS5 - 1000 }), null);
});

test("outcome: nothing hit keeps the trade open", () => {
  assert.strictEqual(resolveTrade(long, [bar(1, 100, 100.5, 99.5, 100.2)], now), null);
});

test("outcome: no day end, no overnight cut: a trade still running after 16:00 New York settles on the next touch", () => {
  const next = Date.UTC(2026, 8, 21, 3, 0); // 23:00 New York the same evening, 05:00 Berlin the next day
  const r = resolveTrade(long, [bar(1, 100, 100.5, 99.5, 100.2), { time: next, open: 100, high: 101.6, low: 100, close: 101.5 }], next + MS5);
  assert.strictEqual(r.exit, "target");
  assert.strictEqual(r.resolvedTime, next);
  assert.strictEqual(r.exitPrice, 101.5);
});

test("outcome: a trade entered after 16:00 New York settles like any other (it used to stay open forever)", () => {
  const late = Date.UTC(2026, 8, 21, 20, 0), trade = { ...long, entryAt: late };
  const r = resolveTrade(trade, [{ time: late, open: 100, high: 100.2, low: 98.9, close: 99 }], late + MS5);
  assert.strictEqual(r.exit, "stop");
});
