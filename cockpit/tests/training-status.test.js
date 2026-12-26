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

test("the lines say what is done, what is left and until when, in Berlin time", () => {
  const s = { concepts: [{ name: "Levels", state: "passed" }, { name: "Liquidity", state: "now" }], exam: { name: "Liquidity", from: 1 }, opened: { 1: T0, 2: T0 + 6 * MIN, 3: T0 + 12 * MIN, 4: T0 + 18 * MIN }, now: { words: "chart 11", at: T0 }, after: "zones" };
  const got = lines(s, Array(10).fill(ok), T0);
  assert.match(got[0], /✅ Levels {2}▶️ Liquidity/);
  assert.match(got[1], /10 of 20 charts .* about 1 h if no new fault, until 10:00/);
  assert.match(got[2], /Now, since 09:00: chart 11/);
  assert.match(lines(s, [], T0 + 60 * MIN)[2], /Quiet since 09:00/);
  assert.match(lines(s, Array(20).fill(ok), T0)[1], /the critic looks next/);
  assert.deepStrictEqual(lines({}, null, T0), []);
});
