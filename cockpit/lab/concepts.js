// What the script reads of one concept at one moment, from closed candles alone (the training, lab/train.py). Each rule in plain words is in
// the blind-trial skill, references/concepts.md. Held against a second reading from the raw minutes, written apart from this one.
//   stdin { concept, tf, moment, bars: { "5m": [[t, o, h, l, c]], ... } }   -> the reading
"use strict";
const MIN = 60000, TF = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN };
const LOOK = { "1d": 24 }; // candles the highest high and the lowest low are taken from: 48, on the daily 24, for a school chart shows 40 of them

// one candle by its shape. body: half of its range or more and it went one way (strength). Else a wick of half or more: one side was thrown
// back (shift). Else nobody won (indecision). The halves are ours, teachers name no number
const kind = ([, o, h, l, c]) => {
  const range = h - l, body = Math.abs(c - o), up = h - Math.max(o, c), down = Math.min(o, c) - l;
  if (!range) return "flat";
  if (body * 2 >= range) return "strength";
  if (down * 2 >= range) return "shift up";
  if (up * 2 >= range) return "shift down";
  return "indecision";
};
const candles = ({ b, tf }) => {
  const c = b.at(-1), p = b.at(-2), [, o, h, l, x] = c;
  const past = x > p[2] ? "closed over" : x < p[3] ? "closed under" : h > p[2] && l < p[3] ? "both wicks" : h > p[2] ? "wick over" : l < p[3] ? "wick under" : "inside";
  const last = b.slice(-(LOOK[tf] || 48)), top = last.findLast((k) => k[2] === Math.max(...last.map((y) => y[2]))), low = last.findLast((k) => k[3] === Math.min(...last.map((y) => y[3])));
  return { side: x > o ? "up" : x < o ? "down" : "flat", kind: kind(c), past, high: top[2], low: low[3], newer: top[0] > low[0] ? "high" : top[0] < low[0] ? "low" : "one candle", at: { high: top[0], low: low[0], last: c[0], before: p[0] } };
};
const CONCEPTS = { candles };
const read = ({ concept, tf, moment, bars }) => {
  const all = Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, l.filter((c) => c[0] + TF[k] <= moment)]));
  return CONCEPTS[concept]({ all, b: all[tf], tf, moment });
};
if (require.main === module) { let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => { const q = JSON.parse(s); process.stdout.write(JSON.stringify(Array.isArray(q) ? q.map(read) : read(q))); }); }
module.exports = { read, kind, CONCEPTS };
