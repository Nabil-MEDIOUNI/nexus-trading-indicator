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
