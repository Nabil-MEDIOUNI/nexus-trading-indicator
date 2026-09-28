#!/usr/bin/env node
// Parity check on the Market Direction Table: for every timeframe the real Nexus indicator shows
// internal structure, swing structure and EMA state. This computes the same three states with
// market.js from Kraken candles and prints them side by side.
//   node parity-table.js            fetch live candles and compare with test/fixtures/nexus-table.json
//   node parity-table.js --save     also store the candles so the comparison can be repeated exactly
//
// Chart settings when the table was read: wick pivots, pivot length 10, break sensitivity 1, EMA 14/8.

const fs = require("fs");
const path = require("path");
const E = require("../engine/market.js");

const FIX = path.join(__dirname, "..", "tests", "fixtures", "nexus-table.json");
const fx = JSON.parse(fs.readFileSync(FIX, "utf8"));
const save = process.argv.includes("--save");
const arrow = (v) => (v === 1 ? "▲" : v === -1 ? "▼" : "◆");
const INTERVAL = { Weekly: 10080, Daily: 1440, "4H": 240, "1H": 60, "15m": 15, "5m": 5, "1m": 1 };

async function kraken(minutes) {
  const f = path.join(__dirname, "..", "tests", "fixtures", `nexus-table.candles.${minutes}.json`);
  if (!save && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  const res = await fetch(`https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=${minutes}`);
  const j = await res.json();
  const rows = j.result[Object.keys(j.result).find((k) => k !== "last")];
  const bars = rows.map((r) => ({ time: r[0] * 1000, open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[6] }));
  if (save) fs.writeFileSync(f, JSON.stringify(bars));
  return bars;
}

(async () => {
  let same = 0, total = 0;
  console.log("TF       chart (int/swing/ema)   engine (int/swing/ema)");
  for (const row of fx.rows) {
    const bars = await kraken(INTERVAL[row.tf]);
    const L = bars.length - 1;
    const internal = E.internalStructureSeries(bars, 1)[L].state;
    const swing = E.swingStructureSeries(bars, fx.pivotLength)[L].bias;
    const ema = E.emaChannelSeries(bars)[L].state;
    const eng = [internal, swing, ema].map(arrow);
    const ok = [row.internal === eng[0], row.swing === eng[1], row.ema === eng[2]];
    same += ok.filter(Boolean).length; total += 3;
    console.log(`${row.tf.padEnd(8)} ${[row.internal, row.swing, row.ema].join(" ")}                     ${eng.join(" ")}   ${ok.map((x) => (x ? "ok" : "DIFF")).join(" ")}`);
  }
  console.log(`agree on ${same} of ${total} readings`);
})();
