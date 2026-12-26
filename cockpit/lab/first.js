// Where a turn came first (the trader, 25 Dec 2026, 236: "whatever happens on high timeframes should first happen at lower timeframes").
// One timeframe down, the first CHoCH the same way since the turn's point, and how often it turned back in between. Not the last one: in 27 to 60
// of 100 turns an earlier one had come, and the last was only the end of a small pullback (the critic, 26 Dec 2026).
//   first(bars, tf, moment, dir, from)       the script, by the engine: { tf, t, level, at, again } or null. bars: the lower timeframe's candles
//                                            from: { t, step } the candle of the higher timeframe that made the point. null too when the lower one
//                                            points the other way at the moment
//   judge(minutes, tf, moment, dir, from)    counted again from the raw minutes, no code shared with the engine
"use strict";
const M = require("../engine/market.js"), { SETTINGS } = require("../engine/nexus-overlay.js");
const DOWN = { "5m": "1m", "15m": "5m", "1h": "15m", "4h": "1h", "1d": "4h" }, MS = { "1m": 6e4, "5m": 3e5, "15m": 9e5, "1h": 36e5, "4h": 144e5 };

// the series of a list is walked once, whatever the moments asked, and again when the list grew or its last candle changed: Live adds to the
// same list, and the answer of before stayed (the critic, 26 Dec 2026)
const kept = new WeakMap();
function first(bars, tf, moment, dir, from) {
  const end = bars.at(-1), was = kept.get(bars), key = `${tf} ${bars.length} ${end && [end.time, end.high, end.low, end.close]}`; let l = was && was.key === key ? was.l : null;
  if (!l) l = (M.internalStructureSeries(bars, SETTINGS.cbLength).flatMap((x, k) => (x && x.event && x.isChoch ? [{ tf, t: bars[k].time, level: x.level, at: bars[k].time + MS[tf], dir: x.dir }] : [])));
  kept.set(bars, { key, l });
  const shut = l.filter((y) => y.at <= moment), s = (b) => (dir === 1 ? b.low : -b.high); if (!shut.length || shut[shut.length - 1].dir !== dir) return null;
  let point = null; for (const b of bars) { if (b.time >= from.t + from.step || b.time + MS[tf] > moment) break; if (b.time >= from.t && (!point || s(b) <= s(point))) point = b; } // the last of two equal points
  const since = point ? shut.filter((y) => y.t >= point.time) : [], x = since.find((y) => y.dir === dir); return x ? { tf, t: x.t, level: x.level, at: x.at, again: since.filter((y) => y.dir === dir).length - 1 } : null;
}

function judge(minutes, tf, moment, dir, from) {
  const c = new Map(); // t -> high, low, close
  for (const [t, , h, l, x] of minutes) { const k = t - (t % MS[tf]), y = c.get(k); if (k + MS[tf] > moment) break; c.set(k, y ? [Math.max(y[0], h), Math.min(y[1], l), x] : [h, l, x]); }
  const at = [...c.keys()], b = [...c.values()]; let top = null, foot = null, way = 0, best = null, low = Infinity;
  b.forEach(([h, l, x], n) => {
    const far = dir === 1 ? l : -h; if (at[n] >= from.t && at[n] < from.t + from.step && far <= low) { low = far; best = null; } // a new point: what turned before it does not count
    if (n > 1) { const [p, q, r] = [b[n - 2], b[n - 1], b[n]]; if (q[0] >= p[0] && q[0] > r[0]) top = q[0]; if (q[1] <= p[1] && q[1] < r[1]) foot = q[1]; }
    const d = top !== null && x > top ? 1 : foot !== null && x < foot ? -1 : 0; if (!d) return;
    if (way === -d && d === dir && low < Infinity) { if (best) best.again++; else best = { tf, t: at[n], level: d === 1 ? top : foot, at: at[n] + MS[tf], again: 0 }; } way = d; if (d === 1) top = null; else foot = null;
  });
  return way === dir ? best : null;
}
module.exports = { DOWN, MS, first, judge };
