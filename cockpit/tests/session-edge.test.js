// The session edge engine (D137, engine/session-edge.js): what a session pair is labelled from, known at the time. The cut test:
// a session's context is the same from candles cut at its open, and what it did the same from candles cut at its close; the
// trades follow their own rules. Run: node --test cockpit/tests/session-edge.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const E = require("../engine/session-edge.js");
const H = require("../research/lib/harness.js");

const MIN = 60000;
const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "killzone-trades.json"), "utf8"));
const setOf = (f, cut = Infinity) => {
  const keep = (b, ms) => b.filter((x) => x.time + ms <= cut || cut === Infinity);
  const b5 = keep(bars(f.b5), 5 * MIN);
  return { b5, b15: H.aggregate(b5, 15).filter((x) => x.time + 15 * MIN <= cut || cut === Infinity), b1h: keep(bars(f.b1h), 60 * MIN), b4h: keep(bars(f.h4), 240 * MIN), b1d: keep(bars(f.d1), 1440 * MIN) };
};
const minutesOf = (f, cut = Infinity) => (a, z) => bars(f.m1.filter((r) => r[0] >= a && r[0] < z && r[0] + MIN <= cut));
const CONTEXT = ["before", "H", "L", "refHigh", "refLow", "open", "pdh", "pdl", "d1Swing", "h4Swing", "h1Int", "m15Int", "ema15", "ema5"];
const DURING = ["during", "first", "touchAt", "close", "backAt", "sweepExt", "takesPD", "takesP4", "takesEq", "oppKz"];

for (const f of FIX) {
  test(`the cut test, ${f.coin} ${f.day}: the context from candles cut at the open, what happened from candles cut at the close`, () => {
    const full = E.prepare(setOf(f), minutesOf(f));
    let seen = 0;
    for (const d of E.days(full)) {
      for (const p of E.PAIRS) {
        const kz = d[p.kz];
        if (!kz || kz.start < f.from || kz.end > f.to) continue;
        const row = E.label(full, d, p);
        if (!row) continue;
        seen++;
        // cut at the open: the 5m candles of the killzone are needed to label it, so the context is read from a cut at the open
        // and compared field by field
        const atOpen = E.prepare(setOf(f, kz.start), minutesOf(f, kz.start));
        const dc = E.days(atOpen).find((x) => x.day === d.day);
        // the killzone's own candles are not there yet: read the context the way label does, at the killzone's start
        const ctxRow = E.label(Object.assign(atOpen, { b5: atOpen.b5.concat(full.b5.filter((b) => b.time >= kz.start && b.time < kz.end)) }), Object.assign({}, dc, { [p.kz]: kz }), p);
        if (ctxRow) for (const k of CONTEXT) assert.deepStrictEqual(ctxRow[k], row[k], `${p.key} ${new Date(kz.start).toISOString()} ${k}`);
        const atClose = E.prepare(setOf(f, kz.end), minutesOf(f, kz.end));
        const r2 = E.label(atClose, E.days(atClose).find((x) => x.day === d.day), p);
        assert.ok(r2, `${p.key} labelled from candles cut at the close`);
        for (const k of DURING) assert.deepStrictEqual(r2[k], row[k], `${p.key} ${new Date(kz.start).toISOString()} ${k}`);
        assert.deepStrictEqual(r2.c5int, row.c5int);
        assert.deepStrictEqual(r2.c15int, row.c15int);
      }
    }
    assert.ok(seen >= 3, `labelled ${seen}`);
  });
}

// D179, the trader: "many trades open and close so fast, the system did not show them forming": a window counts when it traded
// in six 5m candles, a rule for a whole window; read live, a window still running had no row for its first 30 minutes, so
// nothing set up in it (the NY AM takes of 24 Oct showed at 16:01, the XRP trade of 11:15 at 11:30). A running window has its
// row from its first closed candle; a finished one keeps the rule.
for (const f of FIX) {
  test(`a window still running has its row from its first closed candle, ${f.coin} ${f.day}`, () => {
    const full = E.prepare(setOf(f), minutesOf(f));
    let seen = 0;
    for (const d of E.days(full)) {
      for (const p of E.PAIRS) {
        const kz = d[p.kz];
        if (!kz || kz.start < f.from || kz.end > f.to || !E.label(full, d, p)) continue;
        const cut = kz.start + 15 * MIN, ctx = E.prepare(setOf(f, cut), minutesOf(f, cut));
        const dc = E.days(ctx).find((x) => x.day === d.day);
        if (!dc || !dc[p.kz]) continue;
        const row = E.label(ctx, dc, p);
        assert.ok(row, `${p.key} ${new Date(kz.start).toISOString()}: three candles into the window, its row`);
        assert.strictEqual(row.open, E.label(full, d, p).open);
        seen++;
      }
    }
    assert.ok(seen >= 3, `checked ${seen}`);
  });
}

test("the labels follow the definitions: before, during, and a side taken before is dead for the window (D183)", () => {
  const f = FIX[0], ctx = E.prepare(setOf(f), minutesOf(f));
  let n = 0;
  for (const d of E.days(ctx)) {
    for (const p of E.PAIRS) {
      const row = d[p.kz] && d[p.kz].start >= f.from && d[p.kz].end <= f.to ? E.label(ctx, d, p) : null;
      if (!row) continue;
      n++;
      const ref = d[p.ref], kz = d[p.kz], b5 = ctx.b5, gap = b5.filter((b) => b.time >= ref.end && b.time < kz.start);
      const gh = Math.max(...gap.map((b) => b.high)), gl = Math.min(...gap.map((b) => b.low));
      assert.strictEqual(row.before, gh >= ref.high && gl <= ref.low ? "both" : gh >= ref.high ? "high" : gl <= ref.low ? "low" : "neither");
      // D183 (B1): the levels are the reference's own; a side taken before is dead for the window and never taken in it
      assert.strictEqual(row.H, ref.high);
      assert.strictEqual(row.L, ref.low);
      if (gh >= ref.high) assert.notStrictEqual(row.first, 1);
      if (gl <= ref.low) assert.notStrictEqual(row.first, -1);
      const k = b5.filter((b) => b.time >= kz.start && b.time < kz.end), hi = gh < ref.high && k.some((b) => b.high >= row.H), lo = gl > ref.low && k.some((b) => b.low <= row.L);
      if (!hi && !lo) assert.strictEqual(row.during, "nothing");
      if (hi && lo) assert.strictEqual(row.during, "both");
      if (row.during === "reversal") assert.ok(row.close <= row.H && row.close >= row.L);
      if (row.during === "continuation") assert.ok(row.first === 1 ? row.close > row.H : row.close < row.L);
    }
  }
  assert.ok(n > 0);
});

test("the trades: the stop past the extreme, the target on the far side, level targets at least 1.5R, fills inside the killzone", () => {
  let n = 0;
  for (const f of FIX) {
    const ctx = E.prepare(setOf(f), minutesOf(f));
    for (const d of E.days(ctx)) {
      for (const p of E.PAIRS) {
        const kz = d[p.kz], row = kz && kz.start >= f.from && kz.end <= f.to ? E.label(ctx, d, p) : null;
        if (!row || !row.trades) continue;
        for (const t of Object.values(row.trades)) {
          for (const [key, [R, filledAt, exitAt, entry, stop, target]] of Object.entries(t.res)) {
            n++;
            const [, tg] = key.split("|"), risk = t.side * (entry - stop);
            assert.ok(risk > 0 && t.side * (target - entry) > 0, key);
            assert.ok(t.side === 1 ? stop < t.ext : stop > t.ext, "the stop just past the extreme");
            if (tg[0] !== "R") assert.ok(t.side * (target - entry) >= 1.5 * risk - 1e-9, `${key} pays at least 1.5R`);
            else assert.ok(Math.abs(t.side * (target - entry) / risk - +tg.slice(1)) < 1e-6);
            assert.ok(filledAt >= kz.start + 30 * MIN && filledAt <= kz.end - 10 * MIN, `${key} filled inside the killzone`);
            if (R != null) assert.ok(R === -1 || Math.abs(R - t.side * (target - entry) / risk) < 1e-3);
            if (exitAt != null) assert.ok(exitAt >= filledAt - 5 * MIN);
          }
        }
      }
    }
  }
  assert.ok(n > 0, "some trades");
});
