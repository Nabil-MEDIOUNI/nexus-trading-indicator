// The top down table (research/autopsy/09_concepts/02_common/topdown.js) on the hand made candles of
// tests/concepts-topdown-fixture.js (seed 52, February 2024 built, January read as warm up). Every trigger, window, bias,
// leg, entry and stop is found here again independently with engine/market.js, engine/fvg.js and plain loops over the
// candles, and a build on the candles cut at a trigger's close gives the same row: nothing is read after the candle close.
//   node --test cockpit/tests/concepts-topdown.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const F = require("./concepts-topdown-fixture.js");
const TD = require("../research/autopsy/09_concepts/02_common/topdown.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const M = require("../engine/market.js");
const FVG = require("../engine/fvg.js");

const { MIN, HOUR, DAY, TICK, FROM, TO } = F;
const SEED = 52;
const TF_MS = TD.TF_MS;
const ms = (m) => X.EPOCH + m * MIN;
const m1 = F.minutes(SEED);
const P = F.partsOf(m1);
const BARS = { "1m": m1, "5m": P.b5, "15m": P.b15, "1h": P.b1h, "4h": P.b4h, "1d": P.b1d };
const ctx = F.contextFrom(m1);
const built = TD.build(ctx);
const tab = TD.tableOf(built.rows, built.n, TD.COLS);
const price = (r, T) => tab.get(r, "refPrice") + T * TICK;
const rowsOf = (code) => { const k = TD.TRIGGERS.findIndex((t) => t.code === code) + 1, out = []; for (let r = 0; r < tab.n; r++) if (tab.get(r, "trigger") === k) out.push(r); return out; };
const lastClosedIdx = (bars, len, t) => { let j = -1; for (let i = 0; i < bars.length && bars[i].time + len <= t; i++) j = i; return j; };
const minLow = (a, z) => Math.min(...m1.filter((b) => b.time >= a && b.time < z).map((b) => b.low));
const maxHigh = (a, z) => Math.max(...m1.filter((b) => b.time >= a && b.time < z).map((b) => b.high));
const same = (a, b) => Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) < 1e-6;

// every trigger event of the candles, independently: { at, dir, i }
function independentEvents(code) {
  const trig = TD.TRIGGERS.find((t) => t.code === code), bars = BARS[trig.tf], len = TF_MS[trig.tf], out = [];
  const inSet = (i) => bars[i].time + len >= FROM && bars[i].time + len < TO;
  if (trig.kind === "swb") {
    const sw = M.swingStructureSeries(bars, 10);
    for (let i = 10; i < bars.length; i++) if (sw[i].trend !== sw[i - 1].trend && inSet(i)) out.push({ at: bars[i].time + len, dir: sw[i].trend, i });
    return out;
  }
  const it = M.internalStructureSeries(bars, 1);
  for (let i = 0; i < bars.length; i++) {
    if (!it[i] || !it[i].event || !inSet(i) || bars[i].time + len > F.END) continue;
    if ((trig.kind === "choch") === !!it[i].isChoch) out.push({ at: bars[i].time + len, dir: it[i].dir, i, it: it[i] });
  }
  return out;
}

test("the catalogue's top down rows are the builder's triggers, windows, biases, entries and stops", () => {
  const cat = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "catalogue.json"), "utf8"));
  const rows = cat.rows.filter((r) => r.kind === "top_down");
  assert.strictEqual(rows.length, 198);
  const codes = new Set(TD.TRIGGERS.map((t) => t.code)), wins = new Set(Object.values(require("../research/autopsy/09_concepts/02_common/lturn.js").CATALOGUE_WINDOW_ALL));
  for (const r of rows) {
    assert.ok(codes.has(r.trigger), r.id);
    assert.ok(wins.has(r.window), r.id);
    assert.ok(r.bias === "with" || r.bias === "against", r.id);
  }
  assert.deepStrictEqual(Object.keys(cat.codes.td_triggers).concat(Object.keys(cat.codes.td_added)), TD.TRIGGERS.map((t) => t.code));
  const prod = cat.products.find((p) => p.kind === "top_down");
  assert.deepStrictEqual(prod.factors.find((f) => f.name === "entry").values, TD.ENTRIES);
  assert.deepStrictEqual(prod.factors.find((f) => f.name === "stop").values, TD.STOPS);
  assert.deepStrictEqual(prod.factors.find((f) => f.name === "target").values, TD.TARGETS);
});

test("each trigger: every event found independently is one row, at its close, the trade its way", () => {
  for (const t of TD.TRIGGERS) {
    const ev = independentEvents(t.code), rs = rowsOf(t.code);
    assert.ok(ev.length > 0, `${t.code}: the fixture holds the trigger`);
    assert.strictEqual(rs.length, ev.length, `${t.code}: one row per event`);
    const got = rs.map((r) => `${ms(tab.get(r, "tSig"))}|${tab.get(r, "side")}`).sort(), want = ev.map((e) => `${e.at}|${e.dir}`).sort();
    assert.deepStrictEqual(got, want, t.code);
    for (const r of rs) {
      assert.strictEqual(tab.get(r, "tf"), TF_MS[t.tf] / MIN);
      assert.strictEqual(tab.get(r, "kind"), TD.KIND[t.kind]);
    }
  }
  // the broken level of a CHoCH is the pivot its close crossed
  const e = independentEvents("CHoCH15m")[0], r = rowsOf("CHoCH15m").find((q) => ms(tab.get(q, "tSig")) === e.at);
  assert.strictEqual(price(r, tab.get(r, "brokenT")), e.it.level);
  assert.ok(e.dir * (price(r, tab.get(r, "cCloseT")) - e.it.level) > 0, "the close is beyond the broken level");
});

test("the window holds the trigger's last minute, the bias is the Daily, 4H and 1H swing at their last closed candle", () => {
  const W = E.windowsBetween(FROM - 3 * DAY, TO + 3 * DAY), sw = {};
  for (const tf of ["1d", "4h", "1h"]) sw[tf] = M.swingStructureSeries(BARS[tf], 10);
  const seen = { 1: 0, [-1]: 0, 0: 0 };
  for (let r = 0; r < tab.n; r++) {
    const t = ms(tab.get(r, "tSig")), dir = tab.get(r, "side"), w = W.find((x) => x.open < t && t <= x.close);
    assert.strictEqual(tab.get(r, "w"), w.w);
    assert.strictEqual(ms(tab.get(r, "tWinOpen")), w.open);
    assert.strictEqual(tab.get(r, "day"), (Date.parse(w.day + "T00:00:00Z") - X.EPOCH) / DAY);
    const rel = {};
    for (const [k, tf] of [["1D", "1d"], ["4H", "4h"], ["1H", "1h"]]) {
      const j = lastClosedIdx(BARS[tf], TF_MS[tf], t), b = sw[tf][j].bias;
      rel[k] = b === 0 ? 0 : b * dir;
      assert.strictEqual(tab.get(r, `bias_${k}`), rel[k], `bias ${k} at row ${r}`);
    }
    const v = Object.values(rel), want = v.every((x) => x === 1) ? 1 : v.every((x) => x === -1) ? -1 : 0;
    assert.strictEqual(tab.get(r, "biasRel"), want);
    seen[want]++;
  }
  assert.ok(seen[1] > 0 && seen[-1] > 0 && seen[0] > 0, "rows with, against and mixed");
  // a with row belongs to its window's cell and the cell any, a mixed row to none
  const rw = [...Array(tab.n).keys()].find((r) => tab.get(r, "biasRel") === 1), rm = [...Array(tab.n).keys()].find((r) => tab.get(r, "biasRel") === 0);
  const ids = TD.catalogueIdsOf(tab, rw), cat = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "catalogue.json"), "utf8")).rows.map((x) => x.id));
  assert.strictEqual(ids.length, 2);
  assert.ok(ids[0].startsWith("TD|any|") && ids.every((id) => cat.has(id)), ids.join(" "));
  assert.deepStrictEqual(TD.catalogueIdsOf(tab, rm), []);
});

test("the leg and the entries close, half, fvg, ema and zone", () => {
  const fv = {};
  let checkedFvg = 0, checkedZone = 0, checkedEma = 0;
  for (const t of TD.TRIGGERS) {
    const bars = BARS[t.tf], len = TF_MS[t.tf], ema = M.emaChannelSeries(bars, 14, 8);
    fv[t.tf] = fv[t.tf] || FVG.fvgs(bars, len);
    const sw = t.kind === "swb" ? M.swingStructureSeries(bars, 10) : null;
    for (const e of independentEvents(t.code).slice(0, 12)) {
      const r = rowsOf(t.code).find((q) => ms(tab.get(q, "tSig")) === e.at), dir = e.dir;
      // the leg: from the extreme against the trade (after the broken pivot, or the swing point the flip confirms)
      const a = t.kind === "swb" ? sw.labels.find((l) => l.confirmedAt === e.i).idx : e.it.pivotIdx;
      const part = bars.slice(a, e.i + 1), origin = dir === 1 ? Math.min(...part.map((b) => b.low)) : Math.max(...part.map((b) => b.high));
      const oi = a + part.findIndex((b) => (dir === 1 ? b.low : b.high) === origin), after = bars.slice(oi, e.i + 1);
      const end = dir === 1 ? Math.max(...after.map((b) => b.high)) : Math.min(...after.map((b) => b.low));
      assert.strictEqual(price(r, tab.get(r, "originT")), origin, `${t.code} origin`);
      assert.strictEqual(price(r, tab.get(r, "legEndT")), end, `${t.code} leg end`);
      assert.ok(same(price(r, tab.get(r, "g6aT")), end + dir * 0.236 * Math.abs(end - origin)));
      // close: a market at the next 1m open
      const bc = tab.block(r, "close", "P2"), next = m1.find((b) => b.time >= e.at);
      assert.ok(Number.isNaN(bc.limT));
      if (bc.why === 0) { assert.strictEqual(ms(bc.fill), next.time); assert.strictEqual(price(r, bc.fillT), next.open); }
      // half: the leg's 0.5 on the tick grid
      assert.strictEqual(price(r, tab.block(r, "half", "P3").limT), Math.round((origin + end) / 2 / TICK) * TICK);
      // fvg: the near edge of the nearest FVG of the leg standing at the signal
      const legF = fv[t.tf].filter((z) => z.dir === dir && z.tImpulse >= bars[oi].time && z.tImpulse <= bars[e.i].time && z.knownAt <= e.at && !(z.firstTouchAt != null && z.firstTouchAt <= e.at) && !(z.closedThroughAt != null && z.closedThroughAt <= e.at));
      const bf = tab.block(r, "fvg", "P3");
      assert.strictEqual(tab.get(r, "legFvgs"), legF.length);
      if (!legF.length) assert.strictEqual(bf.why, 21, "no FVG of the leg: its why");
      else { checkedFvg++; assert.strictEqual(price(r, bf.limT), dir === 1 ? Math.max(...legF.map((z) => z.hi)) : Math.min(...legF.map((z) => z.lo))); }
      // ema: the channel's near edge at the trigger candle
      const em = ema[e.i], be = tab.block(r, "ema", "P3");
      assert.strictEqual(price(r, be.limT), Math.round((dir === 1 ? Math.max(em.fast, em.slow) : Math.min(em.fast, em.slow)) / TICK) * TICK);
      assert.strictEqual(tab.get(r, "emaState"), em.state === 0 ? 0 : em.state * dir);
      checkedEma++;
      // zone: the nearest zone standing on the protective side, by a plain walk over every zone
      const close = bars[e.i].close, cand = ctx.zones.list.filter((z) => z.side === -dir && z.born <= e.at && e.at < z.until && (z.touch == null || z.touch >= e.at) && dir * (close - z.near) > 0);
      const bz = tab.block(r, "zone", "P3");
      if (!cand.length) assert.strictEqual(bz.why, 23);
      else { checkedZone++; assert.strictEqual(price(r, bz.limT), dir === 1 ? Math.max(...cand.map((z) => z.near)) : Math.min(...cand.map((z) => z.near))); }
    }
  }
  assert.ok(checkedFvg > 0 && checkedZone > 0 && checkedEma > 0);
});

test("the stops P3, P4, P1h past the last swing point the chart draws, P2 past the 15 minutes before", () => {
  const labels = {};
  for (const tf of ["5m", "15m", "1h"]) labels[tf] = M.swingStructureSeries(BARS[tf], 10).labels;
  const lastSwing = (tf, t, dir) => {
    const j = lastClosedIdx(BARS[tf], TF_MS[tf], t), list = labels[tf].filter((l) => l.confirmedAt <= j && (dir === 1 ? /^(HL|LL|Low)$/ : /^(HH|LH|High)$/).test(l.text));
    return list.length ? list[list.length - 1].price : NaN;
  };
  let n = 0;
  for (let r = 0; r < tab.n; r += 7) {
    const t = ms(tab.get(r, "tSig")), dir = tab.get(r, "side");
    const want = { P3: lastSwing("5m", t, dir) - dir * TICK, P4: lastSwing("15m", t, dir) - dir * TICK, P1h: lastSwing("1h", t, dir) - dir * TICK,
      P2: (dir === 1 ? minLow(t - 15 * MIN, t) : maxHigh(t - 15 * MIN, t)) - dir * TICK };
    for (const st of TD.STOPS) {
      const b = tab.block(r, "close", st);
      if (Number.isNaN(want[st])) { assert.strictEqual(b.why, 9); continue; }
      assert.ok(same(price(r, b.stopT), want[st]), `row ${r} ${st}: ${price(r, b.stopT)} against ${want[st]}`);
      n++;
    }
  }
  assert.ok(n > 100);
});

test("a block with no trade has its why: a limit beyond the close, a stop on the wrong side, a limit not filled in its wait", () => {
  const whys = new Set();
  for (let r = 0; r < tab.n; r++) {
    const close = tab.get(r, "refPrice"), dir = tab.get(r, "side"), tWin = ms(tab.get(r, "tWinClose"));
    for (const b of TD.BLOCKS) {
      const x = tab.block(r, b.en, b.st);
      whys.add(x.why);
      assert.ok(TD.WHY[x.why], `why ${x.why} is named`);
      if (x.why === 6) assert.ok(dir * (price(r, x.limT) - close) >= 0);
      if (x.why === 14 && b.en === "close") assert.ok(dir * (m1.find((q) => q.time >= ms(tab.get(r, "tSig"))).open - price(r, x.stopT)) <= 0, "the market's fill is past the stop");      if (x.why === 7) {
        // never traded through before the window's close plus 60 minutes
        const lim = price(r, x.limT), t = ms(tab.get(r, "tSig")), mins = m1.filter((q) => q.time >= t && q.time < tWin + HOUR);
        assert.ok(mins.every((q) => (dir === 1 ? q.low >= lim : q.high <= lim)), `row ${r} ${b.key}: not filled`);
      }
      if (x.why === 0) assert.ok(x.fill * MIN + X.EPOCH < tWin + HOUR || Number.isNaN(x.limT));
    }
  }
  for (const w of [0, 6, 7, 14, 21]) assert.ok(whys.has(w), `the fixture holds why ${w}`);
  // every block of the table resolves with the one rule of touches.js
  const r = [...Array(tab.n).keys()].find((q) => tab.block(q, "close", "P2").why === 0), res = TD.playOf(tab, r, "close", "P2", "G1");
  assert.strictEqual(res.why, 0);
  assert.strictEqual(TD.playOf(tab, r, "close", "P2", "G3").why, 11, "no box: G3 is not read");
});

test("nothing is read after the trigger candle's close: a build on the candles cut there gives the same row", () => {
  const facts = TD.FACTS.filter((c) => c !== "g3T");
  for (const t of TD.TRIGGERS) {
    const rs = rowsOf(t.code), r = rs[Math.floor(rs.length / 2)], at = ms(tab.get(r, "tSig"));
    const cut = F.cutAt(m1, at), b = TD.build(cut), ct = TD.tableOf(b.rows, b.n, TD.COLS);
    const rc = [...Array(ct.n).keys()].filter((q) => ct.get(q, "trigger") === tab.get(r, "trigger") && ms(ct.get(q, "tSig")) === at);
    assert.strictEqual(rc.length, 1, `${t.code}: the row is in the cut build`);
    for (const c of facts) assert.ok(same(tab.get(r, c), ct.get(rc[0], c)), `${t.code} ${c}: ${tab.get(r, c)} full, ${ct.get(rc[0], c)} cut`);
    for (const blk of TD.BLOCKS) {
      const x = tab.block(r, blk.en, blk.st), y = ct.block(rc[0], blk.en, blk.st);
      assert.ok(same(x.limT, y.limT), `${t.code} ${blk.key} limit`);
      assert.ok(same(x.stopT, y.stopT), `${t.code} ${blk.key} stop`);
      // a reason known at the signal is the same, the play itself needs the minutes after it
      if ([6, 9, 20, 21, 22, 23].includes(x.why)) assert.strictEqual(y.why, x.why);
      else if (y.why !== 13) assert.strictEqual(y.why, x.why, `${t.code} ${blk.key}: a reason known at the signal`);
    }
  }
});
