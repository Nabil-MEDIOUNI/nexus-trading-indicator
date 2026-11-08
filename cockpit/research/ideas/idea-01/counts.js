// The counts of idea 1's event table (docs/ideas/idea-01/rules.md, 2026-11-07 18:00, step 1, points 1 and 2): days by state,
// by coin and by year, events by side, the share of London days that are events, and the days with 5 or more coins at the
// same side. Observations, no direction, no result.
//
// Run: node cockpit/research/ideas/idea-01/counts.js <learning|check>
//   Writes <data home>/idea-01/<set>/counts.json and prints the tables. Never the sealed set.
"use strict";
const fs = require("fs");
const C = require("./common.js");

function main() {
  const set = process.argv[2];
  if (!C.SETS[set] || set === "sealed") { console.error("usage: node cockpit/research/ideas/idea-01/counts.js <learning|check>"); process.exit(2); }
  const dir = C.dataRoot(set), byCoin = {}, byYear = {}, bySide = { high: 0, low: 0 }, sameSide = {};
  let days = 0, events = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!/^days-[A-Z]+\.jsonl$/.test(f)) continue;
    for (const line of fs.readFileSync(C.path.join(dir, f), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const x = JSON.parse(line), y = x.day.slice(0, 4), k = x.state + (x.why ? `: ${x.why}${x.which ? " " + x.which : ""}` : "");
      days++;
      (byCoin[x.coin] = byCoin[x.coin] || {})[k] = (byCoin[x.coin][k] || 0) + 1;
      (byYear[y] = byYear[y] || {})[k] = (byYear[y][k] || 0) + 1;
      if (x.state === "event") { events++; bySide[x.side]++; (sameSide[x.day] = sameSide[x.day] || { high: 0, low: 0 })[x.side]++; }
    }
  }
  const wide = Object.entries(sameSide).filter(([, s]) => s.high >= 5 || s.low >= 5).map(([d, s]) => ({ day: d, high: s.high, low: s.low })).sort((a, b) => (a.day < b.day ? -1 : 1));
  const eventDays = Object.keys(sameSide).length;
  const out = { idea: 3, set, days, events, eventShare: C.r2(events / days), bySide, eventDays, daysWith5OrMoreSameSide: wide.length, wide, byYear, byCoin, at: new Date().toISOString() };
  fs.writeFileSync(C.path.join(dir, "counts.json"), JSON.stringify(out, null, 1));
  const states = [...new Set(Object.values(byYear).flatMap((o) => Object.keys(o)))].sort();
  console.log(`idea 1 ${set}: ${days} coin days, ${events} events (${Math.round((events / days) * 100)} percent), high ${bySide.high} low ${bySide.low}, ${eventDays} days with an event, ${wide.length} days with 5 or more coins at the same side`);
  console.log("\nby year: " + states.join(" | "));
  for (const y of Object.keys(byYear).sort()) console.log(`${y}: ` + states.map((s) => byYear[y][s] || 0).join(" | "));
  console.log("\nby coin: days, events, share");
  for (const c of Object.keys(byCoin).sort()) { const n = Object.values(byCoin[c]).reduce((a, b) => a + b, 0), e = byCoin[c].event || 0; console.log(`${c}: ${n}, ${e}, ${Math.round((e / n) * 100)} percent`); }
}

main();
