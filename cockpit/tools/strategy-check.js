#!/usr/bin/env node
// The check cases of the killzone lab (plan 8.3): the trader's own trades from the board (cockpit/data/miro/board.json), each run
// through strategies A, B and C on 5m and 15m triggers with the Kraken history, to see whether the code finds the trade at its moment.
//   node cockpit/tools/strategy-check.js            every case
//   node cockpit/tools/strategy-check.js T07        one case
"use strict";
const path = require("path"), os = require("os");
const { DatabaseSync } = require("node:sqlite");
const R = require("../engine/strategy-run.js");
const S = require("../engine/strategies.js");

const DB = process.env.NEXUS_KRAKEN_DB || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "kraken-history.sqlite");
const MIN = 60000, DAY = 1440 * MIN;
// the board's trades that followed the rules; times in UTC read from the screenshots (entry candle within the hour)
const CASES = [
  { id: "T07", coin: "BTC", side: -1, at: "2026-09-10T18:30Z", entry: 77173.2, stop: 77411.5, target: 76771.4, note: "NY PM sweep of the NY AM high" },
  { id: "T08", coin: "XRP", side: 1, at: "2026-09-13T13:45Z", entry: 1.3412, stop: 1.3141, target: 1.3833, note: "1H continuation from demand" },
  { id: "T10", coin: "DOGE", side: -1, at: "2026-09-16T07:30Z", entry: 0.07981, stop: 0.08067, target: 0.07841, note: "London sweep of the Asia high, then continuation" },
  { id: "T11", coin: "ETH", side: -1, at: "2026-09-28T14:00Z", entry: 2685.72, stop: 2702.71, target: 2660.27, note: "NY AM sweep, 15m CHoCH, target the 1H CHoCH level" },
  { id: "O6", coin: "XRP", side: 1, at: "2026-09-18T06:15Z", entry: 1.31874, stop: 1.28563, target: 1.36839, note: "4H CHoCH retracement into the order block at the London open" },
  { id: "O8", coin: "SOL", side: -1, at: "2026-10-02T13:45Z", entry: 122.40, stop: 123.85, target: 120.24, note: "retracement to the 0.5 at the NY AM open" },
];

function load(coin, from, to) {
  const db = new DatabaseSync(DB, { readOnly: true }), bars = {};
  for (const tf of ["5m", "15m", "1h", "4h", "1d", "1w"]) {
    const back = tf === "1w" ? 400 * DAY : tf === "1d" ? 200 * DAY : tf === "4h" ? 120 * DAY : 60 * DAY;
    bars[tf] = db.prepare("SELECT t, o, h, l, c, v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, from - back, to)
      .map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
  }
  db.close();
  return bars;
}

const only = process.argv[2];
for (const cs of CASES.filter((c) => !only || c.id === only)) {
  const at = Date.parse(cs.at), from = at - 3 * 3600000, to = at + 3 * 3600000;
  const run = R.createRun({ coin: cs.coin, bars: load(cs.coin, from, to) });
  const found = [], skips = [];
  for (const trigTf of ["5m", "15m"]) for (const t of run.moments(trigTf, from, to)) {
    const s = run.stateAt(t);
    for (const [name, fn] of Object.entries(S.STRATEGIES)) {
      const r = fn(s, { trigTf });
      if (r && r.candidate && r.candidate.side === cs.side) found.push(r.candidate);
      else if (r && r.skip) skips.push(`${name} ${trigTf} ${new Date(t).toISOString().slice(11, 16)}: ${r.skip}`);
    }
  }
  const near = found.map((c) => ({ c, d: Math.abs(c.entry - cs.entry) / cs.entry })).sort((a, b) => a.d - b.d);
  console.log(`\n${cs.id} ${cs.coin} ${cs.side === 1 ? "long" : "short"} ${cs.at} entry ${cs.entry} stop ${cs.stop} target ${cs.target}  (${cs.note})`);
  if (!near.length) console.log("  NOT FOUND" + (skips.length ? "; skipped setups: " + skips.slice(0, 6).join("; ") : ""));
  for (const { c, d } of near.slice(0, 4)) console.log(`  ${c.strategy} ${c.trigTf} ${new Date(c.knownAt).toISOString().slice(0, 16)} entry ${c.entry} stop ${c.stop.toPrecision(6)} target ${c.target} ${c.r.toFixed(2)}R  (${(d * 100).toFixed(2)}% from the trader's entry)\n     ${c.why.join(" | ")}`);
}
