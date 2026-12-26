// The V price leaves at liquidity, measured. The trader, 24 Dec 2026: "it acctually is look like a V shapre and not a checkmark, even tho
// luquidity is not always perfect". So both arms are measured between the same two prices, the point and the CHoCH line, and the V is known
// at the CHoCH's close: no later candle changes it.
//
//   depth    from the point to the line, in average candles
//   in, out  the time from the line down to the point, and from the point to the close back past the line, in candles of the timeframe. By the
//            clock and not by counting: minutes without a trade have no candle, and a silence is no speed (the critic, 25 Dec 2026)
//   floor    the share of that time price stood in the quarter next to the point: a price that rests there makes a U
//
// The three measures of a clean V, depth, width and sharpness, are those of a published indicator, which names no numbers
// (https://in.tradingview.com/script/xV5x5g20-Strong-V-DOL-FVG-Signals-ProjectSyndicate/: "A wide, rounded recovery fails all three").
// "As fast back up as it fell" is the teacher's rule (https://www.youtube.com/watch?v=GVNCBQ2I09E, 1:38). The limits below are mine,
// set on 24 Dec 2026 from how CHoCHs of random charts lie, never from what a trade made. The word ranks a turn, it forbids nothing.
"use strict";
const DEPTH = 1.5, EVEN = 2.5, FAST = 1, FLOOR = 0.5, SHARP = 0.3;

// low: closed candles. at: the point's index. shut: the index of the CHoCH's candle. dir: 1 a turn up. atr: the average candle at the point.
// step: the timeframe in ms
function shape(low, at, shut, level, dir, atr, step) {
  const s = (p) => dir * p, top = (c) => (dir === 1 ? c.high : c.low), point = dir === 1 ? low[at].low : low[at].high, height = s(level) - s(point);
  let k = Math.max(0, at - 1); while (k > 0 && s(top(low[k])) < s(level)) k--;
  const span = (a, b) => Math.round((low[b].time - low[a].time) / step), into = Math.max(1, span(k, at)), out = Math.max(1, span(at, shut)), long = span(k, shut) + 1, depth = height / atr;
  let near = 0; for (let i = k; i <= shut; i++) if (s(low[i].close) - s(point) <= height / 4) near += i < shut ? span(i, i + 1) : 1; // a price stands until the next one
  const floor = near / long, sharp = depth / Math.max(into, out);
  const even = Math.max(into, out) / Math.min(into, out);
  // the way in starts before the point's own candle: one that makes the point and closes past the line too still had a way there (chart 2, 25 Dec 2026)
  // few candles make any V uneven: one candle more or less says nothing. And an arm that travels an average candle with each candle is fast, however
  // much faster the other was: "the price move fast and then reverse back the other way" (the trader, 25 December 2026, his own V: 2 in, 6 back)
  // a V that lies exactly on a limit is one, whatever the last digit of its prices says (26 Dec 2026: BTC 4H had two words)
  const word = depth < DEPTH - 1e-9 ? "small" : floor > FLOOR && long >= 6 ? "U" : even > EVEN && Math.abs(into - out) > 3 && depth < FAST * Math.max(into, out) - 1e-9 ? (out > into ? "slow back" : "slow in") : sharp < SHARP - 1e-9 ? "wide" : "V";
  return { word, depth, in: into, out, floor, sharp, from: low[k].time, to: low[shut].time, level };
}

module.exports = { shape, DEPTH };
