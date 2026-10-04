#!/usr/bin/env node
// The killzone lab, strategy P: the ICT daily profile of the trader's transcript "Master ICT Killzones in 6 minutes" (read
// 2026-10-04): Asia builds the range, London takes one side, the market expands with the higher-timeframe bias, New York (07:00 to
// 10:00 New York) retraces into the London expansion. Entries are LIMIT orders at the 15m order block (the trader's definition),
// the stop beyond the block, the target fixed. The rules come from the video, not from this data:
//   P-London  in London, the Daily bias, the Asia side against it swept, a 15m order block with the bias after the sweep
//   P-NY      at 07:00 New York, the Daily bias, London expanded beyond the Asia range with the bias, the newest London 15m order
//             block with the bias still valid
//   orders valid until 10:00 New York the same day; fill only on a touch; maker 0.02% entry and target, taker 0.05% stop
//   node cockpit/research/findings/2026-10-03-kraken/killzone-lab-ict.js
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//   I1 The same bar as K1 and K2 (D35): average R after fees positive in all 4 yearly windows and both coin groups, at least 0.10R
//      above both baselines (the same order at a random moment of the same window, and mirrored the other way), and a simulated
//      pass rate of at least 50%.
//   I2 Four variants (P-London and P-NY x 3R as in the video and 2R), counted with every comparison before them (148 + 1 hold-out).
//   I3 The hold-out is spent (D37): a variant passing I1 goes to the forward test, not to the evaluation.
"use strict";
const { runStudy } = require("../../lib/lab-study.js");
const variants = [];
for (const [st, window] of [["PL", "london"], ["PN", "nyict"]]) for (const rr of [3, 2]) variants.push({ key: `${st === "PL" ? "P-London" : "P-NY"}-${rr}R`, st, trigTf: "15m", window, opts: { rr } });
runStudy({ study: "killzone-lab-ict", script: __filename, variants, seed: 2038, title: "Killzone lab, strategy P: the ICT daily profile with limit orders at the 15m order block." });
