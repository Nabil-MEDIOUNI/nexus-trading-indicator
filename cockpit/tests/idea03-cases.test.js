// Idea 3's case map keeps every price whole (docs/ideas/idea-03/rules.md, phase 2 round 0, 2026-11-08): the map rounded
// prices to 4 decimals, which moved the stop off the real sweep extreme and the levels off their real price on every coin
// under 1 (ALGO 5 November 2026: the P4HL at 0.09881 was written 0.0988).
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { levelMap } = require("../research/ideas/idea-03/cases.js");

test("the level map keeps a price under 1 to its last digit", () => {
  const ev = { at: { near: {} }, asia: { high: 0.10014, low: 0.09881, start: 0 }, side: "high", touchAt: 0 };
  const led = { touch: () => null };
  const levels = levelMap(ev, {}, 0.09963, 0.0992, 0.00015, true, led, 1);
  const low = levels.find((l) => l.kind === "Asia low");
  assert.ok(low, "the Asia low is in the map");
  assert.strictEqual(low.price, 0.09881);
  assert.strictEqual(levels.find((l) => l.kind === "London open").price, 0.09963);
});
