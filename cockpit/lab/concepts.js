// What the script reads of one concept at one moment, from closed candles alone (the training, lab/train.py). Each rule in plain words is in
// the blind-trial skill, references/concepts.md. Held against a second reading from the raw minutes, written apart from this one.
//   stdin { concept, tf, moment, bars: { "5m": [[t, o, h, l, c]], ... } }   -> the reading
"use strict";
const MIN = 60000, TF = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN };
const O = require("../engine/nexus-overlay.js"), SWINGS = 4, WIDE = 190, DAILY = 40; // the candles a view shows, a blind daily 40: a point before them is on no screen, so it is not asked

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
// the last swing points as Nexus draws them, the newest last, with its word: HH, LH, HL, LL, High or Low (the trader, 24 Dec 2026: "the levels
// you marked are the LH and LL of the 1H swing"). Under 1H Nexus draws the swings of the 1H. The newest one can still be forming: the open candle counts
const swings = (bars, tf) => {
  const B = Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close, volume: 0 }))]));
  const ov = O.overlay({ tfMin: TF[tf] / MIN, candles: B[tf], h1: B["1h"] || [], h4: B["4h"] || [], d: B["1d"] || [], w: [] }), { swings: s, overlay: own } = ov;
  const l = s.labels.map((x) => ({ word: x.text, p: x.y, t: x.t })); if (s.live && s.live.y1 != null) l.push({ word: s.live.text, p: s.live.y2, t: s.live.t2 });
  const from = bars[tf].at(-1)[0] - (tf === "1d" ? DAILY : WIDE) * TF[tf], last = l.filter((x) => x.t >= from).slice(-SWINGS), out = { points: last.map((x) => x.t) }; last.forEach((x, k) => { out[`word ${k + 1}`] = x.word; out[`price ${k + 1}`] = x.p; });
  // under 1H the solid swings are the 1H's, the dashed ones this timeframe's own (the trader, 24 Dec 2026). Nexus names them too, it only does not write it (him: "you call them low/high and it's wrong")
  const dash = own.map((x) => ({ word: x.text, p: x.y2, t: x.t2 })).filter((x) => x.t >= from).slice(-SWINGS);
  if (TF[tf] < TF["1h"]) { out.inner = dash.map((x) => x.t); dash.forEach((x, k) => { out[`dash ${k + 1}`] = x.word; out[`dash price ${k + 1}`] = x.p; }); }
  return out;
};
const candles = ({ open, b, tf }) => {
  const c = b.at(-1), p = b.at(-2), [, o, h, l, x] = c;
  const past = x > p[2] ? "closed over" : x < p[3] ? "closed under" : h > p[2] && l < p[3] ? "both wicks" : h > p[2] ? "wick over" : l < p[3] ? "wick under" : "inside";
  return { side: x > o ? "up" : x < o ? "down" : "flat", kind: kind(c), past, ...swings(open, tf), at: { last: c[0], before: p[0] } };
};
const CONCEPTS = { candles };
const read = ({ concept, tf, moment, bars }) => {
  const all = Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, l.filter((c) => c[0] + TF[k] <= moment)]));
  return CONCEPTS[concept]({ all, open: bars, b: all[tf], tf, moment });
};
if (require.main === module) { let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => { const q = JSON.parse(s); process.stdout.write(JSON.stringify(Array.isArray(q) ? q.map(read) : read(q))); }); }
module.exports = { read, kind, CONCEPTS };
