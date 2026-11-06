// The liquidity turn's table (research/autopsy/09_concepts/02_common/lturn.js) on hand made 1m candles, January 2024, New York
// on UTC minus 5. Three days, each built for one case:
//   10 Jan  the Asia high 1010 taken in the Gap before London and touched again inside London (one take only), the 15m CHoCH
//           down inside London, the come back to E1 fills, the stop is hit (a loss), a second CHoCH down before New York AM
//           opens gives the T2 trade with its stop past the new extreme
//   11 Jan  the Asia high 1009 taken inside London, the 15m CHoCH down only after London closed, price never comes back to E1
//           before New York AM opens (W1: not filled, how far it ran) and comes back before New York PM opens (W2: a trade)
//   12 Jan  the Asia high 1008 taken inside London, price climbs on to New York AM: no CHoCH, the row says why
// Every CHoCH is found here independently with engine/market.js on the 15m candles, the events come from events.js and the
// master tables from engine/features.js table on the same candles. The bias is cut tested: every candle after the CHoCH close
// removed, no stored value changes.
//   node --test cockpit/tests/concepts-lturn.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");
const M = require("../engine/market.js");
const Fe = require("../engine/features.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR, TICK = 0.5;
const T = (s) => Date.parse(s + ":00Z");
const tmin = (t) => (t - X.EPOCH) / MIN;
const ms = (m) => X.EPOCH + m * MIN;
const FROM = T("2024-01-10T00:00"), TO = T("2024-01-13T00:00");

// ---- the candles: a path through key points, a 1m candle each minute from the last close to the path's price on a 0.5 grid
const KEYS = [
  ["2024-01-08T00:00", 1000], ["2024-01-08T06:00", 1040], ["2024-01-08T12:00", 980], ["2024-01-08T18:00", 1030], ["2024-01-09T00:00", 990],
  ["2024-01-09T06:00", 1040], ["2024-01-09T12:00", 985], ["2024-01-09T18:00", 1020],
  // 10 Jan: Asia 01:00 to 05:00 (high 1010), the take at about 05:46, a second touch at about 07:36, the CHoCH near 09:00
  ["2024-01-10T01:00", 1003], ["2024-01-10T02:00", 1010], ["2024-01-10T03:00", 995], ["2024-01-10T04:00", 1006], ["2024-01-10T05:00", 1002],
  ["2024-01-10T05:30", 1004], ["2024-01-10T06:00", 1015], ["2024-01-10T06:30", 1006], ["2024-01-10T07:00", 1008], ["2024-01-10T07:30", 1018],
  ["2024-01-10T08:00", 1012], ["2024-01-10T08:30", 1020], ["2024-01-10T09:00", 1004], ["2024-01-10T09:30", 1015], ["2024-01-10T10:00", 1025],
  ["2024-01-10T10:30", 1019], ["2024-01-10T11:00", 1026], ["2024-01-10T12:00", 1005], ["2024-01-10T13:00", 1008],
  // 11 Jan: Asia high 1009, the take inside London at about 07:22, the CHoCH after London's close, the come back at about 15:25
  ["2024-01-11T01:00", 1003], ["2024-01-11T02:00", 1009], ["2024-01-11T03:00", 1000], ["2024-01-11T04:00", 1006], ["2024-01-11T05:00", 1004],
  ["2024-01-11T07:00", 1005], ["2024-01-11T07:45", 1013], ["2024-01-11T08:15", 1009], ["2024-01-11T09:00", 1017], ["2024-01-11T09:30", 1014],
  ["2024-01-11T10:15", 1022], ["2024-01-11T11:00", 1006], ["2024-01-11T14:00", 1010], ["2024-01-11T16:00", 1016], ["2024-01-11T18:00", 995],
  // 12 Jan: Asia high 1008, the take inside London at about 08:55, a climb to 16:00 with no CHoCH down
  ["2024-01-12T01:00", 1000], ["2024-01-12T02:00", 1008], ["2024-01-12T03:00", 996], ["2024-01-12T05:00", 1000], ["2024-01-12T07:00", 1002],
  ["2024-01-12T16:00", 1030], ["2024-01-13T06:00", 1030],
];
function fixture() {
  const rows = [];
  let prev = KEYS[0][1];
  for (let k = 0; k + 1 < KEYS.length; k++) {
    const t0 = T(KEYS[k][0]), t1 = T(KEYS[k + 1][0]), p0 = KEYS[k][1], p1 = KEYS[k + 1][1];
    for (let t = t0; t < t1; t += MIN) {
      const p = Math.round((p0 + ((p1 - p0) * (t + MIN - t0)) / (t1 - t0)) / TICK) * TICK;
      rows.push({ time: t, open: prev, high: Math.max(prev, p), low: Math.min(prev, p), close: p, volume: 1 });
      prev = p;
    }
  }
  return rows;
}

// the table built from 1m candles as the run builds it: events.js events, features.js master tables, the 5m and 15m candles
// tfs: the CHoCH timeframes built (lturn.js CHOCH_TFS for the part LT when left out, LTX_TFS for the part LTX)
function builtFrom(m1, tfs) {
  const c = { m1 };
  for (const [tf, len] of Object.entries(E.TFS)) c[tf] = E.aggregate(m1, len);
  const { events } = E.build(c, { from: FROM, to: TO });
  const byTf = { "5m": c["5m"], "15m": c["15m"], "1h": c["1h"], "4h": c["4h"], "1d": c["1d"], "1w": c["1w"] }, raw = {};
  for (const tf of Object.keys(LT.TAB_COLS)) raw[tf] = Fe.table(byTf, tf);
  const ctx = LT.contextOf({ coin: "BTC", set: "learning", from: FROM, to: TO, c: X.minutesOf(m1), b5: c["5m"], b15: c["15m"], b4h: c["4h"], tabs: LT.slimAll(raw), events, tick: TICK, tfs });
  const { rows, n } = LT.build(ctx);
  return { ctx, tab: LT.tableOf(rows, n, LT.COLS), raw, c, events };
}
const DAY_OF = (s) => (Date.parse(s + "T00:00:00Z") - X.EPOCH) / DAY;
function find(tab, q) {
  const out = [];
  for (let r = 0; r < tab.n; r++) {
    if (tab.get(r, "day") !== DAY_OF(q.day) || tab.get(r, "w") !== q.w || tab.get(r, "levelName") !== LT.LEVELS.indexOf(q.level) + 1) continue;
    if (tab.get(r, "play") !== (q.play === "turn" ? 1 : 2) || tab.get(r, "chochTf") !== q.tf) continue;
    out.push(r);
  }
  return out;
}
const one = (tab, q) => { const rs = find(tab, q); assert.strictEqual(rs.length, 1, `one row for ${JSON.stringify(q)}`); return rs[0]; };
const price = (tab, r, T) => tab.get(r, "levelPrice") + T * TICK;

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
const maxHigh = (m1, a, z) => Math.max(...m1.filter((b) => b.time >= a && b.time < z).map((b) => b.high));
const minLow = (m1, a, z) => Math.min(...m1.filter((b) => b.time >= a && b.time < z).map((b) => b.low));
const firstTouch = (m1, price, a) => m1.find((b) => b.time >= a && b.high >= price).time;

const B = builtFrom(fixture());

test("the catalogue's LT rows are the builder's windows and levels", () => {
  const cat = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "catalogue.json"), "utf8"));
  const rows = cat.rows.filter((r) => r.kind === "liquidity_turn" && r.part === "LT"), byCode = Object.fromEntries(Object.entries(LT.CATALOGUE_LEVEL).map(([k, v]) => [v, k]));
  const wCode = Object.fromEntries(Object.entries(LT.CATALOGUE_WINDOW).map(([k, v]) => [v, +k]));
  assert.strictEqual(rows.length, 248);
  const missing = [];
  for (const r of rows) {
    const w = wCode[r.window], name = byCode[r.level];
    assert.ok(w != null && name, `${r.id}: a window and a level the builder names`);
    assert.ok(LT.CHOCH_TFS.includes(r.choch), r.id);
    const box = name.split(" ")[0];
    const reads = name.startsWith("Any") ? w !== 0 : name === "PDH" || name === "PDL" || LT.READS[w].includes(box);
    if (!reads) missing.push(r.id);
    // the side: a high taken and sold is the turn, bought the twin
    const high = name.endsWith("high") || name === "PDH" || name === "AnyH";
    assert.strictEqual(r.play, (high ? r.side === "short" : r.side === "long") ? "turn" : "twin", r.id);
  }
  // AnyH and AnyL at any hour are left out (the take of several at once needs a window), nothing else
  assert.deepStrictEqual([...new Set(missing.map((id) => id.split("|").slice(1, 3).join("|")))].sort(), ["any|AnyH", "any|AnyL"]);
});

test("10 Jan: a take before London, a later touch is no second take, the 15m CHoCH inside London", () => {
  const { tab, c } = B, m1 = c.m1;
  const asiaHigh = maxHigh(m1, T("2024-01-10T01:00"), T("2024-01-10T05:00"));
  assert.strictEqual(asiaHigh, 1010);
  const take = firstTouch(m1, 1010, T("2024-01-10T05:00"));
  assert.ok(take < T("2024-01-10T07:00"), "the fixture's take is before London");
  // price goes back under the level and touches it again inside London
  assert.ok(minLow(m1, take, T("2024-01-10T07:00")) < 1010 && m1.some((b) => b.time >= T("2024-01-10T07:00") && b.time < T("2024-01-10T08:00") && b.high >= 1010 && b.low < 1010));
  const r = one(tab, { day: "2024-01-10", w: 3, level: "Asia high", play: "turn", tf: 15 });
  assert.strictEqual(tab.get(r, "tTake"), tmin(take), "the take is the first touch");
  assert.strictEqual(tab.get(r, "takeRel"), 1, "before the window");
  assert.strictEqual(tab.get(r, "side"), -1);
  const ch = chochOf(c["15m"], M15, -1, T("2024-01-10T07:00"), T("2024-01-10T14:30"));
  assert.ok(ch && ch.close <= T("2024-01-10T10:00"), "the fixture's CHoCH is inside London");
  assert.strictEqual(tab.get(r, "rowWhy"), 0);
  assert.strictEqual(tab.get(r, "tChoch"), tmin(ch.close));
  assert.strictEqual(tab.get(r, "chochInside"), 1);
  assert.strictEqual(tab.get(r, "chochMinIntoWindow"), (ch.close - T("2024-01-10T07:00")) / MIN);
  // no second take of the same level for London on any timeframe or play
  for (const tf of [5, 15]) for (const play of ["turn", "twin"]) assert.strictEqual(find(tab, { day: "2024-01-10", w: 3, level: "Asia high", play, tf }).length, 1);
});

test("10 Jan: each entry's price, P1, and the market entry", () => {
  const { tab, c } = B, m1 = c.m1, r = one(tab, { day: "2024-01-10", w: 3, level: "Asia high", play: "turn", tf: 15 });
  const take = ms(tab.get(r, "tTake")), ch = chochOf(c["15m"], M15, -1, T("2024-01-10T07:00"), T("2024-01-10T14:30"));
  const ext = maxHigh(m1, take, ch.close);
  assert.strictEqual(ext, 1020, "the swept extreme");
  const lim = (en) => price(tab, r, tab.block(r, "T1", en, "W1", "P1").limT);
  assert.strictEqual(price(tab, r, tab.get(r, "brokenT")), ch.level);
  assert.strictEqual(lim("E1"), ch.level, "E1 the level the CHoCH broke");
  assert.strictEqual(lim("E2"), X.snapTo((ch.bar.high + ch.bar.low) / 2, TICK), "E2 the middle of the CHoCH candle");
  assert.strictEqual(lim("E3"), X.snapTo((ext + ch.bar.close) / 2, TICK), "E3 the 0.5 between the swept extreme and the CHoCH close");
  const e4 = tab.block(r, "T1", "E4", "W1", "P1");
  assert.deepStrictEqual(e4, tab.block(r, "T1", "E4", "W2", "P1"), "the market has one block whatever the wait");
  assert.strictEqual(e4.fill, tmin(ch.close), "E4 at the next 1m open");
  assert.strictEqual(price(tab, r, e4.fillT), m1.find((b) => b.time === ch.close).open);
  for (const en of ["E1", "E2", "E3", "E4"]) assert.strictEqual(price(tab, r, tab.block(r, "T1", en, "W1", "P1").stopT), 1020.5, `${en} P1: one tick past the swept extreme`);
  assert.strictEqual(tab.get(r, "extT"), tab.get(r, "sweptT"));
  assert.strictEqual(tab.block(r, "T1", "E1", "W1", "P6").why, 19, "P6 on the twin only");
  // the E1 limit fills on the come back: the first minute whose high trades through it
  const b = tab.block(r, "T1", "E1", "W1", "P1"), fill = m1.find((x) => x.time >= ch.close && x.high > ch.level);
  assert.strictEqual(b.why, 0);
  assert.strictEqual(b.fill, tmin(fill.time));
});

test("10 Jan: the second CHoCH trade only after the first lost, its stop past the new extreme", () => {
  const { tab, c } = B, m1 = c.m1, r = one(tab, { day: "2024-01-10", w: 3, level: "Asia high", play: "turn", tf: 15 });
  const b1 = tab.block(r, "T1", "E1", "W1", "P1"), res = X.resolve(b1, -1, 1.5);
  assert.ok(!res.why && res.won === 0, "the first trade lost at 1.5R");
  const lossEnd = ms(b1.stopAt) + MIN, ch2 = chochOf(c["15m"], M15, -1, lossEnd - 1, T("2024-01-10T14:30"));
  assert.ok(ch2, "the fixture holds a second CHoCH before New York AM");
  const b2 = tab.block(r, "T2", "E1", "W1", "P1");
  assert.strictEqual(b2.sig, tmin(ch2.close));
  assert.strictEqual(price(tab, r, b2.limT), ch2.level);
  const ext2 = maxHigh(m1, ms(tab.get(r, "tTake")), ch2.close);
  assert.strictEqual(ext2, 1026);
  assert.strictEqual(price(tab, r, b2.stopT), ext2 + TICK, "P1 past the new extreme");
  // a play whose first trade did not lose has no second trade
  for (const en of ["E1", "E2", "E3"]) for (const wt of ["W1", "W2"]) for (const st of LT.STOPS) {
    const f = tab.block(r, "T1", en, wt, st), x = X.resolve(f, -1, 1.5), s = tab.block(r, "T2", en, wt, st);
    if (x.why || x.won) assert.strictEqual(s.why, 16, `${en} ${wt} ${st}`);
    else assert.ok(s.why === 17 || s.sig >= f.stopAt + 1, `${en} ${wt} ${st}: the second CHoCH after the loss`);
  }
});

test("10 Jan: the twin goes with the take on the first CHoCH up", () => {
  const { tab, c } = B, r = one(tab, { day: "2024-01-10", w: 3, level: "Asia high", play: "twin", tf: 15 });
  assert.strictEqual(tab.get(r, "side"), 1);
  assert.strictEqual(tab.get(r, "levelSide"), 1);
  const take = ms(tab.get(r, "tTake")), ch = chochOf(c["15m"], M15, 1, Math.max(take, T("2024-01-10T07:00")), T("2024-01-10T14:30"));
  assert.ok(ch, "the fixture holds a CHoCH up after the take");
  assert.strictEqual(tab.get(r, "rowWhy"), 0);
  assert.strictEqual(tab.get(r, "tChoch"), tmin(ch.close));
  assert.notStrictEqual(tab.get(r, "tChoch"), tab.get(one(tab, { day: "2024-01-10", w: 3, level: "Asia high", play: "turn", tf: 15 }), "tChoch"));
  assert.strictEqual(price(tab, r, tab.block(r, "T1", "E1", "W1", "P1").stopT), ch.bar.low - TICK, "the twin's P1 past the CHoCH candle");
  assert.ok(price(tab, r, tab.get(r, "brokenT")) === ch.level);
});

test("11 Jan: a take inside London, the CHoCH after London closed, W1 against W2 on a limit that never fills by the next window", () => {
  const { tab, c } = B, m1 = c.m1, r = one(tab, { day: "2024-01-11", w: 3, level: "Asia high", play: "turn", tf: 15 });
  const take = firstTouch(m1, 1009, T("2024-01-11T05:00"));
  assert.ok(take >= T("2024-01-11T07:00") && take < T("2024-01-11T10:00"));
  assert.strictEqual(tab.get(r, "tTake"), tmin(take));
  assert.strictEqual(tab.get(r, "takeRel"), 2, "inside the window");
  const ch = chochOf(c["15m"], M15, -1, take, T("2024-01-11T14:30"));
  assert.ok(ch.close > T("2024-01-11T10:00"), "the fixture's CHoCH comes after London closed");
  assert.strictEqual(tab.get(r, "tChoch"), tmin(ch.close));
  assert.strictEqual(tab.get(r, "chochInside"), 0);
  assert.strictEqual(tab.get(r, "tNextOpen"), tmin(T("2024-01-11T14:30")));
  assert.strictEqual(tab.get(r, "tFollowOpen"), tmin(T("2024-01-11T18:30")));
  const stop = maxHigh(m1, take, ch.close) + TICK, E1 = ch.level;
  // W1: the limit waits until New York AM opens, price never comes back: not filled, how far it ran in R
  const w1 = tab.block(r, "T1", "E1", "W1", "P1");
  assert.strictEqual(w1.why, 7);
  assert.ok(!m1.some((b) => b.time >= ch.close && b.time < T("2024-01-11T14:30") && b.high > E1), "the fixture never comes back before New York AM");
  const ran = (E1 - minLow(m1, ch.close, T("2024-01-11T14:30"))) / (stop - E1);
  assert.ok(Math.abs(w1.ranR - ran) < 1e-5 && ran > 0 && ran < 1.5, `ranR ${w1.ranR} against ${ran}`);
  assert.strictEqual(tab.block(r, "T2", "E1", "W1", "P1").why, 16, "no first trade, no second");
  // W2: the same limit waits on until New York PM opens (the target not reached first): it fills on the come back and wins
  const w2 = tab.block(r, "T1", "E1", "W2", "P1"), fill = m1.find((b) => b.time >= ch.close && b.high > E1);
  assert.ok(fill.time > T("2024-01-11T14:30") && fill.time < T("2024-01-11T18:30"));
  assert.strictEqual(w2.why, 0);
  assert.strictEqual(w2.fill, tmin(fill.time));
  assert.ok(Number.isNaN(w2.ranR));
  assert.strictEqual(X.resolve(w2, -1, 1.5).won, 1);
  assert.strictEqual(tab.block(r, "T2", "E1", "W2", "P1").why, 16, "a won first trade has no second");
  // the reader maps a catalogue cell to its block and resolves it
  assert.strictEqual(LT.playOf(tab, r, "T1", "E1", "W2", "P1", "G1").won, 1);
  assert.strictEqual(LT.playOf(tab, r, "T1", "E1", "W1", "P1", "G1").why, 7);
});

test("12 Jan: no CHoCH before the next window opens, the row says why", () => {
  const { tab } = B;
  for (const tf of [5, 15]) {
    const r = one(tab, { day: "2024-01-12", w: 3, level: "Asia high", play: "turn", tf });
    assert.strictEqual(tab.get(r, "takeRel"), 2);
    assert.strictEqual(tab.get(r, "rowWhy"), 1, `${tf}m`);
    assert.ok(Number.isNaN(tab.get(r, "tChoch")));
    for (const b of LT.BLOCKS) assert.strictEqual(tab.rows[r * LT.NC + b.base], 1, `${tf}m ${b.key}`);
  }
});

// rules.md 2026-10-31 22:00 point 2 changed this test: the take of AnyH was the last high taken by the window's close, it is now
// the last high taken by the CHoCH's close, and nTaken counts the highs taken by then. A row with no CHoCH reads the window's
// close, as before.
test("AnyH: the window's highs taken by the CHoCH's close, the last of them the take", () => {
  const { tab, ctx } = B;
  let seen = 0, several = 0;
  for (let r = 0; r < tab.n; r++) {
    if (tab.get(r, "levelName") !== LT.LEVELS.indexOf("AnyH") + 1) continue;
    seen++;
    if (tab.get(r, "nTaken") > 1) several++;
    // London, New York AM and PM fall on the UTC date of their Nexus day
    const w = tab.get(r, "w"), open = ms(tab.get(r, "tWinOpen")), close = ms(tab.get(r, "tWinClose")), day = new Date(open).toISOString().slice(0, 10);
    assert.ok([3, 5, 9].includes(w));
    const reads = ctx.levels.filter((lv) => lv.side === 1 && ((lv.levelKind === "kz" && LT.READS[w].includes(lv.name.split(" ")[0]) && lv.ownerDay === day) || (lv.name === "PDH" && lv.born === open - (open % DAY))));
    const by = tab.get(r, "rowWhy") === 0 ? Math.min(close, ms(tab.get(r, "tChoch"))) : close;
    const taken = reads.filter((lv) => lv.touch != null && lv.touch < by);
    assert.strictEqual(tab.get(r, "nTaken"), taken.length);
    assert.strictEqual(tab.get(r, "tTake"), tmin(Math.max(...taken.map((lv) => lv.touch))));
  }
  assert.ok(seen > 0 && several > 0, `AnyH rows ${seen}, with several highs taken ${several}`);
});

// rules.md 2026-10-31 22:00 point 2: a high of the same window taken after a CHoCH closed changes no row of that CHoCH. The same
// candles, the same events but one: the previous day's high (never reached on 10 Jan) gets a touch after the earliest London
// AnyH CHoCH and before London closes.
test("AnyH: a later take in the same window changes no row of an earlier CHoCH", () => {
  const { ctx: c0, c, events } = B;
  const anyRows = (tab) => [...Array(tab.n).keys()].filter((r) => tab.get(r, "levelName") === LT.LEVELS.indexOf("AnyH") + 1 && tab.get(r, "day") === DAY_OF("2024-01-10") && tab.get(r, "w") === 3);
  const rows = anyRows(B.tab).filter((r) => B.tab.get(r, "rowWhy") === 0 && B.tab.get(r, "chochInside") === 1);
  assert.ok(rows.length > 0, "the fixture holds a London AnyH CHoCH inside London on 10 Jan");
  const early = Math.min(...rows.map((r) => ms(B.tab.get(r, "tChoch")))), londonClose = T("2024-01-10T10:00");
  assert.ok(early < londonClose);
  const pdh = c0.levels.find((lv) => lv.name === "PDH" && lv.born === T("2024-01-10T00:00"));
  assert.ok(pdh && pdh.touch == null, "the previous day's high is not reached on 10 Jan");
  const later = early + MIN * Math.floor((londonClose - early) / MIN / 2);
  const moved = events.concat([{ kind: "touch", level: pdh.id, tTouch: later, day: "2024-01-10" }]);
  const ctx = LT.contextOf({ coin: "BTC", set: "learning", from: FROM, to: TO, c: X.minutesOf(c.m1), b5: c["5m"], b15: c["15m"], tabs: c0.tabs, events: moved, tick: TICK });
  const built = LT.build(ctx), tab = LT.tableOf(built.rows, built.n, LT.COLS), moreRows = anyRows(tab);
  assert.strictEqual(moreRows.length, anyRows(B.tab).length);
  let same = 0;
  for (const r of rows) {
    if (ms(B.tab.get(r, "tChoch")) > later) continue;
    const key = ["play", "chochTf"].map((k) => B.tab.get(r, k)).join("|");
    const r2 = moreRows.find((x) => ["play", "chochTf"].map((k) => tab.get(x, k)).join("|") === key);
    for (let k = 0; k < LT.NC; k++) {
      const a = B.tab.rows[r * LT.NC + k], b = tab.rows[r2 * LT.NC + k];
      assert.ok(Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b)), `${key} ${LT.COLS[k]}: ${a} before, ${b} with the later take`);
    }
    same++;
  }
  assert.ok(same > 0, "at least one row of a CHoCH closed before the later take");
});

test("the bias is read from the last closed master row: a cut at the CHoCH close changes no stored value", () => {
  const { tab, raw } = B, q = { day: "2024-01-10", w: 3, level: "Asia high", play: "turn", tf: 15 }, r = one(tab, q), cClose = ms(tab.get(r, "tChoch"));
  // the value stored is the 5m row closed at the CHoCH close, never the one opening then
  const t5 = LT.slim(raw["5m"], LT.TAB_COLS["5m"]), r5 = X.lastRow(t5, M5, cClose);
  assert.strictEqual(t5.time(r5) + M5, cClose);
  const sw15 = t5.get(r5, "sw_15m");
  assert.ok(!Number.isNaN(sw15));
  assert.strictEqual(tab.get(r, "bias_swing_15m"), sw15 === 0 ? 0 : -Math.sign(sw15));
  const known = LT.BIAS.filter((b) => !Number.isNaN(tab.get(r, b)));
  assert.ok(known.length >= 10, `bias readings known: ${known.join(", ")}`);
  const cut = builtFrom(fixture().filter((b) => b.time < cClose)), rc = one(cut.tab, q);
  for (const col of LT.BIAS.concat(["tTake", "takeRel", "tChoch", "chochInside", "brokenT", "cHighT", "cLowT", "cCloseT", "extT", "sweptT", "g3T"])) {
    const a = tab.get(r, col), b = cut.tab.get(rc, col);
    assert.ok(Object.is(a, b) || (a === 0 && b === 0) || (Number.isNaN(a) && Number.isNaN(b)), `${col}: ${a} full, ${b} cut`);
  }
  // the signal side of every block too: the limit and the stop known at the CHoCH close
  for (const b of LT.BLOCKS) {
    if (b.t !== "T1") continue;
    const x = tab.block(r, "T1", b.en, b.wt, b.st), y = cut.tab.block(rc, "T1", b.en, b.wt, b.st);
    for (const f of ["limT", "sig", "g4T", "g5T", "g6aT", "g6bT"]) assert.ok(Object.is(x[f], y[f]) || (Number.isNaN(x[f]) && Number.isNaN(y[f])), `${b.key} ${f}`);
    if (x.why !== 19 && x.why !== 9 && y.why !== 9) assert.strictEqual(x.stopT, y.stopT, `${b.key} stopT`);
  }
});

// ---- the part LTX: the 1m and 4H CHoCH (rules.md 2026-11-01 15:40 point 1, task 3.12)
const crypto = require("crypto");
const H4 = 4 * HOUR;
const sha = (rows) => crypto.createHash("sha256").update(Buffer.from(rows.buffer, rows.byteOffset, rows.byteLength)).digest("hex");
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

test("the part LT is byte for byte the table lturn.js built before the part LTX was added", () => {
  const head = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "lturn-lt-head.json"), "utf8"));
  assert.strictEqual(B.tab.n, head.lturnFixture.n);
  assert.strictEqual(sha(B.tab.rows), head.lturnFixture.sha256, "the hand made days");
  const m1 = walk(T("2026-03-01T00:00"), T("2026-03-08T00:00")), from = T("2026-03-03T00:00"), to = T("2026-03-06T00:00"), c = { m1 };
  for (const [tf, len] of Object.entries(E.TFS)) c[tf] = E.aggregate(m1, len);
  const raw = {};
  for (const tf of Object.keys(LT.TAB_COLS)) raw[tf] = Fe.table(c, tf);
  const ctx = LT.contextOf({ coin: "BTC", set: "learning", from, to, c: X.minutesOf(m1), b5: c["5m"], b15: c["15m"], b4h: c["4h"], tabs: LT.slimAll(raw), events: E.build(c, { from, to }).events, tick: 0.001 });
  const built = LT.build(ctx);
  assert.strictEqual(built.n, head.walk.n);
  assert.strictEqual(sha(built.rows), head.walk.sha256, "the seeded walk");
});

const BX = builtFrom(fixture(), LT.LTX_TFS);

// task 3.8: the parts LTA, LTAX, LTH and LTHX were added after LTX, the table of LTX stays byte for byte the same, and the rows
// lturn.js main writes in blocks (build with a sink) are the bytes of the one array
test("the part LTX is byte for byte the table lturn.js built before the parts LTA and LTH were added, also written in blocks", () => {
  const head = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "lturn-ltx-head.json"), "utf8"));
  assert.strictEqual(BX.tab.n, head.lturnFixture.n);
  assert.strictEqual(sha(BX.tab.rows), head.lturnFixture.sha256, "the hand made days");
  const m1 = walk(T("2026-03-01T00:00"), T("2026-03-08T00:00")), from = T("2026-03-03T00:00"), to = T("2026-03-06T00:00"), c = { m1 };
  for (const [tf, len] of Object.entries(E.TFS)) c[tf] = E.aggregate(m1, len);
  const raw = {};
  for (const tf of Object.keys(LT.TAB_COLS)) raw[tf] = Fe.table(c, tf);
  const ctxOf = () => LT.contextOf({ coin: "BTC", set: "learning", from, to, c: X.minutesOf(m1), b5: c["5m"], b15: c["15m"], b4h: c["4h"], tabs: LT.slimAll(raw), events: E.build(c, { from, to }).events, tick: 0.001, tfs: LT.LTX_TFS });
  const built = LT.build(ctxOf());
  assert.strictEqual(built.n, head.walk.n);
  assert.strictEqual(sha(built.rows), head.walk.sha256, "the seeded walk");
  const parts = [], blocks = LT.build(ctxOf(), (rows) => parts.push(Buffer.from(rows.buffer, rows.byteOffset, rows.byteLength)));
  assert.strictEqual(blocks.rows, null);
  assert.strictEqual(blocks.n, head.walk.n);
  assert.strictEqual(crypto.createHash("sha256").update(Buffer.concat(parts)).digest("hex"), head.walk.sha256, "the blocks hold the same bytes");
});

test("LTX: the 1m and 4H CHoCH turn the same takes one for one with the 15m reading", () => {
  const { tab } = BX, lt = B.tab;
  assert.deepStrictEqual(LT.LTX_TFS, ["1m", "4h"]);
  assert.strictEqual(tab.n, lt.n, "one 1m and one 4H row for each 5m and 15m row");
  const always = ["coin", "set", "day", "w", "play", "levelName", "levelKind", "levelSide", "side", "tick", "tWinOpen", "tWinClose", "tNextOpen", "tFollowOpen"];
  const ofTake = ["tTake", "takeRel", "nTaken", "levelPrice", "takeMinIntoWindow"]; // AnyH and AnyL: the take is read at the CHoCH close
  const seen = { 1: 0, 240: 0 };
  for (let r = 0; r < tab.n; r++) {
    const spec = r >> 2, tfAt = (r >> 1) & 1, play = r & 1, r15 = (spec * 2 + 1) * 2 + play;
    assert.strictEqual(tab.get(r, "chochTf"), tfAt === 0 ? 1 : 240);
    const name = LT.LEVELS[tab.get(r, "levelName") - 1], any = name === "AnyH" || name === "AnyL";
    for (const col of always.concat(any ? [] : ofTake)) {
      const a = tab.get(r, col), b = lt.get(r15, col);
      assert.ok(Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b)), `row ${r} ${col}: ${a} on ${tab.get(r, "chochTf")}m, ${b} on 15m`);
    }
    if (tab.get(r, "rowWhy") === 0) seen[tab.get(r, "chochTf")]++;
  }
  assert.ok(seen[1] > 10 && seen[240] > 0, `rows with a CHoCH: ${JSON.stringify(seen)}`);
});

test("LTX: each row's CHoCH is the first closed 1m or 4H CHoCH found independently, by the next window's open", () => {
  const { tab, c } = BX, m1 = c.m1, bars = { 1: m1, 240: c["4h"] }, len = { 1: MIN, 240: H4 };
  let checked = 0, none = 0;
  for (let r = 0; r < tab.n; r++) {
    const tf = tab.get(r, "chochTf"), dir = tab.get(r, "side"), take = ms(tab.get(r, "tTake")), open = ms(tab.get(r, "tWinOpen")), next = ms(tab.get(r, "tNextOpen"));
    const ch = chochOf(bars[tf], len[tf], dir, Math.max(take, open), next);
    if (tab.get(r, "rowWhy") !== 0) { assert.strictEqual(ch, null, `row ${r}: no CHoCH stored, one found`); none++; continue; }
    assert.ok(ch, `row ${r}: a CHoCH stored, none found`);
    assert.strictEqual(tab.get(r, "tChoch"), tmin(ch.close), `row ${r} ${tf}m`);
    assert.strictEqual(price(tab, r, tab.get(r, "brokenT")), ch.level);
    assert.strictEqual(price(tab, r, tab.get(r, "cHighT")), ch.bar.high);
    assert.strictEqual(price(tab, r, tab.get(r, "cLowT")), ch.bar.low);
    assert.strictEqual(tab.get(r, "chochInside"), ch.close <= ms(tab.get(r, "tWinClose")) ? 1 : 0);
    // E1 at the level broken, P1 past the swept extreme (turn) or past the CHoCH candle (twin), E4 at the next 1m open
    const p1 = tab.block(r, "T1", "E1", "W1", "P1");
    assert.strictEqual(price(tab, r, p1.limT), ch.level);
    const turn = tab.get(r, "play") === 1, ext = dir === -1 ? maxHigh(m1, take, ch.close) : minLow(m1, take, ch.close);
    if (p1.why !== 9) assert.strictEqual(price(tab, r, p1.stopT), (turn ? ext : dir === 1 ? ch.bar.low : ch.bar.high) - dir * TICK, `row ${r} P1`);
    const e4 = tab.block(r, "T1", "E4", "W0", "P1"), nextMin = m1.find((b) => b.time >= ch.close);
    if (e4.why === 0) { assert.strictEqual(e4.fill, tmin(nextMin.time)); assert.strictEqual(price(tab, r, e4.fillT), nextMin.open); }
    checked++;
  }
  assert.ok(checked > 10 && none > 10, `${checked} rows with a CHoCH, ${none} without`);
});

test("LTX: every row carries a catalogue id of its own part, the LT rows keep theirs", () => {
  const cat = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "catalogue.json"), "utf8"));
  const ids = (part) => new Set(cat.rows.filter((r) => r.kind === "liquidity_turn" && r.part === part).map((r) => r.id));
  const LTIDS = ids("LT"), LTXIDS = ids("LTX");
  assert.strictEqual(LTXIDS.size, 248);
  // the LTX rows are the LT rows on the CHoCH timeframes 1m and 4H: the same windows, levels, takes and sides
  const swap = { "5m": "1m", "15m": "4h" };
  assert.deepStrictEqual([...LTIDS].map((id) => { const p = id.split("|"); p[0] = "LTX"; p[4] = swap[p[4]]; return p.join("|"); }).sort(), [...LTXIDS].sort());
  const built = (tab) => { const out = new Set(); for (let r = 0; r < tab.n; r++) out.add(LT.catalogueIdOf(tab, r)); return out; };
  const x = built(BX.tab), l = built(B.tab);
  for (const id of x) assert.ok(LTXIDS.has(id), `${id} is a catalogue LTX row`);
  for (const id of l) assert.ok(LTIDS.has(id), `${id} is a catalogue LT row`);
  assert.ok([...x].some((id) => id.endsWith("|1m|short")) && [...x].some((id) => id.includes("|4h|")));
  assert.ok(![...x].some((id) => l.has(id)), "no LTX row reads as an LT row");
});

test("LTX: the 1m candles hold the exchange's silences as holes from the minute each is known", () => {
  // the coin trades through both stretches: a BTC silence of 20 minutes 00:20 to 00:39 is one from its 15th minute (00:34),
  // a BTC and ETH silence of 5 minutes 00:45 to 00:49 from its 3rd (00:47)
  const t0 = T("2026-03-02T00:00"), rows = [];
  for (let k = 0; k < 60; k++) rows.push({ time: t0 + k * MIN, open: 100, high: 101, low: 99, close: 100 });
  const c = X.minutesOf(rows), at = (hm) => T(`2026-03-02T${hm}`);
  c.silences = [[at("00:20"), at("00:39")], [at("00:45"), at("00:49")]];
  Object.defineProperty(c.silences, "bothSilent", { value: [[at("00:45"), at("00:49")]], enumerable: false });
  const kept = new Set(LT.minuteBars(c).map((b) => b.time));
  const gone = rows.map((b) => b.time).filter((t) => !kept.has(t)).map((t) => new Date(t).toISOString().slice(11, 16));
  assert.deepStrictEqual(gone, ["00:34", "00:35", "00:36", "00:37", "00:38", "00:39", "00:47", "00:48", "00:49"]);
  // a long BTC silence with ETH silent in a part of it: that part is a hole from its 3rd minute, before the 15th of the whole
  const d = X.minutesOf(rows);
  d.silences = [[at("00:10"), at("00:29")]];
  Object.defineProperty(d.silences, "bothSilent", { value: [[at("00:12"), at("00:15")]], enumerable: false });
  const keptD = new Set(LT.minuteBars(d).map((b) => b.time));
  const goneD = rows.map((b) => b.time).filter((t) => !keptD.has(t)).map((t) => new Date(t).toISOString().slice(11, 16));
  assert.deepStrictEqual(goneD, ["00:14", "00:15", "00:24", "00:25", "00:26", "00:27", "00:28", "00:29"]);
  // the 1m CHoCH reads those candles
  const ctx = { c, b5: [], b15: [], tfs: ["1m"] };
  assert.strictEqual(LT.chochBars(ctx, "1m").length, 51);
});

test("LTX: the 4H candles of the CHoCH are rebuilt where a bad print was cut, like the 5m and 15m", () => {
  const t0 = T("2026-03-02T00:00"), rows = [];
  for (let k = 0; k < 8 * 60; k++) rows.push({ time: t0 + k * MIN, open: 100, high: 100.5, low: 99.5, close: 100, volume: 1 });
  rows[90] = Object.assign({}, rows[90], { high: 130 }); // a wick 30 percent above both neighbours
  const b4h = E.aggregate(rows, H4);
  assert.strictEqual(b4h[0].high, 130);
  const ctx = { c: X.minutesOf(rows), b5: E.aggregate(rows, M5), b15: E.aggregate(rows, M15), b4h, tfs: LT.LTX_TFS };
  X.cleanContext(ctx);
  assert.strictEqual(ctx.b5[18].high, 100.5, "the 5m candle is rebuilt");
  const h4 = LT.chochBars(ctx, "4h");
  assert.strictEqual(h4[0].high, 100.5, "the 4H candle too");
  assert.strictEqual(h4[1].high, 100.5);
  assert.strictEqual(LT.chochBars(ctx, "1m")[90].high, 100.5, "and the 1m candle");
});
