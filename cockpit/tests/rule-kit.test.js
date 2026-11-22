// The kit a system's rule module is built on (tools/rule-kit.js): the chart at a close never changes when later candles
// arrive (no lookahead), the windows of the day follow the New York clock in winter and summer, a row with a stop or a target
// on the wrong side is no trade. Run: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const K = require("../tools/rule-kit.js");

const MIN = 60000;
// made up candles: a wave with a slow rise, every timeframe from the same minutes
function bars(from, n, ms) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = from + i * ms, p = (x) => 100 + 3 * Math.sin(x / (7 * 3600000)) + x / 3.6e9 * 0.0;
    const o = p(t), c = p(t + ms), hi = Math.max(o, c) * 1.001, lo = Math.min(o, c) * 0.999;
    out.push({ time: t, open: o, high: hi, low: lo, close: c });
  }
  return out;
}
const start = Date.UTC(2024, 0, 2, 0, 0);
function candles(upto) {
  const cut = (list, ms) => list.filter((b) => b.time + ms <= upto);
  return {
    b5: cut(bars(start - 20 * 86400000, 20 * 288 + 400, 5 * MIN), 5 * MIN),
    b15: cut(bars(start - 30 * 86400000, 30 * 96 + 200, 15 * MIN), 15 * MIN),
    b1h: cut(bars(start - 60 * 86400000, 60 * 24 + 60, 60 * MIN), 60 * MIN),
    htf: { "4h": cut(bars(start - 200 * 86400000, 200 * 6 + 20, 240 * MIN), 240 * MIN), "1d": cut(bars(start - 400 * 86400000, 410, 1440 * MIN), 1440 * MIN) },
    minutes: () => [],
  };
}

test("the chart at a close is the same whatever came after it", () => {
  const t = start + 10 * 3600000; // a 5m close
  const early = K.at(candles(t), t), late = K.at(candles(t + 2 * 86400000), t);
  assert.deepStrictEqual(late, early);
  assert.ok(early.tf["5m"] && early.tf["1h"] && early.tf["4h"], "every timeframe read");
  assert.ok(Number.isFinite(early.price));
  for (const tf of Object.values(early.tf)) for (const x of [...tf.swings, ...tf.gaps, ...tf.taken]) assert.ok(x.at <= t, "nothing known after t");
});

test("the closes to decide at are the 5m closes from since to now, none after now", () => {
  const now = start + 3 * 3600000, list = K.closes(candles(now), now - 3600000, now);
  assert.strictEqual(list.length, 12);
  assert.ok(list.every((x) => x.t <= now && x.t > now - 3600000));
});

test("the windows of the day follow the New York clock, winter and summer", () => {
  const berlin = (iso) => new Date(iso).getTime(); // the Berlin clock time written with its offset
  assert.strictEqual(K.kzOf(berlin("2024-01-08T08:30:00+01:00")), "London");
  assert.strictEqual(K.kzOf(berlin("2024-01-08T12:00:00+01:00")), "Out1");
  assert.strictEqual(K.kzOf(berlin("2024-01-08T16:00:00+01:00")), "NYAM");
  assert.strictEqual(K.kzOf(berlin("2024-01-08T18:30:00+01:00")), "Out2");
  assert.strictEqual(K.kzOf(berlin("2024-01-08T20:00:00+01:00")), "NYPM");
  assert.strictEqual(K.kzOf(berlin("2024-01-08T23:00:00+01:00")), "Out3");
  assert.strictEqual(K.kzOf(berlin("2024-07-08T08:30:00+02:00")), "London");
  // the weeks when the US has changed its clock and Europe not yet: the sessions are one hour earlier in Berlin
  assert.strictEqual(K.kzOf(berlin("2024-03-12T14:45:00+01:00")), "NYAM");
});

test("a row with a stop or a target on the wrong side is no trade", () => {
  const t = start + 9 * 3600000;
  assert.strictEqual(K.trade({ side: "long", t, entry: 100, stop: 101, target: 102 }), null);
  assert.strictEqual(K.trade({ side: "short", t, entry: 100, stop: 101, target: 102 }), null);
  const ok = K.trade({ key: "a", side: "long", t, entry: 100, stop: 99, target: 102, facts: ["The 4H was up"] });
  assert.deepStrictEqual([ok.side, ok.orderAt, ok.live.state, ok.facts[0].text, ok.tf], [1, t, "active", "The 4H was up", "5m"]);
});
