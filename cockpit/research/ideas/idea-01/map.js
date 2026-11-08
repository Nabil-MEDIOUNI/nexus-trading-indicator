// Writes docs/ideas/idea-01/map.md from map.json (search-plan.md): every row of the full search with its state.
//
// Run: node cockpit/research/ideas/idea-01/map.js
"use strict";
const fs = require("fs");
const path = require("path");

const DOCS = path.join(__dirname, "../../../../docs/ideas/idea-01");
const NAMES = { entry: "Entries", stop: "Stops", target: "Targets", slop: "The slop rule", fact: "Facts", sequence: "Sequence rules (research of 2026-11-08)", coins: "Coins", combine: "Combinations", losers: "Losers", fallback: "The trader's locked trades", book: "The book", check: "The last check" };

function render(map) {
  const rows = map.rows, count = (s) => rows.filter((r) => r.state === s).length;
  const L = ["# Idea 1: the map of the full search", "", `Written by \`node cockpit/research/ideas/idea-01/map.js\` from \`map.json\`. The method is \`search-plan.md\`. ${rows.length} rows: ${count("open")} open, ${count("running")} running, ${count("screened")} screened, ${count("kept")} kept, ${count("dropped")} dropped.`, ""];
  for (const dim of Object.keys(NAMES)) {
    const mine = rows.filter((r) => r.dim === dim);
    if (!mine.length) continue;
    L.push(`## ${NAMES[dim]}`, "", "| Row | What | State | Round | Result |", "|---|---|---|---|---|");
    for (const r of mine) L.push(`| ${r.id} | ${r.name} | ${r.state} | ${r.round || ""} | ${r.result || ""} |`);
    L.push("");
  }
  return L.join("\n");
}

if (require.main === module) {
  const map = JSON.parse(fs.readFileSync(path.join(DOCS, "map.json"), "utf8"));
  fs.writeFileSync(path.join(DOCS, "map.md"), render(map));
  console.log(`map.md: ${map.rows.length} rows`);
}
module.exports = { render };
