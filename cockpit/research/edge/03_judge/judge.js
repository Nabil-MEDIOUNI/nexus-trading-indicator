// The judge of the edge program (D142, stage 4): every result of every track, one bar for all, every rejection with its reason.
//   node cockpit/research/edge/03_judge/judge.js  -> ranked_edges.md, ranked_edges.json
//
// DECISION RULES, written before the tracks ran (do not edit after seeing results):
//  J1  Under 30 trades: dropped.
//  J2  Against random: the random baseline of the same scenario (edge-lib.baseline) must be beaten by at least 5 points of win
//      rate or 0.10R a trade, pooled.
//  J3  Walk forward: of the test years 2020 to 2026 with at least 10 trades, at least two thirds must be positive, and the last
//      year (2025-10 on, the check) must be positive when it has 20 trades or more. (The rules are written in advance, so the
//      walk forward is the yearly consistency; a rule tuned on a fold would be judged on the next.)
//  J4  Fees and slippage: the expectancy after the fee of 0.05 percent round trip and slippage of 0.02 percent a side must stay
//      above 0.
//  J5  Ranked by the expectancy after fees times the square root of the trades, then consistency (the share of positive years).
//      Comparisons: every result of every track, counted and reported.
"use strict";
const fs = require("fs"), path = require("path");
const H = require("../../lib/harness.js");
const root = path.join(__dirname, "..", "02_agents");
H.register("edge-judge", __filename, { tracks: "A to G" });
const results = [];
for (const track of fs.readdirSync(root)) {
  const d = path.join(root, track);
  if (!fs.statSync(d).isDirectory()) continue;
  for (const f of fs.readdirSync(d).filter((x) => x.endsWith(".json") && !/^G1_G2/.test(x))) results.push({ track, file: f, ...JSON.parse(fs.readFileSync(path.join(d, f), "utf8")) });
}
const judged = results.map((x) => {
  const m = x.result && x.result.all, b = x.baseline, why = [];
  if (!m || m.n < 30) why.push(`J1: ${m ? m.n : 0} trades, under 30`);
  else {
    if (b && !(m.win - b.win >= 0.05 || m.avgR - b.avgR >= 0.1)) why.push(`J2: random ${Math.round(100 * b.win)}% and ${b.avgR.toFixed(2)}R against ${Math.round(100 * m.win)}% and ${m.avgR.toFixed(2)}R`);
    const yrs = (x.walkForward || []).filter((w) => w.test.n >= 10), pos = yrs.filter((w) => w.test.avgR > 0).length;
    if (yrs.length && pos < Math.ceil((2 * yrs.length) / 3)) why.push(`J3: ${pos} of ${yrs.length} test years positive`);
    const last = (x.walkForward || []).find((w) => w.year === 2026);
    if (last && last.test.n >= 20 && last.test.avgR <= 0) why.push(`J3: the last year ${last.test.avgR.toFixed(2)}R on ${last.test.n}`);
    if (m.avgRnet <= 0) why.push(`J4: ${m.avgRnet.toFixed(2)}R after fees`);
  }
  const years = (x.walkForward || []).filter((w) => w.test.n >= 10), consistency = years.length ? years.filter((w) => w.test.avgR > 0).length / years.length : 0;
  return { track: x.track, name: x.name, hypothesis: x.hypothesis, rule: x.rule, n: m ? m.n : 0, win: m ? m.win : null, avgR: m ? m.avgR : null, avgRnet: m ? m.avgRnet : null, longestLosing: m ? m.longestLosing : null, maxDrawdownR: m ? m.maxDrawdownR : null, baseline: b ? { win: b.win, avgR: b.avgR } : null, consistency, score: m && m.n >= 30 ? m.avgRnet * Math.sqrt(m.n) : -Infinity, rejected: why, accepted: !why.length };
}).sort((a, z) => z.score - a.score || z.consistency - a.consistency);
const acc = judged.filter((j) => j.accepted);
fs.writeFileSync(path.join(__dirname, "ranked_edges.json"), JSON.stringify(judged, null, 1));
const p0 = (v) => (v == null ? "-" : `${Math.round(100 * v)}%`), f2 = (v) => (v == null ? "-" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}`);
const lines = ["# The judge: ranked edges (D142, stage 4)", "", `${results.length} results of the tracks judged, ${acc.length} accepted by J1 to J5 (the rules at the top of \`judge.js\`, fingerprinted in the ledger as \`edge-judge\`). R without fees, and after the fee of 0.05 percent round trip and slippage of 0.02 percent a side. Consistency: the share of positive test years (walk forward, years with at least 10 trades).`, "", "## Accepted, ranked", "", "| # | Track | Result | Trades | Won | R a trade | After fees | Random | Consistency | Longest losing run |", "|---|---|---|---|---|---|---|---|---|---|"];
acc.forEach((j, k) => lines.push(`| ${k + 1} | ${j.track} | ${j.name} | ${j.n} | ${p0(j.win)} | ${f2(j.avgR)} | ${f2(j.avgRnet)} | ${j.baseline ? `${p0(j.baseline.win)} ${f2(j.baseline.avgR)}` : "-"} | ${p0(j.consistency)} | ${j.longestLosing} |`));
lines.push("", "## Rejected, with the reason", "", "| Track | Result | Trades | Won | R a trade | After fees | Why |", "|---|---|---|---|---|---|---|");
for (const j of judged.filter((j) => !j.accepted)) lines.push(`| ${j.track} | ${j.name} | ${j.n} | ${p0(j.win)} | ${f2(j.avgR)} | ${f2(j.avgRnet)} | ${j.rejected.join(". ")} |`);
lines.push("");
fs.writeFileSync(path.join(__dirname, "ranked_edges.md"), lines.join("\n"));
H.record("edge-judge", { results: results.length, accepted: acc.length, top: acc.slice(0, 10).map((j) => `${j.track} ${j.name}: ${j.n} at ${p0(j.win)}, ${f2(j.avgR)}R (${f2(j.avgRnet)} after fees)`) });
console.log(JSON.stringify({ results: results.length, accepted: acc.length, top: acc.slice(0, 12).map((j) => `${j.track} ${j.name}: ${j.n} at ${p0(j.win)}, ${f2(j.avgR)}R (${f2(j.avgRnet)} net), random ${j.baseline ? p0(j.baseline.win) + " " + f2(j.baseline.avgR) : "-"}, consistency ${p0(j.consistency)}`) }, null, 1));
