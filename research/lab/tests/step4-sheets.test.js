// Step 4's sheets (research/lab/step4-sheets.js) on made up cases: a race is known at a horizon once its minute closed,
// a group that differs from its normal minutes in three of the four recent years goes on, the question that means
// nothing holds on moments that are all alike, and Early Sweep's split by price at 08:00 reads its race from 08:00.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const S = require("../step4-sheets.js");
const { clocksOf } = require("../clocks.js");

const MIN = 60000;
// a moment of a day: decided "first" after `mins` minutes from its start, at every distance
const moment = (date, first, mins, startHm = [9, 0]) => {
  const c = clocksOf(date), start = c.asia.from + ((startHm[0] - 2) * 60 + startHm[1]) * MIN;
  const r = [first, mins];
  return { start, date, races: { "0.125": r, "0.25": r, "0.5": r }, after: { "0.25": ["neither", null] }, at: { m30: 0, h1: 0, h3: 0, ny: 0, end: 0 }, reach: { ny: { beyond: 0, inside: 0 }, end: { beyond: 0, inside: 0 } } };
};
const dates = (from, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(from) + i * 86400000).toISOString().slice(0, 10));

test("a race is known at a horizon once its deciding minute has closed", () => {
  const m = moment("2024-01-10", "on", 29);
  const h = S.horizonsOf(m);
  assert.strictEqual(S.answer(m, "0.25", h.m30), "on");
  assert.strictEqual(S.answer({ ...m, races: { "0.25": ["on", 30] } }, "0.25", h.m30), "neither");
  assert.strictEqual(S.answer({ ...m, races: { "0.25": ["neither", null] } }, "0.25", h.end), "neither");
});

test("a group that goes on more than its normal minutes in every recent year goes on, one like them does not", () => {
  const ds = dates("2021-11-02", 4 * 365).filter((_, i) => i % 3 === 0);
  const row = (d, i, first) => ({ coin: "AAA", date: d, side: "high", at: Date.parse(d) + 9 * 3600000, out: moment(d, first, 10), compare: { normal: [moment(d, i % 2 ? "on" : "back", 10), moment(d, i % 2 ? "back" : "on", 10)] } });
  const strong = ds.map((d, i) => row(d, i, i % 10 < 8 ? "on" : "back"));
  const cp = S.checkpoint(strong);
  assert.strictEqual(cp.differs, "on");
  assert.strictEqual(cp.heldIn, 4);
  assert.strictEqual(cp.goesOn, true);
  const plain = ds.map((d, i) => row(d, i, i % 2 ? "on" : "back"));
  assert.strictEqual(S.checkpoint(plain).goesOn, false);
});

test("the question that means nothing holds on normal minutes that are all alike", () => {
  const ds = dates("2020-01-01", 600);
  const rows = ds.map((d, i) => ({ date: d, compare: { normal: [moment(d, i % 2 ? "on" : "back", 10), moment(d, i % 3 ? "back" : "on", 20)] } }));
  const m = S.meaningless(rows, 4);
  assert.strictEqual(m.holds, true, JSON.stringify(m.cells.filter((c) => !c.same)));
});

test("Early Sweep's split by price at 08:00 reads its race from 08:00, never from the touch", () => {
  const ds = dates("2019-01-01", 400);
  // from the touch, a case still beyond at 08:00 always went on: the outcome. From 08:00 it is a coin toss
  const rows = ds.map((d, i) => {
    const beyond = i % 2 === 0;
    return { coin: "AAA", date: d, box: "early", side: "high", at: clocksOf(d).asia.to + 30 * MIN, tags: [], weekend: false, year: Number(d.slice(0, 4)), atLondonOpen: beyond ? "still beyond" : "back inside",
      out: moment(d, beyond ? "on" : "back", 5, [6, 30]), from8: moment(d, i % 4 < 2 ? "on" : "back", 5, [8, 0]),
      closes: [0], beforeEnd: 0, facts: { bias: "mixed", tf: {}, levels: { prevDay: { status: "none" }, "15m": { status: "none" }, "1h": { status: "none" }, "4h": { status: "none" } }, board: { half: false, quarter: false, whole: false } },
      compare: { normal: [moment(d, "on", 5)], move: [], level: [], normal8: [moment(d, "back", 5, [8, 0])] } };
  });
  const sheet = S.read(rows, "early", 4);
  const sp = sheet.splits.find((s) => s.split === "price at 08:00");
  assert.strictEqual(sp.readFrom, "08:00");
  for (const g of sp.groups) assert.ok(g.shares.end.on.value > 0.4 && g.shares.end.on.value < 0.6, `${g.label} ${g.shares.end.on.value}`);
  assert.ok(!sheet.lookAt.some((x) => x.startsWith("price at 08:00")), sheet.lookAt.join(" | "));
});

test("Checkpoint 1 is read from the line, as the plan writes it, and the reading from the alert is a warning only", () => {
  const ds = dates("2021-11-02", 4 * 365).filter((_, i) => i % 3 === 0);
  const facts = { bias: "mixed", tf: {}, levels: { prevDay: { status: "none" }, "15m": { status: "none" }, "1h": { status: "none" }, "4h": { status: "none" } }, board: { half: false, quarter: false, whole: false } };
  const normals = (d, i) => [moment(d, i % 2 ? "on" : "back", 10), moment(d, i % 2 ? "back" : "on", 10)];
  // from the line the cases go on 8 times in 10, from the alert like a normal minute
  const rows = ds.map((d, i) => ({ coin: "AAA", date: d, box: "london", side: "high", at: Date.parse(d) + 9 * 3600000, tags: [], weekend: false, year: Number(d.slice(0, 4)),
    out: moment(d, i % 10 < 8 ? "on" : "back", 10), alert: moment(d, i % 2 ? "on" : "back", 10), closes: [0], beforeEnd: 0, facts,
    compare: { normal: normals(d, i), move: normals(d, i), level: normals(d, i), normalA: normals(d, i), levelA: normals(d, i) } }));
  const b = S.both(rows, "london", 4);
  assert.strictEqual(b.fromTheLine.checkpoint1.all.goesOn, true);
  assert.strictEqual(b.fromTheAlert.checkpoint1.all.goesOn, false);
  assert.strictEqual(b.checkpoint1.allCasesGoOn, true);
  assert.strictEqual(b.checkpoint1.warning.allCasesFromTheAlert, false);
  assert.deepStrictEqual(b.checkpoint1.groupsThatGoOn, b.fromTheLine.checkpoint1.groupsThatGoOn);
  assert.ok(b.checkpoint1.groupsThatGoOn.length > 0 && b.checkpoint1.warning.groupsAlsoFromTheAlert.length === 0, JSON.stringify(b.checkpoint1));
});

test("Early Sweep is read from 08:00: from the line with the clock at 08:00, and from the price at 08:00", () => {
  const m = (k) => ({ races: { "0.25": [k, 5] }, reach: { end: { beyond: 1, inside: 1 }, ny: { beyond: 1, inside: 1 } } });
  const r = { box: "early", out: m("on"), from8Line: m("back"), from8: m("unknown"), closes8: [0.1, 0.2], closes: [9], compare: { normal: [m("on")], normal8: [m("back")], move: [m("on")], level: [m("on")] } };
  const e = S.atEight(r);
  assert.strictEqual(e.out.races["0.25"][0], "back");
  assert.strictEqual(e.alert.races["0.25"][0], "unknown");
  assert.deepStrictEqual(e.closes, [0.1, 0.2]);
  assert.strictEqual(e.compare.normal[0].races["0.25"][0], "back");
  assert.deepStrictEqual([e.compare.move.length, e.compare.level.length], [0, 0]);
  assert.strictEqual(S.atEight({ ...r, from8Line: null }).out, null);
  assert.strictEqual(S.atEight({ ...r, beforeEnd: 0.9, beforeEnd8: 0.12 }).beforeEnd, 0.12);
});

test("first one way, then the other: the shares of the cases that turned by 23:59", () => {
  const row = (first, beyond, inside) => ({ out: { races: { "0.25": [first, 1] }, reach: { end: { beyond, inside } } } });
  const b = S.bothWays([row("on", 1, 0.3), row("on", 1, 0), row("back", 1.2, 1), row("back", 0.1, 1)]);
  assert.deepStrictEqual([b.wentOnFirst, b.onThenBackQuarter, b.backThenOnQuarter, b.backThenOnWhole, b.halfBothWays], [2, 0.5, 0.5, 0.5, 0.25]);
});

test("the price at 08:00 is the last one traded when the minute of 08:00 has no candle", () => {
  const { priceAt } = require("../step4.js");
  const bars = [{ time: 60, open: 1, close: 2 }, { time: 180, open: 5, close: 6 }];
  assert.strictEqual(priceAt(bars, 120), 2);
  assert.strictEqual(priceAt(bars, 180), 5);
  assert.strictEqual(priceAt(bars, 30), null);
});
