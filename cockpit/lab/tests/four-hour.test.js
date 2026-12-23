// The 4H break as a trade (lab/four-hour.js) on made up markets: no later candle changes an order, a market upside down gives the same
// orders upside down, and each order is what it says, read again from the raw candles.
const test = require("node:test"), assert = require("node:assert/strict");
const B = require("../four-hour.js"), { market, bars, START } = require("./made-up.js");
const MIN = 60000, Q = 15 * MIN, H4 = 240 * MIN, FROM = START + 20 * 1440 * MIN;
const runs = Array.from({ length: 16 }, (_, i) => { const low = market(i * 4243 + 5, 60), b = bars(low); return { low, b, got: B.orders({ bars: b, from: FROM, use: { entry: "now" } }) }; });

test("no later candle changes an order", () => {
  assert.ok(runs.flatMap((r) => r.got).length > 60);
  for (const { low, got } of runs) for (const o of got.slice(0, 4)) assert.deepEqual(B.orders({ bars: bars(low.filter((c) => c.time + Q <= o.t)), from: FROM, use: { entry: "now" } }), got.filter((x) => x.t <= o.t));
});

test("a market upside down gives the same orders upside down", () => {
  for (const { low, got } of runs.slice(0, 6)) {
    const up = B.orders({ bars: bars(low.map((c) => ({ ...c, open: 2048 - c.open, high: 2048 - c.low, low: 2048 - c.high, close: 2048 - c.close }))), from: FROM, use: { entry: "now" } });
    assert.equal(up.length, got.length);
    for (const o of got) { const u = up.find((x) => x.t === o.t && x.dir === -o.dir); for (const k of ["entry", "stop", "target"]) assert.ok(Math.abs(2048 - u.order[k] - o.order[k]) < 1e-6); }
  }
});

test("a buy closes over a swing high no candle had passed, its stop is behind a swing low, inside his hours", () => {
  for (const { b, got } of runs) for (const o of got.filter((x) => x.dir === 1)) {
    const f = b["4h"], i = f.findIndex((c) => c.time + H4 === o.t), top = f.findIndex((c) => c.high === o.line);
    assert.ok(top > 1 && i >= top + 3 && f[i].close > o.line, "a swing known before this candle opened");
    assert.ok(f.slice(top + 1, i).every((c) => c.high <= o.line), "the first past it");
    assert.ok([1, 2].every((k) => f[top - k].high < o.line && f[top + k].high <= o.line));
    assert.equal(o.order.entry, f[i].close);
    assert.ok(o.order.stop < o.low && o.low < o.order.entry && f.some((c) => c.low === o.low));
    const berlin = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" }).format(new Date(o.t)));
    assert.ok(berlin >= 8 && berlin < 22);
  }
});
