// The trader's idea factors (research/autopsy/09_concepts/02_common/ideas.js, tasks 3.14 to 3.22, rules.md 2026-11-01 15:40
// point 3). Each factor on a small hand made case with a known answer, its band edges included, then a cut test per factor:
// the factor read on candles, levels and tables cut at the signal candle close (cut.js cutBars and cutTable, the touches after
// the cut unknown) gives the same state as on the whole data. Last, the builder on the liquidity turn's own fixture rows, each
// row rebuilt from the data cut at its CHoCH close.
//   node --test cockpit/tests/concepts-ideas.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const I = require("../research/autopsy/09_concepts/02_common/ideas.js");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");
const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");
const C = require("../research/autopsy/09_concepts/02_common/cut.js");
const BS = require("../research/autopsy/09_concepts/02_common/build_set.js");
const FVG = require("../engine/fvg.js");
const K = require("../engine/killzone-setups.js");
const Fe = require("../engine/features.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, H4 = 4 * HOUR, DAY = 24 * HOUR;
const T_ = (s) => Date.parse(s + ":00Z");
const st = (f, s) => I.code(f, s);

test("the states are the catalogue's, in its order: 20 factors, 90 states, unknown coded 0", () => {
  const cat = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "catalogue.json"), "utf8"));
  const byFactor = {};
  for (const k of Object.keys(cat.codes.idea_states)) { const f = cat.codes.idea_states[k].factor; (byFactor[f] = byFactor[f] || []).push(k.slice(f.length + 1)); }
  assert.deepStrictEqual(Object.keys(I.STATES), Object.keys(byFactor));
  for (const f of Object.keys(I.STATES)) assert.deepStrictEqual(I.STATES[f].concat(I.WITH_UNKNOWN.includes(f) ? ["unknown"] : []), byFactor[f], f);
  assert.strictEqual(Object.keys(cat.codes.idea_states).length, 90);
  assert.strictEqual(I.stateOf("I01", 0), "unknown");
  assert.strictEqual(I.stateOf("I09c", 7), "sun");
});

test("a band keeps its lower bound and leaves out its upper one", () => {
  assert.strictEqual(I.band(0.2499, [0.25, 0.5, 1]), 1);
  assert.strictEqual(I.band(0.25, [0.25, 0.5, 1]), 2);
  assert.strictEqual(I.band(1, [0.25, 0.5, 1]), 4);
  assert.strictEqual(I.band(NaN, [1]), 0);
});

// ---- I01 and I02 on three coins (task 3.14): the events of each coin hold the same level id (its name and birth)
const DAY0 = "2024-01-10", TAKE = T_("2024-01-10T08:00"), SIG = T_("2024-01-10T08:30");
const WIN = E.windowsBetween(TAKE - DAY, TAKE + DAY), LON = WIN.find((w) => w.w === 3 && w.day === DAY0);
const ID = "Asia high|" + T_("2024-01-10T05:00");
const events = (touch, opts = {}) => [].concat(opts.noLevel ? [] : [{ kind: "level", id: ID }], touch != null ? [{ kind: "touch", level: ID, tTouch: touch }] : [],
  opts.noCandle ? [] : [{ kind: "window", event: "close", w: 3, day: DAY0, n: 180 }]);
function smt(refTouch, opts) {
  const ix = I.prepareIdeas({ windows: new Map(WIN.map((w) => [`${w.w}|${w.day}`, w])), levels: [], c: X.minutesOf([]), b15: [] });
  ix.ref = I.refData(events(refTouch, opts));
  return ix;
}
test("I01 SMT divergence: first, later, not by the signal, unknown, a touch after the signal changes nothing", () => {
  assert.ok(LON.open <= TAKE && TAKE < LON.close);
  const one = (ref, opts) => { const ix = smt(ref, opts); return I.i01(I.matchOf(ix.ref, { ids: [ID] }, I.windowKeyAt(ix, TAKE), TAKE, SIG), TAKE, SIG); };
  assert.strictEqual(one(TAKE - 5 * MIN), st("I01", "ref_first"));
  assert.strictEqual(one(TAKE), st("I01", "ref_first")); // the same minute
  assert.strictEqual(one(TAKE + MIN), st("I01", "ref_later"));
  assert.strictEqual(one(SIG - MIN), st("I01", "ref_later")); // its minute closes at the signal
  assert.strictEqual(one(SIG), st("I01", "ref_not")); // its minute closes after the signal
  assert.strictEqual(one(SIG + 3 * HOUR), st("I01", "ref_not"));
  assert.strictEqual(one(null), st("I01", "ref_not"));
  assert.strictEqual(one(TAKE, { noCandle: true }), 0);
  assert.strictEqual(one(TAKE, { noLevel: true }), 0);
  assert.strictEqual(I.i01(null, TAKE, SIG), 0);
});
test("I02 the market wide take: 0, 1 to 3, 4 to 7, 8 or more other coins within 15 minutes and by the signal", () => {
  const n = (k, t = TAKE + 2 * MIN) => I.i02(Array.from({ length: 10 }, (_, i) => (i < k ? [t] : [])), TAKE, SIG);
  assert.strictEqual(n(0), st("I02", "alone"));
  assert.strictEqual(n(1), st("I02", "few"));
  assert.strictEqual(n(3), st("I02", "few"));
  assert.strictEqual(n(4), st("I02", "many"));
  assert.strictEqual(n(7), st("I02", "many"));
  assert.strictEqual(n(8), st("I02", "most"));
  assert.strictEqual(n(8, TAKE - 15 * MIN), st("I02", "most")); // 15 minutes before is within
  assert.strictEqual(n(8, TAKE - 16 * MIN), st("I02", "alone"));
  assert.strictEqual(n(8, SIG), st("I02", "alone")); // after the signal: not counted
  // the builder's reader on three coins: BTC, ETH (both take it), SOL (takes it after the signal), with the ids of the events
  const ix = smt(TAKE - MIN);
  ix.others = [I.refData(events(TAKE - MIN)), I.refData(events(TAKE + 3 * MIN)), I.refData(events(SIG + MIN))];
  ix.others.forEach((o) => o.days.add(DAY0));
  const run = () => { const cand = { ids: [ID] }, wk = I.windowKeyAt(ix, TAKE), lists = ix.others.map((o) => I.matchOf(o, cand, wk, TAKE, SIG).touches); return I.i02(lists, TAKE, SIG); };
  assert.strictEqual(run(), st("I02", "few"));
  ix.others[2] = I.refData(events(SIG + 10 * HOUR)); ix.others[2].days.add(DAY0); // a later touch after the signal changes nothing
  assert.strictEqual(run(), st("I02", "few"));
});

// ---- I03a and I03b BTC's state (task 3.15)
test("I03a BTC's bias: 3, 2, 1, 0 with the trade, mixed never with, self, unknown on a hole", () => {
  const T = SIG, row = (d, h4, h1, closed = T - 5 * MIN) => ({ closed, d, h4, h1 });
  assert.strictEqual(I.i03a(false, row(1, 1, 1), T, 1), st("I03a", "3"));
  assert.strictEqual(I.i03a(false, row(-1, -1, -1), T, -1), st("I03a", "3"));
  assert.strictEqual(I.i03a(false, row(-1, 1, 1), T, 1), st("I03a", "2"));
  assert.strictEqual(I.i03a(false, row(0, 0, 1), T, 1), st("I03a", "1"));
  assert.strictEqual(I.i03a(false, row(-1, 0, -1), T, 1), st("I03a", "0"));
  assert.strictEqual(I.i03a(true, row(1, 1, 1), T, 1), st("I03a", "self"));
  assert.strictEqual(I.i03a(false, row(1, 1, 1, T - 30 * MIN), T, 1), 0); // a BTC hole
  assert.strictEqual(I.i03a(false, row(1, NaN, 1), T, 1), 0);
  assert.strictEqual(I.i03a(false, null, T, 1), 0);
});
test("I03b BTC's last 15m CHoCH: with or against, recent under 60 minutes, self, unknown", () => {
  const T = SIG, S = (close, dir, last = T - 10 * MIN) => ({ barClose: Float64Array.from([last - M15, last]), close: Float64Array.from([close]), dir: Int8Array.from([dir]) });
  assert.strictEqual(I.i03b(false, S(T - 59 * MIN, 1), T, 1), st("I03b", "with_recent"));
  assert.strictEqual(I.i03b(false, S(T - 60 * MIN, 1), T, 1), st("I03b", "with_old"));
  assert.strictEqual(I.i03b(false, S(T - 30 * MIN, -1), T, 1), st("I03b", "against_recent"));
  assert.strictEqual(I.i03b(false, S(T - 6 * DAY, 1), T, -1), st("I03b", "against_old"));
  assert.strictEqual(I.i03b(true, S(T, 1), T, 1), st("I03b", "self"));
  assert.strictEqual(I.i03b(false, S(T - 8 * DAY, 1), T, 1), 0); // none in 7 days
  assert.strictEqual(I.i03b(false, S(T - 20 * MIN, 1, T - 30 * MIN), T, 1), 0); // no BTC candle in the 30 minutes: a hole
  assert.strictEqual(I.i03b(false, S(T + M15, 1), T, 1), 0); // a CHoCH closing after the signal is not read
  assert.strictEqual(I.i03b(false, null, T, 1), 0);
});

// ---- I04 opening prices (task 3.16)
test("I04 opening prices: the five opens in their order, near New York midnight first, and the clock change", () => {
  assert.strictEqual(I.nyMidnightBefore(T_("2024-01-10T12:00")), T_("2024-01-10T05:00"));
  assert.strictEqual(I.nyMidnightBefore(T_("2024-07-10T12:00")), T_("2024-07-10T04:00"));
  assert.strictEqual(I.nyMidnightBefore(T_("2024-03-10T12:00")), T_("2024-03-10T05:00")); // the spring change day, midnight still EST
  assert.strictEqual(I.nyMidnightBefore(T_("2024-03-11T12:00")), T_("2024-03-11T04:00"));
  assert.strictEqual(I.nyMidnightBefore(T_("2024-01-10T05:00")), T_("2024-01-09T05:00")); // a close at midnight reads the one before
  const T = T_("2024-01-10T12:00"), kz = Float64Array.from(E.windowsBetween(T - 2 * DAY, T + DAY).filter((w) => w.kz).map((w) => w.open).sort((a, b) => a - b));
  const mo = I.opensBefore(T, kz);
  assert.deepStrictEqual(mo, [T_("2024-01-10T05:00"), T_("2024-01-10T00:00"), T_("2024-01-08T00:00"), T_("2024-01-01T00:00"), T_("2024-01-10T07:00")]);
  const c = X.minutesOf([[T_("2024-01-01T00:00"), 100], [T_("2024-01-08T00:00"), 101], [T_("2024-01-10T00:00"), 102], [T_("2024-01-10T05:00"), 103], [T_("2024-01-10T07:01"), 104]]
    .map(([time, o]) => ({ time, open: o, high: o, low: o, close: o })));
  const opens = mo.map((t) => I.openAt(c, t, T));
  assert.deepStrictEqual(opens, [103, 102, 101, 100, 104]); // the killzone's first 1m open, a minute after its open
  assert.strictEqual(I.i04(opens, 103.9, 2, 1), st("I04", "near_midnight"));
  assert.strictEqual(I.i04(opens, 104, 2, 1), st("I04", "none")); // 0.5 ATR away is not near, and it buys over every open
  assert.strictEqual(I.i04(opens, 99, 0.2, 1), st("I04", "all5"));
  assert.strictEqual(I.i04(opens, 105, 0.2, -1), st("I04", "all5"));
  assert.strictEqual(I.i04(opens, 101.5, 0.2, 1), st("I04", "three_four"));
  assert.strictEqual(I.i04(opens, 100.5, 0.2, 1), st("I04", "three_four"));
  assert.strictEqual(I.i04(opens, 103.5, 0.2, 1), st("I04", "one_two"));
  assert.strictEqual(I.i04([103, 102, 101, 100, NaN], 99, 0.2, 1), 0);
});

// ---- I05 and I06 the take and the turn (task 3.17)
const bar = (time, open, high, low, close) => ({ time, open, high, low, close });
test("I05a the take's kind: a wick, closed back, closed held, only 5m candles closed by the signal", () => {
  const t0 = T_("2024-01-10T08:00"), take = t0 + 2 * MIN;
  const b5 = [bar(t0 - M5, 99, 99.5, 98.8, 99.2), bar(t0, 99.2, 100.4, 99, 99.6), bar(t0 + M5, 99.6, 100.6, 99.5, 100.5), bar(t0 + 2 * M5, 100.5, 100.7, 99, 99.3)];
  assert.strictEqual(I.i05a(b5, 100, 1, take, t0 + M5, 99.6), st("I05a", "wick"));
  assert.strictEqual(I.i05a(b5, 100, 1, take, t0 + 2 * M5, 99.8), st("I05a", "closed_back"));
  assert.strictEqual(I.i05a(b5, 100, 1, take, t0 + 2 * M5, 100.2), st("I05a", "closed_held"));
  assert.strictEqual(I.i05a(b5, 100, 1, take, t0 + 2 * M5 - MIN, 99.8), st("I05a", "wick")); // the 5m close beyond is not closed yet
  assert.strictEqual(I.i05a(b5, 100, 1, take, t0 + 2 * M5, 100), st("I05a", "closed_back")); // at the level is back on its side
  // a low taken
  assert.strictEqual(I.i05a([bar(t0, 100, 100, 98, 98.5)], 99, -1, take, t0 + M5, 99.2), st("I05a", "closed_back"));
});
test("I05b the take's depth in the 15m ATR, I05c the minutes from the take to the turn", () => {
  const t0 = T_("2024-01-10T08:00");
  const c = (beyond) => X.minutesOf([0, 1, 2, 3].map((k) => bar(t0 + k * MIN, 99, k === 1 ? 100 + beyond : 99.5, 98, 99)).concat([bar(t0 + 4 * MIN, 99, 110, 98, 99)]));
  const d = (beyond) => I.i05b(c(beyond), 100, 1, t0, t0 + 4 * MIN, 4);
  assert.strictEqual(d(0.9), st("I05b", "u0.25"));
  assert.strictEqual(d(1), st("I05b", "0.25to0.5"));
  assert.strictEqual(d(2), st("I05b", "0.5to1"));
  assert.strictEqual(d(4), st("I05b", "o1")); // the minute at 110 begins at the signal: not read
  assert.strictEqual(I.i05b(c(1), 100, 1, t0, t0 + 4 * MIN, NaN), 0);
  assert.strictEqual(I.i05c(t0, t0 + 14 * MIN), st("I05c", "u15"));
  assert.strictEqual(I.i05c(t0, t0 + 15 * MIN), st("I05c", "15to60"));
  assert.strictEqual(I.i05c(t0, t0 + 60 * MIN), st("I05c", "60to240"));
  assert.strictEqual(I.i05c(t0, t0 + 240 * MIN), st("I05c", "o240"));
});
test("I06a the turn's body in its own ATR, I06b an FVG of the leg known by the signal", () => {
  const bars = [0.49, 0.5, 1, 1.5].map((b, i) => bar(i * M5, 100, 102, 98, 100 - b)), atr = [1, 1, 1, 1];
  assert.deepStrictEqual(bars.map((_, i) => I.i06a(bars, atr, i)), [1, 2, 3, 4].map((k) => k));
  assert.strictEqual(I.i06a(bars, [NaN, NaN, NaN, NaN], 0), 0);
  const z = [{ dir: 1, t1: 1000, knownAt: 4000 }];
  assert.strictEqual(I.i06b(z, 1000, 4000, 1), st("I06b", "yes"));
  assert.strictEqual(I.i06b(z, 1000, 3999, 1), st("I06b", "no")); // its third candle closes after the signal
  assert.strictEqual(I.i06b(z, 1001, 4000, 1), st("I06b", "no")); // before the leg
  assert.strictEqual(I.i06b(z, 1000, 4000, -1), st("I06b", "no")); // against the trade
  assert.strictEqual(I.i06b(z, NaN, 4000, 1), 0);
});

// ---- I07 room to run (task 3.18)
test("I07 room to run: the seven states in R, a level used before the signal is never untaken", () => {
  const T = 10000, pool = [
    { price: 110, born: 0, expire: Infinity, touch: null },
    { price: 105, born: 0, expire: Infinity, touch: 5000 }, // used before the signal
    { price: 104, born: 0, expire: Infinity, touch: T }, // touched in the minute that begins at the signal: still untaken
    { price: 103, born: 0, expire: 9000, touch: null }, // expired
    { price: 102, born: T + 1, expire: Infinity, touch: null }, // born after
    { price: 90, born: 0, expire: Infinity, touch: null },
  ];
  const r = I.roomOf(pool, [{ T, dir: 1, price: 100 }, { T, dir: -1, price: 100 }, { T: 4000, dir: 1, price: 100 }, { T, dir: 1, price: 111 }]);
  assert.deepStrictEqual(Array.from(r), [104, 90, 103, NaN]);
  const R = (lv) => I.i07Code(lv, 100, 98, 1);
  assert.deepStrictEqual([100.9, 101, 102, 103, 104, 106, NaN].map(R), [1, 2, 3, 4, 5, 6, 7]);
  assert.strictEqual(I.i07Code(95, 100, 102, -1), st("I07", "2to3"));
  assert.strictEqual(I.i07Code(110, 100, NaN, 1), 0);
});

// ---- I08 the volatility regime (task 3.19)
test("I08a and I08b the ATR against its own past, only closed candles, I08c the Asia range", () => {
  const days = (n, ms) => Array.from({ length: n }, (_, i) => bar(i * ms, 1, 2, 0, 1));
  const run = (x, n, ms, f) => { const b = days(n + 1, ms), atr = new Float64Array(n + 1).fill(1); atr[n] = x; return f(b, atr, (n + 1) * ms); };
  assert.strictEqual(run(0.79, 30, DAY, I.i08a), st("I08a", "low"));
  assert.strictEqual(run(0.8, 30, DAY, I.i08a), st("I08a", "normal"));
  assert.strictEqual(run(1.19, 30, DAY, I.i08a), st("I08a", "normal"));
  assert.strictEqual(run(1.2, 30, DAY, I.i08a), st("I08a", "high"));
  assert.strictEqual(run(2, 180, H4, I.i08b), st("I08b", "high"));
  assert.strictEqual(run(0.5, 180, H4, I.i08b), st("I08b", "low"));
  // the candle still open at the signal is never read: one candle earlier reads the past only
  const b = days(32, DAY), atr = new Float64Array(32).fill(1); atr[31] = 5;
  assert.strictEqual(I.i08a(b, atr, 32 * DAY - 1), st("I08a", "normal"));
  assert.strictEqual(I.i08a(b, atr, 30 * DAY), 0); // fewer than 30 closed before the last: not warm
  const boxes = (last) => Array.from({ length: 21 }, (_, i) => ({ end: (i + 1) * DAY, high: i === 20 ? last : 10, low: 0 }));
  assert.strictEqual(I.i08c(boxes(6.9), 21 * DAY), st("I08c", "tight"));
  assert.strictEqual(I.i08c(boxes(7), 21 * DAY), st("I08c", "normal"));
  assert.strictEqual(I.i08c(boxes(12.9), 21 * DAY), st("I08c", "normal"));
  assert.strictEqual(I.i08c(boxes(13), 21 * DAY), st("I08c", "wide"));
  assert.strictEqual(I.i08c(boxes(13), 21 * DAY - 1), 0); // the last box has not ended: 19 before the one that has
});

// ---- I09 the week and the day (task 3.20)
test("I09a and I09b the levels used since the candle opened, I09c the New York day, I09d the Daily run", () => {
  const lv = (born, expire, touch) => ({ born, expire, touch });
  const hi = [lv(0, 100, 50), lv(100, 200, 150)], lo = [lv(0, 100, null), lv(100, 200, 180)];
  assert.strictEqual(I.i09ab("I09a", hi, lo, 120), st("I09a", "none"));
  assert.strictEqual(I.i09ab("I09a", hi, lo, 150), st("I09a", "none")); // the touch's minute begins at the signal
  assert.strictEqual(I.i09ab("I09a", hi, lo, 151), st("I09a", "high"));
  assert.strictEqual(I.i09ab("I09b", hi, lo, 181), st("I09b", "both"));
  assert.strictEqual(I.i09ab("I09b", [lv(100, 200, null)], lo, 181), st("I09b", "low"));
  assert.strictEqual(I.i09ab("I09b", [], lo, 181), 0);
  assert.strictEqual(I.i09c(T_("2024-01-08T12:00")), st("I09c", "mon"));
  assert.strictEqual(I.i09c(T_("2024-01-08T04:59")), st("I09c", "sun")); // still Sunday on the New York clock
  assert.strictEqual(I.i09c(T_("2024-01-08T05:00")), st("I09c", "mon"));
  assert.strictEqual(I.i09c(T_("2024-07-08T04:00")), st("I09c", "mon"));
  const d = (signs) => signs.map((s, i) => bar(i * DAY, 100, 102, 98, 100 + s));
  const T = (n) => n * DAY;
  assert.strictEqual(I.i09d(d([1, 1, 1, 1]), T(4), 1), st("I09d", "with3plus"));
  assert.strictEqual(I.i09d(d([-1, 1]), T(2), 1), st("I09d", "with1"));
  assert.strictEqual(I.i09d(d([1, -1, -1]), T(3), 1), st("I09d", "against2"));
  assert.strictEqual(I.i09d(d([-1, -1, -1]), T(3), 1), st("I09d", "against3plus"));
  assert.strictEqual(I.i09d(d([1, 1]), T(2), -1), st("I09d", "against2"));
  assert.strictEqual(I.i09d(d([1, 0]), T(2), 1), st("I09d", "flat"));
  assert.strictEqual(I.i09d(d([1, 1, -1]), T(3) - 1, 1), st("I09d", "with2")); // the third Daily is not closed
  assert.strictEqual(I.i09d(d([1]), T(1) - 1, 1), 0);
});

// ---- I10 round numbers (task 3.21)
test("I10 round numbers: the step follows the price, on BTC and on a coin under 1", () => {
  assert.strictEqual(I.stepOf(I.stepPow(60000)), 1000);
  assert.strictEqual(I.stepOf(I.stepPow(3000)), 100);
  assert.strictEqual(I.stepOf(I.stepPow(0.5)), 0.01);
  assert.strictEqual(I.stepOf(I.stepPow(9.99)), 0.1);
  assert.strictEqual(I.stepOf(I.stepPow(10)), 1);
  const k = I.stepPow(60000);
  assert.deepStrictEqual([60049, 60050, 59950, 59951, 61000].map((p) => I.nearRound(p, k)), [1, 0, 0, 1, 1]);
  const q = I.stepPow(0.5);
  assert.deepStrictEqual([0.5004, 0.5005, 0.4996, 0.515].map((p) => I.nearRound(p, q)), [1, 0, 1, 0]);
  const both = (lv, tg, kk) => I.i10Code(I.nearRound(lv, kk), I.nearRound(tg, kk));
  assert.strictEqual(both(60010, 62500, k), st("I10", "take"));
  assert.strictEqual(both(60500, 62020, k), st("I10", "target"));
  assert.strictEqual(both(60010, 62020, k), st("I10", "both"));
  assert.strictEqual(both(60500, 62500, k), st("I10", "neither"));
  assert.strictEqual(both(0.5004, 0.535, q), st("I10", "take"));
  assert.strictEqual(both(0.5054, 0.5302, q), st("I10", "target"));
  assert.strictEqual(I.i10Code(1, NaN), 0);
});

// ---- I11 the perpetual's premium (task 3.22)
test("I11 the perpetual's premium: the six states, unknown without a perpetual candle, written not judged outside the learning years", () => {
  const p = (perp) => I.i11(perp, 1000);
  assert.deepStrictEqual([998.4, 998.5, 999.4, 999.5, 1000.4, 1000.5, 1001.4, 1001.5].map(p), [1, 2, 2, 3, 3, 4, 4, 5]);
  assert.strictEqual(p(NaN), 0);
  assert.strictEqual(I.i11(1000, NaN), 0);
  assert.strictEqual(I.judgedOf("discovery").I11, true);
  assert.strictEqual(I.judgedOf("confirmation").I11, true);
  assert.strictEqual(I.judgedOf("validation").I11, false);
  assert.strictEqual(I.judgedOf("exam").I11, false);
  assert.strictEqual(I.judgedOf("exam").I04, true);
});

// 2026-11-02: the idea tables were built while perp_fetch.py still ran, 12 coins of 14 read I11 all unknown and called judged
test("I11 is judged only from a complete perpetual store: perp_fetch's progress.json beside it shows no day left", () => {
  const { DatabaseSync } = require("node:sqlite"), os = require("os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "perp-")), file = path.join(dir, "perp.sqlite"), prog = path.join(dir, "progress.json");
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE m1 (pair TEXT NOT NULL, t INTEGER NOT NULL, c REAL NOT NULL)");
  db.prepare("INSERT INTO m1 VALUES (?, ?, ?)").run("BTC", 60000, 101.5);
  db.close();
  const before = process.env.NEXUS_PERP;
  process.env.NEXUS_PERP = file;
  try {
    const readOf = () => { const r = I.perpReader("BTC"); const out = { c: r.read(60000), none: r.read(120000), complete: r.complete }; r.close(); return out; };
    let r = readOf();
    assert.strictEqual(r.c, 101.5);
    assert.ok(Number.isNaN(r.none));
    assert.strictEqual(r.complete, false, "no progress file");
    fs.writeFileSync(prog, JSON.stringify({ days_left: 3 }));
    assert.strictEqual(readOf().complete, false);
    fs.writeFileSync(prog, JSON.stringify({ days_left: 0 }));
    assert.strictEqual(readOf().complete, true);
  } finally {
    if (before === undefined) delete process.env.NEXUS_PERP;
    else process.env.NEXUS_PERP = before;
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.strictEqual(I.judgedOf("discovery", false).I11, false);
  assert.strictEqual(I.judgedOf("discovery", false).I04, true);
  assert.strictEqual(I.judgedOf("discovery", true).I11, true);
});

// ---- the cut test of every factor: 12 days of 1m candles, the factors read at 12 signal closes on the whole data and on the
// data cut there (cut.js cutBars: the candle forming at the cut rebuilt from the minutes before it, a later one gone)
function walk(from, n, seed) {
  const r = C.rng(seed), out = [];
  let p = 1000;
  for (let i = 0; i < n; i++) {
    const o = p, mv = (r() - 0.5) * 4 + Math.sin(i / 300) * 0.8, cl = Math.round((o + mv) * 2) / 2, hi = Math.max(o, cl) + Math.round(r() * 3) / 2, lo = Math.min(o, cl) - Math.round(r() * 3) / 2;
    out.push({ time: from + i * MIN, open: o, high: hi, low: lo, close: cl, volume: 1 });
    p = cl;
  }
  return out;
}
const firstTouchOf = (m1, price, side, born) => { const b = m1.find((x) => x.time >= born && (side === 1 ? x.high >= price : x.low <= price)); return b ? b.time : null; };
function dataAt(m1, cut, levelsSpec) {
  const m = cut == null ? m1 : m1.filter((b) => b.time < cut);
  const ag = (ms) => { const b = E.aggregate(m1, ms); return cut == null ? b : C.cutBars(b, ms, m1, cut); };
  const levels = levelsSpec.filter((l) => cut == null || l.born <= cut).map((l) => Object.assign({}, l, { touch: firstTouchOf(m, l.price, l.side, l.born) }));
  return { c: X.minutesOf(m), b5: ag(M5), b15: ag(M15), b1h: ag(HOUR), b4h: ag(H4), b1d: ag(DAY), levels };
}
test("the cut test: every factor read at the signal close is the same on the data cut there", () => {
  const from = T_("2024-01-01T00:00"), m1 = walk(from, 12 * 1440, 20261101), r = C.rng(7);
  const levelsSpec = [];
  for (let k = 0; k < 60; k++) { const born = from + Math.floor(r() * 11 * 1440) * MIN, side = r() < 0.5 ? 1 : -1, ref = m1[(born - from) / MIN].close; levelsSpec.push({ id: `L${k}|${born}`, name: k % 2 ? "PDH" : "PDL", side, price: ref + side * Math.round(r() * 40), born, expire: born + 2 * DAY }); }
  const full = dataAt(m1, null, levelsSpec), wins = E.windowsBetween(from, from + 12 * DAY), kz = Float64Array.from(wins.filter((w) => w.kz).map((w) => w.open).sort((a, b) => a - b));
  const btcTab = (d) => { const raw = Fe.table({ "5m": d.b5, "15m": d.b15, "1h": d.b1h, "4h": d.b4h, "1d": d.b1d, "1w": E.aggregate(m1, 7 * DAY) }, "5m"); return LT.slim(raw, ["sw_1d", "sw_4h", "sw_1h"]); };
  const btcFull = btcTab(full);
  const diffs = [];
  for (let q = 0; q < 12; q++) {
    const T = from + (8 * 1440 + Math.floor(r() * 3.5 * 1440)) * MIN, take = T - (5 + Math.floor(r() * 200)) * MIN, dir = r() < 0.5 ? 1 : -1, s = -dir;
    const L = m1[(take - from) / MIN][s === 1 ? "high" : "low"];
    const cut = dataAt(m1, T, levelsSpec);
    const read = (d, tab) => {
      const atr15 = I.atrAt(d.b15, I.atrSeries(d.b15), M15, take), close = I.closeBefore(d.c, T);
      const btcRow = (() => { const k = X.lastRow(tab, M5, T); return k < 0 ? null : { closed: tab.time(k) + M5, d: tab.get(k, "sw_1d"), h4: tab.get(k, "sw_4h"), h1: tab.get(k, "sw_1h") }; })();
      const ext = I.closeBefore(d.c, T), ia = d.c.idx(take), iz = d.c.idx(T), ex = X.range(dir === -1 ? d.c.hiT : d.c.loT, ia, iz), ie = X.first(dir === -1 ? d.c.hiT : d.c.loT, ia, iz, ex);
      const k5 = at(d.b5, T - M5 + 1) - 1; // the last 5m candle closed by the signal
      const touchesOf = (lvs) => lvs.map((l) => l.touch).filter((t) => t != null);
      const pdh = d.levels.filter((l) => l.name === "PDH").sort((a, b) => a.born - b.born), pdl = d.levels.filter((l) => l.name === "PDL").sort((a, b) => a.born - b.born);
      return {
        I01: I.i01({ candle: true, exists: true, touches: touchesOf(d.levels.slice(0, 1)) }, take, T),
        I02: I.i02(d.levels.slice(0, 10).map((l) => (l.touch == null ? [] : [l.touch])), take, T),
        I03a: I.i03a(false, btcRow, T, dir),
        I03b: I.i03b(false, I.chochIndex(d.b15.filter((b) => b.time + M15 <= T), M15), T, dir),
        I04: I.i04(I.opensBefore(T, kz).map((t) => I.openAt(d.c, t, T)), close, atr15, dir),
        I05a: I.i05a(d.b5, L, s, take, T, close),
        I05b: I.i05b(d.c, L, s, take, T, atr15),
        I05c: I.i05c(take, T),
        I06a: I.i06a(d.b5, I.atrSeries(d.b5), k5),
        I06b: I.i06b(FVG.fvgs(d.b5, M5, {}), ie >= 0 ? d.c.time[ie] - (d.c.time[ie] % M5) : NaN, T, dir),
        I07: I.i07Code(I.roomOf(d.levels, [{ T, dir, price: close }])[0], close, ex - dir, dir),
        I08a: I.i08a(d.b1d, I.atrSeries(d.b1d), T), I08b: I.i08b(d.b4h, I.atrSeries(d.b4h), T),
        I08c: I.i08c(K.sessionBoxes(d.b5).filter((b) => b.key === "Asia").sort((a, b) => a.end - b.end), T),
        I09ab: I.i09ab("I09b", pdh, pdl, T), I09c: I.i09c(T), I09d: I.i09d(d.b1d, T, dir),
        I10: I.i10Code(I.nearRound(L, I.stepPow(close)), I.nearRound(close + dir * 3, I.stepPow(close))),
        I11: I.i11(((t) => { const i = d.c.idx(t); return i < d.c.n && d.c.time[i] === t ? d.c.close[i] * 1.0004 : NaN; })(take), (() => { const i = d.c.idx(take); return d.c.close[i]; })()),
        ext,
      };
    };
    const a = read(full, btcFull), b = read(cut, C.cutTable(btcFull, M5, T));
    for (const k of Object.keys(a)) if (a[k] !== b[k]) diffs.push(`${new Date(T).toISOString()} ${k}: ${a[k]} cut ${b[k]}`);
    // the I06a candle read is the CHoCH candle: the last 5m closed by the signal
    assert.ok(a.I05c > 0);
  }
  assert.deepStrictEqual(diffs, []);
  // the probe: a cut 4 minutes before the signal must show, so the comparison sees a cut
  const T = from + 9 * 1440 * MIN + 7 * MIN, early = dataAt(m1, T - 4 * MIN, levelsSpec);
  assert.notStrictEqual(I.closeBefore(early.c, T), I.closeBefore(full.c, T));
});
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };

// ---- the builder on the liquidity turn's rows: its fixture (tests/concepts-lturn.test.js), each row cut at its CHoCH close
const KEYS = [
  ["2024-01-08T00:00", 1000], ["2024-01-08T06:00", 1040], ["2024-01-08T12:00", 980], ["2024-01-08T18:00", 1030], ["2024-01-09T00:00", 990],
  ["2024-01-09T06:00", 1040], ["2024-01-09T12:00", 985], ["2024-01-09T18:00", 1020],
  ["2024-01-10T01:00", 1003], ["2024-01-10T02:00", 1010], ["2024-01-10T03:00", 995], ["2024-01-10T04:00", 1006], ["2024-01-10T05:00", 1002],
  ["2024-01-10T05:30", 1004], ["2024-01-10T06:00", 1015], ["2024-01-10T06:30", 1006], ["2024-01-10T07:00", 1008], ["2024-01-10T07:30", 1018],
  ["2024-01-10T08:00", 1012], ["2024-01-10T08:30", 1020], ["2024-01-10T09:00", 1004], ["2024-01-10T09:30", 1015], ["2024-01-10T10:00", 1025],
  ["2024-01-10T10:30", 1019], ["2024-01-10T11:00", 1026], ["2024-01-10T12:00", 1005], ["2024-01-10T13:00", 1008],
  ["2024-01-11T01:00", 1003], ["2024-01-11T02:00", 1009], ["2024-01-11T03:00", 1000], ["2024-01-11T04:00", 1006], ["2024-01-11T05:00", 1004],
  ["2024-01-11T07:00", 1005], ["2024-01-11T07:45", 1013], ["2024-01-11T08:15", 1009], ["2024-01-11T09:00", 1017], ["2024-01-11T09:30", 1014],
  ["2024-01-11T10:15", 1022], ["2024-01-11T11:00", 1006], ["2024-01-11T14:00", 1010], ["2024-01-11T16:00", 1016], ["2024-01-11T18:00", 995],
  ["2024-01-12T01:00", 1000], ["2024-01-12T02:00", 1008], ["2024-01-12T03:00", 996], ["2024-01-12T05:00", 1000], ["2024-01-12T07:00", 1002],
  ["2024-01-12T16:00", 1030], ["2024-01-13T06:00", 1030],
];
function lturnFixture() {
  const rows = [];
  let prev = KEYS[0][1];
  for (let k = 0; k + 1 < KEYS.length; k++) {
    const t0 = T_(KEYS[k][0]), t1 = T_(KEYS[k + 1][0]), p0 = KEYS[k][1], p1 = KEYS[k + 1][1];
    for (let t = t0; t < t1; t += MIN) {
      const p = Math.round((p0 + ((p1 - p0) * (t + MIN - t0)) / (t1 - t0)) / 0.5) * 0.5;
      rows.push({ time: t, open: prev, high: Math.max(prev, p), low: Math.min(prev, p), close: p, volume: 1 });
      prev = p;
    }
  }
  return rows;
}
function ideasContext(ctx, m1, cut) {
  const keep = (b, ms) => (cut == null ? b : C.cutBars(b, ms, m1, cut));
  const struct = {};
  for (const [tf, S] of Object.entries(ctx.struct)) struct[tf] = { bars: keep(S.bars, S.ms), ms: S.ms };
  const levels = ctx.levels.filter((l) => cut == null || l.born <= cut).map((l) => Object.assign({}, l, { touch: cut != null && l.touch != null && l.touch >= cut ? null : l.touch }));
  const b5 = keep(ctx.b5, M5);
  return I.prepareIdeas({ coin: "BTC", isBtc: true, tick: ctx.tick, c: cut == null ? ctx.c : X.minutesOf(m1.filter((b) => b.time < cut)), b5, b15: keep(ctx.b15, M15),
    b4h: keep(E.aggregate(m1, H4), H4), b1d: keep(E.aggregate(m1, DAY), DAY), asia: K.sessionBoxes(b5).filter((b) => b.key === "Asia").sort((a, b) => a.end - b.end),
    levels, chart: [], windows: ctx.windows, struct, ref: null, others: [], btc: null, perp: null });
}
test("the builder on the liquidity turn's rows: the states of each row, and each row the same from the data cut at its CHoCH close", () => {
  const m1 = lturnFixture(), c = { m1 };
  for (const [tf, len] of Object.entries(E.TFS)) c[tf] = E.aggregate(m1, len);
  const FROM = T_("2024-01-10T00:00"), TO = T_("2024-01-13T00:00"), { events } = E.build(c, { from: FROM, to: TO });
  const ctx = LT.contextOf({ coin: "BTC", set: "learning", from: FROM, to: TO, c: X.minutesOf(m1), b5: c["5m"], b15: c["15m"], b4h: c["4h"], tabs: {}, events, tick: 0.5 });
  const { rows, n } = LT.build(ctx), lt = LT.tableOf(rows, n, LT.COLS);
  const full = I.buildLturn(ideasContext(ctx, m1, null), lt), ideas = I.tableOf(full.rows, full.n, full.cols);
  assert.strictEqual(full.cols.length, I.LT_COLS.length);
  let checked = 0;
  for (let r = 0; r < n; r++) {
    if (lt.get(r, "rowWhy") !== 0) { assert.strictEqual(ideas.get(r, "I05c"), 0); continue; }
    const take = X.EPOCH + lt.get(r, "tTake") * MIN, T = X.EPOCH + lt.get(r, "tChoch") * MIN;
    assert.strictEqual(ideas.get(r, "I05c"), I.i05c(take, T));
    assert.strictEqual(ideas.get(r, "I03a"), st("I03a", "self"));
    assert.strictEqual(ideas.get(r, "I09c"), I.i09c(T));
    assert.ok(ideas.get(r, "I05a") >= 1 && ideas.get(r, "I06b") >= 1 && ideas.get(r, "I06a") >= 1, `row ${r} reads its take and turn`);
    const view = { n: 1, get: (_, name) => lt.get(r, name), block: (_, ...a) => lt.block(r, ...a) };
    const cut = I.tableOf(I.buildLturn(ideasContext(ctx, m1, T), view).rows, 1, I.LT_COLS);
    for (const col of I.LT_CODES.concat(["i07T_E1", "i07T_E2", "i07T_E3", "i07T_E4", "i10take", "i10step"])) {
      const a = ideas.get(r, col), b = cut.get(0, col);
      assert.ok(a === b || (Number.isNaN(a) && Number.isNaN(b)), `row ${r} ${col}: ${a} cut ${b}`);
    }
    // the cell's codes: the trader's E1, P1 and 1.5R
    const cell = I.lturnCell(ideas, lt, r, "T1", "E1", "W1", "P1", "G1");
    assert.ok(cell.I07 >= 0 && cell.I07 <= 7 && cell.I10 >= 0 && cell.I10 <= 4);
    checked++;
  }
  assert.ok(checked >= 4, `${checked} rows with a CHoCH`);
});

test("the touch rows: one slot per side and entry, unknown where there is no signal", () => {
  const take = T_("2024-01-10T08:00"), sig = take + 10 * MIN, m1 = walk(take - 3 * DAY, 4 * 1440, 5);
  const ctx = { c: X.minutesOf(m1), b5: E.aggregate(m1, M5), b15: E.aggregate(m1, M15), b4h: E.aggregate(m1, H4), b1d: E.aggregate(m1, DAY), levels: [], chart: [],
    windows: new Map(E.windowsBetween(take - 3 * DAY, take + DAY).map((w) => [`${w.w}|${w.day}`, w])), isBtc: false, btc: null, ref: null, others: null, perp: null, asia: [] };
  const ix = I.prepareIdeas(ctx), L = m1[3 * 1440].high;
  const vals = { tick: 0.5, side: 1, sig_cont_N1: (sig - X.EPOCH) / MIN, sig_rev_N4: (sig - X.EPOCH) / MIN, limT_rev_N4: 2 };
  const tt = { n: 1, get: (_, name) => (name in vals ? vals[name] : NaN) };
  const out = I.tableOf(I.buildTouches(ix, tt, [{ tTouch: take, side: 1, price: L, level: "x", day: "2024-01-10" }]).rows, 1, I.TOUCH_COLS);
  assert.strictEqual(out.cols.length, 16 * I.TOUCH_SLOT.length + 1);
  assert.strictEqual(out.get(0, "cont_N2_I09c"), 0);
  assert.strictEqual(out.get(0, "cont_N1_I09c"), st("I09c", "wed"));
  assert.strictEqual(out.get(0, "rev_N4_I09c"), st("I09c", "wed"));
  assert.strictEqual(out.get(0, "cont_N1_I01"), 0); // no reference coin
  assert.strictEqual(out.get(0, "I11"), 0); // no perpetual candles
  assert.strictEqual(out.get(0, "cont_N1_sigC"), (m1[3 * 1440 + 9].close - L) / 0.5);
});

// rules.md 2026-11-04 03:54: the parts of top down and the chain leave every row the liquidity turn and the touches write as
// it was. The hashes were taken on commit ca97b67, before those parts were added
test("the lturn and touch idea rows are byte for byte those written before top down and the chain", () => {
  const sha = (rows) => require("crypto").createHash("sha256").update(Buffer.from(rows.buffer, rows.byteOffset, rows.byteLength)).digest("hex");
  const m1 = lturnFixture(), c = { m1 };
  for (const [tf, len] of Object.entries(E.TFS)) c[tf] = E.aggregate(m1, len);
  const FROM = T_("2024-01-10T00:00"), TO = T_("2024-01-13T00:00"), { events } = E.build(c, { from: FROM, to: TO });
  const ctx = LT.contextOf({ coin: "BTC", set: "learning", from: FROM, to: TO, c: X.minutesOf(m1), b5: c["5m"], b15: c["15m"], b4h: c["4h"], tabs: {}, events, tick: 0.5 });
  const { rows, n } = LT.build(ctx), lt = LT.tableOf(rows, n, LT.COLS);
  const full = I.buildLturn(ideasContext(ctx, m1, null), lt);
  const take = T_("2024-01-10T08:00"), sig = take + 10 * MIN, w1 = walk(take - 3 * DAY, 4 * 1440, 5);
  const ix = I.prepareIdeas({ c: X.minutesOf(w1), b5: E.aggregate(w1, M5), b15: E.aggregate(w1, M15), b4h: E.aggregate(w1, H4), b1d: E.aggregate(w1, DAY), levels: [], chart: [],
    windows: new Map(E.windowsBetween(take - 3 * DAY, take + DAY).map((w) => [`${w.w}|${w.day}`, w])), isBtc: false, btc: null, ref: null, others: null, perp: null, asia: [] });
  const vals = { tick: 0.5, side: 1, sig_cont_N1: (sig - X.EPOCH) / MIN, sig_rev_N4: (sig - X.EPOCH) / MIN, limT_rev_N4: 2 };
  const touch = I.buildTouches(ix, { n: 1, get: (_, name) => (name in vals ? vals[name] : NaN) }, [{ tTouch: take, side: 1, price: w1[3 * 1440].high, level: "x", day: "2024-01-10" }]);
  assert.deepStrictEqual({ lturn: sha(full.rows), touches: sha(touch.rows), lturnCols: full.cols.length, touchCols: touch.cols.length },
    { lturn: "d44e6ee16fe15389ecc1cc1e4ca84ce30789ae5d151ce8c20511c6cb3dd80d93", touches: "84f05dfd8a815ff0bf03ef1eff7ac1642aa5afb3c5a6d11ba3aa0fcb6957b349", lturnCols: I.LT_COLS.length, touchCols: I.TOUCH_COLS.length });
});

test("build_set.js --ideas lists ideas.js for the level geometry and each part of the liquidity turn, nothing run", () => {
  const a = BS.argsOf(["2", "discovery", "--ideas"]);
  assert.strictEqual(a.part, "ideas");
  const steps = BS.partStepsOf("ideas", "discovery", "SOL");
  assert.deepStrictEqual(steps.map((s) => s[0]), ["ideas touches", "ideas LT", "ideas LTX", "ideas LTA", "ideas LTAX", "ideas LTH", "ideas LTHX"]);
  assert.ok(steps[0][1][0].endsWith("02_common/ideas.js"));
  assert.deepStrictEqual(steps[1][1].slice(1), ["discovery", "SOL", "--part=LT"]);
  assert.strictEqual(steps[3][2], "concepts/discovery/ideas-lturna-SOL.json");
  assert.deepStrictEqual(I.argsOf(["discovery", "SOL", "--part=LTH"]), { set: "discovery", coin: "SOL", part: "LTH", prefix: "lturnh" });
  assert.strictEqual(I.argsOf(["discovery", "SOL", "--part=LTQ"]).part, null);
});
