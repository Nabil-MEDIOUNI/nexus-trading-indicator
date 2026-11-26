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

// tail: the share cut off each end of the resampled values (0.1, the middle 80 percent, unless a caller asks wider)
function luck(items, value, { rounds = 400, seed = 1, tail = 0.1 } = {}) {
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
  return { value: value(items), low: quantile(got, tail), high: quantile(got, 1 - tail), days: days.length, cases: items.length };
}

// The year check (UPDATE-1.md Chapter 16, frozen facts): the facts of the other years must predict each year left out.
// For each year with enough cases: (1) each cell's share of target first, from the other years, lies inside that year's
// own range of luck (by day, the middle 90 percent), and (2) the band that held 80 percent of the other years' paths at
// 30 minutes, 60 minutes and the path's end holds about 80 percent of that year's, within what its count allows. Most
// cells must hold, every band must. One word: confirmed, unstable, or too few to say (fewer than two years with enough).
// cases: { t, day, path } as ideaPaths gives them. yearOf: a case's year (its Berlin year).
const YEAR_MIN_CASES = 30, YEAR_MIN_DAYS = 15, BAND_AT = [30, 60, "end"];
function yearCheck(cases, { yearOf, targets = [0.5, 1, 1.5, 2], stops = [0.5, 1, 1.5, 2], seed = 1 } = {}) {
  const byYear = new Map();
  for (const c of cases) { const y = yearOf(c); if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(c); }
  const enough = [...byYear].filter(([, cs]) => cs.length >= YEAR_MIN_CASES && new Set(cs.map((c) => c.day)).size >= YEAR_MIN_DAYS).map(([y]) => y).sort();
  if (enough.length < 2) return { word: "too few to say", years: [...byYear].map(([y, cs]) => ({ year: y, cases: cs.length })).sort((a, b) => (a.year > b.year ? 1 : -1)) };
  const closeAt = (c, at) => { const p = c.path; if (!p.length) return null; const x = at === "end" ? p[p.length - 1] : p[at - 1]; return x ? x.close : null; };
  const years = [];
  for (const y of enough) {
    const out = byYear.get(y), rest = cases.filter((c) => yearOf(c) !== y);
    // (1) the cells
    let held = 0, cells = 0;
    for (const tg of targets) for (const st of stops) {
      const share = (xs) => (xs.length ? xs.filter((c) => firstHit(c.path, tg, st).first === "target").length / xs.length : null);
      // both sides have their luck: the other years' range and this year's (the middle 90 percent of each, by day) must
      // meet. One number for the other years tested this year against a value as if it had no luck, and failed a steady
      // walk 6 times in 20 (the cells of one target move together, so one unlucky row failed four at once)
      const said = luck(rest, share, { rounds: 300, seed, tail: 0.05 }), r = luck(out, share, { rounds: 300, seed: seed + 1, tail: 0.05 });
      if (!said || !r) continue;
      cells++;
      if (said.low <= r.high + 1e-9 && r.low <= said.high + 1e-9) held++;
    }
    // (2) the bands: what share of this year's paths falls inside the other years' middle 80 percent
    const bands = BAND_AT.map((at) => {
      const others = rest.map((c) => closeAt(c, at)).filter(Number.isFinite).sort((a, b) => a - b), mine = out.map((c) => closeAt(c, at)).filter(Number.isFinite);
      if (others.length < YEAR_MIN_CASES || mine.length < YEAR_MIN_CASES) return null;
      const lo = quantile(others, 0.1), hi = quantile(others, 0.9), inside = mine.filter((v) => v >= lo && v <= hi).length / mine.length;
      // a count of n holds 80 percent give or take two of its standard errors, and a little more for the band's own luck
      const slack = 2 * Math.sqrt((0.8 * 0.2) / mine.length) + 0.05;
      return { at, inside: +inside.toFixed(3), holds: Math.abs(inside - 0.8) <= slack };
    }).filter(Boolean);
    const ok = cells > 0 && held / cells >= 0.75 && bands.every((b) => b.holds);
    years.push({ year: y, cases: out.length, days: new Set(out.map((c) => c.day)).size, cellsHeld: held, cells, bands, holds: ok });
  }
  return { word: years.every((x) => x.holds) ? "confirmed" : "unstable", years };
}

module.exports = { pathOf, fan, firstHit, grid, luck, quantile, rng, yearCheck };
