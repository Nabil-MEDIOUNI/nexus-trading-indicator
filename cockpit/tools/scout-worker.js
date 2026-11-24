// One market of a backtest, in its own process (tools/pool.js): its job { coin, setup, from, to, sets, seed, budget } by
// message, its answer tools/scout.js market() by message. The history is opened read only (NEXUS_KRAKEN_DB).
"use strict";
const S = require("./scout.js");
const T = require("./history-candles.js");

process.on("message", (job) => {
  const { DatabaseSync } = require("node:sqlite");
  let db;
  try {
    db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || T.HISTORY, { readOnly: true });
    process.send({ value: S.market(db, job.coin, job.setup, job) });
  } catch (e) {
    process.send({ error: String((e && e.message) || e) });
  } finally {
    if (db) db.close();
  }
});
