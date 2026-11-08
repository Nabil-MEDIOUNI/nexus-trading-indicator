// The sequence facts of idea 1's round 6b (research/ideas/idea-01/seqfacts.js): the research's rules read at a moment, from
// candles closed by it only.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const S = require("../research/ideas/idea-01/seqfacts.js");

test("New York midnight is 05:00 UTC in winter and 04:00 UTC in summer", () => {
  assert.strictEqual(new Date(S.nyMidnight("2026-01-15")).toISOString(), "2026-01-15T05:00:00.000Z");
  assert.strictEqual(new Date(S.nyMidnight("2026-07-15")).toISOString(), "2026-07-15T04:00:00.000Z");
});

test("the RSI range regime: bull when RSI held 40 and touched 80, read with or against the trade", () => {
  const bull = Array.from({ length: 60 }, (_, i) => (i === 55 ? 82 : 55));
  assert.strictEqual(S.regime(bull, 59, 1), "with");
  assert.strictEqual(S.regime(bull, 59, -1), "against");
  const none = Array.from({ length: 60 }, () => 50);
  assert.strictEqual(S.regime(none, 59, 1), "none");
});

const M5 = 300000;
const bar = (i, o, h, l, c, v) => ({ time: i * M5, open: o, high: h, low: l, close: c, volume: v });
function frames(b5) {
  return { "5m": { bars: b5, ms: M5, fvgs: [] }, "15m": { bars: [], ms: 3 * M5, fvgs: [] }, "1h": { bars: [], ms: 12 * M5, fvgs: [], rsi: [] }, "4h": { bars: [], ms: 48 * M5, fvgs: [], rsi: [] } };
}

test("a candle that closes after the moment is never read, even when a candle is missing", () => {
  // 30 quiet candles, the touch at candle 25, the sweep at 26, candle 28 missing, the moment at its close, candle 29 huge
  const b5 = [];
  for (let i = 0; i < 30; i++) if (i !== 28) b5.push(bar(i, 100, 101, 99, 100, 10));
  b5[26] = bar(26, 100, 106, 99.5, 100.2, 50); // a high sweep, closes back under the level 105
  b5[28] = bar(29, 100, 120, 80, 100, 9999);
  const p = { coin: "ETH", day: "2026-01-15", side: -1, path: "5m", touchAt: 25 * M5, closeAt: 29 * M5, extreme: 106 };
  const c = { side: "high", level: 105, dayBefore: {} };
  const f = S.factsOf(p, c, null, frames(b5));
  assert.strictEqual(f["trigger volume above the sweep's"], "no"); // candle 27 (volume 10), never candle 29
  assert.strictEqual(f["absorption at the sweep"], "yes");
});
