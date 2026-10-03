// The strategy runner (engine/strategy-run.js): a state answers only from candles closed and events known by its moment. The cut
// test runs the same coin twice, once on every candle and once on the candles cut at a moment T, and asks both states the same
// questions at moments up to T: any difference would mean the full run used something from after T.
// Run: node --test cockpit/tests/strategy-run.test.js
const test = require("node:test");
const assert = require("node:assert");
const R = require("../engine/strategy-run.js");

const MIN = 60000, TFS = { "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440, "1w": 10080 };
// a seeded random walk of 5m candles, about 60 days, and every timeframe built from it (UTC boundaries; weeks from Monday)
function market(days = 60, seed = 7) {
  let s = seed, p = 100;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const t0 = Date.UTC(2025, 0, 6), b5 = [];
  for (let i = 0; i < (days * 1440) / 5; i++) {
    const o = p, c = o * (1 + (rnd() - 0.5) * 0.006 + (Math.sin(i / 400) * 0.0004));
    const h = Math.max(o, c) * (1 + rnd() * 0.002), l = Math.min(o, c) * (1 - rnd() * 0.002);
    b5.push({ time: t0 + i * 5 * MIN, open: o, high: h, low: l, close: c, volume: 1 }); p = c;
  }
  const bars = {};
  for (const [tf, m] of Object.entries(TFS)) {
    const ms = m * MIN, out = [];
    for (const x of b5) {
      const t = tf === "1w" ? x.time - ((x.time - Date.UTC(1970, 0, 5)) % ms) : Math.floor(x.time / ms) * ms;
      const cur = out[out.length - 1];
      if (!cur || cur.time !== t) out.push({ time: t, open: x.open, high: x.high, low: x.low, close: x.close, volume: 1 });
      else { cur.high = Math.max(cur.high, x.high); cur.low = Math.min(cur.low, x.low); cur.close = x.close; }
    }
    bars[tf] = out;
  }
  return bars;
}
const ask = (s) => {
  const out = { killzone: s.killzone };
  for (const tf of Object.keys(TFS)) {
    const c = s.candle(tf), ev = [];
    s.each(tf, (e) => ev.push(e.id));
    out[tf] = { n: s.bars(tf).n, last: c && c.time, bias: s.bias(tf), internal: s.internal(tf), ema: s.ema(tf), atr: s.atr(tf), ev };
  }
  return out;
};

test("a state answers only from what was known by its moment (cut test)", () => {
  const bars = market(), full = R.createRun({ coin: "X", bars });
  for (const k of [0.5, 0.8]) {
    const T = bars["5m"][Math.floor(bars["5m"].length * k)].time;
    const cut = {};
    for (const [tf, list] of Object.entries(bars)) cut[tf] = list.filter((x) => x.time + TFS[tf] * MIN <= T);
    const part = R.createRun({ coin: "X", bars: cut });
    for (const t of [T - 3 * 86400000, T - 3600000, T]) assert.deepStrictEqual(ask(part.stateAt(t)), ask(full.stateAt(t)), `moment ${new Date(t).toISOString()}`);
  }
});

test("the moments are the closes of trigger candles opened in London, NY AM or NY PM", () => {
  const bars = market(10), run = R.createRun({ coin: "X", bars }), m = run.moments("15m");
  assert.ok(m.length > 50);
  for (const t of m) assert.ok(R.KILLZONES.includes(run.stateAt(t).killzone));
  assert.strictEqual(new Set(m).size, m.length);
});

test("the state knows the last closed candle and nothing of the open one", () => {
  const bars = market(5), run = R.createRun({ coin: "X", bars }), c = bars["1h"][30], s = run.stateAt(c.time + 60 * MIN - 1);
  assert.strictEqual(s.candle("1h").time, bars["1h"][29].time);
  assert.strictEqual(run.stateAt(c.time + 60 * MIN).candle("1h").time, c.time);
});
