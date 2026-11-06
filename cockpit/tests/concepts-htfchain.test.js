// The higher timeframe chain's table (research/autopsy/09_concepts/02_common/htfchain.js) on the hand made candles of
// tests/concepts-topdown-fixture.js (seed 52). The zones are the pine's 1H and 4H S/R channels of the fixture, and hand made
// zones placed on it for the reasons a row has no CHoCH and for a Daily zone (the fixture is too short for the pine to draw a
// Daily channel). The CHoCH, the leg, the entries, the stop and the turn of structure are found here again independently.
//   node --test cockpit/tests/concepts-htfchain.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const F = require("./concepts-topdown-fixture.js");
const HC = require("../research/autopsy/09_concepts/02_common/htfchain.js");
const TD = require("../research/autopsy/09_concepts/02_common/topdown.js");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const M = require("../engine/market.js");
const FVG = require("../engine/fvg.js");
const SR = require("../engine/sr-channels.js");

const { MIN, HOUR, DAY, TICK, TO } = F;
const SEED = 52;
const NOZONES = { FVG: [], SR: [] };
const ms = (m) => X.EPOCH + m * MIN;
const m1 = F.minutes(SEED);
const P = F.partsOf(m1);
const BARS = { "1h": P.b1h, "4h": P.b4h, "1d": P.b1d };
const ctx = F.contextFrom(m1, { zoneTfs: NOZONES });
const built = HC.build(ctx);
const tab = HC.tableOf(built.rows, built.n, HC.COLS);
const price = (r, T) => tab.get(r, "refPrice") + T * TICK;
const minLow = (a, z) => Math.min(...m1.filter((b) => b.time >= a && b.time < z).map((b) => b.low));
const maxHigh = (a, z) => Math.max(...m1.filter((b) => b.time >= a && b.time < z).map((b) => b.high));
const same = (a, b) => Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) < 1e-6;
const rowsWhere = (t, f) => [...Array(t.n).keys()].filter((r) => f(r));

test("the catalogue's chain rows are the builder's zones, CHoCH timeframes, entries, stop and targets", () => {
  const cat = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "catalogue.json"), "utf8"));
  const rows = cat.rows.filter((r) => r.kind === "htf_chain"), want = [];
  for (const z of HC.ZONE_TFS) for (const c of HC.CHOCH_TFS) for (const e of HC.ENTRIES) for (const g of TD.TARGETS) want.push(`HC|${HC.ZONE_CODE[z]}|${c}|${e}|${g}`);
  assert.deepStrictEqual(rows.map((r) => r.id).sort(), want.sort());
  assert.ok(rows.every((r) => r.stop === HC.STOP));
  assert.deepStrictEqual(Object.keys(cat.codes.hc_entries), HC.ENTRIES);
});

test("the zones are the channels the pine draws, each reached at its first 1m touch", () => {
  const zones = HC.chainZonesOf(ctx);
  assert.ok(zones.length > 0 && zones.some((z) => z.tf === "4h") && zones.some((z) => z.tf === "1h"), "1H and 4H zones are taken");
  for (const z of zones) {
    const bars = BARS[z.tf], len = TD.TF_MS[z.tf], j = bars.findIndex((b) => b.time + len === z.born);
    if (j >= 0) {
      const ch = SR.srChannels(bars.slice(Math.max(0, j - 330), j + 1));
      assert.ok(ch.some((c) => c.bottom === z.lo && c.top === z.hi), "the pine draws the channel when it is born");
    }
    const high = z.side === 1, first = m1.find((b) => b.time >= z.born && (high ? b.high >= z.near : b.low <= z.near));
    assert.strictEqual(z.touch, first.time, "the first 1m touch of the near edge");
    assert.strictEqual(z.near, high ? z.lo : z.hi);
  }
  assert.strictEqual(tab.n, zones.length * 2, "one row per zone and CHoCH timeframe");
});

test("a zone taken: the CHoCH away from it, the leg from the extreme at the zone, the entries half, fvg, both and the stop", () => {
  const rs = rowsWhere(tab, (r) => tab.get(r, "rowWhy") === 0);
  assert.ok(rs.length >= 3);
  for (const r of rs) {
    const tf = tab.get(r, "chochTf") === 60 ? "1h" : "4h", bars = BARS[tf], len = TD.TF_MS[tf], dir = tab.get(r, "side"), touch = ms(tab.get(r, "tTouch"));
    const it = M.internalStructureSeries(bars, 1), far = dir === 1 ? price(r, tab.get(r, "zoneLoT")) : price(r, tab.get(r, "zoneHiT"));
    const i = bars.findIndex((b, q) => b.time + len > touch && it[q].event && it[q].isChoch && it[q].dir === dir), at = bars[i].time + len;
    assert.strictEqual(ms(tab.get(r, "tChoch")), at, "the first CHoCH away from the zone after the touch");
    for (let q = 0; q < i; q++) if (bars[q].time + len > touch) assert.ok(dir * (bars[q].close - far) >= 0, "no close beyond the far side before it");
    // the leg: the extreme at the zone, then the best price after it
    const origin = dir === 1 ? minLow(touch, at) : maxHigh(touch, at), om = m1.find((b) => b.time >= touch && (dir === 1 ? b.low : b.high) === origin);
    const end = dir === 1 ? maxHigh(om.time, at) : minLow(om.time, at);
    assert.strictEqual(price(r, tab.get(r, "originT")), origin);
    assert.strictEqual(price(r, tab.get(r, "legEndT")), end);
    const half = Math.round((origin + end) / 2 / TICK) * TICK;
    assert.strictEqual(price(r, tab.block(r, "half").limT), half);
    for (const en of HC.ENTRIES) { const b = tab.block(r, en); if (b.why !== 21 && b.why !== 24) assert.ok(same(price(r, b.stopT), origin - dir * TICK), "the stop one tick past the origin"); }
    // the leg's FVGs and the meeting of the 0.5 with one of them
    const fv = FVG.fvgs(bars, len).filter((z) => z.dir === dir && z.tImpulse >= om.time - (om.time % len) && z.tImpulse <= bars[i].time && z.knownAt <= at && !(z.firstTouchAt != null && z.firstTouchAt <= at) && !(z.closedThroughAt != null && z.closedThroughAt <= at));
    assert.strictEqual(tab.get(r, "legFvgs"), fv.length);
    const bf = tab.block(r, "fvg"), bb = tab.block(r, "both");
    if (!fv.length) { assert.strictEqual(bf.why, 21); assert.strictEqual(bb.why, 21); continue; }
    assert.strictEqual(price(r, bf.limT), dir === 1 ? Math.max(...fv.map((z) => z.hi)) : Math.min(...fv.map((z) => z.lo)));
    const meet = fv.filter((z) => (dir === 1 ? z.lo <= half : z.hi >= half)).map((z) => (dir === 1 ? Math.min(z.hi, half) : Math.max(z.lo, half)));
    if (!meet.length) assert.strictEqual(bb.why, 24);
    else assert.strictEqual(price(r, bb.limT), dir === 1 ? Math.max(...meet) : Math.min(...meet));
  }
});

test("structure turning back cancels the limit: tCancel is the next internal break the other way, why 18", () => {
  let n18 = 0;
  for (const r of rowsWhere(tab, (q) => tab.get(q, "rowWhy") === 0)) {
    const tf = tab.get(r, "chochTf") === 60 ? "1h" : "4h", bars = BARS[tf], len = TD.TF_MS[tf], dir = tab.get(r, "side"), at = ms(tab.get(r, "tChoch"));
    const it = M.internalStructureSeries(bars, 1), k = bars.findIndex((b, q) => b.time + len > at && it[q].event && it[q].dir === -dir);
    if (k < 0) assert.ok(Number.isNaN(tab.get(r, "tCancel")));
    else assert.strictEqual(ms(tab.get(r, "tCancel")), bars[k].time + len);
    for (const en of HC.ENTRIES) {
      const b = tab.block(r, en);
      if (b.why !== 18) continue;
      n18++;
      const lim = price(r, b.limT), cancel = ms(tab.get(r, "tCancel"));
      assert.ok(m1.filter((q) => q.time >= at && q.time < cancel).every((q) => (dir === 1 ? q.low >= lim : q.high <= lim)), "never traded through before the turn");
    }
  }
  assert.ok(n18 > 0, "the fixture holds a cancel by the turn of structure");
});

test("hand made zones: a Daily zone, a zone closed through before a CHoCH (rowWhy 1), the candles ending first (rowWhy 2)", () => {
  // a Daily demand zone touched 10 hours before a 4H CHoCH up of the fixture, its far side never reached
  const b4 = BARS["4h"], it4 = M.internalStructureSeries(b4, 1);
  const k = b4.findIndex((b, q) => it4[q].isChoch && it4[q].dir === 1 && b.time > F.FROM + 3 * DAY), touch = b4[k].time + 4 * HOUR - 10 * HOUR;
  const tm = m1.find((b) => b.time === touch), daily = { kind: "SR", tf: "1d", side: -1, lo: 500, hi: tm.low, near: tm.low, far: 500, born: touch - DAY, until: Infinity, touch };
  // a 1H demand zone whose own 1H candle closes under its far side: closed through before any CHoCH
  const b1 = BARS["1h"], kk = b1.findIndex((b) => b.time > F.FROM + DAY && b.close < m1.find((q) => q.time === b.time).low - 1), t1 = b1[kk].time, low1 = m1.find((q) => q.time === t1).low;
  const broken = { kind: "SR", tf: "1h", side: -1, lo: low1, hi: low1, near: low1, far: low1, born: t1 - HOUR, until: Infinity, touch: t1 };
  // a 4H supply zone touched two hours before the candles end
  const end = TO - HOUR, late = { kind: "SR", tf: "4h", side: 1, lo: 5000, hi: 6000, near: 5000, far: 6000, born: end - DAY, until: Infinity, touch: end - 2 * HOUR };
  const c2 = Object.assign(F.cutAt(m1, end, { zoneTfs: NOZONES }), { chainZones: [daily, broken, late] }), b = HC.build(c2), t2 = HC.tableOf(b.rows, b.n, HC.COLS);
  assert.strictEqual(t2.n, 6);
  const rowOf = (z, tf) => rowsWhere(t2, (r) => ms(t2.get(r, "tTouch")) === z.touch && t2.get(r, "chochTf") === tf)[0];
  const rd = rowOf(daily, 240);
  assert.strictEqual(t2.get(rd, "rowWhy"), 0);
  assert.strictEqual(t2.get(rd, "zoneTf"), 1440);
  assert.ok(ms(t2.get(rd, "tChoch")) <= b4[k].time + 4 * HOUR);
  assert.strictEqual(HC.catalogueIdOf(t2, rd, "half", "G1"), "HC|SR1d|4h|half|G1");
  assert.strictEqual(t2.get(rowOf(broken, 60), "rowWhy"), 1);
  assert.strictEqual(t2.block(rowOf(broken, 60), "half").why, 1, "a row with no CHoCH: its blocks say why");
  assert.strictEqual(t2.get(rowOf(late, 240), "rowWhy"), 2);
  for (const w of [1, 2]) assert.ok(HC.ROW_WHY[w]);
});

test("nothing is read after the CHoCH close: a build on the candles cut there gives the same row", () => {
  const rs = rowsWhere(tab, (r) => tab.get(r, "rowWhy") === 0), skip = new Set(["tCancel"]);
  for (const r of [rs[0], rs[rs.length - 1]]) {
    const at = ms(tab.get(r, "tChoch")), cut = F.cutAt(m1, at, { zoneTfs: NOZONES }), b = HC.build(cut), ct = HC.tableOf(b.rows, b.n, HC.COLS);
    const rc = rowsWhere(ct, (q) => ct.get(q, "tTouch") === tab.get(r, "tTouch") && ct.get(q, "refPrice") === tab.get(r, "refPrice") && ct.get(q, "zoneTf") === tab.get(r, "zoneTf") && ct.get(q, "chochTf") === tab.get(r, "chochTf"));
    assert.strictEqual(rc.length, 1, "the row is in the cut build");
    for (const c of HC.FACTS) if (!skip.has(c)) assert.ok(same(tab.get(r, c), ct.get(rc[0], c)), `${c}: ${tab.get(r, c)} full, ${ct.get(rc[0], c)} cut`);
    for (const en of HC.ENTRIES) {
      const x = tab.block(r, en), y = ct.block(rc[0], en);
      assert.ok(same(x.limT, y.limT) && same(x.stopT, y.stopT), `${en}: the limit and the stop`);
      if ([6, 9, 14, 20, 21, 24].includes(x.why)) assert.strictEqual(y.why, x.why);
    }
  }
});
