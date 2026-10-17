// Phase 2 of the session edge program (D137): for each strong scenario of phase 1, how the trade against the sweep changes with
// the structure Nexus showed, on the three training years. The trade measured: E1 (at the close of the confirming 5m candle),
// stop just past the sweep's extreme, target 1.5R, one per coin at a time. Writes v<N>/filters.csv and kept.json.
//   node cockpit/research/session-edge/02_structure_layer/study.js
//
// The filters (the trade's side d): Daily and 4H swing both with d, both against; 1H and 15m internal both with d, both against;
// the confirmation a 5m CHoCH, a 5m BOS; within 3 candles of the touch, within 6, later; a 15m internal break the trade's way
// closed by the order; the 5m swing turned the trade's way by the order; 15m EMA with d, against; 5m EMA with d, against.
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  P2  A filter is kept for a scenario when the E1 1.5R trade's expectancy rises by at least 0.05R with at least 150 training
//      trades, in at least 2 of the 3 windows. At most two kept filters of phases 2 and 3 combine, in order of the rise (phase 3).
//  Every filter is known when the order is set (v2: v1 read two of them to the killzone's end).
//  Comparisons: 15 scenarios times 15 filters = 225, counted in the output.
"use strict";
const path = require("path"), fs = require("fs");
const H = require("../../lib/harness.js");
const S = require("../lib.js");

const DRY = process.env.SE_DRY;
const reg = DRY ? { hash: "dry" } : H.register("session-edge-p2-v2", __filename, { source: "kraken", period: "2022-10-17..2025-10-17", check: "withheld" });
const OUT = S.outDir(__dirname, reg.hash);
const strong = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "01_session_behavior_study", "v1", "strong.json"), "utf8"));
const train = S.rows({ keep: (r) => r.w !== "check" && r.first !== 0 });
const FILTERS = require("./filters.js");
const res = S.layer(train, strong, FILTERS, { n: 150, rise: 0.05, windows: 2 });
S.csv(path.join(OUT, "filters.csv"), res);
const kept = res.filter((x) => x.kept);
fs.writeFileSync(path.join(OUT, "kept.json"), JSON.stringify(kept, null, 1));
const out = { comparisons: res.length, kept: kept.map((k) => `${k.scenario}: ${k.filter} ${k.avgR.toFixed(3)}R on ${k.n} (base ${k.baseR.toFixed(3)} on ${k.baseN})`), base: [...new Map(res.map((x) => [x.scenario, `${x.scenario}: ${x.baseR == null ? "-" : x.baseR.toFixed(3)}R on ${x.baseN}`])).values()] };
if (!DRY) H.record("session-edge-p2-v2", { comparisons: out.comparisons, kept: out.kept });
console.log(JSON.stringify(out, null, 1));
