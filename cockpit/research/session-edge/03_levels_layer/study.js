// Phase 3 of the session edge program (D137): for each strong scenario, whether the trade against the sweep improves when the
// sweep also takes a level: the previous day's high or low, the previous 4H high or low, equal highs or lows (5m, 15m, 1H),
// each untaken before the touch and taken by the sweep, the sweep closed back inside by the order (known at the order). The
// trade measured as phase 2 (E1, 1.5R, one per coin at a time), on the three training years. Then the combination of the kept
// filters of phases 2 and 3. Writes v<N>/filters.csv, kept.json, combos.json.
//   node cockpit/research/session-edge/03_levels_layer/study.js
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  P3  A level filter is kept for a scenario when the E1 1.5R trade's expectancy rises by at least 0.05R with at least 150
//      training trades, in at least 2 of the 3 windows (as P2). Each scenario then takes its kept filters of phases 2 (v2) and 3
//      in order of the rise, at most two combined; the second joins only when the two together still hold 150 training trades.
//  Comparisons: 15 scenarios times 3 levels = 45.
"use strict";
const path = require("path"), fs = require("fs");
const H = require("../../lib/harness.js");
const S = require("../lib.js");

const DRY = process.env.SE_DRY;
const reg = DRY ? { hash: "dry" } : H.register("session-edge-p3", __filename, { source: "kraken", period: "2022-10-17..2025-10-17", check: "withheld" });
const OUT = S.outDir(__dirname, reg.hash);
const strong = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "01_session_behavior_study", "v1", "strong.json"), "utf8"));
const p2 = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "02_structure_layer", "v2", "kept.json"), "utf8"));
const train = S.rows({ keep: (r) => r.w !== "check" && r.first !== 0 });
const FILTERS = require("./filters.js");
const res = S.layer(train, strong, FILTERS, { n: 150, rise: 0.05, windows: 2 });
S.csv(path.join(OUT, "filters.csv"), res);
const kept = res.filter((x) => x.kept);
fs.writeFileSync(path.join(OUT, "kept.json"), JSON.stringify(kept, null, 1));

// the combination per scenario: the kept filters of phases 2 and 3 in order of the rise, at most two
const P2 = require("../02_structure_layer/filters.js"), ALL = P2.concat(FILTERS);
const combos = strong.map((s) => {
  const name = `${s.pair} before ${s.before}, ${s.first === 1 ? "high" : "low"} first`;
  const mine = p2.concat(kept).filter((k) => k.scenario === name).sort((a, z) => z.rise - a.rise);
  const chosen = [];
  for (const k of mine.slice(0, 2)) {
    const tryList = chosen.concat(k.filter), rows = train.filter(S.inScenario(s)).filter((r) => tryList.every((f) => ALL.find((x) => x.name === f).test(r, s.trade)));
    const m = S.byWindow(S.tradesOf(rows, "rev", "E1|R1.5"));
    if (m.all.n >= 150) chosen.push(k.filter);
  }
  return { ...s, scenario: name, filters: chosen };
});
fs.writeFileSync(path.join(OUT, "combos.json"), JSON.stringify(combos, null, 1));
const out = { comparisons: res.length, kept: kept.map((k) => `${k.scenario}: ${k.filter} ${k.avgR.toFixed(3)}R on ${k.n} (base ${k.baseR.toFixed(3)})`), combos: combos.filter((c) => c.filters.length).map((c) => `${c.scenario}: ${c.filters.join(" + ")}`) };
if (!DRY) H.record("session-edge-p3", out);
console.log(JSON.stringify(out, null, 1));
