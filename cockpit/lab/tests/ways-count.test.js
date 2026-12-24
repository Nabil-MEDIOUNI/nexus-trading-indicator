// Which place first (lab/ways-count.js): the race, the chance the distances give, and that a market without direction reads zero.
const test = require("node:test"), assert = require("node:assert/strict");
const { first, fair, line } = require("../ways-count.js");
const c = (high, low) => ({ high, low });

test("the first place reached, a touch counts, both in one candle is not known", () => {
  assert.equal(first([c(5, 4), c(10, 5), c(5, 0)], 10, 1), 1);
  assert.equal(first([c(5, 4), c(6, 1), c(12, 5)], 10, 1), -1);
  assert.equal(first([c(10, 1)], 10, 1), null); assert.equal(first([c(5, 4)], 10, 1), null);
});

test("a walk without direction comes to each place as often as the distances say", () => {
  let s = 7; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, rows = [];
  for (let n = 0; n < 6000; n++) {
    const up = 3 + Math.floor(rnd() * 9), down = -3 - Math.floor(rnd() * 9), list = []; let p = 0;
    while (p < up && p > down) { p += rnd() < 0.5 ? 1 : -1; list.push(c(p, p)); }
    rows.push({ side: rnd() < 0.5 ? 1 : -1, p: fair(0, up, down), got: first(list, up, down), week: String(n % 100) });
  }
  const more = +/more by ([+-][\d.]+)/.exec(line("walk", rows).replace("by -", "by -"))[1];
  assert.ok(Math.abs(more) < 2, line("walk", rows));
});
