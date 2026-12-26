// What the script reads of one concept at one moment, from closed candles alone (the training, lab/train.py). Each rule in plain words is in
// the blind-trial skill, references/concepts.md. Held against a second reading from the raw minutes, written apart from this one.
//   stdin { concept, tf, moment, bars: { "5m": [[t, o, h, l, c]], ... } }   -> the reading
"use strict";
const MIN = 60000, TF = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN };
const O = require("../engine/nexus-overlay.js"), E = require("../engine/market.js"), SWINGS = 4, WIDE = 190, DAILY = 40; // the candles a view shows, a blind daily 40: a point before them is on no screen, so it is not asked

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
// Under 1H the running hour is made of the chart's own candles. The kept candle of that hour holds minutes to come in a backtest, and Live has none of
// it at all: the same close was read three ways (the critic, 26 Dec 2026, 67 and 93 of 588). Once the hour is whole its kept candle counts
const hourNow = (h1, c, tf) => {
  const last = c.at(-1), at = last.time - (last.time % TF["1h"]), shut = h1.filter((x) => x.time < at), kept = h1.find((x) => x.time === at);
  if (kept && last.time + TF[tf] === at + TF["1h"]) return [...shut, kept];
  const mine = c.filter((x) => x.time >= at);
  return [...shut, { time: at, open: mine[0].open, high: Math.max(...mine.map((x) => x.high)), low: Math.min(...mine.map((x) => x.low)), close: last.close, volume: 0 }];
};
const swings = (bars, tf) => {
  const B = Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close, volume: 0 }))]));
  if (TF[tf] < TF["1h"] && B["1h"]) B["1h"] = hourNow(B["1h"], B[tf], tf);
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
// structure, and what makes it (the trader, 24 Dec 2026: "learn what makes a bos and choch, learning the candles i mean and what makes swing structure").
// A small turn: a high above the candle after it and not under the one before it (a low the other way round). A break: the first close past the newest
// such turn. The same way as the break before it: BOS. The other way: CHoCH. A wick past it is none. A swing turn: the furthest high since the line turned
// up, it stands once a candle's low is the lowest of ten (a low the other way round). The table's internal is the way of the newest break. Its swing: the way of
// the live turn when it went past the last one (a wick is enough), else the way both last turns name, else it stays. The open candle counts for Nexus, so what
// it does can go again: `newest` says whether the last break's candle has closed. next up, next down: from closed candles, the turn a close must pass for the
// next break, null when it is broken already and a new one has to form. Times are UTC, "day hour:minute" of the day shown
const SAY = (x) => (x > 0 ? "up" : x < 0 ? "down" : "mixed"), stamp = (t) => new Date(t).toISOString().slice(8, 16).replace("T", " "), LAST = 3;
const structure = ({ all, open, tf, moment, whole }) => {
  const c = open[tf].map(bar), step = TF[tf], from = c.at(-1).time - (tf === "1d" ? DAILY : WIDE) * step, S = O.SETTINGS;
  const s = E.internalStructureSeries(c, S.cbLength), l = s.flatMap((e, i) => (e && e.event && c[e.pivotIdx].time >= from ? [{ word: `${e.isChoch ? "CHoCH" : "BOS"} ${SAY(e.dir)}`, p: e.level, turn: c[e.pivotIdx].time, shut: c[i].time }] : [])).slice(-LAST);
  const w = E.swingStructureSeries(c, S.swingLen), t = w.labels.at(-1), p = E.internalStructureSeries(all[tf].map(bar), S.cbLength).pending;
  const out = { newest: !l.length ? "none" : l.at(-1).shut + step <= moment ? "closed" : "open", internal: SAY(s.at(-1).state), swing: SAY(w.at(-1).bias), "next up": p.up, "next down": p.down };
  l.forEach((x, k) => Object.assign(out, { [`break ${k + 1}`]: x.word, [`level ${k + 1}`]: x.p, [`turn ${k + 1}`]: stamp(x.turn), [`shut ${k + 1}`]: stamp(x.shut), ...(whole ? { [`time ${k + 1}`]: x.shut } : {}) }));
  if (t && c[t.idx].time >= from) Object.assign(out, { "swing turn": t.text, "swing price": t.price, "swing at": stamp(c[t.idx].time), "swing made": stamp(c[t.confirmedAt].time) });
  const drawn = O.overlay({ tfMin: step / MIN, candles: c, h1: (open["1h"] || []).map(bar), h4: [], d: [], w: [] }).breaks.map((x) => x.t2);
  return { ...out, at: { breaks: l.map((x) => (drawn.includes(x.shut) ? x.shut : null)), up: p.upAt, down: p.downAt, turn: out["swing turn"] ? c[t.idx].time : null, live: w.live && w.live.text, inner: step < TF["1h"], last: c.at(-1).time } };
};
const bar = ([time, open, high, low, close]) => ({ time, open, high, low, close, volume: 0 });
const CONCEPTS = { candles, structure };
const read = ({ concept, tf, moment, bars, whole }) => { // whole: each break with its full time too, for a reader that plays on (a day and hour come back a month later)
  const all = Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, l.filter((c) => c[0] + TF[k] <= moment)]));
  if (all[tf].length < 3) return {}; // a market's first candles: nothing is drawn yet, nothing is read
  return CONCEPTS[concept]({ all, open: bars, b: all[tf], tf, moment, whole });
};
if (require.main === module) { let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => { const q = JSON.parse(s); process.stdout.write(JSON.stringify(Array.isArray(q) ? q.map(read) : read(q))); }); }
module.exports = { read, kind, hourNow, CONCEPTS };
