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
