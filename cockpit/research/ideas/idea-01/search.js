// The one engine of idea 1's phase 2 (docs/ideas/idea-01/prompt.md section 7, docs/ideas/idea-01/rules.md, round sections): every
// event of a set played once in every entry, cancel, stop and target of the round's grid, with a random entry beside each
// (a market at a random minute from the trade's own moment to London's close, the same stop distance and target R), and
// the path in R before the exit for the reading of the losers. A play is [result, target R, minutes to the exit, the best R
// before a stop, the random entries mean R, the target traded after the stop (1 or 0), the risk in percent of the price]. The filters are applied after, by score.js, on these plays.
//
// The racer: for one fill, the running worst and best price from the fill are built once (the best from the minute after,
// as the strict player reads a target), then every stop and target is the first minute its price is crossed, found by a
// binary search. A stop fills at the stop (the loss is -1R on the order's risk), a target at the target. At most 24 hours,
// an exchange silence before the result makes it unknown. The trades the loop keeps are played again on play_strict.
//
// Run: node cockpit/research/ideas/idea-01/search.js <learning|sealed> <round> [--coins A,B]
//   Writes <data home>/idea-01/<set>/search-<round>-<coin>.jsonl, one line per event.
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const M = require("../../../engine/market.js");
const ST = require("../../../engine/nexus-overlay.js").SETTINGS;
const C = require("./common.js");
const A = require("./anatomy.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR, HOLD = 24 * HOUR, SEED = 20261108, DRAWS = 3;
const lines = (f) => fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
function silenceIn(sil, a, b) { for (const s of sil) if (s[1] > a && s[0] < b) return s; return null; }

// ---- the grid of a round (rules.md names the round's grid; a round adds to it, it never edits an earlier one)
const GRIDS = {
  r1: {
    entries: [
      { id: "5m line", trig: "5m", kind: "limit" },
      { id: "5m line, cancel on a change against", trig: "5m", kind: "limit", cancel: "choch" },
      { id: "5m line, cancel after 30 minutes", trig: "5m", kind: "limit", cancel: 30 },
      { id: "5m close", trig: "5m", kind: "market" },
      { id: "15m close", trig: "15m", kind: "market" },
      { id: "15m line", trig: "15m", kind: "limit" },
      { id: "15m line, cancel on a change against", trig: "15m", kind: "limit", cancel: "choch" },
      { id: "5m line armed at the 15m close", trig: "5m+15m", kind: "limit" },
    ],
    stops: [
      { id: "the extreme", f: "x", k: 1 },
      { id: "half the extreme's distance", f: "x", k: 0.5 },
      { id: "the extreme and 10 percent", f: "x", k: 1.1 },
      { id: "the extreme and 25 percent", f: "x", k: 1.25 },
      { id: "beyond the next level, within 3 times", f: "level", max: 3, fallback: false },
      { id: "beyond the next level, within 3 times, else the extreme", f: "level", max: 3, fallback: true },
      { id: "beyond the next day or 4H level, within 4 times", f: "level", max: 4, kinds: /^(PD|P4H|PW|Asia)/, fallback: false },
    ],
    targets: [1, 1.2, 1.5, 2, "near level"],
  },
  // round 3 (rules.md 2026-11-08 08:40): the 15m close as a market, the stop from 30 to 100 percent of the sweep's distance,
  // the targets from 1R to 1.5R
  r3: {
    entries: [{ id: "15m close", trig: "15m", kind: "market" }],
    stops: [0.3, 0.4, 0.5, 0.6, 0.75, 1].map((k) => ({ id: `${Math.round(k * 100)} percent of the sweep`, f: "x", k })),
    targets: [1, 1.1, 1.2, 1.3, 1.5],
  },
  // round 5 (rules.md 2026-11-08 09:13): the stop moved to the entry once the trade has gone +1R or +0.8R
  r5: {
    entries: [{ id: "15m close", trig: "15m", kind: "market" }],
    stops: [0.5, 0.6].flatMap((k) => [null, 1, 0.8].map((be) => ({ id: `${Math.round(k * 100)} percent of the sweep${be ? `, to the entry at +${be}R` : ""}`, f: "x", k, be }))),
    targets: [1.5, 2, 2.5],
  },
  // round 6 (rules.md 2026-11-08 09:20): continuation, the push's way, from cont-paths.jsonl (continuation.js)
  c1: {
    paths: "cont-paths.jsonl",
    entries: [
      { id: "the first 5m close beyond, a market", trig: "first close", kind: "market" },
      { id: "the first 5m break with the push, a market", trig: "break", kind: "market" },
      { id: "back to the Asia level after the first close", trig: "first close", kind: "limit" },
    ],
    stops: [0.5, 0.75, 1, 1.25].map((k) => ({ id: `${Math.round(k * 100)} percent of the far side`, f: "x", k })),
    targets: [1, 1.2, 1.5, 2, "near level"],
  },
  // phase 3 round 1 (rules.md 2026-11-08 10:23): the trader's 5m line, the stop past the extreme by a share of the 15m
  // ATR, the story's target, no trade with a risk under 1 ATR
  p1: {
    entries: [
      { id: "5m line", trig: "5m", kind: "limit" },
      { id: "5m line, cancel on a change against", trig: "5m", kind: "limit", cancel: "choch" },
    ],
    stops: [0, 0.25, 0.5, 1].map((b) => ({ id: b ? `${b} ATR past the extreme` : "the extreme", f: "atr", b, minRiskAtr: 1 })),
    targets: ["story", 1.5],
  },
  // phase 3 round 2 (rules.md 2026-11-08 10:29): the days the 15m turns, the 5m line armed at the 15m close or a market at it
  p2: {
    entries: [
      { id: "5m line armed at the 15m close", trig: "5m+15m", kind: "limit" },
      { id: "15m close", trig: "15m", kind: "market" },
    ],
    stops: [0.5, 1].map((b) => ({ id: `${b} ATR past the extreme`, f: "atr", b, minRiskAtr: 1 })),
    targets: ["story", 1.5, 2],
  },
  // phase 3 round 3 (rules.md 2026-11-08 10:33): continuation, the stop past the far side by an ATR share
  p3: {
    paths: "cont-paths.jsonl",
    entries: [
      { id: "the first 5m close beyond, a market", trig: "first close", kind: "market" },
      { id: "back to the Asia level after the first close", trig: "first close", kind: "limit" },
    ],
    stops: [0.5, 1].map((b) => ({ id: `${b} ATR past the far side`, f: "atr", b, minRiskAtr: 1 })),
    targets: ["story", 1.5, 2],
  },
  // phase 8 round 1 (rules.md 2026-11-08 14:13): the whole grid of the map, reversal (m1) and continuation (m2), no
  // minimum risk (the slop rule is applied by screen.js from the ATR stored with each play)
  m1: {
    entries: [
      { id: "5m close", trig: "5m", kind: "market" },
      { id: "5m line", trig: "5m", kind: "limit" },
      { id: "15m close", trig: "15m", kind: "market" },
      { id: "15m line", trig: "15m", kind: "limit" },
    ],
    stops: [
      ...[0, 0.1, 0.25, 0.5, 1].map((b) => ({ id: b ? `${b} ATR past the extreme` : "the extreme", f: "atr", b, minRiskAtr: 0 })),
      ...[0.5, 0.75].map((k) => ({ id: `${Math.round(k * 100)} percent of the sweep`, f: "x", k })),
      { id: "beyond the nearest level", f: "level", max: 3 },
    ],
    targets: [1, 1.2, 1.5, 2, 2.5, "near level", "first level"],
  },
  // round 5 (rules.md): the pullback entries of every moment (pullmoments.js), the trader's fib, the gap, the order block
  m3: {
    paths: "pull-paths.jsonl",
    keepSide: true,
    cancelOnTarget: true,
    entries: ["5m", "15m", "first close", "break", "15m first close", "15m break"].flatMap((m) => ["fib 0.5","fib 0.618","fib 0.705","fib 0.79","gap","order block"].map((k) => ({ id: `${m} ${k}`, trig: `${m} ${k}`, kind: "limit" }))),
    stops: [
      ...[0, 0.1, 0.25, 0.5].map((b) => ({ id: b ? `${b} ATR past the extreme` : "the extreme", f: "atr", b, minRiskAtr: 0 })),
      { id: "beyond the nearest level", f: "level", max: 3 },
      { id: "beyond the order block", f: "ob" },
    ],
    targets: [1, 1.2, 1.5, 2, "near level", "first level", "fib -0.236", "fib -0.618"],
  },
  // round 6a (rules.md 2026-11-08 16:15): the market entries with the 1H and 4H internal leg's stops and fib targets
  m4: {
    paths: "htf-paths.jsonl",
    keepSide: true,
    entries: [
      { id: "5m close", trig: "5m", kind: "market" },
      { id: "15m close", trig: "15m", kind: "market" },
      { id: "the first 5m close beyond", trig: "first close", kind: "market" },
      { id: "the first 5m break with the push", trig: "break", kind: "market" },
      { id: "the first 15m close beyond", trig: "15m first close", kind: "market" },
      { id: "the first 15m break with the push", trig: "15m break", kind: "market" },
    ],
    stops: [
      ...[0, 0.1, 0.25, 0.5].map((b) => ({ id: b ? `${b} ATR past the extreme` : "the extreme", f: "atr", b, minRiskAtr: 0 })),
      { id: "beyond the 1H internal point", f: "kind", kind: "stop 1h internal" },
      { id: "beyond the 4H internal point", f: "kind", kind: "stop 4h internal" },
      { id: "beyond the previous day level", f: "kind", kind: "stop PD" },
      // round 23 (rules.md 19:55): beyond the 5m and 15m swing point behind the sweep
      { id: "beyond the 5m swing point", f: "kind", kind: "stop 5m swing" },
      { id: "beyond the 15m swing point", f: "kind", kind: "stop 15m swing" },
    ],
    targets: [1, 1.2, 1.5, 2, "fib 1h 0", "fib 1h -0.236", "fib 1h -0.618", "fib 4h 0", "fib 4h -0.236", "fib 4h -0.618", "fib 5m swing 0", "fib 15m swing 0"],
  },
  // round 7 (rules.md 2026-11-08 16:34): the reclaim, a market at the first 5m close back inside the Asia range
  m5: {
    paths: "reclaim-paths.jsonl",
    keepSide: true,
    entries: [{ id: "5m reclaim", trig: "5m reclaim", kind: "market" }],
    stops: [0, 0.1, 0.25].map((b) => ({ id: b ? `${b} ATR past the extreme` : "the extreme", f: "atr", b, minRiskAtr: 0 })),
    targets: [1, 1.2, 1.5, 2, "at Asia mid", "at London open", "at Asia other"],
  },
  m2: {
    paths: "cont-paths.jsonl",
    entries: [
      { id: "the first 5m close beyond", trig: "first close", kind: "market" },
      { id: "the first 5m break with the push", trig: "break", kind: "market" },
      { id: "the first 15m close beyond", trig: "15m first close", kind: "market" },
      { id: "the first 15m break with the push", trig: "15m break", kind: "market" },
    ],
    stops: [
      ...[0.25, 0.5, 1].map((b) => ({ id: `${b} ATR past the far side`, f: "atr", b, minRiskAtr: 0 })),
      ...[0.75, 1, 1.25].map((k) => ({ id: `${Math.round(k * 100)} percent of the far side`, f: "x", k })),
      { id: "beyond the nearest level", f: "level", max: 3 },
    ],
    targets: [1, 1.2, 1.5, 2, 2.5, "near level", "first level"],
  },
};

// the stop price of a rule, from the entry price p, the sweep extreme x and the levels on the stop's side
function stopOf(rule, side, p, x, levels, atr15) {
  const d = side * (p - x);
  if (!(d > 0)) return null;
  if (rule.f === "atr") { if (!(atr15 > 0)) return null; const s = x - side * rule.b * atr15; return side * (p - s) < rule.minRiskAtr * atr15 ? null : s; }
  if (rule.f === "x") return p - side * rule.k * d;
  // round 6a: beyond a named level of the moment (the 1H or 4H swing point, the previous day's level behind the extreme)
  if (rule.f === "kind") { const L = levels.find((l) => l.kind === rule.kind); if (!L || !(side * (p - L.price) > 0)) return null; return L.price - side * 0.05 * side * (p - L.price); }
  // round 5: beyond the far edge of the order block the entry sits on (a level "OB far" of the moment)
  if (rule.f === "ob") { const L = levels.find((l) => l.kind === "OB far"); if (!L || !(side * (p - L.price) > 0)) return null; return L.price - side * 0.05 * side * (p - L.price); }
  const beyond = levels.filter((l) => side * (x - l.price) > 0 && (!rule.kinds || rule.kinds.test(l.kind))).sort((a, b) => side * (b.price - a.price));
  const L = beyond[0];
  if (L && side * (p - L.price) <= rule.max * d) { const dl = side * (p - L.price); return L.price - side * 0.05 * dl; }
  return rule.fallback ? x : null;
}
// the target price: a fixed R, or the nearest level in front between 1R and 2R, else 1.5R, or the first level in front
// from 0.5R to 3R (phase 8, no trade without one)
function targetOf(t, side, p, risk, levels) {
  // round 5: the trader's fib extension of the moment's leg (a level "fib -0.236" or "fib -0.618"), from 0.3R
  // round 7: a named level of the moment ("at Asia mid", "at London open", "at Asia other"), from 0.3R
  if (/^at /.test(t)) { const L = levels.find((l) => l.kind === t.slice(3)); if (!L) return null; const r = side * (L.price - p) / risk; return r >= 0.3 ? { price: L.price, r } : null; }
  if (/^fib /.test(t)) { const L = levels.find((l) => l.kind === t); if (!L) return null; const r = side * (L.price - p) / risk; return r >= 0.3 ? { price: L.price, r } : null; }
  if (t === "first level") { const a = levels.map((l) => ({ price: l.price, r: side * (l.price - p) / risk })).filter((l) => l.r >= 0.5 && l.r <= 3).sort((x, y) => x.r - y.r); return a.length ? a[0] : null; }
  if (t === "story") { const a = levels.map((l) => ({ price: l.price, r: side * (l.price - p) / risk })).filter((l) => l.r >= 1 && l.r <= 3).sort((x, y) => x.r - y.r); return a.length ? a[0] : null; }
  if (t !== "near level") return { price: p + side * t * risk, r: t };
  const ahead = levels.map((l) => ({ price: l.price, r: side * (l.price - p) / risk })).filter((l) => l.r >= 1 && l.r <= 2).sort((a, b) => a.r - b.r);
  return ahead.length ? ahead[0] : { price: p + side * 1.5 * risk, r: 1.5 };
}

// one fill's path: the running worst (from the fill minute) and best (from the next minute) prices, in price
function pathOf(m1, sil, i0, t0, side) {
  const end = t0 + HOLD, s = silenceIn(sil, t0, end), lim = s ? s[0] : end, worst = [], best = [], times = [], opens = [];
  let w = -Infinity, b = -Infinity, k = i0;
  for (; k < m1.length && m1[k].time < lim; k++) {
    const bar = m1[k];
    w = Math.max(w, side === 1 ? -bar.low : bar.high); // the adverse price, signed so that larger is worse
    if (k > i0) b = Math.max(b, side === 1 ? bar.high : -bar.low);
    worst.push(w); best.push(b); times.push(bar.time); opens.push(bar.open);
  }
  const last = times.length ? times[times.length - 1] : null;
  return { worst, best, times, opens, unresolved: s || last == null || last < end - HOUR ? "unknown" : "open" };
}
const firstAt = (arr, v) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < v) lo = m + 1; else hi = m; } return lo < arr.length ? lo : -1; };
// the result of a stop and a target on a path: "w" | "l" | "o" | "u", the exit minute, and the best R before the exit
function resolve(P, side, p, stop, target) {
  const sv = side === 1 ? -stop : stop, tv = side === 1 ? target : -target;
  // a target needs a trade through it: the best price must pass it
  const ks = firstAt(P.worst, sv), kt = firstAt(P.best, tv + Math.abs(tv) * 1e-12);
  const risk = side * (p - stop);
  if (kt >= 0 && (ks < 0 || kt < ks)) return { r: "w", at: P.times[kt] };
  if (ks >= 0) {
    // the best the trade got in R before its stop minute (best is signed: the high on a long, minus the low on a short)
    const b = ks > 0 ? P.best[ks - 1] : -Infinity, favour = Number.isFinite(b) ? (side === 1 ? b - p : p + b) : 0;
    // a minute that opens beyond the stop fills it at the open, as play_strict does (rules.md 2026-11-08 09:35)
    const fillAt = ks > 0 && (side === 1 ? P.opens[ks] < stop : P.opens[ks] > stop) ? P.opens[ks] : stop;
    return { r: "l", at: P.times[ks], best: Math.round(Math.max(0, favour / risk) * 100) / 100, after: kt >= 0, R: Math.round((side * (fillAt - p) / risk) * 1000) / 1000 }; // after: the target traded later, within the 24 hours
  }
  return { r: P.unresolved === "open" ? "o" : "u", at: null };
}

// a trade whose stop moves to the entry once it has gone beR: read minute by minute from the fill. "w" the target, "l" the
// first stop (-1R), "s" back to the entry after the move (0R), "o" or "u" unresolved
function resolveMoved(m1, sil, i0, t0, side, p, stop, target, beR) {
  const end = t0 + HOLD, s = silenceIn(sil, t0, end), lim = s ? s[0] : end, risk = side * (p - stop), moveAt = p + side * beR * risk;
  let moved = false, best = 0, last = null;
  for (let k = i0; k < m1.length && m1[k].time < lim; k++) {
    const b = m1[k], lo = b.low, hi = b.high; last = b.time;
    const stopNow = moved ? p : stop;
    if (side === 1 ? lo <= stopNow : hi >= stopNow) { const px = k > i0 && (side === 1 ? b.open < stopNow : b.open > stopNow) ? b.open : stopNow; return { r: moved ? "s" : "l", at: b.time, best: Math.round(best * 100) / 100, R: Math.round((side * (px - p) / risk) * 1000) / 1000 }; }
    if (k > i0 && (side === 1 ? hi > target : lo < target)) return { r: "w", at: b.time };
    best = Math.max(best, side * ((side === 1 ? hi : lo) - p) / risk);
    if (!moved && (side === 1 ? hi >= moveAt : lo <= moveAt)) moved = true; // effective from the next minute
  }
  return { r: s || last == null || last < end - HOUR ? "u" : "o", at: null };
}

// the 15m average range (ATR 14) of the candles closed by t (pierce.js reads it the same way)
function atrAt(b15, t, n = 14) {
  let lo = 0, hi = b15.length; const u = t - M15 + 1; while (lo < hi) { const m = (lo + hi) >> 1; if (b15[m].t < u) lo = m + 1; else hi = m; }
  if (lo < n + 1) return null;
  let s = 0; for (let i = lo - n; i < lo; i++) s += Math.max(b15[i].h - b15[i].l, Math.abs(b15[i].h - b15[i - 1].c), Math.abs(b15[i].l - b15[i - 1].c));
  return s / n;
}

function chochsOf(bars, tfMs) {
  const it = M.internalStructureSeries(bars, ST.cbLength), out = [];
  for (let i = 0; i < bars.length; i++) if (it[i] && it[i].event && it[i].isChoch) out.push({ closeAt: bars[i].time + tfMs, dir: it[i].dir, line: it[i].level });
  return out;
}

function main() {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const coinsArg = opt("--coins"), [set, round] = args;
  if (!C.SETS[set] || !GRIDS[round]) { console.error("usage: node cockpit/research/ideas/idea-01/search.js <learning|sealed> <round> [--coins A,B]"); process.exit(2); }
  const G = GRIDS[round], dir = C.dataRoot(set), from = Date.parse(C.SETS[set].from + "T00:00:00Z"), to = Date.parse(C.SETS[set].to + "T00:00:00Z");
  const silAll = JSON.parse(fs.readFileSync(path.join(dir, "silences.json"), "utf8"));
  const recs = lines(path.join(dir, G.paths || "paths.jsonl"));
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  try {
    for (const coin of coinsArg ? coinsArg.split(",") : C.COINS) {
      const cf = path.join(dir, `cases-${coin}.jsonl`); if (!fs.existsSync(cf)) continue;
      const t0 = Date.now(), sil = silAll[coin] || [];
      const cases = lines(cf).filter((c) => c.touchAt >= from && c.touchAt < to);
      const m1 = db.prepare("SELECT t,o,h,l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l }));
      const b5 = db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf='5m' AND t>=? AND t<? ORDER BY t").all(coin, from - 10 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
      const ch5 = chochsOf(b5, M5);
      const b15 = db.prepare("SELECT t,h,l,c FROM agg WHERE pair=? AND tf='15m' AND t>=? AND t<? ORDER BY t").all(coin, from - 10 * DAY, to + 2 * DAY);
      const out = [];
      for (const c of cases) {
        const side = c.side === "high" ? -1 : 1, T = c.touchAt, end = c.londonEnd;
        const mineP = recs.filter((r) => r.coin === coin && r.day === c.day), P5 = mineP.find((r) => r.path === "5m"), P15 = mineP.find((r) => r.path === "15m");
        const levels = (P5 || P15 || mineP[0] || { levels: [] }).levels;
        const row = { coin, day: c.day, year: c.day.slice(0, 4), group: A.groupOf(coin), side, touchAt: T, m5: P5 ? P5.minutes : null, m15: P15 ? P15.minutes : null, moments: Object.fromEntries(mineP.map((r) => [r.path, r.minutes])), kind: mineP[0] && mineP[0].kind, plays: {} };
        if (G.paths && !G.keepSide) row.side = -side; // continuation trades the push's way (round 5 keeps each moment's own side)
        for (const E of G.entries) {
          const P = E.trig === "15m" ? P15 : E.trig === "5m" || E.trig === "5m+15m" ? P5 : mineP.find((r) => r.path === E.trig);
          const side = P ? P.side : row.side; // a continuation moment carries the push's side
          if (!P || (E.trig === "5m+15m" && !P15)) continue;
          const armAt = E.trig === "5m+15m" ? Math.max(P5.closeAt, P15.closeAt) : P.closeAt;
          if (armAt >= end) continue;
          // the sweep extreme up to the moment the order is armed
          const span = m1.slice(at(m1, T), at(m1, armAt));
          if (!span.length) continue;
          const x = side === 1 ? Math.min(...span.map((b) => b.low)) : Math.max(...span.map((b) => b.high));
          let cancelAt = end;
          if (E.cancel === 30) cancelAt = Math.min(end, armAt + 30 * MIN);
          if (E.cancel === "choch") { const k = ch5.find((q) => q.closeAt > armAt && q.closeAt < end && q.dir === -side); if (k) cancelAt = k.closeAt; }
          const f = A.fill(m1, E.kind, side, P.line, armAt, cancelAt);
          // round 5 (the trader's script): a limit whose target is reached before it fills is cancelled. The best price
          // from the arming to the minute before the fill
          let favBefore = null;
          if (f && G.cancelOnTarget) for (let k = at(m1, armAt); k < f.i; k++) { const v = side === 1 ? m1[k].high : m1[k].low; if (favBefore === null || side * (v - favBefore) > 0) favBefore = v; }
          if (!f) { row.plays[E.id] = { none: true }; continue; }
          const p = E.kind === "limit" ? P.line : f.price; // the order's price: the risk a trader sizes on
          if (!(side * (p - x) > 0)) { row.plays[E.id] = { room: false }; continue; }
          const path0 = pathOf(m1, sil, f.i, f.t, side);
          const res = {};
          // the random entries: a market at a random minute from the trade's own moment to London's close
          const r = rng(hash(`${coin}|${c.day}|${E.trig}|${SEED}`)), draws = [];
          for (let q = 0; q < DRAWS; q++) { const t = armAt + Math.floor(r() * Math.max(1, (end - armAt) / MIN)) * MIN, i = at(m1, t); if (i < m1.length && m1[i].time < end) draws.push({ i, t: m1[i].time, price: m1[i].open, P: pathOf(m1, sil, i, m1[i].time, side) }); }
          for (const S of G.stops) {
            const stop = stopOf(S, side, p, x, G.paths ? P.levels : levels, atrAt(b15, armAt));
            if (stop == null) continue;
            const risk = side * (p - stop);
            for (const tg of G.targets) {
              const T2 = targetOf(tg, side, p, risk, G.paths ? P.levels : levels);
              if (!T2) continue;
              if (favBefore !== null && side * (favBefore - T2.price) >= 0) continue;
              // a gapped fill beyond the stop is a loss at once, a fill past the target a win (the order was placed at p)
              const o = side * (f.price - stop) <= 0 ? { r: "l", at: f.t, best: 0, R: Math.round((side * (f.price - p) / (side * (p - stop))) * 1000) / 1000 } : S.be ? resolveMoved(m1, sil, f.i, f.t, side, p, stop, T2.price, S.be) : resolve(path0, side, p, stop, T2.price);
              const base = draws.map((d) => { const st = d.price - side * risk, tp = d.price + side * T2.r * risk; const q = resolve(d.P, side, d.price, st, tp); const q2 = S.be ? resolveMoved(m1, sil, d.i, d.t, side, d.price, st, tp, S.be) : q; return q2.r === "w" ? T2.r : q2.r === "l" || q2.r === "s" ? q2.R : null; }).filter((v) => v != null);
              res[`${S.id}|${tg}`] = [o.r, Math.round(T2.r * 100) / 100, o.at ? Math.round((o.at - f.t) / MIN) : null, o.best == null ? null : o.best, base.length ? Math.round((base.reduce((s, v) => s + v, 0) / base.length) * 1000) / 1000 : null, o.after ? 1 : 0, Math.round(risk / p * 1e5) / 1e3, o.r === "w" ? Math.round(T2.r * 100) / 100 : o.R == null ? null : o.R];
            }
          }
          row.plays[E.id] = { fillAt: f.t, wait: Math.round((f.t - armAt) / MIN), x, p, side, atr: atrAt(b15, armAt), res };
        }
        out.push(row);
      }
      fs.writeFileSync(path.join(dir, `search-${round}-${coin}.jsonl`), out.map((x) => JSON.stringify(x)).join("\n") + "\n");
      console.log(`${coin}: ${out.length} events in ${Math.round((Date.now() - t0) / 1000)}s`);
    }
  } finally { db.close(); }
}

module.exports = { stopOf, targetOf, pathOf, resolve, GRIDS };
if (require.main === module) main();
