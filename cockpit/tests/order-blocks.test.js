// Executable definitions of order blocks, FVGs, zone status, CHoCH link and legs.
// Part 1 uses a few hand-drawn candles. Part 2 is the trader's golden set on saved Kraken candles.

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const Z = require("../engine/order-blocks.js");
const E = require("../engine/market.js");

const H = 3600000, T0 = Date.UTC(2026, 8, 1);
// rows are [open, high, low, close]; every candle is one hour long
function bars(rows) { return rows.map((r, i) => ({ time: T0 + i * H, open: r[0], high: r[1], low: r[2], close: r[3], volume: 1 })); }
const calm = [[100, 101, 99, 100.5], [100.5, 101.5, 99.5, 100], [100, 101, 99, 100.5], [100.5, 101.5, 99.5, 100]]; // bodies of 0.5

// ------------------------------------------------------------------ FVG
test("FVG: a strong bullish middle candle with a gap between candle 1 high and candle 3 low is a bullish FVG", () => {
  const b = bars([...calm, [100, 100.6, 99.4, 100.2], [100.2, 108, 100, 107], [107, 110, 104, 109]]); // candle 1 high 100.6, candle 3 low 104
  const f = Z.findFVGs(b, H);
  assert.equal(f.length, 1);
  assert.deepEqual([f[0].dir, f[0].lo, f[0].hi], [1, 100.6, 104]);
  assert.equal(f[0].formedTime, T0 + 7 * H, "known only when the third candle has closed");
});

test("FVG: no gap means no FVG", () => {
  const b = bars([...calm, [100, 100.6, 99.4, 100.2], [100.2, 108, 100, 107], [107, 110, 100.5, 109]]); // candle 3 low is not above candle 1 high
  assert.equal(Z.findFVGs(b, H).length, 0);
});

test("FVG: a weak middle candle means no FVG even with a gap", () => {
  const b = bars([...calm, [100, 100.6, 99.4, 100.2], [100.2, 105, 100, 100.7], [100.7, 110, 104, 109]]); // middle body is only 0.5
  assert.equal(Z.findFVGs(b, H).length, 0);
});

test("FVG: a gap smaller than 0.1 percent of price is ignored", () => {
  const b = bars([...calm, [100, 100.6, 99.4, 100.2], [100.2, 108, 100, 107], [107, 110, 100.65, 109]]); // gap of 0.05
  assert.equal(Z.findFVGs(b, H).length, 0);
});

test("FVG: a strong bearish middle candle with a gap below is a bearish FVG", () => {
  const b = bars([...calm, [100, 100.6, 99.4, 99.8], [99.8, 100, 92, 93], [93, 96, 90, 91]]);
  const f = Z.findFVGs(b, H);
  assert.equal(f.length, 1);
  assert.deepEqual([f[0].dir, f[0].lo, f[0].hi], [-1, 96, 99.4]);
});

// ------------------------------------------------------------------ legFvg (the gap a break leg itself leaves, for the retrace-to-FVG entry)
test("legFvg: the FVG the leg's own impulse candle formed, known exactly at the trigger (the impulse candle's own third candle)", () => {
  const b = bars([...calm, [100, 100.6, 99.4, 100.2], [100.2, 108, 100, 107], [107, 110, 104, 109]]); // formedIdx 6, impulseIdx 5
  assert.deepEqual(Z.legFvg(b, H, 4, 6, 1), Z.findFVGs(b, H)[0]);
  assert.equal(Z.legFvg(b, H, 4, 5, 1), null, "not known yet: the third candle has not closed at the trigger");
  assert.equal(Z.legFvg(b, H, 4, 6, -1), null, "wrong direction");
  assert.equal(Z.legFvg(b, H, 7, 6, 1), null, "the impulse candle is before the leg starts");
});

test("legFvg: a leg with two gaps in its own direction keeps the most recent one", () => {
  const b = bars([...calm, [100, 100.6, 99.4, 100.2], [100.2, 108, 100, 107], [107, 110, 104, 109],
    [109, 109.6, 108, 109.2], [109.2, 117, 109, 116], [116, 120, 113, 118]]); // a second bullish FVG, impulseIdx 8, formedIdx 9
  const g = Z.legFvg(b, H, 4, 9, 1);
  assert.equal(g.formedIdx, 9);
  assert.equal(Z.legFvg(b, H, 4, 6, 1).formedIdx, 6, "bounded to the leg so far: the second gap has not formed yet at this trigger");
});

test("legFvg: no gap in the leg at all is null, not the whole series' unrelated gaps", () => {
  const b = bars([...calm, [100, 100.1, 99.9, 100], [100, 100.1, 99.9, 100], [100, 100.1, 99.9, 100]]); // no strong candle, no gap
  assert.equal(Z.legFvg(b, H, 4, 6, 1), null);
});

// ------------------------------------------------------------------ order block
const bullOB = [...calm, [102, 102.5, 100.5, 101], [101, 101.5, 99, 99.5], [99.5, 108, 99.4, 107]]; // two bearish candles, then a strong bullish one

test("order block: the run of bearish candles before a strong bullish candle that closes above the run is a bullish order block, wick to wick", () => {
  const ob = Z.findOrderBlocks(bars(bullOB), H);
  assert.equal(ob.length, 1);
  assert.deepEqual([ob[0].dir, ob[0].lo, ob[0].hi], [1, 99, 102.5]);
  assert.equal(ob[0].firstIdx, 3, "the last filler candle is bearish too, so the run has three candles");
  assert.equal(ob[0].impulseIdx, 6);
});

test("order block: the impulse must close beyond the run's far edge", () => {
  const b = bars([...calm, [102, 102.5, 100.5, 101], [101, 101.5, 99, 99.5], [99.5, 108, 99.4, 102.4]]); // closes at 102.4, under the run high 102.5
  assert.equal(Z.findOrderBlocks(b, H).length, 0);
});

test("order block: no opposite candle before the impulse means no order block", () => {
  const b = bars([...calm, [100, 101, 99.5, 100.5], [100.5, 108, 100, 107]]);
  assert.equal(Z.findOrderBlocks(b, H).length, 0);
});

test("order block: the bearish version is the run of bullish candles before a strong bearish candle closing below it", () => {
  const b = bars([...calm, [100, 101.5, 99.8, 101], [101, 102, 100.5, 101.8], [101.8, 102, 92, 93]]);
  const ob = Z.findOrderBlocks(b, H);
  assert.equal(ob.length, 1);
  assert.deepEqual([ob[0].dir, ob[0].lo, ob[0].hi], [-1, 99.8, 102]);
});

// ------------------------------------------------------------------ status
test("zone status: a wick through the zone does not end it, a close through the far edge does", () => {
  const wick = bars([...bullOB, [107, 108, 98, 106]]); // wicks to 98, under the zone low 99, but closes at 106
  const z1 = Z.annotate(Z.findOrderBlocks(wick, H), wick, H)[0];
  assert.notEqual(z1.firstTouchTime, null, "a wick back into the zone is a retest");
  assert.equal(z1.closedThroughTime, null);
  const closed = bars([...bullOB, [107, 107.5, 97, 98]]); // closes at 98, under 99
  const z2 = Z.annotate(Z.findOrderBlocks(closed, H), closed, H)[0];
  assert.equal(z2.closedThroughTime, T0 + 8 * H);
});

test("zone validity over time: unknown before it forms, valid after, invalid once closed through, invalid when too old", () => {
  const b = bars([...bullOB, [107, 107.5, 97, 98]]);
  const z = Z.annotate(Z.findOrderBlocks(b, H), b, H)[0];
  assert.equal(Z.validAt(z, T0 + 6 * H, null), false, "the impulse candle has not closed yet");
  assert.equal(Z.validAt(z, T0 + 7 * H, null), true);
  assert.equal(Z.validAt(z, T0 + 8 * H, null), false, "closed through");
  const fresh = Z.annotate(Z.findOrderBlocks(bars(bullOB), H), bars(bullOB), H)[0];
  assert.equal(Z.validAt(fresh, T0 + 7 * H + 5 * H, 10 * H), true);
  assert.equal(Z.validAt(fresh, T0 + 7 * H + 11 * H, 10 * H), false, "older than the age limit");
});

test("leg: origin is the zone's far edge and the extreme is the furthest price since the impulse, using only closed candles", () => {
  const b = bars([...bullOB, [107, 112, 106, 111], [111, 115, 110, 114]]);
  const z = Z.findOrderBlocks(b, H)[0];
  const leg = Z.legAt(z, b, H, T0 + 8 * H); // after the first extra candle only
  assert.deepEqual([leg.origin, leg.extreme, leg.half], [99, 112, 105.5]);
  assert.equal(Z.legAt(z, b, H, T0 + 9 * H).extreme, 115);
});

// ------------------------------------------------------------------ CHoCH link
test("CHoCH link: a same-direction CHoCH at the impulse is 'origin', an earlier one is 'continuation', an opposite one is nothing", () => {
  const b = bars(bullOB);
  const z = Z.findOrderBlocks(b, H)[0];
  const impulseClose = T0 + 7 * H;
  const origin = Z.attachChoch([{ ...z }], b, H, [{ time: impulseClose, dir: 1 }])[0];
  assert.equal(origin.chochType, "origin");
  assert.equal(origin.chochTime, impulseClose, "the link is known only when that CHoCH has printed");
  assert.equal(Z.attachChoch([{ ...z }], b, H, [{ time: T0 + 2 * H, dir: 1 }])[0].chochType, "continuation");
  assert.equal(Z.attachChoch([{ ...z }], b, H, [{ time: T0 + 2 * H, dir: -1 }])[0].chochType, null);
});

// ------------------------------------------------------------------ golden set (saved Kraken BTC candles)
const FIX = path.join(__dirname, "fixtures");
const h4 = JSON.parse(fs.readFileSync(path.join(FIX, "kraken-btc-240-2026-09-19.json"), "utf8"));
const h1 = JSON.parse(fs.readFileSync(path.join(FIX, "kraken-btc-60-2026-09-19.json"), "utf8"));
const H4 = 4 * H;
const fvgs = Z.annotate(Z.findFVGs(h4, H4), h4, H4);
const obs = Z.annotate(Z.findOrderBlocks(h4, H4), h4, H4);
const chochEvents = (bs, tf) => E.internalStructureSeries(bs, 1).map((s, i) => (s.event && s.isChoch ? { time: bs[i].time + tf, dir: s.dir } : null)).filter(Boolean);
const events = [...chochEvents(h4, H4), ...chochEvents(h1, H)];
Z.attachChoch(obs, h4, H4, events);
const find = (list, dir, lo, hi) => list.find((z) => z.dir === dir && z.lo === lo && z.hi === hi);

test("golden set: the trader confirmed all 8 FVGs I drew", () => {
  const F = [[1, 78016.6, 80595.2], [-1, 79870.6, 80480.9], [-1, 77512.7, 77683.7], [-1, 78242.1, 78403.8], [-1, 77722.9, 78115.7], [-1, 77178.5, 77633.9], [1, 76672.8, 77148.7], [1, 78414.5, 80546.7]];
  F.forEach(([d, lo, hi], i) => assert.ok(find(fvgs, d, lo, hi), "F" + (i + 1)));
});

test("golden set: the two order blocks the trader would trade are still valid, the six others were closed through", () => {
  const valid = [["OB1", -1, 80480.9, 81400], ["OB8", 1, 76200, 76900]];
  const used = [["OB2", -1, 79588.7, 80541.2], ["OB3", -1, 79285.7, 79528.9], ["OB4", 1, 76726.3, 77466.2], ["OB5", 1, 76600, 77400], ["OB6", 1, 77558.8, 78338.7], ["OB7", -1, 76666.4, 77178.5]];
  for (const [n, d, lo, hi] of valid) { const z = find(obs, d, lo, hi); assert.ok(z, n + " exists"); assert.equal(z.closedThroughTime, null, n + " is still valid"); }
  for (const [n, d, lo, hi] of used) { const z = find(obs, d, lo, hi); assert.ok(z, n + " exists"); assert.notEqual(z.closedThroughTime, null, n + " was closed through"); }
});

test("golden set: the trader's own drawn box (16 Aug, 62660 to 63310) is found exactly", () => {
  assert.ok(find(obs, 1, 62660, 63310));
});

test("golden set: OB8 is the origin of the latest 4H CHoCH, OB1 continues a bearish CHoCH seen on 1H or 4H", () => {
  assert.equal(find(obs, 1, 76200, 76900).chochType, "origin");
  assert.equal(find(obs, -1, 80480.9, 81400).chochType, "continuation");
});
