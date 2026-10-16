// Every indicator on every timeframe at a moment (D103, engine/entry-state.js): what it states is known at the moment (the cut
// test: candles after the moment change nothing), every module is there on every timeframe, and it agrees with the ports it
// runs. Run: node --test cockpit/tests/entry-state.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const ES = require("../engine/entry-state.js");
const M = require("../engine/market.js");

const cap = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "tv", "BTCUSD-60.json"), "utf8"));
const bars = cap.candles.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] || 1 }));
const H = 3600000;

test("candles after the moment change nothing (the cut test), at 40 moments", () => {
  for (let k = 0; k < 40; k++) {
    const i = 400 + Math.floor((k * (bars.length - 450)) / 40), at = bars[i].time + H, price = bars[i].close;
    const full = ES.stateAt({ "1h": bars }, at, price), cut = ES.stateAt({ "1h": bars.slice(0, i + 1) }, at, price);
    assert.deepStrictEqual(full, cut, `moment ${new Date(at).toISOString()}`);
  }
});

test("a candle still open at the moment is not read", () => {
  const i = 500, at = bars[i].time + H / 2; // halfway through candle i
  const s = ES.stateAt({ "1h": bars }, at, bars[i].open)["1h"];
  assert.strictEqual(s.closedTo, bars[i].time); // the last candle read is the one before it
});

test("every module stands on the frame, and the structure and RSI are the ports' own", () => {
  const i = bars.length - 2, at = bars[i].time + H, s = ES.stateAt({ "1h": bars }, at, bars[i].close)["1h"];
  for (const k of ["swing", "internal", "ema", "rsi", "fvg", "liquidity", "sr", "volume"]) assert.ok(k in s, k);
  const closed = bars.slice(0, i + 1);
  const bias = M.swingStructureSeries(closed, 10)[i].bias, rsi = M.rsiSeries(closed, 14)[i];
  assert.strictEqual(s.swing.bias, bias > 0 ? "up" : bias < 0 ? "down" : "mixed");
  assert.strictEqual(s.rsi.value, Math.round(rsi * 10) / 10);
  // above is above and below is below the price the state is read from
  const p = bars[i].close;
  if (s.fvg.above) assert.ok(s.fvg.above.lo > p);
  if (s.fvg.below) assert.ok(s.fvg.below.hi < p);
  if (s.liquidity.above) assert.ok(s.liquidity.above.price > p);
  if (s.liquidity.below) assert.ok(s.liquidity.below.price < p);
});

test("too few candles: the timeframe is left out, not guessed", () => {
  assert.deepStrictEqual(ES.stateAt({ "1h": bars.slice(0, 20) }, bars[19].time + H, 1), {});
});

// D133, the trader on the BTC buy of 30 Sep: "why liq (4h) is shown in smaller timeframes here when it was already swept, where
// candles touched it? ... i need the indicators and the system and claude to be aware of everything going on in all timeframes".
// The 4H liquidity at 82832.3 (the low of 24 Sep 10:00) was traded through on 28 Sep at 07:38, every timeframe wicked under it,
// no 4H candle closed under it: by the pine the 4H line runs on (crossed only by a close), and the read called it live liquidity
// two days after the sweep. A higher timeframe's level is swept at the first price beyond it, its own candles' wicks and, inside
// the candle still forming, the minutes; a gap a lower candle came back into is not fresh any more.
const H4 = 4 * H, MIN = 60000;
function liqBars(n, t0) {
  // flat candles (low 94, high 105) and a swing low at index 20: open 100, close 96, low 90 (its zone 90 to 96, traded in later)
  const out = [];
  for (let i = 0; i < n; i++) out.push({ time: t0 + i * H4, open: 100, high: 105, low: 94, close: 100, volume: 10 });
  out[20] = { time: t0 + 20 * H4, open: 100, high: 101, low: 90, close: 96, volume: 10 };
  return out;
}
const T0 = Date.UTC(2026, 8, 1);

test("D133: a 4H liquidity level wicked through and closed back above is swept, not live", () => {
  const bars = liqBars(60, T0), at = bars[59].time + H4;
  assert.strictEqual(ES.frame(bars, H4, at, 100).liquidity.below.price, 90); // untouched: the level stands
  bars[52] = Object.assign({}, bars[52], { low: 89 }); // a wick under it (too late to be a swing of its own), the close back above (the pine's line runs on)
  const s = ES.frame(bars, H4, at, 100);
  assert.strictEqual(s.liquidity.below, null, "a swept level is no liquidity below price");
  assert.deepStrictEqual(s.liquidity.swept.map((x) => [x.price, x.side, x.sweptAt]), [[90, "low", bars[52].time]]);
});

test("D133: a sweep inside the 4H candle still forming is read from the minutes", () => {
  const bars = liqBars(60, T0), formingAt = bars[59].time + H4, at = formingAt + 90 * MIN;
  bars.push({ time: formingAt, open: 100, high: 105, low: 89.5, close: 100, volume: 10 }); // forming: not read by the frame
  const minutes = [];
  for (let t = formingAt; t < at; t += MIN) minutes.push({ time: t, open: 100, high: 101, low: t === formingAt + 37 * MIN ? 89.5 : 99, close: 100, volume: 1 });
  const s = ES.stateAt({ "4h": bars, "1m": minutes }, at, 100)["4h"];
  assert.strictEqual(s.liquidity.below, null);
  assert.strictEqual(s.liquidity.swept[0].sweptAt, formingAt + 37 * MIN); // the minute
  // without the minutes (no history of them) the closed candles are all there is
  assert.strictEqual(ES.stateAt({ "4h": bars }, at, 100)["4h"].liquidity.below.price, 90);
});

test("D133: a 4H gap a minute came back into inside the forming candle is not fresh", () => {
  // a bullish gap: candle 30 high 100, candle 31 strong up, candle 32 low 103 (the gap 100 to 103), then price above it
  const bars = [];
  for (let i = 0; i < 60; i++) bars.push({ time: T0 + i * H4, open: 100, high: 100.5, low: 99.5, close: 100.2, volume: 10 });
  bars[31] = { time: T0 + 31 * H4, open: 100.2, high: 106, low: 100.1, close: 105.8, volume: 10 };
  for (let i = 32; i < 60; i++) bars[i] = { time: T0 + i * H4, open: 106, high: 107, low: 104.5, close: 106, volume: 10 };
  bars[32].low = 103;
  const formingAt = bars[59].time + H4, at = formingAt + 60 * MIN;
  const g = ES.frame(bars, H4, at, 106).fvg.below;
  assert.ok(g && g.lo === 100.5 && g.hi === 103, JSON.stringify(g));
  const minutes = [];
  for (let t = formingAt; t < at; t += MIN) minutes.push({ time: t, open: 106, high: 106.5, low: t === formingAt + 20 * MIN ? 102.5 : 105.5, close: 106, volume: 1 });
  assert.strictEqual(ES.stateAt({ "4h": bars, "1m": minutes }, at, 106)["4h"].fvg.below, null, "came back into at 00:20 of the forming candle");
});

test("D133: the chart's higher timeframe holds its forming candle: a lower wick inside it is the sweep", () => {
  // the chart's 4H candles end with the one still forming, its low from before the 5m wick (the e2e chart test found it)
  const D = require("../engine/drawn.js");
  const bars = liqBars(60, T0), forming = bars[59];
  const level = { t1: bars[20].time, y: 90, high: false };
  const lower = [{ time: forming.time + 30 * MIN, open: 100, high: 101, low: 89, close: 100 }];
  assert.strictEqual(D.sweptAt(level, bars, H4, lower), forming.time + 30 * MIN);
  assert.strictEqual(D.sweptAt(level, bars, H4, []), null);
});

test("D133: a sweep older than the minutes kept is timed by the finest candles kept then (the hour, not the 4H candle)", () => {
  // the stress of 2026-10-16 (DOT): a Daily liquidity swept at 17:54 was said at 02:00, the Daily candle's open
  const bars = liqBars(60, T0);
  bars[52] = Object.assign({}, bars[52], { low: 89 });
  const at = bars[59].time + H4;
  const hours = [];
  for (let t = bars[52].time; t < bars[52].time + H4; t += H) hours.push({ time: t, open: 100, high: 101, low: t === bars[52].time + 2 * H ? 89 : 95, close: 100, volume: 1 });
  const s = ES.stateAt({ "4h": bars, "1h": hours }, at, 100)["4h"];
  assert.strictEqual(s.liquidity.swept[0].sweptAt, bars[52].time + 2 * H);
});
