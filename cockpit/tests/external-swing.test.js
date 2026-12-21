// The external swing (Justin Bennett) and the bias it gives: a swing low is confirmed once a candle's body closes above the
// high before it (TJR's break of structure, never a wick), and it is external only when the pullback to it lasted a day and
// took an internal low it built itself, by a close or a wick well past it. Made up candles, no network, no history.
//   node --test cockpit/tests/external-swing.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const X = require("../engine/external-swing.js");
const M = require("../engine/market.js");

const H4 = 4 * 3600000, T0 = Date.UTC(2026, 0, 5);
// candles from [open, high, low, close] rows, one every 4 hours
const mk = (rows) => rows.map(([o, h, l, c], i) => ({ time: T0 + i * H4, open: o, high: h, low: l, close: c }));
// candles from a path of closes: each candle opens at the last close, its wicks a little past its body
const path = (closes) => mk(closes.map((c, i) => { const o = i ? closes[i - 1] : c; return [o, Math.max(o, c) * 1.002, Math.min(o, c) * 0.998, c]; }));

// A leg up from 99 to 110 (the high at candle 9), then a pullback of 24 hours (6 candles of 4H) that builds an internal low
// of 106 at candle 11 and runs under it to 103.0 at candle 15, then a body close above 110 at candle 19.
const LEG = [
  [100, 101, 99, 100.5], [100.5, 102, 100, 101.8], [101.8, 103, 101.5, 102.8], [102.8, 102.9, 101.2, 101.5],
  [101.5, 104, 101.4, 103.8], [103.8, 105, 103.7, 104.8], [104.8, 104.9, 103.6, 104], [104, 106.5, 104.2, 106.3],
  [106.3, 108, 106, 107.8], [107.8, 110, 107.5, 109.8], [109.8, 109.9, 108, 108.2],
];
const UP = LEG.concat([
  [108.2, 108.4, 106, 106.3], [106.3, 107.5, 106.2, 107.2], [107.2, 107.6, 106.4, 106.8], [106.8, 107, 104.5, 104.7],
  [104.7, 105, 103, 103.3], [103.3, 105.5, 103.2, 105.3], [105.3, 107.5, 105, 107.3], [107.3, 109.5, 107, 109.3],
  [109.3, 111, 109, 110.8], [110.8, 112, 110.5, 111.8],
]);
// the same leg, but the pullback stops at 106.0 and never builds an internal low under it, then a close above 110
const SHALLOW = LEG.concat([
  [108.2, 108.4, 106, 106.3], [106.3, 107.5, 106.2, 107.2], [107.2, 107.6, 106.4, 106.8], [106.8, 107, 106.1, 106.5],
  [106.5, 107.5, 106.3, 107.3], [107.3, 108.5, 107, 108.3], [108.3, 110.8, 108, 110.6],
]);

// Bennett's two EURUSD 1H shapes (autolab/theses/FRAMES3/note.md S2, the bars read off his frames, the hours made up).
const H1 = 3600000, N0 = Date.UTC(2025, 10, 26);
const mk1 = (rows) => rows.map(([o, h, l, c], i) => ({ time: N0 + i * H1, open: o, high: h, low: l, close: c }));
// 26 to 28 Nov 2025: a clean leg up to the high 1.1612 (candle 4, no pivot low in the leg), a pullback to 1.1580 (candle 7,
// "internal liquidity is this low right here", 06:14), a day sideways above it, a run under it to 1.15564 (candle 30), then
// the close above 1.1612 (candle 33): "we took internal liquidity giving us that external low" (06:47).
function nov({ run = [[1.159, 1.1592, 1.157, 1.1572], [1.1572, 1.1574, 1.15564, 1.156]] } = {}) {
  const rows = [
    [1.154, 1.1552, 1.1538, 1.155], [1.155, 1.1565, 1.1548, 1.1563], [1.1563, 1.158, 1.1561, 1.1578], [1.1578, 1.1596, 1.1576, 1.1594],
    [1.1594, 1.1612, 1.1592, 1.1606], [1.1606, 1.1608, 1.1595, 1.1597], [1.1597, 1.1599, 1.1584, 1.1586], [1.1586, 1.159, 1.158, 1.1588],
  ];
  // the day sideways: lows that only rise, so no other internal low is built
  for (let k = 0; k < 21; k++) rows.push([1.1588, 1.1598, 1.1584 + k * 0.00001, 1.159]);
  const low = Math.min(...run.map((r) => r[2])), c = run[run.length - 1][3];
  return rows.concat(run, [[c, 1.1585, low + 0.00002, 1.1583], [1.1583, 1.1605, 1.1581, 1.1603], [1.1603, 1.1625, 1.1601, 1.162]]);
}
// 10 to 11 Dec 2025: a stepped leg up to 1.1650 (internal lows 1.1603 and 1.1615 in the leg), a pullback of 3 hours that
// builds a low of 1.1625 and runs well under it to 1.1608, then a close above 1.1650: "this right here is not enough to
// build that internal liquidity ... this was never your external low" (10:17 to 10:29).
const DEC = [
  [1.161, 1.1616, 1.1606, 1.1614], [1.1614, 1.1615, 1.1603, 1.1605], [1.1605, 1.1625, 1.1604, 1.1622], [1.1622, 1.163, 1.1618, 1.1628],
  [1.1628, 1.1629, 1.1615, 1.1617], [1.1617, 1.164, 1.1616, 1.1638], [1.1638, 1.165, 1.1636, 1.1645], [1.1645, 1.1646, 1.1625, 1.1628],
  [1.1628, 1.1636, 1.1626, 1.1634], [1.1634, 1.1635, 1.1608, 1.161], [1.161, 1.164, 1.1609, 1.1638], [1.1638, 1.166, 1.1636, 1.1655],
];
const lowOf = (s, breakLevel) => s.swings.find((w) => w.side === "low" && w.breakLevel === breakLevel);

test("Bennett 26 to 28 Nov: the internal low counts when it is built inside the pullback, after the broken high", () => {
  // Before this fix the internal lows were the pivot lows of the leg before the high, and the break was of the latest
  // pivot high, a lower high of the sideways day. Then the low Bennett circles could never count.
  const bars = mk1(nov());
  const s = X.externalStructure(bars);
  const low = lowOf(s, 1.1612);
  assert.ok(low, "the close above 1.1612 confirms the low");
  assert.deepStrictEqual([low.external, low.price, low.at, low.tookInternal], [true, 1.15564, bars[30].time, 1]);
  assert.deepStrictEqual([low.breakAt, low.knownAt, low.pullbackMs], [bars[33].time, bars[33].time + H1, 26 * H1]);
  assert.deepStrictEqual([s[32].bias, s[33].bias], [0, 1]);
});

test("Bennett 10 to 11 Dec: a pullback of a few hours never makes an external low, even when it runs an internal low", () => {
  const s = X.externalStructure(mk1(DEC));
  const low = lowOf(s, 1.165);
  assert.ok(low, "the close above 1.1650 confirms the low");
  assert.deepStrictEqual([low.price, low.tookInternal, low.pullbackMs, low.external], [1.1608, 1, 3 * H1, false]);
  assert.strictEqual(s[11].bias, 0);
  // the build time is a number a card can name: with no minimum the same low is external
  assert.strictEqual(lowOf(X.externalStructure(mk1(DEC), { minBuildMs: 0 }), 1.165).external, true);
  assert.strictEqual(X.EXTERNAL_DEFAULTS.minBuildMs, 24 * H1);
});

test("a take is a close past the internal low or a wick well past it, never a wick of a pip", () => {
  // the swing low wicks 1 pip under 1.1580 and closes back above it: no take ("more than a wick of a pip or two", 10:30)
  const pip = lowOf(X.externalStructure(mk1(nov({ run: [[1.159, 1.1592, 1.1582, 1.1584], [1.1584, 1.1586, 1.1579, 1.1583]] }))), 1.1612);
  assert.deepStrictEqual([pip.price, pip.tookInternal, pip.external], [1.1579, 0, false]);
  // the same wick with a close under 1.1580 takes it
  const close = lowOf(X.externalStructure(mk1(nov({ run: [[1.159, 1.1592, 1.1582, 1.1584], [1.1584, 1.1586, 1.1579, 1.15795]] }))), 1.1612);
  assert.deepStrictEqual([close.tookInternal, close.external], [1, true]);
  // a wick 10 pips under it, more than a tenth of the pullback from 1.1612, takes it with no close under
  const deep = lowOf(X.externalStructure(mk1(nov({ run: [[1.159, 1.1592, 1.1582, 1.1584], [1.1584, 1.1586, 1.157, 1.1585]] }))), 1.1612);
  assert.deepStrictEqual([deep.price, deep.tookInternal, deep.external], [1.157, 1, true]);
  assert.strictEqual(X.EXTERNAL_DEFAULTS.takeDepth, 0.1);
});

test("an external low on the 4H: a day long pullback ran an internal low it built, then a body close broke the high", () => {
  // This first test read the old rule: internal lows were the pivot lows of the leg before the high (101.2 and 103.6). It
  // now reads Bennett's: the low the pullback itself built (106, candle 11), after the high and before the swing low.
  const bars = mk(UP);
  const s = X.externalStructure(bars);
  const low = lowOf(s, 110);
  assert.ok(low, "the break of 110 is seen");
  assert.deepStrictEqual([low.external, low.price, low.at, low.tookInternal, low.pullbackMs], [true, 103, bars[15].time, 1, 6 * H4]);
  assert.strictEqual(low.breakAt, bars[19].time); // 110.8 is the first close above 110
  assert.strictEqual(low.knownAt, bars[19].time + H4);
  // the close under 103.6 at candle 15 confirmed the high 110, but its rally from 103.6 took 12 hours: it stays internal
  const high = s.swings.find((w) => w.side === "high" && w.breakLevel === 103.6);
  assert.deepStrictEqual([high.external, high.price, high.at, high.breakAt], [false, 110, bars[9].time, bars[15].time]);
  assert.deepStrictEqual([s[15].bias, s[18].bias, s[19].bias], [0, 0, 1]);
  assert.deepStrictEqual([X.biasLabel(s[19].bias), X.biasLabel(-1), X.biasLabel(0)], ["up", "down", null]);
});

test("a pullback that built no internal low leaves the low internal, and the bias does not come from it", () => {
  const s = X.externalStructure(mk(SHALLOW));
  const low = lowOf(s, 110);
  assert.ok(low, "the break of 110 is seen");
  assert.deepStrictEqual([low.external, low.tookInternal, low.price], [false, 0, 106]);
  assert.strictEqual(s[17].bias, 0);
});

test("a wick past the high is no break: only a body close is", () => {
  const rows = UP.slice(0, 17).concat([[109, 111, 108.5, 110], [110, 111, 108.5, 109], [109, 111, 108.5, 110], [110, 111, 108.5, 110]]);
  const s = X.externalStructure(mk(rows));
  assert.ok(!s.swings.some((w) => w.breakIdx >= 17), "a wick broke nothing");
  assert.ok(!s.swings.some((w) => w.external), "no external swing");
  assert.strictEqual(s[rows.length - 1].bias, 0);
});

test("the bias turns down when a body closes under the external low, and a label is read at a time", () => {
  const rows = UP.concat([[111.8, 112, 109, 109.5], [109.5, 109.8, 106, 106.5], [106.5, 107, 103.5, 103.8], [103.8, 104, 102.5, 102.9]]);
  const bars = mk(rows);
  const s = X.externalStructure(bars);
  assert.strictEqual(s[23].bias, 1);
  assert.strictEqual(s[24].bias, -1); // 102.9 closes under the external low 103.0
  assert.deepStrictEqual([s[24].event.kind, s[24].event.price], ["external-break", 103]);
  // a close at the line is not under it
  const atLine = X.externalStructure(mk(rows.slice(0, 24).concat([[103.8, 104, 102.5, 103]])));
  assert.strictEqual(atLine[24].bias, 1);
  // at a time: the last candle closed by then
  assert.strictEqual(X.biasAt(s, bars, H4, bars[24].time + H4), "down");
  assert.strictEqual(X.biasAt(s, bars, H4, bars[24].time + H4 - 1), "up");
  assert.strictEqual(X.biasAt(s, bars, H4, T0), null);
});

test("pivot points are the same pivots the internal structure breaks", () => {
  const bars = mk(UP.concat(SHALLOW, UP));
  const piv = M.pivotPoints(bars, 1);
  const s = M.internalStructureSeries(bars, 1);
  for (const e of s.filter((x) => x && x.event)) {
    const p = piv.find((q) => q.idx === e.pivotIdx && q.side === (e.dir === 1 ? "high" : "low"));
    assert.ok(p, "every broken pivot is a pivot point");
    assert.strictEqual(p.price, e.level);
  }
});

test("no lookahead: the bias and every swing known at a candle's close never change when later candles arrive", () => {
  let a = 5;
  const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  const closes = [100];
  for (let i = 1; i < 1500; i++) closes.push(closes[i - 1] * (1 + (rnd() - 0.5) * 0.03));
  const bars = path(closes);
  for (const len of [1, 2, 3]) {
    const full = X.externalStructure(bars, { len });
    // a day long pullback that ran a low it built is rarer than the old reading: 16, 12 and 7 at len 1, 2 and 3
    assert.ok(full.swings.filter((w) => w.external).length > 5, "the walk holds external swings");
    for (const cut of [50, 400, 777, 1200]) {
      const part = X.externalStructure(bars.slice(0, cut), { len });
      assert.deepStrictEqual(Array.from(part), Array.from(full).slice(0, cut), `len ${len} cut ${cut}`);
      assert.deepStrictEqual(part.swings, full.swings.filter((w) => w.breakIdx < cut), `swings len ${len} cut ${cut}`);
    }
    // and a cut right after each break, where a value that read one candle ahead would show
    for (const w of full.swings) {
      const part = X.externalStructure(bars.slice(0, w.breakIdx + 1), { len });
      assert.deepStrictEqual(part.swings[part.swings.length - 1], w, `len ${len} the swing broken at ${w.breakIdx}`);
      assert.deepStrictEqual(part[w.breakIdx], full[w.breakIdx], `len ${len} the bias at ${w.breakIdx}`);
    }
  }
});
