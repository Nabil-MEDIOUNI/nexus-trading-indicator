// The chart reading of the killzone research (research/autopsy/09_concepts/02_common/reading.js, SPEC section 3): every state
// coder on hand made values (the distance bands, the positions, the alignment count, the minute bands, the age, the range
// percentiles, the zones, the sequence codes), then one hand made touch in London on 2024-01-10 (the Asia high at 1010 taken at
// 08:07 UTC, 03:07 New York) with every factor's state worked out by hand from hand made master rows, candles and earlier
// touches, the rule that every value comes from the last 5m close at or before the touch minute (never the touch candle), and
// the cut rule: everything after the touch minute changed, every column known at the touch stays the same.
//   node --test cockpit/tests/concepts-reading.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const R = require("../research/autopsy/09_concepts/02_common/reading.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
const T = (s) => Date.parse(s + ":00Z");
const tmin = (t) => (t - R.EPOCH) / MIN;
const dnum = (day) => (Date.parse(day + "T00:00:00Z") - R.EPOCH) / DAY;
const pct = (p, close) => ((p - close) / close) * 100;

test("the state coders", () => {
  assert.deepStrictEqual([0.25, -0.25, 0.3, 0.5, 0.75, 1.0, 1.5, NaN].map(R.band), [3, 3, 2, 2, 1, 1, 0, 0]);
  assert.deepStrictEqual([-0.1, 0, 0.2, 0.5, 1, 1.2].map(R.posState), [0, 1, 1, 2, 2, 3]);
  assert.ok(Number.isNaN(R.posState(NaN)));
  // the alignment: how many of the four swings equal the majority sign
  assert.deepStrictEqual(R.alignOf([1, 1, 1, -1]), { count: 3, dir: 1 });
  assert.deepStrictEqual(R.alignOf([-1, -1, -1, -1]), { count: 4, dir: -1 });
  assert.deepStrictEqual(R.alignOf([1, -1, 1, -1]), { count: 2, dir: 0 });
  assert.deepStrictEqual(R.alignOf([1, 0, 0, -1]), { count: 1, dir: 0 });
  assert.deepStrictEqual(R.alignOf([0, 0, 0, 0]), { count: 0, dir: 0 });
  assert.deepStrictEqual(R.alignOf([-1, 0, -1, 1]), { count: 2, dir: -1 });
  assert.ok(Number.isNaN(R.alignOf([1, NaN, 1, 1]).count));
  assert.deepStrictEqual([R.agreeOf(1, 1), R.agreeOf(-1, 1), R.agreeOf(0, 0)], [1, 0, 1]);
  // the minute into the window: the first 30, the last 10, the middle, and a 30 minute window is all first
  assert.deepStrictEqual([[0, 90], [29, 90], [30, 90], [79, 90], [80, 90], [25, 30], [55, 60], [49, 60]].map(([m, l]) => R.minBandOf(m, l)), [1, 1, 2, 2, 3, 1, 3, 2]);
  assert.deepStrictEqual([0, 1, 3, 5, 6].map(R.weekdayOf), [2, 0, 0, 0, 1]);
  assert.deepStrictEqual([70, 70.1, 30, 29.9, 50].map(R.rsiState), [0, 1, 0, -1, 0]);
  assert.deepStrictEqual([1.5, 1.51, 0.2].map(R.volState), [0, 1, 0]);
  // the age: born at or before the day's open is yesterday, else under 15, 15 to 60, over 60 minutes
  const open = T("2024-01-10T01:00");
  assert.deepStrictEqual([T("2024-01-10T01:00"), T("2024-01-09T22:00"), T("2024-01-10T08:00"), T("2024-01-10T07:52"), T("2024-01-10T07:07"), T("2024-01-10T07:06")].map((b) => R.ageOf(b, T("2024-01-10T08:07"), open)), [4, 4, 1, 2, 2, 3]);
  // the range against the 20 before: the 33rd percentile of 1 to 20 is 7.27, the 67th 13.73
  const prev = Array.from({ length: 20 }, (_, k) => k + 1);
  assert.deepStrictEqual([7, 8, 13, 14].map((x) => R.rangeState(x, prev)), [1, 2, 2, 3]);
  assert.ok(Number.isNaN(R.rangeState(5, prev.slice(1))));
  // a zone against the level 1000: at the level within 0.25 percent (2.5), between the level and the reach of 5, neither
  assert.strictEqual(R.zoneState(1002.5, 1003, 1000, 1, 5), 1);
  assert.strictEqual(R.zoneState(996, 999, 1000, 1, 5), 1);
  assert.strictEqual(R.zoneState(1003, 1004, 1000, 1, 5), 2);
  assert.strictEqual(R.zoneState(1003, 1004, 1000, -1, 5), 0);
  assert.strictEqual(R.zoneState(996, 997, 1000, -1, 5), 2);
  assert.strictEqual(R.zoneState(1006, 1007, 1000, 1, 5), 0);
  assert.ok(Number.isNaN(R.zoneState(1003, 1004, 1000, 1, NaN)));
  assert.strictEqual(R.zoneState(NaN, NaN, 1000, 1, 5), 0);
  assert.deepStrictEqual([R.combine([0, 2, 1]), R.combine([0, 2]), R.combine([0, NaN]), R.combine([])], [1, 2, NaN, 0]);
  // the sequence: took the high and continued or reversed, the low the same with a minus, both, neither
  assert.deepStrictEqual([R.seqState(true, false, 1011, 1010, 990), R.seqState(true, false, 1009, 1010, 990), R.seqState(false, true, 989, 1010, 990), R.seqState(false, true, 991, 1010, 990), R.seqState(true, true, 1000, 1010, 990), R.seqState(false, false, 1000, 1010, 990)], [2, 1, -2, -1, 3, 0]);
});

// ---- the hand made touch: London 2024-01-10 (07:00 to 10:00 UTC), the Asia high at 1010 taken at 08:07 UTC
const { TT, scenario } = require("./concepts-reading-fixture.js");
const TARGET = 12;
function readRow(ctx, i = TARGET) {
  R.prepare(ctx);
  const out = new Float32Array(R.NC);
  R.readOne(ctx, i, out, 0);
  return Object.fromEntries(R.COLS.map((c, k) => [c, out[k]]));
}
const same = (a, b) => (Number.isNaN(a) && Number.isNaN(b)) || a === b;

test("every factor of the hand made touch, worked out by hand", () => {
  const ctx = scenario();
  assert.strictEqual(ctx.touches[TARGET].name, "Asia high");
  const row = readRow(ctx);
  // rTyp: the reversal P1 stops of London over the 20 days before, 30 ticks of 0.1 on 1000, 0.3 percent, so 1.5R reaches
  // 4.545 from 1010: continuation up to 1014.545, reversal down to 1005.455
  assert.ok(Math.abs(row.rTyp - 0.3) < 1e-6);
  const expect = {
    row5: ctx.tab5.times.indexOf(T("2024-01-10T08:00")),
    sw_1w: 1, sw_1d: 1, sw_4h: -1, sw_1h: 1, sw_15m: 1, in_1w: 1, in_1d: -1, in_4h: -1, in_1h: -1, in_15m: 1, ema_1w: 0, ema_1d: 1, ema_4h: -1, ema_1h: 1, ema_15m: 0,
    align: 3, alignDir: 1, agree_4h: 1, agree_1h: 0,
    dayPos: 2, todayPos: 2, boxPD: 2, boxPDBias: 0, dailyNear: 2,
    "fvg15m_cont": 1, "fvg15m_rev": 1, fvg1h_cont: 2, fvg1h_rev: 0, fvg4h_cont: 0, fvg4h_rev: 2, fvg1d_cont: 0, fvg1d_rev: 0,
    "sr15m_cont": 1, "sr15m_rev": 1, sr1h_cont: 0, sr1h_rev: 0, sr4h_cont: 1, sr4h_rev: 1,
    srReached: 1, srReachedSig_cont: 1, srReachedSig_rev: NaN,
    "liq15m_cont": 2, "liq15m_rev": 0, liq1h_cont: 0, liq1h_rev: 0,
    eq: 1, levelWith: 2, levelAgainst: 2, age: 3,
    w: 3, minBand: 2, seq_pNYPM: 0, seq_Asia: 2, seq_London: NaN, seq_NYAM: NaN, seq_Lunch: NaN, seq_NYPM: NaN,
    prevWin: 2, whipsaws: 1, weekday: 0, lastTake: 1,
    onTheWay: 1, moveFvg: 1, boxRange: 3, openRange: 1, vol: 1, volTouch: 0, rsi15: 1, rsiDiv: 0,
  };
  for (const [k, v] of Object.entries(expect)) assert.ok(same(row[k], v), `${k}: ${row[k]} against ${v}`);
  // every factor column of the file is covered by the hand made touch
  for (const f of R.FACTORS) for (const c of f.cols) assert.ok(c in expect, `${c} has no hand made state`);
  assert.strictEqual(R.FACTORS.length, 28);
});

test("the states that change with the hand made facts", () => {
  // the nearest level against the bias: the 1007.4 level touched after the touch counts (0.26 percent away, band 2), moved to
  // 1007.6 it is 0.24 percent away
  let ctx = scenario();
  ctx.levels[3].price = 1007.6; // 0.24 percent below 1010
  assert.strictEqual(readRow(ctx).levelAgainst, 3);
  // the move into the level left a gap the 5m chart draws (rule 2): none when the 1H gap is known an hour earlier (07:00, over
  // 30 minutes before the touch), none when a 5m candle came back into it (not fresh), and a 5m gap alone never counts
  const flat = (c) => c.b1h.forEach((b) => Object.assign(b, { open: 1000, high: 1000.5, low: 999.5, close: 1000 }));
  ctx = scenario(); flat(ctx);
  assert.strictEqual(readRow(ctx).moveFvg, 0, "no gap drawn, the 5m gap of 07:45 alone");
  ctx = scenario(); flat(ctx); ctx.gapAt(T("2024-01-10T04:00"));
  assert.strictEqual(readRow(ctx).moveFvg, 0, "the gap known at 07:00");
  ctx = scenario(); Object.assign(ctx.b5.find((b) => b.time === T("2024-01-10T08:00")), { low: 994 });
  assert.strictEqual(readRow(ctx).moveFvg, 0, "a 5m candle came back into the gap");
  assert.strictEqual(readRow(scenario()).moveFvg, 1);
  // the opening range broken down first
  ctx = scenario(); Object.assign(ctx.b5.find((b) => b.time === T("2024-01-10T07:35")), { low: 997, close: 998 });
  assert.strictEqual(readRow(ctx).openRange, 2);
  // the whipsaw of the Gap touch known only after the touch
  ctx = scenario(); ctx.ttRows[10].sig_rev_N1 = tmin(T("2024-01-10T08:08"));
  assert.strictEqual(readRow(ctx).whipsaws, 0);
  // the last take: the Asia touch reversed when the Gap touch's close came after the touch
  ctx = scenario(); ctx.ttRows[10].tSignal5 = tmin(T("2024-01-10T08:10"));
  assert.strictEqual(readRow(ctx).lastTake, 2);
  // the sequence: Asia closing under yesterday's New York PM high it took is a reversal
  ctx = scenario(); ctx.b5.find((b) => b.time === T("2024-01-10T04:55")).close = 1000.4;
  assert.strictEqual(readRow(ctx).seq_Asia, 1);
  // a level taken in the Gap with the bias
  ctx = scenario(); ctx.touches[10].side = 1;
  assert.strictEqual(readRow(ctx).prevWin, 1);
  // the RSI divergence of the 15m candles known in the 3 hours before the touch: a bear at a high is against the move
  ctx = scenario(); R.prepare(ctx);
  ctx.div15 = [{ kind: "bear", knownAt: TT - HOUR }]; ctx.divKnown = [TT - HOUR];
  let out = new Float32Array(R.NC); R.readOne(ctx, TARGET, out, 0);
  assert.strictEqual(out[R.CI.rsiDiv], -1);
  ctx.div15 = [{ kind: "bull", knownAt: TT - 2 * HOUR }]; ctx.divKnown = [TT - 2 * HOUR];
  out = new Float32Array(R.NC); R.readOne(ctx, TARGET, out, 0);
  assert.strictEqual(out[R.CI.rsiDiv], 1);
  ctx.div15 = [{ kind: "bull", knownAt: TT - 3 * HOUR }]; ctx.divKnown = [TT - 3 * HOUR];
  out = new Float32Array(R.NC); R.readOne(ctx, TARGET, out, 0);
  assert.strictEqual(out[R.CI.rsiDiv], 0);
  ctx.div15 = [{ kind: "bear", knownAt: TT + MIN }]; ctx.divKnown = [TT + MIN];
  out = new Float32Array(R.NC); R.readOne(ctx, TARGET, out, 0);
  assert.strictEqual(out[R.CI.rsiDiv], 0);
});

test("every value comes from the last 5m close at or before the touch minute, never the touch candle", () => {
  const ctx = scenario();
  const iOf = (s) => ctx.tab5.times.indexOf(T(s));
  // at 08:07 the 08:05 candle is forming: the row read is the 08:00 candle (closed at 08:05), its sw_1w 1, the touch candle's -1
  let row = readRow(ctx);
  assert.strictEqual(row.row5, iOf("2024-01-10T08:00"));
  assert.strictEqual(row.sw_1w, 1);
  // at 08:05 exactly the 08:00 candle has just closed and is still the one read
  ctx.touches[TARGET].tTouch = T("2024-01-10T08:05");
  row = readRow(ctx);
  assert.strictEqual(row.row5, iOf("2024-01-10T08:00"));
  // at 08:04 the 08:00 candle is forming, the 07:55 candle is read
  ctx.touches[TARGET].tTouch = T("2024-01-10T08:04");
  row = readRow(ctx);
  assert.strictEqual(row.row5, iOf("2024-01-10T07:55"));
  assert.ok(Number.isNaN(row.sw_1w));
  // the 15m row: at 08:07 the 07:45 candle (closed 08:00), its RSI 75
  ctx.touches[TARGET].tTouch = TT;
  assert.strictEqual(readRow(ctx).rsi15, 1);
});

test("the cut rule: everything after the touch minute changed, every column known at the touch stays the same", () => {
  const base = readRow(scenario());
  const ctx = scenario();
  const after = (t) => t + M5 > TT; // a 5m candle not closed by the touch minute
  ctx.tab5.times.forEach((t, r) => { if (after(t)) ctx.tab5.rows[r] = { close: 500, sw_1w: -1, sw_1d: -1, sw_4h: 1, sw_1h: -1, sw_15m: -1, in_4h: 1, dayPos: -3, todayPos: 9, relVol: 9, weekday: 6, srInside_1h: 1, srInside_4h: 1, fvgAbove_1h: 0.1, eqhDist_own: 0.1, liqAbove_1h: 0.05, pdlDist: 0.01, pdlTaken: 0 }; });
  ctx.tab15.times.forEach((t, r) => { if (t + M15 > TT) ctx.tab15.rows[r] = { close: 500, rsi: 5, fvgBelow_own: -0.01 }; });
  ctx.tab1d.times.forEach((t, r) => { if (t + DAY > TT) ctx.tab1d.rows[r] = { close: 500, fvgAbove_own: 0.01 }; });
  for (const b of ctx.b5) if (after(b.time)) Object.assign(b, { high: 2000, low: 10, close: 3 });
  ctx.fvg5.push({ dir: 1, knownAt: TT + MIN }, { dir: 1, knownAt: TT + 5 * MIN });
  ctx.touches[TARGET + 1].tTouch = TT + MIN; ctx.touches[TARGET + 1].w = 3;
  Object.assign(ctx.ttRows[TARGET + 1], { whipsaw: 1, tSignal5: tmin(TT + 2 * MIN), sig_cont_N1: tmin(TT + 3 * MIN) });
  ctx.levels.push({ id: "Y|1", price: 1010.1, born: TT + MIN, expire: TT + DAY, touch: null });
  const cut = readRow(ctx);
  let compared = 0;
  for (const c of R.COLS) {
    if (R.AT_SIGNAL.includes(c)) continue;
    assert.ok(same(base[c], cut[c]), `${c} changed: ${base[c]} then ${cut[c]}`);
    compared++;
  }
  assert.strictEqual(compared, R.NC - R.AT_SIGNAL.length);
  // the touch candle's own volume is known at its close: it does change, as the summary's atSignal says
  assert.notStrictEqual(base.volTouch, cut.volTouch);
});

// rules.md 2026-10-27 03:15, rule 8: the Daily chart's own S/R channel joins factor 12, the zone volume leaves factor 13
test("a Daily S/R channel the close sits in is reached, the 1H and 4H ones aside", () => {
  // 340 Daily candles swinging around 995 with peaks near 1007.4 and 1008.4: the Daily chart draws a channel 1007.434 to
  // 1008.429 around the 08:00 close of 1008
  const end = T("2024-01-10T00:00"), N = 340, wave = (j) => 995 + (Math.floor(j / 30) % 2 ? 13 : 12) * Math.sin((j * 2 * Math.PI) / 30), b1d = [];
  for (let i = 0; i < N; i++) { const c = wave(i), o = wave(i - 1); b1d.push({ time: end - (N - i) * DAY, open: o, high: Math.max(o, c) + 0.5, low: Math.min(o, c) - 0.5, close: c, volume: 1 }); }
  const no4h = (ctx) => { const r = ctx.tab5.rows[ctx.tab5.times.indexOf(T("2024-01-10T08:00"))]; delete r.srAbove_4h; delete r.srBelow_4h; };
  let ctx = scenario(); no4h(ctx);
  assert.strictEqual(readRow(ctx).srReached, 0, "no 1H or 4H channel reached and no Daily candles");
  ctx = scenario(); no4h(ctx); ctx.b1d = b1d;
  const row = readRow(ctx);
  assert.strictEqual(row.srReached, 1, "the close 1008 inside the Daily channel");
  assert.strictEqual(row.srReachedSig_cont, 1);
  const ch = R.dailyChannels(b1d, ctx.b5).at(TT).chans;
  assert.ok(ch.some((c) => Math.abs(c.lo - 1007.434) < 1e-3 && Math.abs(c.hi - 1008.429) < 1e-3), JSON.stringify(ch));
  assert.ok(!R.COLS.includes("liqVol15m") && !R.COLS.includes("liqVol1h"), "the zone volume has no column");
});

// item s2.5 (cut.md, 2026-10-27): the typical stop reads only the plays filled before the touch minute. A play of the day
// before can fill after the touch (a reversal signal at 00:05 UTC with no trade in that minute fills at 00:06), and a reading
// row claims every column known at the touch minute.
test("the typical stop reads only the plays filled before the touch minute", () => {
  const ctx = scenario();
  const late = (k, fillAt) => {
    ctx.touches.push({ level: `P4HL|${T("2024-01-09T20:00")}|${k}`, name: "P4HL", levelKind: "daily", side: -1, price: 1000, w: 3, day: "2024-01-09", tTouch: T("2024-01-09T23:50") });
    ctx.ttRows.push({ day: dnum("2024-01-09"), wPlay: 3, tick: 0.1, levelPrice: 1000, whipsaw: 0, firstSide: 1, rev_N1_P1_f0_why: 0, rev_N1_P1_f0_fill: tmin(fillAt), rev_N1_P1_f0_fillT: 0, rev_N1_P1_f0_stopT: 300 });
  };
  // ten plays of the day before with a 3 percent stop: five filled at the touch minute, five one minute after it
  for (let k = 0; k < 5; k++) { late(k, TT); late(5 + k, TT + MIN); }
  ctx.tt.n = ctx.ttRows.length;
  const row = readRow(ctx);
  assert.ok(Math.abs(row.rTyp - 0.3) < 1e-6, `rTyp ${row.rTyp}: the nine plays filled on the days before, none filled at or after the touch minute`);
  const base = readRow(scenario());
  assert.deepStrictEqual(Object.keys(base).filter((c) => !same(base[c], row[c])), [], "every column as without the late plays");
  // a play filled one minute before the touch minute does count
  const ctx2 = scenario();
  for (let k = 0; k < 10; k++) {
    ctx2.touches.push({ level: `P4HL|${T("2024-01-09T20:00")}|${k}`, name: "P4HL", levelKind: "daily", side: -1, price: 1000, w: 3, day: "2024-01-09", tTouch: T("2024-01-09T23:50") });
    ctx2.ttRows.push({ day: dnum("2024-01-09"), wPlay: 3, tick: 0.1, levelPrice: 1000, whipsaw: 0, firstSide: 1, rev_N1_P1_f0_why: 0, rev_N1_P1_f0_fill: tmin(TT - MIN), rev_N1_P1_f0_fillT: 0, rev_N1_P1_f0_stopT: 300 });
  }
  ctx2.tt.n = ctx2.ttRows.length;
  assert.ok(Math.abs(readRow(ctx2).rTyp - 3) < 1e-6);
});

// item s2.5: the build reads the touch table through slim(TT_COLS), so every column prepare and readOne read must be in it (the
// first rebuild of 2026-10-27 04:26 left the fill minute out and every typical stop was NaN)
test("the touch table as the build slims it gives the same row as the full table", () => {
  const full = readRow(scenario());
  const ctx = scenario();
  ctx.tt = R.slim(ctx.tt, R.TT_COLS);
  const got = readRow(ctx);
  assert.ok(Math.abs(got.rTyp - 0.3) < 1e-6, `rTyp ${got.rTyp}`);
  assert.deepStrictEqual(R.COLS.filter((c) => !same(full[c], got[c])), []);
});
