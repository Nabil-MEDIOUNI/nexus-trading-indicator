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
