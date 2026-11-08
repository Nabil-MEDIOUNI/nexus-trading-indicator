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

// round 2 (rules.md 2026-11-08 15:01): chosen by R, above 0 in every year before but one
test("by R, a fact that lost in two of the years before is not chosen, however good its total", () => {
  S.MODE.by = "r";
  try {
    const yi = (y) => S.YEARS.indexOf(y), trades = [];
    const year = (y, R) => { for (let i = 0; i < 30; i++) trades.push({ k: `X|${y}-02-${i}`, y: yi(y), w: R > 0 ? 1 : 0, R, b: 0, f: [0] }); };
    year("2019", 2); year("2020", -0.2); year("2021", -0.2); year("2022", 0.5);
    assert.ok(!S.screenCell(trades, 1).some((c) => c.Y === "2022" && c.facts.length === 1));
    const steady = [];
    for (const y of ["2019", "2020", "2021"]) for (let i = 0; i < 30; i++) steady.push({ k: `X|${y}-03-${i}`, y: yi(y), w: 1, R: 0.3, b: 0, f: [0] });
    assert.ok(S.screenCell(steady, 1).some((c) => c.Y === "2022" && c.facts.length === 1));
  } finally { S.MODE.by = "win"; }
});

// round 3 (rules.md 2026-11-08 15:26): the strongest stories of a year, a small count weighing less
test("the top book takes the strongest story of the year, its count weighed in", () => {
  const t = (k, w) => [k, 1, w, w ? 1 : -1, Date.parse("2024-03-01T09:00:00Z")];
  const choices = [
    { Y: "2024", cell: "5m close|x|1|0", facts: [1], pn: 20, pR: 20, trades: [t("A|2024-03-01", 0)] }, // +1R on 20 trades
    { Y: "2024", cell: "5m close|x|1|0", facts: [2], pn: 400, pR: 120, trades: [t("B|2024-03-01", 1)] }, // +0.3R on 400 trades
  ];
  const { picked, book } = S.topBook(choices, 1);
  assert.deepStrictEqual(picked.map((c) => c.facts), [[2]]);
  assert.strictEqual(book.trades, 1);
  assert.strictEqual(book.win, 100);
});

// round 4 (rules.md 2026-11-08 15:48): the luck check shuffles a trade's own facts only among trades of its entry and year
test("a trade's own facts are shuffled within its entry and year, never across them", () => {
  const plays = [];
  for (let i = 0; i < 20; i++) plays.push({ eid: "5m close", y: 3, own: [`a${i}`] });
  for (let i = 0; i < 20; i++) plays.push({ eid: "15m close", y: 3, own: [`b${i}`] });
  const out = S.shuffledOwn(plays, 1);
  assert.ok(out.slice(0, 20).every((o) => o[0].startsWith("a")));
  assert.ok(out.slice(20).every((o) => o[0].startsWith("b")));
  assert.deepStrictEqual(out.slice(0, 20).map((o) => o[0]).sort(), plays.slice(0, 20).map((p) => p.own[0]).sort());
  assert.notDeepStrictEqual(out.slice(0, 20).map((o) => o[0]), plays.slice(0, 20).map((p) => p.own[0]));
});

// the lookahead of round 4 (found 2026-11-08 16:30): the coins together read only the moments closed before the coin's own.
// BTC's move later the same day, or no move at all, must read the same
test("the coins together never look at what comes later in the day", () => {
  const mine = { coin: "ETH", side: 1, at: 100 };
  const later = S.coinFlow([mine, { coin: "BTC", side: 1, at: 200 }], "ETH");
  const none = S.coinFlow([mine], "ETH");
  assert.deepStrictEqual(later, none);
  assert.ok(none.includes("BTC moved earlier=not yet"));
  const other = S.coinFlow([mine, { coin: "BTC", side: -1, at: 50 }, { coin: "SOL", side: 1, at: 60 }], "ETH");
  assert.deepStrictEqual(other, ["BTC moved earlier=the other way", "coins moved earlier the same way=1 to 3", "coins moved earlier the other way=1 to 3"]);
});

// round 9 (rules.md 2026-11-08 17:05): the trader's own floor, a risk of 0.1 percent of the price or more
test("the trader's floor keeps a risk of 0.1 percent and drops a few ticks", () => {
  const plays = [{ k: "A|2024-01-01", y: 5, eid: "e", riskAtr: 1, ids: [], res: { "s|1": ["w", 1, 10, 0, 0, 0, 0.05, 1] } }, { k: "B|2024-01-01", y: 5, eid: "e", riskAtr: 1, ids: [], res: { "s|1": ["l", 1, 10, 0, 0, 0, 0.12, -1] } }];
  assert.deepStrictEqual(S.tradesOf(plays, "e", "s|1", "0.1%").map((t) => t.k), ["B|2024-01-01"]);
  assert.strictEqual(S.tradesOf(plays, "e", "s|1", 0).length, 2);
});
