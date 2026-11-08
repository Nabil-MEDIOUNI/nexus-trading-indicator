// Cuts a check day of the earlier study from the Kraken history (read only) to a test fixture, as the ETH fixture of 2026-11-01 was cut.
// Run: node cockpit/research/ideas/idea-01/event/fixture.js ATOM 2024-10-24
//   Writes cockpit/tests/fixtures/idea01-core-<coin lowercase>-<day>.json
"use strict";
const fs = require("fs");
const path = require("path");
const F = require("../../lib/find.js");
const H = require("../../../../tools/data-home.js");

const DAY = 86400000;
function cut(coin, day) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(H.historyDb(), { readOnly: true });
  const from = Date.parse(day + "T00:00:00Z"), to = from + DAY;
  try {
    const c = F.load(db, coin, from, to);
    // the warm up each series needs on the day (system.md of the first study): 36 hours of 1m, 5 days of 5m and 15m,
    // 34 days of 1H, 176 days of 4H, about 22 months of Daily
    const back = { m1: 1.5 * DAY, b5: 5 * DAY, b15: 5 * DAY, b1h: 34 * DAY, b4h: 176 * DAY, b1d: 662 * DAY };
    const out = { coin, source: `the Kraken 1m history and its aggregates, ${coin}, read ${new Date().toISOString().slice(0, 10)}`, from: day, to: new Date(to).toISOString().slice(0, 10) };
    for (const [k, b] of Object.entries(back)) out[k] = c[k].filter((x) => x.time >= from - b && x.time < to).map((x) => [x.time, x.open, x.high, x.low, x.close]);
    return out;
  } finally { db.close(); }
}

if (require.main === module) {
  const [coin, day] = process.argv.slice(2);
  const out = cut(coin, day), file = path.join(__dirname, "..", "..", "..", "tests", "fixtures", `idea01-core-${coin.toLowerCase()}-${day}.json`);
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(file, Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Array.isArray(v) ? v.length : v])));
}
module.exports = { cut };
