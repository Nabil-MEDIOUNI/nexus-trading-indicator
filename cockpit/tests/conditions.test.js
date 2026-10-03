// The features as conditions (engine/conditions.js): each answers yes, no or "cannot say", and only from what was known at the
// candidate's moment: a run cut at that moment gives the same answers (cut test).
// Run: node --test cockpit/tests/conditions.test.js
const test = require("node:test");
const assert = require("node:assert");
const R = require("../engine/strategy-run.js");
const K = require("../engine/conditions.js");

const MIN = 60000, TFS = { "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440, "1w": 10080 };
// a seeded random walk of 5m candles, about 60 days, and every timeframe built from it (UTC boundaries; weeks from Monday)
function market(days = 60, seed = 7) {
  let s = seed, p = 100;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const t0 = Date.UTC(2025, 0, 6), b5 = [];
  for (let i = 0; i < (days * 1440) / 5; i++) {
    const o = p, c = o * (1 + (rnd() - 0.5) * 0.006 + (Math.sin(i / 400) * 0.0004));
    const h = Math.max(o, c) * (1 + rnd() * 0.002), l = Math.min(o, c) * (1 - rnd() * 0.002);
    b5.push({ time: t0 + i * 5 * MIN, open: o, high: h, low: l, close: c, volume: 1 + rnd() * 5 }); p = c;
  }
  const bars = {};
  for (const [tf, m] of Object.entries(TFS)) {
    const ms = m * MIN, out = [];
    for (const x of b5) {
      const t = tf === "1w" ? x.time - ((x.time - Date.UTC(1970, 0, 5)) % ms) : Math.floor(x.time / ms) * ms;
      const cur = out[out.length - 1];
      if (!cur || cur.time !== t) out.push({ time: t, open: x.open, high: x.high, low: x.low, close: x.close, volume: 1 });
      else { cur.high = Math.max(cur.high, x.high); cur.low = Math.min(cur.low, x.low); cur.close = x.close; cur.volume += x.volume; }
    }
    bars[tf] = out;
  }
  return bars;
}

test("every condition answers true, false or null, the same on a run cut at the moment (cut test)", () => {
  const bars = market(40), full = R.createRun({ coin: "X", bars });
  const moments = full.moments("15m").filter((t) => t > bars["5m"][0].time + 25 * 86400000).filter((_, i) => i % 40 === 0).slice(0, 12);
  assert.ok(moments.length >= 6);
  let answered = 0;
  for (const T of moments) {
    const cut = {};
    for (const [tf, list] of Object.entries(bars)) cut[tf] = list.filter((x) => x.time + TFS[tf] * MIN <= T);
    const part = R.createRun({ coin: "X", bars: cut });
    for (const side of [1, -1]) {
      const s = full.stateAt(T), e = s.candle("15m").close;
      const c = { side, entry: e, stop: e * (1 - side * 0.004), target: e * (1 + side * 0.008), trigTf: "15m", zonesTouched: 2 };
      const a = K.evaluate(s, c), b = K.evaluate(part.stateAt(T), c);
      assert.deepStrictEqual(Object.keys(a), Object.keys(K.CONDITIONS));
      for (const v of Object.values(a)) assert.ok(v === true || v === false || v === null);
      assert.deepStrictEqual(b, a, new Date(T).toISOString());
      answered += Object.values(a).filter((v) => v !== null).length;
    }
  }
  assert.ok(answered > moments.length * 2 * 10, `answered ${answered}`);
});
