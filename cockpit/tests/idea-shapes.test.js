// Ideas of every shape (docs/simulator/plan-additions.md A1, a1-001): each shape's scout, the reader's windows mode on its
// condition, finds exactly the windows its known-answer world planted, opened at the right close and never earlier.
//   shape 1  a session level event: London takes the Asia low, untouched since Asia (the edge world's markers)
//   shape 2  a higher timeframe state: a 1H swing leg down of 4 percent or more, one window a leg (the shapes world)
//   shape 3  a zone: a 5m gap up of 0.5 percent or more, one window a gap, open when the gap is known (the shapes world)
//   shape 4  a combination: shape 3, only when a window of the shape 2 idea opened within a given time before it
// The reader reads at 5m closes: a window opens at the close of the 5m candle the event falls in.
// Run: node --test cockpit/tests/idea-shapes.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const W = require("../tools/test-world/markets.js");
const S = require("../tools/search.js");
const MK = require("../engine/market.js");
const K = require("../tools/rule-kit.js");

const MIN = 60000, M5 = 5 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-idea-shapes-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const ALL = ["Asia", "London", "Out1", "NYAM", "Out2", "NYPM", "Out3"], EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const close5 = (t) => Math.ceil(t / M5) * M5;
function windowsOf(world, idea, from) {
  const db = new DatabaseSync(world.file, { readOnly: true });
  try { return Object.fromEntries(world.markets.map((c) => [c, S.ideaWindows(db, null, c, idea, from, world.to).map((w) => w.t)])); }
  finally { db.close(); }
}

test("shape 1: London takes the Asia low untouched since Asia, a window at the close of the candle that took it", () => {
  const world = W.build({ size: "tiny", kind: "edge", seed: 4, dir, days: 60, markets: 3 });
  const from = world.from + 3 * DAY;
  const TAKEN_AT = { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" }, field: "at" };
  // today's Asia: the engine lists the lows of the last three Asia sessions, newest taken first, so the take must be of an
  // Asia that began within 12 hours (London taking yesterday's lower Asia low is another event)
  const TAKEN_OF = { ...TAKEN_AT, field: "of" };
  const idea = { bind: { windows: ["London"], weekdays: EVERY_DAY }, steps: [{ checks: [{ ref: TAKEN_AT, within: MIN }, { ref: TAKEN_OF, within: 12 * HOUR }] }] };
  // taken at this very close (a take known at the close before is 5 minutes old: within one minute leaves it out, and
  // with it a take before London that the close at London's open would still see)
  const got = windowsOf(world, idea, from);
  let n = 0;
  for (const coin of world.markets) {
    const want = world.markers.filter((m) => m.coin === coin && m.t >= from + DAY && m.t < world.to - DAY).map((m) => close5(m.t));
    const seen = got[coin].filter((t) => t >= from + DAY && t < world.to - DAY);
    assert.deepStrictEqual(seen, want, `${coin}: the planted takes, each at its candle's close`);
    n += want.length;
  }
  assert.ok(n >= 10, `enough takes to mean something: ${n}`);
});

const shapes = [5, 6].map((seed) => W.build({ size: "tiny", kind: "shapes", seed, dir }));
function candles(file, pair, tf) {
  const db = new DatabaseSync(file, { readOnly: true });
  const rows = db.prepare("SELECT t, o, h, l, c FROM agg WHERE pair=? AND tf=? ORDER BY t").all(pair, tf);
  db.close();
  return rows.map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
}

test("shape 2: a 1H swing leg down of 4 percent, one window a leg, at the close of the hour that confirms its low", () => {
  const LEG = { tf: "1h", fact: "leg", kind: "swing", pivot: 10 };
  const idea = {
    bind: { windows: ALL, weekdays: EVERY_DAY },
    steps: [{ checks: [{ ref: { ...LEG, field: "dir" }, is: -1 }, { ref: { ...LEG, field: "size" }, op: ">=", than: 4 }] }],
    once: { ...LEG, field: "at" },
  };
  let n = 0;
  for (const w of shapes) {
    const got = windowsOf(w, idea, w.from + 2 * DAY);
    for (const coin of w.markets) {
      const bars = candles(w.file, coin, "1h"), labels = MK.swingStructureSeries(bars, 10).labels;
      // every leg of the idea's size in the key: a planted leg, and a win's fall to the extension after it
      const legs = w.shapes.filter((p) => p.shape === 2 && p.coin === coin && p.endAt).flatMap((p) => [[p.high, p.low], ...(p.next ? [[p.next.high, p.next.low]] : [])]);
      const from = w.from + 2 * DAY; // the span read: a leg confirmed before it is not a window of it
      const want = legs.map(([, low]) => { const lo = labels.find((x) => x.price === low); return lo ? bars[lo.confirmedAt].time + HOUR : null; }).filter((t) => t != null && t >= from && t < w.to);
      assert.deepStrictEqual(got[coin], want, `${coin}: each leg once, at the hour its low is confirmed`);
      n += want.length;
    }
  }
  assert.ok(n >= 8, `enough legs to mean something: ${n}`);
});

test("shape 3: a 5m gap up of 0.5 percent, one window a gap, open when its third candle closes", () => {
  const GAP = { tf: "5m", fact: "gaps", where: { dir: 1 } };
  const idea = {
    bind: { windows: ALL, weekdays: EVERY_DAY },
    steps: [{ checks: [{ ref: { ...GAP, field: "size" }, op: ">=", than: 0.5 }, { ref: { ...GAP, field: "at" }, within: MIN }] }],
    once: { ...GAP, field: "at" },
  };
  let n = 0;
  for (const w of shapes) {
    const got = windowsOf(w, idea, w.from + 2 * DAY);
    for (const coin of w.markets) {
      const want = w.shapes.filter((p) => p.shape === 3 && p.coin === coin && p.endAt).map((p) => p.knownAt);
      assert.deepStrictEqual(got[coin], want, `${coin}: each planted gap, when it is known`);
      n += want.length;
    }
  }
  assert.ok(n >= 8, `enough gaps to mean something: ${n}`);
});

// the shape 2 and shape 3 ideas of the tests above, as constants for the combination
const LEG = { tf: "1h", fact: "leg", kind: "swing", pivot: 10 }, GAP = { tf: "5m", fact: "gaps", where: { dir: 1 } };
const SHAPE2 = { bind: { windows: ALL, weekdays: EVERY_DAY }, steps: [{ checks: [{ ref: { ...LEG, field: "dir" }, is: -1 }, { ref: { ...LEG, field: "size" }, op: ">=", than: 4 }] }], once: { ...LEG, field: "at" } };
const GAP_CHECKS = [{ ref: { ...GAP, field: "size" }, op: ">=", than: 0.5 }, { ref: { ...GAP, field: "at" }, within: MIN }];

test("shape 4: a gap up only within a time after a leg down's window, the windows the two keys say, at 1 day and at 3 days", () => {
  let kept = 0, left = 0;
  for (const within of [DAY, 3 * DAY]) {
    const idea = { bind: { windows: ALL, weekdays: EVERY_DAY }, steps: [{ checks: [...GAP_CHECKS, { ref: { idea: SHAPE2, field: "at" }, within }] }], once: { ...GAP, field: "at" } };
    for (const w of shapes) {
      const from = w.from + 2 * DAY, got = windowsOf(w, idea, from);
      for (const coin of w.markets) {
        // the leg windows the shape 2 key says (as the shape 2 test works them out), from two days before the span
        const bars = candles(w.file, coin, "1h"), labels = MK.swingStructureSeries(bars, 10).labels;
        const legs = w.shapes.filter((p) => p.shape === 2 && p.coin === coin && p.endAt).flatMap((p) => [p.low, ...(p.next ? [p.next.low] : [])]);
        const legAt = legs.map((low) => { const lo = labels.find((x) => x.price === low); return lo ? bars[lo.confirmedAt].time + HOUR : null; }).filter((t) => t != null && t >= from - 2 * DAY);
        const gaps = w.shapes.filter((p) => p.shape === 3 && p.coin === coin && p.endAt).map((p) => p.knownAt);
        const want = gaps.filter((g) => legAt.some((l) => l <= g && g - l <= within));
        assert.deepStrictEqual(got[coin], want, `${coin}, within ${within / DAY} days: the gaps the two keys say`);
        kept += want.length; left += gaps.length - want.length;
      }
    }
  }
  assert.ok(kept >= 4 && left >= 1, `the combination keeps some gaps and leaves some out: kept ${kept}, left ${left}`);
});

test("shape 4 reads the idea inside it without looking ahead: the same windows when cut at each window's open", () => {
  const idea = { bind: { windows: ALL, weekdays: EVERY_DAY }, steps: [{ checks: [...GAP_CHECKS, { ref: { idea: SHAPE2, field: "at" }, within: 3 * DAY }] }], once: { ...GAP, field: "at" } };
  const w = shapes[0], from = w.from + 2 * DAY, db = new DatabaseSync(w.file, { readOnly: true });
  try {
    let n = 0;
    for (const coin of w.markets) {
      const full = S.ideaWindows(db, null, coin, idea, from, w.to);
      for (const x of full) {
        const cut = S.ideaWindows(db, null, coin, idea, from, x.t + 1);
        assert.deepStrictEqual(cut.map((e) => e.t), full.filter((e) => e.t <= x.t).map((e) => e.t), `${coin} cut at ${new Date(x.t).toISOString()}`);
        n++;
      }
    }
    assert.ok(n >= 2, `windows to cut at: ${n}`);
  } finally {
    db.close();
  }
});

test("an idea of any time of day gets edge cases: the edge of the session its window opens in (review H1)", () => {
  let edge = 0;
  for (const w of shapes) {
    const got = S.ideaExamples({ history: w.file, idea: SHAPE2, markets: w.markets, from: w.from + 2 * DAY, to: w.to, seed: 1, budgetMs: 60000 });
    for (const e of got.edge) assert.ok(K.kzOf(e.t - 15 * MIN) !== K.kzOf(e.t) || K.kzOf(e.t + 15 * MIN) !== K.kzOf(e.t));
    edge += got.edge.length;
  }
  assert.ok(edge > 0, "an all day idea is no longer without edge cases");
});
