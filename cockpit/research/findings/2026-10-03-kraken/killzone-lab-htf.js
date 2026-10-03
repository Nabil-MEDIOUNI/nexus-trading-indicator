#!/usr/bin/env node
// The killzone lab, strategy H: the 4H or Daily swing bias change traded at its own scale. The stop study showed the edge of the
// 15m entries lives over a price distance about the size of the fee; layer 1 (0.5.3) found the one effect with a larger scale, the
// 4H and Daily swing bias change (continuation over a full ATR of that timeframe, both sources). Decided before this run: enter at
// the first killzone 15m close after the change while the bias holds, stop 1 ATR(14) of that timeframe, target 1.5R, one trade per
// change.
//   node cockpit/research/findings/2026-10-03-kraken/killzone-lab-htf.js
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//   G1 The same bar as K1 and K2 (D35): average R after fees positive in all 4 yearly windows and both coin groups, at least 0.10R
//      above both baselines, and a simulated pass rate of at least 50%.
//   G2 Two variants (4H and Daily), counted with every comparison before them (6 + 122 + 2 + 4 + 8 + 4).
//   G3 A variant passing G1 is a finalist for the hold-out; nothing else is a rule.
"use strict";
const { runStudy } = require("../../lib/lab-study.js");
const variants = ["4h", "1d"].map((htf) => ({ key: `H-${htf}`, st: "H", trigTf: "15m", opts: { htf } }));
runStudy({ study: "killzone-lab-htf", script: __filename, variants, seed: 2036, title: "Killzone lab, strategy H: the 4H or Daily swing bias change at its own scale." });
