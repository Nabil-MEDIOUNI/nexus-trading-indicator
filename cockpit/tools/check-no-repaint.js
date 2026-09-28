#!/usr/bin/env node
// Real-data no-repainting check on the Binance cache. For each coin and each default style: scan all the data, scan again with the data after a
// cut removed, and compare every setup that was complete at the cut. Also runs all four styles together.
//   node cockpit/tools/check-no-repaint.js BTC SOL DOGE
const fs = require("fs");
const path = require("path");
const S = require("../engine/detector.js");

const coins = process.argv.slice(2).length ? process.argv.slice(2) : ["BTC", "SOL", "DOGE"];
const CACHE = path.join(__dirname, "..", "data", "cache"), INTERVAL = { m5: "5m", m15: "15m", h1: "1h", h4: "4h", d: "1d" };
const file = (coin, tf, days) => { const pre = `${coin}_${INTERVAL[tf]}_${days}_`; return path.join(CACHE, fs.readdirSync(CACHE).filter((x) => x.startsWith(pre)).sort().pop()); };
const load = (coin) => { const o = {}; for (const k of Object.keys(INTERVAL)) o[k] = JSON.parse(fs.readFileSync(file(coin, k, k === "m5" || k === "m15" ? 700 : 760), "utf8")).slice(0, -1); return o; };
const sig = (s) => [s.key, s.dir, s.entry, s.stop, s.target, s.targetKind, s.grade, s.zone.lo, s.zone.hi, s.scenario, s.mode].join("|");
const OPTS = { fee: 0.0005 };
let bad = 0;
for (const coin of coins) {
  const data = load(coin);
  const t0 = data.m15[0].time, t1 = data.m15[data.m15.length - 1].time, T = t0 + (t1 - t0) * 0.6;
  const cutData = {};
  for (const k of Object.keys(data)) cutData[k] = data[k].filter((b) => b.time + S.TF_MS[k] <= T);
  const groups = [...S.STYLES_ALL.map((st) => [st.id, [st]]), ["all four together", S.STYLES_ALL]];
  for (const [name, list] of groups) {
    const full = S.scan(S.prepare(data, OPTS), list).setups;
    const cut = S.scan(S.prepare(cutData, OPTS), list).setups;
    const before = full.filter((s) => s.entryTime + S.TF_MS[s.execTf] <= T).map(sig).sort(), got = cut.map(sig).sort();
    const same = before.length === got.length && before.every((x, i) => x === got[i]);
    if (!same) bad++;
    console.log(`${coin} ${name.padEnd(30)} complete at the cut ${String(before.length).padStart(4)}, found again ${String(got.length).padStart(4)} -> ${same ? "IDENTICAL" : "DIFFERENT"}`);
  }
}
process.exit(bad ? 1 : 0);
