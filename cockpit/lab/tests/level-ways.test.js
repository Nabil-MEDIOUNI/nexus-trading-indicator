// A or B at a level (lab/level-ways.js): a coin's market gives a coin's answer, and each way is what it says it is.
const test = require("node:test"), assert = require("node:assert/strict");
const { ways } = require("../level-ways.js"), { bars, START } = require("./made-up.js");
const DAY = 86400000, Q = 900000;

// a fair coin's walk: no drift, so nothing may be found in it
function walk(seed, days) {
  let s = seed, p = 1000; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, out = [];
  for (let i = 0; i < days * 96; i++) { const open = p; let high = p, low = p; for (let k = 0; k < 60; k++) { p += rnd() < 0.5 ? 0.25 : -0.25; high = Math.max(high, p); low = Math.min(low, p); } out.push({ time: START + i * Q, open, high, low, close: p }); }
  return out;
}
const got = Array.from({ length: 30 }, (_, i) => ways(bars(walk(i * 7919 + 11, 60)), START + 20 * DAY)).flat();

test("a coin's walk gives no way an advantage", () => {
  for (const what of ["15m swing", "1h swing"]) for (const way of ["close", "wick"]) {
    const list = got.filter((x) => x.what === what && x.way === way), share = list.filter((x) => x.won).length / list.length;
    assert.ok(list.length > 300, `${what} ${way}: ${list.length}`);
    assert.ok(Math.abs(share - 0.5) < 3.5 * Math.sqrt(0.25 / list.length) + 0.01, `${what} ${way}: ${share}`);
  }
});

test("a close past the level is A, a wick that closes back is B", () => {
  const flat = Array.from({ length: 30 * 96 }, (_, i) => [100, 100.5 + (i % 9 === 4 ? 0.3 : 0), 99.5, 100]);
  const on = (rows) => ways(bars([...flat, ...rows].map(([open, high, low, close], i) => ({ time: START + i * Q, open, high, low, close }))), START + flat.length * Q).filter((x) => x.what === "15m swing");
  const up = [103, 106, 102.9, 105], down = [101, 101.1, 95, 96];
  assert.deepEqual(on([[100, 103, 99.8, 102.9], up, up]).slice(0, 1).map((x) => [x.way, x.won]), [["close", true]]);
  assert.deepEqual(on([[100, 103, 99.8, 100.2], down, down]).slice(0, 1).map((x) => [x.way, x.won]), [["wick", true]]);
  assert.deepEqual(on([[100, 103, 99.8, 100.2], up, up]).slice(0, 1).map((x) => [x.way, x.won]), [["wick", false]]);
});
