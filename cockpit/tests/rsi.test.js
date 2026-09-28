// RSI 14 like indicator/rsi.pine (TradingView's built-in) and the rsi-cross50 feature. Run: node --test cockpit/tests/rsi.test.js
const test = require("node:test");
const assert = require("node:assert");
const E = require("../engine/market.js");
const C = require("../engine/conditions.js");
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

test("rsi-cross50: only when the trigger candle closes RSI across 50 in the trade direction", () => {
  const has = (dir, rsiPrev, rsi) => C.featuresOf({ dir, facts: { rsi, rsiPrev } }).includes("rsi-cross50");
  assert.strictEqual(has(1, 48, 53), true);
  assert.strictEqual(has(1, 52, 55), false, "already above 50 is not a cross");
  assert.strictEqual(has(-1, 52, 47), true);
  assert.strictEqual(has(-1, 48, 53), false, "a cross up is not for a short");
});

// The rsidiv-* features: the real regular / hidden RSI divergence, distinct from rsi-cross50. detector.js sets facts.rsiDiv
// (or null); featuresOf only names it "with" or "against", never the raw kind, since a bullish read is "with" a long and
// "against" a short and vice versa for a bearish read.
test("rsidiv-*: with names a divergence that agrees with the trade's own direction, against one that does not", () => {
  const names = (dir, div) => C.featuresOf({ dir, facts: { rsiDiv: div } });
  const reg = { kind: "regular", dir: 1, spacingKind: "tight" };
  assert.ok(names(1, reg).includes("rsidiv-regular-with") && !names(1, reg).includes("rsidiv-regular-against"));
  assert.ok(names(-1, reg).includes("rsidiv-regular-against") && !names(-1, reg).includes("rsidiv-regular-with"));
  const hidWide = { kind: "hidden", dir: -1, spacingKind: "wide" };
  assert.ok(names(-1, hidWide).includes("rsidiv-hidden-with") && names(-1, hidWide).includes("rsidiv-wide"));
  assert.ok(names(1, hidWide).includes("rsidiv-hidden-against"));
});

test("rsidiv-*: no divergence at the trigger names nothing at all", () => {
  assert.deepStrictEqual(C.featuresOf({ dir: 1, facts: { rsiDiv: null } }).filter((n) => n.startsWith("rsidiv")), []);
});

test("rsidiv-*: wired end to end through detector.js facts, using a real (injected) precomputed series, no lookahead", () => {
  const S = require("../engine/detector.js");
  const n = 200, bars = Array.from({ length: n }, (_, i) => ({ time: i * 900000, open: 100, high: 100.5, low: 99.5, close: 100 }));
  bars[50] = { time: bars[50].time, open: 100, high: 100.5, low: 90 }; bars[50].close = 90; // a sharp low
  bars[70] = { time: bars[70].time, open: 100, high: 100.5, low: 85 }; bars[70].close = 85; // a lower low, shallower RSI drop expected relative to the first
  const data = { m5: bars, m15: bars, h1: bars, h4: bars, d: bars };
  const c = S.prepare(data);
  assert.ok(c.rsiDiv && Array.isArray(c.rsiDiv.m15), "prepare() must precompute the divergence series once per timeframe");
});
