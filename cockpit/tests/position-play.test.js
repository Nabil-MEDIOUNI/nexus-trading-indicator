// The chart's position player (engine/position-play.js) on the shared cases of fixtures/position-play-cases.json, the same
// cases the server's player (server/position_result.py) is held to in tests/test_position_play.py. 2026-10-31: a BTC short showed
// "Entry price not reached" while the 15m candle had traded through its entry, on minutes the history had not caught up.
// Run: node --test cockpit/tests/position-play.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const P = require("../engine/position-play.js");

const MIN = 60000;
const data = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "position-play-cases.json"), "utf8"));

for (const c of data.cases) {
  test(c.name, () => {
    const base = data.base, tr = c.trade;
    const bars = c.rows.map((r) => ({ time: base + r[0] * MIN, open: r[1], high: r[2], low: r[3], close: r[4] }));
    const holes = c.holes.map(([a, b]) => [base + a * MIN, base + b * MIN]);
    const got = P.play(bars, { side: tr.side, entryTime: base + Math.round(tr.entryTime * MIN), entry: tr.entry, stop: tr.stop, target: tr.target, market: !!tr.market }, holes);
    const want = Object.assign({}, c.expect);
    if (want.at != null) want.at = base + want.at * MIN;
    if (want.from != null) want.from = base + want.from * MIN;
    assert.deepStrictEqual(got, want);
  });
}

test("rows as arrays play the same as bars", () => {
  const base = data.base, c = data.cases[0], tr = c.trade;
  const rows = c.rows.map((r) => [base + r[0] * MIN, r[1], r[2], r[3], r[4]]);
  const got = P.play(rows, { side: tr.side, entryTime: base, entry: tr.entry, stop: tr.stop, target: tr.target }, []);
  assert.strictEqual(got.exit, "target");
});

// 2026-10-31: the position drawing (web/draw-tools.js) had its own copy of these rules, without the jump over the entry and
// without the holes, so on missing minutes it drew no green block while the badge said "Target hit". It now walks the minutes
// with walk(), which must end where play() ends on every shared case.
for (const c of data.cases) {
  test(`the drawing's walk ends where play ends: ${c.name}`, () => {
    const base = data.base, tr = c.trade;
    const bars = c.rows.map((r) => ({ time: base + r[0] * MIN, open: r[1], high: r[2], low: r[3], close: r[4] }));
    const holes = c.holes.map(([a, b]) => [base + a * MIN, base + b * MIN]);
    const trade = { side: tr.side, entryTime: base + Math.round(tr.entryTime * MIN), entry: tr.entry, stop: tr.stop, target: tr.target, market: !!tr.market };
    const got = P.play(bars, trade, holes), w = P.walk(bars, trade, holes);
    if (got.exit === "target" || got.exit === "stop") {
      assert.strictEqual(w.exit.kind, got.exit);
      assert.strictEqual(w.exit.t, got.at);
      assert.strictEqual(w.path[w.path.length - 1].p, got.exit === "target" ? tr.target : tr.stop);
    } else assert.strictEqual(w.exit, null);
    if (got.exit === "unknown") assert.strictEqual(w.blind, got.from);
    if (got.exit === "not triggered") assert.strictEqual(w.entered, null);
  });
}

test("the walk stops at the chart's moment and keeps one point per chart candle", () => {
  const base = data.base, tr = { side: -1, entryTime: base, entry: 100, stop: 103, target: 95 };
  // minutes 0 to 9: in at minute 1, then drifting, never at the stop or the target
  const bars = [[0, 101, 101.5, 100.5, 101], [1, 101, 101, 99.5, 99.8], [2, 99.8, 100, 99, 99.2], [3, 99.2, 99.6, 98.8, 99], [4, 99, 99.5, 98.5, 98.6],
    [5, 98.6, 99, 98.2, 98.4], [6, 98.4, 98.9, 98, 98.1], [7, 98.1, 98.6, 97.8, 97.9], [8, 97.9, 98.3, 97.5, 97.6], [9, 97.6, 98, 97.2, 97.3]]
    .map((r) => ({ time: base + r[0] * MIN, open: r[1], high: r[2], low: r[3], close: r[4] }));
  const slotOf = (t) => t - ((t - base) % (5 * MIN)); // 5m chart candles
  const w = P.walk(bars, tr, [], { limit: base + 7 * MIN, slotOf });
  assert.strictEqual(w.entered, base + MIN);
  assert.deepStrictEqual(w.path.map((x) => [x.slot - base, x.t - base, x.p]), [[0, 5 * MIN, 98.6], [5 * MIN, 7 * MIN, 98.1]]);
  assert.strictEqual(w.exit, null);
});

// The strict mode: the limit and the target need a trade through by one tick,
// the stop a touch, a market entry fills at the next 1m open. The backtest, the forward test and the accounts play with it,
// held to fixtures/position-play-strict-cases.json, the same cases tests/test_position_play.py holds the server's player to.
const strict = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "position-play-strict-cases.json"), "utf8"));
for (const c of strict.cases) {
  test(`strict: ${c.name}`, () => {
    const base = strict.base, tr = c.trade;
    const bars = c.rows.map((r) => ({ time: base + r[0] * MIN, open: r[1], high: r[2], low: r[3], close: r[4] }));
    const holes = c.holes.map(([a, b]) => [base + a * MIN, base + b * MIN]);
    const trade = { side: tr.side, entryTime: base + Math.round(tr.entryTime * MIN), entry: tr.entry, stop: tr.stop, target: tr.target, targetR: tr.targetR, market: !!tr.market, cancelOnTarget: !!tr.cancelOnTarget, expiresAt: tr.expiresAt != null ? base + tr.expiresAt * MIN : null };
    const got = P.play(bars, trade, holes, { strict: true, tick: strict.tick });
    const want = Object.assign({}, c.expect);
    if (want.at != null) want.at = base + want.at * MIN;
    if (want.from != null) want.from = base + want.from * MIN;
    assert.deepStrictEqual(got, want);
  });
}

// The stop entry of the strict mode (trade.stopEntry, the twin of position_result.play_strict's stop_entry): the order fills when a
// minute touches its price from the other side, at its price, or at the minute's open when that open is already past it.
// Held to fixtures/position-play-stop-entry-cases.json, the same cases tests/test_position_play.py holds the server's player
// to. Its first cases are the server's own tests (tests/test_reviews_exits.py AStopEntry), with the same candles.
const stopEntry = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "position-play-stop-entry-cases.json"), "utf8"));
function stopEntryCase(c) {
  const base = stopEntry.base, tr = c.trade;
  const bars = c.rows.map((r) => ({ time: base + r[0] * MIN, open: r[1], high: r[2], low: r[3], close: r[4] }));
  const holes = c.holes.map(([a, b]) => [base + a * MIN, base + b * MIN]);
  const trade = { side: tr.side, entryTime: base + Math.round(tr.entryTime * MIN), entry: tr.entry, stop: tr.stop, target: tr.target, targetR: tr.targetR, market: !!tr.market, cancelOnTarget: !!tr.cancelOnTarget, expiresAt: tr.expiresAt != null ? base + tr.expiresAt * MIN : null, stopEntry: !!tr.stopEntry, slipPct: tr.slipPct };
  const want = Object.assign({}, c.expect);
  if (want.at != null) want.at = base + want.at * MIN;
  if (want.from != null) want.from = base + want.from * MIN;
  return { bars, holes, trade, want };
}
for (const c of stopEntry.cases) {
  test(`stop entry: ${c.name}`, () => {
    const { bars, holes, trade, want } = stopEntryCase(c);
    assert.deepStrictEqual(P.play(bars, trade, holes, { strict: true, tick: stopEntry.tick }), want);
  });
}

test("stop entry: a trade without stopEntry plays every strict case as before", () => {
  // the option is off unless asked for: undefined, null and false are all the limit order of the strict cases
  for (const c of strict.cases) {
    const base = strict.base, tr = c.trade;
    const bars = c.rows.map((r) => ({ time: base + r[0] * MIN, open: r[1], high: r[2], low: r[3], close: r[4] }));
    const holes = c.holes.map(([a, b]) => [base + a * MIN, base + b * MIN]);
    const trade = { side: tr.side, entryTime: base + Math.round(tr.entryTime * MIN), entry: tr.entry, stop: tr.stop, target: tr.target, targetR: tr.targetR, market: !!tr.market, cancelOnTarget: !!tr.cancelOnTarget, expiresAt: tr.expiresAt != null ? base + tr.expiresAt * MIN : null };
    const want = P.play(bars, trade, holes, { strict: true, tick: strict.tick });
    for (const off of [null, false]) assert.deepStrictEqual(P.play(bars, Object.assign({ stopEntry: off }, trade), holes, { strict: true, tick: strict.tick }), want, c.name);
  }
});

test("stop entry: a result never changes when later minutes arrive", () => {
  // no lookahead: a trade that ended plays the same on the minutes up to its exit alone, and with any minutes after them
  for (const c of stopEntry.cases) {
    const { bars, holes, trade, want } = stopEntryCase(c);
    if (want.exit !== "stop" && want.exit !== "target") continue;
    const upTo = bars.filter((b) => b.time <= want.at), last = bars[bars.length - 1].time;
    const wild = [1, 2, 3].map((i) => ({ time: last + i * MIN, open: 1, high: 1e6, low: 0.001, close: 500 }));
    assert.deepStrictEqual(P.play(upTo, trade, holes, { strict: true, tick: stopEntry.tick }), want, c.name);
    assert.deepStrictEqual(P.play(bars.concat(wild), trade, holes, { strict: true, tick: stopEntry.tick }), want, c.name);
  }
});

test("strict without a tick is refused", () => {
  assert.throws(() => P.play([], { side: 1, entryTime: 0, entry: 100, stop: 98, target: 103 }, [], { strict: true }), /tick/);
});

test("strict without a target, or with minutes that have no open, is refused", () => {
  assert.throws(() => P.play([], { side: 1, entryTime: 0, entry: 100, stop: 98 }, [], { strict: true, tick: 0.1 }), /target/);
  assert.throws(() => P.play([{ time: 0, high: 101, low: 99, close: 100 }], { side: 1, entryTime: 0, entry: 100, stop: 98, target: 103 }, [], { strict: true, tick: 0.1 }), /open/);
});

// R on the typed risk (fixtures/position-play-r-typed-cases.json, ADA 2020-09-03 in autolab/theses/ROADA/run.md): a limit that
// gapped to near its stop cost tens of R when R was measured on the fill's distance. tests/test_position_play.py holds the
// server's player to the same cases.
const rTyped = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "position-play-r-typed-cases.json"), "utf8"));
for (const c of rTyped.cases) {
  test(`R typed: ${c.name}`, () => {
    const base = rTyped.base, tr = c.trade;
    const bars = c.rows.map((r) => ({ time: base + r[0] * MIN, open: r[1], high: r[2], low: r[3], close: r[4] }));
    const trade = { side: tr.side, entryTime: base + Math.round(tr.entryTime * MIN), entry: tr.entry, stop: tr.stop, target: tr.target, targetR: tr.targetR, market: !!tr.market, stopEntry: !!tr.stopEntry, slipPct: tr.slipPct };
    const want = Object.assign({}, c.expect, { at: base + c.expect.at * MIN });
    assert.deepStrictEqual(P.play(bars, trade, [], { strict: true, tick: rTyped.tick }), want);
  });
}
