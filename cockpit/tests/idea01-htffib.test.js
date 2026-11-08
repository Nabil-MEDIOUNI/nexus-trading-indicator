// The trader's fib in its place in idea 1's round 6a (research/ideas/idea-01/htffib.js, rules.md 2026-11-08 16:15): on 1H
// and 4H the internal leg (the last pivot high and low known by the moment, the indicator's pivots), its fib 0 at the trade's
// far end, the stop behind the extreme. A pivot is known only once the candles after it closed.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const H = require("../research/ideas/idea-01/htffib.js");

const HOUR = 3600000;
const bars = (rows) => rows.map(([h, l], i) => ({ time: i * HOUR, high: h, low: l }));

test("internal pivots with the indicator's length 1, an equal high on the right is no pivot", () => {
  const b = bars([[10, 8], [12, 9], [11, 7], [11, 8], [13, 10]]);
  const p = H.internalPivots(b, HOUR, 1);
  assert.deepStrictEqual(p.map((x) => `${x.kind} ${x.price} ${x.known / HOUR}`), ["high 12 3", "low 7 4"]);
});

test("the leg at a moment uses only pivots known by then", () => {
  const piv = [{ kind: "low", price: 100, idx: 1, known: 3 }, { kind: "high", price: 200, idx: 5, known: 7 }, { kind: "low", price: 150, idx: 8, known: 10 }];
  assert.strictEqual(H.internalLegAt(piv, 6), null); // no high known yet
  assert.deepStrictEqual(H.internalLegAt(piv, 7), { from: 100, to: 200, up: true });
  assert.deepStrictEqual(H.internalLegAt(piv, 10), { from: 200, to: 150, up: false });
});

test("a long sweep at 130 in the 1H internal up leg 100 to 200: the 0.618 to 0.79 zone, targets from the leg's high", () => {
  const r = H.readMoment({ side: 1, extreme: 130, levels: [{ kind: "PDL", price: 120 }] }, { "1h internal": { from: 100, to: 200, up: true } });
  assert.deepStrictEqual(r.facts["1h internal"], { depth: "0.618 to 0.79", way: "with", discount: "yes" });
  const k = Object.fromEntries(r.levels.map((l) => [l.kind, l.price]));
  assert.strictEqual(k["fib 1h 0"], 200);
  assert.ok(Math.abs(k["fib 1h -0.618"] - 261.8) < 1e-9);
  assert.strictEqual(k["stop 1h internal"], 100);
  assert.strictEqual(k["stop PD"], 120);
});

test("a short sweep beyond the leg's high has no stop behind it and sits beyond 1", () => {
  const r = H.readMoment({ side: -1, extreme: 210, levels: [] }, { "4h internal": { from: 100, to: 200, up: true } });
  assert.strictEqual(r.facts["4h internal"].depth, "beyond 1");
  assert.strictEqual(r.facts["4h internal"].way, "against");
  assert.ok(!r.levels.some((l) => l.kind === "stop 4h internal"));
});

// round 23 (rules.md 2026-11-08 19:55): the 5m and 15m swing as the stop and the target
test("the 15m swing gives a stop behind the sweep and its far point as a target", () => {
  const r = H.readMoment({ side: 1, extreme: 105, levels: [] }, { "15m swing": { from: 100, to: 120, up: true } });
  const k = Object.fromEntries(r.levels.map((l) => [l.kind, l.price]));
  assert.strictEqual(k["stop 15m swing"], 100);
  assert.strictEqual(k["fib 15m swing 0"], 120);
  const past = H.readMoment({ side: 1, extreme: 99, levels: [] }, { "15m swing": { from: 100, to: 120, up: true } });
  assert.ok(!past.levels.some((l) => l.kind === "stop 15m swing"));
});
