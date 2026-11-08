// The higher timeframe swing of idea 1's round 6a (research/ideas/idea-01/htffib.js, rules.md 2026-11-08 16:12): the
// trader's fib on the leg of the last two swing points, 0 at the trade's far end, its stop behind the extreme.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const H = require("../research/ideas/idea-01/htffib.js");

const leg = (a, b) => [{ price: a }, { price: b }];
const st = (tf, a, b) => ({ [tf]: { swing: { last: leg(a, b) } } });

test("a long sweep deep in the 1H up leg is in the 0.618 to 0.79 zone, in discount, with the leg", () => {
  const r = H.readMoment({ side: 1, extreme: 130, levels: [] }, st("1h", 100, 200));
  assert.deepStrictEqual(r.facts["1h"], { depth: "0.618 to 0.79", way: "with", discount: "yes" });
  const k = Object.fromEntries(r.levels.map((l) => [l.kind, l.price]));
  assert.strictEqual(k["fib 1h 0"], 200);
  assert.ok(Math.abs(k["fib 1h -0.236"] - 223.6) < 1e-9);
  assert.strictEqual(k["stop 1h swing"], 100);
});

test("a short: the fib's 0 is the leg's low, the stop the leg's high above the extreme", () => {
  const r = H.readMoment({ side: -1, extreme: 190, levels: [{ kind: "PDH", price: 195 }] }, st("4h", 200, 100));
  assert.strictEqual(r.facts["4h"].way, "with");
  assert.strictEqual(r.facts["4h"].depth, "0.79 to 1");
  const k = Object.fromEntries(r.levels.map((l) => [l.kind, l.price]));
  assert.ok(Math.abs(k["fib 4h -0.618"] - 38.2) < 1e-9);
  assert.strictEqual(k["stop 4h swing"], 200);
  assert.strictEqual(k["stop PD"], 195);
});

test("no swing stop when the sweep already went past the swing point", () => {
  const r = H.readMoment({ side: 1, extreme: 95, levels: [] }, st("1h", 100, 200));
  assert.strictEqual(r.facts["1h"].depth, "beyond 1");
  assert.ok(!r.levels.some((l) => l.kind === "stop 1h swing"));
});
