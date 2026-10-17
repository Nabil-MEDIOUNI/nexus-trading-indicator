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
