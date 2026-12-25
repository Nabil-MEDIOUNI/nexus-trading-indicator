// Where a turn came first (the trader, 25 Dec 2026, 236: "whatever happens on high timeframes should first happen at lower timeframes").
// One timeframe down, the last CHoCH closed by the moment, when it points the same way. lab/ladder-years.js counted it: 98 of 100 turns had it.
//   first(bars, tf, moment, dir)         the script, by the engine: { tf, t, level, at } or null. bars: the lower timeframe's candles
//   judge(minutes, tf, moment, dir)      counted again from the raw minutes, no code shared with the engine
"use strict";
const M = require("../engine/market.js"), { SETTINGS } = require("../engine/nexus-overlay.js");
const DOWN = { "5m": "1m", "15m": "5m", "1h": "15m", "4h": "1h", "1d": "4h" }, MS = { "1m": 6e4, "5m": 3e5, "15m": 9e5, "1h": 36e5, "4h": 144e5 };

const kept = new WeakMap(); // the series of a list is walked once, whatever the moments asked
function first(bars, tf, moment, dir) {
  let l = kept.get(bars); if (!l) kept.set(bars, (l = M.internalStructureSeries(bars, SETTINGS.cbLength).flatMap((x, k) => (x && x.event && x.isChoch ? [{ tf, t: bars[k].time, level: x.level, at: bars[k].time + MS[tf], dir: x.dir }] : []))));
  const x = l.findLast((y) => y.at <= moment); return x && x.dir === dir ? { tf, t: x.t, level: x.level, at: x.at } : null;
}

function judge(minutes, tf, moment, dir) {
  const c = new Map(); // t -> high, low, close
  for (const [t, , h, l, x] of minutes) { const k = t - (t % MS[tf]), y = c.get(k); if (k + MS[tf] > moment) break; c.set(k, y ? [Math.max(y[0], h), Math.min(y[1], l), x] : [h, l, x]); }
  const at = [...c.keys()], b = [...c.values()]; let top = null, foot = null, way = 0, last = null;
  b.forEach(([, , x], n) => {
    if (n > 1) { const [p, q, r] = [b[n - 2], b[n - 1], b[n]]; if (q[0] >= p[0] && q[0] > r[0]) top = q[0]; if (q[1] <= p[1] && q[1] < r[1]) foot = q[1]; }
    const d = top !== null && x > top ? 1 : foot !== null && x < foot ? -1 : 0; if (!d) return;
    if (way === -d) last = { tf, t: at[n], level: d === 1 ? top : foot, at: at[n] + MS[tf], d }; way = d; if (d === 1) top = null; else foot = null;
  });
  if (!last || last.d !== dir) return null; const { d, ...x } = last; return x;
}
module.exports = { DOWN, MS, first, judge };
