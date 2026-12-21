// The engine under the inputs that break indicators (2026-11-06, the trader: "stress test the indicators and some edge
// cases"): empty and single candle input, flat prices, a huge spike, no lookahead (a value known at a candle never changes
// when later candles arrive), the same output on every run, the New York clock across both daylight saving changes, and
// the session boxes in the clock change weeks. Seeded made up candles, no network, no history.
//   node --test cockpit/tests/engine-edge-cases.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const M = require("../engine/market.js");
const FVG = require("../engine/fvg.js");
const SR = require("../engine/sr-channels.js");
const LQ = require("../engine/liquidity-swings.js");
const XS = require("../engine/external-swing.js");
const SW = require("../engine/session-sweep.js");

const MIN = 60000, HOUR = 60 * MIN;
// a seeded random walk of n candles of `ms` from t0 (mulberry32)
function walk(n, ms = 5 * MIN, seed = 7, t0 = Date.UTC(2026, 0, 5)) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = [];
  let p = 100;
  for (let i = 0; i < n; i++) {
    const o = p, c = Math.max(1, o * (1 + (rnd() - 0.5) * 0.01)), h = Math.max(o, c) * (1 + rnd() * 0.003), l = Math.min(o, c) * (1 - rnd() * 0.003);
    out.push({ time: t0 + i * ms, open: o, high: h, low: l, close: c, volume: 1 + rnd() * 10 });
    p = c;
  }
  return out;
}
const flat = (n, ms = 5 * MIN) => Array.from({ length: n }, (_, i) => ({ time: Date.UTC(2026, 0, 5) + i * ms, open: 100, high: 100, low: 100, close: 100, volume: 1 }));
const SERIES = {
  rsi: (b) => M.rsiSeries(b, 14),
  ema: (b) => M.emaChannelSeries(b, 14, 8).map((x) => [x.state, x.slow, x.fast]),
  internal: (b) => M.internalStructureSeries(b, 1).map((x) => (x ? [x.state, x.event ? x.dir : 0] : null)),
  swing: (b) => Array.from(M.swingStructureSeries(b, 10), (x) => (x ? [x.bias, x.trend] : null)),
  external: (b) => Array.from(XS.externalStructure(b), (x) => x.bias),
};

test("every series takes empty and one candle input without throwing, and returns one value per candle", () => {
  for (const [name, f] of Object.entries(SERIES)) {
    assert.deepStrictEqual(Array.from(f([])), [], name);
    assert.strictEqual(Array.from(f(walk(1))).length, 1, name);
  }
  assert.deepStrictEqual(FVG.fvgs([], 5 * MIN), []);
  assert.deepStrictEqual(FVG.fvgs(walk(2), 5 * MIN), []);
  assert.deepStrictEqual(LQ.liquiditySwings([]).levels, []);
  assert.deepStrictEqual(SR.srChannels(walk(3)), []);
  assert.deepStrictEqual(SW.sessionRanges([], 5 * MIN), []);
  assert.deepStrictEqual(SW.sessionSweeps([], 5 * MIN, { swept: "Asia", window: "London" }), []);
  assert.deepStrictEqual(SW.rangeQuality([]), []);
  assert.deepStrictEqual(SW.levelsAt(0, {}), []);
  assert.deepStrictEqual(XS.externalStructure([]).swings, []);
});

test("flat prices: RSI is defined (100, as TradingView's ta.rsi when nothing fell), no gap, no channel, no NaN anywhere", () => {
  const b = flat(400);
  const rsi = M.rsiSeries(b, 14);
  assert.ok(rsi.slice(14).every((x) => x === 100), "RSI of a flat market");
  for (const [name, f] of Object.entries(SERIES)) {
    const values = Array.from(f(b)).flat(Infinity);
    assert.ok(values.every((x) => x === null || x === undefined || Number.isFinite(x)), name);
  }
  assert.deepStrictEqual(FVG.fvgs(b, 5 * MIN), []);
  assert.ok(M.emaChannelSeries(b, 14, 8).every((x) => x.state === 0 && x.slow === 100 && x.fast === 100));
  // a flat market sweeps nothing (a wick to the tick takes nothing) and its ranges have no width to compare
  assert.deepStrictEqual(SW.sessionSweeps(b, 5 * MIN, { swept: "Asia", window: "London" }), []);
  assert.ok(SW.rangeQuality(SW.sessionRanges(b, 5 * MIN)).every((r) => r.ratio === null && r.closePos === null));
});

test("a huge spike (a bad tick 50 times the price) gives no Infinity or NaN, and RSI stays within 0 and 100", () => {
  const b = walk(500);
  b[300] = Object.assign({}, b[300], { high: b[300].high * 50, close: b[300].close * 50 });
  b[301] = Object.assign({}, b[301], { open: b[300].close, low: b[301].low * 0.02 });
  const rsi = M.rsiSeries(b, 14);
  assert.ok(rsi.every((x) => x === null || (x >= 0 && x <= 100)));
  for (const x of M.emaChannelSeries(b, 14, 8)) assert.ok(Number.isFinite(x.slow) && Number.isFinite(x.fast));
  for (const z of FVG.fvgs(b, 5 * MIN)) assert.ok(Number.isFinite(z.lo) && Number.isFinite(z.hi) && z.hi >= z.lo);
  for (const c of SR.srChannels(b)) assert.ok(Number.isFinite(c.top) && Number.isFinite(c.bottom) && c.top >= c.bottom);
});

test("no lookahead: a value known at a candle's close never changes when later candles arrive", () => {
  const all = walk(900);
  for (const [name, f] of Object.entries(SERIES)) {
    const full = Array.from(f(all));
    for (const cut of [60, 333, 700]) {
      const part = Array.from(f(all.slice(0, cut)));
      assert.deepStrictEqual(part, full.slice(0, cut), `${name} cut at ${cut}`);
    }
  }
  // an FVG known by a candle's close is the same gap in the longer history (the end of a gap may come later, its birth not)
  const born = (zs, t) => zs.filter((z) => z.knownAt <= t).map((z) => [z.dir, z.lo, z.hi, z.knownAt]);
  const t = all[500].time + 5 * MIN;
  assert.deepStrictEqual(born(FVG.fvgs(all.slice(0, 501), 5 * MIN).filter((z) => !z.forming), t), born(FVG.fvgs(all, 5 * MIN).filter((z) => !z.forming), t));
});

test("the same input gives the same output, run after run (no hidden state, no wall clock)", () => {
  const b = walk(600, 15 * MIN, 11);
  const once = () => JSON.stringify([SERIES.rsi(b), SERIES.ema(b), SERIES.internal(b), SERIES.swing(b), FVG.fvgs(b, 15 * MIN), SR.srChannels(b), LQ.liquiditySwings(b).levels]);
  assert.strictEqual(once(), once());
});

test("the New York clock: 4 hours in summer, 5 in winter, changing at the real US dates of 2026", () => {
  assert.strictEqual(M.nyOffsetHours(Date.UTC(2026, 2, 8, 6, 59)), 5); // Sunday 8 March 2026 01:59 New York, still winter
  assert.strictEqual(M.nyOffsetHours(Date.UTC(2026, 2, 8, 7, 0)), 4); // 03:00 New York, summer time
  assert.strictEqual(M.nyOffsetHours(Date.UTC(2026, 10, 1, 5, 59)), 4); // Sunday 1 November 2026 01:59 summer time
  assert.strictEqual(M.nyOffsetHours(Date.UTC(2026, 10, 1, 6, 0)), 5); // back to winter
});

test("London is 02:00 to 05:00 New York in every week, also when Berlin changed its clock and New York did not yet", () => {
  // 5m candles over three days of the clock change week of October 2026 (Berlin moved on 25 October, New York on 1 November)
  const b = walk(3 * 288, 5 * MIN, 3, Date.UTC(2026, 9, 27));
  // the first candle of each London session, and how many candles each one holds (36 of 5 minutes: 3 hours)
  const london = (bars) => {
    const out = [];
    bars.forEach((x, i) => { if (M.sessionOf(x.time) !== "London") return; if (i === 0 || M.sessionOf(bars[i - 1].time) !== "London") out.push({ start: x.time, n: 0 }); out[out.length - 1].n++; });
    return out;
  };
  const summer = london(b);
  assert.strictEqual(summer.length, 3);
  for (const x of summer) {
    assert.strictEqual(new Date(x.start).getUTCHours(), 6); // 02:00 New York summer time = 06:00 UTC = 07:00 Berlin that week
    assert.strictEqual(x.n, 36);
  }
  // and in the winter week after, 07:00 UTC
  const w = london(walk(2 * 288, 5 * MIN, 4, Date.UTC(2026, 10, 3)));
  assert.ok(w.length >= 1 && w.every((x) => new Date(x.start).getUTCHours() === 7));
});
