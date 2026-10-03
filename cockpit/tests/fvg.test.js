// Fair value gaps (engine/fvg.js): the trader's definition (D19). The engine must find exactly the gaps of the definition the
// 4-year study validated (engine/order-blocks.js findFVGs, learned from the trader's examples), know each one at the close of
// its third candle (never earlier: cut test), and end it only when a candle closes through its far edge.
// Run: node --test cockpit/tests/fvg.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const F = require("../engine/fvg.js");
const OB = require("../engine/order-blocks.js");

const DIR = path.join(__dirname, "fixtures", "tv");
const TF = { 1: 60000, 5: 300000, 15: 900000, 60: 3600000, 240: 14400000, D: 86400000, "1D": 86400000, W: 604800000, "1W": 604800000 };
const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }));

for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith(".json")).sort()) {
  const cap = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")), ms = TF[cap.resolution], b = bars(cap.candles);
  if (!ms) continue;
  test(`FVG ${cap.symbol} ${cap.resolution}: the same gaps as the validated definition, each closed through as it says`, () => {
    const ours = F.fvgs(b, ms), ref = OB.annotate(OB.findFVGs(b, ms), b, ms);
    assert.deepStrictEqual(ours.map((z) => [z.dir, z.lo, z.hi, z.t1, z.knownAt]), ref.map((z) => [z.dir, z.lo, z.hi, b[z.firstIdx].time, z.formedTime]));
    assert.deepStrictEqual(ours.map((z) => [z.firstTouchAt, z.closedThroughAt]), ref.map((z) => [z.firstTouchTime, z.closedThroughTime]));
    assert.ok(ours.length > 5, `gaps: ${ours.length}`);
  });
  test(`FVG ${cap.symbol} ${cap.resolution}: nothing known before its third candle closes (cut test)`, () => {
    const all = F.fvgs(b, ms);
    for (const k of [0.4, 0.7]) {
      const cutAt = b[Math.floor(b.length * k)].time, part = b.filter((x) => x.time + ms <= cutAt);
      const known = all.filter((z) => z.knownAt <= cutAt).map((z) => [z.dir, z.lo, z.hi, z.t1]);
      assert.deepStrictEqual(F.fvgs(part, ms).map((z) => [z.dir, z.lo, z.hi, z.t1]), known);
    }
  });
}

test("a gap whose third candle is still open is forming: shown, never touched or ended", () => {
  const ms = 60000, mk = (t, o, h, l, c) => ({ time: t * ms, open: o, high: h, low: l, close: c });
  const b = [];
  for (let i = 0; i < 20; i++) b.push(mk(i, 100, 100.2, 99.8, 100.05)); // small bodies
  b.push(mk(20, 100, 100.3, 99.9, 100.2), mk(21, 100.2, 102, 100.2, 101.9), mk(22, 101.9, 102.4, 101.5, 102.3)); // strong middle, gap 100.3 to 101.5
  const done = F.fvgs(b, ms, { now: 23 * ms + 1 }), open = F.fvgs(b, ms, { now: 22 * ms + 30000 });
  assert.deepStrictEqual(done.map((z) => [z.dir, z.lo, z.hi, z.forming]), [[1, 100.3, 101.5, false]]);
  assert.deepStrictEqual(open.map((z) => [z.dir, z.forming]), [[1, true]]);
});

test("the trader's own reading (D15, ETH 1H, 2026-09-28): the two bullish FVGs at their exact prices", () => {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "kraken-eth-1h-2026-09-28.json"), "utf8"));
  const day = F.fvgs(bars(rows), 3600000).filter((z) => z.dir === 1 && z.t1 >= Date.UTC(2026, 8, 28, 9) && z.t1 < Date.UTC(2026, 8, 28, 13));
  assert.deepStrictEqual(day.map((z) => [z.lo, z.hi]), [[2658.46, 2664.07], [2668.61, 2679.7]]);
});

test("the chart's filter (2026-10-03): nearest per side, fresh only, minimum height in ATR", () => {
  const z = (dir, lo, hi, touched, atr) => ({ dir, lo, hi, closedThroughAt: null, firstTouchAt: touched ? 1 : null, atr });
  const list = [z(1, 90, 92, false, 4), z(1, 95, 96, true, 4), z(1, 97, 97.5, false, 4), z(-1, 105, 108, false, 4), z(-1, 110, 111, false, null)];
  assert.deepStrictEqual(F.active(list, 1, 100).map((x) => x.lo), [97, 105]); // nearest per side
  assert.deepStrictEqual(F.active(list, 1, 100, { fresh: true }).map((x) => x.lo), [97, 105]); // 95 was touched
  assert.deepStrictEqual(F.active(list, 5, 100, { fresh: true }).map((x) => x.lo), [97, 90, 105, 110]);
  assert.deepStrictEqual(F.active(list, 5, 100, { fresh: true, minAtr: 0.25 }).map((x) => x.lo), [90, 105, 110]); // 0.5 < 1; no ATR yet keeps it
  assert.deepStrictEqual(F.active(list, 5, 100, { minAtr: 0 }).map((x) => x.lo), [97, 95, 90, 105, 110]);
});

test("each gap carries the ATR(14) at its third candle, null before 14 candles", () => {
  const b = Array.from({ length: 40 }, (_, i) => ({ time: i * 60000, open: 100, high: 101, low: 99, close: 100 }));
  b[30] = { time: 30 * 60000, open: 100, high: 110, low: 100, close: 110 }; b[31] = { time: 31 * 60000, open: 110, high: 112, low: 105, close: 111 };
  const g = F.fvgs(b, 60000).find((x) => x.tImpulse === 30 * 60000);
  assert.ok(g && g.atr > 2 && g.atr < 4, `atr ${g && g.atr}`);
});
