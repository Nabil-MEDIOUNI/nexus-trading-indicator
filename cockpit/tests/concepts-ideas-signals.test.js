// The trader's ideas on top down and the chain (research/autopsy/09_concepts/02_common/ideas.js parts topdown and htfchain,
// rules.md 2026-11-04 03:54), on the candles of tests/concepts-topdown-fixture.js (seed 52) and the events built from them.
// Each row's states read at its signal (the trigger candle close, the CHoCH close) are the same when every candle, level and
// touch after the signal is cut away, and I07 is read per block from the block's own entry and stop.
//   node --test cockpit/tests/concepts-ideas-signals.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const F = require("./concepts-topdown-fixture.js");
const I = require("../research/autopsy/09_concepts/02_common/ideas.js");
const TD = require("../research/autopsy/09_concepts/02_common/topdown.js");
const HC = require("../research/autopsy/09_concepts/02_common/htfchain.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");
const K = require("../engine/killzone-setups.js");

const { MIN, HOUR, DAY, TICK, FROM, TO } = F;
const M5 = 5 * MIN, M15 = 15 * MIN, H4 = 4 * HOUR;
const NOZONES = { FVG: [], SR: [] };
const TRIGGERS = ["CHoCH5m", "CHoCH15m", "SWB1h", "CHoCH1m"];
const ms = (m) => X.EPOCH + m * MIN;
const same = (a, b) => Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b));
const m1 = F.minutes(52);
const agg = {};
agg.m1 = m1;
for (const [tf, len] of Object.entries(E.TFS)) agg[tf] = E.aggregate(m1, len);
const { events } = E.build(agg, { from: FROM, to: TO });

// the ideas' context from the minutes before cut (all of them when cut is null): every timeframe aggregated from them, the
// levels born by the cut with their touches before it, BTC's 15m turns and a master row (the swings the last three closed 5m
// candles' directions) read on these candles (the coin stands in for BTC),
// the perpetual 0.06 percent over spot on every minute kept
function ideasOf(cut, levels) {
  const m = cut == null ? m1 : m1.filter((b) => b.time < cut), ag = (len) => E.aggregate(m, len);
  const b5 = ag(M5), b15 = ag(M15), struct = {};
  for (const [tf, len] of Object.entries(TD.TF_MS)) struct[tf] = { bars: tf === "1m" ? LT.minuteBars(X.minutesOf(m)) : ag(len), ms: len };
  const lv = levels.filter((l) => cut == null || l.born <= cut).map((l) => Object.assign({}, l, { touch: cut != null && l.touch != null && l.touch >= cut ? null : l.touch }));
  const spot = new Map(m.map((b) => [b.time, b.close]));
  return I.prepareIdeas({ coin: "SOL", isBtc: false, tick: TICK, c: X.minutesOf(m), b5, b15, b4h: ag(H4), b1d: ag(DAY), asia: K.sessionBoxes(b5).filter((b) => b.key === "Asia").sort((a, b) => a.end - b.end),
    levels: lv, chart: [], windows: new Map(E.windowsBetween(FROM - 3 * DAY, TO + 3 * DAY).map((w) => [`${w.w}|${w.day}`, w])), struct, ref: null, others: null,
    btc: { row: (T) => { const k = X.lastRow({ n: b5.length, time: (j) => b5[j].time }, M5, T), sg = (j) => Math.sign(b5[j].close - b5[j].open); return k < 2 ? null : { closed: b5[k].time + M5, d: sg(k), h4: sg(k - 1), h1: sg(k - 2) }; }, s15: I.chochIndex(b15.filter((b) => cut == null || b.time + M15 <= cut), M15) }, perp: (t) => (spot.has(t) ? spot.get(t) * 1.0006 : NaN) });
}
// the nearest level standing and untaken at T beyond price the trade's way, found by hand (NaN none)
function nearestByHand(levels, T, dir, price) {
  let best = NaN;
  for (const l of levels) {
    if (!(l.born <= T && T < l.expire) || (l.touch != null && l.touch < T) || !(dir * (l.price - price) > 0)) continue;
    if (Number.isNaN(best) || dir * (l.price - best) < 0) best = l.price;
  }
  return best;
}
// the view of one row of a table as a table of one row
const viewOf = (t, r) => ({ n: 1, get: (_, name) => t.get(r, name), block: (_, ...a) => t.block(r, ...a) });

const tdCtx = F.contextFrom(m1, { events, zoneTfs: NOZONES, triggers: TRIGGERS });
const tdBuilt = TD.build(tdCtx), td = TD.tableOf(tdBuilt.rows, tdBuilt.n, TD.COLS);
const levels = tdCtx.levels;
const fullIx = ideasOf(null, levels);
const tdOut = I.buildSignals(fullIx, td, "topdown"), tdIdeas = I.tableOf(tdOut.rows, tdOut.n, tdOut.cols);
const hcCtx = F.contextFrom(m1, { events, zoneTfs: NOZONES });
const hcBuilt = HC.build(hcCtx), hc = HC.tableOf(hcBuilt.rows, hcBuilt.n, HC.COLS);
const hcOut = I.buildSignals(ideasOf(null, hcCtx.levels), hc, "htfchain"), hcIdeas = I.tableOf(hcOut.rows, hcOut.n, hcOut.cols);

test("the columns: the catalogue's 14 factors on top down and 12 on the chain, I07 one column per entry", () => {
  const cat = require("../../docs/catalogue.json").codes.ideas, on = (k) => cat.filter((x) => x.applies.includes(k)).map((x) => x.code);
  assert.deepStrictEqual(I.TD_CODES.concat(["I07"]).sort(), on("top_down").sort());
  assert.deepStrictEqual(I.HC_CODES.concat(["I07"]).sort(), on("htf_chain").sort());
  assert.deepStrictEqual(I.TD_COLS.slice(I.TD_CODES.length), TD.ENTRIES.map((en) => `i07T_${en}`));
  assert.deepStrictEqual(I.HC_COLS.slice(I.HC_CODES.length), HC.ENTRIES.map((en) => `i07T_${en}`));
  assert.deepStrictEqual(I.argsOf(["discovery", "SOL", "--part=topdown"]), { set: "discovery", coin: "SOL", part: "topdown", prefix: "topdown" });
  assert.deepStrictEqual(I.argsOf(["discovery", "SOL", "--part=htfchain"]), { set: "discovery", coin: "SOL", part: "htfchain", prefix: "htfchain" });
});

test("top down: every row read at its trigger candle close, the trigger's own candle and the leg of topdown.js", () => {
  assert.strictEqual(tdOut.n, td.n);
  assert.ok(td.n > 100);
  let body = 0, fvg = 0, perp = 0;
  for (let r = 0; r < td.n; r++) {
    const T = ms(td.get(r, "tSig")), tf = TD.TRIGGERS[td.get(r, "trigger") - 1].tf, S = fullIx.struct[tf];
    assert.strictEqual(tdIdeas.get(r, "I09c"), I.i09c(T));
    for (const f of I.TD_CODES) { const v = tdIdeas.get(r, f); assert.ok(Number.isInteger(v) && v >= 0 && v <= I.STATES[f].length, `row ${r} ${f} ${v}`); }
    // I06a: the candle closing at the signal on the trigger's timeframe, its body over that timeframe's 14 ATR
    const k = S.bars.findIndex((b) => b.time + S.ms === T), atr = I.atrSeries(S.bars);
    assert.strictEqual(tdIdeas.get(r, "I06a"), k >= 0 ? I.i06a(S.bars, atr, k) : 0);
    if (tdIdeas.get(r, "I06a") > 0) body++;
    if (tdIdeas.get(r, "I06b") > 0) fvg++;
    if (tdIdeas.get(r, "I11") === I.code("I11", "above")) perp++;
    assert.ok(tdIdeas.get(r, "I03a") > 0, `row ${r} reads BTC's row`);
  }
  assert.ok(body > td.n / 2 && fvg > td.n / 2 && perp > td.n / 2, `${body} bodies, ${fvg} FVG readings, ${perp} premiums of ${td.n}`);
  // I06b reads the leg's origin: a row with no leg is unknown
  for (let r = 0; r < td.n; r++) if (Number.isNaN(td.get(r, "tOrigin"))) assert.strictEqual(tdIdeas.get(r, "I06b"), 0);
});

test("top down: each row the same from the candles, levels and touches cut at its signal", () => {
  let checked = 0;
  for (const code of TRIGGERS) {
    const k = TD.TRIGGERS.findIndex((t) => t.code === code) + 1, rs = [...Array(td.n).keys()].filter((r) => td.get(r, "trigger") === k);
    for (const r of [rs[1], rs[Math.floor(rs.length / 2)], rs[rs.length - 2]]) {
      const T = ms(td.get(r, "tSig")), cut = I.buildSignals(ideasOf(T, levels), viewOf(td, r), "topdown");
      for (const col of I.TD_COLS) assert.ok(same(tdIdeas.get(r, col), cut.rows[I.TD_COLS.indexOf(col)]), `${code} row ${r} ${col}: ${tdIdeas.get(r, col)} cut ${cut.rows[I.TD_COLS.indexOf(col)]}`);
      checked++;
    }
  }
  assert.strictEqual(checked, 12);
  // the probe: a cut four minutes early changes a reading, so the comparison sees a cut
  const r = [...Array(td.n).keys()].find((q) => tdIdeas.get(q, "I11") > 0), T = ms(td.get(r, "tSig"));
  assert.strictEqual(I.buildSignals(ideasOf(T - 4 * MIN, levels), viewOf(td, r), "topdown").rows[I.TD_COLS.indexOf("I11")], 0);
});

test("top down: I07 per block, from the block's own entry and stop, the level found by hand", () => {
  let checked = 0, differ = 0;
  for (let r = 0; r < td.n; r++) {
    const T = ms(td.get(r, "tSig")), dir = td.get(r, "side"), L = td.get(r, "refPrice");
    for (const en of TD.ENTRIES) {
      const codes = new Set();
      for (const st of TD.STOPS) {
        const b = td.block(r, en, st), got = I.topdownCell(tdIdeas, td, r, en, st).I07;
        if (b.why) { assert.strictEqual(got, 0); continue; }
        const entryT = en === "close" ? td.get(r, "cCloseT") : b.limT, lv = nearestByHand(levels, T, dir, L + entryT * TICK);
        assert.ok(same(tdIdeas.get(r, `i07T_${en}`), Number.isNaN(lv) ? NaN : Math.fround((lv - L) / TICK)), `row ${r} ${en}: the level`);
        assert.strictEqual(got, I.i07Code(Number.isNaN(lv) ? NaN : (lv - L) / TICK, entryT, b.stopT, dir), `row ${r} ${en} ${st}`);
        codes.add(got);
        checked++;
      }
      if (codes.size > 1) differ++;
    }
  }
  assert.ok(checked > 200, `${checked} blocks`);
  assert.ok(differ > 0, "the stop changes the code on some entry");
});

test("the chain: read at the CHoCH close, a row with no CHoCH all unknown, the same from the data cut there", () => {
  assert.strictEqual(hcOut.n, hc.n);
  assert.deepStrictEqual(hcOut.cols, I.HC_COLS);
  const ok = [...Array(hc.n).keys()].filter((r) => hc.get(r, "rowWhy") === 0);
  assert.ok(ok.length >= 5 && ok.length < hc.n, `${ok.length} rows with a CHoCH of ${hc.n}`);
  for (let r = 0; r < hc.n; r++) {
    if (hc.get(r, "rowWhy") !== 0) { for (const col of I.HC_COLS) assert.ok(same(hcIdeas.get(r, col), I.HC_CODES.includes(col) ? 0 : NaN), `row ${r} ${col}`); continue; }
    assert.strictEqual(hcIdeas.get(r, "I09c"), I.i09c(ms(hc.get(r, "tChoch"))));
    assert.ok(hcIdeas.get(r, "I04") > 0 && hcIdeas.get(r, "I11") > 0, `row ${r} reads its opens and the premium`);
  }
  for (const r of [ok[0], ok[Math.floor(ok.length / 2)], ok[ok.length - 1]]) {
    const T = ms(hc.get(r, "tChoch")), cut = I.buildSignals(ideasOf(T, hcCtx.levels), viewOf(hc, r), "htfchain");
    for (const col of I.HC_COLS) assert.ok(same(hcIdeas.get(r, col), cut.rows[I.HC_COLS.indexOf(col)]), `row ${r} ${col}: ${hcIdeas.get(r, col)} cut ${cut.rows[I.HC_COLS.indexOf(col)]}`);
  }
});

test("the chain: I07 per entry from the block's limit and the stop at the leg's origin", () => {
  let checked = 0;
  for (let r = 0; r < hc.n; r++) {
    const T = ms(hc.get(r, "tChoch")), dir = hc.get(r, "side"), L = hc.get(r, "refPrice");
    for (const en of HC.ENTRIES) {
      const b = hc.block(r, en), got = I.chainCell(hcIdeas, hc, r, en).I07;
      if (b.why) { assert.strictEqual(got, 0); continue; }
      const lv = nearestByHand(hcCtx.levels, T, dir, L + b.limT * TICK);
      assert.strictEqual(got, I.i07Code(Number.isNaN(lv) ? NaN : (lv - L) / TICK, b.limT, b.stopT, dir), `row ${r} ${en}`);
      checked++;
    }
  }
  assert.ok(checked >= 3, `${checked} blocks`);
});
