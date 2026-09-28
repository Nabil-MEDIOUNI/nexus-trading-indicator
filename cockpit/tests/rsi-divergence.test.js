// RSI divergence: the real definitions (regular and hidden), not the retired "RSI crosses 50" rule. findPivots is tested on a
// plain array (deterministic). rsiDivergenceSeries and divergenceAt take an injected opts.rsi for the four classification
// tests, so each is a hand-verified price and RSI pattern with no dependency on real RSI math; one closing test computes RSI
// for real from real bars, checking the wiring (market.js rsiSeries) runs end to end.
const test = require("node:test");
const assert = require("node:assert");
const D = require("../engine/rsi-divergence.js");
const E = require("../engine/market.js");

const bar = (h, l) => ({ open: (h + l) / 2, high: h, low: l, close: (h + l) / 2 });

test("findPivots: a local high or low needs pivotLen bars strictly beyond it on both sides", () => {
  const v = [1, 2, 3, 5, 3, 2, 1, 1, 2, 4, 2, 1];
  const p = D.findPivots(v, 2);
  assert.deepStrictEqual(p.map((x) => [x.i, x.kind, x.value]), [[3, "high", 5], [9, "high", 4]]);
  // the low at i=6/7 is a tie (two bars share the minimum): neither side is strictly higher than both, so it is not a pivot
});

test("findPivots: a null anywhere in the window (RSI's warm-up) disqualifies the candidate, never a free pass", () => {
  const v = [null, null, 5, 4, 1, 4, 5, null, null];
  const p = D.findPivots(v, 2);
  assert.deepStrictEqual(p.map((x) => x.i), [4]); // i=2 and i=6 sit right next to the null run: a real window on one side only is not a pivot
});

// A flat run of bars around a chosen index, then a pivot value, so findPivots(pivotLen) sees a clean local extreme with room
// on both sides. build(pivots) takes [{i, high, low}], all other bars flat at 50/49, long enough to hold pivotLen padding.
function build(n, points) {
  const bars = Array.from({ length: n }, () => bar(50, 49));
  for (const p of points) bars[p.i] = bar(p.high, p.low);
  return bars;
}

test("rsiDivergenceSeries: regular bullish (price lower low, RSI higher low) -> dir 1", () => {
  const bars = build(40, [{ i: 10, high: 51, low: 40 }, { i: 25, high: 51, low: 35 }]); // price: 40 then a LOWER low, 35
  const rsi = new Array(40).fill(50); rsi[10] = 20; rsi[25] = 30; // RSI: 20 then a HIGHER low, 30
  const out = D.rsiDivergenceSeries(bars, { pivotLen: 5, rsi });
  const hit = out.find((d) => d.i === 25);
  assert.ok(hit, "no divergence found at the second low");
  assert.strictEqual(hit.kind, "regular");
  assert.strictEqual(hit.dir, 1);
  assert.strictEqual(hit.priorI, 10);
  assert.strictEqual(hit.spacing, 15);
  assert.strictEqual(hit.spacingKind, "tight"); // 15 bars apart, exactly the default tightSpacing: at most counts as tight
});

test("rsiDivergenceSeries: regular bearish (price higher high, RSI lower high) -> dir -1", () => {
  const bars = build(40, [{ i: 10, high: 60, low: 49 }, { i: 25, high: 65, low: 49 }]); // price: 60 then a HIGHER high, 65
  const rsi = new Array(40).fill(50); rsi[10] = 80; rsi[25] = 70; // RSI: 80 then a LOWER high, 70
  const hit = D.rsiDivergenceSeries(bars, { pivotLen: 5, rsi }).find((d) => d.i === 25);
  assert.ok(hit);
  assert.strictEqual(hit.kind, "regular");
  assert.strictEqual(hit.dir, -1);
});

test("rsiDivergenceSeries: hidden bullish (price higher low, RSI lower low) -> dir 1, a continuation read", () => {
  const bars = build(40, [{ i: 10, high: 51, low: 35 }, { i: 25, high: 51, low: 40 }]); // price: 35 then a HIGHER low, 40
  const rsi = new Array(40).fill(50); rsi[10] = 30; rsi[25] = 20; // RSI: 30 then a LOWER low, 20
  const hit = D.rsiDivergenceSeries(bars, { pivotLen: 5, rsi }).find((d) => d.i === 25);
  assert.ok(hit);
  assert.strictEqual(hit.kind, "hidden");
  assert.strictEqual(hit.dir, 1);
});

test("rsiDivergenceSeries: hidden bearish (price lower high, RSI higher high) -> dir -1, a continuation read", () => {
  const bars = build(40, [{ i: 10, high: 65, low: 49 }, { i: 25, high: 60, low: 49 }]); // price: 65 then a LOWER high, 60
  const rsi = new Array(40).fill(50); rsi[10] = 70; rsi[25] = 80; // RSI: 70 then a HIGHER high, 80
  const hit = D.rsiDivergenceSeries(bars, { pivotLen: 5, rsi }).find((d) => d.i === 25);
  assert.ok(hit);
  assert.strictEqual(hit.kind, "hidden");
  assert.strictEqual(hit.dir, -1);
});

test("rsiDivergenceSeries: same direction in both price and RSI is never a divergence", () => {
  const bars = build(40, [{ i: 10, high: 51, low: 40 }, { i: 25, high: 51, low: 45 }]); // price: higher low, 40 -> 45
  const rsi = new Array(40).fill(50); rsi[10] = 20; rsi[25] = 25; // RSI: also higher, 20 -> 25 (agrees with price, no divergence)
  assert.strictEqual(D.rsiDivergenceSeries(bars, { pivotLen: 5, rsi }).some((d) => d.i === 25), false);
});

test("rsiDivergenceSeries: pivots further apart than maxSpacing are not compared", () => {
  const bars = build(80, [{ i: 10, high: 51, low: 40 }, { i: 70, high: 51, low: 35 }]);
  const rsi = new Array(80).fill(50); rsi[10] = 20; rsi[70] = 30;
  assert.strictEqual(D.rsiDivergenceSeries(bars, { pivotLen: 5, maxSpacing: 30, rsi }).some((d) => d.i === 70), false);
});

test("rsiDivergenceSeries: pivots within tightSpacing are reported tight, not wide", () => {
  const bars = build(40, [{ i: 10, high: 51, low: 40 }, { i: 20, high: 51, low: 35 }]);
  const rsi = new Array(40).fill(50); rsi[10] = 20; rsi[20] = 30;
  const hit = D.rsiDivergenceSeries(bars, { pivotLen: 5, tightSpacing: 15, rsi }).find((d) => d.i === 20);
  assert.strictEqual(hit.spacing, 10);
  assert.strictEqual(hit.spacingKind, "tight");
});

test("divergenceAt: only answers once the pivot's lookforward window has actually closed", () => {
  const full = build(40, [{ i: 10, high: 51, low: 40 }, { i: 25, high: 51, low: 35 }]);
  const rsi = new Array(40).fill(50); rsi[10] = 20; rsi[25] = 30;
  const opts = { pivotLen: 5, rsi };
  const short = full.slice(0, 27); // only 1 bar closed beyond i=25: pivotLen=5 needs 5, so its pivot is not confirmed yet
  assert.strictEqual(D.divergenceAt(short, 25, opts), null, "not enough bars yet to confirm the pivot at i=25");
  assert.ok(D.divergenceAt(full, 25, opts), "confirmed on the full series, 5 bars closed beyond it");
});

test("recentDivergence: a trigger a few bars after a confirmed pivot still reads it, once the trigger is not itself the pivot", () => {
  const bars = build(40, [{ i: 10, high: 51, low: 40 }, { i: 20, high: 51, low: 35 }]); // regular bullish at i=20, confirmed by i=25
  const rsi = new Array(40).fill(50); rsi[10] = 20; rsi[20] = 30;
  const opts = { pivotLen: 5, rsi };
  assert.strictEqual(D.recentDivergence(bars, 24, opts), null, "the pivot at i=20 is not confirmed yet at i=24 (needs 5 bars beyond it)");
  const hit = D.recentDivergence(bars, 27, opts);
  assert.ok(hit, "confirmed by i=25, still fresh two bars later at i=27");
  assert.strictEqual(hit.i, 20);
});

test("recentDivergence: older than freshWithin is no longer read as part of this move", () => {
  const bars = build(60, [{ i: 10, high: 51, low: 40 }, { i: 20, high: 51, low: 35 }]);
  const rsi = new Array(60).fill(50); rsi[10] = 20; rsi[20] = 30;
  const opts = { pivotLen: 5, rsi, freshWithin: 10 };
  assert.ok(D.recentDivergence(bars, 30, opts), "10 bars after the pivot, still within freshWithin");
  assert.strictEqual(D.recentDivergence(bars, 31, opts), null, "11 bars after the pivot, past freshWithin");
});

test("mostRecent: a precomputed series reused at many query points never looks ahead of what bar i could actually know", () => {
  const all = [{ i: 100, dir: 1 }, { i: 140, dir: -1 }];
  // i=142: the entry at i=140 sits at i<=142, but with pivotLen=5 it only confirms at bar 145 -- not yet known at 142.
  // The entry at i=100 (pivotLen already closed by bar 105) is the most recent one actually knowable at 142.
  assert.strictEqual(D.mostRecent(all, 142, 5, 60).i, 100);
  // i=146: bar 140's pivot has now confirmed (140+5=145 <= 146), so it is the most recent knowable entry.
  assert.strictEqual(D.mostRecent(all, 146, 5, 60).i, 140);
  assert.strictEqual(D.mostRecent(all, 50, 5, 60), null, "before either pivot even happened, nothing is known yet");
});

test("mostRecent agrees with recentDivergence on the same series (the cheap form is not a different answer)", () => {
  const bars = build(60, [{ i: 10, high: 51, low: 40 }, { i: 20, high: 51, low: 35 }]);
  const rsi = new Array(60).fill(50); rsi[10] = 20; rsi[20] = 30;
  const all = D.rsiDivergenceSeries(bars, { pivotLen: 5, rsi });
  for (const i of [15, 24, 25, 30, 45, 46]) {
    const a = D.recentDivergence(bars, i, { pivotLen: 5, rsi, freshWithin: 20 });
    const b = D.mostRecent(all, i, 5, 20);
    assert.strictEqual(a && a.i, b && b.i, `mismatch at i=${i}`);
  }
});

test("real RSI end to end: with no injected series it computes RSI itself (market.js rsiSeries) and never throws", () => {
  const bars = [];
  let p = 100;
  for (let i = 0; i < 120; i++) { p += Math.sin(i / 6) * 2 + (i % 7 === 0 ? -3 : 1); bars.push(bar(p + 1, p - 1)); }
  const rsi = E.rsiSeries(bars, 14);
  assert.ok(rsi.some((v) => v != null), "the real RSI wiring produced no values at all");
  const out = D.rsiDivergenceSeries(bars, { pivotLen: 5 });
  assert.ok(Array.isArray(out)); // an oscillating series is not asserted to contain any specific divergence, only to run cleanly
  for (const d of out) assert.ok(["regular", "hidden"].includes(d.kind) && (d.dir === 1 || d.dir === -1));
});
