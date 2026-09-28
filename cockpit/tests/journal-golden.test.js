// Golden trade from the journal: ALGOUSD, London, 2026-09-19. The trader took a long after London swept the Asia low and a 15m CHoCH formed.
// Trader levels: entry 0.0968, stop 0.09559, target 0.09985, 2.52R, won. The old order block and FVG engine (2026-09-19-b) did not detect it.
// Engine 2026-09-19-d (killzone sweep then CHoCH, no zones) must find it with the default settings. Candle data is saved in fixtures/.

const test = require("node:test");
const assert = require("node:assert");
const S = require("../engine/detector.js");
const data = require("./fixtures/kraken-algo-2026-09-19.json");

const FROM = Date.UTC(2026, 8, 19, 6, 0), UNTIL = Date.UTC(2026, 8, 19, 9, 0);
const londonLongs = (styles, opts) => {
  const c = S.prepare(data, Object.assign({ fee: 0.0005 }, opts));
  return S.scan(c, styles, { fromTime: FROM }).setups.filter((s) => s.sess === "London" && s.dir === 1 && s.time < UNTIL);
};

test("the old order block and FVG rules did not detect the ALGO London long (the miss the journal recorded)", () => {
  assert.strictEqual(londonLongs(S.STYLES_ZONES, { gateMode: "full", stopMode: "zoneEdge", sessionTargets: false }).length, 0);
});

test("the default rules detect it: sweep of the Asia low, 15m CHoCH, stop under the sweep", () => {
  const found = londonLongs([S.STYLE_SWEEP], {});
  assert.strictEqual(found.length, 1, "one trade per killzone and direction");
  const s = found[0];
  assert.strictEqual(s.styleId, "killzone-sweep");
  assert.strictEqual(s.execTf, "m15");
  assert.strictEqual(new Date(s.time).toISOString(), "2026-09-19T08:15:00.000Z", "the CHoCH candle that closes at 10:30 Berlin");
  assert.ok(Math.abs(s.entry - 0.09711) < 1e-9);
  assert.ok(s.stop < 0.09562 && s.stop > 0.0955, "stop just beyond the sweep low 0.09562, got " + s.stop);
  assert.ok(Math.abs(s.rewardR - (2.5 + s.feeR)) < 1e-9, "default target is 2.5R after the fee (engine 2026-09-24-b)");
  assert.ok(Math.abs(s.rewardR - s.feeR - 2.5) < 1e-9, "a win pays 2.5R net, close to the trader's own 2.52R");
  assert.strictEqual(s.grade, "A+", "the 4H swing was still down when a long formed");
  assert.strictEqual(s.outcome, "win");
  assert.ok(/Asia low/.test(s.sweptLabel));
  assert.strictEqual(s.zone.kind, "sweep");
});

test("with the level target option the target is the Asia high, like the trader's box", () => {
  const found = londonLongs([S.STYLE_SWEEP], { targetMode: "level" });
  assert.strictEqual(found.length, 1);
  assert.ok(Math.abs(found[0].target - 0.09988) < 1e-9);
  assert.strictEqual(found[0].targetKind, "Asia high");
  assert.ok(found[0].rewardR >= 1.5);
});

test("no order block or FVG is used by the default style", () => {
  const c = S.prepare(data, {});
  S.scan(c, [S.STYLE_SWEEP], { fromTime: FROM });
  assert.strictEqual(c._linked, undefined, "no zone was linked or scanned");
});
