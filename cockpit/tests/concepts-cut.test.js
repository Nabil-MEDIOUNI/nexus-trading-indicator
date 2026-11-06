// The cut test harness of the killzone research (research/autopsy/09_concepts/02_common/cut.js, SPEC section 4) on hand made
// data: the candles a feed holds at the cut (the forming candle rebuilt from the minutes before it), the master table read
// only to the cut, a deciding close after the cut expected as unknown, the comparison counting a changed, a missing and an
// extra value, the seeded draw, and on three days of hand made minutes the events rebuilt from cut candles equal to the full
// build's events known before the cut, while a planted leak (the uncut candles fed to the cut build) is counted.
//   node --test cockpit/tests/concepts-cut.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const C = require("../research/autopsy/09_concepts/02_common/cut.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");

const MIN = 60000, M5 = 5 * MIN;
const T = (s) => Date.parse(s + ":00Z");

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

test("cutBars keeps the closed candles and rebuilds the forming one from the minutes before the cut", () => {
  const m1 = walk(T("2026-03-02T00:00"), T("2026-03-02T01:00"));
  const b5 = E.aggregate(m1, M5);
  const cut = T("2026-03-02T00:13");
  const got = C.cutBars(b5, M5, m1, cut);
  assert.strictEqual(got.length, 3);
  assert.deepStrictEqual(got.slice(0, 2), b5.slice(0, 2));
  const mins = m1.filter((m) => m.time >= T("2026-03-02T00:10") && m.time < cut);
  const f = got[2];
  assert.strictEqual(f.time, T("2026-03-02T00:10"));
  assert.strictEqual(f.open, mins[0].open);
  assert.strictEqual(f.close, mins[mins.length - 1].close);
  assert.strictEqual(f.high, Math.max(...mins.map((m) => m.high)));
  assert.strictEqual(f.low, Math.min(...mins.map((m) => m.low)));
  assert.notStrictEqual(f.close, b5[2].close, "the forming candle is not the full candle");
  // a cut on a boundary leaves no forming candle
  assert.deepStrictEqual(C.cutBars(b5, M5, m1, T("2026-03-02T00:15")), b5.slice(0, 3));
});

test("cutTable reads only the rows closed by the cut", () => {
  const times = [0, 1, 2, 3].map((k) => T("2026-03-02T00:00") + k * M5);
  const tab = { n: 4, time: (r) => times[r], get: (r) => r + 1 };
  const cut = T("2026-03-02T00:10") + MIN;
  const ct = C.cutTable(tab, M5, cut);
  assert.strictEqual(ct.n, 2);
  assert.strictEqual(ct.get(1, "x"), 2);
  assert.ok(Number.isNaN(ct.get(2, "x")));
});

test("knownBy blanks a deciding close after the cut and keeps one before it", () => {
  const e = { kind: "touch", level: "a", close5: { t: 100, price: 1 }, beyond5: 1, close15: { t: 300, price: 2 }, beyond15: 0 };
  const k = C.knownBy(e, 200);
  assert.deepStrictEqual(k.close5, { t: 100, price: 1 });
  assert.strictEqual(k.close15, null);
  assert.strictEqual(k.beyond15, null);
  assert.strictEqual(e.beyond15, 0, "the event itself is not changed");
});

test("compareEvents counts a changed value, a missing event and an extra event", () => {
  const a = [{ kind: "level", id: "L1", price: 10, born: 1 }, { kind: "level", id: "L2", price: 11, born: 1 }];
  assert.strictEqual(C.compareEvents(a, a.map((x) => Object.assign({}, x)), 5).differ, 0);
  const b = [{ kind: "level", id: "L1", price: 10.5, born: 1 }, { kind: "level", id: "L3", price: 12, born: 1 }];
  const r = C.compareEvents(a, b, 5);
  assert.strictEqual(r.missing, 1);
  assert.strictEqual(r.extra, 1);
  assert.strictEqual(r.differ, 1 + 4 + 4);
});

test("compareRow holds NaN equal to NaN and counts the cut and the control apart", () => {
  const ci = { a: 0, b: 1 };
  const full = [1, NaN], cut = [1, NaN], ctl = [2, NaN];
  const r = C.compareRow(["a", "b"], ci, full, cut, ctl);
  assert.strictEqual(r.compared, 2);
  assert.strictEqual(r.differ, 0);
  assert.strictEqual(r.controlDiffer, 1);
  assert.strictEqual(C.compareRow(["a"], ci, full, null, null).differ, 1, "a row not rebuilt counts as differing");
});

test("a market fill after a minute without a trade is known only once its traded minute is inside the cut", () => {
  // the touch: a 5m signal at minute 100 on the continuation side, N1 P1 filled at the next open, the cut at minute 101
  const v = { side: 1, firstSide: 1, tSignal5: 100, sig_cont_N1: 100, cont_N1_P1_f0_why: 0, cont_N1_P1_f0_fill: 100, cont_N1_P1_f0_stopT: -5 };
  const g = (name) => (name in v ? v[name] : NaN);
  const traded = C.touchKnown(g, 101);
  assert.ok(traded.includes("cont_N1_P1_f0_why") && traded.includes("cont_N1_P1_f0_fill") && traded.includes("yours"));
  // the minutes 100 and 101 hold no trade: the fill is at minute 102, after the cut, its block and the touch's yours unknown
  const gap = C.touchKnown(g, 101, (m) => (m < 102 ? 102 : m));
  assert.ok(gap.includes("cont_N1_P1_f0_stopT"), "the stop is set at the signal");
  assert.ok(!gap.includes("cont_N1_P1_f0_why") && !gap.includes("cont_N1_P1_f0_fill") && !gap.includes("yours"));
});

test("the cut minutes keep the exchange's silences known by the cut, so a play blinded by one stays blinded", () => {
  // build 1, ALGO touch 3209 and BTC touch 10130: the cut minutes had no silences, so a reversal play the full build stops at
  // a silence (why 15) filled after it in the cut rebuild and moved the typical stop and the whipsaw count
  const X = require("../research/autopsy/09_concepts/02_common/touches.js");
  const all = walk(T("2026-03-02T00:00"), T("2026-03-02T03:00"));
  const silence = [T("2026-03-02T00:31"), T("2026-03-02T00:50")];
  const m1 = all.filter((m) => m.time < silence[0] || m.time > silence[1]);
  const full = X.minutesOf(m1);
  full.silences = [silence];
  const cut = T("2026-03-02T01:30");
  const c = C.touchContextAt({ c: full, tick: 0.001, windows: new Map() }, m1, [], cut).c;
  assert.strictEqual(c.n, m1.filter((m) => m.time < cut).length);
  assert.deepStrictEqual(c.silences, [silence]);
  const play = { dir: 1, sigAt: T("2026-03-02T00:30"), delay: 1, limit: NaN, stop: 90, winClose: T("2026-03-02T01:00"), tick: 0.001, level: 100 };
  assert.strictEqual(X.playOne(full, play).why, 15);
  assert.deepStrictEqual(X.playOne(c, play), X.playOne(full, play));
  // a silence still running at the cut is cut there, kept only while it is long enough to be one (engine/silences.js)
  assert.deepStrictEqual(C.cutMinutes([], [silence], T("2026-03-02T00:46")).silences, [[silence[0], T("2026-03-02T00:45")]]);
  assert.deepStrictEqual(C.cutMinutes([], [silence], T("2026-03-02T00:40")).silences, []);
});

test("the cut touch context keeps the coin's tick, never one estimated from the minutes before the cut", () => {
  // build 1, JTO touch 6 in the set's first month: the minutes before the cut moved in steps of 0.00003 only, the tick read
  // from them was three times the coin's and every value in ticks of the touch row was a third of the full one
  const X = require("../research/autopsy/09_concepts/02_common/touches.js");
  const m1 = [0, 3, 6, 9, 12, 15].map((k, i) => ({ time: T("2026-03-02T00:00") + i * MIN, open: 1 + k * 1e-5, high: 1 + k * 1e-5, low: 1 + k * 1e-5, close: 1 + k * 1e-5 }));
  const full = X.minutesOf(m1);
  const got = C.touchContextAt({ c: full, tick: 0.00001, from: m1[0].time, windows: new Map() }, m1, [], T("2026-03-02T00:04"));
  assert.ok(X.tickOf(got.c, m1[0].time) > 0.00001, "the minutes before the cut alone give a coarser step");
  assert.strictEqual(got.tick, 0.00001);
});

test("a touch is drawn only when the close its touch row reads is there: a touch before a killzone reads the killzone's close", () => {
  // build 1, JTO touch 3573: a NYAM low touched before Lunch with a 5m close in its own window but none in the killzone, whose
  // touch row has no 5m signal, crashed the 300 draw
  const before = { rel: "before", close5: { t: 1, price: 1 }, kzClose5: null };
  const beforeKz = { rel: "before", close5: null, kzClose5: { t: 1, price: 1 } };
  const inside = { rel: "in", close5: { t: 1, price: 1 }, kzClose5: null };
  const none = { rel: "in", close5: null, kzClose5: { t: 1, price: 1 } };
  assert.deepStrictEqual(C.eligibleOf([before, beforeKz, inside, none]), [1, 2]);
});

test("the draw is seeded, distinct and the same on every run", () => {
  const list = Array.from({ length: 100 }, (_, i) => i);
  const a = C.draw(list, 20, C.SEED), b = C.draw(list, 20, C.SEED);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(new Set(a).size, 20);
  assert.notDeepStrictEqual(a, C.draw(list, 20, C.SEED + 1));
});

test("the events rebuilt from cut candles equal the events known before the cut, and a planted leak is counted", () => {
  const start = T("2026-03-02T00:00"), end = T("2026-03-06T00:00"), from = T("2026-03-03T00:00"), to = end;
  const m1 = walk(start, end);
  const c = { m1 };
  for (const [tf, ms] of Object.entries(E.TFS)) c[tf] = E.aggregate(m1, ms);
  const full = E.build(c, { from, to }).events;
  assert.ok(full.some((e) => e.kind === "touch"), "the hand made days hold a touch");
  for (const cut of [T("2026-03-04T13:36"), T("2026-03-05T08:01")]) {
    const known = full.filter((e) => e.knownAt < cut);
    const m1c = m1.filter((m) => m.time < cut), cc = { m1: m1c };
    for (const [tf, ms] of Object.entries(E.TFS)) cc[tf] = C.cutBars(c[tf], ms, m1, cut);
    const res = C.compareEvents(known, E.build(cc, { from, to, now: cut }).events, cut);
    assert.ok(res.compared > 1000);
    assert.strictEqual(res.differ, 0, JSON.stringify(res.diffs.slice(0, 3)));
    // the leak: the whole minutes and candles fed to the cut build, its events read past the cut
    const leak = C.compareEvents(known, E.build(c, { from, to }).events, cut);
    assert.ok(leak.differ > 0, "the leak is counted");
  }
});

test("an lturn block stopped by a fill through the stop (why 14 of playOne) is known only by its signal side at the CHoCH close", () => {
  // build 2, BTC touch 1093 and ALGO touch 93: a limit filled after the CHoCH by a gap past its stop (why 14, preFillFavT
  // set) was compared whole, the cut rebuild saw no fill yet (why 7 or 13)
  const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");
  const v = { side: 1, rowWhy: 0, tChoch: 100 };
  const put = (key, o) => { for (const [f, x] of Object.entries(o)) v[`${key}_${f}`] = x; };
  put("T1_E1_W1_P1", { why: 14, limT: 5, stopT: 10, sig: 100 }); // the limit at or past the stop: decided at the signal
  put("T1_E2_W1_P1", { why: 14, limT: 20, stopT: 10, sig: 100, preFillFavT: 30 }); // filled through the stop later
  put("T1_E4_W0_P1", { why: 14, limT: NaN, stopT: 10, sig: 100 }); // a market filled at the first traded minute
  put("T1_E3_W1_P1", { why: 9, limT: 20, stopT: NaN, sig: 100 }); // no stop: decided at the signal
  const g = (name) => (name in v ? v[name] : NaN);
  const cols = new Set(C.lturnKnown(g, 101));
  assert.ok(cols.has("T1_E1_W1_P1_why") && cols.has("T1_E1_W1_P1_preFillFavT"));
  assert.ok(cols.has("T1_E3_W1_P1_why"));
  assert.ok(cols.has("T1_E2_W1_P1_stopT") && cols.has("T1_E2_W1_P1_limT"), "the signal side is known");
  assert.ok(!cols.has("T1_E2_W1_P1_why") && !cols.has("T1_E2_W1_P1_preFillFavT"), "the fill is after the cut");
  assert.ok(cols.has("T1_E4_W0_P1_why"), "the market fills in minute 100, inside the cut");
  const gap = new Set(C.lturnKnown(g, 101, (m) => (m < 103 ? 103 : m)));
  assert.ok(!gap.has("T1_E4_W0_P1_why") && gap.has("T1_E4_W0_P1_stopT"), "no trade until minute 103: the market fill is after the cut");
  assert.ok(!cols.has("T2_E1_W1_P1_why"), "the second trade is never known by the cut");
  assert.ok(LT.FACTS.every((f) => cols.has(f)));
});

test("the lturn context at the cut knows the clock reached the cut when the minutes before it held no trade", () => {
  // build 2, ALGO touch 93: no trade in the 4 minutes before the CHoCH close, the horizon read from the last minute held was
  // before the close, the CHoCH was dropped and the row read "the candles end" (rowWhy 2)
  const m1 = walk(T("2026-03-02T00:00"), T("2026-03-02T02:00")).filter((m) => m.time < T("2026-03-02T00:56") || m.time >= T("2026-03-02T01:05"));
  const b5 = E.aggregate(m1, M5), cut = T("2026-03-02T01:01");
  const ctx = C.lturnContextAt({ coin: "BTC", set: "learning", from: T("2026-03-02T00:00"), to: T("2026-03-03T00:00"), m1, silences: [], b5, b15: E.aggregate(m1, 15 * MIN), tabs: {}, tick: 0.001 }, [], cut);
  assert.strictEqual(ctx.c.time[ctx.c.n - 1], T("2026-03-02T00:55"));
  assert.strictEqual(ctx.horizon, cut);
});

// rules.md 2026-10-31 22:00 point 4: the cut test covers the liquidity turn table. On four days of hand made minutes the rows of
// a few takes rebuilt from the candles cut at each CHoCH close plus one minute equal the full build's, and a planted leak (a
// builder that stores the close of the minute an hour after the CHoCH as the CHoCH candle's close) is counted on every row,
// while the control (the same builder on the uncut candles) agrees with the stored rows
test("the liquidity turn rows rebuilt from cut candles equal the full build's, and a planted leak in an lturn value is counted", () => {
  const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");
  const X = require("../research/autopsy/09_concepts/02_common/touches.js");
  const Fe = require("../engine/features.js");
  const HOUR = 60 * MIN, start = T("2026-03-01T00:00"), end = T("2026-03-08T00:00"), from = T("2026-03-03T00:00"), to = T("2026-03-06T00:00");
  const m1 = walk(start, end), c = { m1 };
  for (const [tf, ms] of Object.entries(E.TFS)) c[tf] = E.aggregate(m1, ms);
  const events = E.build(c, { from, to }).events, raw = {};
  for (const tf of Object.keys(LT.TAB_COLS)) raw[tf] = Fe.table(c, tf);
  const tabs = LT.slimAll(raw), tick = 0.001;
  const ctxOf = () => LT.contextOf({ coin: "BTC", set: "learning", from, to, c: X.minutesOf(m1), b5: c["5m"], b15: c["15m"], tabs, events, tick });
  const full = LT.build(ctxOf()), control = LT.prepare(ctxOf());
  const src = { coin: "BTC", set: "learning", from, to, m1, silences: [], b5: c["5m"], b15: c["15m"], tabs, tick };
  const eventsAt = (cut) => { const cc = { m1: m1.filter((m) => m.time < cut) }; for (const [tf, ms] of Object.entries(E.TFS)) cc[tf] = C.cutBars(c[tf], ms, m1, cut); return E.build(cc, { from, to, now: cut }).events; };
  // the rows of the first four takes with a CHoCH, each take with all its rows (its windows, timeframes, plays and AnyH or AnyL)
  const row = (r) => full.rows.slice(r * LT.NC, (r + 1) * LT.NC), byTake = new Map();
  for (let r = 0; r < full.n; r++) { const g = row(r), k = `${g[LT.CI.tTake]}|${g[LT.CI.levelPrice]}`; if (!byTake.has(k)) byTake.set(k, []); byTake.get(k).push(g); }
  const takes = [...byTake.values()].filter((rs) => rs.some((g) => g[LT.CI.rowWhy] === 0)).slice(0, 4);
  assert.strictEqual(takes.length, 4, "the hand made days hold four takes with a CHoCH");
  const rows = takes.flat();
  const res = C.lturnCheck({ src, rows, control, eventsAt });
  assert.ok(res.rows > 8 && res.compared > 5000, `${res.rows} rows, ${res.compared} values`);
  assert.strictEqual(res.missing, 0);
  assert.strictEqual(res.differ, 0, JSON.stringify(res.diffs.slice(0, 3)));
  assert.strictEqual(res.controlDiffer, 0);
  // the leak: the stored rows and the rebuilds made by a builder that reads an hour past the CHoCH
  const leaky = (ctx, sp, tf, play, out, off, counts) => {
    LT.rowOf(ctx, sp, tf, play, out, off, counts);
    const tC = out[off + LT.CI.tChoch];
    if (Number.isNaN(tC)) return;
    const j = ctx.c.idx(X.EPOCH + tC * MIN + HOUR);
    out[off + LT.CI.cCloseT] = j < ctx.c.n ? (ctx.c.close[j] - out[off + LT.CI.levelPrice]) / ctx.tick : NaN;
  };
  const stored = rows.map((g) => C.lturnRowOf(control, (name) => g[LT.CI[name]], leaky));
  const leak = C.lturnCheck({ src, rows: stored, control, eventsAt, rowOf: leaky });
  assert.strictEqual(leak.differ, res.rows, "the leaked value differs on every row with a CHoCH");
  assert.ok(leak.diffs.every((d) => d.col === "cCloseT"));
  assert.strictEqual(leak.controlDiffer, 0, "the control reads the same uncut candles as the stored rows");
  // the probe: the candles cut 4 minutes before each CHoCH close, the CHoCH itself is missing from the rebuild
  assert.ok(C.lturnCheck({ src, rows, control, eventsAt, probe: true }).differ > res.rows);
});

// rules.md 2026-11-01 15:40 point 1 (task 3.12): the cut test covers the part LTX, the 1m and 4H CHoCH. On the same seeded walk
// with two exchange silences the coin trades through (a BTC silence of 31 minutes running across a 1m CHoCH close, and a BTC
// and ETH silence of 6 minutes the day before), the rows of the takes with a CHoCH rebuilt from the candles cut at each CHoCH
// close plus one minute equal the full build's, a planted leak is counted on every row and the probe sees the cut
test("the LTX rows (1m and 4H CHoCH) rebuilt from cut candles equal the full build's, with silences as holes, and a planted leak is counted", () => {
  const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");
  const X = require("../research/autopsy/09_concepts/02_common/touches.js");
  const Fe = require("../engine/features.js");
  const HOUR = 60 * MIN, start = T("2026-03-01T00:00"), end = T("2026-03-08T00:00"), from = T("2026-03-03T00:00"), to = T("2026-03-06T00:00");
  const m1 = walk(start, end), c = { m1 };
  for (const [tf, ms] of Object.entries(E.TFS)) c[tf] = E.aggregate(m1, ms);
  const events = E.build(c, { from, to }).events, raw = {};
  for (const tf of Object.keys(LT.TAB_COLS)) raw[tf] = Fe.table(c, tf);
  const tabs = LT.slimAll(raw), tick = 0.001, tfs = LT.LTX_TFS;
  const ctxOf = (silences) => { const mc = X.minutesOf(m1); mc.silences = silences; return LT.contextOf({ coin: "SOL", set: "learning", from, to, c: mc, b5: c["5m"], b15: c["15m"], b4h: c["4h"], tabs, events, tick, tfs }); };
  // the silences placed on the first 1m CHoCH of the second day, read without silences
  const plain = LT.build(ctxOf([])), tab0 = LT.tableOf(plain.rows, plain.n, LT.COLS);
  let t = null;
  for (let r = 0; r < tab0.n && t == null; r++) if (tab0.get(r, "chochTf") === 1 && tab0.get(r, "rowWhy") === 0 && X.EPOCH + tab0.get(r, "tChoch") * MIN > from + 24 * HOUR) t = X.EPOCH + tab0.get(r, "tChoch") * MIN;
  assert.ok(t, "the walk holds a 1m CHoCH on its second day");
  const silences = [[t - 30 * HOUR, t - 30 * HOUR + 5 * MIN], [t - 10 * MIN, t + 20 * MIN]];
  Object.defineProperty(silences, "bothSilent", { value: [[t - 30 * HOUR, t - 30 * HOUR + 5 * MIN]], enumerable: false });
  const full = LT.build(ctxOf(silences)), control = LT.prepare(ctxOf(silences));
  const sha1 = (rows) => require("crypto").createHash("sha1").update(Buffer.from(rows.buffer)).digest("hex");
  assert.notStrictEqual(sha1(full.rows), sha1(plain.rows), "the silences change the 1m rows");
  const src = { coin: "SOL", set: "learning", from, to, m1, silences, b5: c["5m"], b15: c["15m"], b4h: c["4h"], tabs, tick, tfs };
  const eventsAt = (cut) => { const cc = { m1: m1.filter((m) => m.time < cut) }; for (const [tf, ms] of Object.entries(E.TFS)) cc[tf] = C.cutBars(c[tf], ms, m1, cut); return E.build(cc, { from, to, now: cut }).events; };
  // every take with a CHoCH row on 4H, and those with a 1m CHoCH within a day of the silence, each take with all its rows
  const row = (r) => full.rows.slice(r * LT.NC, (r + 1) * LT.NC), byTake = new Map();
  for (let r = 0; r < full.n; r++) { const g = row(r), k = `${g[LT.CI.tTake]}|${g[LT.CI.levelPrice]}`; if (!byTake.has(k)) byTake.set(k, []); byTake.get(k).push(g); }
  const near = (g) => Math.abs(X.EPOCH + g[LT.CI.tChoch] * MIN - t) < 24 * HOUR;
  const takes = [...byTake.values()].filter((rs) => rs.some((g) => g[LT.CI.rowWhy] === 0 && (g[LT.CI.chochTf] === 240 || near(g))));
  const rows = takes.flat();
  const tf4 = rows.filter((g) => g[LT.CI.rowWhy] === 0 && g[LT.CI.chochTf] === 240).length, tf1 = rows.filter((g) => g[LT.CI.rowWhy] === 0 && g[LT.CI.chochTf] === 1).length;
  assert.ok(tf4 > 0 && tf1 > 4, `${tf1} 1m rows and ${tf4} 4H rows with a CHoCH`);
  const res = C.lturnCheck({ src, rows, control, eventsAt });
  assert.ok(res.rows > 8 && res.compared > 5000, `${res.rows} rows, ${res.compared} values`);
  assert.strictEqual(res.missing, 0);
  assert.strictEqual(res.differ, 0, JSON.stringify(res.diffs.slice(0, 3)));
  assert.strictEqual(res.controlDiffer, 0);
  // the leak: the stored rows and the rebuilds made by a builder that reads an hour past the CHoCH
  const leaky = (ctx, sp, tf, play, out, off, counts) => {
    LT.rowOf(ctx, sp, tf, play, out, off, counts);
    const tC = out[off + LT.CI.tChoch];
    if (Number.isNaN(tC)) return;
    const j = ctx.c.idx(X.EPOCH + tC * MIN + HOUR);
    out[off + LT.CI.cCloseT] = j < ctx.c.n ? (ctx.c.close[j] - out[off + LT.CI.levelPrice]) / ctx.tick : NaN;
  };
  const stored = rows.map((g) => C.lturnRowOf(control, (name) => g[LT.CI[name]], leaky));
  const leak = C.lturnCheck({ src, rows: stored, control, eventsAt, rowOf: leaky });
  assert.strictEqual(leak.differ, res.rows, "the leaked value differs on every row with a CHoCH");
  assert.strictEqual(leak.controlDiffer, 0);
  // the probe: the candles cut 4 minutes before each CHoCH close, the CHoCH itself is missing from the rebuild
  assert.ok(C.lturnCheck({ src, rows, control, eventsAt, probe: true }).differ > res.rows);
});

// task 3.8: the cut test covers the parts LTA, LTAX, LTH and LTHX. On the same seeded walk the rows of a few takes of each part
// (a box, a standing level and chart levels for LTA, the 20 levels of 1H and 4H for LTH) rebuilt from the candles cut at each
// CHoCH close plus one minute equal the full build's, the chart levels made again from the cut candles, a planted leak is
// counted on every row and the probe sees the cut
for (const part of ["LTA", "LTAX", "LTH", "LTHX"]) {
  test(`the ${part} rows rebuilt from cut candles equal the full build's, and a planted leak is counted`, () => {
    const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");
    const X = require("../research/autopsy/09_concepts/02_common/touches.js");
    const Fe = require("../engine/features.js");
    // LTA one day (its ten windows), LTH three (its 1H and 4H chart levels are taken more rarely)
    const base = LT.BASE_OF[part], HOUR = 60 * MIN, start = T("2026-03-01T00:00"), end = T("2026-03-08T00:00"), from = T("2026-03-03T00:00"), to = T(base === "LTA" ? "2026-03-04T00:00" : "2026-03-06T00:00");
    const m1 = walk(start, end), c = { m1 };
    for (const [tf, ms] of Object.entries(E.TFS)) c[tf] = E.aggregate(m1, ms);
    const events = E.build(c, { from, to }).events, raw = {};
    for (const tf of Object.keys(LT.TAB_COLS)) raw[tf] = Fe.table(c, tf);
    const tabs = LT.slimAll(raw), tick = 0.001, tfs = LT.PARTS[part].tfs;
    const src = { coin: "BTC", set: "learning", from, to, m1, silences: [], b5: c["5m"], b15: c["15m"], b1h: c["1h"], b4h: c["4h"], b1d: c["1d"], tabs, tick, tfs, base };
    const ctxOf = () => LT.contextOf(Object.assign({}, src, { c: X.minutesOf(m1), events }));
    const full = LT.build(ctxOf()), control = LT.prepare(ctxOf());
    const eventsAt = (cut) => { const cc = { m1: m1.filter((m) => m.time < cut) }; for (const [tf, ms] of Object.entries(E.TFS)) cc[tf] = C.cutBars(c[tf], ms, m1, cut); return E.build(cc, { from, to, now: cut }).events; };
    // each level kind's first take with a CHoCH (LTA: a box 1, a standing level 2, a chart level 3, a swing point 4), each with all
    // its rows, and two more takes
    const row = (r) => full.rows.slice(r * LT.NC, (r + 1) * LT.NC), byTake = new Map();
    for (let r = 0; r < full.n; r++) { const g = row(r), k = `${g[LT.CI.tTake]}|${g[LT.CI.levelPrice]}`; if (!byTake.has(k)) byTake.set(k, []); byTake.get(k).push(g); }
    const withChoch = [...byTake.values()].filter((rs) => rs.some((g) => g[LT.CI.rowWhy] === 0)), picked = new Set();
    for (const kind of [1, 2, 3, 4]) { const t = withChoch.find((rs) => rs[0][LT.CI.levelKind] === kind); if (t) picked.add(t); }
    for (const t of withChoch) { if (picked.size >= 6) break; picked.add(t); }
    const kinds = new Set([...picked].map((rs) => rs[0][LT.CI.levelKind]));
    assert.deepStrictEqual([...kinds].sort(), base === "LTA" ? [1, 2, 3, 4] : [2, 3, 4], `${part}: the level kinds`);
    const rows = [...picked].flat();
    const res = C.lturnCheck({ src, rows, control, eventsAt });
    assert.ok(res.rows >= 6 && res.compared > 4000, `${res.rows} rows, ${res.compared} values`);
    assert.strictEqual(res.missing, 0);
    assert.strictEqual(res.differ, 0, JSON.stringify(res.diffs.slice(0, 3)));
    assert.strictEqual(res.controlDiffer, 0);
    // the leak: the stored rows and the rebuilds made by a builder that reads an hour past the CHoCH
    const leaky = (ctx, sp, tf, play, out, off, counts) => {
      LT.rowOf(ctx, sp, tf, play, out, off, counts);
      const tC = out[off + LT.CI.tChoch];
      if (Number.isNaN(tC)) return;
      const j = ctx.c.idx(X.EPOCH + tC * MIN + HOUR);
      out[off + LT.CI.cCloseT] = j < ctx.c.n ? (ctx.c.close[j] - out[off + LT.CI.levelPrice]) / ctx.tick : NaN;
    };
    const stored = rows.map((g) => C.lturnRowOf(control, (name) => g[LT.CI[name]], leaky));
    const leak = C.lturnCheck({ src, rows: stored, control, eventsAt, rowOf: leaky });
    assert.strictEqual(leak.differ, res.rows, "the leaked value differs on every row with a CHoCH");
    assert.strictEqual(leak.controlDiffer, 0);
    // the probe: the candles cut 4 minutes before each CHoCH close, the CHoCH itself is missing from the rebuild
    assert.ok(C.lturnCheck({ src, rows, control, eventsAt, probe: true }).differ > res.rows);
  });
}

test("the 1m holes at the cut equal the full build's holes by each minute's close, inside a long BTC silence too", () => {
  const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");
  const m1 = walk(T("2026-03-02T00:00"), T("2026-03-02T02:00")), at = (hm) => T(`2026-03-02T${hm}`);
  // a BTC silence of 40 minutes with ETH silent 00:22 to 00:26 inside it: by 00:30 only that part is known
  const silences = [[at("00:20"), at("00:59")]];
  Object.defineProperty(silences, "bothSilent", { value: [[at("00:22"), at("00:26")]], enumerable: false });
  const cut = at("00:30"), mc = C.lturnMinutesAt(m1.slice(0, 30), silences, cut);
  assert.deepStrictEqual(mc.silences, [[at("00:22"), at("00:26")]]);
  assert.deepStrictEqual(mc.silences.bothSilent, [[at("00:22"), at("00:26")]]);
  const X = require("../research/autopsy/09_concepts/02_common/touches.js"), fc = X.minutesOf(m1);
  fc.silences = silences;
  const keyOf = (bars) => bars.map((b) => b.time).join(",");
  assert.strictEqual(keyOf(LT.minuteBars(mc)), keyOf(LT.minuteBars(fc).filter((b) => b.time < cut)));
  // at 00:40 the BTC silence is 20 minutes long and known from 00:34, its ETH part a hole from 00:24 to 00:26 as before
  const later = C.lturnMinutesAt(m1.slice(0, 40), silences, at("00:40"));
  assert.strictEqual(keyOf(LT.minuteBars(later)), keyOf(LT.minuteBars(fc).filter((b) => b.time < at("00:40"))));
});
