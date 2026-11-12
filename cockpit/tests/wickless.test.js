// The wickless candles of "xGhozt Wickless Candles" (a closed source TradingView indicator), checked against the indicator's
// own markers captured from TradingView on 2026-11-11: BTC, ETH and SOL on Kraken at 1m, 5m, 15m, 1h and 4h, 299 closed
// candles each (fixtures/tv-wickless, [timeMs, open, high, low, close, up, down]).
// Run: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const W = require("../engine/wickless.js");

const DIR = path.join(__dirname, "fixtures", "tv-wickless");
const captures = fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => ({ f, ...JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) }));
const asBars = (rows) => rows.map(([time, open, high, low, close]) => ({ time, open, high, low, close }));
const MIN = 60000;

test("the marks match TradingView's on every captured candle of 3 coins and 5 timeframes", () => {
  assert.equal(captures.length, 15);
  let n = 0;
  for (const c of captures) {
    const marks = W.wicklessMarks(asBars(c.bars));
    assert.equal(marks.length, c.bars.length, c.f);
    c.bars.forEach((b, i) => {
      assert.equal(marks[i].up ? 1 : 0, b[5], `${c.f} ${new Date(b[0]).toISOString()} up`);
      assert.equal(marks[i].down ? 1 : 0, b[6], `${c.f} ${new Date(b[0]).toISOString()} down`);
      n++;
    });
  }
  assert.equal(n, 4485);
});

test("the open must be the low or high exactly, the wick on the closing side does not count", () => {
  const m = W.wicklessMarks([
    { time: 0, open: 100, high: 105, low: 100, close: 104 }, // flat bottom bull, a wick above: up
    { time: 1, open: 100, high: 105, low: 99.99, close: 104 }, // a wick of 0.01 below: nothing
    { time: 2, open: 105, high: 105, low: 100, close: 101 }, // flat top bear: down
    { time: 3, open: 100, high: 104, low: 100, close: 104 }, // no wick at all, bull: up
    { time: 4, open: 104, high: 104, low: 100, close: 104 }, // close equals open at the high: nothing (7 of 7 on TradingView)
    { time: 5, open: 100, high: 104, low: 100, close: 100 }, // close equals open at the low: nothing
    { time: 6, open: 100, high: 104, low: 98, close: 98 }, // bear closing at its low, wick above: nothing
  ]);
  assert.deepEqual(m.map((x) => (x.up ? "up" : x.down ? "down" : "-")), ["up", "-", "down", "up", "-", "-", "-"]);
});

test("the short names and missing prices", () => {
  assert.deepEqual(W.wicklessMarks([]), []);
  assert.deepEqual(W.wicklessMarks([{ t: 0, o: 1, h: 2, l: 1, c: 2 }]), [{ up: true, down: false }]);
  assert.deepEqual(W.wicklessMarks([{ time: 0, open: null, high: 2, low: 1, close: 2 }]), [{ up: false, down: false }]);
});

test("events: each closed wickless candle with its open as the level, known at the candle's close, the forming candle left out", () => {
  const bars = [
    { time: 0, open: 100, high: 105, low: 100, close: 104 },
    { time: 15 * MIN, open: 104, high: 104, low: 101, close: 102 },
    { time: 30 * MIN, open: 102, high: 106, low: 102, close: 105 }, // still forming at now
  ];
  const ev = W.wicklessEvents(bars, 15 * MIN, { now: 40 * MIN });
  assert.deepEqual(ev, [
    { dir: 1, level: 100, time: 0, knownAt: 15 * MIN },
    { dir: -1, level: 104, time: 15 * MIN, knownAt: 30 * MIN },
  ]);
  // with no `now` every candle counts as closed
  assert.equal(W.wicklessEvents(bars, 15 * MIN).length, 3);
});

test("no lookahead: the events of a candle never change when later candles arrive", () => {
  const c = captures.find((x) => x.f === "tv-btcusd-15.json");
  const bars = asBars(c.bars);
  const all = W.wicklessEvents(bars, 15 * MIN);
  for (const cut of [50, 150, 298]) {
    const part = W.wicklessEvents(bars.slice(0, cut), 15 * MIN);
    assert.deepEqual(part, all.filter((e) => e.time < bars[cut].time));
  }
});
