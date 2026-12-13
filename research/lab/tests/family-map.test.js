// The hand-made cases of LAB.md Step 2, A to N, and its edge cases, each answered by the map with the trader's choices.
// Asia made 100 to 110. A winter day, so the Berlin hours are the usual ones: Asia 02:00 to 06:00, London 08:00 to 11:00,
// the New York AM open 15:30. The cases themselves are data, in research/lab/hand-cases.js.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const { classify } = require("../family-map.js");
const { berlin } = require("../clocks.js");
const { CASES, DATE, C, FIRST, at, day, MIN, DAY } = require("../hand-cases.js");
const PLAY = require(path.join(__dirname, "..", "..", "..", "cockpit/engine/position-play.js"));

const run = (bars, more = {}) => classify({ bars, date: DATE, tick: 0.1, firstTradeAt: FIRST, ...more });

for (const k of CASES) {
  test(`${k.id}. ${k.words} ${k.says}`, () => {
    const r = run(k.bars(), k.more);
    const w = k.want;
    assert.strictEqual(r.box, w.box);
    if ("side" in w) assert.strictEqual(r.side, w.side);
    if (w.tag) assert.ok(r.tags.includes(w.tag), `tags ${r.tags}`);
    if (w.atLondonOpen) assert.strictEqual(r.atLondonOpen, w.atLondonOpen);
    if (w.knownAt) { assert.strictEqual(berlin(r.knownAt), w.knownAt); assert.strictEqual(r.alertAt, r.knownAt + 40000); }
    if ("tradable" in w) assert.strictEqual(r.tradable, w.tradable);
  });
}

test("B, still beyond: the close before the London open above the line", () => {
  const bars = day({ "07:30": { high: 110.1 } }, { after: { from: "07:30", to: "08:00", bar: { open: 110.5, high: 110.8, low: 110.2, close: 110.5 } } });
  assert.strictEqual(run(bars).atLondonOpen, "still beyond");
});

test("H: a touch at 11:00 is not late, the late hour starts at 14:30", () => {
  assert.ok(!run(day({ "11:00": { low: 99.9 } })).tags.includes("late"));
  assert.ok(run(day({ "14:30": { low: 99.9 } })).tags.includes("late"));
});

test("M. A stop hit at 15:31 on a trade open before 15:30: a loss of 1R, counted", () => {
  const bars = day();
  const entryAt = at("14:00");
  for (const b of bars) if (b.time === at("15:31")) Object.assign(b, { low: 103.9, close: 104 });
  const r = PLAY.play(bars.filter((b) => b.time >= entryAt), { side: 1, entryTime: entryAt, entry: 105, stop: 104, target: 107, market: true }, [], { strict: true, tick: 0.1 });
  assert.deepStrictEqual([r.exit, r.R, r.at], ["stop", -1, at("15:31")]);
});

test("N. A trade open at 23:59: nothing moves, it ends at its target the next day", () => {
  const bars = day();
  const entryAt = at("14:00");
  Object.assign(bars.find((b) => b.time === at("03:00", "2026-01-15")), { high: 107.2 });
  const r = PLAY.play(bars.filter((b) => b.time >= entryAt), { side: 1, entryTime: entryAt, entry: 105, stop: 104, target: 107, market: true }, [], { strict: true, tick: 0.1 });
  assert.deepStrictEqual([r.exit, r.R], ["target", 2]);
  assert.ok(r.at > C.dayEnd);
});

test("the tags: thin, young, weekend", () => {
  const touched = () => day({ "09:00": { high: 110.1 } });
  assert.ok(run(touched(), { tick: 1 }).tags.includes("thin"));
  assert.ok(!run(touched()).tags.includes("thin"));
  assert.ok(run(touched(), { firstTradeAt: C.asia.from - 30 * DAY }).tags.includes("young"));
  assert.ok(!run(touched(), { firstTradeAt: C.asia.from - 91 * DAY }).tags.includes("young"));
  assert.strictEqual(run(touched()).weekend, false);
});

test("one box for every morning: each minute of the window lands in exactly one setup, in order", () => {
  const seen = [];
  const base = day();
  for (let t = C.asia.to; t < C.nyOpen; t += 15 * MIN) {
    const r = run(base.map((b) => (b.time === t ? { ...b, high: 110.1 } : b)));
    assert.ok(["early", "london", "late"].includes(r.box), `${new Date(t).toISOString()} gave ${r.box}`);
    assert.strictEqual(r.at, t);
    seen.push(r.box);
  }
  assert.deepStrictEqual(seen.filter((x, i) => x !== seen[i - 1]), ["early", "london", "late"]);
});
