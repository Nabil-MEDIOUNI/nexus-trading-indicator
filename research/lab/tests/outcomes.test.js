// What price did after a touch (research/lab/outcomes.js), on hand-made minutes: Asia 100 to 110, the high taken at 110.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const O = require("../outcomes.js");

const MIN = 60000;
const bar = (i, low, high, close, open = close) => ({ time: i * MIN, open, high, low, close });
const path = (bars, side = "high", line = 110) => O.orient(bars, side, line, 10);

test("the touch minute came from inside: its low before the touch is never read as back inside", () => {
  const p = path([bar(0, 106, 110, 109.8), bar(1, 109.5, 113, 112.5)]);
  assert.deepStrictEqual(O.race(p, 0.25, 0.25), { first: "on", t: MIN });
});

test("the touch minute that reached a quarter beyond went on first", () => {
  assert.strictEqual(O.race(path([bar(0, 106, 112.6, 112)]), 0.25, 0.25).first, "on");
});

test("the touch minute that reached beyond and closed a quarter back inside: order unknown", () => {
  assert.strictEqual(O.race(path([bar(0, 106, 112.6, 107)]), 0.25, 0.25).first, "unknown");
});

test("the touch minute that closed a quarter back inside came back first", () => {
  assert.deepStrictEqual(O.race(path([bar(0, 106, 110.4, 107.4)]), 0.25, 0.25), { first: "back", t: 0 });
});

test("a later minute that reaches both distances: order unknown, never the stop's side", () => {
  assert.strictEqual(O.race(path([bar(0, 108, 110.2, 109.9), bar(1, 107, 113, 110)]), 0.25, 0.25).first, "unknown");
});

test("back inside a quarter first, then on: back", () => {
  const p = path([bar(0, 108, 110.2, 109.9), bar(1, 107.4, 110, 108), bar(2, 108, 113, 112)]);
  assert.deepStrictEqual(O.race(p, 0.25, 0.25), { first: "back", t: MIN });
});

test("neither when no distance is reached", () => {
  assert.strictEqual(O.race(path([bar(0, 108, 110.2, 109.9), bar(1, 109, 111, 110)]), 0.25, 0.25).first, "neither");
});

test("the low side is the mirror: a low taken at 100 that falls on is on", () => {
  const bars = [bar(0, 100, 104, 100.2), bar(1, 97, 100.5, 97.4)];
  assert.strictEqual(O.race(O.orient(bars, "low", 100, 10), 0.25, 0.25).first, "on");
  assert.deepStrictEqual(O.reach(O.orient(bars, "low", 100, 10)), { beyond: 0.3, inside: 0.05 });
});

test("a race is known at a horizon once its minute has closed", () => {
  const r = { first: "on", t: 30 * MIN };
  assert.strictEqual(O.firstAt(r, 30 * MIN), "neither");
  assert.strictEqual(O.firstAt(r, 31 * MIN), "on");
});

test("the reach reads the touch minute's close only, and stops at the horizon", () => {
  const p = path([bar(0, 104, 110.5, 109), bar(1, 108, 111, 110), bar(2, 100, 120, 110)]);
  const r = O.reach(p, 2 * MIN);
  assert.ok(Math.abs(r.beyond - 0.1) < 1e-9 && Math.abs(r.inside - 0.2) < 1e-9, JSON.stringify(r));
});

test("before the end: how far beyond a case went before it came back, and how far inside before it went on", () => {
  const back = path([bar(0, 108, 111, 110.5), bar(1, 109, 112, 111), bar(2, 107, 110, 107.2)]);
  const rb = O.race(back, 0.25, 0.25);
  assert.strictEqual(rb.first, "back");
  assert.ok(Math.abs(O.beforeEnd(back, rb) - 0.2) < 1e-9);
  const on = path([bar(0, 108, 110.1, 109.6), bar(1, 108.5, 110, 109), bar(2, 109, 113, 112.6)]);
  const ro = O.race(on, 0.25, 0.25);
  assert.strictEqual(ro.first, "on");
  assert.ok(Math.abs(O.beforeEnd(on, ro) - 0.15) < 1e-9);
});

test("a moment that is no touch reads its first minute whole", () => {
  const p = path([bar(0, 107, 110.2, 109.9), bar(1, 109, 113, 112)]);
  assert.strictEqual(O.race(p, 0.25, 0.25).first, "on");
  assert.deepStrictEqual(O.race(p, 0.25, 0.25, false), { first: "back", t: 0 });
});
