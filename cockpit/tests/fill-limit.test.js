// The research limit order (settlement rule limit-fill/1): when it fills, when it is cancelled, and the conservative same-candle rules.
const test = require("node:test");
const assert = require("node:assert");
const ST = require("../engine/settlement.js");
const SP = require("../engine/specs.js");

const M5 = 300000;
const bar = (i, low, high) => ({ time: i * M5, low, high, open: low, close: high });
const plan = (o) => Object.assign({ dir: 1, level: 98.5, stop: 97, cancelPrice: 110, confirmedAt: 0, expiryMs: 3600000 }, o);

test("a long limit fills on the first candle that trades down to the level", () => {
  const r = ST.fillLimit(plan(), [bar(0, 99, 101), bar(1, 98.4, 100.5), bar(2, 99, 103)], Infinity);
  assert.deepStrictEqual(r, { filled: true, fillBar: M5, stoppedOnFillBar: false });
});

test("a candle that fills the order and reaches the stop counts as filled and stopped", () => {
  const r = ST.fillLimit(plan(), [bar(0, 96.5, 101)], Infinity);
  assert.strictEqual(r.filled, true);
  assert.strictEqual(r.stoppedOnFillBar, true);
});

test("the order is cancelled when price reaches the first target without a fill, and when it expires", () => {
  assert.strictEqual(ST.fillLimit(plan({ cancelPrice: 102 }), [bar(0, 99, 101), bar(1, 99.5, 102.5)], Infinity).reason, "ran-away");
  assert.strictEqual(ST.fillLimit(plan({ expiryMs: 2 * M5 }), [bar(0, 99, 101), bar(1, 99, 101), bar(2, 98, 101)], Infinity).reason, "expired");
});

test("a missing candle or the end of the data never invents a fill", () => {
  assert.strictEqual(ST.fillLimit(plan(), [bar(0, 99, 101), bar(2, 98, 101)], Infinity).reason, "gap");
  assert.strictEqual(ST.fillLimit(plan(), [bar(0, 99, 101)], M5).reason, "coverage-ended" );
});

test("a short limit mirrors the long one", () => {
  const r = ST.fillLimit(plan({ dir: -1, level: 101.5, stop: 103, cancelPrice: 90 }), [bar(0, 99, 101), bar(1, 100, 101.6)], Infinity);
  assert.deepStrictEqual(r, { filled: true, fillBar: M5, stoppedOnFillBar: false });
});

test("retraceEvent moves the entry back along the break leg and leaves an event without a fraction alone", () => {
  const ev = { dir: 1, entry: 110, stopRefs: { "break-leg-extreme": { price: 100 } } };
  assert.strictEqual(SP.retraceEvent({ entryRule: {} }, ev), ev);
  const r = SP.retraceEvent({ entryRule: { retraceFraction: 0.5 } }, ev);
  assert.strictEqual(r.entry, 105);
  assert.strictEqual(r.triggerEntry, 110);
  assert.strictEqual(SP.retraceEvent({ entryRule: { retraceFraction: 0.5 } }, { dir: -1, entry: 90, stopRefs: { "break-leg-extreme": { price: 100 } } }).entry, 95);
});
