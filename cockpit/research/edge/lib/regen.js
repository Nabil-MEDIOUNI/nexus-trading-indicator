// Rebuilds a track's results.md from its result JSON files (the same lines edge-lib.write appends), so an interrupted run never
// leaves a markdown with sections from two runs.
//   node cockpit/research/edge/lib/regen.js B_ict [C_smc ...]
"use strict";
const fs = require("fs"), path = require("path");
const L = require("./edge-lib.js");
const TITLES = { A_killzones: "Track A, the killzone behaviour", B_ict: "Track B, the ICT concepts", C_smc: "Track C, SMC and supply and demand", D_indicators: "Track D, the indicators", E_time: "Track E, time", F_multitf: "Track F, multi timeframe", G_crosscoin: "Track G, cross coin" };
for (const track of process.argv.slice(2)) {
  const dir = path.join(__dirname, "..", "02_agents", track);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !/^G1_G2/.test(f)).sort();
  const lines = [`# ${TITLES[track] || track}: results`, "", "Rebuilt by `lib/regen.js` from the result files of `track.js` (the master dataset, 15 coins, 2017 to 2026). Each result in the shared format, the random baseline beside it, the walk forward table in the JSON. R without fees and after the fee of 0.05 percent round trip and slippage of 0.02 percent a side.", ""];
  for (const f of files) {
    const x = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), rep = x.result, base = x.baseline;
    lines.push(`## ${x.name}`, "", `**Hypothesis:** ${x.hypothesis}`, "", `**Rule:** ${x.rule}`, "", `**Result:** ${L.fmt(rep.all)}${base ? `. **Random baseline:** ${L.fmt(base)}` : ""}`, "",
      "| Year | Trades | Won | R a trade |", "|---|---|---|---|", ...Object.entries(rep.byYear).map(([y, m]) => `| ${y} | ${m.n} | ${Math.round(100 * m.win)}% | ${m.avgR >= 0 ? "+" : ""}${m.avgR.toFixed(2)} |`), "",
      `By coin group: A ${L.fmt(rep.byGroup.A)}; B ${L.fmt(rep.byGroup.B)}.`.replace(";", " and"), `By window: ${Object.entries(rep.byWindow).map(([k, m]) => `${k} ${m.n} at ${Math.round(100 * m.win)}% ${m.avgR >= 0 ? "+" : ""}${m.avgR.toFixed(2)}R`).join(", ")}.`, "");
  }
  fs.writeFileSync(path.join(dir, "results.md"), lines.join("\n"));
  console.log(track, files.length, "results");
}
