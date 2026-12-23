// The leg as a trade (lab/leg.js) on made up markets: no later candle changes an order, a market upside down gives the same orders
// upside down, and every order kept its three lines, checked a second way from the raw candles.
const test = require("node:test"), assert = require("node:assert/strict");
const L = require("../leg.js"), { TF } = require("../reader.js"), { market, bars, START } = require("./made-up.js");
const Q = TF["15m"], FROM = START + 20 * TF["1d"];
const runs = Array.from({ length: 16 }, (_, i) => { const low = market(i * 7919 + 5, 50), b = bars(low); return { low, b, turn: L.orders({ bars: b, from: FROM }), half: L.orders({ bars: b, from: FROM, use: { entry: "half" } }) }; });

test("the markets hold orders of both sides and both entries", () => { for (const k of ["turn", "half"]) { const all = runs.flatMap((r) => r[k]); assert.ok(all.length > 30, `${k} ${all.length}`); assert.equal(new Set(all.map((o) => o.dir)).size, 2); } });

test("an order known at its close never changes when later candles come", () => {
  for (const { low, turn, half } of runs) for (const [entry, list] of [["turn", turn], ["half", half]]) for (const o of [list[0], list.at(-1)].filter(Boolean))
    assert.deepEqual(L.orders({ bars: bars(low.filter((c) => c.time + Q <= o.t)), from: FROM, use: { entry } }), list.filter((x) => x.t <= o.t));
});

test("a market upside down gives the same orders upside down", () => {
  for (const { low, turn } of runs.slice(0, 8)) {
    const up = L.orders({ bars: bars(low.map((c) => ({ ...c, open: 2000 - c.open, high: 2000 - c.low, low: 2000 - c.high, close: 2000 - c.close }))), from: FROM });
    assert.deepEqual(up.map((o) => [o.t, -o.dir].join()).sort(), turn.map((o) => [o.t, o.dir].join()).sort());
    for (const o of turn) { const u = up.find((x) => x.t === o.t && x.dir === -o.dir); for (const k of ["entry", "stop", "target"]) assert.ok(Math.abs(2000 - u.order[k] - o.order[k]) < 1e-6); }
  }
});

test("every order kept its lines: the break, the return to half, the turn", () => {
  for (const { low, b, turn } of runs) for (const o of turn) {
    const d = o.dir, p = (x) => d * x, { entry, stop, target, r } = o.order, at = low.find((c) => c.time + Q === o.t), deep = (c) => (d === 1 ? c.low : c.high), top = (c) => (d === 1 ? c.high : c.low);
    const broke = b["1h"].find((c) => c.time + TF["1h"] <= o.t && p(c.close) > p(o.line) && c.time + TF["1h"] === o.t - o.facts.wait * TF["1h"]); assert.ok(broke, "a 1H close past the swing");
    const since = low.filter((c) => c.time >= broke.time + TF["1h"] && c.time < o.t); assert.ok(since.every((c) => p(c.close) >= p(o.low)), "the leg stood");
    assert.ok(Math.abs(Math.max(...low.filter((c) => c.time >= broke.time && c.time < o.t).map((c) => p(top(c)))) - p(o.high)) < 1e-9 || p(o.high) >= p(top(broke)), "its high");
    assert.ok(p(o.back) <= (p(o.low) + p(o.high)) / 2 && since.some((c) => deep(c) === o.back), "back to half"); assert.ok(p(at.close) > p(o.back));
    assert.ok(p(stop) < p(o.back) && p(entry) <= p(at.close) && p(target) < p(o.high) && r >= 1 && Math.abs(r - (target - entry) / (entry - stop)) < 1e-9);
  }
});
