// The fib of a higher timeframe CHoCH draws the trader's leg (docs/concepts/fibonacci/rules.md, 2026-11-16 12:25 Berlin).
// The trader drew it on the Cockpit: BTC daily, the CHoCH down closing on 2026-10-08, the 1 at the 2026-10-05 high 86973.6
// (the start of the leg that broke structure), the 0 at the 2026-10-08 low 80328.6. The extreme since the last break up
// (87446.7, 2026-09-21) is not the 1. Run: node --test cockpit/tests/fib-leg.test.js
const test = require("node:test");
const assert = require("node:assert");
const M = require("../engine/market.js");
const { internalLeg } = require("../research/concepts/fib/legs.js");

// BTC daily, Kraken, 2026-09-15 to 2026-10-08: [day, open, high, low, close]
const ROWS = [
  ["2026-09-15", 78184.2, 78242.1, 74891.5, 75585.1], ["2026-09-16", 75585.1, 76475, 74957.2, 76146.1],
  ["2026-09-17", 76146.2, 77095.3, 75936.5, 76354.8], ["2026-09-18", 76354.7, 81373.8, 76231, 80878.1],
  ["2026-09-19", 80878.1, 81915, 80823.7, 81226.5], ["2026-09-20", 81234.9, 81458.4, 80101, 81164],
  ["2026-09-21", 81164, 87446.7, 80839.5, 86593.8], ["2026-09-22", 86598, 86705.3, 85100, 86196.7],
  ["2026-09-23", 86199.4, 87274.4, 83501, 84384.6], ["2026-09-24", 84384.5, 84914.8, 82832.3, 84380],
  ["2026-09-25", 84380, 85247.4, 83163.6, 84090.5], ["2026-09-26", 84090.5, 84451.3, 83777, 84426.7],
  ["2026-09-27", 84426.8, 85142.8, 84122.8, 84444.2], ["2026-09-28", 84444.2, 85060.8, 82566.4, 83462.7],
  ["2026-09-29", 83462.7, 84527.1, 82735.1, 83633.4], ["2026-09-30", 83633.5, 85604, 82920.1, 83564.7],
  ["2026-10-01", 83564.7, 85238.6, 83124.8, 84849.1], ["2026-10-02", 84849.2, 87229, 83860.7, 84503.7],
  ["2026-10-03", 84503.7, 85025.9, 84431.7, 84740], ["2026-10-04", 84740.1, 86778.1, 84706.5, 86510.4],
  ["2026-10-05", 86506.6, 86973.6, 84965.7, 85751.5], ["2026-10-06", 85751.5, 86683.4, 85110.1, 85542.1],
  ["2026-10-07", 85542, 85588.9, 82720.3, 83276.1], ["2026-10-08", 83276.1, 83467.7, 80328.6, 81683.8],
];
const bars = ROWS.map(([d, open, high, low, close]) => ({ time: Date.parse(d), open, high, low, close }));
const last = bars.length - 1;

test("the trader's daily fib: 1 at the 2026-10-05 high, 0 at the 2026-10-08 low", () => {
  const leg = internalLeg(bars, last, -1);
  assert.strictEqual(leg.origin, 86973.6);
  assert.strictEqual(leg.end, 80328.6);
  assert.strictEqual(ROWS[leg.oi][0], "2026-10-05");
  assert.notStrictEqual(leg.origin, 87446.7, "never the extreme since the last break up");
});

test("the 2026-10-08 candle breaks structure down on the Cockpit's internal series", () => {
  const s = M.internalStructureSeries(bars, 1);
  assert.strictEqual(s[last].dir, -1);
  assert.ok(s[last].event, "a break down on the CHoCH candle");
});

test("a bullish leg mirrors it: the latest pivot low with nothing under it until the CHoCH", () => {
  const up = bars.map((b) => ({ time: b.time, open: -b.open, high: -b.low, low: -b.high, close: -b.close }));
  const leg = internalLeg(up, last, 1);
  assert.strictEqual(leg.origin, -86973.6);
  assert.strictEqual(leg.end, -80328.6);
});
