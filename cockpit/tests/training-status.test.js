// The training's status under the prompt: the clean run is counted by the exam's own bar, and the time left is measured, never felt.
const test = require("node:test"), assert = require("node:assert");
const { run, pace, lines, span } = require("../../.claude/hooks/status.js");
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

test("the lines are plain sentences: what is passed, what runs, until when in Berlin time, what is next", () => {
  const s = { concepts: [{ name: "Levels", state: "passed" }, { name: "Liquidity", state: "now" }, { name: "Zones", state: "left" }], exam: { name: "Liquidity", from: 1 }, opened: { 1: T0, 2: T0 + 6 * MIN, 3: T0 + 12 * MIN, 4: T0 + 18 * MIN }, now: { words: "Chart 11 on the 5m", at: T0 }, critic: "Two points open.", each: "Slow.", after: "The mixes." };
  const got = lines(s, Array(10).fill(ok), T0);
  assert.deepStrictEqual(got, [
    "Passed   1 Levels. That is 1 of 3 concepts.",
    "Exam     2 Liquidity: 10 of 20 charts in a row. Read right by Claude 10, by the scripts 10. About 1 h left if nothing goes wrong, so around 10:00.",
    "Now      Chart 11 on the 5m, since 09:00.",
    "Critic   Two points open.",
    "Next     3 Zones. Slow.",
    "Later    The mixes.",
  ]);
  assert.match(lines(s, [], T0 + 60 * MIN)[2], /^Paused {3}Chart 11 on the 5m, since 09:00/);
  assert.match(lines(s, Array(20).fill(ok), T0)[1], /the critic looks next/);
  assert.deepStrictEqual(lines({}, null, T0), []);
});
