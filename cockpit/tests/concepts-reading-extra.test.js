// The six columns of each level and timeframe on their own (rules.md 2026-11-04 01:01 point 1) and the reading of the 26 other
// chart levels' touches (point 4), cockpit/research/autopsy/09_concepts/02_common/reading.js build({ extra, chart }), on the
// hand made touches of tests/concepts-reading-fixture.js. Run: node --test cockpit/tests/concepts-reading-extra.test.js
const test = require("node:test");
const assert = require("node:assert");
const R = require("../research/autopsy/09_concepts/02_common/reading.js");
const F = require("./concepts-reading-fixture.js");

const NE = R.EXTRA_COLS.length;
const ctxOf = (wave) => { const c = F.scenario(); if (wave) c.b1d = F.dailyWave(); return c; };
const cell = (b, i, name) => b.rows[i * R.NC + R.CI[name]];
const ex = (b, i, name) => b.extra[i * NE + R.EXTRA_COLS.indexOf(name)];

test("the reading table's own rows are the same with or without the six columns", () => {
  for (const wave of [false, true]) {
    const a = R.build(ctxOf(wave)), b = R.build(ctxOf(wave), { extra: true });
    assert.deepStrictEqual(Buffer.from(b.rows.buffer), Buffer.from(a.rows.buffer));
    assert.strictEqual(a.extra, null);
    assert.strictEqual(b.extra.length, b.n * NE);
  }
});

test("each level and timeframe on its own folds into the reading's one column", () => {
  let seen = 0;
  for (const wave of [false, true]) {
    const b = R.build(ctxOf(wave), { extra: true });
    for (let i = 0; i < b.n; i++) {
      // dailyNear is the nearest of the previous Daily, 4H and Weekly level's bands, srReached any of the three channels
      assert.strictEqual(cell(b, i, "dailyNear"), Math.max(ex(b, i, "near_PD"), ex(b, i, "near_P4H"), ex(b, i, "near_PW")), `row ${i}`);
      assert.strictEqual(cell(b, i, "srReached"), Math.max(ex(b, i, "srReached_1h"), ex(b, i, "srReached_4h"), ex(b, i, "srReached_1d")), `row ${i}`);
      if (cell(b, i, "dailyNear") > 0) seen++;
    }
  }
  assert.ok(seen > 0, "the fixture holds a near level");
  // the Daily channel the wave draws is reached on its own column
  const b = R.build(ctxOf(true), { extra: true }), i = Array.from({ length: b.n }, (_, k) => k).find((k) => cell(b, k, "srReached") === 1);
  assert.strictEqual(ex(b, i, "srReached_1d"), 1);
  assert.strictEqual(ex(R.build(ctxOf(false), { extra: true }), i, "srReached_1d"), 0);
});

test("a chart level's touch is read in the events' context, never one of its touches", () => {
  const ctx = ctxOf(true), b = R.build(ctx, { extra: true });
  const i = 12, e = ctx.touches[i];
  // the same moment as a chart touch: no level of the events (no box, no age), its own row of a touchesc table
  const chartTouch = { level: null, name: "FVG1h_above", levelKind: "chart", side: e.side, price: e.price, w: e.w, day: e.day, tTouch: e.tTouch };
  const tt = { n: 1, get: (r, name) => ctx.tt.get(i, name) };
  const c = R.build(ctxOf(true), { extra: true, chart: { touches: [chartTouch], tt } });
  assert.strictEqual(c.n, 1);
  assert.ok(Number.isNaN(cell(c, 0, "age")), "no age: the events hold no such level");
  // what a moment reads of the candles is the same: the bias, the location, the channels, the six columns
  for (const name of ["sw_1d", "sw_4h", "dayPos", "dailyNear", "srReached", "rsi15"]) assert.strictEqual(cell(c, 0, name), cell(b, i, name), name);
  for (const name of R.EXTRA_COLS) assert.strictEqual(ex(c, 0, name), ex(b, i, name), name);
});
