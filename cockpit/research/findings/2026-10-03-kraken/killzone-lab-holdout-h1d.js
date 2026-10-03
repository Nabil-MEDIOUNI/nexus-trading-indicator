#!/usr/bin/env node
// The hold-out of the first finalist, H-1d (killzone-lab-htf: the Daily swing bias change, entered at the first killzone 15m close
// after it, stop 1 ATR(14) of the Daily, target 1.5R). Run ONCE on the candles no study has read: entries from 2026-07-01 to
// 2026-09-03 (30 days left for the trades to close; the longest in the study lasted 26 days). Same engine, account and baselines.
//   node cockpit/research/findings/2026-10-03-kraken/killzone-lab-holdout-h1d.js
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//   O1 H-1d holds on the hold-out when its average R after fees is above 0 and above both baselines (random killzone moment, other
//      direction) on the hold-out trades. The sample is small (about 20 trades), so this checks that the edge did not vanish; it
//      cannot prove it.
//   O2 If O1 holds, H-1d goes to the forward test in the Cockpit (the Forward Testing tab, the same code live) and to the trader's
//      review; the evaluation is traded only after both. If O1 fails, H-1d is not traded and the search goes on.
//   O3 This hold-out is used once. A later change to H makes a new strategy that needs new unseen data (the forward test).
"use strict";
const { runStudy } = require("../../lib/lab-study.js");
runStudy({ study: "killzone-lab-holdout-h1d", script: __filename, variants: [{ key: "H-1d", st: "H", trigTf: "15m", opts: { htf: "1d" } }], seed: 2037, title: "Killzone lab, the hold-out of H-1d.", period: { from: Date.UTC(2026, 6, 1), to: Date.UTC(2026, 8, 3) } });
