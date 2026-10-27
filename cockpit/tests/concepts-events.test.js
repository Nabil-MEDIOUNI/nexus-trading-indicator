// The events table of the killzone research (research/autopsy/09_concepts/02_common/events.js, SPEC section 1) on a hand
// made stretch of 1m candles across the US spring clock change of 2026-03-08: the ten windows on the New York clock, the
// levels born at their box's end, the first touch by a wick to the tick, before, within, after and never, the deciding 5m
// and 15m closes, a BOS and a CHoCH, an FVG born and ended, and the cut test: every event rebuilt from candles cut at its
// knownAt plus one minute is the same event.
//   node --test cockpit/tests/concepts-events.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const E = require("../research/autopsy/09_concepts/02_common/events.js");

const MIN = 60000, M5 = 5 * MIN;
const T = (s) => Date.parse(s + ":00Z");
const START = T("2026-03-06T20:00"), END = T("2026-03-09T05:00"), FROM = T("2026-03-07T00:00"), TO = END;

// the hand made minutes: a quiet market at 100 (closes within 0.05, wicks of 0.005), with the moves the test needs
function minutesOf(start = START) {
  const closes = new Map(), highs = new Map(), lows = new Map(), tight = new Set([T("2026-03-08T16:25")]);
  const seg = (a, z, ca, cz) => { const n = (T(z) - T(a)) / MIN; for (let i = 0; i <= n; i++) closes.set(T(a) + i * MIN, ca + ((cz - ca) * i) / n); };
  const hi = (s, v) => highs.set(T(s), v), lo = (s, v) => lows.set(T(s), v);
  const exact = (s, c, h, l) => { closes.set(T(s), c); tight.add(T(s)); if (h != null) highs.set(T(s), h); if (l != null) lows.set(T(s), l); };
  // 7 March (New York on winter time): the previous day's high and low, New York PM's high and low
  hi("2026-03-07T12:00", 103); lo("2026-03-07T13:00", 98);
  hi("2026-03-07T19:00", 101); lo("2026-03-07T20:00", 99);
  // 8 March, the Asia box: high 110, low 90
  hi("2026-03-08T03:00", 110); lo("2026-03-08T04:00", 90);
  // the Gap: a near miss, then the Asia low touched to the tick (before London)
  lo("2026-03-08T06:05", 90.001); lo("2026-03-08T06:10", 90);
  // London (from 07:00 UTC, the clock jumped): its low 95, a near miss of the Asia high, the touch at 08:00, its high 112
  lo("2026-03-08T07:30", 95); hi("2026-03-08T07:55", 109.999); hi("2026-03-08T08:00", 110); hi("2026-03-08T08:30", 112);
  // New York AM: high 104, low 97
  hi("2026-03-08T14:00", 104); lo("2026-03-08T14:30", 97);
  // Lunch: a wick to 112 at 16:20, the 5m closing at 113, the 15m at 105, back to 100 by the hour
  closes.set(T("2026-03-08T16:19"), 100);
  seg("2026-03-08T16:19", "2026-03-08T16:24", 100, 113); hi("2026-03-08T16:20", 112); hi("2026-03-08T16:24", 113);
  seg("2026-03-08T16:24", "2026-03-08T16:29", 113, 105); seg("2026-03-08T16:29", "2026-03-08T16:59", 105, 100);
  // after New York PM: a 5m FVG born at 21:15 (first candle's high 100.15, third candle's low 101.0), closed through at 21:35
  exact("2026-03-08T21:00", 100.02); exact("2026-03-08T21:01", 100.05); exact("2026-03-08T21:02", 100.08, 100.15); exact("2026-03-08T21:03", 100.1); exact("2026-03-08T21:04", 100.1);
  exact("2026-03-08T21:05", 100.4); exact("2026-03-08T21:06", 100.8); exact("2026-03-08T21:07", 101.1); exact("2026-03-08T21:08", 101.4); exact("2026-03-08T21:09", 101.5);
  exact("2026-03-08T21:10", 101.4); exact("2026-03-08T21:11", 101.3); exact("2026-03-08T21:12", 101.2); exact("2026-03-08T21:13", 101.1); exact("2026-03-08T21:14", 101.05, null, 101.0);
  seg("2026-03-08T21:14", "2026-03-08T21:29", 101.05, 100.2);
  exact("2026-03-08T21:30", 100.1); exact("2026-03-08T21:31", 100.05); exact("2026-03-08T21:32", 100); exact("2026-03-08T21:33", 100); exact("2026-03-08T21:34", 100);
  const out = [];
  let seed = 20261026, prev = 100;
  for (let t = start; t < END; t += MIN) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const r = (seed / 2147483648) * 2 - 1;
    const close = closes.has(t) ? closes.get(t) : 100 + 0.05 * r;
    const pad = tight.has(t) ? 0 : 0.005;
    let high = Math.max(prev, close) + pad, low = Math.min(prev, close) - pad;
    if (highs.has(t)) high = Math.max(highs.get(t), Math.max(prev, close));
    if (lows.has(t)) low = Math.min(lows.get(t), Math.min(prev, close));
    out.push({ time: t, open: prev, high, low, close, volume: 1 });
    prev = close;
  }
  return out;
}

function candlesOf(m1) {
  const c = { m1 };
  for (const [tf, ms] of Object.entries(E.TFS)) c[tf] = E.aggregate(m1, ms);
  return c;
}

const m1 = minutesOf();
const { events, counts } = E.build(candlesOf(m1), { from: FROM, to: TO });
const of = (kind, f) => events.filter((e) => e.kind === kind && (!f || f(e)));
const one = (kind, f) => { const got = of(kind, f); assert.strictEqual(got.length, 1, `${kind}: ${got.length} found`); return got[0]; };
const iso = (ms) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");

test("the ten windows of the change Sunday on the New York clock: the Gap and London hold two hours each, the day 23 hours", () => {
  const day = of("window", (e) => e.event === "close" && e.day === "2026-03-08").sort((a, b) => a.open - b.open);
  assert.deepStrictEqual(day.map((e) => e.w), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepStrictEqual(day.map((e) => `${iso(e.open)} ${iso(e.close)}`), [
    "2026-03-08 01:00 2026-03-08 05:00", "2026-03-08 05:00 2026-03-08 07:00", "2026-03-08 07:00 2026-03-08 09:00", "2026-03-08 09:00 2026-03-08 13:30",
    "2026-03-08 13:30 2026-03-08 15:00", "2026-03-08 15:00 2026-03-08 16:00", "2026-03-08 16:00 2026-03-08 17:00", "2026-03-08 17:00 2026-03-08 17:30",
    "2026-03-08 17:30 2026-03-08 20:00", "2026-03-08 20:00 2026-03-09 00:00"]);
  const sat = of("window", (e) => e.event === "close" && e.day === "2026-03-07").sort((a, b) => a.open - b.open);
  assert.deepStrictEqual(sat.map((e) => `${iso(e.open)} ${iso(e.close)}`).slice(0, 3), ["2026-03-07 01:00 2026-03-07 05:00", "2026-03-07 05:00 2026-03-07 07:00", "2026-03-07 07:00 2026-03-07 10:00"]);
  for (const e of day) { assert.strictEqual(e.knownAt, e.close); assert.ok(e.high >= e.low && e.n > 0); }
  const opens = of("window", (e) => e.event === "open" && e.day === "2026-03-08");
  assert.strictEqual(opens.length, 10);
  for (const e of opens) assert.strictEqual(e.knownAt, e.open);
  assert.strictEqual(day[0].high, 110); assert.strictEqual(day[0].low, 90); assert.strictEqual(day[6].high, 113);
  assert.strictEqual(counts.windows.empty, 0);
});

test("a level is born at its box's end with the box's price, the daily levels at the candle's close", () => {
  const ah = one("level", (e) => e.name === "Asia high" && e.ownerDay === "2026-03-08");
  assert.deepStrictEqual([ah.price, iso(ah.born), ah.knownAt, ah.levelKind, ah.side, ah.kz, ah.id], [110, "2026-03-08 05:00", T("2026-03-08T05:00"), "kz", 1, 3, `Asia high|${T("2026-03-08T05:00")}`]);
  const lh = one("level", (e) => e.name === "London high" && e.ownerDay === "2026-03-08");
  assert.deepStrictEqual([lh.price, iso(lh.born), lh.kz, iso(lh.expire)], [112, "2026-03-08 09:00", 5, "2026-03-09 00:00"]);
  const pm = one("level", (e) => e.name === "NYPM low" && e.ownerDay === "2026-03-07");
  assert.deepStrictEqual([pm.price, iso(pm.born), pm.kz, iso(pm.expire)], [99, "2026-03-07 21:00", 1, "2026-03-08 05:00"]);
  const pdh = one("level", (e) => e.name === "PDH" && e.ownerStart === T("2026-03-07T00:00"));
  assert.deepStrictEqual([pdh.price, iso(pdh.born), pdh.kz, pdh.levelKind], [103, "2026-03-08 00:00", 1, "daily"]);
  const p4 = one("level", (e) => e.name === "P4HL" && e.ownerStart === T("2026-03-08T04:00"));
  assert.deepStrictEqual([p4.price, iso(p4.born), p4.kz], [90, "2026-03-08 08:00", 3]);
  assert.strictEqual(counts.boxesUnmatched, 0);
});

test("the previous week's high and low are born Monday 00:00 UTC from the week before (candles from 23 February)", () => {
  const got = E.build(candlesOf(minutesOf(T("2026-02-23T00:00"))), { from: T("2026-02-24T00:00"), to: TO });
  const week = got.events.filter((e) => e.kind === "level" && e.name === "PWH");
  assert.strictEqual(week.length, 1);
  assert.deepStrictEqual([week[0].price, iso(week[0].born), week[0].ownerStart, week[0].kz], [113, "2026-03-09 00:00", T("2026-03-02T00:00"), 1]);
  const low = got.events.find((e) => e.kind === "level" && e.name === "PWL");
  assert.strictEqual(low.price, 90);
  assert.strictEqual(got.events.filter((e) => e.kind === "never" && e.level === week[0].id).map((e) => `${e.w} ${iso(e.knownAt)}`).join(), "1 2026-03-09 04:00");
});

test("the first touch by a wick to the tick: within, before (the trade at the killzone's first close), after, and the deciding closes", () => {
  const asiaHigh = `Asia high|${T("2026-03-08T05:00")}`, asiaLow = `Asia low|${T("2026-03-08T05:00")}`;
  const londonHigh = `London high|${T("2026-03-08T09:00")}`, nyamHigh = `NYAM high|${T("2026-03-08T09:00") + 6 * 3600000}`;
  const a = one("touch", (e) => e.level === asiaHigh);
  assert.deepStrictEqual([iso(a.tTouch), a.knownAt, a.w, a.rel, a.kz, a.fromKz, a.minIntoWindow], ["2026-03-08 08:00", T("2026-03-08T08:00"), 3, "within", 3, null, 60]);
  assert.deepStrictEqual([iso(a.close5.t), a.beyond5, iso(a.close15.t), a.beyond15], ["2026-03-08 08:05", 0, "2026-03-08 08:15", 0]);
  assert.ok(a.close5.price < 101 && a.close15.price < 101);
  const b = one("touch", (e) => e.level === asiaLow);
  assert.deepStrictEqual([iso(b.tTouch), b.w, b.rel, b.kz, b.kzDay, iso(b.close5.t), b.beyond5], ["2026-03-08 06:10", 2, "before", 3, "2026-03-08", "2026-03-08 06:15", 0]);
  assert.deepStrictEqual([iso(b.kzClose5.t), b.kzBeyond5, iso(b.kzClose15.t), b.kzBeyond15], ["2026-03-08 07:05", 0, "2026-03-08 07:15", 0]);
  const l = one("touch", (e) => e.level === londonHigh);
  assert.deepStrictEqual([iso(l.tTouch), l.w, l.rel, l.kz, l.fromKz, l.day], ["2026-03-08 16:20", 7, "after", 5, 5, "2026-03-08"]);
  assert.deepStrictEqual([iso(l.close5.t), l.close5.price, l.beyond5, iso(l.close15.t), l.close15.price, l.beyond15], ["2026-03-08 16:25", 113, 1, "2026-03-08 16:30", 105, 0]);
  const n = one("touch", (e) => e.level === nyamHigh);
  assert.deepStrictEqual([iso(n.tTouch), n.w, n.rel, n.kz, n.beyond5, n.beyond15, n.kzClose5], ["2026-03-08 16:20", 7, "within", 7, 1, 1, undefined]);
  // yesterday's New York PM high and the previous day's high, taken by the Asia spike
  const pm = one("touch", (e) => e.level === `NYPM high|${T("2026-03-07T21:00")}`);
  assert.deepStrictEqual([iso(pm.tTouch), pm.w, pm.rel, pm.kz], ["2026-03-08 03:00", 1, "within", 1]);
  const pdh = one("touch", (e) => e.level === `PDH|${T("2026-03-08T00:00")}`);
  assert.deepStrictEqual([iso(pdh.tTouch), pdh.w, pdh.rel, pdh.levelKind], ["2026-03-08 03:00", 1, "within", "daily"]);
  // every first touch counted once, every touch inside the window it names, known at its minute
  const seen = new Map();
  for (const e of of("touch")) {
    seen.set(e.level, (seen.get(e.level) || 0) + 1);
    assert.strictEqual(e.knownAt, e.tTouch);
    const w = one("window", (x) => x.event === "close" && x.w === e.w && x.day === e.day);
    assert.ok(w.open <= e.tTouch && e.tTouch < w.close, `${e.level} outside its window`);
    if (e.close5) assert.ok(e.close5.t > e.tTouch && e.close5.t <= w.close && e.close5.t - e.tTouch <= M5);
    assert.ok(["before", "within", "after", "none"].includes(e.rel));
    assert.strictEqual(e.rel === "after", e.fromKz != null);
  }
  const levelIds = new Set(of("level").map((e) => e.id));
  for (const [id, n] of seen) { assert.strictEqual(n, 1, `${id} touched ${n} times`); if (+id.split("|")[1] >= FROM) assert.ok(levelIds.has(id), `${id} has no level event`); }
  assert.ok(counts.touches.byRel.before >= 1 && counts.touches.byRel.within >= 2 && counts.touches.byRel.after >= 1);
});

test("never: a level that stood untouched through a window that reads it, known at the window's close, and nothing once it is dead", () => {
  const lh = `London high|${T("2026-03-08T09:00")}`, ll = `London low|${T("2026-03-08T09:00")}`;
  const n4 = one("never", (e) => e.level === lh && e.w === 4), n5 = one("never", (e) => e.level === lh && e.w === 5);
  assert.deepStrictEqual([iso(n4.knownAt), iso(n5.knownAt), iso(n5.t)], ["2026-03-08 13:30", "2026-03-08 15:00", "2026-03-08 13:30"]);
  assert.deepStrictEqual(of("never", (e) => e.level === lh).map((e) => e.w), [4, 5, 6]);
  assert.deepStrictEqual(of("never", (e) => e.level === ll).map((e) => e.w), [4, 5, 6, 7, 8, 9, 10]);
  assert.strictEqual(of("never", (e) => e.level === `Asia high|${T("2026-03-08T05:00")}`).map((e) => e.w).join(), "2");
  for (const e of of("never")) { const w = one("window", (x) => x.event === "close" && x.w === e.w && x.day === e.day); assert.ok(e.knownAt <= w.close && e.knownAt > e.t); }
});

test("a BOS and a CHoCH on a closed 5m candle, the close crossing the last pivot, and the swing structure beside the internal", () => {
  const b5 = E.aggregate(m1, M5), idx = new Map(b5.map((b, i) => [b.time, i]));
  const internal = of("bos", (e) => e.tf === "5m" && e.structure === "internal").concat(of("choch", (e) => e.tf === "5m" && e.structure === "internal"));
  assert.ok(of("bos", (e) => e.tf === "5m" && e.structure === "internal").length >= 1 && of("choch", (e) => e.tf === "5m" && e.structure === "internal").length >= 1);
  for (const e of internal) {
    const i = idx.get(e.t);
    assert.strictEqual(e.knownAt, e.t + M5);
    if (e.dir === 1) assert.ok(b5[i - 1].close <= e.level && b5[i].close > e.level, `bos up at ${iso(e.t)}`);
    else assert.ok(b5[i - 1].close >= e.level && b5[i].close < e.level, `bos down at ${iso(e.t)}`);
  }
  const swing = of("bos", (e) => e.tf === "5m" && e.structure === "swing").concat(of("choch", (e) => e.tf === "5m" && e.structure === "swing"));
  assert.ok(swing.length >= 1);
  assert.ok(swing.some((e) => e.dir === 1 && e.level <= 104 && iso(e.knownAt) === "2026-03-08 16:25"), "the 113 close breaks the last swing high, pivots of 10");
  assert.ok(counts.structure["15m"].internal.bos + counts.structure["15m"].internal.choch >= 1, "15m");
  for (const tf of ["5m", "15m", "1h", "4h", "1d"]) assert.ok(counts.structure[tf] && counts.fvg[tf], tf);
});

test("an FVG born at the third candle's close and ended at the first close through it", () => {
  const born = one("fvg", (e) => e.event === "born" && e.tf === "5m" && e.knownAt === T("2026-03-08T21:15"));
  assert.deepStrictEqual([born.dir, born.lo, born.hi, iso(born.t), born.id], [1, 100.15, 101, "2026-03-08 21:00", `5m|${T("2026-03-08T21:10")}|1`]);
  const ended = one("fvg", (e) => e.event === "ended" && e.id === born.id);
  assert.deepStrictEqual([iso(ended.knownAt), iso(ended.t), ended.lo, ended.hi], ["2026-03-08 21:35", "2026-03-08 21:30", 100.15, 101]);
});

// the identity of an event across two builds
const keyOf = (e) => (e.kind === "window" ? `window|${e.event}|${e.w}|${e.open}` : e.kind === "level" ? `level|${e.id}` : e.kind === "touch" ? `touch|${e.level}` : e.kind === "never" ? `never|${e.level}|${e.w}` : e.kind === "fvg" ? `fvg|${e.event}|${e.id}` : `${e.kind}|${e.tf}|${e.structure}|${e.t}`);
// the part of an event known by cut: a deciding close has its own time
function knownBy(e, cut) {
  const o = Object.assign({}, e);
  for (const [c, b] of [["close5", "beyond5"], ["close15", "beyond15"], ["kzClose5", "kzBeyond5"], ["kzClose15", "kzBeyond15"]]) if (o[c] && o[c].t > cut) { o[c] = null; o[b] = null; }
  return o;
}

test("the cut test: every event rebuilt from candles cut at its knownAt plus one minute is the same event, and the table is sorted by knownAt", () => {
  const keys = new Set();
  for (const e of events) { const k = keyOf(e); assert.ok(!keys.has(k), `two events ${k}`); keys.add(k); }
  for (let i = 1; i < events.length; i++) assert.ok(events[i - 1].knownAt <= events[i].knownAt);
  for (const e of events) assert.ok(e.t <= e.knownAt && e.knownAt >= FROM && e.knownAt < TO, keyOf(e));
  let checked = 0;
  for (const e of events) {
    const cut = e.knownAt + MIN, cutMinutes = m1.filter((b) => b.time + MIN <= cut);
    const again = E.build(candlesOf(cutMinutes), { from: FROM, to: TO, now: cut });
    const same = again.events.find((x) => keyOf(x) === keyOf(e));
    assert.ok(same, `${keyOf(e)} missing when cut at ${iso(cut)}`);
    assert.deepStrictEqual(same, knownBy(e, cut), `${keyOf(e)} differs when cut at ${iso(cut)}`);
    for (const x of again.events) assert.ok(x.knownAt < cut, `${keyOf(x)} known after the cut`);
    checked++;
  }
  assert.ok(checked >= 200, `${checked} events checked`);
});

// rules.md, 2026-10-27 03:15, rule 1: a previous 4H, Daily or Weekly level lives to the end of its own candle
test("a previous 4H level lives 4 hours from its birth, a previous day's level to the next 00:00 UTC", () => {
  const p4 = one("level", (e) => e.name === "P4HL" && e.ownerStart === T("2026-03-08T04:00"));
  assert.strictEqual(iso(p4.expire), "2026-03-08 12:00", "not to the close of After London at 13:30");
  const pdh = one("level", (e) => e.name === "PDH" && e.ownerStart === T("2026-03-07T00:00"));
  assert.strictEqual(iso(pdh.expire), "2026-03-09 00:00");
  // no never event of a 4H level is known after its own 4 hours
  for (const e of of("never", (x) => /^P4H/.test(x.name))) assert.ok(e.knownAt <= Number(e.level.split("|")[1]) + 4 * 3600000, `${e.level} never at ${iso(e.knownAt)}`);
  // the levels of the 4H candle 04:00 to 08:00 are read by London (to 09:00 UTC) and After London, never after 12:00
  const n = of("never", (x) => x.level === `P4HL|${T("2026-03-08T08:00")}`);
  assert.deepStrictEqual(n.map((x) => `${x.w} ${iso(x.knownAt)}`), ["3 2026-03-08 09:00", "4 2026-03-08 12:00"]);
});

// rules.md, "A bad print" and 2026-10-27 03:15, rule 9: a wick more than 10 percent beyond both neighbours touches nothing
test("a bad print wick touches no level, the window keeps the history's high", () => {
  const spiked = m1.map((b) => (b.time === T("2026-03-08T15:30") ? Object.assign({}, b, { high: 120 }) : b));
  const got = E.build(candlesOf(spiked), { from: FROM, to: TO });
  const find = (id) => got.events.find((e) => e.kind === "touch" && e.level === id);
  const nyamHigh = find(`NYAM high|${T("2026-03-08T15:00")}`), londonHigh = find(`London high|${T("2026-03-08T09:00")}`);
  assert.deepStrictEqual([iso(nyamHigh.tTouch), nyamHigh.w], ["2026-03-08 16:20", 7], "the New York AM high is touched by the Lunch wick, not by the print");
  assert.strictEqual(iso(londonHigh.tTouch), "2026-03-08 16:20");
  assert.strictEqual(got.counts.badPrints, 2, "the print and the London box's own 112 wick of 08:30 (neighbours at 100)");
  assert.strictEqual(counts.badPrints, 1);
  const w6 = got.events.find((e) => e.kind === "window" && e.event === "close" && e.w === 6 && e.day === "2026-03-08");
  assert.strictEqual(w6.high, 120, "the windows read the history as it is");
});

// item s2.5 (cut.md, 2026-10-27): a window's open price is known at its open, the last close at or before the open, never the
// first traded minute after it (a thin coin can trade nothing for an hour after an open)
test("a window's open price is the last close at or before its open, known at the open when the first minutes hold no trade", () => {
  const quiet = m1.filter((b) => !(b.time >= T("2026-03-08T07:00") && b.time < T("2026-03-08T07:20")));
  const got = E.build(candlesOf(quiet), { from: FROM, to: TO });
  const before = quiet.find((b) => b.time === T("2026-03-08T06:59"));
  const open = got.events.find((e) => e.kind === "window" && e.event === "open" && e.w === 3 && e.open === T("2026-03-08T07:00"));
  assert.strictEqual(open.knownAt, T("2026-03-08T07:00"));
  assert.strictEqual(open.openPrice, before.close, "the close of 06:59, not the open of 07:20");
  const cut = open.knownAt + MIN, cutMinutes = quiet.filter((b) => b.time + MIN <= cut);
  const again = E.build(candlesOf(cutMinutes), { from: FROM, to: TO, now: cut });
  assert.deepStrictEqual(again.events.find((e) => keyOf(e) === keyOf(open)), open, "the same open event from the candles cut at the open plus one minute");
  const close = got.events.find((e) => e.kind === "window" && e.event === "close" && e.w === 3 && e.open === T("2026-03-08T07:00"));
  assert.strictEqual(close.openPrice, before.close);
  // on the traded minutes every open price is the close of the minute before the open
  for (const e of of("window", (x) => x.event === "open")) assert.strictEqual(e.openPrice, m1.find((b) => b.time === e.open - MIN).close, keyOf(e));
});
