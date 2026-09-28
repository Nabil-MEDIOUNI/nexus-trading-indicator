// RSI 14 like indicator/rsi.pine (TradingView's built-in). Run: node --test cockpit/tests/rsi.test.js
const test = require("node:test");
const assert = require("node:assert");
const E = require("../engine/market.js");
const bars = (closes) => closes.map((close, i) => ({ time: i * 60000, open: close, high: close, low: close, close }));

test("rsi: empty until 14 changes exist, 100 when nothing fell, 0 when nothing rose", () => {
  const up = E.rsiSeries(bars(Array.from({ length: 20 }, (_, i) => 100 + i)));
  assert.strictEqual(up[13], null);
  assert.strictEqual(up[14], 100);
  assert.strictEqual(E.rsiSeries(bars(Array.from({ length: 20 }, (_, i) => 100 - i)))[19], 0);
});

test("rsi: Wilder's smoothing, seeded with the simple average of the first 14 changes", () => {
  // 14 changes of +1 and -1 alternating: average gain 0.5, average loss 0.5, RSI 50; then +2: gain (0.5*13+2)/14, loss 0.5*13/14
  const closes = [100]; for (let i = 0; i < 14; i++) closes.push(closes[closes.length - 1] + (i % 2 ? -1 : 1)); closes.push(closes[closes.length - 1] + 2);
  const r = E.rsiSeries(bars(closes));
  assert.ok(Math.abs(r[14] - 50) < 1e-9);
  const g = (0.5 * 13 + 2) / 14, l = (0.5 * 13) / 14;
  assert.ok(Math.abs(r[15] - (100 - 100 / (1 + g / l))) < 1e-9);
});

