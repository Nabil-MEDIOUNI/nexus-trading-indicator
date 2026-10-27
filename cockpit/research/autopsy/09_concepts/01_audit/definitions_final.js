// Item s0.11, the final moments of the definitions audit in one file, so they are shot in one batch on one probe server. It
// merges the first pick (definitions_pick.js, seed 20261026, picks.json) with its three repairs (definitions_redo.js,
// picks2.json): the two JTO moments with no 15m candle replaced (L3, S2), the three L4 moments moved to the close of the 15m
// candle holding the touch (the Daily's forming candle is built from closed 15m candles), the three N6 moments moved to the
// signal (at the fill the gap is touched and no longer drawn). Every other moment stays as picked.
// Run (from the repo root, under a second):
//   node cockpit/research/autopsy/09_concepts/01_audit/definitions_final.js
// Reads picks.json and picks2.json and writes moments-final.json (for 03_reader/shoot.js) and picks-final.json (per definition
// the three moments with their facts) in %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/definitions/.
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("../02_common/events.js");

const OUT = path.join(E.OUT_ROOT, "audit", "definitions");

function main() {
  const first = JSON.parse(fs.readFileSync(path.join(OUT, "picks.json"), "utf8")).picks;
  const repairs = JSON.parse(fs.readFileSync(path.join(OUT, "picks2.json"), "utf8")).picks;
  const final = {};
  for (const [id, list] of Object.entries(first)) final[id] = list.slice();
  // L3 and S2: the JTO moment out, its replacement in
  for (const r of repairs.filter((m) => m.def === "L3" || m.def === "S2")) {
    final[r.def] = final[r.def].filter((m) => m.coin !== "JTO").concat([r]);
  }
  // L4 and N6: the three moments again, moved
  for (const id of ["L4", "N6"]) final[id] = repairs.filter((m) => m.def === id);
  const moments = [];
  for (const [id, list] of Object.entries(final)) {
    if (list.length !== 3) throw new Error(`${id} holds ${list.length} moments`);
    if (new Set(list.map((m) => m.coin)).size !== 3 || new Set(list.map((m) => m.day)).size !== 3) throw new Error(`${id}: coins or days repeat`);
    for (const m of list) moments.push({ id: m.id, coin: m.coin, at: m.at, tfs: m.tfs });
  }
  fs.writeFileSync(path.join(OUT, "moments-final.json"), JSON.stringify(moments, null, 1));
  fs.writeFileSync(path.join(OUT, "picks-final.json"), JSON.stringify({ seed: 20261026, repairsSeed: 20261027, built: new Date().toISOString(), picks: final }, null, 1));
  console.log(`${Object.keys(final).length} definitions, ${moments.length} moments, ${moments.reduce((s, m) => s + m.tfs.length, 0)} pictures`);
}

if (require.main === module) main();
