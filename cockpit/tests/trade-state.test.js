// One rule for where a trade stands. These are the cases behind the "stop hit but price never got there" report.
const test = require("node:test");
const assert = require("node:assert");
const { tradeState, resolveTrade } = require("../engine/trade-state.js");
const J = require("../engine/journal.js");

const MS5 = 300000, MS15 = 900000;
const T0 = Date.UTC(2026, 8, 21, 8, 0); // 10:00 Berlin, a 15m and 5m boundary
const bar = (open, o, h, l, c) => ({ time: open, open: o, high: h, low: l, close: c });
const quiet = (t) => bar(t, 100, 100.3, 99.7, 100);
const range = (from, n, f = quiet) => Array.from({ length: n }, (_, i) => f(from + i * MS5));
const long = { dir: 1, entry: 100, stop: 99, target: 101.5 };
const short = { dir: -1, entry: 100, stop: 101, target: 98.5 };

test("waiting: before the entry moment nothing is decided", () => {
  const s = tradeState({ ...long, entryAt: T0 + MS5 }, range(T0 - 5 * MS5, 3), T0, null);
  assert.strictEqual(s.state, "waiting");
});

test("running: entered, quiet candles, no decision. A live price at a level closes the trade at once", () => {
  const trade = { ...long, entryAt: T0 };
  const bars = range(T0 - 3 * MS5, 8);
  const now = T0 + 6 * MS5;
  assert.strictEqual(tradeState(trade, bars, now, null).state, "running");
  const touch = tradeState(trade, bars, now, { price: 98.9, time: now });
  assert.strictEqual(touch.state, "stop");
  assert.strictEqual(touch.outcome, "loss");
  assert.strictEqual(touch.exitPrice, 99);
  assert.strictEqual(tradeState(trade, bars, now, { price: 101.6, time: now }).state, "target");
  assert.strictEqual(tradeState(trade, bars, now, { price: 100.1, time: now }).state, "running");
});

test("stop and target come from candles that opened at or after the entry", () => {
  const trade = { ...long, entryAt: T0 };
  const bars = [...range(T0 - 3 * MS5, 3), bar(T0, 100, 100.5, 98.8, 99), bar(T0 + MS5, 99, 99.5, 98.5, 99)];
  const s = tradeState(trade, bars, T0 + 4 * MS5, null);
  assert.strictEqual(s.state, "stop");
  assert.strictEqual(s.resolvedAt, T0);
  assert.strictEqual(s.exitPrice, 99);
  assert.strictEqual(s.rMultiple, -1); // D179: no fee is modeled
  const t = tradeState(trade, [...range(T0 - 3 * MS5, 3), bar(T0 + MS5, 100, 101.7, 99.9, 101)], T0 + 4 * MS5, null);
  assert.strictEqual(t.state, "target");
  assert.strictEqual(t.resolvedAt, T0 + MS5);
});

test("a wick that touched the stop BEFORE the entry does not count (the candle that contains the entry moment is ignored)", () => {
  // Entry at T0 + 3 minutes typed by hand (exact moment). The candle T0 contains it and its low reached the stop earlier.
  const trade = { ...long, entryAt: T0 + 180000 };
  const bars = [...range(T0 - 3 * MS5, 3), bar(T0, 100, 100.4, 98.7, 100), bar(T0 + MS5, 100, 100.3, 99.6, 100), bar(T0 + 2 * MS5, 100, 100.3, 99.6, 100)];
  const s = tradeState(trade, bars, T0 + 3 * MS5, null);
  assert.strictEqual(s.state, "running");
});

test("a 15m confirmation candle: the 5m candles inside it happened before the entry and never decide the trade", () => {
  // The 15m candle opens at T0 and closes at T0 + 15 min, that is the entry. Its 5m parts reached the target before the entry.
  const e = { dir: 1, entry: 100, stop: 99, target: 101.5, tf: "15m", time: T0, snapshot: { entryTime: T0, sweepTime: T0 - MS15, execTf: "m15" }, status: "open" };
  assert.strictEqual(J.entryAt(e), T0 + MS15);
  const inside = [bar(T0, 100, 100.6, 99.8, 100.4), bar(T0 + MS5, 100.4, 101.6, 100.3, 101), bar(T0 + 2 * MS5, 101, 101.2, 100.5, 100)];
  const after = [bar(T0 + MS15, 100, 100.4, 99.6, 100)];
  const s = tradeState(J.tradeOf(e), [...range(T0 - 6 * MS5, 6), ...inside, ...after], T0 + MS15 + 2 * MS5, null);
  assert.strictEqual(s.state, "running");
  // The old rule (entry = open + 5m) would have called it a win at T0.
  assert.strictEqual(resolveTrade({ ...long, entryTime: T0 }, [...inside, ...after], T0 + MS15 + 2 * MS5).outcome, "win");
});

test("a 5m confirmation candle: the next candle is the first that counts", () => {
  const e = { dir: -1, entry: 100, stop: 101, target: 98.5, tf: "5m", time: T0, snapshot: { entryTime: T0, sweepTime: T0 - MS5, execTf: "m5" }, status: "open" };
  assert.strictEqual(J.entryAt(e), T0 + MS5);
  const bars = [...range(T0 - 5 * MS5, 5), bar(T0, 100, 101.2, 99, 100), bar(T0 + MS5, 100, 100.2, 99.5, 99.8)];
  assert.strictEqual(tradeState(J.tradeOf(e), bars, T0 + 3 * MS5, null).state, "running");
});

test("a trade added by hand holds the exact moment: a candle that opens exactly then counts, the one before does not", () => {
  const e = { dir: 1, entry: 100, stop: 99, target: 101.5, tf: "5m", time: T0, snapshot: { entryTime: T0, detected: false }, origin: "missed", status: "open" };
  assert.strictEqual(J.isExactEntry(e), true);
  assert.strictEqual(J.entryAt(e), T0);
  const before = bar(T0 - MS5, 100, 100.2, 98.5, 100); // touched the stop before the entry
  const first = bar(T0, 100, 100.2, 99.5, 100);
  assert.strictEqual(tradeState(J.tradeOf(e), [...range(T0 - 8 * MS5, 3), before, first], T0 + 2 * MS5, null).state, "running");
  const hit = bar(T0, 100, 100.2, 98.9, 99.2);
  assert.strictEqual(tradeState(J.tradeOf(e), [before, hit], T0 + 2 * MS5, null).state, "stop");
});

test("one candle that reaches both the stop and the target counts as the stop", () => {
  const s = tradeState({ ...long, entryAt: T0 }, [...range(T0 - 3 * MS5, 3), bar(T0, 100, 102, 98.5, 100)], T0 + 2 * MS5, null);
  assert.strictEqual(s.state, "stop");
});

test("the forming candle decides as soon as its wick touches a level (a touch is a close, no waiting)", () => {
  const trade = { ...long, entryAt: T0 };
  const bars = [...range(T0 - 3 * MS5, 3), bar(T0, 100, 100.3, 99.7, 100), bar(T0 + MS5, 100, 100.2, 98.0, 98.4)];
  const s = tradeState(trade, bars, T0 + MS5 + 60000, null);
  assert.strictEqual(s.state, "stop");
  assert.strictEqual(s.resolvedAt, T0 + MS5);
});

test("the candles must reach back to the entry, otherwise the state is unknown and the saved result stays", () => {
  const trade = { ...long, entryAt: T0 };
  assert.strictEqual(tradeState(trade, range(T0 + 4 * MS5, 3), T0 + 12 * MS5, null).state, "unknown");
  assert.strictEqual(tradeState(trade, [], T0 + 12 * MS5, null).state, "unknown");
  assert.strictEqual(tradeState({ ...long, entryAt: NaN }, range(T0, 3), T0 + 12 * MS5, null).state, "unknown");
});

test("candles in any order give the same answer (a socket snapshot may arrive newest first)", () => {
  const trade = { ...short, entryAt: T0 };
  const asc = [...range(T0 - 3 * MS5, 3), bar(T0, 100, 100.4, 99.5, 100), bar(T0 + MS5, 100, 100.2, 98.4, 98.6), bar(T0 + 2 * MS5, 98.6, 101.2, 98.5, 101)];
  const desc = asc.slice().reverse();
  const a = tradeState(trade, asc, T0 + 4 * MS5, null), d = tradeState(trade, desc, T0 + 4 * MS5, null);
  assert.strictEqual(a.state, "target"); // the target came first, the stop later
  assert.deepStrictEqual(d, a);
});

test("no day end: quiet candles past 16:00 New York and midnight leave the trade running", () => {
  const trade = { ...long, entryAt: T0 };
  const bars = range(T0 - 2 * MS5, 24 * 12 + 2); // a full day of quiet candles
  const s = tradeState(trade, bars, T0 + 24 * 3600000, null);
  assert.strictEqual(s.state, "running");
  assert.strictEqual(s.outcome, "open");
});

test("settlement uses the same state, marks the request automatic and never fires while running", () => {
  const e = { id: "x", dir: 1, entry: 100, stop: 99, target: 101.5, tf: "15m", riskUsd: 25, status: "open", time: T0, snapshot: { entryTime: T0, sweepTime: T0 - MS15, execTf: "m15" } };
  const early = [bar(T0, 100, 100.6, 99.8, 100.4), bar(T0 + MS5, 100.4, 101.6, 100.3, 101), bar(T0 + 2 * MS5, 101, 101.2, 100.5, 100)];
  assert.strictEqual(J.settlement(e, [...range(T0 - 6 * MS5, 6), ...early], T0 + MS15 + MS5), null);
  const s = J.settlement(e, [...range(T0 - 6 * MS5, 6), ...early, bar(T0 + MS15, 100, 101.6, 99.9, 101.4)], T0 + MS15 + 2 * MS5);
  assert.strictEqual(s.body.outcome, "win");
  assert.strictEqual(s.body.autoSettled, true);
  assert.strictEqual(s.result.resolvedTime, T0 + MS15);
});
