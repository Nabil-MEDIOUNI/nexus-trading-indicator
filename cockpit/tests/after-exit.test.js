const test = require("node:test");
const assert = require("node:assert");
const A = require("../engine/after-exit.js");
const { resolveTrade } = require("../engine/trade-state.js");

const MS5 = 300000, HOUR = 3600000;
const T0 = Date.UTC(2026, 8, 20, 8, 0); // the entry candle, 10:00 Berlin
const at = (i) => T0 + i * MS5;
const c = (i, h, l, close = 100) => ({ time: at(i), open: 100, high: h, low: l, close });
// 21 quiet candles up to and including the entry candle, each 1.0 wide, so the 14 candle ATR is exactly 1.0
const pre = () => Array.from({ length: 21 }, (_, k) => c(k - 20, 100.5, 99.5));
const NOW = at(200);
const long = { dir: 1, entry: 100, stop: 99, target: 101.5, entryTime: T0 };
const short = { dir: -1, entry: 100, stop: 101, target: 98.5, entryTime: T0 };
const quiet = (from, to) => Array.from({ length: to - from + 1 }, (_, k) => c(from + k, 100.4, 99.6));

// ---------------------------------------------------------------- analyzeTrade: from the entry to the exit
test("after entry: no candles, or none after the entry yet, says so instead of guessing", () => {
  assert.strictEqual(A.analyzeTrade(long, [], NOW).enough, false);
  assert.strictEqual(A.analyzeTrade(long, null, NOW).enough, false);
  const r = A.analyzeTrade(long, pre(), at(1) - 1000); // the entry moment has not come
  assert.strictEqual(r.enough, false);
  assert.match(r.reason, /No candle after the entry/);
});

test("after entry: the forming candle counts, a touch of the stop inside it ends the trade", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 100.4, 98.9)]), at(1) + 60000); // candle 1 is still forming
  assert.strictEqual(r.exit, "stop");
  assert.strictEqual(r.exitTime, at(1));
});

test("after entry: a long that reached the target, with the worst move against it on the way", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 100.6, 99.7), c(2, 101.6, 100.2)]), NOW);
  assert.strictEqual(r.exit, "target");
  assert.strictEqual(r.mfeR, 1.5);
  assert.ok(Math.abs(r.maeR - 0.3) < 1e-9);
  assert.strictEqual(r.minutesToResolution, 10);
  assert.strictEqual(r.reachedFraction, 1);
  assert.match(r.findings.join(" "), /reached the target 10 minutes after entry\. The worst move against the trade on the way was 0\.3R/);
});

test("after entry: a short that reached the target mirrors the long", () => {
  const r = A.analyzeTrade(short, pre().concat([c(1, 100.3, 99.4), c(2, 99.8, 98.4)]), NOW);
  assert.strictEqual(r.exit, "target");
  assert.ok(Math.abs(r.maeR - 0.3) < 1e-9);
  assert.strictEqual(r.minutesToResolution, 10);
});

test("after entry: one candle touching both stop and target counts the stop first, and its favor move is not counted", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 102, 98.5)]), NOW);
  assert.strictEqual(r.exit, "stop");
  assert.strictEqual(r.mfeR, 0);
  assert.strictEqual(r.maeR, 1);
  assert.strictEqual(r.nearMiss, false);
});

test("after entry: a near miss went 1R or more in favor, then hit the stop", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 101.2, 99.8), c(2, 100.4, 98.9)]), NOW);
  assert.strictEqual(r.exit, "stop");
  assert.strictEqual(r.nearMiss, true);
  assert.ok(Math.abs(r.mfeR - 1.2) < 1e-9);
  assert.ok(Math.abs(r.reachedFraction - 0.8) < 1e-9);
  assert.strictEqual(r.findings[0], "Price went 1.2R in the trade's favor, then reversed to the stop. The target was 1.5R away.");
});

test("after entry: a stop narrower than one ATR is reported, with the ATR taken from the 14 candles before entry", () => {
  const tight = { ...long, stop: 99.6, target: 100.6 };
  const r = A.analyzeTrade(tight, pre().concat([c(1, 100.2, 99.5)]), NOW);
  assert.ok(Math.abs(r.stopDistanceInAtr - 0.4) < 1e-9);
  assert.ok(Math.abs(r.stopDistancePct - 0.4) < 1e-9);
  assert.ok(r.findings.includes("The stop was 0.4 ATR wide, tighter than the normal 5 minute noise."));
  assert.strictEqual(A.analyzeTrade(long, pre().concat([c(1, 100.2, 99.5)]), NOW).stopDistanceInAtr, 1);
});

test("after entry: with fewer than 14 candles before the entry the ATR is unknown and no ATR finding is made", () => {
  const few = [c(-2, 100.5, 99.5), c(-1, 100.5, 99.5), c(0, 100.5, 99.5), c(1, 100.2, 99.5)];
  const r = A.analyzeTrade({ ...long, stop: 99.9, target: 100.15 }, few, NOW);
  assert.strictEqual(r.stopDistanceInAtr, null);
  assert.ok(!r.findings.some((f) => /ATR/.test(f)));
});

test("after entry: a stop without a near miss says how far price got first", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 100.3, 99.5), c(2, 100.2, 98.9), ...quiet(3, 60)]), NOW);
  assert.strictEqual(r.exit, "stop");
  assert.match(r.findings.join(" "), /Price got 20 percent of the way to the target before it reached the stop after 10 minutes\./);
});

test("after entry: a running trade reports its best and worst move so far", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 100.5, 99.8), c(2, 100.9, 99.7)]), at(3));
  assert.strictEqual(r.exit, "open");
  assert.match(r.findings.join(" "), /Running for 10 minutes\. Best move so far 0\.9R in the trade's favor, worst 0\.3R against\./);
});

test("after entry: a trade that passes the New York day end and midnight keeps running until price touches a level", () => {
  // entry 19:00 UTC, quiet for 12 hours (past 16:00 New York and midnight), target on the next morning
  const t = Date.UTC(2026, 8, 21, 19, 0), b = (i, h, l) => ({ time: t + i * MS5, open: 100, high: h, low: l, close: 100 });
  const bars = [b(0, 100.4, 99.6)];
  for (let i = 1; i <= 144; i++) bars.push(b(i, 100.4, 99.6));
  bars.push(b(145, 101.6, 100.1));
  const trade = { dir: 1, entry: 100, stop: 99, target: 101.5, entryAt: t + MS5 };
  assert.strictEqual(A.analyzeTrade(trade, bars.slice(0, 145), t + 145 * MS5).exit, "open");
  const r = A.analyzeTrade(trade, bars, t + 146 * MS5);
  assert.strictEqual(r.exit, "target");
  assert.strictEqual(r.exitTime, t + 145 * MS5);
});

test("after entry: at most three findings and they are plain observations", () => {
  const bars = pre().concat([c(1, 101.2, 99.8), c(2, 100.4, 98.99), ...quiet(3, 5), c(6, 101.6, 100.2)]);
  const r = A.analyzeTrade({ ...long, stop: 99.5, target: 101.5 }, bars, NOW);
  assert.ok(r.findings.length >= 1 && r.findings.length <= 3);
  for (const f of r.findings) assert.ok(!/should|must|rule|mistake|wrong/i.test(f), f);
});

test("after entry: candles that start after the entry are refused, because the result would be a guess", () => {
  const late = [c(5, 100.3, 99.5), c(6, 101.6, 99.6)];
  const r = A.analyzeTrade(long, late, NOW);
  assert.strictEqual(r.enough, false);
  assert.strictEqual(r.reason, "Not enough candles");
});

test("after entry: a stop that price ran to at once says price never moved in the trade's favor", () => {
  const r = A.analyzeTrade(long, pre().concat([c(1, 100.02, 99.6), c(2, 100.02, 98.9), ...quiet(3, 60)]), NOW);
  assert.strictEqual(r.findings[0], "Price never moved in the trade's favor. It reached the stop after 10 minutes.");
});

test("after entry: a 15m confirmation candle - the 5m candles inside it are before the entry and are not counted", () => {
  const T = Date.UTC(2026, 8, 21, 8, 0), M5 = 300000, b = (i, h, l) => ({ time: T + i * M5, open: 100, high: h, low: l, close: 100 });
  const bars = [b(-3, 100.3, 99.7), b(-2, 100.3, 99.7), b(-1, 100.3, 99.7), b(0, 100.3, 98.0), b(1, 100.3, 99.7), b(2, 100.3, 99.7), b(3, 100.4, 99.8), b(4, 100.4, 99.8)];
  const trade = { dir: 1, entry: 100, stop: 99, target: 101.5, entryAt: T + 3 * M5 }; // the 15m candle T..T+15m closes at T+3*5m
  const r = A.analyzeTrade(trade, bars, T + 6 * M5);
  assert.strictEqual(r.enough, true);
  assert.strictEqual(r.exit, "open"); // the wick to 98.0 inside the confirmation candle happened before the entry
});

// ---------------------------------------------------------------- followUp: after the exit, until a verdict or 24 hours
const exitOf = (trade, bars) => resolveTrade(trade, bars, NOW);

test("follow-up: a stop, then price reaches the old target: the stop was too tight, and the chart freezes there", () => {
  const bars = pre().concat([c(1, 100.3, 98.98), ...quiet(2, 5), c(6, 101.6, 100.2), ...quiet(7, 40)]);
  const ex = exitOf(long, bars);
  assert.strictEqual(ex.exit, "stop");
  const f = A.followUp(long, ex, bars, NOW);
  assert.strictEqual(f.verdict, "stop-too-tight");
  assert.strictEqual(f.verdictAt, at(6));
  assert.strictEqual(f.endAt, at(7));
  assert.strictEqual(f.text, "After the stop, price reached the original take profit 25 minutes later.");
});

test("follow-up: a stop, then price runs 1R further against: the stop was right", () => {
  const bars = pre().concat([c(1, 100.3, 98.9), ...quiet(2, 3), c(4, 99.5, 97.9)]);
  const f = A.followUp(long, exitOf(long, bars), bars, NOW);
  assert.strictEqual(f.verdict, "stop-was-right");
  assert.strictEqual(f.verdictAt, at(4));
});

test("follow-up: the same for a short", () => {
  const bars = pre().concat([c(1, 101.02, 99.8), ...quiet(2, 3), c(4, 100.2, 98.4)]);
  const f = A.followUp(short, exitOf(short, bars), bars, NOW);
  assert.strictEqual(f.verdict, "stop-too-tight");
  assert.strictEqual(f.text, "After the stop, price reached the original take profit 15 minutes later.");
});

test("follow-up: a target, then price runs 1R past it: the target was too close", () => {
  const bars = pre().concat([c(1, 101.6, 100.1), ...quiet(2, 3).map((b) => ({ ...b, high: 101.8, low: 101.0 })), c(4, 102.6, 101.4)]);
  const ex = exitOf(long, bars);
  assert.strictEqual(ex.exit, "target");
  const f = A.followUp(long, ex, bars, NOW);
  assert.strictEqual(f.verdict, "target-too-close");
  assert.ok(f.maxFavorR >= 2.5);
});

test("follow-up: a target, then price comes back to the entry: the target was right", () => {
  const bars = pre().concat([c(1, 101.6, 100.1), c(2, 101.2, 100.5), c(3, 100.8, 99.9)]);
  const f = A.followUp(long, exitOf(long, bars), bars, NOW);
  assert.strictEqual(f.verdict, "target-was-right");
  assert.strictEqual(f.text, "After the take profit, price came back to the entry within 10 minutes.");
});

test("follow-up: one candle reaching both counts the move against the trade first", () => {
  const bars = pre().concat([c(1, 100.3, 98.9), c(2, 101.6, 97.9)]);
  assert.strictEqual(A.followUp(long, exitOf(long, bars), bars, NOW).verdict, "stop-was-right");
});

test("follow-up: the candle that closed the trade is never used for the verdict (its order inside is unknown)", () => {
  const bars = pre().concat([c(1, 101.7, 98.9), ...quiet(2, 10)]); // the stop candle also reached the target
  const f = A.followUp(long, exitOf(long, bars), bars, at(12));
  assert.strictEqual(f.verdict, "watching");
});

test("follow-up after a stop: still watching inside 12 hours, then nothing clear after 12 hours, never longer", () => {
  const bars = pre().concat([c(1, 100.3, 98.9), ...quiet(2, 400)]);
  const ex = exitOf(long, bars);
  const early = A.followUp(long, ex, bars, at(100));
  assert.strictEqual(early.verdict, "watching");
  assert.strictEqual(early.endAt, null);
  const later = A.followUp(long, ex, bars, at(1) + 13 * HOUR);
  assert.strictEqual(later.verdict, "no-clear-follow-up");
  assert.strictEqual(later.endAt, at(1) + 12 * HOUR);
  // a target reached after the 12 hours changes nothing
  const lateTarget = bars.concat([{ time: at(1) + 12 * HOUR + MS5, open: 100, high: 102, low: 100, close: 101 }]);
  assert.strictEqual(A.followUp(long, ex, lateTarget, at(1) + 16 * HOUR).verdict, "no-clear-follow-up");
});

test("follow-up after a take profit: a shorter window of 3 hours", () => {
  assert.strictEqual(A.followMsOf("target"), 3 * HOUR);
  assert.strictEqual(A.followMsOf("stop"), 12 * HOUR);
});

test("follow-up: a trade that is still running has no follow-up", () => {
  assert.strictEqual(A.followUp(long, null, pre(), NOW), null);
});

// ---------------------------------------------------------------- chartRange: what a chart needs, never more
test("chart range: context before the entry per timeframe, and the frozen end for a closed trade", () => {
  const entryAt = Date.UTC(2025, 0, 10, 14, 0), endAt = entryAt + 5 * HOUR, now = Date.UTC(2026, 8, 23);
  const r5 = A.chartRange("5m", entryAt, endAt, now);
  assert.strictEqual(r5.from, entryAt - 12 * HOUR);
  assert.strictEqual(r5.to, endAt); // a year later the chart still ends at the frozen end
  assert.strictEqual(A.chartRange("1h", entryAt, endAt, now).from, entryAt - 7 * 24 * HOUR);
  assert.strictEqual(A.chartRange("5m", entryAt, null, entryAt + HOUR).to, entryAt + HOUR); // running: up to now
  assert.ok((r5.to - r5.from) / MS5 < 250); // a few hundred 5m candles, never a year of them
});

test("summarize: counts exits, near misses, tight stops and follow-up verdicts per style", () => {
  const stopBars = pre().concat([c(1, 100.3, 98.98), ...quiet(2, 5), c(6, 101.6, 100.2)]);
  const wick = { a: A.analyzeTrade(long, stopBars, NOW), f: A.followUp(long, exitOf(long, stopBars), stopBars, NOW) };
  const near = { a: A.analyzeTrade(long, pre().concat([c(1, 101.2, 99.8), c(2, 100.4, 98.9)]), NOW) };
  const win = { a: A.analyzeTrade({ ...long, stop: 99.6, target: 100.6 }, pre().concat([c(1, 100.7, 99.9)]), NOW) };
  const s = A.summarize([{ style: "Sweep", ...wick }, { style: "Sweep", ...near }, { style: "Retest", ...win }, { style: "Retest", a: { enough: false, findings: [] } }]);
  assert.strictEqual(s.all.n, 3);
  assert.strictEqual(s.all.stops, 2);
  assert.strictEqual(s.all.nearMiss, 1);
  assert.strictEqual(s.all.tightStops, 1);
  assert.deepStrictEqual(s.all.verdicts, { "stop-too-tight": 1 });
  assert.deepStrictEqual(s.byStyle.map((x) => [x.style, x.n]), [["Sweep", 2], ["Retest", 1]]);
});
