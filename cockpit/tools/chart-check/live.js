"use strict";
// The live chart held against my own numbers: the closed minutes the desk stores, and the chart's own open candle on top.
const E = require("./engine.js"), data = require("./data.js");
const merge = (list, bar, tf) => { const s = E.blockStart(bar[0], tf), b = list[list.length - 1], n = bar; if (!b || b[0] !== s) return list.concat([[s, n[1], n[2], n[3], n[4], n[5]]]); return list.slice(0, -1).concat([[s, b[1], Math.max(b[2], n[2]), Math.min(b[3], n[3]), n[4], b[5] + n[5]]]); };
async function liveTruth(base, s) {
  const bar = s.bars.at(-1), h = await data(base).at(s.coin, bar[0]);
  // the last closed minutes may not be stored yet: the chart's own closed candles stand in, and are checked on their own
  const out = {}; for (const tf of Object.keys(h)) out[tf] = E.TF[tf] && E.TF[tf] < E.TF[s.tf] ? h[tf] : merge(h[tf], bar, tf);
  return out;
}
// What the live chart is held to. The rows of the table under the chart's own timeframe need the seconds, so they are left out.
const LOW = { "1m": 0, "5m": 1, "15m": 2, "1h": 3, "4h": 4, "1d": 5, "1w": 6 }, ROW = ["1m", "5m", "15m", "1H", "4H", "Daily", "Weekly"];
const liveOnly = (tf) => (o) => { const m = /^table (\S+)/.exec(o.what); if (m) return ROW.indexOf(m[1]) >= LOW[tf]; return true; };
module.exports = { liveTruth, liveOnly, merge };
