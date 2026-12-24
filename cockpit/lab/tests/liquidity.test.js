// lab/liquidity.js on made up markets: each word of a story is asked again from the candles alone, and later candles never change one.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const C = require("../card.js"), L = require("../liquidity.js"), F = require("../../engine/fvg.js"), M = require("../../engine/map-events.js"), { market, bars, START } = require("./made-up.js");
const Q = 15 * 60000, DAY = 96 * Q;
const runs = [1, 2, 3, 4, 5, 6].map((seed) => { const low = market(seed * 911 + 5, 45), b = bars(low), from = START + 20 * DAY; return { low, b, from, all: L.stories({ bars: b, from }) }; });
const ready = runs.flatMap((r) => r.all.filter((e) => !e.missing.length).map((e) => ({ ...r, e })));

test("a ready story has every step, each true of the candles closed by then", () => {
  assert.ok(ready.length > 20, `${ready.length} stories`);
  for (const { low, e } of ready) {
    const s = (p) => e.dir * p, seen = low.filter((c) => c.time + Q <= e.t), leg = seen.filter((c) => c.time >= e.from), worst = (c) => (e.dir === 1 ? c.low : c.high);
    assert.equal(s(e.point.p), Math.min(...leg.map((c) => s(worst(c)))), "the point is the furthest wick of the leg");
    for (const l of e.taken) {
      assert.ok(s(e.point.p) < s(l.p) && s(seen.at(-1).close) > s(l.p), `${l.name} was traded through and closed back over`);
      const taker = low.find((c) => c.time === l.takenAt);
      assert.ok(l.takenAt >= e.from && l.takenAt <= e.point.t && s(worst(taker)) < s(l.p));
    }
    const g = F.fvgs(seen, Q).find((x) => x.t1 === e.gap.t && x.dir === e.dir);
    assert.ok(g && g.lo === e.gap.lo && g.hi === e.gap.hi && g.t1 >= e.point.t && !g.closedThroughAt, "a gap by Nexus' rule, after the point, still open");
    assert.ok(M.events(seen, "15m", ["internal"]).some((x) => x.kind === "choch" && x.dir === e.dir && x.knownAt === e.choch.t && x.level === e.choch.level), "Nexus wrote that CHoCH");
    assert.equal(e.t, Math.max(e.t, e.choch.t, e.gap.knownAt));
  }
});

test("an order waits at the gap's near edge, behind the point and its zone, for 1R or more, in his hours", () => {
  const orders = ready.filter(({ e }) => e.order);
  assert.ok(orders.length > 5, `${orders.length} orders`);
  for (const { low, e } of orders) {
    const { entry, stop, target, r, until } = e.order, s = (p) => e.dir * p, close = low.findLast((c) => c.time + Q <= e.t).close, z = e.facts.place;
    assert.equal(entry, e.dir === 1 ? e.gap.hi : e.gap.lo);
    assert.ok(s(close) > s(entry) && s(stop) < s(e.point.p) && s(target) > s(entry) && r >= 1);
    if (z) assert.ok(s(stop) < s(e.dir === 1 ? z.lo : z.hi), "behind the whole zone");
    assert.ok(Math.abs(r - Math.abs(target - entry) / Math.abs(entry - stop)) < 1e-9 && until > e.t && until - e.t <= 14 * 3600000);
  }
});

test("later candles never change a story told as ready", () => {
  let asked = 0;
  for (const { low, from, all } of runs) for (const e of all.filter((x) => !x.missing.length).slice(0, 12)) {
    const then = L.stories({ bars: bars(low.filter((c) => c.time + Q <= e.t)), from }).filter((x) => !x.missing.length);
    asked++; assert.deepEqual(then.find((x) => x.t === e.t && x.dir === e.dir && x.choch.t === e.choch.t), e);
  }
  assert.ok(asked > 10);
});

test("a story ready in the night stands at 08:00 when price did not come back to it, and only then", () => {
  let stood = 0, gone = 0;
  for (const { low, from, all } of runs) for (const e of all.filter((x) => !x.missing.length)) {
    const s = (p) => e.dir * p, best = (c) => (e.dir === 1 ? c.low : c.high), near = e.dir === 1 ? e.gap.hi : e.gap.lo, min = C.minutes(e.t);
    if (e.since) {
      stood++; assert.equal(min, 480); assert.ok(C.minutes(e.since) < 480 && e.since < e.t && e.t - e.since <= 8 * 3600000);
      const night = low.filter((c) => c.time >= e.since && c.time + Q <= e.t);
      assert.ok(night.every((c) => s(best(c)) > s(near) && s(best(c)) >= s(e.point.p)), "not filled and not broken before 08:00");
      const then = L.stories({ bars: bars(low.filter((c) => c.time + Q <= e.since)), from }).find((x) => x.choch.t === e.choch.t && x.dir === e.dir); // before 08:00 nobody knew it would stand
      assert.ok(then && then.since === null && then.order === null && then.t === e.since);
    } else if (min < 480) { gone++; assert.equal(e.order, null); }
  }
  assert.ok(stood > 0 && gone > 0, `${stood} stood, ${gone} gone`);
});

test("a sell is the buy of the market turned over", () => {
  const { low, from, all } = runs[0], over = low.map((c) => ({ ...c, open: 4096 - c.open, high: 4096 - c.low, low: 4096 - c.high, close: 4096 - c.close }));
  const key = (e, d) => `${e.t} ${d * e.dir} ${e.choch.t} ${e.point.t} ${e.taken.length}`;
  const got = L.stories({ bars: bars(over), from }), near = (list, d) => list.filter((e) => e.missing.includes("taken")).map((e) => key(e, d)).sort();
  assert.deepEqual(near(got, -1), near(all, 1));
});
