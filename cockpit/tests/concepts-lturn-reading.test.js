// The chart reading of the liquidity turn at its CHoCH close (research/autopsy/09_concepts/02_common/lturn_reading.js,
// rules.md 2026-11-04 00:45 point 3), on the hand made touch of tests/concepts-reading-fixture.js: the Asia high at 1010 taken
// at 08:07 UTC and turned by a CHoCH closed a little later. Every value comes from what was known at the CHoCH close (a candle
// after it changes nothing, the touch candle's volume included), a row with no CHoCH is all unknown, the take itself is not
// one of its own earlier touches, and reading.js's own rows are the same bytes as before lturn_reading.js was written.
//   node --test cockpit/tests/concepts-lturn-reading.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const R = require("../research/autopsy/09_concepts/02_common/reading.js");
const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");
const LR = require("../research/autopsy/09_concepts/02_common/lturn_reading.js");
const F = require("./concepts-reading-fixture.js");

const { T, tmin, TT, M5, M15, DAY, MIN } = F;
const same = (a, b) => (Number.isNaN(a) && Number.isNaN(b)) || a === b;
// one lturn row: the Asia high taken at 08:07, the turn (short), its CHoCH closed at tc
const rowOf = (tc, o = {}) => Object.assign({ rowWhy: 0, tChoch: tmin(tc), tTake: tmin(TT), levelSide: 1, side: -1, levelPrice: 1010, levelName: LT.ALL_LEVELS.indexOf("Asia high") + 1 }, o);
function readLt(ctx, facts) {
  const { rows, n } = LR.build(ctx, facts);
  return Array.from({ length: n }, (_, r) => Object.fromEntries(LR.COLS.map((c, k) => [c, rows[r * LR.NC + k]])));
}

// sha256 of reading.js build on the hand made touches, taken before lturn_reading.js and the readAt split were written
test("reading.js's own rows are unchanged", () => {
  const h = (ctx) => { const { rows } = R.build(ctx); return crypto.createHash("sha256").update(Buffer.from(rows.buffer)).update(R.COLS.join(",")).digest("hex"); };
  assert.strictEqual(h(F.scenario()), "73549fc9b5671401e569c66d80da8bd26d41323daa23581d1bcdc08e17f1e082");
  const c = F.scenario(); c.b1d = F.dailyWave();
  assert.strictEqual(h(c), "53af2a91f45c4121536413915a2275f47ca59d2bec52f291d77e73a114a8faee");
});

test("a CHoCH closed at 08:10 reads the 08:05 candle, the take's own candle closed by then", () => {
  const [row] = readLt(F.scenario(), [rowOf(T("2024-01-10T08:10"))]);
  assert.strictEqual(row.tTouch, tmin(T("2024-01-10T08:10")));
  assert.strictEqual(row.row5, F.scenario().tab5.times.indexOf(T("2024-01-10T08:05")));
  assert.strictEqual(row.sw_1w, -1, "the 08:05 row's Weekly swing");
  assert.ok(Number.isNaN(row.sw_1d), "the 08:05 row holds no Daily swing");
  assert.strictEqual(row.volTouch, 0, "the take's 08:05 candle, relVol 1.0, closed at 08:10");
  assert.strictEqual(row.srReachedSig_cont, row.srReached);
  assert.strictEqual(row.srReachedSig_rev, row.srReached);
  assert.strictEqual(row.w, 3, "London holds 08:10");
  assert.strictEqual(row.levelSide, 1);
  assert.strictEqual(row.side, -1);
});

test("a 1m CHoCH closed at 08:08 reads the 08:00 candle and not the take's candle still forming", () => {
  const ctx = F.scenario();
  const [row] = readLt(ctx, [rowOf(T("2024-01-10T08:08"))]);
  assert.strictEqual(row.row5, ctx.tab5.times.indexOf(T("2024-01-10T08:00")));
  assert.ok(Number.isNaN(row.volTouch), "the 08:05 candle closes at 08:10, after the CHoCH");
  // the reading of the touch at 08:07 reads the same 08:00 row: the columns of that row agree
  R.prepare(ctx);
  const out = new Float32Array(R.NC);
  R.readOne(ctx, 12, out, 0);
  for (const c of ["sw_1w", "sw_1d", "in_1d", "ema_4h", "align", "alignDir", "agree_4h", "agree_1h", "dayPos", "todayPos", "boxPD", "boxPDBias", "dailyNear", "eq", "age", "weekday", "vol", "rsi15", "boxRange", "w"]) {
    assert.ok(same(row[c], out[R.CI[c]]), `${c}: ${row[c]} against the touch's ${out[R.CI[c]]}`);
  }
  // the columns of each timeframe: the PDH 0.40 percent away (band 2), the Weekly high taken, no 4H level. The 4H channel's
  // edge 1009.5 sits at or below the high, the 1H one at 1020 does not, no Daily candles
  assert.deepStrictEqual(R.EXTRA_COLS.map((c) => row[c]), [2, 0, 0, 0, 1, 0]);
  assert.strictEqual(row.dailyNear, 2);
  assert.strictEqual(row.srReached, 1);
});

test("the take is not one of its own earlier touches", () => {
  // at 08:10 London holds the 4H high touched at 08:00 and the take at 08:07: one level on the way, not two
  const ctx = F.scenario();
  // the take's own touch decided at 08:09 as a reversal: still not the last take before this one, which is the 4H high at
  // 08:00 decided at 08:10 as a continuation
  Object.assign(ctx.ttRows[12], { firstSide: 2, tSignal5: tmin(T("2024-01-10T08:09")) });
  const [row] = readLt(ctx, [rowOf(T("2024-01-10T08:10"))]);
  assert.strictEqual(row.onTheWay, 1);
  assert.strictEqual(row.lastTake, 1);
});

test("a row with no CHoCH is all unknown", () => {
  const [row] = readLt(F.scenario(), [rowOf(T("2024-01-10T08:10"), { rowWhy: 1, tChoch: NaN })]);
  for (const c of LR.COLS) if (!LR.TAIL.includes(c)) assert.ok(Number.isNaN(row[c]), `${c} is ${row[c]}`);
  assert.deepStrictEqual([row.levelSide, row.side], [1, -1]);
});

test("a chart level of LTA has no touch event: no box and no age", () => {
  const name = LT.ALL_LEVELS.find((x) => x.startsWith("SW1h"));
  const [row] = readLt(F.scenario(), [rowOf(T("2024-01-10T08:10"), { levelName: LT.ALL_LEVELS.indexOf(name) + 1 })]);
  for (const c of ["boxPD", "boxPDBias", "boxRange", "age"]) assert.ok(Number.isNaN(row[c]), `${c} is ${row[c]}`);
  assert.strictEqual(row.onTheWay, 2, "the Asia high's touch is now another level taken on the way");
  assert.strictEqual(row.sw_1w, -1);
});

test("the cut rule: everything after the CHoCH close changed, every column stays the same", () => {
  const TC = T("2024-01-10T08:10");
  const facts = [rowOf(TC), rowOf(T("2024-01-10T08:08")), rowOf(TC, { side: 1 })];
  const base = readLt(F.scenario(), facts);
  const ctx = F.scenario();
  const after = (t, ms) => t + ms > TC;
  ctx.tab5.times.forEach((t, r) => { if (after(t, M5)) ctx.tab5.rows[r] = { close: 500, sw_1w: 1, sw_1d: -1, sw_4h: 1, sw_1h: -1, sw_15m: -1, in_4h: 1, dayPos: -3, todayPos: 9, relVol: 9, weekday: 6, srInside_1h: 1, srInside_4h: 1, fvgAbove_1h: 0.1, eqhDist_own: 0.1, liqAbove_1h: 0.05, pdlDist: 0.01, pdlTaken: 0 }; });
  ctx.tab15.times.forEach((t, r) => { if (after(t, M15)) ctx.tab15.rows[r] = { close: 500, rsi: 5, fvgBelow_own: -0.01 }; });
  ctx.tab1d.times.forEach((t, r) => { if (after(t, DAY)) ctx.tab1d.rows[r] = { close: 500, fvgAbove_own: 0.01 }; });
  for (const b of ctx.b5) if (after(b.time, M5)) Object.assign(b, { high: 2000, low: 10, close: 3 });
  ctx.fvg5.push({ dir: 1, knownAt: TC + MIN });
  // the 4H low touched at 08:20 moves to 08:11, decided after the CHoCH, and a level born after it
  ctx.touches[13].tTouch = TC + MIN;
  Object.assign(ctx.ttRows[13], { whipsaw: 1, tSignal5: tmin(TC + 2 * MIN), sig_cont_N1: tmin(TC + 3 * MIN) });
  ctx.levels.push({ id: "Y|1", price: 1010.1, born: TC + MIN, expire: TC + DAY, touch: null });
  const cut = readLt(ctx, facts);
  for (let r = 0; r < facts.length; r++) for (const c of LR.COLS) assert.ok(same(base[r][c], cut[r][c]), `row ${r} ${c} changed: ${base[r][c]} then ${cut[r][c]}`);
});

test("the facts of an lturn table are read piece by piece", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lturn-reading-")), cols = ["coin"].concat(LR.LT_COLS, ["g3T"]);
  try {
    const n = 5, a = new Float32Array(n * cols.length);
    for (let r = 0; r < n; r++) cols.forEach((c, k) => { a[r * cols.length + k] = r * 100 + k; });
    const file = path.join(dir, "t.f32");
    fs.writeFileSync(file, Buffer.from(a.buffer));
    const got = Array.from(LR.factsOf(file, { n, cols }, 2));
    assert.strictEqual(got.length, n);
    got.forEach((f, r) => LR.LT_COLS.forEach((c) => assert.strictEqual(f[c], r * 100 + cols.indexOf(c))));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the blocks written to a sink are the rows of one array", () => {
  const facts = [rowOf(T("2024-01-10T08:10")), rowOf(T("2024-01-10T08:08")), rowOf(T("2024-01-10T08:10"), { rowWhy: 2 })];
  const whole = LR.build(F.scenario(), facts).rows, parts = [];
  const got = LR.build(F.scenario(), facts, (rows) => parts.push(Float32Array.from(rows)), 2);
  assert.strictEqual(got.n, 3);
  assert.deepStrictEqual(Buffer.concat(parts.map((p) => Buffer.from(p.buffer))), Buffer.from(whole.buffer));
});
