// The touch outcomes of the killzone research (research/autopsy/09_concepts/02_common/touches.js, SPEC section 2): the play
// on the range trees against a naive minute by minute walk on 1,000 random plays, then two hand made touches in London on
// 2024-01-10 (an Asia high at 1000 swept and broken, a 4H high at 1010 broken and failed) with every entry N1 to N8, every stop
// P1 to P6 and every target G1 to G6 checked against prices worked out from the candles, the fills at the next 1m open and 1, 2
// and 5 minutes later, the limit rules (a fill only from 2 minutes after the signal, the cancel at the window's close plus 60
// minutes, the cancel when the target came first), the tie minute (the stop), the whipsaw, the 3 percent flag and the Berlin
// hours.
//   node --test cockpit/tests/concepts-touches.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");
const M = require("../engine/market.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
const T = (s) => Date.parse(s + ":00Z");
const tmin = (t) => (t - X.EPOCH) / MIN;
const same = (a, b) => (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) < 1e-9;

// ---- the naive walk: the same play, one minute after the other, no tree
function naive(c, o) {
  const { dir, stop, tick, level } = o, long = dir === 1, isLimit = !Number.isNaN(o.limit), TK = (p) => (p - level) / tick;
  const b = X.newBlock();
  b.stopT = TK(stop);
  let iStart = 0;
  while (iStart < c.n && c.time[iStart] < o.sigAt + o.delay * MIN) iStart++;
  if (iStart >= c.n) { b.why = 13; return b; }
  let iFill = -1, fill, favStart;
  if (!isLimit) { iFill = iStart; fill = c.open[iFill]; favStart = iFill; }
  else {
    let pre = long ? -Infinity : Infinity;
    for (let i = iStart; i < c.n && c.time[i] < o.winClose + HOUR; i++) {
      if (long ? c.low[i] < o.limit : c.high[i] > o.limit) { iFill = i; break; }
      if (long ? c.close[i] < stop : c.close[i] > stop) { b.why = 8; return b; }
      pre = long ? Math.max(pre, c.high[i]) : Math.min(pre, c.low[i]);
    }
    if (iFill < 0) { b.why = 7; return b; }
    const gap = long ? c.open[iFill] < o.limit : c.open[iFill] > o.limit;
    fill = gap ? c.open[iFill] : o.limit;
    favStart = gap ? iFill : iFill + 1;
    if (iFill > iStart) b.preFillFavT = TK(pre);
  }
  if (dir * (fill - stop) <= 0) { b.why = 14; return b; }
  const risk = dir * (fill - stop), thr = fill + dir * 1.5 * risk + dir * tick * (1 - X.EPS);
  b.fill = tmin(c.time[iFill]); b.fillT = TK(fill);
  b.yours = X.berlinOk(c.time[iFill]) && risk / fill <= 0.03 ? 1 : 0;
  let fav = fill, iG = -1, adv = long ? Infinity : -Infinity;
  for (let i = iFill; i < Math.min(c.n, iFill + X.CAPN); i++) {
    if (iG < 0) adv = long ? Math.min(adv, c.low[i]) : Math.max(adv, c.high[i]);
    if (long ? c.low[i] <= stop : c.high[i] >= stop) {
      b.stopAt = tmin(c.time[i]);
      b.stopFillT = TK(long ? Math.min(stop, c.open[i]) : Math.max(stop, c.open[i]));
      b.stopMinFavT = TK(long ? c.high[i] : c.low[i]);
      break;
    }
    if (i < favStart) continue;
    const x = long ? c.high[i] : c.low[i];
    if (i === favStart) fav = x; else fav = long ? Math.max(fav, x) : Math.min(fav, x);
    if (iG < 0 && (long ? x >= thr : x <= thr)) { iG = i; b.g1At = tmin(c.time[i]); b.advG1T = TK(adv); }
  }
  b.favT = TK(fav);
  return b;
}

// a seeded random walk of 1m candles on a tick of 1, with a few jumps and a few missing minutes
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function randomMinutes(n, rand) {
  const rows = [];
  let t = T("2024-03-30T20:00"), p = 1000;
  for (let i = 0; i < n; i++) {
    t += rand() < 0.01 ? 7 * MIN : MIN;
    const o = p, jump = rand() < 0.02 ? Math.round((rand() - 0.5) * 40) : 0;
    const cl = Math.max(10, o + jump + Math.round((rand() - 0.5) * 6));
    const h = Math.max(o, cl) + Math.floor(rand() * 4), l = Math.min(o, cl) - Math.floor(rand() * 4);
    rows.push({ time: t, open: o, high: h, low: l, close: cl });
    p = rand() < 0.03 ? cl + Math.round((rand() - 0.5) * 10) : cl;
  }
  return rows;
}

test("the range tree play equals the naive walk on 1,000 random plays", () => {
  const rand = rng(20261026), rows = randomMinutes(4000, rand), c = X.minutesOf(rows);
  const kinds = {};
  for (let k = 0; k < 1000; k++) {
    const dir = rand() < 0.5 ? 1 : -1, i0 = Math.floor(rand() * 3500), sigAt = rows[i0].time + MIN, ref = rows[i0].close;
    const isLimit = rand() < 0.5, limit = isLimit ? ref - dir * Math.floor(rand() * 15) : NaN, entry = isLimit ? limit : ref;
    const stop = rand() < 0.05 ? entry + dir * 3 : entry - dir * (1 + Math.floor(rand() * 30));
    const o = { dir, sigAt, delay: [0, 1, 2, 5][Math.floor(rand() * 4)], limit, stop, winClose: sigAt + Math.floor(rand() * 180) * MIN, tick: 1, level: ref + Math.round((rand() - 0.5) * 20) };
    const a = X.playOne(c, o), b = naive(c, o), wrong = dir * (entry - stop) <= 0;
    if (a.why === 8) assert.ok(wrong, `play ${k}: a close past a stop on the right side always trades through the limit first`);
    for (const f of X.FIELDS) assert.ok(same(a[f], b[f]), `play ${k} field ${f}: tree ${a[f]} naive ${b[f]}`);
    if (!a.why) {
      // the stored Float32 block resolves the 1.5R target the same way the tree found it
      const s = {};
      for (const f of X.FIELDS) s[f] = Math.fround(a[f]);
      const r = X.resolve(s, dir, 1.5);
      if (!r.why) assert.strictEqual(r.won === 1, !Number.isNaN(a.g1At), `play ${k}: resolve against g1At`);
      kinds[r.why ? `why ${r.why}` : r.won ? "won" : "lost"] = (kinds[`${r.why ? `why ${r.why}` : r.won ? "won" : "lost"}`] || 0) + 1;
    } else kinds[`why ${a.why}`] = (kinds[`why ${a.why}`] || 0) + 1;
  }
  // the sample holds wins, losses and the reasons a limit makes no trade
  for (const k of ["won", "lost", "why 7", "why 14"]) assert.ok(kinds[k] > 10, `${k}: ${JSON.stringify(kinds)}`);
});

test("a limit placed 2 minutes after the signal fills only from then", () => {
  const t0 = T("2024-01-10T08:00"), rows = [];
  const bar = (i, o, h, l, cl) => rows.push({ time: t0 + i * MIN, open: o, high: h, low: l, close: cl });
  bar(0, 100, 100, 99, 99.5); bar(1, 99.5, 100, 97, 99); bar(2, 99, 101, 99, 101); bar(3, 101, 102, 101, 102); bar(4, 102, 102, 97.5, 98); bar(5, 98, 110, 98, 109);
  const c = X.minutesOf(rows), o = { dir: 1, sigAt: t0, limit: 98.5, stop: 95, winClose: t0 + HOUR, tick: 0.5, level: 100 };
  const f0 = X.playOne(c, Object.assign({}, o, { delay: 0 })), f2 = X.playOne(c, Object.assign({}, o, { delay: 2 }));
  assert.strictEqual(f0.fill, tmin(t0 + MIN), "f0 fills in minute 1");
  assert.strictEqual(f2.fill, tmin(t0 + 4 * MIN), "f2 ignores the fill of minute 1 and fills in minute 4");
  assert.strictEqual(f2.fillT, (98.5 - 100) / 0.5);
  // the fill minute of a limit does not count for the target, the next minute's high does
  assert.strictEqual(f2.favT, (110 - 100) / 0.5);
  assert.strictEqual(f2.preFillFavT, (102 - 100) / 0.5, "the best price between the order and the fill");
  assert.strictEqual(X.playOne(c, Object.assign({}, o, { delay: 0, winClose: t0 - HOUR + MIN })).why, 7, "not filled before the window's close plus 60 minutes");
});

test("Berlin hours: 06:00 to 24:00 on the Berlin clock, summer and winter", () => {
  assert.strictEqual(X.berlinOk(T("2024-01-10T04:59")), false); // 05:59 in Berlin
  assert.strictEqual(X.berlinOk(T("2024-01-10T05:00")), true);
  assert.strictEqual(X.berlinOk(T("2024-01-10T22:59")), true);
  assert.strictEqual(X.berlinOk(T("2024-01-10T23:00")), false);
  assert.strictEqual(X.berlinOk(T("2024-07-10T03:59")), false);
  assert.strictEqual(X.berlinOk(T("2024-07-10T04:00")), true);
  assert.strictEqual(X.berlinOk(T("2024-07-10T21:59")), true);
  assert.strictEqual(X.berlinOk(T("2024-07-10T22:00")), false);
  assert.strictEqual(X.berlinOffsetHours(T("2024-03-31T00:59")), 1);
  assert.strictEqual(X.berlinOffsetHours(T("2024-03-31T01:00")), 2);
  assert.strictEqual(X.berlinOffsetHours(T("2024-10-27T00:59")), 2);
  assert.strictEqual(X.berlinOffsetHours(T("2024-10-27T01:00")), 1);
});

// ---- the hand made touches
const TICK = 0.5;
function fixture() {
  const m = new Map();
  const put = (s, o, h, l, cl) => m.set(T(s), { time: T(s), open: o, high: h, low: l, close: cl });
  for (let t = T("2024-01-09T20:00"); t < T("2024-01-10T07:25"); t += MIN) m.set(t, { time: t, open: 990, high: 991, low: 989, close: 990 });
  put("2024-01-10T03:00", 990, 991, 975, 990); // a 5m and 15m swing low
  put("2024-01-10T05:00", 990, 991, 980, 990); // a 5m swing low only (the 15m one at 975 is left of it)
  // the strong candle of the FVG, then the touch candle: the Asia high 1000 touched at 07:31, the sweep to 1004, the close 1002
  put("2024-01-10T07:25", 990, 991.5, 990, 991.5); put("2024-01-10T07:26", 991.5, 993, 991.5, 993); put("2024-01-10T07:27", 993, 994, 993, 994);
  put("2024-01-10T07:28", 994, 995, 994, 995); put("2024-01-10T07:29", 995, 996, 995, 996);
  put("2024-01-10T07:30", 996, 997, 995, 997); put("2024-01-10T07:31", 997, 1000, 996, 999); put("2024-01-10T07:32", 999, 1004, 998, 1001);
  put("2024-01-10T07:33", 1001, 1003, 1000.5, 1002); put("2024-01-10T07:34", 1002, 1002.5, 1001, 1002);
  // after the deciding close: a dip and a recovery (the 1m CHoCH), then the climb
  put("2024-01-10T07:35", 1002, 1003.5, 1002, 1003); put("2024-01-10T07:36", 1003, 1004.5, 1003, 1004); put("2024-01-10T07:37", 1004, 1004, 1002.5, 1003);
  put("2024-01-10T07:38", 1003, 1003, 1001, 1001.5); put("2024-01-10T07:39", 1001.5, 1003, 1001.5, 1002.5); put("2024-01-10T07:40", 1002.5, 1002.5, 1000.5, 1000.5);
  put("2024-01-10T07:41", 1000.5, 1002, 1000.5, 1002); put("2024-01-10T07:42", 1002, 1004, 1002, 1003.5); put("2024-01-10T07:43", 1003.5, 1005, 1003, 1005);
  put("2024-01-10T07:44", 1005, 1006, 1004.5, 1006);
  // 07:45 to 07:57 a climb of half a point a minute (the 4H high 1010 touched at 07:52), the 1.5R of N1 at 07:58
  for (let k = 0; k <= 12; k++) { const o = 1006 + 0.5 * k, cl = o + 0.5; m.set(T("2024-01-10T07:45") + k * MIN, { time: T("2024-01-10T07:45") + k * MIN, open: o, high: cl, low: o, close: cl }); }
  put("2024-01-10T07:58", 1012.5, 1014, 1012.5, 1013); put("2024-01-10T07:59", 1013, 1013.5, 1012, 1012);
  put("2024-01-10T08:00", 1012, 1015.5, 1011.5, 1015); put("2024-01-10T08:01", 1015, 1015.5, 1013, 1013.5);
  put("2024-01-10T08:02", 1013.5, 1013.5, 1012, 1012); put("2024-01-10T08:03", 1012, 1012, 1011, 1011); put("2024-01-10T08:04", 1011, 1011, 1010, 1010);
  // 08:05 to 08:29 the fall of half a point a minute to 997.5, then the tie minute: low 994 and high 1018 in one candle
  for (let k = 0; k <= 24; k++) { const cl = 1009.5 - 0.5 * k, o = cl + 0.5; m.set(T("2024-01-10T08:05") + k * MIN, { time: T("2024-01-10T08:05") + k * MIN, open: o, high: o, low: cl, close: cl }); }
  put("2024-01-10T08:30", 997.5, 1018, 994, 996);
  for (let t = T("2024-01-10T08:31"); t < T("2024-01-10T12:00"); t += MIN) m.set(t, { time: t, open: 996, high: 996.5, low: 995.5, close: 996 });
  return [...m.values()].sort((a, b) => a.time - b.time);
}
function tableFrom(bars, ms, values) {
  const rows = bars.map((b) => Object.assign({ time: b.time, close: b.close }, values[b.time] || {}));
  return { n: rows.length, time: (r) => rows[r].time, get: (r, name) => (rows[r][name] == null ? NaN : rows[r][name]) };
}
function context(m1 = fixture()) {
  const b5 = E.aggregate(m1, M5), b15 = E.aggregate(m1, M15), b1h = E.aggregate(m1, HOUR), b4h = E.aggregate(m1, 4 * HOUR), b1d = E.aggregate(m1, DAY);
  const tab5 = tableFrom(b5, M5, {
    [T("2024-01-10T07:25")]: { swLegFrom: 980, swLegTo: 996 },
    [T("2024-01-10T07:30")]: { liqAbove_15m: 2, eqhDist_own: 3 },
    [T("2024-01-10T08:20")]: { liqBelow_1h: -3 },
  });
  // the 1H legs: up from 970 to 991 at the 07:00 close, up from 970 to 1014 at the 08:00 close
  const tab1h = tableFrom(b1h, HOUR, { [T("2024-01-10T06:00")]: { swLegFrom: 970, swLegTo: 991 }, [T("2024-01-10T07:00")]: { swLegFrom: 970, swLegTo: 1014 } });
  const born = T("2024-01-10T05:00"), day0 = T("2024-01-10T00:00");
  const levels = [
    { id: `Asia high|${born}`, name: "Asia high", price: 1000, side: 1, born, expire: T("2024-01-11T01:00"), touch: T("2024-01-10T07:31") },
    { id: `Asia low|${born}`, name: "Asia low", price: 950, side: -1, born, expire: T("2024-01-11T01:00"), touch: null },
    { id: `P4HH|${T("2024-01-10T04:00")}`, name: "P4HH", price: 1010, side: 1, born: T("2024-01-10T04:00"), expire: T("2024-01-10T08:00"), touch: T("2024-01-10T07:52") },
    { id: `PDH|${day0}`, name: "PDH", price: 1030, side: 1, born: day0, expire: day0 + DAY, touch: null },
    { id: `PDL|${day0}`, name: "PDL", price: 940, side: -1, born: day0, expire: day0 + DAY, touch: null },
  ];
  const windows = new Map([["3|2024-01-10", { w: 3, open: T("2024-01-10T07:00"), close: T("2024-01-10T10:00") }]]);
  return { coin: "BTC", set: "learning", from: T("2024-01-10T00:00"), c: X.minutesOf(m1), m1, b5, b15, b1h, b4h, b1d, tab5, tab1h, levels, windows, tick: TICK };
}
const touchEvent = (level, name, price, side, levelKind, tTouch, c5, c15) => ({ kind: "touch", level, levelKind, name, price, side, w: 3, key: "London", day: "2024-01-10", rel: "within", kz: 3, kzDay: "2024-01-10", fromKz: null, tTouch, minIntoWindow: (tTouch - T("2024-01-10T07:00")) / MIN, close5: c5, beyond5: 1, close15: c15, beyond15: 1 });
function built(m1) {
  const ctx = context(m1);
  const touches = [
    touchEvent(`Asia high|${T("2024-01-10T05:00")}`, "Asia high", 1000, 1, "kz", T("2024-01-10T07:31"), { t: T("2024-01-10T07:35"), price: 1002 }, { t: T("2024-01-10T07:45"), price: 1006 }),
    touchEvent(`P4HH|${T("2024-01-10T04:00")}`, "P4HH", 1010, 1, "daily", T("2024-01-10T07:52"), { t: T("2024-01-10T07:55"), price: 1011 }, { t: T("2024-01-10T08:00"), price: 1012 }),
  ];
  const { rows, n } = X.build(ctx, touches);
  return { ctx, tab: X.tableOf(rows, n, X.COLS) };
}

test("the hand made touch: every entry's signal, fill and limit", () => {
  const { ctx, tab } = built(), L = 1000, P = (r, col) => L + tab.get(r, col) * TICK, at = (s) => tmin(T(s));
  const blk = (side, en, st, d) => tab.block(0, side, en, st, d);
  // N1: the deciding 5m close at 07:35, the market at the next 1m open and 1, 2 and 5 minutes later
  assert.strictEqual(tab.get(0, "sig_cont_N1"), at("2024-01-10T07:35"));
  for (const [d, open] of [[0, 1002], [1, 1003], [2, 1004], [5, 1002.5]]) {
    const b = blk("cont", "N1", "P1", d);
    assert.strictEqual(b.fill, at("2024-01-10T07:35") + d, `N1 f${d} fill minute`);
    assert.strictEqual(L + b.fillT * TICK, open, `N1 f${d} fill price`);
  }
  // N2: the deciding 15m close at 07:45 (1006), the market at the 07:45 open
  assert.strictEqual(tab.get(0, "sig_cont_N2"), at("2024-01-10T07:45"));
  assert.strictEqual(L + blk("cont", "N2", "P1", 0).fillT * TICK, 1006);
  // N3: the 5m close confirmed by the next 15m close (07:45, beyond the level), the market at that close
  assert.strictEqual(tab.get(0, "sig_cont_N3"), at("2024-01-10T07:45"));
  assert.strictEqual(L + blk("cont", "N3", "P1", 0).fillT * TICK, 1006);
  // N4: a limit at the level, filled at 08:25 when a low first trades under 1000 (08:24 only touches it)
  assert.strictEqual(P(0, "limT_cont_N4"), 1000);
  assert.strictEqual(blk("cont", "N4", "P1", 0).fill, at("2024-01-10T08:25"));
  assert.strictEqual(L + blk("cont", "N4", "P1", 0).fillT * TICK, 1000);
  // N5: a limit at the middle of the touch candle, (1004 + 995) / 2
  assert.strictEqual(P(0, "limT_cont_N5"), 999.5);
  assert.strictEqual(blk("cont", "N5", "P1", 0).fill, at("2024-01-10T08:26"));
  // N6 (rules.md 2026-10-27 03:15, rule 2): only a gap the 5m chart draws. The 5m gap the move left (07:20 high 991 to 07:30
  // low 995) is not drawn on a 5m chart, and the 15m gap 991 to 995 (07:15 candle, 07:30 low 995) is known only at 07:45: no N6
  // at 07:35. The 4H high's signal at 07:55 sees the 15m gap, fresh, its limit at the near edge 995
  assert.strictEqual(blk("cont", "N6", "P1", 0).why, 3);
  assert.ok(Number.isNaN(tab.get(0, "limT_cont_N6")));
  assert.strictEqual(1010 + tab.get(1, "limT_cont_N6") * TICK, 995);
  assert.strictEqual(tab.block(1, "rev", "N6", "P1", 0).why, 3, "no bearish gap drawn for the short");
  // N7: the first 1m internal CHoCH up after 07:35 within 30 minutes, found here independently from market.js
  const s = M.internalStructureSeries(ctx.m1, 1);
  const k = ctx.m1.findIndex((b, i) => b.time >= T("2024-01-10T07:35") && b.time + MIN <= T("2024-01-10T08:05") && s[i].event && s[i].isChoch && s[i].dir === 1);
  assert.ok(k > 0, "the fixture holds a 1m CHoCH up");
  assert.strictEqual(tab.get(0, "sig_cont_N7"), tmin(ctx.m1[k].time + MIN));
  assert.strictEqual(L + blk("cont", "N7", "P1", 0).fillT * TICK, ctx.m1[k + 1].open);
  // N8 (rule 3): the 0.5 of the 1H leg that ran into the level, from 970 (the 1H row closed at 07:00) to the extreme at the
  // touch, the 07:31 high 1000: 985, never reached, no fill before 11:00. For the short the 0.5 lies under the signal: no limit
  assert.strictEqual(P(0, "limT_cont_N8"), 985);
  assert.strictEqual(blk("cont", "N8", "P5", 0).why, 7);
  assert.strictEqual(blk("rev", "N8", "P1", 0).why, 6);
  // the 4H high at 07:52: the same leg, its end the 07:52 high 1010, the 0.5 at 990
  assert.strictEqual(1010 + tab.get(1, "limT_cont_N8") * TICK, 990);
  // the reversal side triggers on the first later 5m close back inside after the first trade ended: 08:25 at 1000 (a close
  // at the level is not beyond it)
  assert.strictEqual(tab.get(0, "sig_rev_N1"), at("2024-01-10T08:25"));
  assert.strictEqual(L + blk("rev", "N1", "P1", 0).fillT * TICK, 1000);
});

test("the hand made touch: every stop", () => {
  const { tab } = built(), L = 1000, stopOf = (side, en, st) => L + tab.block(0, side, en, st, 0).stopT * TICK;
  assert.strictEqual(stopOf("cont", "N1", "P1"), 994.5, "P1 cont: past the breakout candle's low 995");
  assert.strictEqual(stopOf("rev", "N1", "P1"), 1016, "P1 rev: past the extreme from the touch to the signal, 1015.5");
  assert.strictEqual(stopOf("cont", "N1", "P2"), 988.5, "P2: past the 15 minutes before the signal, low 989");
  // P3 and P4 (rule 4): the last swing point the chart draws (swingStructureSeries, length 10), here the HL at 989 the flat
  // candles leave on the 5m (confirmed at 07:25) and on the 15m, not the pivots of 10 at 980 and 975
  assert.strictEqual(stopOf("cont", "N1", "P3"), 988.5, "P3: past the chart's last 5m swing low 989");
  assert.strictEqual(stopOf("cont", "N1", "P4"), 988.5, "P4: past the chart's last 15m swing low 989");
  assert.strictEqual(stopOf("rev", "N1", "P3"), 1016, "P3 rev: the 5m High 1015.5 of 08:00, confirmed at 08:20");
  assert.strictEqual(tab.block(0, "rev", "N1", "P4", 0).why, 14, "the 15m swing high 991 is under the short's entry");
  // P5 (rule 5): the long goes with the 1H leg up from 970, its origin. The short at 08:25 goes against the leg up to 1014 of
  // the 08:00 close: past its running extreme to the signal, the 08:00 high 1015.5
  assert.strictEqual(stopOf("cont", "N1", "P5"), 969.5, "P5: past the 1H leg's origin 970");
  assert.strictEqual(stopOf("rev", "N1", "P5"), 1016, "P5 rev: past the running extreme of the leg");
  assert.strictEqual(tab.block(0, "rev", "N1", "P5", 0).why, 0);
  assert.strictEqual(stopOf("cont", "N1", "P6"), 996, "P6: back inside by the sweep's depth, 1000 minus 4");
  assert.strictEqual(tab.block(0, "cont", "N8", "P1", 0).why, 14, "a stop at 994.5 above the 985 limit is on the wrong side");
  assert.strictEqual(tab.block(1, "cont", "N6", "P6", 0).why, 14, "P6 at 1010 above the 995 limit");
  assert.ok(!X.COLS.some((c) => c.startsWith("rev_") && c.includes("_P6_")), "P6 is played on the continuation only");
  // the 3 percent flag: P4 is 13.5 from 1002 (1.3 percent), P5 32.5 (3.2 percent), still played
  assert.strictEqual(tab.block(0, "cont", "N1", "P4", 0).yours, 1);
  assert.strictEqual(tab.block(0, "cont", "N1", "P5", 0).yours, 0);
  assert.strictEqual(tab.block(0, "cont", "N1", "P5", 0).why, 0);
});

test("the hand made touch: every target, the tie minute and the limit cancel", () => {
  const { tab } = built(), L = 1000, play = (r, side, en, st, d, g) => X.playOf(tab, r, side, en, st, d, g);
  // N1 P1 at the next 1m open: fill 1002, stop 994.5, 7.5 of risk. 1.5R (1013.25) traded through by a tick at 07:58
  const g1 = play(0, "cont", "N1", "P1", 0, "G1");
  assert.deepStrictEqual([g1.won, g1.R, g1.exitAt, g1.minToTarget], [1, 1.5, tmin(T("2024-01-10T07:58")), 23]);
  assert.strictEqual(Math.round(g1.advR * 1e6) / 1e6, Math.round(((1002 - 1000.5) / 7.5) * 1e6) / 1e6, "the run against before the exit, the 07:40 low");
  assert.strictEqual(play(0, "cont", "N1", "P1", 0, "G2_1.2").won, 1);
  // 2R is 1017: the best before the stop is 1015.5, the tie minute 08:30 holds the stop 994 and a high of 1018 in one candle
  const g2 = play(0, "cont", "N1", "P1", 0, "G2_2");
  assert.deepStrictEqual([g2.won, g2.R, g2.tie, g2.touch, g2.exitAt], [0, -1, 1, 0, tmin(T("2024-01-10T08:30"))]);
  assert.strictEqual(play(0, "cont", "N1", "P1", 0, "G2_3").tie, 0, "3R at 1024.5 is past the tie minute's high");
  // G3 the box's other side (the Asia low 950) is against a long, a target for the short
  assert.strictEqual(L + tab.get(0, "g3T") * TICK, 950);
  assert.strictEqual(play(0, "cont", "N1", "P1", 0, "G3").why, 11);
  assert.strictEqual(play(0, "rev", "N1", "P1", 0, "G3").won, 0);
  // G4 the next alive level up at 07:35 is the 4H high 1010, 1.07R away: under 1.2R, no trade
  assert.strictEqual(L + tab.get(0, "g4T_cont_N1") * TICK, 1010);
  assert.strictEqual(play(0, "cont", "N1", "P1", 0, "G4").why, 11);
  assert.strictEqual(L + tab.get(0, "g4T_rev_N1") * TICK, 950, "down from 1000: the Asia low");
  // G5 the nearest liquidity from the 07:30 row: the 15m Liquidity Swings 2 percent above 1002 (the equal highs 3 percent)
  assert.ok(Math.abs(L + tab.get(0, "g5T_cont_N1") * TICK - 1002 * 1.02) < 1e-3);
  const g5 = play(0, "cont", "N1", "P1", 0, "G5");
  assert.deepStrictEqual([g5.won, g5.R], [0, -1]);
  assert.ok(Math.abs(L + tab.get(0, "g5T_rev_N1") * TICK - 1000 * 0.97) < 1e-3, "the 08:20 row: the 1H liquidity 3 percent below");
  // G6 (rule 3) the fib extensions beyond the end of the 1H leg 970 to 1000 that ran into the level: 1007.08 (0.68R, under
  // 1.2R) and 1018.54 (2.2R, the best before the stop 1015.5, the tie minute's high 1018 short of it)
  assert.ok(Math.abs(L + tab.get(0, "g6aT") * TICK - 1007.08) < 1e-4, "Float32 keeps a fractional tick to about 1e-8");
  assert.ok(Math.abs(L + tab.get(0, "g6bT") * TICK - 1018.54) < 1e-4);
  assert.strictEqual(play(0, "cont", "N1", "P1", 0, "G6a").why, 11);
  const g6 = play(0, "cont", "N1", "P1", 0, "G6b");
  assert.deepStrictEqual([g6.won, g6.R, g6.tie], [0, -1, 0]);
  assert.strictEqual(play(0, "rev", "N1", "P1", 0, "G6b").why, 11, "beyond the leg's end is against the short");
  // the box's other side and the next level reached: neither for the long (the box side is behind it, 1010 is under 1.2R but reached)
  assert.ok(Number.isNaN(g1.boxOtherSide));
  assert.strictEqual(g1.nextLevelReached, 1);
  // the limit at the level: 1.5R from 1000 with the 994.5 stop is 1008.25, traded through before the 08:25 fill: cancelled
  assert.strictEqual(play(0, "cont", "N4", "P1", 0, "G1").why, 10);
  // the same limit with the 988.5 stop: 1.5R is 1017.25, not reached before the fill, filled at 08:25, the stop never touched
  // and the 08:30 high of 1018 trades through it
  const n4 = play(0, "cont", "N4", "P2", 0, "G1");
  assert.deepStrictEqual([n4.won, n4.R, n4.exitAt], [1, 1.5, tmin(T("2024-01-10T08:30"))]);
  // the reversal short from 1000 is stopped in the tie minute (high 1018 past 1016)
  assert.strictEqual(tab.block(0, "rev", "N1", "P1", 0).stopAt, tmin(T("2024-01-10T08:30")));
});

test("the hand made touches: the outcome, the whipsaw and the row's facts", () => {
  const { tab } = built();
  // the Asia high: the first side won its 1.5R, so the later reversal is not a whipsaw. On the 15m N2 was stopped, then the
  // 15m closed back inside at 08:45: a whipsaw on the 15m
  assert.deepStrictEqual(["outcome", "whipsaw", "whipsaw15", "firstSide", "firstSide15", "yours"].map((c) => tab.get(0, c)), [1, 0, 1, 1, 1, 1]);
  assert.strictEqual(tab.get(0, "sig_rev_N2"), tmin(T("2024-01-10T08:45")));
  // the 4H high 1010: broken at 07:55 (fill 1011, stop 1008), the high 1015.5 short of 1015.5 plus a tick, stopped at 08:08,
  // then the 5m close back inside at 08:10: a whipsaw
  const b = tab.block(1, "cont", "N1", "P1", 0);
  assert.deepStrictEqual([1010 + b.stopT * TICK, b.stopAt], [1008, tmin(T("2024-01-10T08:08"))]);
  assert.deepStrictEqual(["outcome", "whipsaw", "whipsaw15"].map((c) => tab.get(1, c)), [3, 1, 1]);
  assert.strictEqual(tab.get(1, "sig_rev_N1"), tmin(T("2024-01-10T08:10")));
  // a daily level's other side is the previous day's range (the PDL 940), its next level up the PDH 1030 (alive)
  assert.strictEqual(1010 + tab.get(1, "g3T") * TICK, 940);
  assert.strictEqual(1010 + tab.get(1, "g4T_cont_N1") * TICK, 1030);
  assert.strictEqual(X.playOf(tab, 1, "cont", "N1", "P1", 0, "G4").won, 0);
  // the facts
  assert.deepStrictEqual(["w", "wPlay", "rel", "levelKind", "levelName", "side", "tick", "minIntoWindow", "beyond5"].map((c) => tab.get(0, c)), [3, 3, 2, 1, 1, 1, 0.5, 31, 1]);
  assert.strictEqual(tab.get(0, "day"), (T("2024-01-10T00:00") - X.EPOCH) / DAY);
  assert.strictEqual(tab.get(0, "tTouch"), tmin(T("2024-01-10T07:31")));
  assert.strictEqual(tab.get(1, "levelName"), 13);
});

// rules.md 2026-10-27 03:15, rule 9: a bad print is cut for the stops, the N5 middle and the play
test("a bad print moves no stop and stops no trade", () => {
  const spiked = fixture().map((b) => (b.time === T("2024-01-10T08:10") ? Object.assign({}, b, { high: 1150 }) : b));
  const plain = built(), got = built(spiked);
  assert.strictEqual(got.ctx.badPrints, 1);
  const stopOf = (tab, r, side, st) => tab.get(r, "levelPrice") + tab.block(r, side, "N1", st, 0).stopT * TICK;
  assert.strictEqual(stopOf(got.tab, 0, "rev", "P1"), 1016, "the sweep stop stays past 1015.5, not past the 1150 print");
  // the 4H high's short fills at the 08:10 open: the print does not stop it in its first minute
  const a = plain.tab.block(1, "rev", "N1", "P1", 0), b = got.tab.block(1, "rev", "N1", "P1", 0);
  assert.strictEqual(b.stopAt, a.stopAt);
  assert.notStrictEqual(b.stopAt, tmin(T("2024-01-10T08:10")));
  // the cut wick is the larger range of the minutes beside it (08:09 high 1008), so the 15 minutes before 08:25 reach 1008
  assert.strictEqual(stopOf(got.tab, 0, "rev", "P2"), 1008.5);
  // the touch candle and its middle are untouched by a print elsewhere
  assert.strictEqual(got.tab.get(0, "limT_cont_N5"), plain.tab.get(0, "limT_cont_N5"));
  // once per context: a second prepare does not cut again
  X.prepare(got.ctx);
  assert.strictEqual(got.ctx.badPrints, 1);
});

test("the leg into the level: a 1H leg running away from the level gives no N8 and no G6", () => {
  const ctx = X.prepare(context());
  const up = X.legInto(ctx, 1, T("2024-01-10T07:31"));
  assert.deepStrictEqual(up, { from: 970, to: 1000 });
  assert.strictEqual(X.legInto(ctx, -1, T("2024-01-10T07:31")), null, "the leg up does not run into a low");
  assert.strictEqual(X.legInto(ctx, 1, T("2024-01-10T06:30")), null, "no 1H leg in the master row before 07:00");
  const low = { kind: "touch", level: `Asia low|${T("2024-01-10T05:00")}`, levelKind: "kz", name: "Asia low", price: 990, side: -1, w: 3, key: "London", day: "2024-01-10", rel: "within", kz: 3, kzDay: "2024-01-10", fromKz: null, tTouch: T("2024-01-10T07:31"), minIntoWindow: 31, close5: { t: T("2024-01-10T07:35"), price: 1002 }, beyond5: 0, close15: null, beyond15: null };
  const { rows, n } = X.build(context(), [low]), tab = X.tableOf(rows, n, X.COLS);
  assert.strictEqual(tab.block(0, "rev", "N8", "P1", 0).why, 5);
  assert.ok(Number.isNaN(tab.get(0, "g6aT")) && Number.isNaN(tab.get(0, "g6bT")));
});

test("the drawn gaps: fresh, not closed through, at least 0.25 ATR, the nearest per side per timeframe", () => {
  const t0 = T("2024-01-10T00:00"), b15 = [], b5 = [];
  const put = (i, o, h, l, c) => b15.push({ time: t0 + i * M15, open: o, high: h, low: l, close: c });
  for (let i = 0; i < 30; i++) put(i, 100, 100.5, 99.5, 100);
  put(30, 100, 101, 100, 101); put(31, 101, 104, 100.5, 104); put(32, 104, 105, 103, 104.5); // a bullish gap 101 to 103, known at 33
  for (let i = 33; i < 40; i++) put(i, 104.5, 105, 104, 104.5);
  put(40, 104.5, 104.5, 102.5, 103); // back into the gap at candle 40
  for (let i = 41; i < 50; i++) put(i, 103, 103.5, 102.8, 103);
  for (const b of b15) for (let k = 0; k < 3; k++) b5.push({ time: b.time + k * M5, open: b.open, high: b.high, low: b.low, close: b.close });
  const idx = X.drawnFvgIndex({ "15m": b15 }, b5), known = t0 + 33 * M15;
  assert.strictEqual(idx.query(known - MIN, 104.5).length, 0, "not drawn before its third candle closed");
  const g = idx.query(known, 104.5);
  assert.deepStrictEqual(g.map((x) => [x.tf, x.dir, x.lo, x.hi]), [["15m", 1, 101, 103]]);
  assert.strictEqual(idx.query(t0 + 40 * M15, 104.5).length, 1, "drawn up to the open of the 5m candle coming back into it");
  assert.strictEqual(idx.query(t0 + 40 * M15 + M5, 103).length, 0, "not fresh once a 5m candle came back");
  assert.strictEqual(X.nearestDrawnFvg(idx, known, 104.5, 1).hi, 103);
  assert.strictEqual(X.nearestDrawnFvg(idx, known, 104.5, -1), null);
  // a gap under 0.25 ATR is not drawn: the same pattern with a gap of 0.1 among candles 4 tall
  const tall = b15.slice(0, 30).map((b) => Object.assign({}, b, { high: 102, low: 98 }));
  tall.push({ time: t0 + 30 * M15, open: 100, high: 101, low: 100, close: 101 }, { time: t0 + 31 * M15, open: 101, high: 108, low: 101, close: 108 }, { time: t0 + 32 * M15, open: 108, high: 109, low: 101.1, close: 108 });
  assert.strictEqual(X.drawnFvgIndex({ "15m": tall }, []).query(t0 + 33 * M15, 108).length, 0);
});

test("the swing points are the labels the chart draws, confirmed by the candle", () => {
  const { b5 } = context(), sp = X.swingPointsOf(b5), labels = M.swingStructureSeries(b5, 10).labels;
  for (let j = 0; j < b5.length; j += 7) {
    const seen = labels.filter((l) => l.confirmedAt <= j), hi = seen.filter((l) => /^(HH|LH|High)$/.test(l.text)).pop(), lo = seen.filter((l) => /^(HL|LL|Low)$/.test(l.text)).pop();
    assert.ok(same(sp.lastHigh[j], hi ? hi.price : NaN) && same(sp.lastLow[j], lo ? lo.price : NaN), `candle ${j}`);
  }
});

test("G5 reads the 15m and 1H Liquidity Swings and the equal highs and lows, no 4H column", () => {
  const r = { liqAbove_15m: 2, liqAbove_1h: 1, eqhDist_own: 3, liqAbove_4h: 0.5 };
  const tab = { get: (i, name) => (name === "close" ? 100 : r[name] == null ? NaN : r[name]) };
  assert.ok(Math.abs(X.nearestLiquidity(tab, 0, 1) - 101) < 1e-9, "the 1H liquidity 1 percent above, not a 4H one");
});

test("the tick is the smallest positive price step of the first month", () => {
  const c = X.minutesOf([{ time: T("2024-01-10T00:00"), open: 100, high: 100.3, low: 99.9, close: 100.05 }, { time: T("2024-01-10T00:01"), open: 100.05, high: 100.1, low: 100, close: 100.1 }]);
  assert.strictEqual(X.tickOf(c, T("2024-01-10T00:00")), 0.05);
});

// rules.md 2026-10-27 05:05, rule 1: a stop is one tick past its extreme, never rounded to the tick grid. A coin whose prices
// sit between grid points (CRV after 2025-05-08: the first month's tick 0.001, prices in steps of 0.0001), here the fixture's
// half points read with a tick of 1
test("a stop is one tick past its extreme, never rounded to the tick grid", () => {
  const ctx = context(), tk = 1;
  ctx.tick = tk;
  const touches = [touchEvent(`Asia high|${T("2024-01-10T05:00")}`, "Asia high", 1000, 1, "kz", T("2024-01-10T07:31"), { t: T("2024-01-10T07:35"), price: 1002 }, { t: T("2024-01-10T07:45"), price: 1006 })];
  const { rows, n } = X.build(ctx, touches), tab = X.tableOf(rows, n, X.COLS);
  const stopOf = (side, st) => 1000 + tab.block(0, side, "N1", st, 0).stopT * tk;
  assert.ok(Math.abs(stopOf("rev", "P1") - 1016.5) < 1e-6, `P1 rev: 1015.5 plus one tick is 1016.5, not the grid's 1017 (got ${stopOf("rev", "P1")})`);
  assert.ok(Math.abs(stopOf("rev", "P3") - 1016.5) < 1e-6, "P3 rev: past the 5m High 1015.5 by one tick");
  assert.ok(Math.abs(stopOf("rev", "P5") - 1016.5) < 1e-6, "P5 rev: past the running extreme 1015.5 by one tick");
  assert.ok(Math.abs(stopOf("cont", "P1") - 994) < 1e-6, "P1 cont: the breakout low 995 minus one tick");
  // the risk follows the unrounded stop: the short's fill at 1000, risk 16.5 ticks
  const b = tab.block(0, "rev", "N1", "P1", 0);
  assert.ok(Math.abs((b.stopT - b.fillT) - 16.5) < 1e-6);
});

// the same rule on real prices: the sum 71.71 - 0.01 is 71.69999999999999 in floats. The stop is 71.7, so a 1m low at exactly
// 71.7 stops the trade in that minute, and a fill at the stop's price is no trade (LTC learning rows 8587 and 135)
test("a stop one tick past a real price carries no float error: a candle at the stop's price touches it", () => {
  assert.strictEqual(X.cleanPrice(71.71 - 0.01), 71.7);
  assert.strictEqual(X.cleanPrice(3.9992 + 0.0001), 3.9993);
  assert.strictEqual(X.cleanPrice(0.4175 - 0.001), 0.4165, "one tick past, not the grid's 0.417");
  const t0 = T("2024-01-10T08:00"), bar = (k, o, h, l, cl) => ({ time: t0 + k * MIN, open: o, high: h, low: l, close: cl });
  const c = X.minutesOf([bar(0, 71.8, 71.82, 71.78, 71.8), bar(1, 71.8, 71.81, 71.75, 71.76), bar(2, 71.76, 71.77, 71.7, 71.72), bar(3, 71.72, 71.73, 71.6, 71.65)]);
  // the stop as stopsOf builds it from a low of 71.71: the minute is the 08:02 candle that reaches 71.7
  const stop = X.cleanPrice(71.71 - 0.01);
  const b = X.playOne(c, { dir: 1, sigAt: t0, delay: 0, limit: NaN, stop, winClose: t0 + HOUR, tick: 0.01, level: 71.8 });
  assert.strictEqual(b.stopAt, tmin(t0 + 2 * MIN), "stopped by the low at exactly 71.7");
  const raw = X.playOne(c, { dir: 1, sigAt: t0, delay: 0, limit: NaN, stop: 71.71 - 0.01, winClose: t0 + HOUR, tick: 0.01, level: 71.8 });
  assert.strictEqual(raw.stopAt, tmin(t0 + 3 * MIN), "the float error alone moves the stop a minute later");
});

// rules.md 2026-10-31 13:30: an exchange silence (engine/silences.js) is a hole for every coin. A play that reaches one before
// it is decided is unknown (why 15), never unresolved, never "not filled", never a quiet market decided after it.
test("a play that reaches an exchange silence before it is decided is unknown", () => {
  const t0 = T("2024-01-10T08:00");
  // minutes 0 to 9 drift between 100 and 101, a silence from minute 10 to 39, then the price is at the target
  const rows = [];
  for (let i = 0; i < 10; i++) rows.push({ time: t0 + i * MIN, open: 100.5, high: 101, low: 100, close: 100.5 });
  for (let i = 40; i < 60; i++) rows.push({ time: t0 + i * MIN, open: 104, high: 104.5, low: 103.8, close: 104 });
  const c = X.minutesOf(rows);
  c.silences = [[t0 + 10 * MIN, t0 + 39 * MIN]];
  const base = { dir: 1, sigAt: t0, delay: 0, stop: 98, winClose: t0 + 2 * HOUR, tick: 0.5, level: 100 };
  const market = X.playOne(c, Object.assign({ limit: NaN }, base));
  assert.strictEqual(market.why, 0, "the market fills before the silence");
  assert.strictEqual(market.blindAt, tmin(t0 + 10 * MIN));
  assert.strictEqual(X.resolve(market, 1, 1.5).why, 15, "neither the stop nor the target before the silence");
  const limit = X.playOne(c, Object.assign({}, base, { limit: 99 }));
  assert.strictEqual(limit.why, 15, "a limit not filled before the silence is unknown, not 'not filled'");
  const inside = X.playOne(c, Object.assign({ limit: NaN }, base, { sigAt: t0 + 20 * MIN }));
  assert.strictEqual(inside.why, 15, "an order placed inside a silence is unknown");
  // the same minutes with the target reached before the silence keep their result
  rows[5] = { time: t0 + 5 * MIN, open: 100.5, high: 105, low: 100.4, close: 104 }; // 1.5R from the 100.5 fill is 104.25, one tick through it 104.75
  const c2 = X.minutesOf(rows);
  c2.silences = c.silences;
  const won = X.resolve(X.playOne(c2, Object.assign({ limit: NaN }, base)), 1, 1.5);
  assert.deepStrictEqual([won.why, won.won], [0, 1]);
  // no silence: the play runs across the minutes as before
  assert.ok(Number.isNaN(X.playOne(X.minutesOf(rows), Object.assign({ limit: NaN }, base)).blindAt));
});

// rules.md 2026-10-31 22:00 point 3: silencesFrom reads BTC and ETH. BTC silent from minute 10 to 12 with ETH silent too (a
// silence of 3 minutes), from 30 to 39 with ETH trading (none), and from 50 to 69 (15 or more, one whole). The range stops at
// the earlier of the two coins' last minute
test("the exchange's silences are 15 minutes of BTC or 3 minutes of BTC and ETH both", () => {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(":memory:"), t0 = T("2024-01-10T08:00");
  db.exec("CREATE TABLE m1 (pair TEXT, t INTEGER)");
  const ins = db.prepare("INSERT INTO m1 VALUES (?, ?)"), btcQuiet = (m) => (m >= 10 && m <= 12) || (m >= 30 && m <= 39) || (m >= 50 && m <= 69);
  for (let m = 0; m < 90; m++) {
    if (!btcQuiet(m)) ins.run("BTC", t0 + m * MIN);
    if (!(m >= 10 && m <= 12) && m < 85) ins.run("ETH", t0 + m * MIN);
    ins.run("ALGO", t0 + m * MIN);
  }
  const s = X.silencesFrom(db, t0, t0 + DAY);
  db.close();
  assert.deepStrictEqual(s, [[t0 + 10 * MIN, t0 + 12 * MIN], [t0 + 50 * MIN, t0 + 69 * MIN]]);
});

// FULL_RUN_PROMPT.md section 2, point 10: the builder plays on range trees for speed, so it is held to the one player's strict
// cases (fixtures/position-play-strict-cases.json, engine/position-play.js and server/lab_result.py). A case's holes are
// exchange silences here. The builder's own words for the player's: not filled (7) is "not triggered", a fill beyond the stop
// (14) or under 1.2R of a price target (11) is "no trade", unknown (15) is "unknown", unresolved in the candles (12) is "open",
// the target reached before the fill (10) is "cancelled". The builder always cancels on the target, and its limit lives to the
// window's close plus an hour: the player is asked for the same (cancelOnTarget, expiresAt).
test("the builder's play agrees with the one player on every strict case", () => {
  const P = require("../engine/position-play.js");
  const strict = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "fixtures", "position-play-strict-cases.json"), "utf8"));
  const base = strict.base, word = { 7: "not triggered", 10: "cancelled", 11: "no trade", 14: "no trade", 15: "unknown", 12: "open" };
  for (const k of strict.cases) {
    const tr = k.trade, at = (m) => base + m * MIN;
    const c = X.minutesOf(k.rows.map((r) => ({ time: at(r[0]), open: r[1], high: r[2], low: r[3], close: r[4] })));
    c.silences = k.holes.map(([a, b]) => [at(a), at(b)]);
    const sigAt = base + Math.round(tr.entryTime * MIN);
    const b = X.playOne(c, { dir: tr.side, sigAt, delay: 0, limit: tr.market ? NaN : tr.entry, stop: tr.stop, winClose: tr.expiresAt != null ? at(tr.expiresAt) - HOUR : at(100000), tick: strict.tick, level: tr.entry });
    const tgt = tr.targetR != null ? tr.targetR : { T: (tr.target - tr.entry) / strict.tick };
    const r = X.resolve(b, tr.side, tgt);
    const one = P.play(k.rows.map((x) => ({ time: at(x[0]), open: x[1], high: x[2], low: x[3], close: x[4] })), { side: tr.side, entryTime: sigAt, entry: tr.entry, stop: tr.stop, target: tr.target, targetR: tr.targetR, market: !!tr.market, cancelOnTarget: true, expiresAt: tr.expiresAt != null ? at(tr.expiresAt) : null }, c.silences, { strict: true, tick: strict.tick });
    const got = r.why ? word[r.why] || `why ${r.why}` : r.won ? "target" : "stop";
    assert.strictEqual(got, one.exit, k.name);
    if (!r.why) assert.ok(Math.abs(r.R - one.R) < 1e-3, `${k.name}: R ${r.R} against ${one.R}`);
    if (!r.why && !r.won) assert.strictEqual(EPOCH_MS(b.stopAt), one.at, `${k.name}: the stop's minute`);
  }
});
const EPOCH_MS = (m) => X.EPOCH + m * MIN;

// 2026-10-31: the bad print cut rebuilt the minutes and lost their silences, so on a coin with a bad print every play read
// across the exchange's stops as quiet minutes
test("the bad print cut keeps the exchange's silences", () => {
  const t0 = T("2024-01-10T08:00"), rows = [];
  for (let i = 0; i < 30; i++) rows.push({ time: t0 + i * MIN, open: 100, high: i === 5 ? 150 : 100.5, low: 99.5, close: 100 });
  const ctx = { c: X.minutesOf(rows) };
  ctx.c.silences = [[t0 + 40 * MIN, t0 + 60 * MIN]];
  X.cleanContext(ctx);
  assert.ok(ctx.badPrints > 0, "minute 5 is a bad print");
  assert.deepStrictEqual(ctx.c.silences, [[t0 + 40 * MIN, t0 + 60 * MIN]]);
});
