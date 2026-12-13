// The facts tools/rule-kit.js gives since phase 6 (the old plan (git 118643b9^), phase 6: the facts phase 0 found missing, each
// with its no lookahead test). tests/fact-catalogue.test.js holds their shapes to the catalogue and
// tests/known-history.test.js compares whole readings at 16 closes. Here each new fact is read at every hour of a week of
// the made up history, once with all of it and once with the history cut there, and the Liquidity Swings levels, which
// that history only ever shows once they are closed through, are read on candles built for them.
// Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const H = require("./fixtures/known-history.js");
const T = require("../tools/history-candles.js");
const K = require("../tools/rule-kit.js");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-kit-facts-"));
const built = H.build(dir), db = new DatabaseSync(built.file, { readOnly: true });
test.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

function candles(coin, to) {
  const closed = (tf, back) => T.load(db, coin, tf, to - back, to).filter((b) => b.time + H.TF[tf] <= to);
  return { b5: closed("5m", 50 * H.DAY), b15: closed("15m", 70 * H.DAY), b1h: closed("1h", 140 * H.DAY), htf: { "4h": closed("4h", 430 * H.DAY), "1d": closed("1d", 610 * H.DAY), "1w": closed("1w", 690 * H.DAY) } };
}
const NEW = ["open", "sessions", "candle", "leg", "liquidity", "emaPrices", "biasSince"];
const pick = (f) => ({ day: f.day, weekly: f.weekly, ...Object.fromEntries(Object.entries(f.tf).map(([tf, x]) => [tf, { ...Object.fromEntries(NEW.map((k) => [k, x[k]])), taken: x.taken, gaps: x.gaps }])) });

test("each new fact at a close never changes when later candles arrive: every hour of a week", () => {
  const whole = candles("BTC", built.to);
  let read = 0;
  for (let t = built.from + 7 * H.DAY; t < built.from + 14 * H.DAY; t += H.HOUR) {
    assert.deepStrictEqual(pick(K.at(whole, t)), pick(K.at(candles("BTC", t), t)), new Date(t).toISOString());
    read++;
  }
  assert.strictEqual(read, 168);
});

test("today's range is the Berlin day's: it starts again at midnight Berlin and the previous day is the one before", () => {
  const whole = candles("ETH", built.to);
  const d = built.days.find((x) => x.coin === "ETH" && x.kind === "taken" && x.start > built.from + 2 * H.DAY);
  const at = (t) => K.at(whole, t).day;
  const evening = at(d.berlinStart + 23 * H.HOUR), next = at(d.berlinStart + H.DAY + 5 * 60000);
  assert.strictEqual(evening.low, d.low, "the day's low so far, by the evening");
  assert.ok(evening.high >= d.high);
  assert.strictEqual(next.prevLow, d.low, "the next day's previous day is this one");
  assert.ok(next.high <= next.prevHigh + 1, "a new day starts from its first candle");
  const first = whole.b5.find((b) => b.time === d.berlinStart + H.DAY);
  assert.deepStrictEqual([next.high, next.low], [first.high, first.low], "at its first close it is that candle alone");
});

test("which session a taken level was of, and the session highs and lows not taken yet", () => {
  const whole = candles("BTC", built.to);
  const d = built.days.find((x) => x.coin === "BTC" && x.kind === "taken");
  const asiaStart = d.start + H.HOUR; // 02:00 Berlin
  const before = K.at(whole, d.takenAt).tf["5m"], after = K.at(whole, d.takenAt + 10 * 60000).tf["5m"];
  assert.ok(before.open.some((x) => x.key === "Asia" && x.side === "low" && x.price === d.asiaLow && x.of === asiaStart), "open before it is taken");
  assert.ok(!after.open.some((x) => x.key === "Asia" && x.side === "low" && x.of === asiaStart), "not open once taken");
  assert.ok(after.taken.some((x) => x.key === "Asia" && x.side === "low" && x.of === asiaStart), "taken, and of that day's Asia");
  const own = after.sessions.find((x) => x.key === "Asia");
  assert.deepStrictEqual([own.low, own.high, own.of], [d.asiaLow, d.asiaHigh, asiaStart]);
});

test("a gap says when the price traded into it, from that close on", () => {
  const whole = candles("BTC", built.to);
  let seen = { yes: 0, no: 0 };
  for (let t = built.from + 2 * H.DAY; t < built.to; t += H.HOUR) {
    for (const g of K.at(whole, t).tf["15m"].gaps) {
      seen[g.touched]++;
      const into = whole.b15.find((b) => b.time >= g.at && b.time + 15 * 60000 <= t && b.low <= g.hi && b.high >= g.lo);
      assert.strictEqual(g.touched, into ? "yes" : "no", `${new Date(t).toISOString()} ${g.lo} ${g.hi}`);
    }
  }
  assert.ok(seen.yes > 0 && seen.no > 0, JSON.stringify(seen));
});

test("a Liquidity Swings level is given once it is shown and until a close goes through it", () => {
  const M5 = 5 * 60000, T0 = Date.UTC(2024, 0, 8);
  const bar = (i, low, high, open, close) => ({ time: T0 + i * M5, open, high, low, close, volume: 1 });
  const bars = [];
  for (let i = 0; i < 100; i++) {
    if (i === 20) bars.push(bar(i, 100.0, 100.6, 100.5, 100.4)); // the pivot low, its zone 100.0 to 100.4
    // from bar 36 a dip into the zone every 4 bars, each lower than the one before: none of them is a pivot of its own,
    // so the level of bar 20 stays the side's level
    else if (i >= 36 && i <= 68 && i % 4 === 0) bars.push(bar(i, 100.3 - 0.01 * ((i - 36) / 4), 101.2, 101.0, 101.1));
    else if (i === 70) bars.push(bar(i, 99.4, 101.0, 100.9, 99.5)); // closes through it
    else bars.push(bar(i, 101 + (i % 7) * 0.05, 101.5 + (i % 7) * 0.05, 101.2, 101.3));
  }
  const c = { b5: bars, b15: [], b1h: [], htf: {} };
  const low = (i) => (K.at(c, T0 + (i + 1) * M5).tf["5m"].liquidity || []).filter((x) => x.side === "low");
  assert.deepStrictEqual(low(49), [], "known at the pivot's confirmation, not shown until a candle traded in its zone counts");
  assert.deepStrictEqual(low(50), [{ side: "low", price: 100.0, at: T0 + 35 * M5 }], "shown");
  assert.deepStrictEqual(low(69), [{ side: "low", price: 100.0, at: T0 + 35 * M5 }]);
  assert.deepStrictEqual(low(70), [], "closed through");
  for (const i of [49, 50, 69, 70]) assert.deepStrictEqual(low(i), (K.at({ ...c, b5: bars.slice(0, i + 1) }, T0 + (i + 1) * M5).tf["5m"].liquidity || []).filter((x) => x.side === "low"), `cut at bar ${i}`);
});

test("the Liquidity Swings levels at an early close do not depend on how much later history is loaded", () => {
  // a seeded walk of 20,000 5m candles: thousands of levels, more than the chart's cap of 500
  const M5 = 5 * 60000, T0 = Date.UTC(2024, 0, 8);
  let seed = 3, p = 100;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const bars = [];
  for (let i = 0; i < 20000; i++) {
    const o = p, c = o * (1 + (rnd() - 0.5) * 0.006);
    bars.push({ time: T0 + i * M5, open: o, high: Math.max(o, c) * (1 + rnd() * 0.002), low: Math.min(o, c) * (1 - rnd() * 0.002), close: c, volume: 1 });
    p = c;
  }
  const whole = { b5: bars, b15: [], b1h: [], htf: {} };
  let seen = 0;
  for (let i = 300; i < 3000; i += 90) {
    const t = T0 + (i + 1) * M5, cut = K.at({ ...whole, b5: bars.slice(0, i + 1) }, t).tf["5m"].liquidity;
    assert.deepStrictEqual(K.at(whole, t).tf["5m"].liquidity, cut, `bar ${i}`);
    if (cut.length) seen++;
  }
  assert.ok(seen > 5, `${seen} early closes showed a level`);
});

// 2026-12-13: a touch at the price takes a session's line (research/ideas/london/FAMILY-CARD.md, item 1). The made up
// history then never takes more than 6 levels in 6 hours, so the list's size is shown here: five days whose every candle
// sits a little higher than the one before, so every session's low stays open, then one candle under all of them
test("the levels taken: one candle that takes more than 8 gives the 8 newest, all known at its close", () => {
  const M5 = 5 * 60000, T0 = Date.UTC(2024, 0, 8), N = 5 * 288;
  const bars = [];
  for (let i = 0; i < N; i++) { const low = 100 + 0.01 * i; bars.push({ time: T0 + i * M5, open: low + 0.2, high: low + 0.4, low, close: low + 0.2, volume: 1 }); }
  bars.push({ time: T0 + N * M5, open: 114, high: 114.5, low: 90, close: 91, volume: 1 });
  const c = { b5: bars, b15: [], b1h: [], htf: {} }, at = T0 + (N + 1) * M5;
  const taken = K.at(c, at).tf["5m"].taken, lows = taken.filter((x) => x.side === "low");
  assert.strictEqual(taken.length, 8);
  assert.strictEqual(lows.length, 8);
  for (const x of lows) assert.strictEqual(x.at, at);
  assert.strictEqual(K.at(c, at - M5).tf["5m"].taken.filter((x) => x.side === "low").length, 0, "none taken before it");
});
