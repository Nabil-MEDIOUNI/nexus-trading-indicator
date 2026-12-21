// The life of a liquidity level (engine/liquidity-swings.js): the close that confirmed it (knownAt), showed it (shownAt),
// closed through it (crossAt) and replaced it (endAt). The same fields the FVGs and the divergences carry, so the engine is
// one for every reader. No lookahead: what was known at a close stays the same when later candles arrive.
// Run: node --test cockpit/tests/liquidity-swings-life.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const LS = require("../engine/liquidity-swings.js");

const DIR = path.join(__dirname, "fixtures", "tv-liquidity");
const file = fs.readdirSync(DIR).filter((x) => x.endsWith(".json")).sort()[0];
const cap = JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8"));
const bars = cap.candles.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
const step = bars[1].time - bars[0].time;
const L = LS.SETTINGS.length;

test("every level says the close that confirmed it, showed it, crossed it and ended it, in that order", () => {
  const { levels } = LS.liquiditySwings(bars);
  assert.ok(levels.length > 10, "the capture has levels");
  for (const l of levels) {
    assert.strictEqual(l.knownAt, l.t1 + L * step + step, "known at the close of the bar that confirmed the pivot");
    assert.ok(l.shownAt != null && l.shownAt >= l.knownAt, "shown at or after it was known");
    if (l.crossAt != null) assert.ok(l.crossAt >= l.knownAt, "crossed after it was known");
    if (l.endAt != null) assert.ok(l.endAt > l.knownAt, "replaced after it was known");
    if (l.dashed) assert.ok(l.crossAt != null, "a dashed level says when it was crossed");
  }
});

test("no lookahead: a level's times known at a close stay the same when later candles arrive", () => {
  const full = LS.liquiditySwings(bars).levels;
  for (const k of [Math.floor(bars.length / 3), Math.floor(bars.length / 2), bars.length - 50]) {
    const cut = LS.liquiditySwings(bars.slice(0, k)).levels;
    const close = bars[k - 1].time + step;
    const byStart = new Map(full.map((l) => [`${l.t1} ${l.y} ${l.high}`, l]));
    for (const c of cut) {
      const f = byStart.get(`${c.t1} ${c.y} ${c.high}`);
      if (!f) continue; // kept only among the newest 500 of the cut
      assert.strictEqual(c.knownAt, f.knownAt);
      for (const key of ["shownAt", "crossAt", "endAt"]) {
        if (f[key] != null && f[key] <= close) assert.strictEqual(c[key], f[key], `${key} known by ${close}`);
        if (c[key] != null) assert.strictEqual(c[key], f[key], `${key} never moves`);
      }
    }
  }
});

test("a hole between the last two candles moves no knownAt: the step is the timeframe's own, never the gap of the last two", () => {
  const all = bars.slice(0, 300), gap = all.filter((_, i) => i !== 200 && i !== 201);
  const NOCAP = { limit: 1e9 };
  const full = LS.liquiditySwings(gap, NOCAP);
  const flat = LS.liquiditySwings(all, NOCAP);
  // the last two candles of the cut straddle the hole
  const at = gap.findIndex((b) => b.time === all[202].time);
  assert.ok(gap[at].time - gap[at - 1].time > step, "the last two candles straddle the hole");
  let compared = 0;
  for (let i = at; i < gap.length; i++) {
    const t = gap[i].time + step, cut = LS.liquiditySwings(gap.slice(0, i + 1), NOCAP);
    const known = (r) => r.levels.filter((l) => l.knownAt <= t && l.shownAt != null && l.shownAt <= t).map((l) => [l.t1, l.knownAt, l.shownAt]);
    assert.deepStrictEqual(known(cut), known(full), `close ${i}`);
    compared++;
  }
  assert.ok(compared > 50);
  // the same candles without the hole give the same stamps for the levels both lists hold
  const stamp = new Map(flat.levels.map((l) => [l.t1, l.knownAt]));
  for (const l of full.levels) if (stamp.has(l.t1) && l.knownAt - l.t1 === L * step + step) assert.strictEqual(l.knownAt, stamp.get(l.t1));
});
