// The liquidity turn over all liquidity and on the higher timeframe (research/autopsy/09_concepts/02_common/lturn.js parts LTA,
// LTAX, LTH and LTHX, task 3.8, docs/catalogue.json, rules.md 2026-10-31 16:30 points 11 and 12, 2026-11-01 15:40 point 1) and
// their chart levels (02_common/lturn_levels.js), on the seeded walk of tests/concepts-cut.test.js and on hand made candles.
// Every take is checked against a first 1m touch found here independently, every CHoCH against engine/market.js on the
// candles of its timeframe, every row against its catalogue id.
//   node --test cockpit/tests/concepts-lturn-all.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");
const LV = require("../research/autopsy/09_concepts/02_common/lturn_levels.js");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");
const BS = require("../research/autopsy/09_concepts/02_common/build_set.js");
const M = require("../engine/market.js");
const FVG = require("../engine/fvg.js");
const LG = require("../engine/level-ledger.js");
const Fe = require("../engine/features.js");

const MIN = 60000, M15 = 15 * MIN, HOUR = 60 * MIN, H4 = 4 * HOUR, DAY = 24 * HOUR;
const T = (s) => Date.parse(s + ":00Z");
const ms = (m) => X.EPOCH + m * MIN;
const tmin = (t) => (t - X.EPOCH) / MIN;

// the seeded walk of tests/concepts-cut.test.js
function walk(start, end, seed = 20261026) {
  const out = [];
  let s = seed, prev = 100;
  for (let t = start; t < end; t += MIN) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const close = Math.round((prev + ((s / 2147483648) * 2 - 1) * 0.3) * 1000) / 1000;
    out.push({ time: t, open: prev, high: Math.max(prev, close) + 0.01, low: Math.min(prev, close) - 0.01, close, volume: 1 });
    prev = close;
  }
  return out;
}
const m1 = walk(T("2026-03-01T00:00"), T("2026-03-08T00:00")), FROM = T("2026-03-03T00:00"), TO = T("2026-03-04T00:00"), c = { m1 };
for (const [tf, len] of Object.entries(E.TFS)) c[tf] = E.aggregate(m1, len);
const raw = {};
for (const tf of Object.keys(LT.TAB_COLS)) raw[tf] = Fe.table(c, tf);
const EVENTS = E.build(c, { from: FROM, to: TO }).events;
function built(part) {
  const ctx = LT.contextOf({ coin: "BTC", set: "learning", from: FROM, to: TO, c: X.minutesOf(m1), b5: c["5m"], b15: c["15m"], b1h: c["1h"], b4h: c["4h"], b1d: c["1d"], tabs: LT.slimAll(raw), events: EVENTS, tick: 0.001, tfs: LT.PARTS[part].tfs, base: LT.BASE_OF[part] });
  const b = LT.build(ctx);
  return { ctx, tab: LT.tableOf(b.rows, b.n, LT.COLS), counts: b.counts };
}
const P = { LTA: built("LTA"), LTAX: built("LTAX"), LTH: built("LTH"), LTHX: built("LTHX") };
const CAT = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "catalogue.json"), "utf8")).rows.filter((r) => r.kind === "liquidity_turn");
const nameOf = (tab, r) => LT.ALL_LEVELS[tab.get(r, "levelName") - 1];
const firstTouch = (price, high, t0) => { const m = m1.find((b) => b.time >= t0 && (high ? b.high >= price : b.low <= price)); return m ? m.time : null; };
const f32 = (x) => Math.fround(x);

test("the catalogue's LTA and LTH rows are the builder's windows and levels, LT's own levels left out", () => {
  const byWin = new Map();
  for (const r of CAT.filter((x) => x.part === "LTA")) { if (!byWin.has(r.window)) byWin.set(r.window, new Set()); byWin.get(r.window).add(r.level); }
  let pairs = 0;
  for (let w = 1; w <= 10; w++) {
    const mine = LT.ltaLevelsOf(w).map((x) => LT.CATALOGUE_LEVEL_ALL[x]);
    assert.deepStrictEqual(new Set(mine), byWin.get(LT.CATALOGUE_WINDOW_ALL[w]), LT.CATALOGUE_WINDOW_ALL[w]);
    assert.strictEqual(new Set(mine).size, mine.length);
    pairs += mine.length;
  }
  assert.strictEqual(pairs, 454, "3,632 rows: 454 levels in their windows, before or inside, 5m or 15m, short or long");
  // no level of LT in the same window, the others there: New York PM reads the Lunch box in LTA only
  assert.ok(!LT.ltaLevelsOf(3).includes("Asia high") && !LT.ltaLevelsOf(9).includes("PDL") && LT.ltaLevelsOf(9).includes("Lunch high") && LT.ltaLevelsOf(4).includes("Asia high"));
  // the side of each level: a high taken and sold is the turn
  for (const r of CAT.filter((x) => x.part === "LTA" || x.part === "LTH")) {
    const name = LT.ALL_LEVELS.find((x) => LT.CATALOGUE_LEVEL_ALL[x] === r.level);
    assert.ok(name, r.id);
    assert.strictEqual(r.play, (LT.sideOfName(name) === 1) === (r.side === "short") ? "turn" : "twin", r.id);
  }
  assert.deepStrictEqual(new Set(LT.LTH_LEVELS), new Set(CAT.filter((x) => x.part === "LTH").map((x) => x.level)));
  assert.deepStrictEqual(new Set(LT.LTH_LEVELS), new Set(CAT.filter((x) => x.part === "LTHX").map((x) => x.level)));
});

test("every row of LTA, LTAX, LTH and LTHX carries a catalogue id of its own part", () => {
  for (const [part, base] of [["LTA", "LTA"], ["LTAX", "LTA"], ["LTH", "LTH"], ["LTHX", "LTH"]]) {
    const ids = new Set(CAT.filter((x) => x.part === part).map((x) => x.id)), { tab } = P[part], kinds = new Set();
    let choch = 0;
    for (let r = 0; r < tab.n; r++) {
      const id = LT.catalogueIdOf(tab, r, base);
      assert.ok(ids.has(id), `${part}: ${id}`);
      kinds.add(tab.get(r, "levelKind"));
      if (tab.get(r, "rowWhy") === 0) choch++;
    }
    assert.ok(tab.n > 50 && choch > 20, `${part}: ${tab.n} rows, ${choch} with a CHoCH`);
    if (base === "LTA") assert.deepStrictEqual([...kinds].sort(), [1, 2, 3, 4], "boxes, standing levels, chart levels and swing points");
  }
  assert.ok(P.LTA.tab.n === P.LTAX.tab.n && P.LTHX.tab.n === 2 * P.LTH.tab.n, "the twins read the same takes");
});

test("LTA: each take is its level's first 1m touch, a chart level's the first of its code inside the window or the last in the window before", () => {
  const { ctx, tab } = P.LTA;
  const seen = { before: 0, inside: 0, standing: 0, box: 0 };
  for (let r = 0; r < tab.n; r++) {
    const name = nameOf(tab, r), take = ms(tab.get(r, "tTake")), open = ms(tab.get(r, "tWinOpen")), close = ms(tab.get(r, "tWinClose")), w = tab.get(r, "w");
    const high = tab.get(r, "levelSide") === 1, price = tab.get(r, "levelPrice"), rel = tab.get(r, "takeRel");
    assert.ok(take < close, "taken before the window closes");
    assert.strictEqual(rel, take < open ? 1 : 2);
    const day = new Date(X.EPOCH + tab.get(r, "day") * DAY).toISOString().slice(0, 10);
    // the waits: the next window on the clock and the one after it
    assert.strictEqual(ms(tab.get(r, "tNextOpen")), ctx.windows.get(LT.clockStep(w, day, 1)).open);
    assert.strictEqual(ms(tab.get(r, "tFollowOpen")), ctx.windows.get(LT.clockStep(w, day, 2)).open);
    assert.ok(!LT.inLT(w, name), `${name} in window ${w} is LT's`);
    if (LV.CODES.includes(name)) {
      const lv = ctx.chart.find((x) => x.name === name && x.touch === take && f32(x.price) === price);
      assert.ok(lv, `${name} at ${new Date(take).toISOString()}`);
      assert.strictEqual(firstTouch(lv.price, high, lv.born), take, `${name}: the first 1m touch from its birth`);
      const same = ctx.chart.filter((x) => x.name === name && x.touch != null && x !== lv);
      if (rel === 2) { assert.ok(!same.some((x) => x.touch >= open && x.touch < take), `${name}: the first take inside`); seen.inside++; }
      else {
        const pv = ctx.windows.get(LT.clockStep(w, day, -1));
        assert.ok(take >= pv.open, `${name}: taken in the window before`);
        assert.ok(!same.some((x) => x.touch > take && x.touch < open), `${name}: the last take before`);
        seen.before++;
      }
    } else {
      const lv = ctx.levels.find((x) => x.name === name && x.touch === take);
      assert.ok(lv && firstTouch(lv.price, high, lv.born) === take, name);
      if (LT.STANDING.includes(name)) { assert.ok(lv.born <= open && lv.expire > open, `${name}: standing at the window's open`); seen.standing++; }
      else { assert.strictEqual(lv.ownerDay, w === 1 ? new Date(Date.parse(day) - DAY).toISOString().slice(0, 10) : day); seen.box++; }
    }
  }
  assert.ok(seen.before > 5 && seen.inside > 5 && seen.standing > 0 && seen.box > 0, JSON.stringify(seen));
});

// the first closed internal CHoCH in direction dir whose close is after `after` and at or before `until`, independently
function chochOf(bars, len, dir, after, until) {
  const it = M.internalStructureSeries(bars, 1);
  for (let i = 0; i < bars.length; i++) {
    const close = bars[i].time + len;
    if (close <= after || close > until) continue;
    if (it[i].event && it[i].isChoch && it[i].dir === dir) return { i, close, bar: bars[i], level: it[i].level };
  }
  return null;
}

test("LTH and LTHX: every take of the 20 levels at any hour, the turn awaited 24 hours, the 1H, 1m and 4H CHoCH found independently", () => {
  const bars = { 1: m1, 60: c["1h"], 240: c["4h"] }, len = { 1: MIN, 60: HOUR, 240: H4 };
  const want = P.LTH.ctx.chart.filter((x) => x.touch != null && x.touch >= FROM && x.touch < TO).length + P.LTH.ctx.levels.filter((x) => /^P4H[HL]$/.test(x.name) && x.touch != null && x.touch >= FROM && x.touch < TO).length;
  assert.strictEqual(P.LTH.counts.takes, want, "one row set per take");
  for (const part of ["LTH", "LTHX"]) {
    const { tab } = P[part];
    let found = 0;
    for (let r = 0; r < tab.n; r++) {
      const tf = tab.get(r, "chochTf"), dir = tab.get(r, "side"), take = ms(tab.get(r, "tTake"));
      assert.strictEqual(tab.get(r, "w"), 0);
      assert.ok(LT.LTH_LEVELS.includes(nameOf(tab, r)));
      assert.strictEqual(ms(tab.get(r, "tWinOpen")), take);
      assert.strictEqual(ms(tab.get(r, "tNextOpen")), take + DAY);
      assert.strictEqual(ms(tab.get(r, "tFollowOpen")), take + 2 * DAY);
      assert.ok((part === "LTH" ? [60] : [1, 240]).includes(tf), `${part}: ${tf}m`);
      const ch = chochOf(bars[tf], len[tf], dir, take, take + DAY);
      if (tab.get(r, "rowWhy") !== 0) { assert.strictEqual(ch, null, `${part} row ${r}: a CHoCH found, none stored`); continue; }
      assert.ok(ch, `${part} row ${r}: a CHoCH stored, none found`);
      assert.strictEqual(tab.get(r, "tChoch"), tmin(ch.close));
      assert.ok(Math.abs(tab.get(r, "levelPrice") + tab.get(r, "brokenT") * 0.001 - ch.level) < 1e-3, `${part} row ${r}: the level the CHoCH broke`);
      found++;
    }
    assert.ok(found > 20, `${part}: ${found} rows with a CHoCH`);
  }
});

test("LTH: the 1H candles of the CHoCH are rebuilt where a bad print was cut", () => {
  const t0 = T("2026-03-02T00:00"), rows = [];
  for (let k = 0; k < 3 * 60; k++) rows.push({ time: t0 + k * MIN, open: 100, high: 100.5, low: 99.5, close: 100, volume: 1 });
  rows[70] = Object.assign({}, rows[70], { high: 130 }); // a wick 30 percent above both neighbours
  const b1h = E.aggregate(rows, HOUR);
  assert.strictEqual(b1h[1].high, 130);
  const ctx = { c: X.minutesOf(rows), b5: E.aggregate(rows, 5 * MIN), b15: E.aggregate(rows, M15), b1h, tfs: LT.LTH_TFS };
  X.cleanContext(ctx);
  assert.strictEqual(LT.chochBars(ctx, "1h")[1].high, 100.5);
});

test("the chart levels: a swing point lives until the next one of its side, the previous hour one hour, an FVG's near edge", () => {
  const { ctx } = P.LTA, H = P.LTH.ctx;
  for (const tf of LV.KINDS.SW) for (const sfx of ["high", "low"]) {
    const list = ctx.chart.filter((x) => x.name === `SW${tf}_${sfx}`);
    for (let q = 0; q + 1 < list.length; q++) assert.strictEqual(list[q].expire, list[q + 1].born, `SW${tf}_${sfx}`);
    for (const x of list) if (x.touch != null) assert.ok(x.touch < x.expire && x.touch === firstTouch(x.price, sfx === "high", x.born));
  }
  const p1 = H.chart.filter((x) => x.name === "P1HH");
  assert.ok(p1.length > 24 && p1.every((x) => x.expire === x.born + HOUR && x.price === c["1h"].find((b) => b.time + HOUR === x.born).high));
  // the FVG above price is the bottom of a bearish gap the chart draws, born at its third candle's close
  const gaps = FVG.fvgs(c["15m"], M15, { strongMult: 1.3, lookback: 20, minGapPct: 0.001 });
  const above = ctx.chart.filter((x) => x.name === "FVG15m_above");
  assert.ok(above.length > 3 && above.every((x) => gaps.some((z) => z.dir === -1 && z.lo === x.price && z.knownAt === x.born)));
  assert.ok(ctx.chart.filter((x) => x.name === "FVG15m_below").every((x) => gaps.some((z) => z.dir === 1 && z.hi === x.price && z.knownAt === x.born)));
});

// a Liquidity Swings level the pine draws only once a candle traded in its zone, 15 candles after the pivot: a wick that reached
// it before the pine drew it used it, so it is never taken, not even by a later wick
test("the chart levels: a Liquidity Swings level reached before the pine drew it is never taken", () => {
  const t0 = T("2026-03-02T00:00"), spec = [];
  for (let i = 0; i < 80; i++) spec.push([100, 100.6, 99.4, i % 2 ? 100.2 : 99.8]);
  spec.push([100, 105, 100, 101]); // 80: the pivot high, its zone 101 to 105
  spec.push([101, 103, 100, 101]); // 81: trades in the zone, counted at candle 95
  for (let i = 82; i < 95; i++) spec.push([101, 102, 100, 101]);
  spec.push([101, 105.5, 100, 102]); // 95: a wick through 105, the close under it
  for (let i = 96; i < 100; i++) spec.push([101, 102, 100, 101]);
  spec.push([101, 105.2, 100, 104]); // 100: a later wick
  for (let i = 101; i < 120; i++) spec.push([101, 102, 100, 101]);
  const mins = [];
  spec.forEach(([o, h, l, cl], i) => {
    for (let k = 0; k < 15; k++) {
      const p = k < 3 ? o : k === 3 ? h : k < 8 ? o : k === 8 ? l : k < 14 ? o : cl, prev = mins.length ? mins[mins.length - 1].close : o;
      mins.push({ time: t0 + i * M15 + k * MIN, open: prev, high: Math.max(prev, p), low: Math.min(prev, p), close: p });
    }
  });
  const b15 = E.aggregate(mins, M15), b5 = E.aggregate(mins, 5 * MIN);
  assert.deepStrictEqual([b15[80].high, b15[95].high, b15[95].close], [105, 105.5, 102]);
  const minutes = (a, z) => mins.filter((m) => m.time >= a && m.time < z);
  const lv = LV.instancesOf({ bars: { "15m": b15 }, b5, minutes, codes: new Set(["LS15m_above"]) }).find((x) => x.price === 105);
  assert.ok(lv, "the pine draws the level");
  assert.strictEqual(lv.born, b15[95].time + M15, "drawn from candle 95's close");
  assert.strictEqual(lv.confirmed, b15[94].time + M15, "the pivot confirmed one candle before");
  assert.strictEqual(LG.ledger(b5, minutes).touch(105, true, lv.born), b15[100].time + 3 * MIN, "the later wick, read from the birth alone");
  assert.strictEqual(lv.touch, null, "reached in candle 95 before the pine drew it: never taken");
});

test("the ledger reads an S/R channel's edge: the side price is on when the pine draws it, or the side it leaves to", () => {
  const ms15 = M15, bars = [], calls = [];
  for (let i = 0; i < 10; i++) bars.push({ time: i * ms15, open: 11, high: 11.5, low: 10.5, close: 11 });
  const ch = { lo: 10, hi: 12 }, chansAt = (j) => (j >= 3 ? [ch] : []), touch = (tf, p, h, born) => { calls.push([p, h, born]); return born + 7; };
  // drawn around the close: no edge until price leaves it
  assert.strictEqual(LG.channelTake(ch, 5, bars, ms15, chansAt, touch, "15m", null), null);
  assert.strictEqual(LG.channelTouch(ch, 5, bars, ms15, chansAt, touch, "15m", null), null);
  // price leaves above at candle 6: the top is the edge below price, reached by a low, counted from candle 6's close
  bars[6] = { time: 6 * ms15, open: 12.5, high: 13, low: 12.4, close: 12.8 };
  assert.deepStrictEqual(LG.channelTake(ch, 5, bars, ms15, chansAt, touch, "15m", null), { t: 7 * ms15 + 7, price: 12, high: false, born: 7 * ms15 });
  assert.strictEqual(LG.channelTouch(ch, 5, bars, ms15, chansAt, touch, "15m", null), 7 * ms15 + 7);
  // drawn first (candle 3) with the close under it: the bottom is the edge above price, from candle 3's close
  bars[3] = { time: 3 * ms15, open: 9.5, high: 9.8, low: 9.2, close: 9.6 };
  assert.deepStrictEqual(LG.channelTake(ch, 5, bars, ms15, chansAt, touch, "15m", null), { t: 4 * ms15 + 7, price: 10, high: true, born: 4 * ms15 });
});

test("the parts of task 3.8 are built alone, each lturn.js --part=<name> to its own table", () => {
  for (const [part, prefix, tfs] of [["LTA", "lturna", ["5m", "15m"]], ["LTAX", "lturnax", ["1m", "4h"]], ["LTH", "lturnh", ["1h"]], ["LTHX", "lturnhx", ["1m", "4h"]]]) {
    const steps = BS.partStepsOf(part, "discovery", "SOL");
    assert.strictEqual(steps.length, 1);
    assert.strictEqual(steps[0][0], `lturn ${part}`);
    assert.deepStrictEqual(steps[0][1].slice(1), ["discovery", "SOL", `--part=${part}`]);
    assert.strictEqual(steps[0][2], `concepts/discovery/${prefix}-SOL.json`);
    assert.deepStrictEqual(LT.argsOf(["discovery", "SOL", `--part=${part}`]), { set: "discovery", coin: "SOL", part, tfs, prefix });
  }
  assert.strictEqual(LT.argsOf(["discovery", "SOL", "--part=LTQ"]).part, null);
  assert.strictEqual(new Set(Object.values(LT.PARTS).map((p) => p.prefix)).size, 6, "no two parts share a table");
});

test("a table is read piece by piece, so a table over 2 GiB (LTA and LTAX) reads whole", () => {
  const dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "lturn-f32-")), file = path.join(dir, "t.f32");
  const want = Float32Array.from({ length: 1001 }, (_, i) => i * 0.5 - 7);
  fs.writeFileSync(file, Buffer.from(want.buffer));
  try {
    // pieces of 12 bytes, of 4 bytes and of a size that splits a float: the same numbers each time
    for (const piece of [12, 4, 6, 1 << 30]) assert.deepStrictEqual(LT.readF32(file, piece), want);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
