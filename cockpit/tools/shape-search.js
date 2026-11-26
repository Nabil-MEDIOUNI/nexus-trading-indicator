// Charts that look like this one (docs/simulator/plan-additions.md A10): the shape of the candles closed before a cursor,
// found again across Study. The distance is the matrix profile's (the Keogh group): each window's closes scaled to the
// same size (its mean taken out, divided by its spread), then the Euclidean distance between two such windows.
// A shape search only proposes examples: it is never a condition, a filter or a part of a setup.
//
//   shapes({ db, coin, at, tf = "1h", length = 24, markets, from, to, k = 10, split }) -> { query: { coin, from, to },
//     matches: [{ coin, from, to, distance }] }
//     the shape: the last `length` candles of `tf` closed by `at` (never one after it). The matches: windows of Study
//     only (each whole window inside one Study stretch), the closest first, no two overlapping on a market, none
//     overlapping the shape itself. Ties go by market then time: the same question, the same list
"use strict";
const T = require("./history-candles.js");
const H = require("./history-split.js");

const TF_MS = { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 };

// a window's closes scaled to the same size: its mean taken out, divided by its spread. A flat window has no shape
function scaled(xs) {
  const n = xs.length, mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) * (b - mean), 0) / n);
  return sd > 0 ? xs.map((x) => (x - mean) / sd) : null;
}
const distance = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); };

function shapes({ db, coin, at, tf = "1h", length = 24, markets, from, to, k = 10, split }) {
  const ms = TF_MS[tf];
  if (!ms) throw new Error(`"${tf}" is not a timeframe of the shape search`);
  const sp = split || H.load();
  // the shape: candles closed by the cursor, the last `length` of them
  const mine = T.load(db, coin, tf, at - (length + 2) * ms * 3, at).filter((b) => b.time + ms <= at);
  if (mine.length < length) throw new Error("not enough candles before the cursor for a shape");
  const q = mine.slice(-length), query = scaled(q.map((b) => b.close));
  if (!query) throw new Error("the candles before the cursor are flat: no shape");
  const qFrom = q[0].time, qTo = q[q.length - 1].time + ms;
  const found = [];
  for (const m of markets) {
    const bars = T.load(db, m, tf, from, to);
    const best = [];
    for (let i = 0; i + length <= bars.length; i++) {
      const a = bars[i].time, z = bars[i + length - 1].time + ms;
      if (z - a !== length * ms) continue; // a window with a hole in it is no shape
      if (m === coin && a < qTo && z > qFrom) continue; // never the shape itself
      if (!H.inPart("study", a, z - a, sp)) continue; // Study only, the whole window
      const w = scaled(bars.slice(i, i + length).map((b) => b.close));
      if (!w) continue;
      best.push({ coin: m, from: a, to: z, distance: distance(query, w) });
    }
    // no two overlapping on a market: the closest of each run of overlaps is kept
    best.sort((x, y) => x.distance - y.distance || x.from - y.from);
    const kept = [];
    for (const x of best) {
      if (kept.length >= k) break;
      if (!kept.some((y) => x.from < y.to && x.to > y.from)) kept.push(x);
    }
    found.push(...kept);
  }
  found.sort((x, y) => x.distance - y.distance || (x.coin < y.coin ? -1 : x.coin > y.coin ? 1 : 0) || x.from - y.from);
  return { query: { coin, from: qFrom, to: qTo }, matches: found.slice(0, k).map((x) => ({ ...x, distance: +x.distance.toFixed(6) })) };
}

module.exports = { shapes, scaled, distance, TF_MS };
