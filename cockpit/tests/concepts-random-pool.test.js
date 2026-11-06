// The matched random pool of the killzone research (research/autopsy/09_concepts/02_common/random_pool.js, rules.md 2026-10-31
// 18:00 part 2): the stop distances and their bins on a made up close, a play's outcome equal to resolve of playOne for the
// same trade, the seed drawing the same closes twice, the edges of binOf, a silence making a play unknown, and the summary's
// stratum counts adding up to the table.
//   node --test cockpit/tests/concepts-random-pool.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const P = require("../research/autopsy/09_concepts/02_common/random_pool.js");
const R = require("../research/autopsy/09_concepts/02_common/random.js");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");

const MIN = 60000, M5 = 5 * MIN, DAY = 1440 * MIN;
const T = (s) => Date.parse(s + ":00Z");
function minutes(t0, rows) { return X.minutesOf(rows.map(([o, h, l, c], i) => ({ time: t0 + i * MIN, open: o, high: h, low: l, close: c }))); }

// 15 quiet minutes with a range of 2 (99 to 101), then the fill at 100
function quiet(t0, after) {
  const rows = [];
  for (let i = 0; i < 15; i++) rows.push([100, 101, 99, 100]);
  return minutes(t0, rows.concat(after));
}

test("the stops sit the multiples of the 15 minute range from the fill, each in its own bin", () => {
  const t0 = T("2024-01-10T15:00"), sigAt = t0 + 15 * MIN, after = [];
  for (let i = 0; i < 60; i++) after.push([100, 100.5, 99.5, 100]);
  const c = quiet(t0, after);
  assert.strictEqual(P.range15Of(c, sigAt), 2);
  const [long, short] = P.playPool(c, { sigAt, sigClose: 100, winClose: t0 + 120 * MIN, tick: 0.1 });
  assert.deepStrictEqual(long.plays.map((p) => p.stop), [99.3, 98.5, 97, 94, 88, 76]);
  assert.deepStrictEqual(short.plays.map((p) => p.stop), [100.7, 101.5, 103, 106, 112, 124]);
  for (const side of [long, short]) for (const p of side.plays) assert.strictEqual(P.binOf(Math.abs(100 - p.stop), side.range15), p.bin);
  // P2: the long's stop at 99 minus a tick, 1.1 under the fill, 0.55 times the range: bin 1
  assert.strictEqual(long.p2Bin, 1);
  assert.strictEqual(short.p2Bin, 1);
});

test("binOf gives each edge to the lower bin and nothing for no distance or no range", () => {
  assert.strictEqual(P.binOf(0.5, 1), 0);
  assert.strictEqual(P.binOf(0.5000001, 1), 1);
  assert.strictEqual(P.binOf(1, 1), 1);
  assert.strictEqual(P.binOf(2, 1), 2);
  assert.strictEqual(P.binOf(4, 1), 3);
  assert.strictEqual(P.binOf(8, 1), 4);
  assert.strictEqual(P.binOf(8.0001, 1), 5);
  assert.strictEqual(P.binOf(0.01, 1), 0);
  assert.ok(Number.isNaN(P.binOf(0, 1)));
  assert.ok(Number.isNaN(P.binOf(-1, 1)));
  assert.ok(Number.isNaN(P.binOf(1, 0)));
  assert.ok(Number.isNaN(P.binOf(1, NaN)));
  P.MULTS.forEach((m, k) => assert.strictEqual(P.binOf(m * 3.7, 3.7), k));
});

// made up minutes: a seeded walk on a 0.1 tick
function walkRows(t0, n, seed) {
  const rand = R.rng(seed), rows = [];
  let p = 100;
  for (let i = 0; i < n; i++) {
    const o = p;
    p = Math.round((p + (rand() - 0.5) * 2) * 10) / 10;
    const h = Math.round((Math.max(o, p) + rand()) * 10) / 10, l = Math.round((Math.min(o, p) - rand()) * 10) / 10;
    rows.push({ time: t0 + i * MIN, open: o, high: h, low: l, close: p });
  }
  return rows;
}
const bars5 = (rows) => E.aggregate(rows, M5).map((b) => ({ t: b.time, c: b.close }));

test("every stored play equals resolve of playOne for the same trade", () => {
  const t0 = T("2024-03-01T00:00"), rows = walkRows(t0, 4 * 1440, 7), c = X.minutesOf(rows), b5 = bars5(rows);
  const wins = E.windowsBetween(t0 - 3 * DAY, t0 + 7 * DAY).sort((a, b) => a.open - b.open);
  const idx = R.drawDistinct(R.rng(P.streamSeed("ETH")), b5.length - 300, 120).map((i) => i + 10);
  const tab = P.buildTable(c, b5, idx, wins, 0.1);
  assert.strictEqual(tab.n, idx.length * 12);
  let r = 0, trades = 0;
  for (const i of idx) {
    const sigAt = b5[i].t + M5, rg = P.range15Of(c, sigAt), fill = c.open[c.idx(sigAt)];
    for (const dir of [1, -1]) for (let k = 0; k < P.MULTS.length; k++, r++) {
      const o = r * P.NC, w = R.windowOf(wins, b5[i].t);
      const stop = X.cleanPrice(fill - dir * P.MULTS[k] * rg);
      const b = X.playOne(c, { dir, sigAt, delay: 0, limit: NaN, stop, winClose: w.close, tick: 0.1, level: b5[i].c });
      assert.strictEqual(tab.data[o + P.CI.sig], (sigAt - X.EPOCH) / MIN);
      assert.strictEqual(tab.data[o + P.CI.w], w.w);
      assert.strictEqual(tab.data[o + P.CI.day], (Date.parse(w.day + "T00:00:00Z") - X.EPOCH) / DAY);
      assert.strictEqual(tab.data[o + P.CI.day], P.dayOf(b5[i].t));
      assert.strictEqual(tab.data[o + P.CI.side], dir);
      assert.strictEqual(tab.data[o + P.CI.bin], k);
      assert.strictEqual(tab.data[o + P.CI.yours], b.why ? 0 : b.yours);
      P.TARGETS.forEach((TT) => {
        const x = X.resolve(b, dir, TT), nm = String(TT).replace(".", "_");
        const won = tab.data[o + P.CI[`won_${nm}`]], RR = tab.data[o + P.CI[`R_${nm}`]];
        assert.strictEqual(tab.data[o + P.CI[`why_${nm}`]], x.why || 0);
        if (x.why) { assert.ok(Number.isNaN(won)); return; }
        trades++;
        assert.strictEqual(won, x.won);
        assert.strictEqual(RR, Math.fround(x.R));
      });
    }
  }
  // the wide stops of a four day walk often stay open to the end of its candles (12), the rest are trades
  assert.ok(trades > 0.5 * tab.n * P.TARGETS.length, `${trades} trades`);
});

test("the seed draws the same closes twice and another coin draws others", () => {
  const a = R.drawDistinct(R.rng(P.streamSeed("BTC")), 260000, 2000), b = R.drawDistinct(R.rng(P.streamSeed("BTC")), 260000, 2000);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(P.streamSeed("BTC"), 20261031);
  assert.strictEqual(P.streamSeed("JTO"), 20261031 + 14);
  assert.notDeepStrictEqual(a, R.drawDistinct(R.rng(P.streamSeed("ETH")), 260000, 2000));
});

test("a silence after the fill makes a play not decided before it unknown", () => {
  const t0 = T("2024-01-10T15:00"), sigAt = t0 + 15 * MIN, after = [];
  for (let i = 0; i < 40; i++) after.push([100, 100.5, 99.5, 100]);
  const c = quiet(t0, after);
  c.silences = [[sigAt + 20 * MIN, sigAt + 40 * MIN]];
  const [long] = P.playPool(c, { sigAt, sigClose: 100, winClose: t0 + 120 * MIN, tick: 0.1 });
  // the 0.35 stop (99.3) is never hit by lows of 99.5 and the 1.2R target (100.84) never reached: unknown
  const g = long.plays[0].out[P.TARGETS.indexOf(1.2)];
  assert.strictEqual(g.why, 15);
  // without the silence the same play is unresolved within its candles (12), not unknown
  c.silences = [];
  assert.strictEqual(P.playPool(c, { sigAt, sigClose: 100, winClose: t0 + 120 * MIN, tick: 0.1 })[0].plays[0].out[P.TARGETS.indexOf(1.2)].why, 12);
});

test("the summary's stratum counts add up to the table", () => {
  const t0 = T("2024-03-01T00:00"), tables = [];
  for (const [coin, seed] of [["BTC", 3], ["SOL", 5]]) {
    const rows = walkRows(t0, 3 * 1440, seed), c = X.minutesOf(rows), b5 = bars5(rows);
    const wins = E.windowsBetween(t0 - 3 * DAY, t0 + 6 * DAY).sort((a, b) => a.open - b.open);
    const idx = R.drawDistinct(R.rng(P.streamSeed(coin)), b5.length - 200, 80).map((i) => i + 10);
    tables.push(Object.assign({ coin }, P.buildTable(c, b5, idx, wins, 0.1)));
  }
  const s = P.summarize(tables);
  const col = Object.fromEntries(s.strataCols.map((n, i) => [n, i]));
  for (const TT of P.TARGETS) {
    const nm = String(TT).replace(".", "_"), rows = s.strata.filter((x) => x[col.target] === TT);
    let trades = 0, wins = 0;
    for (const t of tables) for (let r = 0; r < t.n; r++) { const v = t.data[r * P.NC + P.CI[`won_${nm}`]]; if (!Number.isNaN(v)) { trades++; wins += v; } }
    assert.strictEqual(rows.reduce((a, x) => a + x[col.trades], 0), trades);
    assert.strictEqual(rows.reduce((a, x) => a + x[col.wins], 0), wins);
    assert.strictEqual(rows.reduce((a, x) => a + x[col.trades] + x[col.unknown] + x[col.noTrade], 0), tables.reduce((a, t) => a + t.n, 0));
  }
  // the check reads random.js's tallies window by window
  const rnd = { seed: R.SEED, set: "discovery", tally: R.newTally() };
  const k = P.p2Check("BTC", tables[0].data, tables[0].n, rnd);
  assert.strictEqual(k.perWindow.length, E.WINDOWS.length);
  assert.ok(k.inAll.poolTrades > 0);
});
