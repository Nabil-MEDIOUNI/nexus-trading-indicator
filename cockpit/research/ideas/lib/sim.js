// The exploration player of every idea (the skill studying-trade-ideas): fast enough to read many variants, the same rules as
// the Cockpit's strict player where they matter. The trade an idea keeps is played again on the strict player
// (lib/candles.py, server/lab_result.py play_strict) before any number of it is reported as the setup's.
//   fillOf(m1, order, side, end)   a market fills at the open of the first minute at or after order.at, a limit on a trade
//                                  through its price (at the open when it gaps through), nothing at or after `end`
//   play(m1, silences, fill, side, stop, target, hold)
//                                  the stop on a touch from the fill minute, the target on a trade through from the minute
//                                  after, both in one minute the stop, `hold` at most, a silence of the exchange unknown.
//                                  { result: win | loss | open | unknown, exitAt, best, worst (in R, before the exit),
//                                    targetAfterStop (a loss whose target traded later within `hold` of the fill) }
"use strict";
const R = require("./read.js");

const MIN = 60000, HOUR = 60 * MIN;
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };

function fillOf(m1, o, side, end) {
  let i = at(m1, o.at);
  if (o.kind === "market") return i < m1.length && m1[i].time < end ? { i, t: m1[i].time, price: m1[i].open } : null;
  for (; i < m1.length && m1[i].time < end; i++) {
    const b = m1[i];
    if (side === 1 ? b.low < o.price : b.high > o.price) return { i, t: b.time, price: side === 1 ? Math.min(o.price, b.open) : Math.max(o.price, b.open) };
  }
  return null;
}

function play(m1, silences, f, side, stop, target, hold = 36 * HOUR) {
  const risk = side * (f.price - stop), end = f.t + hold, s = R.silenceIn(silences, f.t, end), lim = s ? s[0] : end;
  let best = 0, worst = 0, last = null, result = null, exitAt = null, k = f.i;
  for (; k < m1.length && m1[k].time < lim; k++) {
    const b = m1[k];
    last = b.time;
    const stopped = side === 1 ? b.low <= stop : b.high >= stop;
    const hit = k > f.i && (side === 1 ? b.high > target : b.low < target);
    if (stopped) { result = "loss"; exitAt = b.time; worst = -1; break; }
    if (hit) { result = "win"; exitAt = b.time; break; }
    best = Math.max(best, (side * ((side === 1 ? b.high : b.low) - f.price)) / risk);
    worst = Math.min(worst, (side * ((side === 1 ? b.low : b.high) - f.price)) / risk);
  }
  if (!result) result = s || last == null || last < end - HOUR ? "unknown" : "open";
  let targetAfterStop = false;
  if (result === "loss") for (let j = k + 1; j < m1.length && m1[j].time < lim; j++) if (side === 1 ? m1[j].high > target : m1[j].low < target) { targetAfterStop = true; break; }
  return { result, exitAt, best: Math.round(best * 1e3) / 1e3, worst: Math.round(worst * 1e3) / 1e3, targetAfterStop };
}

module.exports = { fillOf, play };
