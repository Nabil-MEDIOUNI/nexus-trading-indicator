// The map counted (research/lab/map-count.js, LAB.md board line 3.2), on hand-made rows: the boxes add up, the plan's
// "stop and look" lines are named.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { main, boxesOf, splitsOf } = require("../map-count.js");

const COLUMNS = ["coin", "date", "part", "box", "side", "at", "tags", "range", "rangePct", "atLondonOpen", "closestEarly", "closestLondon", "closestLate", "weekend", "tick"];
const row = (coin, date, part, box, side = "high") => [coin, date, part, box, side, null, "", 1, 1, null, null, null, null, 0, 0.1];
const run = (rows) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "map-count-"));
  fs.writeFileSync(path.join(dir, "map.json"), JSON.stringify({ made: "test", lastDay: "2025-10-30", columns: COLUMNS, rows }));
  return main(["--map", path.join(dir, "map.json"), "--out", path.join(dir, "out.json")]);
};

test("the four boxes and the mornings apart add up to every morning, out of 100 of the four boxes", () => {
  const b = boxesOf([{ box: "early" }, { box: "early" }, { box: "london" }, { box: "inside" }, { box: "no box" }, { box: "unknown" }]);
  assert.strictEqual(b.mornings, 6);
  assert.strictEqual(b.inFourBoxes, 4);
  assert.strictEqual(b.boxes.early.per100, 50);
  assert.strictEqual(b.addsUp, true);
  assert.strictEqual(boxesOf([{ box: "early" }, { box: "sideways" }]).addsUp, false);
});

test("a setup's cases: its days, the markets of one morning, the biggest year and market", () => {
  const s = splitsOf([{ coin: "BTC", date: "2024-01-02", side: "high" }, { coin: "ETH", date: "2024-01-02", side: "low" }, { coin: "BTC", date: "2025-01-03", side: "high" }]);
  assert.strictEqual(s.days, 2);
  assert.strictEqual(s.marketsAMorning.most, 2);
  assert.deepStrictEqual(s.biggestYear, { name: "2024", count: 2, per100: 66.7 });
  assert.strictEqual(s.byWeekday.Tuesday, 2);
  assert.deepStrictEqual(s.bySide, { high: 2, low: 1 });
});

test("Study and Check of the four recent years differing by more than a fifth is a stop, and so is one market of more than a quarter", () => {
  const rows = [];
  for (let i = 0; i < 10; i++) rows.push(row(`C${i}`, "2024-03-05", "study", "london"));
  for (let i = 0; i < 7; i++) rows.push(row(`C${i}`, "2024-03-12", "check", "london"));
  const s = run(rows);
  assert.strictEqual(s.setups.london.recentStudyAgainstCheck.differBy, 42.9);
  assert.ok(s.stops.some((x) => x.startsWith("london: in the four recent years")));
  assert.ok(!s.stops.some((x) => x.includes("more than a quarter")));
  rows.push(row("C0", "2024-03-06", "study", "london"), row("C0", "2024-03-07", "study", "london"), row("C0", "2024-03-08", "study", "london")); // 4 of 13
  assert.ok(run(rows).stops.some((x) => x.startsWith("london, Study: C0")));
});
