// The random entry baseline of the killzone research (research/autopsy/09_concepts/02_common/random.js, SPEC section 5): the
// draws spread over the coins by their candle counts and summing to the total, the seeded stream drawing the same closes again,
// the window of a 5m close on the New York clock, the stop one tick past the extreme of the 15 minutes before, a hand made close
// where the target is touched and never traded through (a touch fill win, a real fill loss), and 500 random plays on made up
// minutes against a naive minute by minute walk at every target, touch and real fills.
//   node --test cockpit/tests/concepts-random.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const R = require("../research/autopsy/09_concepts/02_common/random.js");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");

const MIN = 60000, M5 = 5 * MIN;
const T = (s) => Date.parse(s + ":00Z");

test("the draws follow the candle counts and sum to the total", () => {
  const counts = { BTC: 400000, ETH: 400000, SOL: 300000, JTO: 100001 };
  const q = R.allocate(counts, 100000), sum = Object.values(counts).reduce((a, b) => a + b, 0);
  assert.strictEqual(Object.values(q).reduce((a, b) => a + b, 0), 100000);
  for (const [coin, n] of Object.entries(counts)) assert.ok(Math.abs(q[coin] - (100000 * n) / sum) < 1, coin);
});

test("the seeded stream draws the same distinct closes again", () => {
  const a = R.drawDistinct(R.rng(R.streamSeed("ETH")), 5000, 700), b = R.drawDistinct(R.rng(R.streamSeed("ETH")), 5000, 700);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(new Set(a).size, 700);
  assert.ok(a.every((i, k) => i >= 0 && i < 5000 && (k === 0 || i > a[k - 1])));
  assert.notDeepStrictEqual(a, R.drawDistinct(R.rng(R.streamSeed("BTC")), 5000, 700));
  assert.strictEqual(R.streamSeed("BTC"), 20261026);
});

test("a 5m close falls in its window on the New York clock", () => {
  const wins = E.windowsBetween(T("2024-01-08T00:00"), T("2024-01-12T00:00")).sort((a, b) => a.open - b.open);
  // 2024-01-10 is winter: New York is UTC minus 5
  assert.strictEqual(R.windowOf(wins, T("2024-01-10T15:00")).w, 5); // 10:00 New York, New York AM
  const asia = R.windowOf(wins, T("2024-01-10T01:00")); // 20:00 New York on the 9th
  assert.strictEqual(asia.w, 1);
  assert.strictEqual(asia.day, "2024-01-10");
  const last = R.windowOf(wins, T("2024-01-10T14:25")); // 09:25 to 09:30 New York, the last candle of after London
  assert.strictEqual(last.w, 4);
  assert.strictEqual(T("2024-01-10T14:25") + M5, last.close);
});

// minutes from rows [open, high, low, close], one a minute from t0
function minutes(t0, rows) { return X.minutesOf(rows.map(([o, h, l, c], i) => ({ time: t0 + i * MIN, open: o, high: h, low: l, close: c }))); }

test("a touched target counts with touch fills only, the stop past the 15 minutes before", () => {
  const t0 = T("2024-01-10T15:00"), rows = [];
  for (let i = 0; i < 15; i++) rows.push([100, 101, 99, 100]);
  rows.push([100, 103, 100, 102], [102, 102, 97, 97]);
  for (let i = 0; i < 30; i++) rows.push([97, 97, 97, 97]);
  const c = minutes(t0, rows), sigAt = t0 + 15 * MIN;
  assert.strictEqual(R.stopOf(c, 1, sigAt, 1), 98);
  assert.strictEqual(R.stopOf(c, -1, sigAt, 1), 102);
  const [long, short] = R.playClose(c, { sigAt, sigClose: 100, winClose: t0 + 60 * MIN, tick: 1 });
  // long: fill 100, stop 98, 1.5R at 103 touched in the fill minute, never traded through to 104, then the stop
  const g15 = long.out[R.TARGETS.indexOf(1.5)];
  assert.deepStrictEqual([g15.why, g15.real, g15.touch, g15.realR, g15.touchR], [0, 0, 1, -1, 1.5]);
  const g12 = long.out[R.TARGETS.indexOf(1.2)]; // 102.4, traded through by one tick needs 103.4
  assert.deepStrictEqual([g12.real, g12.touch], [0, 1]);
  const g2 = long.out[R.TARGETS.indexOf(2)]; // 104, never touched
  assert.deepStrictEqual([g2.real, g2.touch, g2.touchR], [0, 0, -1]);
  // short: fill 100, stop 102, stopped in the fill minute at every target
  for (const r of short.out) assert.deepStrictEqual([r.why, r.real, r.touch, r.realR], [0, 0, 0, -1]);
});

// rules.md 2026-10-27 05:05, rule 1: a stop is one tick past its extreme, never rounded to the tick grid, only the float error
// of the sum removed (touches.js cleanPrice), as the touch table builds it
test("the stop is one tick past the extreme, never put on the tick grid", () => {
  const t0 = T("2024-01-10T15:00"), rows = [];
  // an extreme off the grid of the coin's tick, as CRV after 2025-05-08: low 99.4 and high 100.6 on a tick of 1
  for (let i = 0; i < 15; i++) rows.push([100, i === 7 ? 100.6 : 100.2, i === 3 ? 99.4 : 99.8, 100]);
  rows.push([100, 100, 100, 100]);
  const c = minutes(t0, rows), sigAt = t0 + 15 * MIN;
  assert.strictEqual(R.stopOf(c, 1, sigAt, 1), 98.4);
  assert.strictEqual(R.stopOf(c, -1, sigAt, 1), 101.6);
  // a float error of the sum is removed: 0.3 minus a tick of 0.1 is 0.2, not 0.19999999999999998
  const f = [];
  for (let i = 0; i < 15; i++) f.push([0.5, 0.6, 0.3, 0.5]);
  f.push([0.5, 0.5, 0.5, 0.5]);
  const cf = minutes(t0, f);
  assert.strictEqual(R.stopOf(cf, 1, sigAt, 0.1), 0.2);
  assert.strictEqual(R.stopOf(cf, -1, sigAt, 0.1), 0.7);
  assert.strictEqual(R.stopOf(c, 1, sigAt, 1), X.cleanPrice(99.4 - 1));
});

// the naive walk: minute after minute from the fill, the stop first in every minute
function naive(c, sigAt, dir, tick) {
  let ia = c.idx(sigAt - 15 * MIN);
  const iz = c.idx(sigAt);
  let ext = dir === 1 ? Infinity : -Infinity;
  for (; ia < iz; ia++) ext = dir === 1 ? Math.min(ext, c.low[ia]) : Math.max(ext, c.high[ia]);
  const stop = ext - dir * tick, i0 = iz;
  if (i0 >= c.n) return null;
  const fill = c.open[i0];
  if (dir * (fill - stop) <= 0) return null;
  const risk = dir * (fill - stop);
  const walk = (tgt) => {
    for (let j = i0; j < c.n; j++) {
      if (dir === 1 ? c.low[j] <= stop : c.high[j] >= stop) return 0;
      if (dir === 1 ? c.high[j] >= tgt : c.low[j] <= tgt) return 1;
    }
    return NaN;
  };
  return R.TARGETS.map((Tg) => { const tgt = fill + dir * Tg * risk; return { real: walk(tgt + dir * tick), touch: walk(tgt) }; });
}

test("500 random plays agree with the naive walk at every target, touch and real fills", () => {
  const rand = R.rng(7), ri = (a, b) => a + Math.floor(rand() * (b - a + 1)), t0 = T("2024-01-10T00:00"), rows = [];
  let p = 1000;
  for (let i = 0; i < 4000; i++) { const o = p, cl = o + ri(-3, 3); rows.push([o, Math.max(o, cl) + ri(0, 2), Math.min(o, cl) - ri(0, 2), cl]); p = cl; }
  const c = minutes(t0, rows);
  let checked = 0, touchOnly = 0;
  for (let k = 0; k < 500; k++) {
    const sigAt = t0 + 5 * MIN * ri(4, 700);
    const sides = R.playClose(c, { sigAt, sigClose: c.close[c.idx(sigAt) - 1], winClose: sigAt + 60 * MIN, tick: 1 });
    for (const side of sides) {
      const want = naive(c, sigAt, side.dir, 1);
      side.out.forEach((r, j) => {
        if (!want) { assert.ok(r.why, "no trade expected"); return; }
        const w = want[j];
        if (Number.isNaN(w.real) || Number.isNaN(w.touch)) { if (Number.isNaN(w.real)) assert.strictEqual(r.why, 12); return; }
        assert.strictEqual(r.why, 0);
        assert.strictEqual(r.real, w.real, `real at ${R.TARGETS[j]}R, close ${k}`);
        assert.strictEqual(r.touch, w.touch, `touch at ${R.TARGETS[j]}R, close ${k}`);
        checked++;
        if (r.touch && !r.real) touchOnly++;
      });
    }
  }
  assert.ok(checked > 4000, `${checked} checked`);
  assert.ok(touchOnly > 0, "some targets touched and never traded through");
});

test("the tallies sum the plays per window and side", () => {
  const t = R.newTally();
  R.addPlay(t, 5, { dir: 1, yours: 1, out: R.TARGETS.map((Tg) => ({ why: 0, real: 1, touch: 1, tie: 0, realR: Tg, touchR: Tg })) });
  R.addPlay(t, 5, { dir: -1, yours: 0, out: R.TARGETS.map(() => ({ why: 0, real: 0, touch: 1, tie: 1, realR: -1, touchR: 1.5 })) });
  R.addPlay(t, 9, { dir: -1, yours: 0, out: R.TARGETS.map(() => ({ why: 14 })) });
  const all = R.sumCells([t.byWin[5].long, t.byWin[5].short, t.byWin[9].short]);
  assert.deepStrictEqual([all[1].trades, all[1].real, all[1].touch, all[1].ties], [2, 1, 2, 1]);
  assert.strictEqual(t.yours[1].trades, 1);
  assert.strictEqual(t.why["1.5|14"], 1);
  const line = R.lineOf(all)[1];
  assert.strictEqual(line.breakEven, 0.4);
  assert.strictEqual(line.real.rate, 0.5);
});
