"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { pick } = require("../batch1.js");

const rows = [];
for (let y = 2018; y <= 2025; y++) for (let d = 1; d <= 28; d++) for (const coin of ["BTC", "ETH", "SOL", "XRP"]) {
  rows.push({ coin, date: `${y}-03-${String(d).padStart(2, "0")}`, part: d === 28 ? "check" : "study", box: d % 7 === 0 ? "early" : "london", tags: d % 9 === 0 ? "thin" : "", range: 1 });
}
const half = (date) => (Number(date.slice(8)) % 2 ? "practice" : "facts");

test("batch 1 deals practice days of the setup only: never the facts half, a Check week, another box or a tagged case", () => {
  const got = pick(rows, { setup: "london", n: 40, seed: 1, half });
  assert.strictEqual(got.length, 40);
  for (const x of got) {
    assert.strictEqual(half(x.date), "practice");
    assert.strictEqual(x.part, "study");
    assert.strictEqual(x.box, "london");
    assert.ok(!x.tags);
  }
});

test("batch 1 never deals a date twice, never a day he saw, and takes every year in turn", () => {
  const seen = new Set(["BTC 2018-03-01"]), seenDates = new Set(["2019-03-03"]);
  const got = pick(rows, { setup: "london", n: 40, seed: 2, half, seen, seenDates });
  assert.strictEqual(new Set(got.map((x) => x.date)).size, 40);
  assert.ok(!got.some((x) => `${x.coin} ${x.date}` === "BTC 2018-03-01" || x.date === "2019-03-03"));
  const years = {};
  for (const x of got) years[x.date.slice(0, 4)] = (years[x.date.slice(0, 4)] || 0) + 1;
  assert.strictEqual(Object.keys(years).length, 8, "every year has its share");
  assert.ok(Math.max(...Object.values(years)) - Math.min(...Object.values(years)) <= 2, JSON.stringify(years));
});

test("batch 1 is the same for the same seed, and says so when the practice half is too small", () => {
  assert.deepStrictEqual(pick(rows, { setup: "london", n: 40, seed: 3, half }), pick(rows, { setup: "london", n: 40, seed: 3, half }));
  assert.throws(() => pick(rows.slice(0, 20), { setup: "london", n: 40, seed: 3, half }), /only \d+ of 40 practice days/);
});
