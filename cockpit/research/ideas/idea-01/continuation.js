// The continuation story of idea 1, part 1 and the moments of part 2 (docs/ideas/idea-01/rules.md, 2026-11-08 02:22,
// step 6). Every event of the learning years is a reversal day or a continuation day, read on the 1m candles. Part 1: the
// share of continuation days by bucket of the trader's candidates and of the reading's own fields, each against the rest
// from whole days, by year, with the shuffled count. Part 2: the two moments the push's way (the first 5m close beyond
// the Asia level, the first 5m break with the push), each a path record for strict.py with the map built at its moment.
//
// Run: node cockpit/research/ideas/idea-01/continuation.js learning
//   Writes <data home>/idea-01/learning/cont-paths.jsonl, cont-kinds.jsonl and continuation-shares.json.
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const M = require("../../../engine/market.js");
const ST = require("../../../engine/nexus-overlay.js").SETTINGS;
const ES = require("../../../tools/entry-state.js");
const LL = require("../../../engine/level-ledger.js");
const C = require("./common.js");
const A = require("./anatomy.js");
const { levelMap } = require("./cases.js");

const FLOOR = 30; // a bucket under 30 events is out of the shuffled count (rules.md 2026-11-08 02:31)
const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, DAY = 86400000, SEED = 20261108;
const YEARS = ["2022", "2023", "2024", "2025"];
const lines = (f) => fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };

// the buckets of rules.md 02:22, x = { c, push, f } (f: the values this script reads from candles)
const way = (v, push) => (v !== "up" && v !== "down" ? null : (v === "up") === (push === 1) ? "with the push" : "against it");
const onPush = (v, push) => (v == null ? null : push === 1 ? v : 100 - v);
const posPush = (v, push) => (v == null ? null : push === 1 ? v : 1 - v);
const rsiB = (v) => (v == null ? null : v < 50 ? "under 50" : v < 60 ? "50 to 60" : v < 70 ? "60 to 70" : "70 or more");
const thirds = (v) => (v == null ? null : v < 0.33 ? "under 0.33" : v < 0.67 ? "0.33 to 0.67" : "0.67 or more");
const rel = (v) => (v == null ? null : v < 0.75 ? "under 0.75" : v < 1.25 ? "0.75 to 1.25" : "1.25 or more");
const TRADER = [
  { name: "A 5m or 15m break with the push in the first 30 minutes", f: (x) => x.f.break30 },
  { name: "Daily swing", f: (x) => way(x.c.week.d_swing, x.push) },
  { name: "4H swing", f: (x) => way(x.c.dayBefore.h4_swing, x.push) },
  { name: "15m and 1H swings", f: (x) => { const a = way(x.c.sweep.m15_swing, x.push), b = way(x.c.night.h1_swing, x.push); return !a || !b ? null : a === b ? (a === "with the push" ? "both with the push" : "both against") : "mixed"; } },
  { name: "15m RSI at the touch, on the push's side", f: (x) => rsiB(onPush(x.c.sweep.m15_rsi, x.push)) },
  { name: "5m RSI at the touch, on the push's side", f: (x) => rsiB(onPush(x.c.sweep.m5_rsi, x.push)) },
  { name: "Touch volume against the hour before", f: (x) => { const v = x.c.sweep.touch_vol_rel; return v == null ? null : v < 1 ? "under 1" : v < 2 ? "1 to 2" : v < 4 ? "2 to 4" : "4 or more"; } },
  { name: "The previous day's level on the push's side", f: (x) => { const pd = x.push === 1 ? x.c.dayBefore.pd_high : x.c.dayBefore.pd_low; return !pd || pd.taken == null ? null : pd.taken ? "taken by the touch" : "not taken"; } },
  { name: "Daily, 4H and 1H swings (a Nexus combination)", f: (x) => { const s = [way(x.c.week.d_swing, x.push), way(x.c.dayBefore.h4_swing, x.push), way(x.c.night.h1_swing, x.push)]; if (s.some((v) => !v)) return null; return s.every((v) => v === "with the push") ? "all with the push" : s.every((v) => v === "against it") ? "all against" : "mixed"; } },
  { name: "A level beyond the Asia level the push can run to", f: (x) => x.f.beyond },
];
const OWN = [
  { name: "The week's story", f: (x) => { const s = x.c.week.story; return s === "trend up" || s === "trend down" ? ((s === "trend up") === (x.push === 1) ? "trend with the push" : "trend against") : s === "range" || s === "reversal in progress" ? s : null; } },
  { name: "Daily EMA", f: (x) => { const v = x.c.week.d_ema; return v == null ? null : way(v, x.push) || "other"; } },
  { name: "Daily RSI on the push's side", f: (x) => rsiB(onPush(x.c.week.d_rsi, x.push)) },
  { name: "Daily range against its median", f: (x) => rel(x.c.week.d_range_rel) },
  { name: "The day before's direction", f: (x) => way(x.c.dayBefore.pd_dir, x.push) },
  { name: "Where the day before closed, on the push's side", f: (x) => thirds(posPush(x.c.dayBefore.pd_close_pos, x.push)) },
  { name: "Asia's direction", f: (x) => way(x.c.night.asia_dir, x.push) },
  { name: "Asia's range against its median", f: (x) => rel(x.c.night.asia_range_rel) },
  { name: "Where Asia closed, on the push's side", f: (x) => thirds(posPush(x.c.night.asia_close_pos, x.push)) },
  { name: "1H RSI of the night on the push's side", f: (x) => rsiB(onPush(x.c.night.h1_rsi, x.push)) },
  { name: "Where London opened in the box, on the push's side", f: (x) => thirds(posPush(x.c.london.london_open_pos, x.push)) },
  { name: "The path to the touch", f: (x) => x.c.london.path_to_touch || null },
  { name: "Touch minutes into London", f: (x) => { const m = x.c.london.minutes_in; return m == null ? null : m <= 60 ? "0 to 60" : m <= 120 ? "61 to 120" : "over 120"; } },
  { name: "Coins at the same side by the touch", f: (x) => { const n = x.c.london.same_side_by_now; return n == null ? null : n === 0 ? "0" : n <= 3 ? "1 to 3" : "4 or more"; } },
  { name: "BTC's SMT", f: (x) => (x.c.london.smt == null ? null : String(x.c.london.smt)) },
  { name: "5m or 15m RSI divergence at the touch", f: (x) => { const against = x.push === 1 ? "bearish" : "bullish", withP = x.push === 1 ? "bullish" : "bearish", d = [x.c.sweep.m5_div, x.c.sweep.m15_div]; return d.includes(against) ? "against the push" : d.includes(withP) ? "with the push" : "none"; } },
];

function breaks(bars, tfMs) {
  const it = M.internalStructureSeries(bars, ST.cbLength), out = [];
  for (let i = 0; i < bars.length; i++) if (it[i] && it[i].event) out.push({ closeAt: bars[i].time + tfMs, dir: it[i].dir, close: bars[i].close, kind: it[i].isChoch ? "CHoCH" : "BOS" });
  return out;
}

function main() {
  const set = process.argv[2];
  if (!["learning", "unseen", "sealed"].includes(set)) { console.error("usage: node cockpit/research/ideas/idea-01/continuation.js <learning|unseen|sealed>"); process.exit(2); } // phase 2 round 6 reads every set
  const dir = C.dataRoot(set), from = Date.parse(C.SETS[set].from + "T00:00:00Z"), to = Date.parse(C.SETS[set].to + "T00:00:00Z");
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const rows = [], recs = [];
  try {
    for (const coin of C.COINS) {
      const cf = path.join(dir, `cases-${coin}.jsonl`); if (!fs.existsSync(cf)) continue;
      const t0 = Date.now();
      const cases = lines(cf).filter((c) => c.touchAt >= from && c.touchAt < to);
      const evs = new Map(lines(path.join(dir, `days-${coin}.jsonl`)).filter((e) => e.state === "event").map((e) => [e.day, e]));
      const m1 = db.prepare("SELECT t,o,h,l,c,v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
      const agg = (tf, back) => db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, from - back * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
      const b5 = agg("5m", 10), b15 = agg("15m", 20);
      const br5 = breaks(b5, M5), br15 = breaks(b15, M15), ledger = LL.ledger(m1);
      for (const c of cases) {
        const ev = evs.get(c.day); if (!ev) continue;
        const push = c.side === "high" ? 1 : -1, T = c.touchAt, end = c.londonEnd, level = c.level;
        // the kind of day: a trigger that held to London's close is a reversal day, anything else continuation
        let kind = "continuation";
        if (!c.trigger.noTrigger) {
          const after = m1.slice(at(m1, c.trigger.choch_at), at(m1, end));
          const failed = after.some((b) => (push === 1 ? b.high > c.map.stop : b.low < c.map.stop));
          kind = failed ? "continuation" : "reversal";
        }
        // the break with the push in the first 30 minutes, only on events still without a trigger at that moment
        const cut = T + 30 * MIN, still = c.trigger.noTrigger || c.trigger.choch_at > cut;
        const withPush = (b) => b.dir === push && b.closeAt > T && b.closeAt <= Math.min(cut, end);
        const break30 = !still ? null : br5.some(withPush) || br15.some(withPush) ? "a break" : "none";
        // the nearest previous day or week level beyond the Asia level on the push's side, not taken, in Asia ranges
        const cands = [push === 1 ? c.dayBefore.pd_high : c.dayBefore.pd_low, push === 1 ? c.week.pw_high : c.week.pw_low].filter((l) => l && l.price != null && l.taken === false && push * (l.price - level) > 0);
        const dist = cands.length ? Math.min(...cands.map((l) => Math.abs(l.price - level))) / ev.asia.range : null;
        const beyond = !(ev.asia.range > 0) ? null : dist == null ? "none" : dist < 0.5 ? "under 0.5" : dist < 1.5 ? "0.5 to 1.5" : "1.5 or more";
        rows.push({ coin, day: c.day, year: c.day.slice(0, 4), group: A.groupOf(coin), push, kind, c, f: { break30, beyond } });
        // the two moments of part 2
        const fc = b5.slice(at(b5, T - M5 + 1)).find((b) => b.time + M5 > T && (b.time + M5 > end || push * (b.close - level) > 0));
        const firstClose = fc && fc.time + M5 <= end ? { closeAt: fc.time + M5, price: fc.close } : null;
        const bk = br5.find((b) => b.dir === push && b.closeAt > T && b.closeAt <= end);
        // the same two moments on the 15m (phase 8, rules.md 2026-11-08 14:13)
        const fc15 = b15.slice(at(b15, T - M15 + 1)).find((b) => b.time + M15 > T && (b.time + M15 > end || push * (b.close - level) > 0));
        const firstClose15 = fc15 && fc15.time + M15 <= end ? { closeAt: fc15.time + M15, price: fc15.close } : null;
        const bk15 = br15.find((b) => b.dir === push && b.closeAt > T && b.closeAt <= end);
        const lonOpen = (m1[at(m1, c.londonStart)] || {}).open;
        for (const [name, mo] of [["first close", firstClose], ["break", bk ? { closeAt: bk.closeAt, price: bk.close } : null], ["15m first close", firstClose15], ["15m break", bk15 ? { closeAt: bk15.closeAt, price: bk15.close } : null]]) {
          if (!mo) continue;
          const span = m1.slice(at(m1, T), at(m1, mo.closeAt)); if (!span.length) continue;
          const anchor = push === 1 ? Math.min(level, ...span.map((b) => b.low)) : Math.max(level, ...span.map((b) => b.high));
          const R = Math.abs(mo.price - anchor); if (!(R > 0)) continue;
          const st = ES.entryState(coin, mo.closeAt, mo.price, undefined);
          const levels = levelMap(ev, st, lonOpen, mo.price, R, push === 1, ledger, mo.closeAt).filter((l) => l.alive && l.target && A.KIND(l.kind)).map((l) => ({ kind: l.kind, price: l.price }));
          recs.push({ coin, day: c.day, year: c.day.slice(0, 4), group: A.groupOf(coin), side: push, touchAt: T, londonStart: c.londonStart, londonEnd: end, levels, path: name, closeAt: mo.closeAt, line: level, extreme: anchor, minutes: Math.round((mo.closeAt - T) / MIN), kind });
        }
      }
      console.log(`${coin}: ${rows.length} events, ${recs.length} moments so far, ${Math.round((Date.now() - t0) / 1000)}s`);
    }
  } finally { db.close(); }
  fs.writeFileSync(path.join(dir, "cont-paths.jsonl"), recs.map((x) => JSON.stringify(x)).join("\n") + "\n");
  fs.writeFileSync(path.join(dir, "cont-kinds.jsonl"), rows.map((x) => JSON.stringify({ coin: x.coin, day: x.day, year: x.year, group: x.group, push: x.push, kind: x.kind, ...Object.fromEntries([...TRADER, ...OWN].map((F) => [F.name, F.f(x)])) })).join("\n") + "\n");
  const out = shares(rows);
  fs.writeFileSync(path.join(dir, "continuation-shares.json"), JSON.stringify(out, null, 1));
  console.log(`idea 1 continuation: ${rows.length} events, ${out.base.continuation} continuation days (${(100 * out.base.share).toFixed(1)} percent), ${recs.length} moments`);
  console.log(`by year ${YEARS.map((y) => `${y} ${(100 * out.base.byYear[y]).toFixed(1)}`).join(", ")}`);
  console.log(`buckets counted: ${out.buckets.filter((b) => b.counts).length} of ${out.buckets.length}, largest ${out.shuffled.real.toFixed(4)} against shuffled p95 ${out.shuffled.p95.toFixed(4)}`);
}

function shares(rows) {
  const isC = (t) => (t.kind === "continuation" ? 1 : 0), mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const cells = [];
  for (const [fam, list] of [["the trader's", TRADER], ["the reading's own", OWN]]) for (const F of list) { const names = Array.from(new Set(rows.map((t) => F.f(t)).filter((v) => v != null))).sort(); for (const b of names) cells.push({ family: fam, feature: F.name, bucket: b, f: F.f }); }
  const vals = cells.map((cl) => rows.map((t) => { const v = cl.f(t); return v == null ? null : v === cl.bucket; }));
  const diff = (labels, inB, keep = () => true) => { let a = 0, an = 0, b = 0, bn = 0; for (let i = 0; i < rows.length; i++) { if (inB[i] == null || !keep(rows[i])) continue; if (inB[i]) { a += labels[i]; an++; } else { b += labels[i]; bn++; } } return an && bn ? a / an - b / bn : null; };
  const L0 = rows.map(isC);
  const byDay = new Map(); rows.forEach((t, i) => { const d = byDay.get(t.day) || []; d.push(i); byDay.set(t.day, d); });
  const dayList = Array.from(byDay.values());
  const buckets = cells.map((cl, k) => {
    const inB = vals[k], mine = rows.filter((t, i) => inB[i] === true), r = rng(SEED + k), boots = [];
    for (let s = 0; s < 2000; s++) { let a = 0, an = 0, b = 0, bn = 0; for (let q = 0; q < dayList.length; q++) for (const i of dayList[Math.floor(r() * dayList.length)]) { if (inB[i] == null) continue; if (inB[i]) { a += L0[i]; an++; } else { b += L0[i]; bn++; } } if (an && bn) boots.push(a / an - b / bn); }
    boots.sort((x, y) => x - y);
    const byYear = Object.fromEntries(YEARS.map((y) => [y, { n: mine.filter((t) => t.year === y).length, share: mean(mine.filter((t) => t.year === y).map(isC)), diff: diff(L0, inB, (t) => t.year === y) }]));
    const d = diff(L0, inB), ci = boots.length ? [boots[Math.floor(0.025 * boots.length)], boots[Math.floor(0.975 * boots.length)]] : null;
    return { family: cl.family, feature: cl.feature, bucket: cl.bucket, n: mine.length, days: new Set(mine.map((t) => t.day)).size, share: mean(mine.map(isC)), diff: d, ci, byYear, sameSignAllYears: d != null && YEARS.every((y) => byYear[y].diff != null && Math.sign(byYear[y].diff) === Math.sign(d)) };
  });
  const big = buckets.map((b) => b.n >= FLOOR && rows.length - b.n >= FLOOR);
  const real = Math.max(...buckets.map((b, k) => (big[k] ? Math.abs(b.diff || 0) : 0))), r = rng(SEED), maxes = [];
  for (let s = 0; s < 200; s++) {
    const Ls = L0.slice();
    for (const idx of dayList) { const v = idx.map((i) => Ls[i]); for (let q = v.length - 1; q > 0; q--) { const j = Math.floor(r() * (q + 1)); [v[q], v[j]] = [v[j], v[q]]; } idx.forEach((i, q) => { Ls[i] = v[q]; }); }
    maxes.push(Math.max(...vals.map((inB, k) => (big[k] ? Math.abs(diff(Ls, inB) || 0) : 0))));
  }
  maxes.sort((a, b) => a - b);
  const shuffled = { real, median: maxes[100], p95: maxes[190] };
  buckets.forEach((b, k) => { b.inShuffle = big[k]; });
  for (const b of buckets) b.counts = !!(b.inShuffle && b.ci && (b.ci[0] > 0 || b.ci[1] < 0) && b.sameSignAllYears && Math.abs(b.diff) > shuffled.p95);
  const groups = {}; for (const g of ["majors", "large", "thin"]) { const s = rows.filter((t) => t.group === g); groups[g] = { n: s.length, share: mean(s.map(isC)) }; }
  return { idea: 3, step: 6, run: new Date().toISOString(), base: { events: rows.length, days: byDay.size, continuation: L0.reduce((s, x) => s + x, 0), share: mean(L0), byYear: Object.fromEntries(YEARS.map((y) => [y, mean(rows.filter((t) => t.year === y).map(isC))])), byYearN: Object.fromEntries(YEARS.map((y) => [y, rows.filter((t) => t.year === y).length])), groups, noTrigger: rows.filter((t) => t.c.trigger.noTrigger).length }, buckets, shuffled };
}

if (require.main === module) main();
