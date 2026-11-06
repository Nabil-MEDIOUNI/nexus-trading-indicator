// The orders of the named families of step (e) (research/autopsy/09_concepts/02_common/named_e.js, rules.md 2026-11-03 23:49
// point 2) on the hand made candles of tests/concepts-topdown-fixture.js: seed 52 for every family but O6, which the seed 7
// candles hold. One test per family: each order is found again independently from its words with engine/market.js,
// engine/fvg.js, engine/sr-channels.js and plain loops, the families read from the liquidity turn tables (O3, O4) get hand
// made turns placed on the candles, and an order is the same when the candles are cut at its order time.
//   node --test cockpit/tests/concepts-named-e.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const F = require("./concepts-topdown-fixture.js");
const NE = require("../research/autopsy/09_concepts/02_common/named_e.js");
const TD = require("../research/autopsy/09_concepts/02_common/topdown.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");
const M = require("../engine/market.js");
const FVG = require("../engine/fvg.js");
const SR = require("../engine/sr-channels.js");
const Fe = require("../engine/features.js");

const { MIN, HOUR, DAY, TICK, FROM, TO } = F;
const NOZONES = { FVG: [], SR: [] };
const TF_MS = TD.TF_MS;
const snap = (p) => Math.round(p / TICK) * TICK;
const same = (a, b) => Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) < 1e-6;
const lastClosedIdx = (bars, len, t) => { let j = -1; for (let i = 0; i < bars.length && bars[i].time + len <= t; i++) j = i; return j; };
const WINDOWS = E.windowsBetween(FROM - 3 * DAY, TO + 3 * DAY);
const windowAt = (t) => WINDOWS.find((w) => w.open < t && t <= w.close);

function world(seed) {
  const m1 = F.minutes(seed), P = F.partsOf(m1), bars = { "5m": P.b5, "15m": P.b15, "1h": P.b1h, "4h": P.b4h, "1d": P.b1d };
  const sw = {}, it = {};
  for (const tf of Object.keys(bars)) { sw[tf] = M.swingStructureSeries(bars[tf], 10); it[tf] = M.internalStructureSeries(bars[tf], 1); }
  const biasAt = (tf, t) => { const j = lastClosedIdx(bars[tf], TF_MS[tf], t); return j >= 0 ? sw[tf][j].bias : NaN; };
  const ext = (a, z, dir) => { const xs = m1.filter((b) => b.time >= a && b.time < z); return dir === 1 ? Math.min(...xs.map((b) => b.low)) : Math.max(...xs.map((b) => b.high)); };
  const closeBefore = (t) => m1.filter((b) => b.time < t).pop().close;
  // the leg of an internal event on its candles: from the extreme after the broken pivot to the best price after it
  const legOf = (tf, i, dir) => {
    const B = bars[tf], a = it[tf][i].pivotIdx, part = B.slice(a, i + 1), origin = dir === 1 ? Math.min(...part.map((b) => b.low)) : Math.max(...part.map((b) => b.high));
    const oi = a + part.findIndex((b) => (dir === 1 ? b.low : b.high) === origin), after = B.slice(oi, i + 1);
    return { origin, end: dir === 1 ? Math.max(...after.map((b) => b.high)) : Math.min(...after.map((b) => b.low)), tOrigin: B[oi].time };
  };
  const leftFvg = (tf, leg, i, dir, T) => FVG.fvgs(bars[tf], TF_MS[tf]).some((z) => z.dir === dir && z.tImpulse >= leg.tOrigin && z.tImpulse <= bars[tf][i].time && z.knownAt <= T);
  return { m1, bars, sw, it, biasAt, ext, closeBefore, legOf, leftFvg };
}
const target = (o) => o.entry + o.side * 1.5 * o.side * (o.entry - o.stop);
const key = (o) => `${o.orderAt}|${o.side}|${o.entry}|${o.stop}`;
// the order is the same on the candles cut at its order time
function sameOnCut(m1, fam, o, turns) {
  const cut = F.cutAt(m1, o.orderAt, { zoneTfs: NOZONES });
  TD.prepare(cut);
  const got = fam(cut, turns).orders.find((x) => x.orderAt === o.orderAt && x.side === o.side);
  assert.ok(got, `${o.family}: the order is in the cut build`);
  for (const k of ["entry", "stop", "target", "market"]) assert.ok(same(got[k], o[k]), `${o.family} ${k}: ${o[k]} full, ${got[k]} cut`);
}

const W52 = world(52);
const ctx52 = F.contextFrom(W52.m1, { zoneTfs: NOZONES });
TD.prepare(ctx52);
// D on seed 44: seed 52's 4H breaks are followed by a 5m CHoCH in Asia or Lunch only, which D never trades (rules.md 2026-11-04
// 01:27 point 4: London, New York AM and New York PM)
const W44 = world(44);
const ctx44 = F.contextFrom(W44.m1, { zoneTfs: NOZONES });
TD.prepare(ctx44);
// the seed 7 candles: a clean 4H CHoCH for O3, an O6 open
const W7 = world(7);
const ctx7 = F.contextFrom(W7.m1, { zoneTfs: NOZONES });
TD.prepare(ctx7);

test("EM0812: the three swings agree at the open, the first 5m CHoCH or BOS that way with the EMA not 0, P3, 1.5R", () => {
  const got = NE.em0812(ctx52), { bars, sw, it, biasAt } = W52, ema = M.emaChannelSeries(bars["5m"], 14, 8), want = [];
  for (const W of WINDOWS.filter((w) => [3, 5, 9].includes(w.w) && w.open >= FROM && w.open < TO)) {
    const b = ["1d", "4h", "1h"].map((tf) => biasAt(tf, W.open));
    if (b.some(Number.isNaN) || b[0] === 0 || b[0] !== b[1] || b[1] !== b[2]) continue;
    const dir = b[0], B = bars["5m"];
    const i = B.findIndex((x, q) => x.time + 5 * MIN > W.open && x.time + 5 * MIN <= W.close && it["5m"][q].event && it["5m"][q].dir === dir && ema[q].state !== 0);
    if (i < 0) continue;
    const lab = sw["5m"].labels.filter((l) => l.confirmedAt <= i && (dir === 1 ? /^(HL|LL|Low)$/ : /^(HH|LH|High)$/).test(l.text)).pop();
    const o = { orderAt: B[i].time + 5 * MIN, side: dir, entry: B[i].close, stop: lab.price - dir * TICK };
    if (dir * (o.entry - o.stop) > 0) want.push(o);
  }
  assert.ok(want.length > 0, "the fixture holds EM0812 orders");
  assert.deepStrictEqual(got.orders.map(key).sort(), want.map(key).sort());
  for (const o of got.orders) { assert.strictEqual(o.market, true); assert.ok(same(o.target, target(o))); assert.ok([3, 5, 9].includes(o.w)); }
  assert.ok(Object.keys(got.skipped).length > 0, "a window with no order has its reason");
  sameOnCut(W52.m1, NE.em0812, got.orders[0]);
});

test("B: the 1H bias, the first touch of a 1H zone on its side, a 5m CHoCH within 4 candles in the three killzones", () => {
  const got = NE.familyB(ctx52), { bars, it, biasAt, ext } = W52, B5 = bars["5m"];
  assert.ok(got.orders.length > 0, "the fixture holds a B order");
  const zones = TD.fvgZones(ctx52, "1h").concat(TD.channelZones(ctx52, "1h", 0)).filter((z) => z.touch != null);
  for (const o of got.orders) {
    const i = B5.findIndex((b) => b.time + 5 * MIN === o.orderAt);
    assert.ok(it["5m"][i].isChoch && it["5m"][i].dir === o.side, "a closed 5m CHoCH with the bias");
    assert.ok([3, 5, 9].includes(windowAt(o.orderAt).w));
    const z = zones.find((q) => q.side === -o.side && q.touch <= o.orderAt && q.touch > B5[i - 3].time - 1 && biasAt("1h", q.touch) === o.side && o.side * (o.entry - q.far) >= 0);
    assert.ok(z, "a 1H zone of the bias's side touched within the 4 5m candles");
    const retr = ext(z.touch, o.orderAt, o.side), far = o.side === 1 ? Math.min(z.far, retr) : Math.max(z.far, retr);
    assert.ok(same(o.stop, far - o.side * TICK), "the stop past the zone's far edge or the pullback, the further");
    assert.strictEqual(o.entry, B5[i].close);
    assert.ok(same(o.target, target(o)));
  }
  assert.ok(got.skipped["no closed 5m CHoCH with the bias within 4 5m candles"] > 0);
});

test("C: a 1H or 4H CHoCH with the 1H swing whose leg left an FVG, a limit at the 0.5, past the origin, cancelled on the turn", () => {
  const got = NE.familyC(ctx52), { bars, it, biasAt, legOf, leftFvg } = W52, want = [];
  for (const tf of ["1h", "4h"]) {
    const B = bars[tf], len = TF_MS[tf];
    for (let i = 0; i < B.length; i++) {
      const x = it[tf][i], at = B[i].time + len;
      if (!x.event || !x.isChoch || at < FROM || at >= TO || at > F.END) continue;
      if (biasAt("1h", at) !== x.dir) continue;
      const leg = legOf(tf, i, x.dir);
      if (!leftFvg(tf, leg, i, x.dir, at)) continue;
      const half = snap((leg.origin + leg.end) / 2);
      if (x.dir * (half - B[i].close) >= 0) continue;
      const k = B.findIndex((b, q) => b.time + len > at && it[tf][q].event && it[tf][q].dir === -x.dir);
      want.push({ orderAt: at, side: x.dir, entry: half, stop: leg.origin - x.dir * TICK, fillBy: Math.min(k < 0 ? Infinity : B[k].time + len, at + 30 * DAY) });
    }
  }
  assert.ok(want.length > 0);
  assert.deepStrictEqual(got.orders.map(key).sort(), want.map(key).sort());
  for (const o of got.orders) {
    const w = want.find((x) => key(x) === key(o));
    assert.strictEqual(o.fillBy, w.fillBy, "the limit lives until structure turns back");
    assert.strictEqual(o.market, false); assert.strictEqual(o.cancelOnTarget, true); assert.ok(same(o.target, target(o)));
  }
  assert.ok(got.skipped["the leg left no FVG of its timeframe"] > 0 || got.skipped["the CHoCH is not with the 1H swing bias"] > 0);
  sameOnCut(W52.m1, NE.familyC, got.orders[Math.floor(got.orders.length / 2)]);
});

test("D: a 4H S/R channel closed through, within 24 hours a 5m CHoCH the way of the break in a killzone, past the last 8 candles", () => {
  const got = NE.familyD(ctx44), { bars, it } = W44, B4 = bars["4h"], B5 = bars["5m"];
  // seed 52 holds D signals only in Asia or Lunch: none is an order
  assert.strictEqual(NE.familyD(ctx52).orders.length, 0);
  assert.ok(got.orders.length > 0, "the fixture holds a D order");
  for (const o of got.orders) {
    // the break: a 4H close through a channel the pine drew at the candle before, within the 24 hours before the order
    const brk = B4.map((b, k) => ({ k, at: b.time + 4 * HOUR })).filter(({ k, at }) => k > 40 && at < o.orderAt && at >= o.orderAt - DAY).find(({ k }) =>
      SR.srChannels(B4.slice(Math.max(0, k - 1 - 330), k)).some((c) => (o.side === -1 ? B4[k].close < c.bottom && B4[k - 1].close >= c.bottom : B4[k].close > c.top && B4[k - 1].close <= c.top)));
    assert.ok(brk, "a 4H channel closed through the order's way within 24 hours");
    const i = B5.findIndex((b) => b.time + 5 * MIN === o.orderAt);
    assert.ok(it["5m"][i].isChoch && it["5m"][i].dir === o.side);
    // rules.md 2026-11-04 01:27 point 4: the trader's three killzones, never Asia or Lunch
    assert.ok([3, 5, 9].includes(windowAt(o.orderAt).w), "inside London, New York AM or New York PM");
    const last8 = B5.slice(i - 7, i + 1), ext = o.side === 1 ? Math.min(...last8.map((b) => b.low)) : Math.max(...last8.map((b) => b.high));
    assert.ok(same(o.stop, ext - o.side * TICK));
    assert.strictEqual(o.entry, B5[i].close);
  }
  sameOnCut(W44.m1, NE.familyD, got.orders[0]);
});

test("O3: an LTH turn on a 1H swing point kept when the last 4H CHoCH goes its way and is clean, P1 past the swept extreme", () => {
  const { bars, it, ext, legOf, leftFvg } = W7, B1 = bars["1h"], B4 = bars["4h"];
  // hand made turns: every 1H CHoCH of February, the take two hours before it
  const turns = [];
  for (let i = 0; i < B1.length; i++) { const at = B1[i].time + HOUR; if (it["1h"][i].isChoch && at >= FROM && at < TO) turns.push({ side: it["1h"][i].dir, tTake: at - 2 * HOUR, tChoch: at }); }
  const got = NE.familyO3(ctx7, turns), want = [];
  for (const t of turns) {
    let k = -1;
    for (let q = 0; q < B4.length && B4[q].time + 4 * HOUR <= t.tChoch; q++) if (it["4h"][q].isChoch) k = q;
    if (k < 0 || it["4h"][k].dir !== t.side) continue;
    const at4 = B4[k].time + 4 * HOUR, leg = legOf("4h", k, t.side);
    if (!leftFvg("4h", leg, k, t.side, at4)) continue;
    if (at4 < t.tChoch && t.side * (ext(at4, t.tChoch, t.side) - leg.origin) <= 0) continue;
    want.push({ orderAt: t.tChoch, side: t.side, stop: ext(t.tTake, t.tChoch, t.side) - t.side * TICK });
  }
  assert.ok(want.length > 0 && want.length < turns.length, "some turns kept, some left out");
  assert.deepStrictEqual(got.orders.map((o) => `${o.orderAt}|${o.side}|${o.stop}`).sort(), want.map((o) => `${o.orderAt}|${o.side}|${o.stop}`).sort());
  assert.ok(got.orders.every((o) => o.market));
  sameOnCut(W7.m1, NE.familyO3, got.orders[0], turns.filter((t) => t.tChoch <= got.orders[0].orderAt));
});

test("O4: a London turn on the Asia box, the first 5m CHoCH or BOS the same way in New York AM, ended when the extreme is passed first", () => {
  const { bars, it, ext, m1 } = W52, B5 = bars["5m"];
  // hand made turns: each February day both ways, the take 30 minutes into London, the 15m CHoCH at London's close
  const turns = [];
  for (const W of WINDOWS.filter((w) => w.w === 3 && w.open >= FROM && w.close < TO - DAY)) for (const side of [1, -1]) turns.push({ side, tTake: W.open + 30 * MIN, tChoch: W.close });
  const got = NE.familyO4(ctx52, turns), want = [];
  for (const t of turns) {
    const N = WINDOWS.find((w) => w.w === 5 && w.open >= t.tChoch), x = ext(t.tTake, t.tChoch, t.side);
    const i = B5.findIndex((b, q) => b.time + 5 * MIN > N.open && b.time + 5 * MIN <= N.close && it["5m"][q].event && it["5m"][q].dir === t.side);
    if (i < 0) continue;
    const at = B5[i].time + 5 * MIN;
    if (m1.some((b) => b.time >= t.tChoch && b.time < at && (t.side === 1 ? b.low < x : b.high > x))) continue;
    want.push({ orderAt: at, side: t.side, entry: B5[i].close, stop: x - t.side * TICK });
  }
  assert.ok(want.length > 0, "the fixture holds O4 orders");
  assert.deepStrictEqual(got.orders.map(key).sort(), want.map(key).sort());
  assert.ok(got.skipped["price passed the swept extreme before the confirmation"] > 0, "an order ended by the swept extreme");
});

test("O6: at the London open, the last 4H CHoCH, price in its leg's FVG or past its 0.5, the 1H swing and internal with it", () => {
  const got = NE.familyO6(ctx7), { bars, it, biasAt, closeBefore, legOf } = W7, B4 = bars["4h"], want = [];
  for (const W of WINDOWS.filter((w) => w.w === 3 && w.open >= FROM && w.open < TO)) {
    let k = -1;
    for (let q = 0; q < B4.length && B4[q].time + 4 * HOUR <= W.open; q++) if (it["4h"][q].isChoch) k = q;
    if (k < 0) continue;
    const dir = it["4h"][k].dir, leg = legOf("4h", k, dir), j1 = lastClosedIdx(bars["1h"], HOUR, W.open);
    if (biasAt("1h", W.open) !== dir || it["1h"][j1].state !== dir) continue;
    const p = closeBefore(W.open), half = (leg.origin + leg.end) / 2;
    if (!(dir * (p - leg.origin) > 0)) continue;
    const inFvg = FVG.fvgs(B4, 4 * HOUR).some((z) => z.dir === dir && z.tImpulse >= leg.tOrigin && z.tImpulse <= B4[k].time && z.knownAt <= W.open && p >= z.lo && p <= z.hi);
    if (!inFvg && !(dir * (half - p) >= 0)) continue;
    want.push({ orderAt: W.open, side: dir, entry: p, stop: leg.origin - dir * TICK });
  }
  assert.ok(want.length > 0, "the seed 7 candles hold an O6 order");
  assert.deepStrictEqual(got.orders.map(key).sort(), want.map(key).sort());
  assert.ok(got.orders.every((o) => o.market && o.w === 3));
  sameOnCut(W7.m1, NE.familyO6, got.orders[0]);
});

test("O8: at 09:30 the 4H and 1H swing agree, a limit at the 0.5 of the last 1H leg that way, live in New York AM only", () => {
  const got = NE.familyO8(ctx52), { bars, sw, biasAt, closeBefore } = W52, B1 = bars["1h"], S1 = Fe.series(B1, "1h");
  assert.ok(got.orders.length > 0);
  let live = 0;
  for (const o of got.orders) {
    const W = WINDOWS.find((w) => w.w === 5 && w.open === o.orderAt), d = o.side;
    assert.ok(W, "placed at the New York AM open");
    assert.strictEqual(biasAt("4h", W.open), d); assert.strictEqual(biasAt("1h", W.open), d);
    assert.strictEqual(o.fillBy, W.close, "live only in New York AM");
    assert.strictEqual(o.market, false); assert.strictEqual(o.cancelOnTarget, true);
    const j = lastClosedIdx(B1, HOUR, W.open);
    let origin, end;
    if (sw["1h"][j].trend === d) { origin = S1.legFrom[j]; end = S1.legTo[j]; live++; } // the master table's live leg
    else {
      const isHigh = (l) => /^(HH|LH|High)$/.test(l.text), labels = sw["1h"].labels.filter((l) => l.confirmedAt <= j);
      const e = labels.filter((l) => isHigh(l) === (d === 1)).pop(), f = labels.filter((l) => isHigh(l) === (d === -1) && l.idx <= e.idx && l.confirmedAt <= e.confirmedAt).pop();
      origin = f.price; end = e.price;
    }
    assert.strictEqual(o.entry, snap((origin + end) / 2));
    assert.ok(same(o.stop, origin - d * TICK));
    assert.ok(d * (closeBefore(W.open) - o.entry) > 0, "price had not reached the 0.5 at 09:30");
  }
  assert.ok(live > 0, "a live leg checked against the master table's");
  sameOnCut(W52.m1, NE.familyO8, got.orders[0]);
});

test("every family of a context in one build, the orders in the form of search/london_orders.js", () => {
  const out = NE.build(ctx52, { O3: [], O4: [] });
  assert.deepStrictEqual(Object.keys(out.counts), NE.FAMILIES);
  for (const o of out.orders) {
    for (const k of ["family", "coin", "side", "orderAt", "entry", "stop", "target", "targetR", "market", "fillBy", "cancelOnTarget"]) assert.ok(k in o, k);
    assert.ok(!("R" in o) && !("exit" in o), "no outcome");
    assert.ok(o.side * (o.entry - o.stop) > 0);
  }
});
