#!/usr/bin/env node
// The setups the trader reviews on the review page (web/review.html): a fixed, seeded random sample of the discovery data sets
// (tools/killzone-dataset.js), the same number for every killzone and trigger timeframe, so the review is not tilted towards the
// busiest cells. Only setups with a target (a trade the rules would take).
//   node cockpit/tools/review-sample.js [--per 12] [--seed 7]   -> cockpit/data/lab/review-sample.json
"use strict";
const path = require("path"), fs = require("fs");
const { flag, run } = require("./cli-flags.js");

const DIR = path.join(__dirname, "..", "data", "lab");
const SETS = [["sweep", "setups.json", "Sweep then CHoCH (iteration 1)"], ["break", "setups-break.json", "Break and continue (iteration 2)"]];

run(async () => {
  const argv = process.argv.slice(2), per = flag(argv, "per", 12, { type: "int", min: 1, max: 200 }), seed = flag(argv, "seed", 7, { type: "int" });
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const out = [];
  for (const [set, file, title] of SETS) {
    const full = path.join(DIR, file);
    if (!fs.existsSync(full)) { console.log(`${file}: missing, skipped`); continue; }
    const all = JSON.parse(fs.readFileSync(full, "utf8")).filter((x) => x.sweep && x.sweep.target !== null && x.sweep.target !== undefined);
    const cells = {};
    for (const x of all) (cells[`${x.kz}|${x.trigTf}`] ||= []).push(x);
    for (const [cell, list] of Object.entries(cells)) {
      const pick = new Set();
      while (pick.size < Math.min(per, list.length)) pick.add(Math.floor(rnd() * list.length));
      for (const i of pick) {
        const x = list[i], tr = x.sweep;
        out.push({
          id: `${set}|${x.coin}|${x.trigTf}|${x.t}`, set, setTitle: title, coin: x.coin, kz: x.kz, trigTf: x.trigTf, t: x.t, side: x.dir,
          entry: x.entry, stop: tr.stop, target: tr.target, targetName: tr.targetName, plannedR: tr.plannedR,
          outcome: { R: tr.R, exit: tr.exit, mins: tr.mins },
          level: x.sweptName, levelKind: x.swept, sweepAt: x.sweepAt, ctx: x.ctx,
        });
      }
      console.log(`${set} ${cell}: ${list.length} setups, ${Math.min(per, list.length)} picked`);
    }
  }
  out.sort((a, b) => a.t - b.t);
  fs.writeFileSync(path.join(DIR, "review-sample.json"), JSON.stringify({ madeAt: new Date().toISOString(), seed, per, setups: out }));
  console.log(`saved ${out.length} setups to review`);
}, { name: "review_sample" });
