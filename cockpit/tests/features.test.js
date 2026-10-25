// The master dataset's features (D142, engine/features.js): every value of a candle is known at its close. The cut test: the row
// of a candle computed from the candles cut at its close equals the row from the whole history (NaN equal to NaN), on sampled
// candles of 5m, 15m and 1H; the columns and the dictionary agree; the windows and sessions follow the New York clock.
// Run: node --test cockpit/tests/features.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const Fe = require("../engine/features.js");
const H = require("../research/lib/harness.js");

const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "killzone-trades.json"), "utf8"));
const setOf = (f, cut = Infinity) => {
  const keep = (b, ms) => b.filter((x) => x.time + ms <= cut);
  const b5 = keep(bars(f.b5), 5 * 60000);
  return { "5m": b5, "15m": keep(H.aggregate(bars(f.b5), 15), 15 * 60000), "1h": keep(bars(f.b1h), 3600000), "4h": keep(bars(f.h4), 4 * 3600000), "1d": keep(bars(f.d1), 86400000), "1w": keep(bars(f.w1), 7 * 86400000) };
};
const same = (a, b) => (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) <= Math.abs(b) * 1e-6 + 1e-9;

test("the columns are the data dictionary, each with its meaning, no name twice", () => {
  const names = Fe.COLUMNS.map((c) => c.name);
  assert.strictEqual(new Set(names).size, names.length);
  assert.ok(Fe.COLUMNS.every((c) => c.what && c.what.length > 5));
  assert.ok(names.includes("sw_4h") && names.includes("fvgAbove_1h") && names.includes("kzBeforeDid") && names.includes("srInside_15m"));
});

for (const tf of ["5m", "15m", "1h"]) {
  test(`the cut test on ${tf}: a candle's row from the candles cut at its close equals the row from the whole history`, () => {
    const f = FIX[1], full = Fe.table(setOf(f), tf, { from: f.from, to: f.to });
    assert.ok(full.n > 20, `${full.n} rows`);
    const ms = Fe.TF_MS[tf], picks = [3, Math.floor(full.n / 3), Math.floor(full.n / 2), full.n - 2];
    for (const r of picks) {
      const row = Fe.rowOf(full, r), T = row.time + ms;
      const cut = Fe.table(setOf(f, T), tf, { from: row.time, to: row.time + 1 }), r2 = Fe.rowOf(cut, 0);
      assert.strictEqual(cut.n, 1);
      assert.strictEqual(r2.time, row.time, "the time is exact (whole minutes since 2017 in 32 bits)");
      for (const c of full.cols) assert.ok(same(r2[c], row[c]), `${tf} ${new Date(row.time).toISOString()} ${c}: cut ${r2[c]} full ${row[c]}`);
    }
  });
}

test("the windows and sessions on the New York clock, the killzone before and what it did", () => {
  const f = FIX.find((x) => x.day === "2026-10-05"), t = Fe.table(setOf(f), "5m", { from: f.from, to: f.to });
  // Monday 5 Oct 2026, summer time: London 02:00 New York is 06:00 UTC
  const at = (iso) => { const T = Date.parse(iso); for (let r = 0; r < t.n; r++) { const x = Fe.rowOf(t, r); if (x.time === T) return x; } return null; };
  const ldn = at("2026-10-05T06:00:00.000Z"), ny = at("2026-10-05T13:30:00.000Z"), pm = at("2026-10-05T17:30:00.000Z");
  assert.strictEqual(ldn.window, 2); assert.strictEqual(ldn.minIntoWindow, 0); assert.strictEqual(ldn.weekday, 1);
  assert.strictEqual(ny.window, 4); assert.strictEqual(ny.kzBefore, 2); assert.ok([0, 1, 2, 3].includes(ny.kzBeforeDid), "London's label known by New York AM");
  assert.strictEqual(pm.window, 6); assert.strictEqual(pm.kzBefore, 4);
  // the Asia range of the day stands at London's open, with its distances on the right sides
  assert.ok(ldn.asiaHighDist > 0 || ldn.asiaHighTaken === 1); assert.ok(ldn.asiaLowDist < 0 || ldn.asiaLowTaken === 1);
  assert.ok(Number.isNaN(ldn.londonHighDist), "London's own range is unknown while London runs");
});

test("a level is standing until price trades beyond it, and the zones keep their sides", () => {
  const f = FIX[0], t = Fe.table(setOf(f), "15m", { from: f.from, to: f.to });
  let seen = 0;
  for (let r = 0; r < t.n; r++) {
    const x = Fe.rowOf(t, r);
    if (!Number.isNaN(x.fvgAbove_own)) { assert.ok(x.fvgAbove_own > 0 && x.fvgAboveSize_own > 0); seen++; }
    if (!Number.isNaN(x.fvgBelow_own)) assert.ok(x.fvgBelow_own < 0);
    if (!Number.isNaN(x.pdhDist) && x.pdhTaken === 0) assert.ok(x.pdhDist >= -1e-6, "an untaken PDH is at or above the close");
    if (!Number.isNaN(x.srAbove_1h)) assert.ok(x.srAbove_1h > 0);
    assert.ok([0, 1, 2, 3].includes(x.inZoneKind));
  }
  assert.ok(seen > 0);
});

// D172: a zone stands until price closes through it or takes it, years later; a window of recent candles cannot know the old
// ones (the live detector read 50 days and missed trades the backtest, built from 2017, holds). The zones standing at a day from
// the whole history (zonesOf, standingAt) given as the seed make the window's rows equal the whole history's, every column.
test("the seed: a short window with the zones standing from the whole history equals the whole history on every column", () => {
  const f = FIX[1], all = setOf(f), DAY = 86400000;
  const day = f.to - 2 * DAY - ((f.to - 2 * DAY) % DAY), startOf = day - 3 * DAY;
  const full = Fe.table(all, "5m", { from: day, to: f.to });
  const short = {}; for (const [tf, b] of Object.entries(all)) short[tf] = ["1d", "1w"].includes(tf) ? b : b.filter((x) => x.time >= startOf);
  const seed = {}; for (const tf of ["5m", "15m", "1h", "4h"]) seed[tf] = Fe.standingAt(Fe.zonesOf(all[tf].filter((x) => x.time + Fe.TF_MS[tf] <= day), tf), day);
  const diff = (t) => { let n = 0; for (let r = 0; r < full.n; r++) { const a = Fe.rowOf(full, r), b = Fe.rowOf(t, r); for (const c of ["fvgAbove_own", "fvgBelow_own", "obAbove_own", "obBelow_own", "obAbove_1h", "obBelow_1h", "obAbove_4h", "obBelow_4h", "fvgAbove_4h", "fvgBelow_4h", "eqhDist_own", "eqlDist_own", "eqhDist_15m", "eqlDist_1h"]) if (!same(b[c], a[c])) n++; } return n; };
  const windowOnly = Fe.table(short, "5m", { from: day, to: f.to }), withSeed = Fe.table(short, "5m", { from: day, to: f.to, seed });
  assert.strictEqual(withSeed.n, full.n);
  assert.ok(diff(windowOnly) > 0, "the window alone misses old zones (else this test proves nothing)");
  assert.strictEqual(diff(withSeed), 0, "with the seed every zone column equals the whole history");
  // carried a day forward on the window's own candles (rollSeed), the seed is the one made from the whole history at that day
  const next = day + DAY, rolled = {}, fresh = {};
  for (const tf of ["5m", "15m", "1h", "4h"]) { rolled[tf] = Fe.rollSeed(seed[tf], short[tf], tf, next); fresh[tf] = Fe.standingAt(Fe.zonesOf(all[tf].filter((x) => x.time + Fe.TF_MS[tf] <= next), tf), next); }
  const key = (z) => JSON.stringify([z.dir, z.high, z.lo, z.hi, z.level, z.knownAt]);
  for (const tf of Object.keys(rolled)) for (const k of ["fvgs", "obs", "eqs"]) assert.deepStrictEqual(rolled[tf][k].map(key).sort(), fresh[tf][k].map(key).sort(), `${tf} ${k} rolled a day`);
});

test("the seed leaves out a zone touched before the seed's day and keeps one first touched in the day's first candle (D183)", () => {
  // D172: LTC on 2026-09-27, a 1H FVG that ended before the day stood in the seed forever and every row read it. D183 (B3): a
  // zone's end is its first touch (the open of the touching candle): touched in the 23:00 candle it is out, touched first in the
  // day's first candle (its end the day itself) it stood until then and the day's candles end it again
  const H1 = 3600000, day = Date.UTC(2026, 8, 27);
  const z = { fvgs: [{ dir: -1, lo: 72.21, hi: 72.58, knownAt: day - 5 * H1, endAt: day - H1 }, { dir: -1, lo: 72.24, hi: 74.97, knownAt: day - 99 * H1, endAt: null }, { dir: 1, lo: 70, hi: 71, knownAt: day - 9 * H1, endAt: day + H1 }, { dir: 1, lo: 69, hi: 69.5, knownAt: day - 3 * H1, endAt: day }], obs: [], eqs: [] };
  const s = Fe.standingAt(z, day);
  assert.deepStrictEqual(s.fvgs.map((x) => x.lo), [72.24, 70, 69]);
});
