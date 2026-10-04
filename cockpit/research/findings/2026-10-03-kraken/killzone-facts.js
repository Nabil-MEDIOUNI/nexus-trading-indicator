#!/usr/bin/env node
// Step 1 of the discovery protocol (docs/cockpit.md 0.10): how the three killzones behave, alone and against each other, on the
// data set of cockpit/tools/killzone-dataset.js (15 coins, 2022-07-01 to 2026-07-01). Descriptive facts only: no rule, no
// selection, so no decision rules; every number comes with its count.
//   node cockpit/research/findings/2026-10-03-kraken/killzone-facts.js
"use strict";
const path = require("path"), fs = require("fs");
const kz = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "..", "data", "lab", "killzones.json"), "utf8"));
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(0) + "%" : "-");
const avg = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
const lines = [`Killzone facts, Kraken 15 coins, 2022-07-01 to 2026-07-01 (${kz.length} killzones). Range in ATR(14) of the 1H at the open; direction: the close at least half the range from the open.`, ""];
for (const name of ["London", "NYAM", "NYPM"]) {
  const l = kz.filter((k) => k.name === name), n = l.length;
  const up = l.filter((k) => k.dir === 1).length, dn = l.filter((k) => k.dir === -1).length;
  const wp = l.filter((k) => k.prevDir !== null);
  const cont = wp.filter((k) => k.dir !== 0 && k.dir === k.prevDir).length, rev = wp.filter((k) => k.dir !== 0 && k.prevDir !== 0 && k.dir === -k.prevDir).length;
  const both = wp.filter((k) => k.tookPrevHigh && k.tookPrevLow).length, hi = wp.filter((k) => k.tookPrevHigh && !k.tookPrevLow).length, lo = wp.filter((k) => !k.tookPrevHigh && k.tookPrevLow).length, none = wp.filter((k) => !k.tookPrevHigh && !k.tookPrevLow).length;
  lines.push(`${name}: ${n} killzones, average range ${avg(l.map((k) => k.rangeAtr)).toFixed(2)} ATR(1H); up ${pct(up, n)}, down ${pct(dn, n)}, range ${pct(n - up - dn, n)}`);
  lines.push(`  against the killzone before it (${wp.length}): continues ${pct(cont, wp.length)}, reverses ${pct(rev, wp.length)}; takes its high only ${pct(hi, wp.length)}, its low only ${pct(lo, wp.length)}, both ${pct(both, wp.length)}, neither ${pct(none, wp.length)}`);
  const ft = {}; for (const k of l) ft[k.firstTaken] = (ft[k.firstTaken] || 0) + 1;
  lines.push("  liquidity taken first: " + Object.entries(ft).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v, n)}`).join(", "));
  // after taking one side first, does the killzone close the other way (a sweep and reverse) or the same way (a break)?
  const sides = ["high", "low"].map((side) => { const s = l.filter((k) => k.firstTaken.endsWith(side)); const rv = s.filter((k) => k.dir === (side === "high" ? -1 : 1)).length, br = s.filter((k) => k.dir === (side === "high" ? 1 : -1)).length; return `${side} first ${s.length}: closes the other way ${pct(rv, s.length)}, the same way ${pct(br, s.length)}`; });
  lines.push("  " + sides.join("; "));
  // the hour before against the killzone, the killzone against the hour after
  const hb = l.filter((k) => k.hourBefore !== null && Math.abs(k.hourBefore) > 0.3 && k.dir !== 0), hbSame = hb.filter((k) => Math.sign(k.hourBefore) === k.dir).length;
  const ha = l.filter((k) => k.hourAfter !== null && Math.abs(k.hourAfter) > 0.3 && k.dir !== 0), haSame = ha.filter((k) => Math.sign(k.hourAfter) === k.dir).length;
  lines.push(`  the hour before moved (>0.3 ATR) and the killzone went the same way: ${pct(hbSame, hb.length)} of ${hb.length}; the hour after continued the killzone: ${pct(haSame, ha.length)} of ${ha.length}`);
  // the 4H and 1H bias at the open: does the killzone go with it?
  for (const tf of ["4h", "1h"]) { const b = l.filter((k) => k[`bias${tf}Open`] !== 0 && k.dir !== 0), w = b.filter((k) => k.dir === k[`bias${tf}Open`]).length; lines.push(`  with the ${tf.toUpperCase()} swing bias at the open: ${pct(w, b.length)} of ${b.length} directional killzones`); }
  const ch4 = l.filter((k) => k.bias4hOpen !== k.bias4hClose).length, ch1 = l.filter((k) => k.bias1hOpen !== k.bias1hClose).length;
  lines.push(`  the bias changed during the killzone: 4H ${pct(ch4, n)}, 1H ${pct(ch1, n)}`);
  const algn = l.filter((k) => k.bias4hOpen !== 0 && k.bias4hOpen === k.bias1hOpen && k.dir !== 0), aw = algn.filter((k) => k.dir === k.bias4hOpen).length;
  lines.push(`  4H and 1H aligned at the open: the killzone goes with them ${pct(aw, algn.length)} of ${algn.length}`);
  lines.push("");
}
const text = lines.join("\n");
console.log(text);
fs.writeFileSync(path.join(__dirname, "killzone-facts.output.txt"), text + "\n");
