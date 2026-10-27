// Item s0.11: a count of the definitions audit that a picture cannot give. P5 puts the stop past the origin of the live 1H swing
// leg (02_common/touches.js, engine/features.js swLegFrom), so on a trade against that leg the stop lands on the wrong side of
// the entry and the trade has no P5. Counted on the touch tables of BTC, ETH and SOL, learning years: of the N1 trades with a
// P1 stop (the next 1m open), how many have a P5 trade, how many have none because the stop is on the wrong side, per side.
// Run (from the repo root, under a minute, reads three touch tables, read only):
//   node cockpit/research/autopsy/09_concepts/01_audit/definitions_stops.js
// Writes %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/definitions/stops.json and prints it.
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("../02_common/events.js");
const TO = require("../02_common/touches.js");

const OUT = path.join(E.OUT_ROOT, "audit", "definitions");

function main() {
  const out = {};
  for (const coin of ["BTC", "ETH", "SOL"]) {
    const tab = TO.readTable("learning", coin), o = {};
    for (const side of ["cont", "rev"]) {
      const c = { n1p1: 0, p5: 0, wrongSide: 0, noLeg: 0, other: 0 };
      for (let r = 0; r < tab.n; r++) {
        if (tab.get(r, `${side}_N1_P1_f0_why`) !== 0) continue;
        c.n1p1++;
        const w = tab.get(r, `${side}_N1_P5_f0_why`);
        if (w === 0 || w === 12) c.p5++;
        else if (w === 14) c.wrongSide++;
        else if (w === 9) c.noLeg++;
        else c.other++;
      }
      c.pctWrongSide = +((100 * c.wrongSide) / c.n1p1).toFixed(1);
      o[side] = c;
    }
    out[coin] = o;
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "stops.json"), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out));
}

if (require.main === module) main();
