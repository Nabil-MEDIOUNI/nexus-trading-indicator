// Idea 1's search racer takes a stop as the strict player does (docs/ideas/idea-01/rules.md, phase 2, 2026-11-08 09:35):
// a minute that opens beyond the stop fills it at that open, so the loss is larger than 1R. The racer first took every
// stop at -1R and favoured tight stops on the coins whose minutes jump.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { pathOf, resolve } = require("../research/ideas/idea-01/search.js");

const MIN = 60000;
const bars = (rows) => rows.map(([o, h, l], i) => ({ time: i * MIN, open: o, high: h, low: l }));

test("a stop gapped through fills at the minute's open", () => {
  const m1 = bars([[100, 100.5, 99.8], [98, 98.5, 97.5], [99, 103, 98]]);
  const P = pathOf(m1, [], 0, 0, 1);
  const o = resolve(P, 1, 100, 99, 102);
  assert.strictEqual(o.r, "l");
  assert.strictEqual(o.R, -2);
});

test("a stop touched inside the minute fills at the stop", () => {
  const m1 = bars([[100, 100.5, 99.8], [99.5, 99.6, 98.9], [99, 103, 98]]);
  const o = resolve(pathOf(m1, [], 0, 0, 1), 1, 100, 99, 102);
  assert.strictEqual(o.R, -1);
});

test("a short stopped by a gap up loses more than 1R", () => {
  const m1 = bars([[100, 100.2, 99.5], [101.5, 102, 101]]);
  const o = resolve(pathOf(m1, [], 0, 0, -1), -1, 100, 101, 98);
  assert.strictEqual(o.R, -1.5);
});

// phase 8 (rules.md 2026-11-08 14:13): the first level in front from 0.5R to 3R is the target, none when no level is there
test("the first level target takes the nearest level from 0.5R, under 1R included", () => {
  const { targetOf } = require("../research/ideas/idea-01/search.js");
  const levels = [{ price: 99 }, { price: 100.4 }, { price: 100.7 }, { price: 102 }];
  const t = targetOf("first level", 1, 100, 1, levels);
  assert.strictEqual(t.price, 100.7);
  assert.ok(Math.abs(t.r - 0.7) < 1e-9);
  assert.strictEqual(targetOf("first level", 1, 100, 1, [{ price: 104 }]), null);
  assert.strictEqual(targetOf("first level", -1, 100, 1, levels).price, 99);
});

// round 5: the trader's fib extension as the target, the order block's far edge as the stop
test("the fib extension target and the order block stop", () => {
  const { targetOf, stopOf } = require("../research/ideas/idea-01/search.js");
  const levels = [{ kind: "fib -0.236", price: 114.72 }, { kind: "OB far", price: 97 }];
  const t = targetOf("fib -0.236", 1, 100, 5, levels);
  assert.ok(Math.abs(t.r - 14.72 / 5) < 1e-9);
  assert.strictEqual(targetOf("fib -0.618", 1, 100, 5, levels), null);
  assert.ok(Math.abs(stopOf({ f: "ob" }, 1, 100, 90, levels, 2) - (97 - 0.15)) < 1e-9);
  assert.strictEqual(stopOf({ f: "ob" }, -1, 100, 110, levels, 2), null); // a short cannot stop below its entry
});

// round 6a: a stop beyond a named level behind the entry (the 1H swing point)
test("the stop beyond a named level", () => {
  const { stopOf } = require("../research/ideas/idea-01/search.js");
  const levels = [{ kind: "stop 1h swing", price: 90 }];
  assert.ok(Math.abs(stopOf({ f: "kind", kind: "stop 1h swing" }, 1, 100, 95, levels, 2) - 89.5) < 1e-9);
  assert.strictEqual(stopOf({ f: "kind", kind: "stop 4h swing" }, 1, 100, 95, levels, 2), null);
});

// round 7: a target on a named level of the moment, under 1R kept from 0.3R
test("the named level target", () => {
  const { targetOf } = require("../research/ideas/idea-01/search.js");
  const levels = [{ kind: "Asia mid", price: 95 }];
  assert.deepStrictEqual(targetOf("at Asia mid", -1, 100, 10, levels), { price: 95, r: 0.5 });
  assert.strictEqual(targetOf("at Asia mid", -1, 100, 20, levels), null);
  assert.strictEqual(targetOf("at London open", -1, 100, 10, levels), null);
});
