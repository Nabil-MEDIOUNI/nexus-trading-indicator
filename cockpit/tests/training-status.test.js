// The training's status under the prompt: the clean run is counted by the exam's own bar, and the time left is measured, never felt.
const test = require("node:test"), assert = require("node:assert");
const { run, pace, lines, span, row } = require("../../.claude/hooks/status.js");
const ok = { eye: true, script: true, chart: true }, miss = { ...ok, eye: false }, fault = { ...ok, chart: true, fault: ["a word on a candle"] };
const T0 = Date.UTC(2026, 11, 26, 8, 0), MIN = 60000;

test("one miss stays in the run, the second one moves it past the first, a drawing fault begins it anew", () => {
  assert.deepStrictEqual(run([ok, ok, miss, ok], 2), { from: 2, done: 3, eye: 2, script: 3 });
  assert.deepStrictEqual(run([ok, miss, ok, miss, ok], 1), { from: 3, done: 3, eye: 2, script: 3 });
  assert.deepStrictEqual(run([ok, miss, fault, ok, ok], 1), { from: 4, done: 2, eye: 2, script: 2 });
  assert.deepStrictEqual(run([ok, fault], 1), { from: 3, done: 0, eye: 0, script: 0 });
});

test("the pace is the middle chart, without the long breaks, and nothing is said of it too early", () => {
  assert.strictEqual(pace({ 1: T0, 2: T0 + 5 * MIN }), null);
  assert.strictEqual(pace({ 1: T0, 2: T0 + 5 * MIN, 3: T0 + 11 * MIN, 4: T0 + 200 * MIN, 5: T0 + 209 * MIN }), 6);
  assert.deepStrictEqual([span(3), span(58), span(60), span(119), span(95)], ["5 min", "1 h", "1 h", "2 h", "1 h 40 min"]);
});

const S = { concepts: [{ name: "Levels", state: "passed" }, { name: "Liquidity", state: "now" }, { name: "Zones", state: "left" }], exam: { from: 1 }, opened: { 1: T0, 2: T0 + 6 * MIN, 3: T0 + 12 * MIN, 4: T0 + 18 * MIN }, now: { words: "Chart 11 on the 5m", at: T0 } };

test("five short rows in plain sentences, the time in Berlin", () => {
  assert.deepStrictEqual(lines(S, Array(10).fill(ok), T0, { left: 8 }), [
    "Concept  2 of 3: Liquidity. 1 passed.",
    "Exam     10 of 20 charts. About 1 h left, around 10:00.",
    "Now      Chart 11 on the 5m, since 09:00.",
    "Critic   Next check in 8 charts or sooner.",
    "Next     Zones, then the mixes.",
  ]);
  assert.match(lines(S, [], T0 + 60 * MIN)[2], /^Paused {3}Chart 11 on the 5m, since 09:00/);
  assert.match(lines(S, Array(20).fill(ok), T0)[1], /the critic checks/);
  assert.match(lines(S, [], T0, { left: 0, since: T0 })[3], /At work since 09:00/);
  assert.deepStrictEqual(lines({}, null, T0), []);
});

test("a miss on the chart being read counts at once, the chart itself does not yet", () => {
  assert.match(lines(S, [ok, miss, ok, { ...miss, open: true }], T0)[1], /^Exam {5}1 of 20/);
  assert.match(lines(S, [ok, ok, { ...ok, open: true }], T0)[1], /^Exam {5}2 of 20/);
});

test("a narrow window breaks a row between words, nothing is cut off", () => {
  const got = row("Next", "supply and demand zones, FVG, Fibonacci", 40).split("\n");
  assert.deepStrictEqual(got, ["Next     supply and demand zones, FVG,", "         Fibonacci"]);
});
