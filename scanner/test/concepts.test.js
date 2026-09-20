// Executable definitions of the trading concepts the scanner relies on.
// Each test uses a few hand-drawn candles, so a person can check it on paper.
// Run:  node --test scanner/test/      (from the repo root)   or   node --test test/   (from scanner/)
//
// Candle rows below are [high, low, close]. The open is the previous close.

const test = require("node:test");
const assert = require("node:assert");
const E = require("../engine.js");

const T0 = Date.UTC(2026, 8, 14, 6, 0);
function candles(rows, start = T0, stepMin = 15) {
  return rows.map((r, i) => ({
    time: start + i * stepMin * 60000,
    open: i ? rows[i - 1][2] : r[2],
    high: r[0], low: r[1], close: r[2], volume: 1,
  }));
}
const utc = (y, m, d, h, min = 0) => Date.UTC(y, m - 1, d, h, min);

// ---------------------------------------------------------------------------
// KILLZONE: a fixed clock window in New York time. Start included, end excluded.
// London 02:00-05:00, NY AM 09:30-11:00, NY Lunch 12:00-13:00, NY PM 13:30-16:00,
// Asia 20:00-24:00. Summer time follows the US calendar.
// ---------------------------------------------------------------------------
test("killzone: summer windows (New York = UTC-4)", () => {
  assert.equal(E.sessionOf(utc(2026, 9, 14, 6, 0)), "London");   // 02:00 NY
  assert.equal(E.sessionOf(utc(2026, 9, 14, 8, 59)), "London");  // 04:59 NY
  assert.equal(E.sessionOf(utc(2026, 9, 14, 9, 0)), null);       // 05:00 NY, London is over
  assert.equal(E.sessionOf(utc(2026, 9, 14, 13, 29)), null);     // 09:29 NY
  assert.equal(E.sessionOf(utc(2026, 9, 14, 13, 30)), "NYAM");   // 09:30 NY
  assert.equal(E.sessionOf(utc(2026, 9, 14, 15, 0)), null);      // 11:00 NY, NY AM is over
  assert.equal(E.sessionOf(utc(2026, 9, 14, 16, 0)), "NYLunch"); // 12:00 NY
  assert.equal(E.sessionOf(utc(2026, 9, 14, 17, 30)), "NYPM");   // 13:30 NY
  assert.equal(E.sessionOf(utc(2026, 9, 14, 20, 0)), null);      // 16:00 NY, NY PM is over
  assert.equal(E.sessionOf(utc(2026, 9, 15, 0, 0)), "Asia");     // 20:00 NY
});

test("killzone: winter windows (New York = UTC-5)", () => {
  assert.equal(E.sessionOf(utc(2026, 1, 15, 6, 59)), null);      // 01:59 NY
  assert.equal(E.sessionOf(utc(2026, 1, 15, 7, 0)), "London");   // 02:00 NY
});

test("killzone: the clock change days move the window by one hour", () => {
  // US summer time starts Sunday 8 March 2026 at 07:00 UTC, ends Sunday 1 November 2026 at 06:00 UTC.
  assert.equal(E.nyOffsetHours(utc(2026, 3, 8, 6, 59)), 5);
  assert.equal(E.nyOffsetHours(utc(2026, 3, 8, 7, 0)), 4);
  assert.equal(E.nyOffsetHours(utc(2026, 11, 1, 5, 59)), 4);
  assert.equal(E.nyOffsetHours(utc(2026, 11, 1, 6, 0)), 5);
});

test("killzone: bars are grouped per session and a gap starts a new group", () => {
  const rows = new Array(8).fill([10, 9, 9.5]);
  const bars = candles(rows, utc(2026, 9, 14, 8, 0)); // 04:00-05:45 NY: 4 London bars, then 4 gap bars
  const groups = E.tagSessions(bars);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].sess, "London");
  assert.equal(groups[0].bars.length, 4);
});

// ---------------------------------------------------------------------------
// INTERNAL STRUCTURE (pivot length 1):
//  - A pivot high is a bar whose high beats the bar before and the bar after.
//  - BOS: a bar CLOSES beyond the last pivot, in the direction of the current trend.
//  - CHoCH: a bar CLOSES beyond the last pivot AGAINST the current trend.
//  - Wicks do not count. Each pivot can be broken once.
// ---------------------------------------------------------------------------
const CHOCH_ROWS = [
  [105, 100, 102], // 0
  [104, 99, 100],  // 1
  [103, 97, 98],   // 2  low 97 becomes a pivot low
  [102, 98, 101],  // 3  confirms the pivot low at 97
  [100, 94, 95],   // 4  closes under 97: first break, no trend before it
  [99, 95, 98],    // 5
  [101, 97, 100],  // 6
  [106, 99, 105],  // 7  high 106 becomes a pivot high
  [103, 98, 99],   // 8  confirms the pivot high at 106
  [108, 99, 107],  // 9  closes over 106 after a down-break: CHoCH
  [110, 105, 109], // 10 high 110 becomes a pivot high
  [109, 103, 104], // 11 confirms it
  [113, 104, 112], // 12 closes over 110 in an up-trend: BOS
];

test("internal structure: the very first break has no trend to change, so it is a BOS", () => {
  const s = E.internalStructureSeries(candles(CHOCH_ROWS), 1);
  assert.equal(s[4].event, true);
  assert.equal(s[4].dir, -1);
  assert.equal(s[4].isChoch, false);
});

test("internal structure: a close over the last pivot high after a down-break is a bullish CHoCH", () => {
  const s = E.internalStructureSeries(candles(CHOCH_ROWS), 1);
  assert.equal(s[9].event, true);
  assert.equal(s[9].dir, 1);
  assert.equal(s[9].isChoch, true);
  assert.equal(s[9].state, 1);
});

test("internal structure: a break in the direction of the trend is a BOS, not a CHoCH", () => {
  const s = E.internalStructureSeries(candles(CHOCH_ROWS), 1);
  assert.equal(s[12].event, true);
  assert.equal(s[12].dir, 1);
  assert.equal(s[12].isChoch, false);
});

test("internal structure: no event on the bars in between", () => {
  const s = E.internalStructureSeries(candles(CHOCH_ROWS), 1);
  for (const i of [0, 1, 2, 3, 5, 6, 7, 8, 10, 11]) assert.equal(s[i].event, false, "bar " + i);
});

test("internal structure: a wick above the pivot without a close above it is not a break", () => {
  const rows = CHOCH_ROWS.slice(0, 9).concat([[108, 99, 104]]); // bar 9 pokes to 108 but closes at 104
  const s = E.internalStructureSeries(candles(rows), 1);
  assert.equal(s[9].event, false);
});

// ---------------------------------------------------------------------------
// SWING STRUCTURE: the bigger picture. Bias is bullish while highs and lows keep
// stepping up (HH, HL), bearish while they step down (LH, LL).
// ---------------------------------------------------------------------------
function zigzag(points, perLeg = 4) {
  const rows = [];
  for (let p = 1; p < points.length; p++) {
    const from = points[p - 1], to = points[p];
    for (let k = 1; k <= perLeg; k++) {
      const c = from + ((to - from) * k) / perLeg, o = from + ((to - from) * (k - 1)) / perLeg;
      rows.push([Math.max(o, c) + 0.2, Math.min(o, c) - 0.2, c]);
    }
  }
  return rows;
}

test("swing structure: stepping highs and lows up gives a bullish bias", () => {
  const rows = zigzag([100, 110, 104, 116, 108, 122]);
  const s = E.swingStructureSeries(candles(rows), 3);
  assert.equal(s[s.length - 1].bias, 1);
});

test("swing structure: stepping highs and lows down gives a bearish bias", () => {
  const rows = zigzag([122, 112, 118, 106, 112, 100]);
  const s = E.swingStructureSeries(candles(rows), 3);
  assert.equal(s[s.length - 1].bias, -1);
});

test("swing structure: an up-trend that makes a lower low and lower high turns bearish", () => {
  const rows = zigzag([100, 110, 104, 116, 108, 96, 102, 90]);
  const s = E.swingStructureSeries(candles(rows), 3);
  assert.equal(s[s.length - 1].bias, -1);
});

// ---------------------------------------------------------------------------
// EMA CHANNEL: 8 (fast) and 14 (slow). Up when fast is over slow and price is over both.
// ---------------------------------------------------------------------------
test("ema: a flat market has flat averages and no channel state", () => {
  const e = E.emaChannelSeries(candles(new Array(30).fill([10, 10, 10])));
  const last = e[e.length - 1];
  assert.ok(Math.abs(last.fast - 10) < 1e-9 && Math.abs(last.slow - 10) < 1e-9);
  assert.equal(last.state, 0);
});

test("ema: a steady rise puts fast over slow with price over both, state up", () => {
  const rows = Array.from({ length: 40 }, (_, i) => [100 + i + 0.5, 100 + i - 0.5, 100 + i]);
  const last = E.emaChannelSeries(candles(rows)).pop();
  assert.ok(last.fast > last.slow);
  assert.equal(last.state, 1);
});

test("ema: a steady fall gives state down", () => {
  const rows = Array.from({ length: 40 }, (_, i) => [200 - i + 0.5, 200 - i - 0.5, 200 - i]);
  assert.equal(E.emaChannelSeries(candles(rows)).pop().state, -1);
});
