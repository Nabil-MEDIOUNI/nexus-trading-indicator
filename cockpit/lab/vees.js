// The V over two timeframes (concept 4, the plan: blind-trial skill, references/plans/liquidity.md). A candle of the chart's timeframe takes a level
// and closes back, or the next one does. Inside those candles, one timeframe down, price turns: the V the trader reads on the lower chart.
//   read({ tf, moment, bars, marks, breaks })  bars holds the lower timeframe too (LOWER). breaks: M.events(bars[LOWER[tf]], LOWER[tf], ["internal"]), kept by the caller
//   -> each sweep closed back at this candle or the one before, two of a side when the second began after the first had closed back:
//      { side, dir, low, levels, from, back, point: { p, t }, word, turn: { kind, level, at, done }, line, shape, lost }
//      turn   the first break of the lower timeframe away from the level, closed after the point. done: the close that made it count: back over every
//             level taken and an average candle and a half from the point. The arms are measured between the point and that height (line)
//      word   a word of lab/v-shape.js once it counts, before that "waiting", then "short" (it broke, and did not get back far enough in time) or
//             "no turn", or "failed" when price went past the point first
//      lost   the close of the small candle that went past the point after a turn that counted: the word stands, the turn did not hold
// Told from candles closed at the moment. The teachers' pairs (TTrades, https://www.youtube.com/watch?v=ubCe509_JLY, 2:15), and 5m with 1m, the trader's.
"use strict";
const { TF: SPAN } = require("./levels.js"), S = require("./sweeps.js"), V = require("./v-shape.js"), C = require("./card.js"), M = require("../engine/map-events.js");
const TF = { "1m": 60000, ...SPAN }, LOWER = { "5m": "1m", "15m": "1m", "1h": "5m", "4h": "15m", "1d": "1h" };

function read({ tf, moment, bars, marks, breaks }) {
  const c = bars[tf].filter((x) => x.time + TF[tf] <= moment), n = c.length - 1, low = LOWER[tf]; if (n < 1 || c[n].time + TF[tf] !== moment) return [];
  const all = S.read({ tf, moment, bars: Object.fromEntries(Object.entries(bars).filter(([k]) => k !== "1m")), marks, since: c[Math.max(0, n - 2)].time }).all, out = [];
  for (const side of ["high", "low"]) {
    // one or two candles: closed back in the candle that took it, or in the next one
    const taken = all.filter((l) => l.side === side && (l.state === "swept" || (l.state === "late" && l.k - l.i === 1))).map((l) => ({ ...l, shut: l.k ?? l.i })).filter((l) => l.shut >= n - 1);
    if (!taken.length) continue;
    const small = bars[low].filter((x) => x.time + TF[low] <= moment), s = side === "high" ? 1 : -1, far = (x) => (s === 1 ? x.high : x.low) * s;
    // the sweep before is told to its end too, unless the newer one began inside it: then both are one wick
    const newest = Math.max(...taken.map((l) => l.shut)), begins = Math.min(...taken.filter((l) => l.shut === newest).map((l) => l.i));
    for (const shut of [...new Set(taken.map((l) => l.shut))].filter((x) => x === newest || x < begins).sort((a, b) => a - b)) {
      const mine = taken.filter((l) => l.shut === shut), from = c[Math.min(...mine.map((l) => l.i))].time, back = c[shut].time + TF[tf];
      let at = -1; small.forEach((x, i) => { if (x.time >= from && x.time < back && (at < 0 || far(x) >= far(small[at]))) at = i; });
      if (at < 0) continue;
      const point = far(small[at]), beaten = small.find((x) => x.time >= back && far(x) > point), limit = beaten ? beaten.time + TF[low] : Infinity;
      const e = (breaks || M.events(small, low, ["internal"])).find((x) => (x.kind === "choch" || x.kind === "bos") && x.dir === -s && x.knownAt > small[at].time && x.knownAt <= moment && x.knownAt < limit);
      // back over the level, and far enough to be seen: the V goes fast through the level and fast back through it (the trader, 25 Dec 2026)
      const atr = C.atrs(small)[at], line = e ? -s * Math.max(-s * e.level, -point + V.DEPTH * atr, ...mine.map((l) => -s * l.p)) : null;
      const shutAt = e ? small.findIndex((x) => x.time + TF[low] >= e.knownAt && x.time + TF[low] < limit && -s * x.close >= -s * line) : -1;
      const shape = shutAt < 0 ? null : V.shape(small, at, shutAt, line, -s, atr, TF[low]);
      out.push({
        side, dir: -s, low, levels: mine.map((l) => ({ name: l.name, p: l.p })).sort((a, b) => (b.p - a.p) * s || (a.name < b.name ? -1 : 1)), from, back, point: { p: point * s, t: small[at].time },
        word: shape ? shape.word : beaten ? "failed" : shut === n ? "waiting" : e ? "short" : "no turn", turn: e && (shape || !beaten) ? { kind: e.kind, level: e.level, at: e.knownAt, done: shape ? small[shutAt].time + TF[low] : null } : null, line, shape, lost: shape && beaten ? limit : null,
      });
    }
  }
  return out;
}
module.exports = { read, LOWER };
