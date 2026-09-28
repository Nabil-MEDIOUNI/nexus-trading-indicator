// The one settlement contract (gross-r-5m/1): stop, target, same-candle collision, long-lived, gaps, coverage end, post-exit facts.
const test = require("node:test");
const assert = require("node:assert");
const ST = require("../engine/settlement.js");

const M5 = 300000, T0 = Date.UTC(2026, 0, 5, 14, 0);
const bar = (k, o, h, l, c) => ({ time: T0 + k * M5, open: o, high: h, low: l, close: c });
const long = { candidateId: "cand_x", dir: 1, entry: 100, stop: 99, target: 102, confirmedAt: T0 };

test("target touched first settles at planned R", () => {
  const r = ST.settle(long, [bar(0, 100, 100.5, 99.5, 100.2), bar(1, 100.2, 102.1, 100, 101)], Infinity);
  assert.equal(r.outcome, "target"); assert.equal(r.rMultiple, 2); assert.equal(r.resolvedAt, T0 + M5);
});
test("stop touched first settles at -1R", () => {
  const r = ST.settle(long, [bar(0, 100, 100.5, 98.9, 99)], Infinity);
  assert.equal(r.outcome, "stop"); assert.equal(r.rMultiple, -1);
});
test("a candle reaching both counts the stop and records the ambiguity", () => {
  const r = ST.settle(long, [bar(0, 100, 102.5, 98.5, 100)], Infinity);
  assert.equal(r.outcome, "stop"); assert.equal(r.dataQuality.sameBarAmbiguous, true);
});
test("candles that open before the confirmation never count", () => {
  const r = ST.settle(long, [{ time: T0 - M5, open: 100, high: 105, low: 90, close: 100 }, bar(0, 100, 100.4, 99.6, 100)], Infinity);
  assert.equal(r.outcome, "unresolved"); assert.equal(r.censoringReason, "coverage-ended");
});
test("a long-lived observation with no time exit settles days later", () => {
  const bars = []; for (let k = 0; k < 3000; k++) bars.push(bar(k, 100, 100.8, 99.3, 100));
  bars.push(bar(3000, 100, 102.2, 99.5, 102));
  const r = ST.settle(long, bars, Infinity);
  assert.equal(r.outcome, "target"); assert.equal(r.resolvedAt, T0 + 3000 * M5);
});
test("a gap makes the outcome unresolved and a later settlement is possible", () => {
  const withGap = [bar(0, 100, 100.4, 99.6, 100), bar(2, 100, 102.5, 99.8, 102)];
  assert.equal(ST.settle(long, withGap, Infinity).censoringReason, "gap");
  const filled = [bar(0, 100, 100.4, 99.6, 100), bar(1, 100, 100.3, 99.7, 100), bar(2, 100, 102.5, 99.8, 102)];
  assert.equal(ST.settle(long, filled, Infinity).outcome, "target");
});
test("the forming candle is ignored (closedUntil)", () => {
  const r = ST.settle(long, [bar(0, 100, 100.4, 99.6, 100), bar(1, 100, 103, 100, 102)], T0 + 2 * M5 - 1);
  assert.equal(r.outcome, "unresolved");
});
test("short plans mirror", () => {
  const short = { candidateId: "c", dir: -1, entry: 100, stop: 101, target: 97, confirmedAt: T0 };
  assert.equal(ST.settle(short, [bar(0, 100, 100.2, 96.9, 97)], Infinity).outcome, "target");
  assert.equal(ST.settle(short, [bar(0, 100, 101.1, 99, 100)], Infinity).outcome, "stop");
});
test("post-exit facts record the path without changing the outcome", () => {
  const bars = [bar(0, 100, 100.2, 98.9, 99), bar(1, 99, 100.5, 98.8, 100), bar(2, 100, 102.3, 99.9, 102)];
  const out = ST.settle(long, bars, Infinity);
  const f = ST.postExitFacts(long, out, bars, Infinity);
  assert.equal(out.outcome, "stop");
  assert.equal(f.levelsReachedAfterExit.target, true);
  assert.equal(f.censored, true);
  assert.ok(!("verdict" in f));
  assert.equal(out.rMultiple, -1);
});
