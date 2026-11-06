// RSI divergence (engine/rsi-divergence.js) against a literal bar-by-bar emulation of TradingView's built-in RSI script
// (indicator/rsi.pine: ta.pivotlow / ta.pivothigh(rsi, 5, 5), ta.valuewhen(found, x, 1), _inRange(found[1]) with
// ta.barssince), on real candles. Run: node --test cockpit/tests/rsi-divergence.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const D = require("../engine/rsi-divergence.js");
const E = require("../engine/market.js");

// the Pine script, line by line: every bar n computes found, the values at n - 5, valuewhen(found, x, 1) and barssince(found[1])
function pine(bars, rsi) {
  const out = [], L = 5, R = 5;
  const pv = (i, low) => { if (i - L < 0 || i + R >= rsi.length || rsi[i] == null) return false; for (let k = i - L; k < i; k++) if (rsi[k] == null || (low ? rsi[k] < rsi[i] : rsi[k] > rsi[i])) return false; for (let k = i + 1; k <= i + R; k++) if (rsi[k] == null || (low ? rsi[k] <= rsi[i] : rsi[k] >= rsi[i])) return false; return true; };
  for (const low of [true, false]) {
    const found = bars.map((_, n) => n >= R && pv(n - R, low));
    for (let n = 0; n < bars.length; n++) {
      if (!found[n]) continue;
      // ta.valuewhen(found, x, 1): the value at the found bar before this one
      let p = -1; for (let k = n - 1; k >= 0; k--) if (found[k]) { p = k; break; }
      if (p < 0) continue;
      // _inRange(found[1]): ta.barssince(found[1]) at bar n, the bars since the last bar k <= n where found[k - 1] held
      let since = null; for (let k = n; k >= 1; k--) if (found[k - 1]) { since = n - k; break; }
      const inRange = since !== null && 5 <= since && since <= 60;
      const v = rsi[n - R], pvv = rsi[p - R], price = low ? bars[n - R].low : bars[n - R].high, pp = low ? bars[p - R].low : bars[p - R].high;
      if (inRange && (low ? v > pvv && price < pp : v < pvv && price > pp)) out.push([low ? "bull" : "bear", bars[p - R].time, bars[n - R].time]);
    }
  }
  return out;
}

for (const f of ["BTCUSD-15.json", "BTCUSD-60.json", "JTOUSD-5.json"]) {
  test(`RSI divergence ${f}: the same divergences as the Pine script line by line`, () => {
    const cap = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "tv", f), "utf8"));
    const bars = cap.candles.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }));
    const rsi = E.rsiSeries(bars, 14), ours = D.divergences(bars, rsi);
    const key = (x) => `${x[0]}|${x[1]}|${x[2]}`;
    assert.deepStrictEqual(ours.map((x) => key([x.kind, x.t1, x.t2])).sort(), pine(bars, rsi).map(key).sort());
    assert.ok(ours.length >= 3, `divergences: ${ours.length}`);
    for (const x of ours) assert.ok(x.knownAt > x.t2, "known after its pivot is confirmed, 5 bars later");
  });
}
