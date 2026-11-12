// The common market data (cockpit/tools/build-base.js): every fact column equals the engine's own output and is known at the
// candle's close (cutting later candles away never changes it), and the after_* columns read exactly the day and a half
// after the close. On the TradingView capture of BTCUSD 15m (fixtures/tv-wickless), no history.
// Run: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const B = require("../tools/build-base.js");
const M = require("../engine/market.js");
const WK = require("../engine/wickless.js");

const M15 = 15 * 60000;
const cap = require(path.join(__dirname, "fixtures", "tv-wickless", "tv-btcusd-15.json"));
const bars = cap.bars.map(([time, open, high, low, close], i) => ({ time, open, high, low, close, volume: 1 + (i % 7), trades: 10 + (i % 5) }));
const FACTS = ["t", "known_at", "o", "h", "l", "c", "v", "trades", "atr", "rvol", "swing_bias", "ema_state", "rsi", "wick", "session"];
const facts = (r) => Object.fromEntries(FACTS.map((k) => [k, r[k]]));

test("the facts are the engine's own", () => {
  const rows = B.rowsFor(bars, M15), wk = WK.wicklessMarks(bars), sw = Array.from(M.swingStructureSeries(bars, 10), (x) => (x ? x.bias : 0)), rsi = M.rsiSeries(bars, 14);
  rows.forEach((r, i) => {
    assert.equal(r.wick, wk[i].up ? 1 : wk[i].down ? -1 : 0);
    assert.equal(r.swing_bias, sw[i] || 0);
    assert.equal(r.rsi, Number.isFinite(rsi[i]) ? rsi[i] : null);
    assert.equal(r.known_at, bars[i].time + M15);
  });
  assert.ok(rows.some((r) => r.wick === 1) && rows.some((r) => r.wick === -1));
});

test("no fact changes when the candles after a close are cut away", () => {
  const full = B.rowsFor(bars, M15);
  for (const cut of [40, 120, 200, 298]) {
    const part = B.rowsFor(bars.slice(0, cut), M15);
    part.forEach((r, i) => assert.deepEqual(facts(r), facts(full[i]), `cut ${cut}, candle ${i}`));
  }
});

test("the after columns read exactly the day and a half after the close", () => {
  const rows = B.rowsFor(bars, M15), i = 20, close = bars[i].close, a = rows[i].atr;
  const win = bars.filter((b) => b.time > bars[i].time && b.time + M15 <= bars[i].time + M15 + B.AFTER);
  assert.equal(rows[i].after_candles, win.length);
  assert.equal(win.length, 144); // 36 hours of 15m candles
  assert.ok(Math.abs(rows[i].after_up_atr - (Math.max(...win.map((b) => b.high)) - close) / a) < 1e-9);
  assert.ok(Math.abs(rows[i].after_down_atr - (close - Math.min(...win.map((b) => b.low))) / a) < 1e-9);
  assert.equal(rows[rows.length - 1].after_candles, 0); // the last candle has no after yet
  assert.equal(rows[rows.length - 1].after_up_atr, null);
});

test("the 1m quality by day", () => {
  const D = 86400000, m1 = [
    { time: 0, open: 1, high: 1, low: 1, close: 1, trades: 0 },
    { time: 60000, open: 1, high: 2, low: 1, close: 2, trades: 3 },
    { time: D, open: 2, high: 2, low: 2, close: 2, trades: 1 },
  ];
  assert.deepEqual(B.qualityFor(m1), [{ day: 0, m1: 2, flat: 1, no_trade: 1, trades: 3 }, { day: D, m1: 1, flat: 1, no_trade: 0, trades: 1 }]);
});
