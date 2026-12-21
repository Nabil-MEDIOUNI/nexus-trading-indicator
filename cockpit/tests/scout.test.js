// The scout of tools/scout.js on the made up history (the old plan (git 118643b9^), phase 8): every planted setup's trade, filled
// and played to its end in R, worked out here from the answer key and the minutes, never from the scout. And the baseline:
// the same seed gives the same answer, another seed another. Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const H = require("./fixtures/known-history.js");
const S = require("../tools/scout.js");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-scout-"));
const built = H.build(dir), db = new DatabaseSync(built.file, { readOnly: true });
test.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const MIN = H.MIN;

// the planted sweep (tests/condition-reader.test.js): a buy 0.25 percent above the Asia low taken in London, once the Asia
// high is taken too, its stop 0.1 percent under that low, its target half the risk above the entry
const SWEPT = { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } };
const SETUP = {
  side: "long", bind: { windows: ["London", "Out1"], weekdays: [1, 2, 3, 4, 5] },
  steps: [
    { checks: [{ ref: { fact: "session" }, is: "London" }, { ref: SWEPT, exists: true }], keep: { swept: SWEPT } },
    { checks: [{ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "high" } }, exists: true }], wait: 60 },
  ],
  entry: { ref: { kept: "swept", field: "price" }, pct: 0.25 }, stop: { ref: { kept: "swept", field: "price" }, pct: -0.1 },
  target: { r: 0.5 }, cancel: [],
};
const minutes = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");

test("every planted setup is a trade: filled at the evening's open away, its target reached the next morning, in R", () => {
  for (const coin of built.markets) {
    const got = S.market(db, coin, SETUP, { from: built.from, to: built.to, sets: 5 });
    const taken = built.days.filter((d) => d.coin === coin && d.kind === "taken");
    assert.strictEqual(got.trades.length, taken.length, coin);
    for (const [i, d] of taken.entries()) {
      const tr = got.trades[i], entry = d.asiaLow * 1.0025, stop = d.asiaLow * 0.999, target = entry + 0.5 * (entry - stop);
      const fill = d.evening.to; // the open away: under the entry, filled at that open
      assert.strictEqual(tr.filled, d.evening.at, `${coin} ${i}: the fill's minute`);
      assert.strictEqual(tr.exit, "target", `${coin} ${i}`);
      // R on the typed risk, entry to stop: the gap to the open moves the fill, never the size (fixtures/position-play-r-typed-cases.json)
      assert.ok(Math.abs(tr.R - Math.round(((target - fill) / (entry - stop)) * 1000) / 1000) < 0.0011, `${coin} ${i}: R ${tr.R}`);
      // the target's minute: the first after the fill whose high is through it
      const after = minutes.all(coin, d.evening.at + MIN, d.start + 2 * H.DAY).find((m) => m.h > target);
      assert.strictEqual(tr.at, after.t, `${coin} ${i}: the target's minute`);
      assert.deepStrictEqual([tr.year, tr.window], [2024, "Out1"]);
    }
    assert.ok(got.days >= 21, `${coin}: ${got.days} days read`);
  }
});

test("against chance: the same seed draws the same sets, another seed others", () => {
  const a = S.market(db, "BTC", SETUP, { from: built.from, to: built.to, sets: 20, seed: 7 });
  const b = S.market(db, "BTC", SETUP, { from: built.from, to: built.to, sets: 20, seed: 7 });
  const c = S.market(db, "BTC", SETUP, { from: built.from, to: built.to, sets: 20, seed: 8 });
  assert.strictEqual(a.sets.done, 20);
  assert.deepStrictEqual(a.sets, b.sets);
  assert.notDeepStrictEqual(a.sets.sums, c.sets.sums);
  assert.ok(a.sets.counts.every((n) => n > 0 && n <= a.trades.length));
});

test("the baseline keeps inside its time budget and says how many sets it made", () => {
  const got = S.market(db, "BTC", SETUP, { from: built.from, to: built.to, sets: 100000, budget: 300 });
  assert.ok(got.sets.done > 0 && got.sets.done < 100000, `${got.sets.done} sets`);
});

test("the seeded numbers are the same for a seed", () => {
  const a = S.rng(42), b = S.rng(42);
  assert.deepStrictEqual([a(), a(), a()], [b(), b(), b()]);
});

test("an entry at the close is in at the close: filled at the open of the minute that follows it", () => {
  const s = { ...SETUP, entry: { at: "close" }, stop: { ref: { kept: "swept", field: "price" }, pct: -0.1 } };
  const got = S.market(db, "BTC", s, { from: built.from, to: built.to, sets: 1 });
  assert.ok(got.trades.length > 0);
  const M = S.minutesOf(db, "BTC", built.from, built.to);
  for (const tr of got.trades) {
    assert.strictEqual(tr.filled, tr.formed, "in at the forming close");
    // the same trade played as a market entry from that close, by the strict player: the same exit and R
    const direct = S.play(M, { side: 1, entryTime: tr.formed, market: true, entry: tr.entry, stop: tr.stop, target: tr.target });
    assert.deepStrictEqual([tr.exit, tr.R, tr.at], [direct.exit, direct.R, direct.at]);
    assert.notStrictEqual(tr.exit, "not triggered", "never left waiting for a trade through");
  }
});

test("a trade's tick is read from the 30 days before its order, never after it", () => {
  // minutes before the order on a step of 0.01, after it on a step of 0.5: the tick is the one before
  const n = 3000, M = { n, t: new Float64Array(n), o: new Float64Array(n), h: new Float64Array(n), l: new Float64Array(n), c: new Float64Array(n) };
  for (let i = 0; i < n; i++) {
    const p = i < 2000 ? 100 + (i % 7) * 0.01 : 100 + (i % 7) * 0.5;
    M.t[i] = i * MIN; M.o[i] = p; M.h[i] = p; M.l[i] = p; M.c[i] = p;
  }
  assert.strictEqual(S.tickBefore(M, 2000 * MIN, {}), 0.01);
  const kept = {};
  S.tickBefore(M, 2000 * MIN, kept);
  assert.strictEqual(kept.tick, undefined, "a short history is never kept: under half a month of minutes");
});

test("the baseline draws only closes inside the span, never the warm up's, and each year's days are counted", () => {
  const from = built.from + 7 * H.DAY;
  const got = S.market(db, "BTC", SETUP, { from, to: built.to, sets: 30, seed: 3 });
  assert.ok(got.sets.done === 30);
  assert.deepStrictEqual(Object.keys(got.daysByYear), ["2024"]);
  assert.strictEqual(got.daysByYear["2024"], got.days);
  // every random close is inside the span: a run from a week later draws from that week on, so its sums differ from a
  // run of the whole span with the same seed, and none is played from before `from`
  const whole = S.market(db, "BTC", SETUP, { from: built.from, to: built.to, sets: 30, seed: 3 });
  assert.notDeepStrictEqual(got.sets.sums, whole.sets.sums);
});
