const test = require("node:test");
const assert = require("node:assert");
const A = require("../autopsy.js");
const { dayEndUtc } = require("../outcome.js");

const MS5 = 300000;
const T0 = Date.UTC(2026, 8, 20, 8, 0); // the entry candle, 10:00 Berlin
const at = (i) => T0 + i * MS5;
const c = (i, h, l, close = 100) => ({ time: at(i), open: 100, high: h, low: l, close });
// 21 quiet candles up to and including the entry candle, each 1.0 wide, so the 14 candle ATR is exactly 1.0
const pre = () => Array.from({ length: 21 }, (_, k) => c(k - 20, 100.5, 99.5));
const NOW = at(200);
const long = { dir: 1, entry: 100, stop: 99, target: 101.5, entryTime: T0 };
const short = { dir: -1, entry: 100, stop: 101, target: 98.5, entryTime: T0 };
const quiet = (from, to) => Array.from({ length: to - from + 1 }, (_, k) => c(from + k, 100.4, 99.6));

test("autopsy: no candles, or no closed candle after the entry, says so instead of guessing", () => {
  assert.strictEqual(A.analyzeTrade(long, [], NOW).enough, false);
  assert.strictEqual(A.analyzeTrade(long, null, NOW).enough, false);
  const r = A.analyzeTrade(long, pre().concat([c(1, 100.4, 99.6)]), at(1) + 1000); // candle 1 is still forming
  assert.strictEqual(r.enough, false);
  assert.match(r.reason, /No closed candle/);
});

test("autopsy: a long that reached the target, with the worst move against it on the way", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 100.6, 99.7), c(2, 101.6, 100.2)]), NOW);
  assert.strictEqual(r.exit, "target");
  assert.strictEqual(r.mfeR, 1.5);
  assert.ok(Math.abs(r.maeR - 0.3) < 1e-9);
  assert.strictEqual(r.minutesToResolution, 10);
  assert.strictEqual(r.reachedFraction, 1);
  assert.match(r.findings.join(" "), /reached the target 10 minutes after entry\. The worst move against the trade on the way was 0\.3R/);
});

test("autopsy: a short that reached the target mirrors the long", () => {
  const r = A.analyzeTrade(short, pre().concat([c(1, 100.3, 99.4), c(2, 99.8, 98.4)]), NOW);
  assert.strictEqual(r.exit, "target");
  assert.ok(Math.abs(r.maeR - 0.3) < 1e-9);
  assert.strictEqual(r.minutesToResolution, 10);
});

test("autopsy: one candle touching both stop and target counts the stop first, and its favor move is not counted", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 102, 98.5)]), NOW);
  assert.strictEqual(r.exit, "stop");
  assert.strictEqual(r.mfeR, 0);
  assert.strictEqual(r.maeR, 1);
  assert.strictEqual(r.nearMiss, false);
});

test("autopsy: a near miss went 1R or more in favor, then hit the stop", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 101.2, 99.8), c(2, 100.4, 98.9)]), NOW);
  assert.strictEqual(r.exit, "stop");
  assert.strictEqual(r.nearMiss, true);
  assert.ok(Math.abs(r.mfeR - 1.2) < 1e-9);
  assert.ok(Math.abs(r.reachedFraction - 0.8) < 1e-9);
  assert.strictEqual(r.findings[0], "Price went 1.2R in the trade's favor, then reversed to the stop. The target was 1.5R away.");
});

test("autopsy: a stop that was only a wick, then the target 25 minutes later", () => {
  const bars = pre().concat([c(1, 100.3, 98.98), ...quiet(2, 5), c(6, 101.6, 100.2)]);
  const r = A.analyzeTrade(long, bars, NOW);
  assert.strictEqual(r.exit, "stop");
  assert.strictEqual(r.stopWasSweptThenTargetReached, true);
  assert.strictEqual(r.minutesToTargetAfterStop, 25);
  assert.ok(Math.abs(r.stopBreakPct - 0.0202) < 0.001);
  assert.strictEqual(r.findings[0], "Price broke the stop by 0.02 percent, then reached the target 25 minutes later.");
});

test("autopsy: the same wick for a short", () => {
  const bars = pre().concat([c(1, 101.02, 99.8), ...quiet(2, 3), c(4, 100.2, 98.4)]);
  const r = A.analyzeTrade(short, bars, NOW);
  assert.strictEqual(r.stopWasSweptThenTargetReached, true);
  assert.strictEqual(r.minutesToTargetAfterStop, 15);
});

test("autopsy: the target coming later than 36 candles after the stop does not count as a wick", () => {
  const bars = pre().concat([c(1, 100.3, 98.9), ...quiet(2, 40), c(41, 101.6, 100.2)]);
  assert.strictEqual(A.analyzeTrade(long, bars, NOW).stopWasSweptThenTargetReached, false);
});

test("autopsy: a stop narrower than one ATR is reported, with the ATR taken from the 14 candles before entry", () => {
  const tight = { ...long, stop: 99.6, target: 100.6 };
  const r = A.analyzeTrade(tight, pre().concat([c(1, 100.2, 99.5)]), NOW);
  assert.ok(Math.abs(r.stopDistanceInAtr - 0.4) < 1e-9);
  assert.ok(Math.abs(r.stopDistancePct - 0.4) < 1e-9);
  assert.ok(r.findings.includes("The stop was 0.4 ATR wide, tighter than the normal 5 minute noise."));
  assert.strictEqual(A.analyzeTrade(long, pre().concat([c(1, 100.2, 99.5)]), NOW).stopDistanceInAtr, 1);
});

test("autopsy: with fewer than 14 candles before the entry the ATR is unknown and no ATR finding is made", () => {
  const few = [c(-2, 100.5, 99.5), c(-1, 100.5, 99.5), c(0, 100.5, 99.5), c(1, 100.2, 99.5)];
  const r = A.analyzeTrade({ ...long, stop: 99.9, target: 100.15 }, few, NOW);
  assert.strictEqual(r.stopDistanceInAtr, null);
  assert.ok(!r.findings.some((f) => /ATR/.test(f)));
});

test("autopsy: a quick stop without a near miss or a wick says how far it got", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 100.3, 99.5), c(2, 100.2, 98.9), ...quiet(3, 60)]), NOW);
  assert.strictEqual(r.exit, "stop");
  assert.strictEqual(r.stopWasSweptThenTargetReached, false);
  assert.match(r.findings.join(" "), /Price reached the stop within 10 minutes\. It got 20 percent of the way to the target first\./);
});

test("autopsy: a running trade reports its best and worst move so far", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 100.5, 99.8), c(2, 100.9, 99.7)]), at(3));
  assert.strictEqual(r.exit, "open");
  assert.match(r.findings.join(" "), /Still running after 10 minutes\. Best move so far 0\.9R in the trade's favor, worst 0\.3R against\./);
});

test("autopsy: nothing hit by the day end says where price ended", () => {
  const t0 = dayEndUtc(T0) - 6 * MS5;
  const cc = (i, h, l, close) => ({ time: t0 + i * MS5, open: 100, high: h, low: l, close });
  const bars = Array.from({ length: 21 }, (_, k) => cc(k - 20, 100.5, 99.5, 100)).concat([cc(1, 100.4, 99.6, 100.3), cc(2, 100.4, 99.6, 100.5), cc(3, 100.6, 99.8, 100.5), cc(4, 100.5, 99.9, 100.5), cc(5, 100.5, 99.9, 100.5)]);
  const r = A.analyzeTrade({ ...long, entryTime: t0 }, bars, dayEndUtc(T0) + 3600000);
  assert.strictEqual(r.exit, "day end");
  assert.match(r.findings.join(" "), /Neither the stop nor the target was reached by the day end\. Price ended 0\.5R in favor of the trade\./);
});

test("autopsy: at most three findings and they are plain observations", () => {
  const bars = pre().concat([c(1, 101.2, 99.8), c(2, 100.4, 98.99), ...quiet(3, 5), c(6, 101.6, 100.2)]);
  const r = A.analyzeTrade({ ...long, stop: 99.5, target: 101.5 }, bars, NOW);
  assert.ok(r.findings.length >= 2 && r.findings.length <= 3);
  for (const f of r.findings) assert.ok(!/should|must|rule|mistake|wrong/i.test(f), f);
});

test("autopsy: summarize counts wicks, near misses and tight stops per style", () => {
  const wick = A.analyzeTrade(long, pre().concat([c(1, 100.3, 98.98), ...quiet(2, 5), c(6, 101.6, 100.2)]), NOW);
  const near = A.analyzeTrade(long, pre().concat([c(1, 101.2, 99.8), c(2, 100.4, 98.9)]), NOW);
  const win = A.analyzeTrade({ ...long, stop: 99.6, target: 100.6 }, pre().concat([c(1, 100.7, 99.9)]), NOW);
  const s = A.summarize([{ style: "Sweep", a: wick }, { style: "Sweep", a: near }, { style: "Retest", a: win }, { style: "Retest", a: { enough: false, findings: [] } }]);
  assert.strictEqual(s.all.n, 3);
  assert.strictEqual(s.all.swept, 1);
  assert.strictEqual(s.all.nearMiss, 1);
  assert.strictEqual(s.all.tightStops, 1);
  assert.deepStrictEqual(s.byStyle.map((x) => [x.style, x.n]), [["Sweep", 2], ["Retest", 1]]);
  assert.ok(s.all.avgMfeR > 0);
});

test("autopsy: candles that start after the entry are refused, because the result would be a guess", () => {
  const late = [c(5, 100.3, 99.5), c(6, 101.6, 99.6)];
  const r = A.analyzeTrade(long, late, NOW);
  assert.strictEqual(r.enough, false);
  assert.strictEqual(r.reason, "Not enough candles");
});

test("autopsy: a stop that price ran to at once says price never moved in the trade's favor", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 100.02, 99.6), c(2, 100.02, 98.9), ...quiet(3, 60)]), NOW);
  assert.strictEqual(r.findings[0], "Price never moved in the trade's favor. It reached the stop after 10 minutes.");
});

test("autopsy: a 15m confirmation candle - the 5m candles inside it are before the entry and are not counted", () => {
  const T = Date.UTC(2026, 8, 21, 8, 0), M5 = 300000, b = (i, h, l) => ({ time: T + i * M5, open: 100, high: h, low: l, close: 100 });
  const bars = [b(-3, 100.3, 99.7), b(-2, 100.3, 99.7), b(-1, 100.3, 99.7), b(0, 100.3, 98.0), b(1, 100.3, 99.7), b(2, 100.3, 99.7), b(3, 100.4, 99.8), b(4, 100.4, 99.8)];
  const trade = { dir: 1, entry: 100, stop: 99, target: 101.5, entryAt: T + 3 * M5 }; // the 15m candle T..T+15m closes at T+3*5m
  const r = A.analyzeTrade(trade, bars, T + 6 * M5);
  assert.strictEqual(r.enough, true);
  assert.strictEqual(r.exit, "open"); // the wick to 98.0 inside the confirmation candle happened before the entry
});
