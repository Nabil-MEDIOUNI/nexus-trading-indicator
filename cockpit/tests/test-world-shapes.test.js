// The known-answer worlds of the idea shapes (tools/test-world/markets.js kind "shapes", docs/simulator/plan-additions.md
// A1). Every planted structure is read back through the engine's own readers, and the engine finds no other one of the
// idea's size: so a scout of each shape can later be held to find exactly the planted windows, opened at the right
// minute. Each plant's trade plays to its planted end with the engine's strict player.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const W = require("../tools/test-world/markets.js");
const MK = require("../engine/market.js");
const F = require("../engine/fvg.js");
const PP = require("../engine/position-play.js");

const MIN = 60000, HOUR = 60 * MIN;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-shapes-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const SEEDS = [5, 6];
const worlds = SEEDS.map((seed) => W.build({ size: "tiny", kind: "shapes", seed, dir }));

function candles(file, pair, tf) {
  const db = new DatabaseSync(file, { readOnly: true });
  const rows = db.prepare("SELECT t, o, h, l, c FROM agg WHERE pair=? AND tf=? ORDER BY t").all(pair, tf);
  db.close();
  return rows.map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
}
function minutes(file, pair, from) {
  const db = new DatabaseSync(file, { readOnly: true });
  const rows = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? ORDER BY t LIMIT 3000").all(pair, from);
  db.close();
  return rows.map((r) => [r.t, r.o, r.h, r.l, r.c]);
}
const play = (bars, side, entryTime, entry, stop, target) =>
  PP.play(bars, { side, entryTime, entry, stop, target, market: false }, [], { strict: true, tick: 1e-6 });

test("each world holds plants of both shapes on every market", () => {
  for (const w of worlds) {
    for (const coin of w.markets) {
      assert.ok(w.shapes.some((p) => p.shape === 2 && p.coin === coin), `${coin} shape 2`);
      assert.ok(w.shapes.some((p) => p.shape === 3 && p.coin === coin), `${coin} shape 3`);
    }
  }
});

test("shape 2: the engine's 1H swings show every planted leg, and no other leg of 4 percent", () => {
  let checked = 0;
  for (const w of worlds) {
    for (const coin of w.markets) {
      const bars = candles(w.file, coin, "1h");
      const labels = MK.swingStructureSeries(bars, 10).labels;
      const hourOf = (t) => bars.findIndex((b) => b.time === t - (t % HOUR));
      const plants = w.shapes.filter((p) => p.shape === 2 && p.coin === coin && p.endAt);
      for (const p of plants) {
        const hi = labels.find((x) => x.idx === hourOf(p.highAt) && x.price === p.high);
        const lo = labels.find((x) => x.idx === hourOf(p.lowAt) && x.price === p.low);
        assert.ok(hi, `${coin} the planted high ${p.high} at ${new Date(p.highAt).toISOString()}`);
        assert.ok(lo, `${coin} the planted low ${p.low}`);
        // the window opens at the close of the hour that confirms the low, never earlier: then the short waits at 0.5
        const openAt = bars[lo.confirmedAt].time + HOUR;
        assert.ok(openAt > p.lowAt, "the low is known only after it");
        const got = play(minutes(w.file, coin, openAt), -1, openAt, p.entry, p.stop, p.target);
        assert.strictEqual(got.exit, p.planted === "win" ? "target" : "stop", `${coin} ${JSON.stringify(got)}`);
        checked++;
      }
      // every leg of the size the idea names, a swing high then the swing low after it, is a planted one
      const legs = [];
      for (let i = 1; i < labels.length; i++) {
        const a = labels[i - 1], b = labels[i];
        if (/H/.test(a.text) && /L|Low/.test(b.text) && (a.price - b.price) / a.price >= 0.04) legs.push([a.price, b.price]);
      }
      const planted = plants.flatMap((p) => [[p.high, p.low], ...(p.next ? [[p.next.high, p.next.low]] : [])]);
      assert.deepStrictEqual(legs, planted, `${coin}: the legs of 4 percent are exactly the planted ones`);
    }
  }
  assert.ok(checked >= 8, `enough plants to mean something: ${checked}`);
});

test("shape 3: the engine finds every planted gap of 0.5 percent at its minute, no other, and the retest plays out", () => {
  let checked = 0;
  for (const w of worlds) {
    for (const coin of w.markets) {
      const bars = candles(w.file, coin, "5m");
      const found = F.fvgs(bars, 5 * MIN, { minGapPct: 0.005, now: w.to }).filter((g) => g.dir === 1 && !g.forming);
      const plants = w.shapes.filter((p) => p.shape === 3 && p.coin === coin && p.endAt);
      for (const p of plants) {
        const g = found.find((x) => x.lo === p.gapLo && x.hi === p.gapHi);
        assert.ok(g, `${coin} the planted gap ${p.gapLo} to ${p.gapHi}`);
        assert.strictEqual(g.knownAt, p.knownAt, "known when its third candle closes");
        const got = play(minutes(w.file, coin, p.knownAt), 1, p.knownAt, p.entry, p.stop, p.target);
        assert.strictEqual(got.exit, p.planted === "win" ? "target" : "stop", `${coin} ${JSON.stringify(got)}`);
        checked++;
      }
      assert.strictEqual(found.length, plants.length, `${coin}: the gaps of 0.5 percent are exactly the planted ones`);
    }
  }
  assert.ok(checked >= 8, `enough plants to mean something: ${checked}`);
});
