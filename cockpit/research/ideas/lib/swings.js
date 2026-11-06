// The last swing high and low the chart draws at each candle, for every idea: the engine's swing structure (pivots of 10, as
// the chart), a label counted from the candle that confirms it, so lastHigh[j] and lastLow[j] are known at candle j's close.
// Moved here from the first study's signals.js, 2026-11-06.
"use strict";
const M = require("../../../engine/market.js");

const SWING_LEN = 10;

function swingPoints(bars) {
  const n = bars.length, lastHigh = new Float64Array(n).fill(NaN), lastLow = new Float64Array(n).fill(NaN);
  const labels = M.swingStructureSeries(bars, SWING_LEN).labels;
  let h = NaN, l = NaN, k = 0;
  for (let j = 0; j < n; j++) {
    while (k < labels.length && labels[k].confirmedAt <= j) { const x = labels[k++]; if (/^(HH|LH|High)$/.test(x.text)) h = x.price; else l = x.price; }
    lastHigh[j] = h; lastLow[j] = l;
  }
  return { lastHigh, lastLow };
}

module.exports = { swingPoints, SWING_LEN };
