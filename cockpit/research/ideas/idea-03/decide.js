// The first story to form decides (docs/ideas/idea-03/rules.md, 2026-11-08 11:11, phase 3 round 5): per event, the push's
// trade or the 5m reversal's trade, whichever's moment closed first, the other not traded. The trades come from play3.py,
// the merged trades are written as a setup of their own so the scoreboard reads them.
//
// Run: node cockpit/research/ideas/idea-03/decide.js
//   Writes <data home>/idea-03/<set>/play3-D1.jsonl, D2 and D3.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"];
const DECISIONS = { D1: { push: "CB15", rev: "B0" }, D2: { push: "CB2", rev: "B0" }, D3: { push: "CX15", rev: "B0" } };
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

function main() {
  for (const set of SETS) {
    const dir = C.dataRoot(set);
    for (const [name, d] of Object.entries(DECISIONS)) {
      const push = new Map(lines(path.join(dir, `play3-${d.push}.jsonl`)).map((t) => [`${t.coin}|${t.day}`, t]));
      const rev = new Map(lines(path.join(dir, `play3-${d.rev}.jsonl`)).map((t) => [`${t.coin}|${t.day}`, t]));
      const out = [];
      let pushes = 0, revs = 0;
      for (const k of new Set([...push.keys(), ...rev.keys()])) {
        const p = push.get(k), r = rev.get(k);
        const pick = p && (!r || p.orderAt < r.orderAt) ? p : r;
        if (pick === p) pushes++; else revs++;
        out.push({ ...pick, setup: name, story: pick === p ? "push" : "reversal" });
      }
      fs.writeFileSync(path.join(dir, `play3-${name}.jsonl`), out.map((x) => JSON.stringify(x)).join("\n") + "\n");
      console.log(`${name} ${set}: ${out.length} events, the push first ${pushes}, the 5m reversal first ${revs}`);
    }
  }
}

if (require.main === module) main();
