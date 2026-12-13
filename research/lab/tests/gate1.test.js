// Gate 1's steps (research/lab/gate1.js, LAB.md board line 3.4), on hand-made rows: from every morning to the clean cases,
// thin and young out, the other labels counted and never a filter, the pace in clean days a week.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { stepsOf } = require("../gate1.js");

const row = (date, box, tags = []) => ({ coin: "BTC", date, part: "study", box, tags });

test("the steps: in the box, less thin, less young, and the days of each", () => {
  const rows = [
    row("2024-01-01", "london"), row("2024-01-01", "london", ["weekend"]), row("2024-01-02", "london", ["thin"]),
    row("2024-01-03", "london", ["young", "at the line"]), row("2024-01-04", "early"), row("2024-01-05", "inside"),
  ];
  const s = stepsOf(rows, "london", 2);
  assert.deepStrictEqual(s.steps.map((x) => [x.step, x.cases, x.days]), [
    ["every morning", 6, 5], ["in the box", 4, 3], ["less thin", 3, 2], ["less young: clean", 2, 1],
  ]);
  assert.deepStrictEqual(s.clean, { cases: 2, days: 1 });
  assert.strictEqual(s.labels.weekend, 1, "a label is counted among the clean cases");
  assert.strictEqual(s.labels["at the line"], 0, "a young case is not clean, so its label is not counted");
  assert.strictEqual(s.perWeek, 0.5);
});
