// The four Judas swing hypotheses again (their first form found 0 trades: the entry sat in the first 30 minutes the rules forbid).
//   node cockpit/research/edge/02_agents/B_ict/rerun_b7.js
"use strict";
const R = require("../../lib/runner.js");
const { H } = require("./track.js");
for (const h of H.filter((x) => /^B7/.test(x.name))) { console.log(h.name); R.run(__dirname, h, {}); }
console.log("B7 done");
