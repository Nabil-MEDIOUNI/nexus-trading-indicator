// A touch at the price ends a session's line (research/ideas/london/FAMILY-CARD.md, item 1, the trader's word): a candle
// whose high reaches the Asia high exactly takes it, as a candle beyond it does. The chart's lines (engine/nexus-overlay.js)
// and the market map's events (engine/map-events.js) say the same, as the indicator does (indicator/nexus.pine).
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const O = require("../engine/nexus-overlay.js");
const ME = require("../engine/map-events.js");

const M5 = 5 * 60000;
// 9 December 2025, a winter day: Asia is 01:00 to 05:00 UTC (20:00 to 00:00 New York). Asia makes 100 to 110 with its high
// at 02:00 UTC, then price stays between 101 and 105 until the touch
const T0 = Date.UTC(2025, 11, 9, 0, 0), TOUCH = Date.UTC(2025, 11, 9, 8, 30);
function day(touch) {
  const out = [];
  for (let t = T0; t < Date.UTC(2025, 11, 9, 12, 0); t += M5) {
    let high = 105, low = 101;
    if (t === Date.UTC(2025, 11, 9, 2, 0)) high = 110;
    if (t === Date.UTC(2025, 11, 9, 3, 0)) low = 100;
    if (t === TOUCH) high = touch;
    out.push({ time: t, open: 103, high, low, close: 103, volume: 1 });
  }
  return out;
}
const asiaHigh = (candles) => O.overlay({ tfMin: 5, candles }).sessions.lines.find((l) => l.key === "Asia" && l.kind === "high" && l.y === 110);
const takenAt = (candles) => (ME.events(candles, "5m", ["session"]).find((e) => e.kind === "taken" && e.key === "Asia" && e.side === "high") || {}).drawnAt;

test("the chart's Asia high ends at the candle that reaches it exactly", () => {
  assert.strictEqual(asiaHigh(day(110)).t2, TOUCH);
});

test("the chart's Asia high ends at a candle beyond it, and runs on past one just short of it", () => {
  assert.strictEqual(asiaHigh(day(110.5)).t2, TOUCH);
  assert.ok(asiaHigh(day(109.9)).t2 > TOUCH);
});

test("the map's Asia high is taken at the candle that reaches it exactly, as at one beyond, and never by one short of it", () => {
  assert.strictEqual(takenAt(day(110)), TOUCH);
  assert.strictEqual(takenAt(day(110.5)), TOUCH);
  assert.strictEqual(takenAt(day(109.9)), undefined);
});
