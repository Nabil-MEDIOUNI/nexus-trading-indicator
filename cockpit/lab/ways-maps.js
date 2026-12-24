// The picture the script draws (zones, the zone price is at, the goals of A and B) at random moments of the Study weeks of one market, each
// read from the candles closed by then alone, for lab/ways.py.
//   node ways-maps.js COIN MOMENTS_A_WEEK SEED < ["2020-01-06", ...]      one JSON line a moment, the history read only
"use strict";
const { next, TF } = require("./reader.js"), T = require("../tools/history-candles.js"), { DatabaseSync } = require("node:sqlite");
const DAY = TF["1d"], [, , coin, many, seed] = process.argv;
let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => {
  const db = new DatabaseSync(T.HISTORY, { readOnly: true }); let r = Number(seed) || 1; const rnd = () => { r = (r * 48271) % 2147483647; return r / 2147483647; };
  for (const week of JSON.parse(s)) {
    const from = Date.parse(week), to = from + 7 * DAY, all = {};
    for (const [tf, ms] of Object.entries(TF)) if (tf !== "5m") all[tf] = T.load(db, coin, tf, from - 600 * ms, to);
    if (all["1d"].length < 100 || all["15m"].length < 1000) continue;
    for (let k = 0; k < Number(many); k++) {
      const t = from + DAY + Math.floor(rnd() * 6 * 96) * TF["15m"], bars = Object.fromEntries(Object.entries(all).map(([tf, b]) => [tf, b.filter((c) => c.time + TF[tf] <= t)]));
      const got = next({ bars, from: t, near: { held: null } })[0]; if (!got) continue;
      process.stdout.write(JSON.stringify({ coin, week, t, price: got.price, near: got.near, rows: bars["15m"].slice(-192).map((c) => [c.time, c.open, c.high, c.low, c.close]) }) + "\n");
    }
  }
  db.close();
});
