// The V price leaves at liquidity, measured. The trader, 24 Dec 2026: "it acctually is look like a V shapre and not a checkmark, even tho
// luquidity is not always perfect". So both arms are measured between the same two prices, the point and the CHoCH line, and the V is known
// at the CHoCH's close: no later candle changes it.
//
//   depth    from the point to the line, in average candles
//   in, out  candles from the line down to the point, and from the point to the close back past the line
//   floor    the share of its candles that closed in the quarter next to the point: a price that rests there makes a U
//
// The three measures of a clean V, depth, width and sharpness, are those of a published indicator, which names no numbers
// (https://in.tradingview.com/script/xV5x5g20-Strong-V-DOL-FVG-Signals-ProjectSyndicate/: "A wide, rounded recovery fails all three").
// "As fast back up as it fell" is the teacher's rule (https://www.youtube.com/watch?v=GVNCBQ2I09E, 1:38). The limits below are mine,
// set on 24 Dec 2026 from how CHoCHs of random charts lie, never from what a trade made. The word ranks a turn, it forbids nothing.
"use strict";
const DEPTH = 1.5, EVEN = 2.5, FAST = 1, FLOOR = 0.5, SHARP = 0.3;

// low: closed candles. at: the point's index. shut: the index of the CHoCH's candle. dir: 1 a turn up. atr: the average candle at the point
function shape(low, at, shut, level, dir, atr) {
  const s = (p) => dir * p, top = (c) => (dir === 1 ? c.high : c.low), point = dir === 1 ? low[at].low : low[at].high, height = s(level) - s(point);
  let k = Math.max(0, at - 1); while (k > 0 && s(top(low[k])) < s(level)) k--;
  const into = Math.max(1, at - k), out = Math.max(1, shut - at), all = low.slice(k, shut + 1), depth = height / atr;
  const floor = all.filter((c) => s(c.close) - s(point) <= height / 4).length / all.length, sharp = depth / Math.max(into, out);
  const even = Math.max(into, out) / Math.min(into, out);
  // the way in starts before the point's own candle: one that makes the point and closes past the line too still had a way there (chart 2, 25 Dec 2026)
  // few candles make any V uneven: one candle more or less says nothing. And an arm that travels an average candle with each candle is fast, however
  // much faster the other was: "the price move fast and then reverse back the other way" (the trader, 25 December 2026, his own V: 2 in, 6 back)
  const word = depth < DEPTH ? "small" : floor > FLOOR && all.length >= 6 ? "U" : even > EVEN && Math.abs(into - out) > 3 && depth < FAST * Math.max(into, out) ? (out > into ? "slow back" : "slow in") : sharp < SHARP ? "wide" : "V";
  return { word, depth, in: into, out, floor, sharp, from: low[k].time, to: low[shut].time, level };
}

module.exports = { shape };
