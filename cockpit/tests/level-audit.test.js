// The level audit (D183, research/audit): the trader's level rules (research/autopsy/00_rules.md, section Levels) as tests.
// Each test fails while the bug it names is in the code and passes once it is fixed (research/audit/01_bug_report.md).
// Run: node --test cockpit/tests/level-audit.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const E = require("../engine/session-edge2.js");

const MIN = 60000;
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "level-audit-btc-2026-10-03.json"), "utf8"));
const m1 = FIX.m1.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
// the 1m candles into a timeframe on UTC boundaries, as server/kraken_history.py builds them
function agg(mins) {
  const ms = mins * MIN, out = [];
  let cur = null;
  for (const x of m1) {
    const t = Math.floor(x.time / ms) * ms;
    if (!cur || cur.time !== t) { cur = { time: t, open: x.open, high: x.high, low: x.low, close: x.close, volume: x.volume }; out.push(cur); }
    else { cur.high = Math.max(cur.high, x.high); cur.low = Math.min(cur.low, x.low); cur.close = x.close; cur.volume += x.volume; }
  }
  return out;
}
const BARS = { b5: agg(5), b15: agg(15), b1h: agg(60), b4h: agg(240), b1d: agg(1440) };
const minutes = (a, z) => m1.filter((x) => x.time >= a && x.time < z);
const iso = (t) => new Date(t).toISOString().slice(0, 16);

test("rules 1 and 5: a window pair takes only its reference's own high or low, untouched from the reference's end to the take (BTC, 29 Sep to 3 Oct 2026)", () => {
  const ctx = E.prepare(BARS, minutes);
  const bad = [];
  let seen = 0;
  for (const d of E.days(ctx)) {
    for (const p of E.PAIRS) {
      const ref = d[p.ref];
      if (!ref || !d[p.kz]) continue;
      const row = E.label(ctx, d, p);
      if (!row || !row.first || row.touchAt == null) continue;
      seen++;
      const lv = row.first === 1 ? row.H : row.L, own = row.first === 1 ? ref.high : ref.low;
      const touched = minutes(ref.end, row.touchAt).find((x) => (row.first === 1 ? x.high >= own : x.low <= own));
      if (lv !== own || touched) bad.push(`${p.key} ${iso(d[p.kz].start)}: took ${lv}, the reference's ${row.first === 1 ? "high" : "low"} is ${own}${touched ? `, first touched ${iso(touched.time)} UTC, before the take at ${iso(row.touchAt)}` : ""}`);
    }
  }
  assert.ok(seen > 20, `rows with a take: ${seen}`);
  assert.deepStrictEqual(bad, [], `${bad.length} takes of a dead or a replaced level:\n${bad.slice(0, 12).join("\n")}`);
});

// ---- the levels a trade reads later (the master table and the second round's zones)
const Fe = require("../engine/features.js");
function aggOf(rows, mins) {
  const ms = mins * MIN, out = [];
  let cur = null;
  for (const x of rows) {
    const t = Math.floor(x.time / ms) * ms;
    if (!cur || cur.time !== t) { cur = { time: t, open: x.open, high: x.high, low: x.low, close: x.close, volume: x.volume }; out.push(cur); }
    else { cur.high = Math.max(cur.high, x.high); cur.low = Math.min(cur.low, x.low); cur.close = x.close; cur.volume += x.volume; }
  }
  return out;
}
const byTfOf = (rows) => ({ "5m": aggOf(rows, 5), "15m": aggOf(rows, 15), "1h": aggOf(rows, 60), "4h": aggOf(rows, 240), "1d": aggOf(rows, 1440) });
const OCT3 = Date.UTC(2026, 9, 3), H = 60 * MIN;

test("the previous day is yesterday: the previous day columns read the UTC day before the candle's day (BTC 3 Oct 2026 reads 2 Oct)", () => {
  const byTf = byTfOf(m1), tab = Fe.table(byTf, "5m", { from: OCT3 + 12 * H, to: OCT3 + 12 * H + 5 * MIN }), r = Fe.rowOf(tab, 0);
  const oct2 = byTf["1d"].find((d) => d.time === OCT3 - 24 * H);
  const pdh = r.close * (1 + r.pdhDist / 100), pdl = r.close * (1 + r.pdlDist / 100);
  assert.ok(Math.abs(pdh - oct2.high) < 0.5, `the previous day high read ${pdh.toFixed(1)}, 2 October's high is ${oct2.high}`);
  assert.ok(Math.abs(pdl - oct2.low) < 0.5, `the previous day low read ${pdl.toFixed(1)}, 2 October's low is ${oct2.low}`);
});

test("rule 5, read later: a distance column never measures to a dead level (a level taken, its distance absent)", () => {
  const tab = Fe.table(byTfOf(m1), "5m", { from: OCT3, to: OCT3 + 24 * H }), bad = new Set();
  for (let i = 0; i < tab.n; i++) {
    const r = Fe.rowOf(tab, i);
    for (const [dist, taken] of [["pdhDist", "pdhTaken"], ["pdlDist", "pdlTaken"], ["p4hDist", "p4hTaken"], ["p4lDist", "p4lTaken"], ["asiaHighDist", "asiaHighTaken"], ["asiaLowDist", "asiaLowTaken"], ["londonHighDist", "londonHighTaken"], ["londonLowDist", "londonLowTaken"], ["nyamHighDist", "nyamHighTaken"], ["nyamLowDist", "nyamLowTaken"]])
      if (r[taken] === 1 && !Number.isNaN(r[dist])) bad.add(dist);
  }
  assert.deepStrictEqual([...bad], [], `distance columns that measure to a taken level: ${[...bad].join(", ")}`);
});

test("rule 4: a zone (FVG, order block) stands only until its first touch, a 1m wick into it (BTC, 3 Oct 2026)", () => {
  const ctx = E.prepare(BARS, minutes), bad = [];
  for (let t = OCT3; t < OCT3 + 24 * H; t += H) for (const dir of [1, -1]) for (const z of E.zonesAt(ctx, t, dir)) {
    const hit = minutes(z.knownAt, t).find((x) => (dir === 1 ? x.low <= z.hi : x.high >= z.lo));
    if (hit) bad.push(`${z.tf} ${z.kind} ${dir === 1 ? "demand" : "supply"} ${z.lo} to ${z.hi}, known ${iso(z.knownAt)}, touched ${iso(hit.time)}, still standing at ${iso(t)}`);
  }
  assert.deepStrictEqual(bad.slice(0, 8), [], `${bad.length} zones standing after their first touch`);
});

test("rules 1 and 2: an equal high or low is taken at the 1m minute a wick reaches it, never at its own candle's open (no look ahead)", () => {
  const ctx = E.prepare(BARS, minutes), bad = [];
  for (const e of ctx.eq) {
    if (e.knownAt < OCT3 - 48 * H) continue;
    const hit = minutes(e.knownAt, Infinity).find((x) => (e.high ? x.high >= e.level : x.low <= e.level));
    const want = hit ? hit.time : null;
    if (e.takenAt !== want) bad.push(`${e.tf} ${e.high ? "equal highs" : "equal lows"} ${e.level}: taken ${e.takenAt == null ? "never" : iso(e.takenAt)}, the first 1m touch ${want == null ? "none" : iso(want)}`);
  }
  assert.deepStrictEqual(bad.slice(0, 8), [], `${bad.length} equal highs or lows with the wrong taken minute`);
});

test("rule 1: a wick that reaches a level exactly takes it (the previous 4H high reached to the tick)", () => {
  // the first 1m candle on 3 Oct after a 4H close whose high stays under that 4H candle's high: lifted to it exactly
  const h4 = aggOf(m1, 240), rows = m1.map((x) => ({ ...x }));
  let hit = null;
  for (const c of h4) {
    if (c.time < OCT3 || hit) continue;
    const prev = h4.find((q) => q.time === c.time - 4 * H), seg = rows.filter((x) => x.time >= c.time && x.time < c.time + 4 * H);
    if (!prev || seg.some((x) => x.high >= prev.high)) continue;
    const x = seg[30]; x.high = prev.high; hit = { t: x.time, lv: prev.high };
  }
  assert.ok(hit, "a 4H candle to lift into");
  const from = Math.floor(hit.t / (5 * MIN)) * 5 * MIN + 5 * MIN, tab = Fe.table(byTfOf(rows), "5m", { from, to: from + 5 * MIN }), r = Fe.rowOf(tab, 0);
  assert.strictEqual(r.p4hTaken, 1, `the previous 4H high ${hit.lv} reached exactly at ${iso(hit.t)}: p4hTaken ${r.p4hTaken}`);
});

// ---- the clocks (bug class 3): every session box against the New York time zone itself, in the months the clocks change
const K = require("../engine/killzone-setups.js");
test("the clocks: every session box of March, October and November 2022 to 2026 holds exactly the 5m candles whose New York wall time is inside the session", () => {
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour12: false, hour: "2-digit", minute: "2-digit" });
  const wall = (t) => { const [h, m] = fmt.format(t).split(":").map(Number); return (h % 24) * 60 + m; };
  const bad = [];
  for (const y of [2022, 2023, 2024, 2025, 2026]) for (const mo of [2, 9, 10]) {
    const b5 = [];
    for (let t = Date.UTC(y, mo, 1) - DAYMS; t < Date.UTC(y, mo + 1, 1) + DAYMS; t += 5 * MIN) b5.push({ time: t, open: 1, high: 1, low: 1, close: 1, volume: 1 });
    for (const x of K.sessionBoxes(b5)) {
      const s = K.SESSIONS.find((q) => q.key === x.key), inside = b5.filter((b, i) => i >= x.i0 && i <= x.i1).map((b) => b.time);
      const want = b5.filter((b) => b.time >= x.start - 2 * DAYMS / 24 && b.time < x.end + 2 * DAYMS / 24 && wall(b.time) >= s.from && wall(b.time) < s.to && Math.abs(b.time - x.start) < DAYMS / 2).map((b) => b.time);
      if (!want.length) continue;
      if (inside[0] !== want[0] || inside[inside.length - 1] !== want[want.length - 1] || x.start !== want[0]) bad.push(`${x.key} ${iso(x.start)}: box ${iso(x.start)} candles ${iso(inside[0])} to ${iso(inside[inside.length - 1])}, New York wall clock ${iso(want[0])} to ${iso(want[want.length - 1])}`);
    }
  }
  assert.deepStrictEqual(bad, [], `${bad.length} session boxes off the New York clock`);
});
const DAYMS = 24 * 60 * MIN;

// ---- found by the second look (research/audit/03_root_cause_review.md): a winter week, After New York PM past midnight UTC
const WIN = (() => {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "level-audit-btc-2026-01-winter.json"), "utf8")).m1.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
  const b = byTfOf(rows);
  return { rows, bars: { b5: b["5m"], b15: b["15m"], b1h: b["1h"], b4h: b["4h"], b1d: b["1d"] }, minutes: (a, z) => rows.filter((x) => x.time >= a && x.time < z) };
})();

test("the previous day at an order after midnight UTC is the day that just ended, not the one before (After New York PM in winter)", () => {
  // the reads of a trade at its order: the target ladder and premium (the previous day's middle). Each must read the UTC day
  // before the order's own day; the window's row was set at its start, before midnight
  const ctx = E.prepare(WIN.bars, WIN.minutes), days = K.dayLevels(WIN.bars.b5), bad = [];
  let n = 0;
  for (const d of E.days(ctx)) for (const p of E.PAIRS) {
    if (p.kz !== "Out3" || !d[p.kz] || !d[p.ref]) continue;
    const row = E.label(ctx, d, p);
    if (!row || !row.k) continue;
    for (const [kind, x] of Object.entries(row.k)) for (const [conf, T] of Object.entries(x.T)) {
      if (T % DAYMS >= 6 * 3600000) continue; // orders after midnight UTC only
      n++;
      const y = days.find((q) => q.day === T - (T % DAYMS) - DAYMS), y2 = days.find((q) => q.day === T - (T % DAYMS) - 2 * DAYMS);
      if (!y || !y2) continue;
      const close = WIN.bars.b5.find((b) => b.time === T - 5 * MIN).close, mid = (y.high + y.low) / 2;
      if (x.f[conf].premium !== (x.side * (mid - close) > 0)) bad.push(`${p.key} ${kind} ${conf} ${iso(T)}: premium read against another day's middle`);
      // the ladder read from just inside the day before yesterday's high (a buy) and low (a sell): it must never hold that level
      for (const side of [1, -1]) {
        const old = side === 1 ? y2.high : y2.low, right = side === 1 ? y.high : y.low, from = old - side * old * 1e-6;
        if (old !== right && E.ladder(ctx, { ...row, kind }, T, side, from).includes(old)) bad.push(`${p.key} ${kind} ${conf} ${iso(T)}: the ladder holds the day before yesterday's ${side === 1 ? "high" : "low"} ${old}`);
      }
    }
  }
  assert.ok(n > 0, "orders after midnight UTC in the winter week");
  assert.deepStrictEqual(bad.slice(0, 6), [], `${bad.length} reads of the day before yesterday`);
});

test("rule 5, read later: the ladder of targets never holds the reference's opposite side once price touched it", () => {
  const ctx = E.prepare(BARS, minutes), bad = [];
  for (const d of E.days(ctx)) for (const p of E.PAIRS) {
    const ref = d[p.ref];
    if (!ref || !d[p.kz]) continue;
    const row = E.label(ctx, d, p);
    if (!row || !row.k || !row.k.rev) continue;
    const side = row.k.rev.side, opp = side === 1 ? row.H : row.L;
    for (const T of Object.values(row.k.rev.T)) {
      const hit = minutes(ref.end, T).find((x) => (side === 1 ? x.high >= opp : x.low <= opp));
      if (hit && E.ladder(ctx, { ...row, kind: "rev" }, T, side, opp - side * 1e-9).includes(opp)) bad.push(`${p.key} ${iso(d[p.kz].start)}: the opposite side ${opp} touched ${iso(hit.time)}, still a target at ${iso(T)}`);
    }
  }
  assert.deepStrictEqual(bad.slice(0, 6), [], `${bad.length} targets on a touched opposite side`);
});

test("rule 5: the stop past a 15m swing goes past a swing price had not touched before the take (both weeks)", () => {
  const bad = [];
  for (const [bb, mm] of [[BARS, minutes], [WIN.bars, WIN.minutes]]) { const ctx = E.prepare(bb, mm); for (const d of E.days(ctx)) for (const p of E.PAIRS) {
    if (!d[p.kz] || !d[p.ref]) continue;
    const row = E.label(ctx, d, p);
    if (!row || !row.k || row.touchAt == null) continue;
    for (const [kind, x] of Object.entries(row.k)) for (const T of Object.values(x.T)) {
      const got = E.position(ctx, d, p, kind, `${T === x.T.c5 ? "c5" : "c15"}|close|swing|R1.5`);
      if (!got || !got.row.sw) continue;
      const st = E.stopsAt(ctx, got.row.sw, x.side, T).stops.swing;
      if (st == null) continue;
      const lab = ctx.f15.swing.labels.find((l) => Math.abs(l.price - x.side * l.price * E1BUF - st) < 1e-9 * st);
      if (!lab) continue;
      const born = ctx.f15.bars[lab.confirmedAt].time + 15 * MIN, hit = mm(born, row.touchAt).find((m) => (x.side === 1 ? m.low <= lab.price : m.high >= lab.price));
      if (hit) bad.push(`${p.key} ${iso(d[p.kz].start)} ${kind}: the stop past the 15m swing ${lab.price}, touched ${iso(hit.time)} before the take at ${iso(row.touchAt)}`);
    }
  } }
  assert.deepStrictEqual(bad.slice(0, 6), [], `${bad.length} stops past a used swing`);
});
const E1BUF = require("../engine/session-edge.js").BUF;

// ---- Phase 10: no looking into the future. Every level state the second round reads at t (the zones, the S/R channels, the
// equal highs and lows, the target ladder) is the same from the candles cut at t as from the whole history
test("no look ahead: the level states read at t are the same from the candles cut at t (BTC, every hour of 3 Oct 2026)", () => {
  const full = E.prepare(BARS, minutes), bad = [];
  const key = (xs) => xs.map((z) => `${z.tf}|${z.kind}|${z.lo}|${z.hi}`).sort().join(",");
  for (let t = OCT3; t < OCT3 + 24 * H; t += H) {
    const keep = (b, ms) => b.filter((x) => x.time + ms <= t);
    const cutBars = { b5: keep(BARS.b5, 5 * MIN), b15: keep(BARS.b15, 15 * MIN), b1h: keep(BARS.b1h, H), b4h: keep(BARS.b4h, 4 * H), b1d: keep(BARS.b1d, 24 * H) };
    const cut = E.prepare(cutBars, (a, z) => minutes(a, Math.min(z, t)));
    for (const dir of [1, -1]) if (key(E.zonesAt(full, t, dir)) !== key(E.zonesAt(cut, t, dir))) bad.push(`zones ${dir} at ${iso(t)}`);
    for (const tf of ["15m", "1h", "4h"]) if (key(E.srAt(full, tf, t)) !== key(E.srAt(cut, tf, t))) bad.push(`S/R ${tf} at ${iso(t)}`);
    const eqAlive = (ctx) => ctx.eq.filter((e) => e.knownAt <= t && (e.takenAt == null || e.takenAt >= t)).map((e) => `${e.tf}|${e.level}|${e.high}`).sort().join(",");
    if (eqAlive(full) !== eqAlive(cut)) bad.push(`equal levels at ${iso(t)}`);
    const close = cutBars.b5[cutBars.b5.length - 1].close, row = { kind: "cont", pdh: null };
    for (const side of [1, -1]) if (E.ladder(full, row, t, side, close).join(",") !== E.ladder(cut, row, t, side, close).join(",")) bad.push(`ladder ${side} at ${iso(t)}`);
  }
  assert.deepStrictEqual(bad, []);
});

// ---- D183, the trader's trap turn: a 5m turn against the trade closed after the take and before its confirmation
test("the trap turn: the feature equals a direct scan of the 5m events between the take and the confirmation, and the F2 lists agree", () => {
  const A = require("../engine/autopsy-rules.js"), B = fs.readFileSync(path.join(__dirname, "..", "research", "autopsy", "02_base", "base_l.js"), "utf8");
  assert.ok(A.F2.includes("trapTurn") && B.includes('"trapTurn"'), "trapTurn in both F2 lists");
  const ctx = E.prepare(BARS, minutes);
  let n = 0, withTrap = 0;
  for (const d of E.days(ctx)) for (const p of E.PAIRS) {
    if (!d[p.kz] || !d[p.ref]) continue;
    const row = E.label(ctx, d, p);
    if (!row || !row.k || row.touchAt == null) continue;
    for (const x of Object.values(row.k)) for (const [conf, T] of Object.entries(x.T)) {
      const f = x.f[conf], i0 = ctx.b5.findIndex((b) => b.time === row.touchAt), i1 = ctx.b5.findIndex((b) => b.time + 5 * MIN === T);
      if (i0 < 0 || i1 < 0) continue;
      const from = p.early ? Math.max(i0, ctx.b5.findIndex((b) => b.time >= d[p.kz].start)) : i0;
      let want = false;
      for (let i = Math.max(from, i0 + 1); i <= i1; i++) { const s = ctx.f5.internal[i]; if (s && s.event && s.dir === -x.side) { want = true; break; } }
      assert.strictEqual(f.trapTurn, want, `${p.key} ${iso(d[p.kz].start)} ${conf}`);
      n++; withTrap += want;
    }
  }
  assert.ok(n > 40 && withTrap > 0 && withTrap < n, `${n} confirmations, ${withTrap} with a trap`);
});

// ---- D183, one horizon for the ladder's levels (the class of D172): a level target must not depend on how many candles the
// caller loaded. Synthetic candles: a 15m swing high 150 days back, never touched, and the same tape loaded 70 days deep.
test("the ladder reads 15m swings and equal levels within one look-back, the same from a short and a long window", () => {
  const t0 = Date.UTC(2026, 0, 1), days = 200, rows = [];
  let p = 100;
  for (let i = 0; i < days * 288; i++) { // a gentle random walk under 110, with one spike to 120 at day 50 (150 days before the end)
    const t = t0 + i * 5 * MIN, spike = i >= 50 * 288 && i < 50 * 288 + 3 ? 20 : 0;
    const wob = ((i * 7919) % 97) / 97 - 0.5;
    p = Math.max(90, Math.min(110, p + wob * 0.3));
    rows.push({ time: t, open: p, high: p + 0.2 + spike, low: p - 0.2, close: p + 0.05, volume: 1 });
  }
  const agg2 = (src, mins) => { const ms = mins * MIN, out = []; let cur = null; for (const x of src) { const k = Math.floor(x.time / ms) * ms; if (!cur || cur.time !== k) { cur = { ...x, time: k }; out.push(cur); } else { cur.high = Math.max(cur.high, x.high); cur.low = Math.min(cur.low, x.low); cur.close = x.close; } } return out; };
  const barsOf = (b5) => ({ b5, b15: agg2(b5, 15), b1h: agg2(b5, 60), b4h: agg2(b5, 240), b1d: agg2(b5, 1440) });
  const end = rows[rows.length - 1].time + 5 * MIN, T = end - 60 * MIN;
  const full = E.prepare(barsOf(rows), null), short = E.prepare(barsOf(rows.filter((x) => x.time >= end - 70 * DAYMS)), null);
  const row = { kind: "cont", pdh: null, refEnd: null };
  const a = E.ladder(full, row, T, 1, 100), b = E.ladder(short, row, T, 1, 100);
  assert.deepStrictEqual(a, b, `the ladder from 200 days ${JSON.stringify(a.slice(0, 5))} and from 70 days ${JSON.stringify(b.slice(0, 5))}`);
  assert.ok(!a.some((v) => v > 115), "the 150 day old spike is past the look-back");
});

// ---- the trader, 2026-10-25: a level touched before the window opens is dead for that window, the take happens inside the window
test("every take happens inside the window it trades, and no pair takes a level before its window opens", () => {
  assert.deepStrictEqual(E.PAIRS.filter((p) => p.early || /\|early$/.test(p.key)).map((p) => p.key), [], "no early take pair in the engine");
  const bad = [];
  for (const [bb, mm] of [[BARS, minutes], [WIN.bars, WIN.minutes]]) { const ctx = E.prepare(bb, mm); for (const d of E.days(ctx)) for (const p of E.PAIRS) {
    if (!d[p.kz] || !d[p.ref]) continue;
    const row = E.label(ctx, d, p);
    if (!row || row.touchAt == null) continue;
    if (row.touchAt < d[p.kz].start) bad.push(`${p.key} ${iso(d[p.kz].start)}: the take at ${iso(row.touchAt)} is before the window`);
  } }
  assert.deepStrictEqual(bad.slice(0, 5), [], `${bad.length} takes before their window`);
});
