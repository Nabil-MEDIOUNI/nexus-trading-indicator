"use strict";
// The check of structure over years (lab/structure-years.js) on made up candles whose prices often repeat: three readings agree, and it sees a broken rule.
const test = require("node:test"), assert = require("node:assert/strict");
const Y = require("../structure-years.js");
const walk = (seed, n = 300) => { let p = 1000, s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, step = () => Math.round((r() - 0.5) * 6); return Array.from({ length: n }, (_, i) => { const open = p, close = (p += step()); return { time: i * 60000, open, close, high: Math.max(open, close) + Math.floor(r() * 3), low: Math.min(open, close) - Math.floor(r() * 3), volume: 1 }; }); };
const same = (a, b) => ["word", "state", "up", "down"].every((k) => a[k] === b[k]);

test("the engine, a candle at a time, says what the plain rule says", () => {
  for (let seed = 1; seed < 6; seed++) { const b = walk(seed), all = Y.plain(b); for (let i = 20; i < b.length; i++) assert.ok(same(Y.engine(b.slice(0, i + 1)), all[i]), `seed ${seed}, close ${i}`); }
});
test("each way of breaking the rule shows", () => {
  const b = walk(3, 2000), right = Y.plain(b);
  for (const [name, r] of Object.entries(Y.WRONG)) assert.ok(Y.plain(b, { ...Y.RULE, ...r }).some((x, i) => !same(x, right[i])), name);
});
test("one tick over is a break, exactly on it is none, a wick is none", () => {
  const c = (high, low, close, i) => ({ time: i * 60000, open: close, high, low, close, volume: 1 }), before = [[100, 98, 99], [105, 99, 103], [102, 99, 100]];
  const last = (x) => Y.engine([...before, x].map((q, i) => c(...q, i))).word;
  assert.equal(last([106, 100, 105.01]), "BOS up 105"); assert.equal(last([106, 100, 105]), null); assert.equal(last([110, 100, 104.99]), null);
});
test("a turn is never broken by the candle that makes it known", () => { // the plan asked for it, 24 Dec 2026: that candle's high is under the turn, so its close is too
  for (let seed = 1; seed < 9; seed++) { const b = walk(seed), all = Y.plain(b); all.forEach((x, i) => { if (x.word) assert.notEqual(+x.word.split(" ")[2], x.word.includes("up") ? all[i - 1].up == null && b[i - 1].high : all[i - 1].down == null && b[i - 1].low); }); }
});
test("the swing names nothing before a swing stands: from the first candle of a history on, as the second build has it", () => { // the critic, 24 Dec 2026: no check looked at the first candles
  const M = require("../../engine/market.js"), S = require("../../tools/chart-check/engine.js");
  for (let seed = 1; seed < 9; seed++) { const b = walk(seed, 120), own = M.swingStructureSeries(b, 10); for (let i = 0; i < b.length; i++) assert.equal(own[i].bias, S.structure(b.slice(0, i + 1).map((x) => [x.time, x.open, x.high, x.low, x.close]), 10).bias, `seed ${seed}, candle ${i}`); }
});
