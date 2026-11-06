// The bad print cut of the killzone research (rules.md, the decisions taken by delegation, "A bad print"). A 1m candle whose
// wick goes more than pct (10 percent, 5 and 20 beside it) beyond both its neighbours' prices is a bad print, and that wick
// is cut to the larger range of the minute before and after. It is for the touches only: the levels, the windows and the
// structure read the history as it is.
//   the neighbours  the previous and the next candle in time. An empty minute between them means no neighbour on that side,
//                   and the candle's own open and close stand in for it
//   the high        a bad print when high > ref * (1 + pct), ref the larger of the two sides' highs (a missing side gives
//                   the larger of the candle's open and close). It is cut to ref, never below the candle's open and close
//   the low         a bad print when low < ref * (1 - pct), ref the smaller of the two sides' lows (a missing side gives
//                   the smaller of the open and close). It is cut to ref, never above the open and close
// The neighbours are read as they are in the history, so two bad prints side by side shelter each other (clean.md counts
// what stays). A real flash move is kept because the next minute trades there too.
// Use:
//   const { clean, rebar } = require("./clean.js")
//   const { minutes, cuts } = clean(m1, 0.10)   m1 the 1m candles oldest first ({ time, open, high, low, close, ... })
//   minutes  a new array, the uncut candles the same objects, a cut candle a copy with its high or low cut
//   cuts     [{ time, high: [was, now] or null, low: [was, now] or null }] oldest first
//   rebar(bars, tfMs, minutes, cuts)  a higher timeframe's candles with every candle holding a cut minute rebuilt from the
//                                     cut minutes (its high and low only), so engine/level-ledger.js, which finds a touch on
//                                     the 5m candles first, reads the same wicks
// Pure, no file and no history read. The test is tests/concepts-clean.test.js, the count on the history clean_counts.js.
"use strict";

const MIN = 60000;

function clean(m1, pct = 0.1) {
  const out = new Array(m1.length), cuts = [];
  for (let i = 0; i < m1.length; i++) {
    const x = m1[i];
    const p = i > 0 && m1[i - 1].time === x.time - MIN ? m1[i - 1] : null;
    const n = i + 1 < m1.length && m1[i + 1].time === x.time + MIN ? m1[i + 1] : null;
    const top = Math.max(x.open, x.close), bot = Math.min(x.open, x.close);
    const refHi = Math.max(p ? p.high : top, n ? n.high : top);
    const refLo = Math.min(p ? p.low : bot, n ? n.low : bot);
    const badHi = x.high > refHi * (1 + pct), badLo = x.low < refLo * (1 - pct);
    if (!badHi && !badLo) { out[i] = x; continue; }
    const y = Object.assign({}, x), cut = { time: x.time, high: null, low: null };
    if (badHi) { y.high = Math.max(refHi, top); cut.high = [x.high, y.high]; }
    if (badLo) { y.low = Math.min(refLo, bot); cut.low = [x.low, y.low]; }
    out[i] = y;
    cuts.push(cut);
  }
  return { minutes: out, cuts };
}

// the first index of a sorted candle array whose time is at or after t
function at(bars, t) { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; }

function rebar(bars, tfMs, minutes, cuts) {
  if (!cuts.length) return bars;
  const out = bars.slice(), done = new Set();
  for (const c of cuts) {
    const k = at(bars, c.time - (c.time % tfMs));
    if (k >= bars.length || bars[k].time > c.time || done.has(k)) continue;
    done.add(k);
    const b = bars[k], i0 = at(minutes, b.time), i1 = at(minutes, b.time + tfMs);
    let hi = -Infinity, lo = Infinity;
    for (let i = i0; i < i1; i++) { if (minutes[i].high > hi) hi = minutes[i].high; if (minutes[i].low < lo) lo = minutes[i].low; }
    if (i1 > i0) out[k] = Object.assign({}, b, { high: hi, low: lo });
  }
  return out;
}

module.exports = { clean, rebar, MIN };
