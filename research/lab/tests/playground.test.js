// The playground's builder (research/lab/playground.js) on hand-made days, each answer written by hand first
// (PLAYGROUND.md, done when 1). An Asia range of 100 to 110, a touch of the high: back inside is down, beyond is up.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../playground.js");

const MIN = 60000, M5 = 5 * MIN, T0 = Date.UTC(2024, 0, 10, 8, 0); // a winter Wednesday, 09:00 Berlin
const bar = (i, o, h, l, c) => ({ time: T0 + i * MIN, open: o, high: h, low: l, close: c });
const flat = (i, p) => bar(i, p, p, p, p);

test("closesOf: the 5m closes in hundredths of the range from the line, a quiet step keeps the close before it", () => {
  const bars = [flat(0, 110), flat(4, 111), flat(5, 109)]; // minutes 6 to 14 trade nothing
  assert.deepEqual(G.closesOf(bars, T0, T0 + 15 * MIN, 110, 10, 1), [10, -10, -10]);
  // turned for a low: below the line is up
  assert.deepEqual(G.closesOf(bars, T0, T0 + 10 * MIN, 110, 10, -1), [-10, 10]);
});

test("bucket: 1m candles into 5m candles from an aligned start, a quiet 5m none", () => {
  const got = G.bucket([bar(0, 1, 3, 1, 2), bar(1, 2, 5, 0, 4), bar(12, 7, 8, 6, 7)], T0, T0 + 15 * MIN, M5);
  assert.deepEqual(got, [{ time: T0, open: 1, high: 5, low: 0, close: 4 }, { time: T0 + 10 * MIN, open: 7, high: 8, low: 6, close: 7 }]);
});

// the 5m and 15m candles with their structure series written by hand: the event's own close is when it is known
const series = (ms, rows) => ({ ms, bars: rows.map((r) => ({ time: r.t, high: r.h, low: r.l, close: r.c })), internal: rows.map((r) => r.s || { state: 0, event: false, dir: 0 }) });

test("eventsOf: each tool at the close of the candle that made it, from the start to 15:30, nothing before the start", () => {
  const start = T0 + 5 * MIN, end = T0 + 6 * 60 * MIN;
  const five = series(M5, [
    { t: T0 - 5 * MIN, h: 111, l: 108, c: 109, s: { state: -1, event: true, dir: -1, isChoch: true } }, // closes at T0: before the start
    { t: T0, h: 111, l: 109, c: 110.5 }, // closes at the start, beyond: no close back inside
    { t: T0 + 5 * MIN, h: 110.5, l: 109, c: 109.5 }, // closes back inside at start + 5
    { t: T0 + 10 * MIN, h: 110, l: 108, c: 108.5, s: { state: -1, event: true, dir: -1, isChoch: true } }, // a change of character back inside, known at start + 10
    { t: T0 + 15 * MIN, h: 112, l: 108, c: 111.5, s: { state: 1, event: true, dir: 1, isChoch: true } }, // a break beyond at start + 15
  ]);
  const fifteen = series(15 * MIN, [{ t: T0, h: 111, l: 108, c: 108.5, s: { state: -1, event: true, dir: -1, isChoch: false } }]); // a break of structure, no change of character
  const gaps = [
    { dir: -1, lo: 108.6, hi: 109.4, knownAt: T0 + 15 * MIN, closedThroughAt: T0 + 60 * MIN },
    { dir: 1, lo: 111, hi: 111.2, knownAt: end + M5, closedThroughAt: null }, // known after 15:30: not counted
  ];
  const minutes = [bar(5, 110, 110, 109, 109), bar(40, 104, 104, 99.5, 100)]; // the other line (100) reached at minute 40
  const ev = G.eventsOf({ start, end, side: "high", line: 110, range: 10, other: 100, five, fifteen, gaps, minutes });
  assert.equal(ev.close5.m, 5);
  assert.equal(ev.choch5.m, 10);
  assert.equal(ev.brk5.m, 15);
  assert.equal(ev.choch15, null, "a break of structure back inside is no change of character");
  assert.equal(ev.gapBack.m, 10);
  assert.equal(ev.gapOn, null);
  assert.equal(ev.other.m, 35);
});

// a case for the orders: the touch of the high at 110, the start at T0, entries end at T0 + 6h
const caseOf = (o = {}) => Object.assign({
  side: "high", line: 110, range: 10, high: 110, low: 100, start: T0, nyOpen: T0 + 6 * 60 * MIN, dayEnd: T0 + 15 * 60 * MIN,
  levels: { nearest: 0.5, prevDay: null }, wickTo: () => 112, five: () => ({ high: 111, low: 109 }),
}, o);

test("orderOf: the menu in prices, decided at a close and in 3 minutes later", () => {
  const tick = 0.1, k = caseOf(), ev = { choch5: { m: 10, hi: 111.5, lo: 108 }, gapBack: { m: 15, lo: 108.6, hi: 109.4, through: T0 + 60 * MIN } };
  assert.deepEqual(G.orderOf("back.alert.wick.mid", k, ev, tick), { side: -1, entryTime: T0 + 3 * MIN, stop: 112.1, market: true, target: 105 });
  assert.deepEqual(G.orderOf("back.choch5.candle.r1", k, ev, tick), { side: -1, entryTime: T0 + 13 * MIN, stop: 111.6, market: true, targetR: 1 });
  // a gap's limit rests at its near edge (price left it below), its stop beyond the far edge, ended by a close through it
  assert.deepEqual(G.orderOf("back.gap15.candle.other", k, ev, tick), { side: -1, entryTime: T0 + 18 * MIN, stop: 109.5, market: false, entry: 108.6, expiresAt: T0 + 60 * MIN, cancelOnTarget: true, target: 100 });
  assert.deepEqual(G.orderOf("on.retest.mid.level", k, ev, tick), { side: 1, entryTime: T0 + 3 * MIN, stop: 105, market: false, entry: 110, expiresAt: T0 + 6 * 60 * MIN, cancelOnTarget: true, target: 115 });
  assert.deepEqual(G.orderOf("on.brk5.candle.r2", k, ev, tick), { none: "no trigger" }, "no break beyond: no trade");
  assert.deepEqual(G.orderOf("on.alert.mid.prevDay", k, ev, tick), { none: "no trade" }, "no previous day's line beyond");
  // decided after 15:30: entries have ended
  assert.deepEqual(G.orderOf("back.choch5.wick.r1", k, { choch5: { m: 6 * 60, hi: 1, lo: 1 } }, tick), { none: "no trigger" });
});

test("play: the strict player's result, with how far it went against and for, in R", () => {
  const k = caseOf(), tick = 0.1;
  // a short at the open of minute 3 (110), stop 112, target 1R (108): against to 111 (-0.5R), then the target
  const bars = [flat(0, 110), flat(1, 110), flat(2, 110), bar(3, 110, 111, 109.5, 110.5), bar(4, 110.5, 110.5, 107.9, 108)];
  const o = { side: -1, entryTime: T0 + 3 * MIN, stop: 112, market: true, targetR: 1 };
  assert.deepEqual(G.play(bars, o, k, tick), [1, 1, 3, 1, -0.5, 1]);
  // the stop, through a gap: the open beyond it is the fill of the stop
  const gap = [flat(3, 110), bar(4, 113, 113, 112.5, 113)];
  assert.deepEqual(G.play(gap, o, k, tick), [2, -1.5, 3, 1, -1.5, 0]);
  // a stop more than 3 percent from the fill: no trade
  assert.deepEqual(G.play(bars, Object.assign({}, o, { stop: 114 }), k, tick), [5]);
  // still open when its minutes end, inside its 24 hours: open. Cut at a day of another part: dropped
  const open = [flat(3, 110), flat(4, 109)];
  assert.deepEqual(G.play(open, o, k, tick), [3, null, 3, null, 0, 0.5]);
  assert.deepEqual(G.play(open, o, k, tick, T0 + 10 * MIN), [8]);
  // an order with no trigger
  assert.deepEqual(G.play(bars, { none: "no trigger" }, k, tick), [0]);
});

test("fillOf: a limit already beyond its price fills at the open, as the strict player fills a gap", () => {
  const o = { side: 1, entryTime: T0, entry: 110, market: false, expiresAt: T0 + 10 * MIN };
  assert.deepEqual(G.fillOf([bar(0, 109, 109.5, 108.8, 109)], o), { at: T0, price: 109, open: true });
  assert.deepEqual(G.fillOf([bar(0, 111, 111, 109.9, 110.5)], o), { at: T0, price: 110, open: false });
  assert.equal(G.fillOf([bar(12, 109, 109, 109, 109)], o), null, "expired before");
});

test("idOf: a case's name says neither its market nor its date, and is the same every time", () => {
  const a = G.idOf("BTC", "2020-01-02");
  assert.match(a, /^[0-9a-f]{10}$/);
  assert.equal(a, G.idOf("BTC", "2020-01-02"));
  assert.notEqual(a, G.idOf("ETH", "2020-01-02"));
});

test("the menu is fixed: 72 trades a case, in its written order", () => {
  assert.equal(G.PLAYS.length, 5 * 2 * 4 + 4 * 2 * 4);
  assert.equal(G.PLAYS[0], "back.alert.wick.mid");
  assert.deepEqual(G.MARKETS, ["BTC", "ETH", "SOL", "DOT", "XRP", "LTC", "DOGE", "ADA"]);
});
