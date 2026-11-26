// Paths: what price did next (UPDATE-1.md, Chapter 16, Part 2). The pure part: no database, no server.
//
//   pathOf(rows, { t, p0, yard, side, until, max })  one case, minute by minute from its trigger t, in yardsticks, flipped
//       so his direction points up (side 1 long or none, -1 short): [{ t, close, best, worst }] where best is the highest
//       point so far in his direction and worst the lowest. rows: 1m candles { t, o, h, l, c } from t on. It stops at
//       `until` (the expiry) or after `max` minutes, whichever comes first
//   fan(paths, { minPaths = 30 })  minute by minute while at least minPaths paths are left: the middle path and the
//       bands that held the middle half and the middle 80 percent: [{ i, n, p10, p25, p50, p75, p90 }]
//   firstHit(path, target, stop)   { first: "target" | "stop" | "neither", minutes }. Inside one minute that touches both,
//       the stop counts first, as the strict player does (server/position_result.py)
//   grid(paths, targets, stops)    for each target and stop in yardsticks: how often each came first, and the middle time
//   luck(items, value, { rounds = 400, seed = 1 })  a range of luck built from days, never from cases: the days are drawn
//       again with replacement, the value worked out each time, and the 10th and 90th of those kept. items carry `day`
//   quantile(xs, q)
//
// Paths are never in price: in yardsticks of the idea, known at the trigger (Part 2, The yardstick).
"use strict";

const quantile = (xs, q) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const at = (s.length - 1) * q, lo = Math.floor(at), hi = Math.ceil(at);
  return s[lo] + (s[hi] - s[lo]) * (at - lo);
};

function pathOf(rows, { t, p0, yard, side = 1, until = Infinity, max = 24 * 60 }) {
  if (!(yard > 0) || !(p0 > 0)) return null; // a yardstick too small to be real: the case is unclean
  const out = [];
  let best = 0, worst = 0;
  for (const r of rows) {
    if (r.t < t) continue;
    if (r.t >= until || out.length >= max) break;
    const up = side === -1 ? (p0 - r.l) / yard : (r.h - p0) / yard;
    const down = side === -1 ? (p0 - r.h) / yard : (r.l - p0) / yard;
    best = Math.max(best, up);
    worst = Math.min(worst, down);
    out.push({ t: r.t, close: (side === -1 ? p0 - r.c : r.c - p0) / yard, up, down, best, worst });
  }
  return out;
}

function fan(paths, { minPaths = 30 } = {}) {
  const out = [];
  for (let i = 0; ; i++) {
    const xs = paths.filter((p) => p && p.length > i).map((p) => p[i].close);
    if (xs.length < minPaths) break;
    out.push({ i, n: xs.length, p10: quantile(xs, 0.1), p25: quantile(xs, 0.25), p50: quantile(xs, 0.5), p75: quantile(xs, 0.75), p90: quantile(xs, 0.9) });
  }
  return out;
}

function firstHit(path, target, stop) {
  for (let i = 0; i < path.length; i++) {
    const m = path[i];
    if (m.down <= -stop) return { first: "stop", minutes: i + 1 }; // the stop counts first inside one minute
    if (m.up >= target) return { first: "target", minutes: i + 1 };
  }
  return { first: "neither", minutes: path.length }; // ran out of time: counted, never dropped
}

function grid(paths, targets, stops) {
  const out = [];
  for (const target of targets) {
    for (const stop of stops) {
      const hits = paths.filter(Boolean).map((p) => firstHit(p, target, stop));
      const n = hits.length, count = (k) => hits.filter((h) => h.first === k).length;
      const t = hits.filter((h) => h.first === "target").map((h) => h.minutes);
      out.push({ target, stop, n, target_first: count("target"), stop_first: count("stop"), neither: count("neither"), minutes: quantile(t, 0.5) });
    }
  }
  return out;
}

// a seeded draw: the same seed, the same draws
function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

function luck(items, value, { rounds = 400, seed = 1 } = {}) {
  const byDay = new Map();
  for (const x of items) { if (!byDay.has(x.day)) byDay.set(x.day, []); byDay.get(x.day).push(x); }
  const days = [...byDay.values()];
  if (!days.length) return null;
  const r = rng(seed), got = [];
  for (let k = 0; k < rounds; k++) {
    const pick = [];
    for (let d = 0; d < days.length; d++) pick.push(...days[Math.floor(r() * days.length)]);
    const v = value(pick);
    if (Number.isFinite(v)) got.push(v);
  }
  return { value: value(items), low: quantile(got, 0.1), high: quantile(got, 0.9), days: days.length, cases: items.length };
}

module.exports = { pathOf, fan, firstHit, grid, luck, quantile, rng };
