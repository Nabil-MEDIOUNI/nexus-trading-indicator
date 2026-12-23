// The confirmation card as code (lab/card.js) on made up markets: no later candle changes an order, a market upside down gives the
// same orders upside down, and every order kept each line of the card, checked here a second way from the raw candles.
const test = require("node:test"), assert = require("node:assert/strict");
const C = require("../card.js"), Z = require("../../engine/supply-demand.js"), { TF } = require("../reader.js"), { market, bars, START } = require("./made-up.js");
const MIN = 60000, Q = 15 * MIN, H = 60 * MIN;

const FROM = START + 20 * 1440 * MIN, runs = Array.from({ length: 30 }, (_, i) => { const low = market(i * 7919 + 5, 60), b = bars(low); return { low, b, orders: C.orders({ bars: b, from: FROM }) }; });
const all = runs.flatMap((r) => r.orders);

test("the markets hold orders of both sides", () => { assert.ok(all.length > 40, `${all.length} orders`); assert.deepEqual([...new Set(all.map((o) => o.dir))].sort(), [-1, 1]); });

test("an order known at its close never changes when later candles come", () => {
  for (const { low, orders } of runs) for (const o of orders.slice(0, 3)) assert.deepEqual(C.orders({ bars: bars(low.filter((c) => c.time + Q <= o.t)), from: FROM }), orders.filter((x) => x.t <= o.t));
});

test("a market upside down gives the same orders upside down", () => {
  for (const { low, orders } of runs.slice(0, 12)) {
    const up = C.orders({ bars: bars(low.map((c) => ({ ...c, open: 2000 - c.open, high: 2000 - c.low, low: 2000 - c.high, close: 2000 - c.close }))), from: FROM }), key = (o, d) => [o.t, d * o.dir].join();
    assert.deepEqual(up.map((o) => key(o, -1)).sort(), orders.map((o) => key(o, 1)).sort());
    for (const o of orders) { const u = up.find((x) => x.t === o.t && x.dir === -o.dir); for (const k of ["entry", "stop", "target"]) assert.ok(Math.abs(2000 - u.order[k] - o.order[k]) < 1e-6); }
  }
});

test("every order kept the card, line by line", () => {
  for (const { low, b, orders } of runs) for (const o of orders) {
    const d = o.dir, p = (x) => d * x, { entry, stop, target, r } = o.order, h = b["1h"].find((c) => c.time + H === o.sweptAt), at = low.find((c) => c.time + Q === o.t);
    const deep = (c) => (d === 1 ? c.low : c.high);
    // 1 a zone of its side, known before the sweep, that the wick reached and the close did not leave
    const zones = ["1h", "4h"].flatMap((tf) => Z.zones(b[tf], TF[tf])).filter((z) => z.dir === d && z.knownAt <= h.time);
    assert.ok(zones.some((z) => (d === 1 ? h.low <= z.hi && h.close >= z.lo : h.high >= z.lo && h.close <= z.hi)), "a zone");
    // 2 and 3 the wick went past the low of the days before and the candle closed back over a level it broke
    assert.ok(o.facts.taken.length); const day = b["1d"].filter((c) => c.time + TF["1d"] <= h.time).at(-1);
    if (o.facts.taken.includes("day")) assert.ok(p(deep(h)) < p(deep(day)) && p(h.close) > p(deep(day)), "yesterday's level");
    // 4 the close that turned it: past the line, and the final low stands before it
    assert.ok(p(at.close) > p(o.line)); const since = low.filter((c) => c.time >= h.time && c.time < o.t); assert.ok(Math.abs(Math.min(...since.map((c) => p(deep(c)))) - p(o.low)) < 1e-9, "the final low");
    // 5 one limit on the way back, the stop beyond the low, 1R or more, his hours, over at 22:00
    assert.ok(p(entry) <= p(at.close) && p(stop) < p(o.low) && p(target) > p(at.close) && r >= 1 && Math.abs(r - (target - entry) / (entry - stop)) < 1e-9);
    assert.ok(o.until > o.t && o.until - o.t <= 14 * H);
  }
});

test("a line switched off lets more through, the chart's small CHoCH comes sooner", () => {
  const n = (use) => runs.slice(0, 12).reduce((s, x) => s + C.orders({ bars: x.b, from: FROM, use }).length, 0), whole = n({});
  assert.ok(n({ sweep: false }) > whole); assert.ok(n({ place: false }) > whole); assert.ok(n({ control: "all" }) <= whole * 1.2);
});

test("the stop under the last higher low is nearer than the wick's, the target at a swing never past the zone", () => {
  let n = 0;
  for (const { b, orders } of runs) for (const o of C.orders({ bars: b, from: FROM, use: { stop: "turn", target: "swing" } })) {
    const same = orders.find((x) => x.t === o.t && x.dir === o.dir); assert.ok(o.dir * (o.order.stop - o.low) > -5 && o.order.r >= 1); if (!same) continue;
    n++; assert.ok(o.dir * (o.order.stop - same.order.stop) >= -1e-9 && o.dir * (same.order.target - o.order.target) >= -1e-9);
  }
  assert.ok(n > 5, `${n}`);
});

test("a swing is known only once two candles behind it closed", () => {
  const b = [1, 2, 5, 3, 2, 4].map((h, i) => ({ time: i * Q, open: h, high: h, low: h - 1, close: h })); assert.deepEqual(C.swings(b, Q, true), [{ i: 2, t: 2 * Q, p: 5, knownAt: 5 * Q }]);
});
