// The session edge program's second round (D139, engine/session-edge2.js): every feature a trade reads is known when its order is
// set (the candles cut there give the same features), the outside windows sit between the killzones, the trades keep their rules
// (the stop past the extreme or a zone or a swing, a level target at least 1.5R, the fill in the window, closed within 36 hours).
// Run: node --test cockpit/tests/session-edge2.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const E = require("../engine/session-edge2.js");
const E1 = require("../engine/session-edge.js");
const H = require("../research/lib/harness.js");

const MIN = 60000;
const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "killzone-trades.json"), "utf8"));
const setOf = (f, cut = Infinity) => {
  const keep = (b, ms) => b.filter((x) => x.time + ms <= cut);
  const b5 = keep(bars(f.b5), 5 * MIN);
  return { b5, b15: keep(H.aggregate(bars(f.b5), 15), 15 * MIN), b1h: keep(bars(f.b1h), 60 * MIN), b4h: keep(bars(f.h4), 240 * MIN), b1d: keep(bars(f.d1), 1440 * MIN), b1w: keep(bars(f.w1), 10080 * MIN) };
};
const minutesOf = (f) => (a, z) => bars(f.m1.filter((r) => r[0] >= a && r[0] < z));

for (const f of FIX.slice(0, 3)) {
  test(`the cut test, ${f.coin} ${f.day}: every feature the same from the candles cut when the order is set`, () => {
    const full = E.prepare(setOf(f), minutesOf(f));
    let seen = 0;
    for (const d of E.days(full)) {
      for (const p of E.PAIRS) {
        const kz = d[p.kz];
        if (!kz || kz.start < f.from || kz.end > f.to) continue;
        const row = E.label(full, d, p);
        if (!row || !row.k) continue;
        for (const [kind, x] of Object.entries(row.k)) {
          // the window's candles up to the order, everything after it cut
          const cut = E.prepare(setOf(f, x.at), minutesOf(f));
          const dc = E.days(cut).find((q) => q.day === d.day) || {};
          const ctx2 = Object.assign(cut, {});
          const r2 = E.label(ctx2, Object.assign({}, dc, { [p.kz]: kz, [p.ref]: d[p.ref] }), p);
          const x2 = r2 && r2.k && r2.k[kind];
          if (!x2) continue;
          for (const cn of Object.keys(x2.f)) {
            if (x2.T[cn] !== x.T[cn]) continue; // the cut run must see the same order time to compare
            seen++;
            assert.deepStrictEqual(x2.f[cn], x.f[cn], `${p.key} ${kind} ${cn} ${new Date(x.T[cn]).toISOString()}`);
          }
        }
      }
    }
    assert.ok(seen >= 2, `compared ${seen}`);
  });
}

test("the outside windows sit between the killzones, on the New York clock", () => {
  const f = FIX[0], ctx = E.prepare(setOf(f), minutesOf(f));
  const d = E.days(ctx).find((x) => x.London && x.NYAM && x.NYPM && x.Out1 && x.Out2 && x.Out3);
  assert.ok(d);
  assert.strictEqual(d.Out1.start, d.London.end);
  assert.strictEqual(d.Out1.end, d.NYAM.start); // 05:00 to 09:30
  assert.strictEqual(d.Out2.start, d.NYAM.end);
  assert.strictEqual(d.Out2.end, d.NYPM.start); // 11:00 to 13:30
  assert.strictEqual(d.Out3.start, d.NYPM.end);
  assert.strictEqual(d.Out3.end - d.Out3.start, 4 * 3600000); // 16:00 to 20:00
});

test("the trades keep their rules: past the extreme, at least 1.5R to a level, filled in the window, never closed by time", () => {
  let n = 0;
  for (const f of FIX) {
    const ctx = E.prepare(setOf(f), minutesOf(f));
    for (const d of E.days(ctx)) for (const p of E.PAIRS) {
      const kz = d[p.kz];
      if (!kz || kz.start < f.from || kz.end > f.to) continue;
      const row = E.label(ctx, d, p);
      if (!row || !row.k) continue;
      for (const [kind, x] of Object.entries(row.k)) for (const key of Object.keys(x.res)) {
        const got = E.position(ctx, d, p, kind, key);
        assert.ok(got, key);
        const [R, fillMin, exitMin, entry, stop, target, , exit, filledAt, exitAt] = got.res, side = got.side, risk = side * (entry - stop);
        // D173 (19.7a): a limit order that does not fill says so, a market entry always fills
        if (filledAt == null) { assert.ok(key.split("|")[1] === "mid", `${key} only a limit order goes unfilled`); assert.ok(R == null && (exit === "unfilled" || exit == null), `${key} unfilled is no trade`); continue; }
        n++;
        assert.ok(risk > 0 && side * (target - entry) > 0, key);
        if (key.endsWith("|level")) assert.ok(side * (target - entry) >= 1.5 * risk - 1e-9, `${key} pays 1.5R`);
        assert.ok(filledAt >= kz.start + 30 * MIN && filledAt <= kz.end - 10 * MIN, `${key} filled in the window`);
        assert.notStrictEqual(exit, "time", `${key} is never closed by time (D160)`);
        if (exit === "stop") assert.strictEqual(R, -1);
        assert.strictEqual(fillMin, Math.round((filledAt - kz.start) / MIN));
        if (exitMin != null) assert.strictEqual(exitMin, Math.round((exitAt - kz.start) / MIN));
      }
    }
  }
  assert.ok(n > 50, `checked ${n}`);
});

test("a trade's features are read at its own confirmation: the 15m entry's CHoCH is the 15m candle's, not the 5m's", () => {
  // the audit of 2026-10-17: 538 of 3,797 Found trades said change of character where the candles showed a break of structure or
  // the other way round. The engine read every feature at the first confirmation (5m or 15m) and gave it to the trade on the other
  // timeframe too.
  let n = 0, wrong = 0;
  for (const f of FIX) {
    const ctx = E.prepare(setOf(f), minutesOf(f));
    for (const d of E.days(ctx)) for (const p of E.PAIRS) {
      const kz = d[p.kz];
      if (!kz || kz.start < f.from || kz.end > f.to) continue;
      const row = E.label(ctx, d, p);
      if (!row || !row.k) continue;
      for (const [kind, x] of Object.entries(row.k)) for (const key of Object.keys(x.res)) {
        const got = E.position(ctx, d, p, kind, key), T = got.res[6], c15 = key.startsWith("c15"), fr = c15 ? ctx.f15 : ctx.f5;
        const k = E1.closedBy(fr, T), st = fr.internal[k];
        assert.ok(st && st.event && st.dir === got.side && fr.bars[k].time + fr.ms === T, `${key}: a structure break the trade's way closed at the order`);
        n++;
        if (E.feature(x, "choch", key) !== !!st.isChoch) wrong++;
        // the position rebuilt for Found carries the same features as the labelled row (the previous session's behaviour too)
        assert.deepStrictEqual(got.f, x.f, `${p.key} ${kind} ${key}: the rebuilt position's features`);
      }
    }
  }
  assert.ok(n > 50, `checked ${n}`);
  assert.strictEqual(wrong, 0, `${wrong} of ${n} trades carry another confirmation's change of character`);
});

// D173 (19.7b), the trader: "Just because Asia session was swept outside of London, that doesn't mean it should not be valid
// afterwards": the early take, the reference's own high or low taken in the gap before the window, the turn inside it
test("an early take is the reference's own level taken in the gap before the window, its turns close inside the window", () => {
  let n = 0, turns = 0;
  for (const f of FIX) {
    const ctx = E.prepare(setOf(f), minutesOf(f));
    for (const d of E.days(ctx)) for (const p of E.PAIRS.filter((q) => q.early)) {
      const r = E.label(ctx, d, p), kz = d[p.kz], ref = d[p.ref];
      if (!r || !r.touchAt) continue;
      n++;
      assert.ok(r.touchAt >= ref.end && r.touchAt < kz.start, `${p.key}: the take sits in the gap`);
      assert.strictEqual(r.first === 1 ? r.H : r.L, r.first === 1 ? ref.high : ref.low, `${p.key}: the reference's own level`);
      for (const x of Object.values(r.k || {})) for (const T of Object.values(x.T || {})) { turns++; assert.ok(T > kz.start && T <= kz.end, `${p.key}: the turn closes inside the window`); }
    }
  }
  assert.ok(n > 10 && turns > 10, `${n} early takes, ${turns} turns in the fixtures`);
  assert.strictEqual(E.PAIRS.slice(0, 22).filter((q) => !q.early).length, 11, "the pairs in use keep their place");
  assert.deepStrictEqual(E.PAIRS.slice(11, 22).map((q) => q.key), E.PAIRS.slice(0, 11).map((q) => `${q.key}|early`));
});

// D174 (the third search, 00_rules.md), the trader: "how sweeps could happen before or after or within the session kill zones,
// compared to each other": yesterday's sessions and yesterday's range are references, Asia a traded window; each reference is
// yesterday's own session, ended before the window opens; the pairs in use keep their place
test("yesterday's sessions and range are references read from yesterday, ended before the window opens", () => {
  let n = 0, rows = 0;
  for (const f of FIX) {
    const ctx = E.prepare(setOf(f), minutesOf(f)), ds = E.days(ctx);
    for (let k = 1; k < ds.length; k++) {
      const d = ds[k], p = ds[k - 1];
      if (d.day - p.day !== 1) { assert.strictEqual(d.pDay, undefined, "no yesterday across a gap"); continue; }
      for (const s of ["London", "NYAM", "NYPM"]) if (p[s]) { n++; assert.strictEqual(d["p" + s].high, p[s].high); assert.strictEqual(d["p" + s].low, p[s].low); assert.strictEqual(d["p" + s].end, p[s].end); }
      if (d.pDay) {
        const b = ctx.b5.filter((x) => x.time >= p.Asia.start && x.time < p.NYPM.end);
        assert.strictEqual(d.pDay.high, Math.max(...b.map((x) => x.high))); assert.strictEqual(d.pDay.low, Math.min(...b.map((x) => x.low)));
      }
      for (const q of E.PAIRS.slice(22)) {
        const r = E.label(ctx, d, q);
        if (!r) continue;
        rows++;
        assert.ok(d[q.ref].end <= d[q.kz].start, `${q.key}: the reference ended before the window opened`);
        if (r.touchAt) assert.ok(q.early ? r.touchAt >= d[q.ref].end && r.touchAt < d[q.kz].start : r.touchAt >= d[q.kz].start, `${q.key}: the take sits where it belongs`);
      }
    }
  }
  assert.ok(n > 0 && rows > 0, `${n} references, ${rows} rows of the new pairs in the fixtures`);
  assert.deepStrictEqual(E.PAIRS.slice(0, 22).map((q) => q.key), [...E.PAIRS.slice(0, 11).map((q) => q.key), ...E.PAIRS.slice(0, 11).map((q) => `${q.key}|early`)], "the pairs in use keep their place");
  const block = (ks) => [...ks, ...ks.map((x) => `${x}|early`)];
  assert.deepStrictEqual(E.PAIRS.slice(22, 38).map((q) => q.key), block(["Asia|pNYPM", "Asia|pNYAM", "Asia|pDay", "London|pNYPM", "London|pNYAM", "London|pDay", "NYAM|pDay", "NYPM|pDay"]));
  // D175: the fourth search's pairs after them, each window against the same session yesterday, the gaps against yesterday
  assert.deepStrictEqual(E.PAIRS.slice(38).map((q) => q.key), block(["London|pLondon", "NYAM|pNYAM", "NYAM|pNYPM", "NYPM|pNYPM", "NYPM|pNYAM", "Out1|pDay", "Out2|pDay", "Out3|pDay"]));
});
