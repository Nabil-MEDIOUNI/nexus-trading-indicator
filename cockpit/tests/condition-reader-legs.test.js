// The facts the idea shapes need (docs/simulator/plan-additions.md A2): the swing leg and the internal leg at a chosen
// pivot length, each known from the close that confirms it, and a fib level at any ratio of a leg, extensions included.
// A known-answer test on the shapes world, a no-lookahead test at random moments, and the grammar.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const K = require("../tools/rule-kit.js");
const R = require("../tools/condition-reader.js");
const T = require("../tools/history-candles.js");
const W = require("../tools/test-world/markets.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const TF = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY, "1w": 7 * DAY };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-legs-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const world = W.build({ size: "tiny", kind: "shapes", seed: 5, dir });

function candles(coin, to) {
  const db = new DatabaseSync(world.file, { readOnly: true });
  const closed = (tf) => T.load(db, coin, tf, world.from, to).filter((b) => b.time + TF[tf] <= to);
  const c = { b5: closed("5m"), b15: closed("15m"), b1h: closed("1h"), htf: { "4h": closed("4h"), "1d": closed("1d"), "1w": closed("1w") } };
  db.close();
  return c;
}
const LEG = { tf: "1h", fact: "leg", kind: "swing", pivot: 10 };
const chartAt = (c, t) => K.at(K.handle(c, t), t);
const legAt = (c, t, kind, pivot) => chartAt(c, t).legAt("1h", kind, pivot);
const fib = (c, t, ratio, side = "short") => R.level({ ref: LEG, fib: ratio }, chartAt(c, t), {}, side);

test("the chosen 1H swing leg is the planted leg, and its 0.5 and -0.236 are the planted entry and target", () => {
  const plants = world.shapes.filter((p) => p.shape === 2 && p.endAt);
  assert.ok(plants.length >= 4);
  for (const p of plants) {
    const t = p.lowAt - (p.lowAt % HOUR) + 13 * HOUR; // the low confirmed, the pullback through 0.5, the outcome not begun
    const c = candles(p.coin, t), leg = legAt(c, t, "swing", 10);
    assert.ok(leg, `${p.coin} a leg at ${new Date(t).toISOString()}`);
    assert.deepStrictEqual([leg.high, leg.low, leg.dir], [p.high, p.low, -1], `${p.coin} the planted leg`);
    assert.ok(leg.at > p.lowAt && leg.at <= t, "known after its low, by the close it is read at");
    assert.ok(Math.abs(fib(c, t, 0.5) - p.entry) < 1e-5, "0.5 is the planted entry");
    assert.ok(Math.abs(fib(c, t, -0.236) - p.target) < 1e-5, "-0.236 is the planted target, beyond the leg's low");
    assert.ok(Math.abs(fib(c, t, 1) - p.high) < 1e-9 && Math.abs(fib(c, t, 0) - p.low) < 1e-9, "1 is the start, 0 the end");
  }
});

test("a leg read at a close never changes when later candles arrive, for both kinds and three pivot lengths", () => {
  const coin = world.markets[0], whole = candles(coin, world.to);
  let n = 0, seen = 0;
  for (let k = 0; k < 100; k++) {
    // a 5m close, inside an hour as often as on it: a 1H candle still open at t must never count (the review, 2026-11-25)
    const t = world.from + 3 * DAY + Math.floor(((k * 7919) % 1000) / 1000 * (world.to - world.from - 4 * DAY) / (5 * MIN)) * 5 * MIN;
    const cut = candles(coin, t);
    for (const kind of ["swing", "internal"]) for (const pivot of [3, 5, 10]) {
      const a = legAt(whole, t, kind, pivot), b = legAt(cut, t, kind, pivot);
      assert.deepStrictEqual(a, b, `${kind} ${pivot} at ${new Date(t).toISOString()}`);
      // known at the close of the 1H candle that confirmed it, never between closes and never after t
      if (a) assert.ok(a.at % HOUR === 0 && a.at <= t, `${kind} ${pivot} known at ${new Date(a.at).toISOString()}, read at ${new Date(t).toISOString()}`);
      n++;
      if (a) seen++;
    }
  }
  assert.ok(n === 600 && seen > 300, `${seen} legs compared of ${n} reads`);
});

test("an internal pivot follows the engine's rule: an equal value on the left still makes one, on the right it does not", () => {
  const H0 = Date.UTC(2026, 0, 5);
  const highs = [10, 11, 12, 13, 12, 11, 10, 11, 12, 11, 10, 9, 8, 9, 10, 11, 13, 12, 11, 10, 9, 10, 11];
  const bars = highs.map((h, i) => ({ time: H0 + i * HOUR, open: h - 0.5, high: h, low: h - 1, close: h - 0.2 }));
  const c = { b5: [], b15: [], b1h: bars, htf: {} };
  // highs with two candles each side: 13 at index 3, 12 at 8, 13 at 16. Lows (each high minus 1): 9 at 6, 7 at 12, 8 at 20
  const at = (n, t) => K.at({ ...c, b1h: bars.slice(0, n) }, t).legAt("1h", "internal", 2);
  // after index 19 closed: the low at 20 is not known yet, the leg runs up from the 7 at 12 to the 13 at 16 (known at 18)
  assert.deepStrictEqual(at(20, H0 + 20 * HOUR), { high: 13, low: 7, half: 10, dir: 1, at: H0 + 19 * HOUR, size: ((13 - 7) / 7) * 100 }); // a rise: of its low
  // after the last close: the 8 at index 20 is known (at 22), the leg runs down from the 13 to it
  assert.deepStrictEqual(at(bars.length, H0 + bars.length * HOUR), { high: 13, low: 8, half: 10.5, dir: -1, at: H0 + 23 * HOUR, size: ((13 - 8) / 13) * 100 });
  // an equal high on the right of a high is not a pivot: 12, 12 at the top
  const flat = [10, 11, 12, 12, 11, 10, 9].map((h, i) => ({ time: H0 + i * HOUR, open: h, high: h, low: h - 1, close: h }));
  const l2 = K.at({ b5: [], b15: [], b1h: flat, htf: {} }, H0 + 7 * HOUR).legAt("1h", "internal", 2);
  assert.strictEqual(l2, null, "the first 12 has an equal on its right, the second has one on its left and a lower value on its right: only it could be a pivot, and no low pairs with it yet");
});

test("the grammar takes a leg's kind and pivot length and a fib ratio, refuses the rest, and says them plainly", () => {
  const base = { side: "short", bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5] }, cancel: [], steps: [{ checks: [{ ref: { fact: "session" }, is: "London" }] }], stop: { ref: LEG, fib: 1.05 }, target: { ref: LEG, fib: -0.236 } };
  assert.deepStrictEqual(R.problems({ ...base, entry: { ref: LEG, fib: 0.5 } }), []);
  assert.match(R.problems({ ...base, entry: { ref: { ...LEG, kind: "wave" }, fib: 0.5 } }).join(), /swing leg or an internal leg/);
  assert.match(R.problems({ ...base, entry: { ref: { ...LEG, pivot: 1 } , fib: 0.5 } }).join(), /pivot length is a whole number/);
  assert.match(R.problems({ ...base, entry: { ref: { ...LEG, field: "high" }, fib: 0.5 } }).join(), /whole leg/);
  assert.match(R.problems({ ...base, entry: { ref: { tf: "1h", fact: "candle" }, fib: 0.5 } }).join(), /of a leg/);
  assert.match(R.problems({ ...base, entry: { ref: { tf: "1h", fact: "candle", pivot: 10 } } }).join(), /only the leg takes/);
  const said = R.say({ ...base, entry: { ref: LEG, fib: 0.5 } });
  assert.match(said, /The entry is the 0\.5 level of the 1h last leg at a pivot length of 10\./);
  assert.match(said, /The target is the -0\.236 level of the 1h last leg/);
});
