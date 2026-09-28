#!/usr/bin/env node
// Random-entry control for the sweep style. Takes the setups a backtest dumped (node cockpit/tools/backtest.js --dump file.json), and for each one
// enters at a random 5m candle of the same killzone type on the same coin, random direction, same stop distance, same reward, same fees.
// If the strategy has no real signal, its gross result should look like this control.
//   node cockpit/tools/control-sweep.js file.json [--repeat 5]
const fs = require("fs");
const path = require("path");
const E = require("../engine/market.js");

const file = process.argv[2];
const REPEAT = +(process.argv.indexOf("--repeat") > 0 ? process.argv[process.argv.indexOf("--repeat") + 1] : 5);
const FEE = 0.0005, HOLD = 48 * 12;
const today = new Date().toISOString().slice(0, 10);
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

const trades = JSON.parse(fs.readFileSync(file, "utf8")).filter((t) => t.outcome === "win" || t.outcome === "loss");
const byCoin = {};
for (const t of trades) (byCoin[t.coin] = byCoin[t.coin] || []).push(t);

let n = 0, sumG = 0, sumN = 0, wins = 0;
const rows = [];
for (const [coin, list] of Object.entries(byCoin)) {
  const m5 = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "cache", `${coin}_5m_700_${today}.json`), "utf8")).slice(0, -1);
  const pool = { London: [], NYAM: [], NYPM: [] };
  for (let i = 300; i < m5.length - HOLD - 1; i++) { const s = E.sessionOf(m5[i].time); if (pool[s]) pool[s].push(i); }
  for (const t of list) {
    const idxs = pool[t.sess];
    for (let r = 0; r < REPEAT; r++) {
      const i = idxs[Math.floor(rnd() * idxs.length)], dir = rnd() < 0.5 ? 1 : -1;
      const entry = m5[i].close, risk = entry * t.riskPct;
      const stop = entry - dir * risk, target = entry + dir * t.rewardR * risk;
      let g = null;
      for (let k = i + 1; k <= i + HOLD; k++) {
        const b = m5[k];
        if (dir === 1 ? b.low <= stop : b.high >= stop) { g = -1; break; }
        if (dir === 1 ? b.high >= target : b.low <= target) { g = t.rewardR; break; }
      }
      if (g === null) continue;
      const feeR = 2 * FEE / t.riskPct;
      n++; sumG += g; sumN += g - feeR; if (g > 0) wins++;
    }
  }
}
const sg = trades.reduce((a, t) => a + t.rGross, 0) / trades.length, sn = trades.reduce((a, t) => a + t.rMultiple, 0) / trades.length;
console.log(`strategy: n=${trades.length} gross ${sg.toFixed(3)}R net ${sn.toFixed(3)}R`);
console.log(`control : n=${n} gross ${(sumG / n).toFixed(3)}R net ${(sumN / n).toFixed(3)}R win ${(100 * wins / n).toFixed(0)}%`);
