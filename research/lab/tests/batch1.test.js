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

test("the card's version 2: batch 1 deals only the markets named, and only days whose chart was whole the month before", () => {
  const { BATCH_MARKETS } = require("../batch1.js");
  assert.deepStrictEqual(BATCH_MARKETS, ["BTC", "ETH", "SOL", "XRP"]);
  const more = rows.concat(rows.map((r) => ({ ...r, coin: "PEPE" })));
  const whole = (coin, date) => !(coin === "SOL" && date < "2021");
  const got = pick(more, { setup: "london", n: 40, seed: 4, half, markets: BATCH_MARKETS, whole });
  assert.strictEqual(got.length, 40);
  assert.ok(got.every((x) => BATCH_MARKETS.includes(x.coin)), "never a market outside the four");
  assert.ok(!got.some((x) => x.coin === "SOL" && x.date < "2021"), "never a day whose month before had holes");
  assert.ok(new Set(got.map((x) => x.coin)).size === 4, "each of the four comes again, on other dates");
});

test("a chart is whole when 90 in 100 of its window's minutes in the 30 days before had a candle, the day itself unread", () => {
  const { wholeBefore } = require("../batch1.js");
  const day = Date.parse("2024-05-31T00:00:00Z") / 86400000, full = 870;
  const month = (n) => new Map(Array.from({ length: 30 }, (_, i) => [day - 30 + i, n]));
  assert.strictEqual(wholeBefore(month(full), "2024-05-31"), true);
  assert.strictEqual(wholeBefore(month(Math.ceil(full * 0.9)), "2024-05-31"), true);
  assert.strictEqual(wholeBefore(month(Math.floor(full * 0.9) - 1), "2024-05-31"), false);
  const withToday = month(0);
  withToday.set(day, full * 30); // the day itself never counts
  assert.strictEqual(wholeBefore(withToday, "2024-05-31"), false);
});
