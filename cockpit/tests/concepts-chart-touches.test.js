// The touches of the 26 other chart levels (research/autopsy/09_concepts/02_common/chart_touches.js, rules.md 2026-11-04 00:20
// step (c)): within, before, after and at any hour on hand made takes, a take outside the set's range not counted, a level
// dead after its first touch on the seeded walk of tests/concepts-cut.test.js, the rows of touches.js --chart with their
// levelName codes 17 on, ideas.js --part=touchesc, and the old events and touch tables of a fixture unchanged byte for byte.
//   node --test cockpit/tests/concepts-chart-touches.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const E = require("../research/autopsy/09_concepts/02_common/events.js");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const I = require("../research/autopsy/09_concepts/02_common/ideas.js");
const CT = require("../research/autopsy/09_concepts/02_common/chart_touches.js");
const LV = require("../research/autopsy/09_concepts/02_common/lturn_levels.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
const T = (s) => Date.parse(s + ":00Z");

// ---- the hand made takes. 10 January 2024, New York on winter time (UTC minus 5): Asia 01:00 to 05:00 UTC, the Gap 05:00 to
// 07:00, London 07:00 to 10:00, After London 10:00 to 14:30, the window before Asia (After New York PM of the 9th) 21:00 to 01:00
function flat(start, end, price = 100) {
  const out = [];
  for (let t = start; t < end; t += MIN) out.push({ time: t, open: price, high: price + 0.5, low: price - 0.5, close: price, volume: 1 });
  return out;
}
const m1 = flat(T("2024-01-09T12:00"), T("2024-01-11T06:00"));
const candles = { m1 };
for (const [tf, ms] of Object.entries(E.TFS)) candles[tf] = E.aggregate(m1, ms);
const lv = (name, side, price, touch, born = T("2024-01-09T12:00")) => ({ id: `${name}|${touch}`, name, levelKind: "chart", side, price, born, expire: Infinity, touch });
const FROM = T("2024-01-10T02:00"), TO = T("2024-01-10T20:00");
const LEVELS = [
  lv("FVG15m_above", 1, 99, T("2024-01-10T01:30")), // E: Asia, before the set's range
  lv("FVG15m_above", 1, 99, T("2024-01-10T03:00")), // D: Asia
  lv("FVG15m_above", 1, 99, T("2024-01-10T07:31")), // A: London, its first take
  lv("FVG15m_above", 1, 99, T("2024-01-10T08:40")), // B: London, its last take
  lv("FVG15m_above", 1, 99, T("2024-01-10T11:00")), // C: After London
  lv("FVG15m_above", 1, 99, T("2024-01-10T20:30")), // at the set's end: not counted
  lv("FVG15m_above", 1, 99, null), // never taken
  lv("EQ5m_below", -1, 101, T("2024-01-10T07:40")), // another code in London
];
const built = CT.build(candles, { from: FROM, to: TO, levels: LEVELS });
const evOf = (rel, f = () => true) => built.events.filter((e) => e.rel === rel && f(e));
const at = (s) => T(s);

test("within: the first take of the code inside the window, its closes read inside it", () => {
  const ev = evOf("within", (e) => e.name === "FVG15m_above");
  assert.deepStrictEqual(ev.map((e) => [e.key, new Date(e.tTouch).toISOString().slice(11, 16)]), [["London", "07:31"], ["AfterLondon", "11:00"]], "Asia's first take is E, outside the range, and D does not take its place");
  const a = ev[0];
  assert.deepStrictEqual([a.w, a.kz, a.kzDay, a.day, a.fromKz, a.level, a.levelKind], [3, 3, "2024-01-10", "2024-01-10", null, `FVG15m_above|${at("2024-01-10T07:31")}`, "chart"]);
  assert.deepStrictEqual([a.close5, a.close15], [{ t: at("2024-01-10T07:35"), price: 100 }, { t: at("2024-01-10T07:45"), price: 100 }]);
  assert.deepStrictEqual([a.beyond5, a.beyond15, a.minIntoWindow, a.knownAt], [1, 1, 31, at("2024-01-10T07:31")]);
  assert.ok(!("kzClose5" in a));
  // the other code reads its own first take in London
  assert.deepStrictEqual(evOf("within", (e) => e.name === "EQ5m_below").map((e) => [e.w, e.tTouch, e.beyond5]), [[3, at("2024-01-10T07:40"), 1]], "a low at 101 closed under at 100");
});

test("before: the last take of the code in the window just before, read at the first closes inside the window", () => {
  const ev = evOf("before", (e) => e.name === "FVG15m_above");
  // D (Asia) for the Gap, B (London's last) for After London, C (After London) for New York AM, none for London (no take in the Gap)
  assert.deepStrictEqual(ev.map((e) => [e.kz, e.w, new Date(e.tTouch).toISOString().slice(11, 16)]), [[2, 1, "03:00"], [4, 3, "08:40"], [5, 4, "11:00"]]);
  const b = ev[1];
  assert.deepStrictEqual([b.key, b.day, b.kzDay, b.fromKz, b.minIntoWindow], ["London", "2024-01-10", "2024-01-10", null, 100]);
  assert.deepStrictEqual([b.close5, b.close15], [{ t: at("2024-01-10T08:45"), price: 100 }, { t: at("2024-01-10T08:45"), price: 100 }]);
  assert.deepStrictEqual([b.kzClose5, b.kzClose15, b.kzBeyond5, b.kzBeyond15], [{ t: at("2024-01-10T10:05"), price: 100 }, { t: at("2024-01-10T10:15"), price: 100 }, 1, 1]);
  // its row is played in After London, the window it is read for
  assert.strictEqual(ev.filter((e) => e.kz === 3).length, 0);
});

test("after: the first take of the code in the window just after, the window it comes from as fromKz", () => {
  const ev = evOf("after", (e) => e.name === "FVG15m_above");
  // A (London's first) after the Gap, C after London. Asia's first take is E, outside the range: nothing after the window
  // before Asia
  assert.deepStrictEqual(ev.map((e) => [e.fromKz, e.kz, e.w, new Date(e.tTouch).toISOString().slice(11, 16)]), [[2, 2, 3, "07:31"], [3, 3, 4, "11:00"]]);
  const c = ev[1];
  assert.deepStrictEqual([c.key, c.kzDay, c.close5, c.minIntoWindow], ["AfterLondon", "2024-01-10", { t: at("2024-01-10T11:05"), price: 100 }, 60]);
  assert.ok(!("kzClose5" in c));
});

test("any: every take inside the range once, read in the window that holds it", () => {
  const ev = evOf("any", (e) => e.name === "FVG15m_above");
  assert.deepStrictEqual(ev.map((e) => [e.w, new Date(e.tTouch).toISOString().slice(11, 16), e.kz, e.fromKz]), [[1, "03:00", null, null], [3, "07:31", null, null], [3, "08:40", null, null], [4, "11:00", null, null]]);
  assert.ok(built.events.every((e) => e.tTouch >= FROM && e.tTouch < TO), "a take before the range or at its end is never counted");
  assert.strictEqual(built.events.filter((e) => e.tTouch === at("2024-01-10T01:30")).length, 0);
  assert.deepStrictEqual(built.counts.touches.byRel, { within: 3, before: 4, after: 3, any: 5 });
  // sorted by knownAt, every event in events.js's touch form
  for (let i = 1; i < built.events.length; i++) assert.ok(built.events[i - 1].knownAt <= built.events[i].knownAt);
  for (const e of built.events) assert.deepStrictEqual(Object.keys(e).slice(0, 18), ["kind", "level", "levelKind", "name", "price", "side", "w", "key", "day", "rel", "kz", "kzDay", "fromKz", "t", "tTouch", "knownAt", "minIntoWindow", "close5"]);
});

test("a take after the data horizon is not counted, and its closes are the closed candles' only", () => {
  const cut = CT.build(candles, { from: FROM, to: TO, now: at("2024-01-10T08:00"), levels: LEVELS });
  assert.ok(cut.events.every((e) => e.tTouch < at("2024-01-10T08:00")));
  const b = cut.events.find((e) => e.rel === "within" && e.w === 3 && e.name === "FVG15m_above");
  assert.deepStrictEqual([b.close5, b.close15], [{ t: at("2024-01-10T07:35"), price: 100 }, { t: at("2024-01-10T07:45"), price: 100 }]);
  const late = CT.build(candles, { from: FROM, to: TO, now: at("2024-01-10T07:40"), levels: LEVELS }).events.find((e) => e.rel === "within" && e.w === 3);
  assert.deepStrictEqual([late.close5, late.close15], [{ t: at("2024-01-10T07:35"), price: 100 }, null]);
});

// ---- the seeded walk of tests/concepts-cut.test.js, the chart levels made by lturn_levels.js through the level ledger
function walk(start, end, seed = 20261104) {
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
const W1 = walk(T("2026-03-01T00:00"), T("2026-03-07T00:00")), WFROM = T("2026-03-03T00:00"), WTO = T("2026-03-05T00:00"), WC = { m1: W1 };
for (const [tf, ms] of Object.entries(E.TFS)) WC[tf] = E.aggregate(W1, ms);
const WB = CT.build(WC, { from: WFROM, to: WTO });

test("the 26 codes, after the 16 events levels: levelName 17 on", () => {
  assert.strictEqual(CT.CODES.length, 26);
  assert.deepStrictEqual(new Set(CT.CODES.map((x) => x.replace(/(5m|15m|1h|4h|1d)_(above|below)$/, ""))), new Set(["FVG", "SR", "LS", "EQ"]));
  assert.ok(CT.CODES.every((x) => LV.CODES.includes(x)) && !CT.CODES.some((x) => /^SW|^P1H/.test(x)));
  assert.deepStrictEqual(X.NAMES_ALL.slice(0, 16), X.NAMES);
  assert.strictEqual(X.NAMES.length, 16);
  assert.strictEqual(X.NAMES_ALL.indexOf("FVG15m_above") + 1, 17);
  assert.strictEqual(X.NAMES_ALL.indexOf("EQ1h_below") + 1, 42);
  assert.deepStrictEqual(X.argsOf(["discovery", "SOL", "--chart"]), { set: "discovery", coin: "SOL", chart: true, prefix: "touchesc" });
  assert.deepStrictEqual(X.argsOf(["discovery", "SOL"]), { set: "discovery", coin: "SOL", chart: false, prefix: "touches" });
});

test("on the walk: each take is the level's first 1m touch, and a level is dead after it", () => {
  assert.ok(WB.events.length > 50, `${WB.events.length} events`);
  const byLevel = new Map();
  for (const e of WB.events) { if (!byLevel.has(e.level)) byLevel.set(e.level, new Set()); byLevel.get(e.level).add(e.tTouch); }
  let reachedAgain = 0, checked = 0;
  for (const [id, times] of byLevel) {
    assert.strictEqual(times.size, 1, `${id}: one take only`);
    const e = WB.events.find((x) => x.level === id), t = [...times][0], high = e.side === 1;
    const reach = (b) => (high ? b.high >= e.price : b.low <= e.price);
    if (/^(FVG|EQ)/.test(e.name)) {
      // born at a candle's close, taken by the first wick from then on
      const born = Number(id.split("|")[1]), first = W1.find((b) => b.time >= born && reach(b));
      assert.strictEqual(t, first.time, `${id}: the first touch`);
      checked++;
    }
    if (W1.some((b) => b.time > t && reach(b))) reachedAgain++;
  }
  assert.ok(checked >= 10, `${checked} FVG and EQ takes checked`);
  assert.ok(reachedAgain >= 10, `${reachedAgain} levels reached again later and never taken twice`);
  // the instances made here are lturn_levels.js's, every taken one in range read at any hour
  const minutes = (a, z) => W1.filter((b) => b.time >= a && b.time < z);
  const inst = LV.instancesOf({ bars: { "5m": WC["5m"], "15m": WC["15m"], "1h": WC["1h"], "4h": WC["4h"], "1d": WC["1d"] }, b5: WC["5m"], minutes, since: WFROM - 2 * DAY, horizon: WTO, codes: new Set(CT.CODES) });
  const taken = inst.filter((x) => x.touch != null && x.touch >= WFROM && x.touch < WTO).map((x) => `${x.id}|${x.touch}`).sort();
  assert.deepStrictEqual(WB.events.filter((e) => e.rel === "any").map((e) => `${e.level}|${e.tTouch}`).sort(), taken);
});

// the touches.js context of the walk (the master rows left empty), as tests/concepts-touches.test.js builds one
const tableFrom = (bars) => ({ n: bars.length, time: (r) => bars[r].time, get: (r, name) => (name === "close" ? bars[r].close : NaN) });
function touchContext(events) {
  const levels = events.filter((e) => e.kind === "level").map((e) => ({ id: e.id, name: e.name, price: e.price, side: e.side, born: e.born, expire: e.expire, touch: null }));
  for (const l of levels) { const t = events.find((x) => x.kind === "touch" && x.level === l.id); if (t) l.touch = t.tTouch; }
  const windows = new Map();
  for (const w of E.windowsBetween(WFROM - 3 * DAY, WTO + 3 * DAY)) windows.set(`${w.w}|${w.day}`, w);
  return { coin: "BTC", set: "learning", from: WFROM, c: X.minutesOf(W1), b5: WC["5m"], b15: WC["15m"], b1h: WC["1h"], b4h: WC["4h"], b1d: WC["1d"], tab5: tableFrom(WC["5m"]), tab1h: tableFrom(WC["1h"]), levels, windows, tick: 0.001 };
}
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

test("touches.js plays the chart touch events into rows of their own: levelName 17 on, the relation, the play's window", () => {
  const events = E.build(WC, { from: WFROM, to: WTO }).events, touches = WB.events;
  const { rows, n } = X.build(touchContext(events), touches), tab = X.tableOf(rows, n, X.COLS);
  assert.strictEqual(n, touches.length);
  const REL = { any: 0, before: 1, within: 2, after: 3 };
  let plays = 0;
  touches.forEach((e, r) => {
    assert.strictEqual(tab.get(r, "levelName"), 17 + CT.CODES.indexOf(e.name), e.level);
    assert.strictEqual(tab.get(r, "levelKind"), 2);
    assert.strictEqual(tab.get(r, "rel"), REL[e.rel]);
    assert.strictEqual(tab.get(r, "w"), e.w);
    assert.strictEqual(tab.get(r, "wPlay"), e.rel === "before" ? e.kz : e.w);
    assert.strictEqual(tab.get(r, "fromKz"), e.rel === "after" ? e.kz : 0);
    const c5 = e.rel === "before" ? e.kzClose5 : e.close5;
    if (c5) { assert.strictEqual(tab.get(r, "tSignal5"), (c5.t - X.EPOCH) / MIN); plays++; }
  });
  assert.ok(plays > 20, `${plays} rows with a deciding 5m close`);
});

test("the old tables of a fixture are unchanged byte for byte: the events and the touch rows of the events levels", () => {
  const events = E.build(WC, { from: WFROM, to: WTO }).events;
  assert.strictEqual(events.length, 611);
  assert.strictEqual(sha(JSON.stringify(events)), "ca44ee2747db99af5bf68dc2f6fc1e5d9928cc890f72f06f4dfe3a8df07f349c");
  const touches = events.filter((e) => e.kind === "touch"), { rows, n } = X.build(touchContext(events), touches);
  assert.strictEqual(n, 30);
  assert.strictEqual(sha(Buffer.from(rows.buffer, rows.byteOffset, rows.byteLength)), "4110a6788c9f279159d53ee6b87b4c8500e6d2ee049446e27c763644cfaf5d56");
  // every touch row of an events level keeps its levelName of 1 to 16
  const tab = X.tableOf(rows, n, X.COLS);
  for (let r = 0; r < n; r++) assert.ok(tab.get(r, "levelName") >= 1 && tab.get(r, "levelName") <= 16);
});

test("ideas.js --part=touchesc: the touch rows read as touches, I01 by the reference's take of the same code and window", () => {
  assert.deepStrictEqual(I.argsOf(["discovery", "SOL", "--part=touchesc"]), { set: "discovery", coin: "SOL", part: "touchesc", prefix: "touchesc" });
  assert.strictEqual(I.TABLES.touchesc, "touchesc");
  const take = T("2024-01-10T08:00"), sig = take + 10 * MIN, L = 100;
  const mine = { kind: "touch", level: `FVG15m_above|${T("2024-01-10T06:00")}`, levelKind: "chart", name: "FVG15m_above", price: L, side: 1, w: 3, key: "London", day: "2024-01-10", rel: "within", kz: 3, kzDay: "2024-01-10", fromKz: null, tTouch: take };
  const theirs = Object.assign({}, mine, { level: `FVG15m_above|${T("2024-01-10T05:45")}`, tTouch: take - 2 * MIN });
  const anyOther = Object.assign({}, theirs, { rel: "any", kz: null, kzDay: null, tTouch: take + 30 * MIN });
  const takes = I.chartTakesOfTouches([theirs, anyOther]);
  assert.deepStrictEqual([...takes.keys()], ["FVG15m_above|3|2024-01-10|within", "FVG15m_above|0|2024-01-10"]);
  assert.strictEqual(I.chartTouchKey(Object.assign({}, mine, { rel: "before", kz: 4, w: 3 })), "FVG15m_above|4|2024-01-10|before");
  const ref = I.refData([{ kind: "window", event: "close", w: 3, day: "2024-01-10", n: 180 }], takes);
  const mm = flat(take - 3 * DAY, take + DAY);
  const ix = I.prepareIdeas({ c: X.minutesOf(mm), b5: E.aggregate(mm, M5), b15: E.aggregate(mm, M15), b4h: E.aggregate(mm, 4 * HOUR), b1d: E.aggregate(mm, DAY), levels: [], chart: [],
    windows: new Map(E.windowsBetween(take - 3 * DAY, take + DAY).map((w) => [`${w.w}|${w.day}`, w])), isBtc: false, btc: null, ref, others: null, perp: null, asia: [] });
  const vals = { tick: 0.5, side: 1, sig_cont_N1: (sig - X.EPOCH) / MIN };
  const tt = { n: 1, get: (_, name) => (name in vals ? vals[name] : NaN) };
  const chart = I.tableOf(I.buildTouches(ix, tt, [mine], true).rows, 1, I.TOUCH_COLS);
  const byId = I.tableOf(I.buildTouches(ix, tt, [mine]).rows, 1, I.TOUCH_COLS);
  assert.strictEqual(chart.get(0, "cont_N1_I01"), I.code("I01", "ref_first"), "the reference took the same code in London first");
  assert.strictEqual(byId.get(0, "cont_N1_I01"), 0, "read by the level's id the reference has no such level");
});
