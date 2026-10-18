// The autopsy program's rules module (D145, engine/autopsy-rules.js): the features are read on the trade's side (ahead is above
// the price for a buy and below it for a sell, a state is with or against the trade), the path counts the levels in the way,
// and a rule holds or not at 32 bit precision, the precision the research read. Run: node --test cockpit/tests/autopsy-rules.test.js
const test = require("node:test");
const assert = require("node:assert");
const A = require("../engine/autopsy-rules.js");

// a row of the master dataset as a map: distances in percent of the close, positive above it
const row = { fvgAbove_own: 0.4, fvgBelow_own: -0.9, fvgAboveSize_own: 0.1, fvgBelowSize_own: 0.2, obAbove_1h: 1.2, obBelow_1h: -0.3, pdhDist: 2.5, pdlDist: -1.1, pdhTaken: 0, pdlTaken: 1,
  asiaHighDist: 0.7, asiaLowDist: -0.5, asiaHighTaken: 0, asiaLowTaken: 1, sw_1h: 1, in_4h: -1, ema_1d: 0, swTrend: 1, swBias: 1, inState: 1, emaState: -1, rsi: 62, relVol: 1.4, atrPct: 0.25, dayPos: 0.2, todayPos: 0.8,
  minIntoWindow: 45, hourNY: 10.5, weekday: 2, window: 4, kzBefore: 2, kzBeforeDid: 1, inZoneKind: 1, inZoneTf: 2, inChoch: 1, chochAge_5m: 3, chochAge_1h: 7, swLegPos: 0.3 };
const get = (c) => (c in row ? row[c] : NaN);

test("ahead and behind follow the side, states are read with or against the trade", () => {
  const buy = A.features({ get, side: 1, htf: { rsi_1h: 40 }, risk: { riskPct: 0.5, stopAtr: 2 } }), sell = A.features({ get, side: -1, htf: { rsi_1h: 40 }, risk: { riskPct: 0.5, stopAtr: 2 } });
  assert.strictEqual(buy["FVG 5m distance ahead"], 0.4); assert.strictEqual(buy["FVG 5m distance behind"], 0.9);
  assert.strictEqual(sell["FVG 5m distance ahead"], 0.9); assert.strictEqual(sell["FVG 5m distance behind"], 0.4);
  assert.strictEqual(buy["previous day level ahead taken"], 0); assert.strictEqual(sell["previous day level ahead taken"], 1);
  assert.strictEqual(buy["1H swing"], 1); assert.strictEqual(sell["1H swing"], -1);
  assert.strictEqual(buy["4H internal"], -1); assert.strictEqual(sell["4H internal"], 1);
  assert.strictEqual(buy["5m RSI on the trade's side"], 12); assert.strictEqual(sell["5m RSI on the trade's side"], -12);
  assert.strictEqual(buy["1H RSI on the trade's side"], -10); assert.strictEqual(sell["1H RSI on the trade's side"], 10);
  assert.ok(Math.abs(buy["position in the previous day's range toward the trade"] - 0.2) < 1e-9 && Math.abs(sell["position in the previous day's range toward the trade"] - 0.8) < 1e-9);
  assert.strictEqual(buy.side, 1); assert.strictEqual(sell.window, 4);
  assert.ok(Number.isNaN(buy["S/R channel 1H distance ahead"]), "a level that does not exist is NaN");
});

test("the path counts the levels in the trade's direction nearer than 1.5R, in R", () => {
  // a buy with a 0.5 percent risk: ahead are the FVG at 0.4 (0.8R), the Asia high at 0.7 (1.4R), the 1H order block at 1.2 (2.4R), the PDH at 2.5 (5R)
  const p = A.path(get, 1, 0.5);
  assert.strictEqual(p.pathN, 2);
  assert.ok(Math.abs(p.nearest - 0.8) < 1e-6);
  // behind: the 1H order block at 0.3 (0.6R) is the nearest against the trade
  assert.ok(Math.abs(p.against - 0.6) < 1e-6);
  const s = A.path(get, -1, 0.5);
  assert.strictEqual(s.pathN, 2); // the order block at 0.3 (0.6R) and the Asia low at 0.5 (1R); the FVG below at 0.9 is 1.8R
  assert.ok(Math.abs(s.nearest - 0.6) < 1e-6);
  assert.ok(Number.isNaN(A.path(get, 1, NaN).pathN), "no risk, no path");
});

test("a rule holds at 32 bit precision, with absent and present, and every condition must hold", () => {
  const f = A.features({ get, side: 1, htf: {}, risk: { riskPct: 0.5, stopAtr: 2 } });
  assert.ok(A.holdsOne({ feature: "5m relative volume", op: ">", value: 1.3 }, f));
  assert.ok(A.holdsOne({ feature: "5m relative volume", op: "<=", value: 1.4 }, f), "a cut read as a float32 equals the value read as a float32");
  assert.ok(!A.holdsOne({ feature: "5m relative volume", op: ">", value: 1.4 }, f));
  assert.ok(A.holdsOne({ feature: "weekday", op: "==", value: 2 }, f));
  assert.ok(A.holdsOne({ feature: "S/R channel 1H distance ahead", op: "absent", value: 0 }, f));
  assert.ok(!A.holdsOne({ feature: "S/R channel 1H distance ahead", op: "present", value: 0 }, f));
  assert.ok(!A.holdsOne({ feature: "S/R channel 1H distance ahead", op: ">", value: 0 }, f), "a missing value holds no cut");
  assert.ok(A.holds({ conds: [{ feature: "side", op: "==", value: 1 }, { feature: "levels in the path before 1.5R", op: "<=", value: 2 }] }, f));
  assert.ok(!A.holds({ conds: [{ feature: "side", op: "==", value: 1 }, { feature: "levels in the path before 1.5R", op: "<=", value: 1 }] }, f));
});
