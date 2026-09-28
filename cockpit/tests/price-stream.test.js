// The candle that is open right now, built from ticks.
const test = require("node:test");
const assert = require("node:assert");
const { createSlots } = require("../tools/price-stream.js");

const M5 = 300000, T = Date.UTC(2026, 8, 26, 19, 35);

test("ticks build the open candle: open, high, low and the last price", () => {
  const s = createSlots();
  s.feed("BTC", 100, T + 1000); s.feed("BTC", 103, T + 60000); s.feed("BTC", 99, T + 120000); s.feed("BTC", 101, T + 200000);
  assert.deepStrictEqual(s.get("BTC", "m5"), { time: T, open: 100, high: 103, low: 99, close: 101 });
});

test("a tick in the next slot starts a new candle that opens at the last price of the one before", () => {
  const s = createSlots();
  s.feed("BTC", 100, T + 1000); s.feed("BTC", 102, T + 250000); s.feed("BTC", 104, T + M5 + 1000);
  assert.deepStrictEqual(s.get("BTC", "m5"), { time: T + M5, open: 102, high: 104, low: 102, close: 104 });
});

test("a real candle seeds the slot with its open, high and low so far, then ticks move it on", () => {
  const s = createSlots();
  s.seed("ETH", "m5", { time: T, open: 50, high: 55, low: 49, close: 52 });
  s.feed("ETH", 56, T + 100000); s.feed("ETH", 48, T + 150000);
  assert.deepStrictEqual(s.get("ETH", "m5"), { time: T, open: 50, high: 56, low: 48, close: 48 });
  assert.strictEqual(s.get("SOL", "m5"), null);
});

test("several timeframes at once", () => {
  const s = createSlots({ m5: M5, m15: 3 * M5 });
  s.feed("BTC", 100, T + 1000); s.feed("BTC", 105, T + M5 + 1000);
  assert.strictEqual(s.get("BTC", "m5").time, T + M5);
  assert.strictEqual(s.get("BTC", "m15").time, Math.floor(T / (3 * M5)) * 3 * M5);
  assert.strictEqual(s.get("BTC", "m15").high, 105);
});
