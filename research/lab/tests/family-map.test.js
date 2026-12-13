// The hand-made cases of LAB.md Step 2, A to N, and its edge cases, each answered by the map with the trader's choices.
// Asia made 100 to 110. A winter day, so the Berlin hours are the usual ones: Asia 02:00 to 06:00, London 08:00 to 11:00,
// the New York AM open 15:30.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const { classify } = require("../family-map.js");
const { clocksOf } = require("../clocks.js");
const { zoneInstant } = require("../mornings.js");
const PLAY = require(path.join(__dirname, "..", "..", "..", "cockpit/engine/position-play.js"));

const MIN = 60000, DAY = 86400000;
const DATE = "2026-01-14"; // a Wednesday
const C = clocksOf(DATE);
const at = (hm, date = DATE) => { const [h, m] = hm.split(":").map(Number); return zoneInstant(date, h, m, "Europe/Berlin"); };
const FIRST = Date.UTC(2020, 0, 1);

// a quiet day at 105, from the Asia open to the next morning, with Asia's high 110 at 03:00 and low 100 at 04:00
function day(patch = {}, { drop = [] } = {}) {
  const bars = [];
  for (let t = C.asia.from; t < C.dayEnd + 12 * 60 * MIN; t += MIN) {
    if (drop.some(([a, b]) => t >= a && t < b)) continue;
    bars.push({ time: t, open: 105, high: 105.5, low: 104.5, close: 105 });
  }
  const set = (t, o) => { const b = bars.find((x) => x.time === t); Object.assign(b, o); };
  set(at("03:00"), { high: 110 });
  set(at("04:00"), { low: 100 });
  for (const [hm, o] of Object.entries(patch)) set(at(hm), o);
  return bars;
}
const run = (bars, more = {}) => classify({ bars, date: DATE, tick: 0.1, firstTradeAt: FIRST, ...more });

test("A. London's high is exactly 110: taken, a London Sweep, tagged at the line", () => {
  const r = run(day({ "09:12": { high: 110 } }));
  assert.deepStrictEqual([r.box, r.side, r.at], ["london", "high", at("09:12")]);
  assert.ok(r.tags.includes("at the line"));
});

test("B. A high of 110.1 before London opens: an Early Sweep", () => {
  const r = run(day({ "07:30": { high: 110.1 } }));
  assert.deepStrictEqual([r.box, r.side], ["early", "high"]);
  assert.strictEqual(r.atLondonOpen, "back inside");
  assert.ok(!r.tags.includes("at the line"));
});

test("B, still beyond: the close before the London open above the line", () => {
  const bars = day({ "07:30": { high: 110.1 } });
  for (const b of bars) if (b.time > at("07:30") && b.time < at("08:00")) Object.assign(b, { open: 110.5, high: 110.8, low: 110.2, close: 110.5 });
  assert.strictEqual(run(bars).atLondonOpen, "still beyond");
});

test("C. Both lines alive, London trades 99.9 and keeps falling: a London Sweep on the low side", () => {
  const bars = day({ "08:20": { low: 99.9 } });
  for (const b of bars) if (b.time > at("08:20") && b.time < at("12:00")) Object.assign(b, { open: 99, high: 99.4, low: 98.6, close: 99 });
  const r = run(bars);
  assert.deepStrictEqual([r.box, r.side], ["london", "low"]);
});

test("D. The exchange silent between Asia and London: unknown, left out, a hole", () => {
  const hole = [at("06:30"), at("06:50")];
  const r = run(day({ "08:20": { low: 99.9 } }, { drop: [hole] }), { silences: [hole] });
  assert.strictEqual(r.box, "unknown");
});

test("D, a quiet minute with no trade is not a hole", () => {
  const r = run(day({ "08:20": { low: 99.9 } }, { drop: [[at("06:30"), at("06:50")]] }));
  assert.strictEqual(r.box, "london");
});

test("E. One London candle spans 99 to 111: a London Sweep with no known side", () => {
  const r = run(day({ "09:00": { high: 111, low: 99 } }));
  assert.deepStrictEqual([r.box, r.side], ["london", null]);
  assert.ok(r.tags.includes("no side"));
});

test("F. London's high is 110.1: a London Sweep on the high side", () => {
  const r = run(day({ "10:00": { high: 110.1 } }));
  assert.deepStrictEqual([r.box, r.side], ["london", "high"]);
});

test("G. A high of 110.1 in the candle that opens at 08:00: a London Sweep", () => {
  const r = run(day({ "08:00": { high: 110.1 } }));
  assert.strictEqual(r.box, "london");
  assert.strictEqual(run(day({ "07:59": { high: 110.1 } })).box, "early");
});

test("H. Nothing in London, a low of 99.9 in the candle that opens at 11:00: a Late Sweep", () => {
  const r = run(day({ "11:00": { low: 99.9 } }));
  assert.deepStrictEqual([r.box, r.side], ["late", "low"]);
  assert.ok(!r.tags.includes("late"));
});

test("I. Nothing taken by 15:30: an inside morning, no case", () => {
  assert.strictEqual(run(day({ "15:30": { high: 112 } })).box, "inside");
});

test("J. Both lines taken before 08:00: an Early Sweep tagged both taken", () => {
  const r = run(day({ "06:10": { high: 110.1 }, "07:20": { low: 99.9 } }));
  assert.deepStrictEqual([r.box, r.side], ["early", "high"]);
  assert.ok(r.tags.includes("both taken"));
});

test("the other line later in the day: one case, tagged both sides", () => {
  const r = run(day({ "09:00": { high: 110.1 }, "17:00": { low: 99.9 } }));
  assert.strictEqual(r.box, "london");
  assert.ok(r.tags.includes("both sides"));
});

test("K. A high of 110.1 at 10:58: a London Sweep by its minute, known at 11:00, the alert at 11:00:40", () => {
  const r = run(day({ "10:58": { high: 110.1 } }));
  assert.strictEqual(r.box, "london");
  assert.strictEqual(r.knownAt, at("11:00"));
  assert.strictEqual(r.alertAt, at("11:00") + 40000);
  assert.strictEqual(r.tradable, true);
});

test("L. A low of 99.9 at 15:27: a Late Sweep, counted and late, known when the window ends, so no trade", () => {
  const r = run(day({ "15:27": { low: 99.9 } }));
  assert.deepStrictEqual([r.box, r.side], ["late", "low"]);
  assert.ok(r.tags.includes("late"));
  assert.strictEqual(r.knownAt, C.nyOpen);
  assert.strictEqual(r.tradable, false);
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
  const next = bars.find((b) => b.time === at("03:00", "2026-01-15"));
  Object.assign(next, { high: 107.2 });
  const r = PLAY.play(bars.filter((b) => b.time >= entryAt), { side: 1, entryTime: entryAt, entry: 105, stop: 104, target: 107, market: true }, [], { strict: true, tick: 0.1 });
  assert.deepStrictEqual([r.exit, r.R], ["target", 2]);
  assert.ok(r.at > C.dayEnd);
});

test("edge: a line taken in the first minute after the Asia close is an Early Sweep", () => {
  assert.strictEqual(run(day({ "06:00": { low: 99.9 } })).box, "early");
});

test("edge: no whole Asia session, the market started inside it: no box", () => {
  assert.strictEqual(run(day(), { firstTradeAt: at("03:30") }).box, "no box");
});

test("edge: a silence in Asia: no box", () => {
  const hole = [at("03:10"), at("03:40")];
  assert.strictEqual(run(day({}, { drop: [hole] }), { silences: [hole] }).box, "no box");
});

test("the tags: thin, young, weekend", () => {
  const thin = run(day({ "09:00": { high: 110.1 } }), { tick: 1 });
  assert.ok(thin.tags.includes("thin"));
  const young = run(day({ "09:00": { high: 110.1 } }), { firstTradeAt: C.asia.from - 30 * DAY });
  assert.ok(young.tags.includes("young"));
  assert.ok(!run(day({ "09:00": { high: 110.1 } }), { firstTradeAt: C.asia.from - 91 * DAY }).tags.includes("young"));
  assert.strictEqual(run(day({ "09:00": { high: 110.1 } })).weekend, false);
});

test("one box for every morning: each minute of the window lands in exactly one setup, in order", () => {
  const seen = [];
  for (let t = C.asia.to; t < C.nyOpen; t += 15 * MIN) {
    const p = new Date(t);
    const r = classify({ bars: day().map((b) => (b.time === t ? { ...b, high: 110.1 } : b)), date: DATE, tick: 0.1, firstTradeAt: FIRST });
    assert.ok(["early", "london", "late"].includes(r.box), `${p.toISOString()} gave ${r.box}`);
    assert.strictEqual(r.at, t);
    seen.push(r.box);
  }
  const order = seen.filter((x, i) => x !== seen[i - 1]);
  assert.deepStrictEqual(order, ["early", "london", "late"]);
});
