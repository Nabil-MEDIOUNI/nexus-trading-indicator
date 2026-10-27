// The count of the bad print cut on the Kraken history (rules.md "A bad print", clean.js). For every coin and year from 2019
// to 2026 it runs clean() on the 1m candles at 10 percent (5 and 20 beside it) and counts the minutes cut, the highs and the
// lows cut, the largest cut with its minute, and what stays: the minutes that still stand more than 10 percent beyond the
// previous close and the next open after the cut (the spike definition of 01_audit/spikes.py), mostly two bad prints side by
// side that shelter each other. The history is read in read only mode, one minute more on each side of a year so its first
// and last minute have their neighbours.
// Run (detached, a few minutes):
//   node cockpit/research/autopsy/09_concepts/02_common/clean_counts.js
// Writes %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/clean.json and 09_concepts/02_common/clean.md.
"use strict";
const fs = require("fs");
const path = require("path");
const os = require("os");
const { DatabaseSync } = require("node:sqlite");
const { clean, MIN } = require("./clean.js");

const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit");
const DB = path.join(LOCAL, "nexus-cockpit", "kraken-history.sqlite");
const OUT = path.join(LOCAL, "nexus-cockpit", "research", "concepts", "audit");
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"];
const YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
const stamp = (t) => new Date(t).toISOString().slice(0, 16).replace("T", " ");

// minutes still beyond the previous close and the next open by more than pct (spikes.py), inside [a, z)
function residual(m, a, z, pct) {
  const left = [];
  for (let i = 0; i < m.length; i++) {
    const x = m[i];
    if (x.time < a || x.time >= z) continue;
    const pc = i > 0 ? m[i - 1].close : x.open, no = i + 1 < m.length ? m[i + 1].open : x.close;
    if (x.high > Math.max(pc, no) * (1 + pct) || x.low < Math.min(pc, no) * (1 - pct)) left.push(i);
  }
  return left;
}

function main() {
  const db = new DatabaseSync(DB, { readOnly: true });
  const q = db.prepare("SELECT t AS time, o AS open, h AS high, l AS low, c AS close FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const res = {}, t0 = Date.now();
  for (const coin of COINS) {
    for (const year of YEARS) {
      const a = Date.UTC(year, 0, 1), z = Date.UTC(year + 1, 0, 1);
      const m1 = q.all(coin, a - MIN, z + MIN);
      const inYear = (t) => t >= a && t < z;
      const candles = m1.filter((x) => inYear(x.time)).length;
      if (candles < 3) continue;
      const r = { candles };
      for (const pct of [0.05, 0.1, 0.2]) r[`cut_${Math.round(pct * 100)}`] = clean(m1, pct).cuts.filter((c) => inYear(c.time)).length;
      const { minutes, cuts } = clean(m1, 0.1);
      const mine = cuts.filter((c) => inYear(c.time));
      r.highs = mine.filter((c) => c.high).length;
      r.lows = mine.filter((c) => c.low).length;
      r.days = new Set(mine.map((c) => stamp(c.time).slice(0, 10))).size;
      let best = null;
      for (const c of mine) {
        const s = Math.max(c.high ? c.high[0] / c.high[1] - 1 : 0, c.low ? 1 - c.low[0] / c.low[1] : 0);
        if (!best || s > best.s) best = { s, c };
      }
      if (best) {
        const x = m1.find((y) => y.time === best.c.time);
        r.largest = { pct: +(best.s * 100).toFixed(2), at: stamp(best.c.time), candle: [x.open, x.high, x.low, x.close], high: best.c.high, low: best.c.low };
      }
      const left = residual(minutes, a, z, 0.1);
      r.left = left.length;
      r.leftAt = left.slice(0, 3).map((i) => `${stamp(minutes[i].time)} [${minutes[i].open}, ${minutes[i].high}, ${minutes[i].low}, ${minutes[i].close}]`);
      res[`${coin} ${year}`] = r;
      console.log(coin, year, r.candles, r.cut_10, r.left, `${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "clean.json"), JSON.stringify({ written: new Date().toISOString(), history: DB, result: res }, null, 1));

  const L = [
    "# The bad print cut on the history (item cut, 2026-10-26)",
    "",
    "`clean.js` cuts a 1m wick that goes more than 10 percent beyond both its neighbours' prices to the larger range of the",
    "minute before and after (rules.md, \"A bad print\", for the touches only). An empty minute next to the candle makes its",
    "own open and close the reference on that side. This is the count on the Kraken history, read only, 2019 to 2026, made by",
    "`clean_counts.js` (the numbers in `%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/clean.json`).",
    "",
    "Left after the cut counts the minutes that still stand more than 10 percent beyond the previous close and the next open",
    "(the spike definition of `01_audit/spikes.py`). They are mostly two bad prints side by side, which shelter each other",
    "because the neighbours are read as they are in the history, and real fast moves whose next minute traded there too.",
    "",
    "| Coin | Year | Candles | Cut at 5 percent | Cut at 10 | Cut at 20 | Highs cut at 10 | Lows cut at 10 | Days with a cut | Largest cut | When (UTC) | The candle | Left after the cut |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
  ];
  for (const [k, r] of Object.entries(res)) {
    const [coin, year] = k.split(" "), g = r.largest;
    L.push(`| ${coin} | ${year} | ${r.candles} | ${r.cut_5} | ${r.cut_10} | ${r.cut_20} | ${r.highs} | ${r.lows} | ${r.days} | ${g ? g.pct + " percent" : ""} | ${g ? g.at : ""} | ${g ? "[" + g.candle.join(", ") + "]" : ""} | ${r.left} |`);
  }
  const by = {};
  for (const [k, r] of Object.entries(res)) {
    const y = k.split(" ")[1], s = (by[y] = by[y] || { candles: 0, c5: 0, c10: 0, c20: 0, days: 0, left: 0 });
    s.candles += r.candles; s.c5 += r.cut_5; s.c10 += r.cut_10; s.c20 += r.cut_20; s.days += r.days; s.left += r.left;
  }
  L.push("", "| Year | Candles | Cut at 5 percent | Cut at 10 | Cut at 20 | Coin days with a cut at 10 | Left after the cut at 10 |", "|---|---|---|---|---|---|---|");
  const tot = { candles: 0, c5: 0, c10: 0, c20: 0, days: 0, left: 0 };
  for (const y of Object.keys(by).sort()) {
    const s = by[y];
    L.push(`| ${y} | ${s.candles} | ${s.c5} | ${s.c10} | ${s.c20} | ${s.days} | ${s.left} |`);
    for (const f of Object.keys(tot)) tot[f] += s[f];
  }
  L.push(`| All | ${tot.candles} | ${tot.c5} | ${tot.c10} | ${tot.c20} | ${tot.days} | ${tot.left} |`);
  const ex = Object.entries(res).filter(([, r]) => r.leftAt.length).slice(0, 12);
  if (ex.length) {
    L.push("", "The first minutes left after the cut, per coin and year (UTC):", "");
    for (const [k, r] of ex) L.push(`- ${k}: ${r.leftAt.join(" and ")}`);
  }
  fs.writeFileSync(path.join(__dirname, "clean.md"), L.join("\n") + "\n");
  console.log("written", path.join(__dirname, "clean.md"), `${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

if (require.main === module) main();
module.exports = { residual };
