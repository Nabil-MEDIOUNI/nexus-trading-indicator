// The clocks of a morning, on a winter day, a summer day, the March and October weeks the US and Europe change clocks apart,
// and the night New York skips 02:00. Each box is checked in Berlin time and against the engine's own session clock.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const { clocksOf, berlin } = require("../clocks.js");
const { sessionOf } = require(path.join(__dirname, "..", "..", "..", "cockpit/engine/market.js"));

const MIN = 60000;
const span = (s) => `${berlin(s.from)}-${berlin(s.to)}`;

const CASES = [
  // date, the day, Asia, Early, London, Late, the late hour, the previous exchange day starts (Berlin), weekend
  ["2026-01-14", "winter", "02:00-06:00", "06:00-08:00", "08:00-11:00", "11:00-15:30", "14:30-15:30", "01:00", false],
  ["2026-07-15", "summer", "02:00-06:00", "06:00-08:00", "08:00-11:00", "11:00-15:30", "14:30-15:30", "02:00", false],
  ["2026-03-11", "March gap", "01:00-05:00", "05:00-07:00", "07:00-10:00", "10:00-14:30", "13:30-14:30", "01:00", false],
  ["2026-10-28", "October gap", "01:00-05:00", "05:00-07:00", "07:00-10:00", "10:00-14:30", "13:30-14:30", "01:00", false],
  ["2026-07-18", "a summer Saturday", "02:00-06:00", "06:00-08:00", "08:00-11:00", "11:00-15:30", "14:30-15:30", "02:00", true],
  // New York jumps from 02:00 to 03:00 this night: Asia keeps its winter hours, London starts at the jump
  ["2026-03-08", "New York skips 02:00", "02:00-06:00", "06:00-08:00", "08:00-10:00", "10:00-14:30", "13:30-14:30", "01:00", true],
];

for (const [date, what, asia, early, london, late, lateHour, prevFrom, weekend] of CASES) {
  test(`the clocks of ${date}, ${what}`, () => {
    const c = clocksOf(date);
    assert.strictEqual(span(c.asia), asia, "Asia");
    assert.strictEqual(span(c.early), early, "Early Sweep");
    assert.strictEqual(span(c.london), london, "London Sweep");
    assert.strictEqual(span(c.late), late, "Late Sweep");
    assert.strictEqual(span(c.lateHour), lateHour, "the late hour");
    assert.strictEqual(berlin(c.previousDay.from), prevFrom, "the previous exchange day");
    assert.strictEqual(c.previousDay.to - c.previousDay.from, 1440 * MIN);
    assert.strictEqual(new Date(c.previousDay.from).getUTCHours(), 0, "the exchange day starts at 00:00 UTC");
    assert.strictEqual(berlin(c.dayEnd), "00:00", "the day ends at 23:59 Berlin");
    assert.strictEqual(c.weekend, weekend);
    // the engine names the same minutes: the first and last minute of Asia and London, and the minutes just outside
    assert.strictEqual(sessionOf(c.asia.from), "Asia");
    assert.strictEqual(sessionOf(c.asia.to - MIN), "Asia");
    assert.strictEqual(sessionOf(c.asia.to), null);
    assert.strictEqual(sessionOf(c.london.from - MIN), null);
    assert.strictEqual(sessionOf(c.london.from), "London");
    assert.strictEqual(sessionOf(c.london.to - MIN), "London");
    assert.strictEqual(sessionOf(c.london.to), null);
    assert.strictEqual(sessionOf(c.nyOpen), "NYAM");
    assert.strictEqual(sessionOf(c.nyOpen - MIN), null);
  });
}

test("the boxes follow each other with no gap and no overlap", () => {
  for (const [date] of CASES) {
    const c = clocksOf(date);
    assert.strictEqual(c.asia.to, c.early.from);
    assert.strictEqual(c.early.to, c.london.from);
    assert.strictEqual(c.london.to, c.late.from);
    assert.strictEqual(c.late.to, c.nyOpen);
  }
});
