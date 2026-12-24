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
      assert.ok(l.takenAt >= e.from && l.takenAt <= e.point.t && (s(worst(taker)) < s(l.p) || (s(worst(taker)) === s(l.p) && /Asia|London|New York/.test(l.name))));
    }
    const g = e.gap && F.fvgs(seen, Q).find((x) => x.t1 === e.gap.t && x.dir === e.dir);
    if (e.gap) assert.ok(g && g.lo === e.gap.lo && g.hi === e.gap.hi && g.t1 >= e.point.t && !g.closedThroughAt, "a gap by Nexus' rule, after the point, still open");
    if (e.gap) assert.ok(seen.filter((c) => c.time >= e.gap.knownAt).every((c) => s(worst(c)) > s(e.dir === 1 ? e.gap.hi : e.gap.lo)), "price has not come back to it");
    const place = e.facts.place; assert.ok((place && place.what === "zone") || e.taken.some((x) => !/15m swing/.test(x.name)), "a level or a zone was swept, never a 15m swing alone");
    assert.ok(M.events(seen, "15m", ["internal"]).some((x) => x.kind === "choch" && x.dir === e.dir && x.knownAt === e.choch.t && x.level === e.choch.level), "Nexus wrote that CHoCH");
    assert.equal(e.t, Math.max(e.t, e.choch.t, e.gap ? e.gap.knownAt : 0));
  }
});

test("a session's line ends where the chart ends it: at a touch, and by the first candle after the session too", () => {
  const O = require("../../engine/nexus-overlay.js"); let lines = 0, early = 0;
  for (const { b } of runs) {
    const drawn = O.overlay({ tfMin: 15, candles: b["15m"], h1: b["1h"], h4: b["4h"], d: b["1d"], w: [] }, { sesLineLimit: 60 }).sessions.lines, all = { high: L.levels(b, "15m", -1), low: L.levels(b, "15m", 1) };
    for (const l of all.high.concat(all.low).filter((x) => x.since != null)) {
      const kind = all.high.includes(l) ? "high" : "low", mine = drawn.find((x) => x.kind === kind && x.y === l.p && x.t1 === l.at);
      if (!mine || mine.t2 < l.takenAt) continue; // a newer session of its kind stopped the line before price came
      assert.equal(mine.t2, l.takenAt, `${l.name} ${kind}`); lines++; if (l.takenAt === l.since) early++;
    }
  }
  assert.ok(lines > 100 && early > 5, `${lines} lines, ${early} ended by the first candle after`);
});

test("an order waits at the gap, the CHoCH line or half the leg, behind the point and its zone, for 1R or more, in his hours", () => {
  const orders = ready.filter(({ e }) => e.order);
  assert.ok(orders.length > 5, `${orders.length} orders`);
  for (const { low, e } of orders) {
    const { entry, stop, target, r, until } = e.order, s = (p) => e.dir * p, close = low.findLast((c) => c.time + Q <= e.t).close, z = e.facts.place;
    const leg = low.filter((c) => c.time >= e.point.t && c.time + Q <= (e.since || e.t)), half = e.dir * ((s(e.point.p) + Math.max(...leg.map((c) => s(e.dir === 1 ? c.high : c.low)))) / 2);
    const at = { gap: e.gap && (e.dir === 1 ? e.gap.hi : e.gap.lo), line: e.choch.level, half };
    assert.equal(entry, at[e.order.at]); assert.ok(e.gap || e.order.at !== "gap");
    for (const k of e.order.with) assert.ok(k !== e.order.at && Math.abs(at[k] - entry) <= 3 * Math.abs(close - e.point.p));
    assert.ok(s(close) > s(entry) && s(stop) < s(e.point.p) && s(target) > s(entry) && r >= 1);
    if (z) { const b = z.part || z; assert.ok(s(stop) < s(e.dir === 1 ? b.lo : b.hi), "behind the zone, of a tall one behind the part price was in"); }
    assert.ok(Math.abs(r - Math.abs(target - entry) / Math.abs(entry - stop)) < 1e-9 && until > e.t && until - e.t <= 14 * 3600000);
  }
});

test("an order not filled yet moves once to a gap left later, never a filled one", () => {
  const moved = runs.flatMap((r) => r.all.filter((e) => e.moved).map((e) => ({ ...r, e }))); assert.ok(moved.length > 3, `${moved.length} moved`);
  for (const { low, all, e } of moved) {
    const first = all.filter((x) => x.choch.t === e.choch.t && x.dir === e.dir && x !== e), s = (p) => e.dir * p;
    assert.equal(first.length, 1); assert.ok(first[0].order && first[0].order.at !== "gap" && first[0].t < e.t && e.order.at === "gap" && e.gap.knownAt === e.t);
    for (const c of low.filter((c) => c.time >= first[0].t && c.time + Q <= e.t)) assert.ok(s(e.dir === 1 ? c.low : c.high) > s(first[0].order.entry), "filled before it moved");
  }
});

test("the two arms of a V end at one height, and its word follows its measures", () => {
  const all = runs.flatMap((r) => r.all.map((e) => ({ low: r.low, e }))), words = new Set(all.map(({ e }) => e.v.word));
  assert.ok(words.has("V") && words.has("slow back"), [...words].join());
  for (const { low, e } of all) {
    const s = (p) => e.dir * p, k = low.findIndex((c) => c.time === e.v.from), at = low.findIndex((c) => c.time === e.point.t), top = (c) => s(e.dir === 1 ? c.high : c.low);
    assert.equal(e.v.level, e.choch.level); assert.equal(e.v.to + Q, e.choch.t);
    assert.ok(k <= at && low.slice(k + 1, at + 1).every((c) => top(c) < s(e.v.level)) && (k === 0 || top(low[k]) >= s(e.v.level)), "the arm down starts where price last stood at the line");
    if (e.v.word === "V") assert.ok(e.v.depth >= 1.5 && (Math.abs(e.v.in - e.v.out) <= 3 || Math.max(e.v.in, e.v.out) <= 2.5 * Math.min(e.v.in, e.v.out)), "a V is no checkmark");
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
    const s = (p) => e.dir * p, best = (c) => (e.dir === 1 ? c.low : c.high), near = e.order ? e.order.entry : e.gap ? (e.dir === 1 ? e.gap.hi : e.gap.lo) : e.choch.level, min = C.minutes(e.t);
    if (e.since) {
      stood++; assert.equal(min, 480); assert.ok(C.minutes(e.since) < 480 && e.since < e.t && e.t - e.since <= 8 * 3600000);
      const night = low.filter((c) => c.time >= e.since && c.time + Q <= e.t);
      assert.ok(night.every((c) => s(best(c)) > s(near) && s(best(c)) >= s(e.point.p)), "not filled and not broken before 08:00");
      const then = L.stories({ bars: bars(low.filter((c) => c.time + Q <= e.since)), from }).find((x) => x.choch.t === e.choch.t && x.dir === e.dir && !x.moved); // before 08:00 nobody knew it would stand
      assert.ok(then && then.since === null && then.order === null && then.t === e.since);
    } else if (min < 480) { gone++; assert.equal(e.order, null); }
  }
  assert.ok(stood > 0 && gone > 0, `${stood} stood, ${gone} gone`);
});

test("a sell is the buy of the market turned over", () => {
  const { low, from, all } = runs[0], over = low.map((c) => ({ ...c, open: 4096 - c.open, high: 4096 - c.low, low: 4096 - c.high, close: 4096 - c.close }));
  const key = (e, d) => `${d * e.dir} ${e.choch.t} ${e.point.t} ${e.taken.length}`;
  const got = L.stories({ bars: bars(over), from }), near = (list, d) => list.filter((e) => !e.taken.length).map((e) => key(e, d)).sort();
  assert.deepEqual(near(got, -1), near(all, 1));
});
