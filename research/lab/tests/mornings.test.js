// The lab's reading of a morning: the clock from Intl, and "taken" read two ways (LAB.md Step 1, board line 1.4).
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { zoneInstant, firstTake } = require("../mornings.js");

const MIN = 60000;

test("the clock: Asia 02:00 to 06:00 and London 08:00 Berlin on a winter day", () => {
  assert.equal(new Date(zoneInstant("2026-12-09", 20, 0, "America/New_York")).toISOString(), "2026-12-10T01:00:00.000Z");
  assert.equal(new Date(zoneInstant("2026-12-10", 2, 0, "America/New_York")).toISOString(), "2026-12-10T07:00:00.000Z");
});

test("the clock: in the weeks the US and Europe change apart, London opens at 07:00 Berlin", () => {
  // 2026-03-10: New York on summer time, Berlin not yet
  assert.equal(new Date(zoneInstant("2026-03-10", 2, 0, "America/New_York")).toISOString(), "2026-03-10T06:00:00.000Z");
});

test("the clock: 02:00 New York does not exist on 8 March 2026, London starts at the first minute after the skip", () => {
  assert.equal(new Date(zoneInstant("2026-03-08", 2, 0, "America/New_York")).toISOString(), "2026-03-08T07:00:00.000Z");
});

// Asia 100 to 110 (LAB.md, the hand-made cases)
const bars = (highs) => highs.map((h, i) => ({ time: i * MIN, high: h, low: 105 }));

test("case A: a high exactly at 110 is taken at the price, and not beyond it", () => {
  const b = bars([108, 110, 109]);
  assert.equal(firstTake(b, 0, 110, "high", "at"), MIN);
  assert.equal(firstTake(b, 0, 110, "high", "beyond"), null);
});

test("case F: a high of 110.1 is taken both ways, on the same minute", () => {
  const b = bars([108, 110.1, 109]);
  assert.equal(firstTake(b, 0, 110, "high", "at"), MIN);
  assert.equal(firstTake(b, 0, 110, "high", "beyond"), MIN);
});

test("a take after the end of the window is not read", () => {
  const b = bars([108, 109, 111]);
  assert.equal(firstTake(b, 0, 110, "high", "at", 2 * MIN), null);
  assert.equal(firstTake(b, 0, 110, "high", "at"), 2 * MIN);
});
