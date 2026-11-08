// The screen of idea 1's full search (research/ideas/idea-01/screen.js, docs/ideas/idea-01/rules.md 2026-11-08 14:13): a
// fact is read at the touch, never from what came after it, and a cell is chosen for a test year only on the years before.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const S = require("../research/ideas/idea-01/screen.js");

test("what came after the touch is never a fact", () => {
  const cuts = S.NUMERIC.map(() => [0, 1]);
  const touch = { coin: "BTC", push: 1, happened: { half: "ZZhalf", first: "ZZfirst", pushMaxAtr15: 7 } };
  const facts = S.factsOfTouch(touch, cuts);
  assert.ok(facts.includes("coin=BTC"));
  assert.deepStrictEqual(facts, ["coin=BTC"]);
});

test("a fact that wins only in the test year is not chosen for that year", () => {
  const trades = [];
  const yi = (y) => S.YEARS.indexOf(y);
  // 2019 to 2021: the fact (id 0) wins half the time, 60 trades a year. 2022: it wins every time
  for (const y of ["2019", "2020", "2021"]) for (let i = 0; i < 60; i++) trades.push({ k: `X|${y}-01-${i}`, y: yi(y), w: i % 2, R: i % 2 ? 1.5 : -1, b: 0, f: [0] });
  for (let i = 0; i < 60; i++) trades.push({ k: `X|2022-01-${i}`, y: yi("2022"), w: 1, R: 1.5, b: 0, f: [0] });
  const chosen = S.screenCell(trades, 1).filter((c) => c.Y === "2022");
  assert.deepStrictEqual(chosen, []);
});

test("a fact that wins on the years before is chosen and keeps only the test year's trades", () => {
  const trades = [];
  const yi = (y) => S.YEARS.indexOf(y);
  for (const y of ["2019", "2020", "2021"]) for (let i = 0; i < 60; i++) trades.push({ k: `X|${y}-01-${i}`, y: yi(y), w: i % 5 ? 1 : 0, R: i % 5 ? 1.5 : -1, b: 0, f: [0], side: 1 });
  for (let i = 0; i < 10; i++) trades.push({ k: `X|2022-01-${i}`, y: yi("2022"), w: 0, R: -1, b: 0, f: [0], side: 1 });
  const c = S.screenCell(trades, 1).find((x) => x.Y === "2022" && x.facts.length === 1);
  assert.ok(c);
  assert.strictEqual(c.trades.length, 10);
});
