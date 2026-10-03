#!/usr/bin/env node
// The killzone lab, the stop study: D and M on the 15m trigger beat both baselines before fees but the fee at their tight stops
// (median about 0.5% of price, capped at 1%) made them negative; the cost study showed maker orders and a 1H trigger do not fix it.
// On a prop account the stop's width does not change the risk (the position size follows 1R), so the stop can sit at real
// structure. Decided before this run:
//   - "open": the setup's own extreme as before, with the 1% cap lifted to a 5% sanity cap
//   - "swing1h": beyond the last 1H swing point on the stop side (if further than the setup's extreme), 5% sanity cap
//   node cockpit/research/findings/2026-10-03-kraken/killzone-lab-structure.js
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//   W1 The same bar as K1 and K2 (D35): average R after fees positive in all 4 yearly windows and both coin groups, at least 0.10R
//      above both baselines, and a simulated pass rate of at least 50%.
//   W2 Four variants (D and M x open and swing1h), counted with every comparison before them (6 + 122 + 2 + 4 + 8).
//   W3 A variant passing W1 is a finalist for the hold-out; nothing else is a rule.
"use strict";
const { runStudy } = require("../../lib/lab-study.js");
const variants = [];
for (const st of ["D", "M"]) for (const stop of ["open", "swing1h"]) variants.push({ key: `${st}-15m-${stop}`, st, trigTf: "15m", opts: { maxStopPct: 0.05, stop } });
runStudy({ study: "killzone-lab-structure", script: __filename, variants, seed: 2035, title: "Killzone lab, the stop study: D and M, 15m trigger, stops at structure without the 1% cap." });
