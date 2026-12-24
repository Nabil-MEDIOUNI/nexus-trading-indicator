// The break after a failed turn (lab/failed.js) on made up markets: no later candle changes an order, a market upside down gives the same orders
// upside down, and each order is what the page says, read again from the raw candles.
const test = require("node:test"), assert = require("node:assert/strict");
const B = require("../failed.js"), W = require("../his-way.js"), { market, bars, START } = require("./made-up.js");
const MIN = 60000, Q = 15 * MIN, H4 = 240 * MIN, FROM = START + 20 * 1440 * MIN, USES = [{ failed: true }, { failed: false }];
const runs = Array.from({ length: 60 }, (_, i) => { const low = market(i * 3571 + 11, 60), b = bars(low); return { low, b, got: USES.map((use) => B.orders({ bars: b, from: FROM, use })) }; });

test("no later candle changes an order", () => {
  for (const { low, got } of runs.slice(0, 25)) got.forEach((list, k) => {
    for (const o of list.slice(0, 3)) assert.deepEqual(B.orders({ bars: bars(low.filter((c) => c.time + Q <= o.t)), from: FROM, use: USES[k] }), list.filter((x) => x.t <= o.t));
  });
});

test("a market upside down gives the same orders upside down", () => {
  for (const { low, got } of runs.slice(0, 15)) {
    const b = bars(low.map((c) => ({ ...c, open: 2048 - c.open, high: 2048 - c.low, low: 2048 - c.high, close: 2048 - c.close })));
    got.forEach((list, k) => {
      const up = B.orders({ bars: b, from: FROM, use: USES[k] });
      assert.equal(up.length, list.length);
      for (const o of list) assert.ok(up.some((x) => x.t === o.t && x.dir === -o.dir && ["entry", "stop", "target"].every((f) => Math.abs(2048 - x.order[f] - o.order[f]) < 1e-6)));
    });
  }
});

test("a close through a standing 4H zone, with a turn there before it or without one", () => {
  const n = [0, 0];
  for (const { b, got } of runs) got.forEach((list, k) => {
    for (const o of list) {
      const d = o.dir, { entry, stop, target, r } = o.order, i = b["15m"].findIndex((c) => c.time + Q === o.t), z = W.pauses(b["4h"], H4).find((x) => x.dir === -d && x.lo === o.facts.lo && x.hi === o.facts.hi && x.knownAt <= o.t);
      n[k]++;
      assert.ok(z && entry === b["15m"][i].close && (d === 1 ? entry > z.hi : entry < z.lo));
      assert.ok(b["15m"].slice(0, i).filter((c) => c.time >= z.knownAt).every((c) => (d === 1 ? c.close <= z.hi : c.close >= z.lo)), "the first close through it");
      assert.ok(d === 1 ? stop < z.lo : stop > z.hi, "the stop behind the whole zone");
      assert.ok(r >= 1 && Math.abs(r - (target - entry) / (entry - stop)) < 1e-9);
      const before = W.turns({ bars: b, from: FROM - 2880 * MIN, use: { place: false, reason: false } }).filter((e) => e.dir === -d && e.tf === "15m" && e.place && e.place.tf === "4h" && e.place.what === "zone" && e.turnAt < o.t && o.t - e.turnAt <= 2880 * MIN && (d === 1 ? e.place.lo === z.lo : e.place.hi === z.hi));
      assert.equal(before.length > 0, k === 0);
      const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" }).format(new Date(o.t)));
      assert.ok(hour >= 8 && hour < 22);
    }
  });
  assert.ok(n[0] > 5 && n[1] > 5, `${n}`);
});
