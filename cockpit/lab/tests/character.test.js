// His clean setup (lab/character.js) on made up markets: no later candle changes an order, a market upside down gives the same orders upside
// down, and each order is what the page says, read again from the raw candles.
const test = require("node:test"), assert = require("node:assert/strict");
const B = require("../character.js"), { market, bars, START } = require("./made-up.js");
const MIN = 60000, H = 60 * MIN, Q = 15 * MIN, FROM = START + 20 * 1440 * MIN;
const USES = ["4h", "1d"].flatMap((tf) => ["back", "on"].flatMap((way) => [true, false].map((confirm) => ({ tf, way, confirm }))));
const runs = Array.from({ length: 14 }, (_, i) => { const low = market(i * 5171 + 7, 60), b = bars(low); return { low, b, got: USES.map((use) => ({ use, list: B.orders({ bars: b, from: FROM, use }) })) }; });
const step = (use) => (use.tf === "4h" ? "15m" : "1h"), ms = (use) => (use.tf === "4h" ? Q : H);

test("no later candle changes an order", () => {
  for (const { low, got } of runs.slice(0, 8)) for (const { use, list } of got) for (const o of [...list.slice(0, 2), ...list.slice(-1)]) {
    assert.deepEqual(B.orders({ bars: bars(low.filter((c) => c.time + Q <= o.t)), from: FROM, use }), list.filter((x) => x.t <= o.t));
  }
});

test("a market upside down gives the same orders upside down", () => {
  for (const { low, got } of runs.slice(0, 5)) {
    const b = bars(low.map((c) => ({ ...c, open: 2048 - c.open, high: 2048 - c.low, low: 2048 - c.high, close: 2048 - c.close })));
    for (const { use, list } of got) {
      const up = B.orders({ bars: b, from: FROM, use });
      assert.equal(up.length, list.length);
      for (const o of list) { const u = up.find((x) => x.t === o.t && x.dir === -o.dir && Math.abs(2048 - x.order.stop - o.order.stop) < 1e-6); assert.ok(u && Math.abs(2048 - u.order.target - o.order.target) < 1e-6); }
    }
  }
});

test("every order keeps his words, read again from the raw candles", () => {
  const seen = {};
  for (const { b, got } of runs) for (const { use, list } of got) for (const o of list) {
    const c = b[step(use)], d = o.dir, i = c.findIndex((x) => x.time + ms(use) === o.t), { entry, stop, target, r } = o.order, leg = use.way === "on" ? d : -d; // leg: the side the character changed to
    seen[Object.values(use).join(" ")] = (seen[Object.values(use).join(" ")] || 0) + 1;
    assert.equal(entry, c[i].close);
    assert.ok(o.facts.known < o.t, "the change of character closed before");
    assert.ok(d * (entry - stop) > 0 && r >= 1 && Math.abs(r - (target - entry) / (entry - stop)) < 1e-9);
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" }).format(new Date(o.t)));
    assert.ok(hour >= 8 && hour < 22);
    const end = leg * o.facts.high, past = c.findLastIndex((x, k) => k <= i && leg * (leg === 1 ? x.high : x.low) > end), top = c.findIndex((x, k) => k > past && o.t - x.time <= 130 * H && (leg === 1 ? x.high : x.low) === o.facts.high), since = c.slice(top + 1, i + 1), worst = Math.min(...since.map((x) => (leg === 1 ? x.low : -x.high)));
    assert.ok(since.every((x) => (leg === 1 ? x.high : -x.low) <= end), "no price beyond the leg since its end");
    if (use.way === "back") {
      assert.ok(o.t - c[top].time - ms(use) >= (use.tf === "4h" ? 2 : 8) * H, "it ranged long enough");
      assert.ok(worst >= end - 0.25 * (end - leg * o.facts.bottom) - 1e-9, "never a quarter of the leg back");
      assert.ok(leg * stop > end, "the stop beyond the leg's end");
      assert.ok(leg * target > leg * o.facts.bottom, "the target inside the leg");
    } else {
      assert.ok(leg * stop < worst && leg * target < end, "the stop behind the way back, the target before the leg's end");
      assert.ok(worst > leg * o.facts.bottom - 1e-9);
    }
  }
  for (const use of USES) assert.ok(seen[Object.values(use).join(" ")] > 4, `${Object.values(use).join(" ")}: ${seen[Object.values(use).join(" ")]}`);
});

test("waiting for the confirmation never comes sooner than not waiting", () => {
  for (const { got } of runs) for (const tf of ["4h", "1d"]) for (const way of ["back", "on"]) {
    const [yes, no] = [true, false].map((c) => got.find(({ use }) => use.tf === tf && use.way === way && use.confirm === c).list);
    for (const o of yes) { const first = no.find((x) => x.facts.known === o.facts.known && x.dir === o.dir); assert.ok(first && first.t <= o.t); }
  }
});
