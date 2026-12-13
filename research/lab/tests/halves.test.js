// The two halves of the Study days (research/lab/halves.js): every Study date in one half, the halves even, both
// halves on every weekday and in every season, a date of another part in none, and the same answer each time.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const SPLIT = require(path.join(__dirname, "..", "..", "..", "cockpit/tools/history-split.js"));
const { halfOf } = require("../halves.js");

const DAY = 86400000;
const split = SPLIT.load();
const dates = [];
for (let t = Date.parse(split.from); t < Date.parse(split.exam.from); t += DAY) dates.push(new Date(t).toISOString().slice(0, 10));

test("every Study date is in one half, and a date of another part in none", () => {
  const { clocksOf } = require("../clocks.js");
  for (const d of dates) {
    const part = SPLIT.partOf(clocksOf(d).asia.to, split), h = halfOf(d, split);
    if (part === "study") assert.ok(h === "facts" || h === "practice", d);
    else assert.strictEqual(h, null, d);
  }
});

test("the halves are even, on every weekday and in every season", () => {
  const n = { facts: 0, practice: 0 }, byDay = {}, bySeason = {};
  for (const d of dates) {
    const h = halfOf(d, split);
    if (!h) continue;
    n[h]++;
    const wd = new Date(d + "T12:00:00Z").getUTCDay(), q = Math.floor((Number(d.slice(5, 7)) - 1) / 3);
    (byDay[wd] = byDay[wd] || { facts: 0, practice: 0 })[h]++;
    (bySeason[q] = bySeason[q] || { facts: 0, practice: 0 })[h]++;
  }
  assert.ok(Math.abs(n.facts - n.practice) <= 7, JSON.stringify(n));
  for (const g of [...Object.values(byDay), ...Object.values(bySeason)]) {
    const share = g.facts / (g.facts + g.practice);
    assert.ok(share > 0.4 && share < 0.6, JSON.stringify(g));
  }
});

test("the same date, the same half", () => {
  const a = dates.map((d) => halfOf(d, split));
  delete require.cache[require.resolve("../halves.js")];
  const again = require("../halves.js");
  assert.deepStrictEqual(dates.map((d) => again.halfOf(d, split)), a);
});
