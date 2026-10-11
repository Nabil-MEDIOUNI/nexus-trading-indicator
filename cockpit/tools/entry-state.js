// Every indicator on every timeframe at a trade's entry (D103), read from the Kraken history: the server's eyes for Claude.
//   node cockpit/tools/entry-state.js <COIN> <entry ms> <entry price>     prints the state as JSON
// Reads the history database read-only (NEXUS_KRAKEN_DB or the default place, D22); the candles of each timeframe up to the
// entry, enough of them for every indicator's warm-up. Node only.
"use strict";
const path = require("path");
const os = require("os");
const { DatabaseSync } = require("node:sqlite");
const ES = require("../engine/entry-state.js");

const MIN = 60000;
const HISTORY = process.env.NEXUS_KRAKEN_DB || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "kraken-history.sqlite");
// how many candles each timeframe reads before the entry (S/R reads 290, the swing structure needs its legs, EMA and RSI settle)
const BACK = { "1m": 1500, "5m": 1200, "15m": 900, "1h": 800, "4h": 700, "1d": 700, "1w": 400 };

function load(db, coin, tf, mins, at) {
  const from = at - BACK[tf] * mins * MIN;
  const rows = tf === "1m"
    ? db.prepare("SELECT t, o, h, l, c, v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from, at)
    : db.prepare("SELECT t, o, h, l, c, v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, from, at);
  return rows.map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
}

function entryState(coin, at, price, file = HISTORY) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const byTf = {};
    for (const [tf, mins] of ES.TFS) byTf[tf] = load(db, coin, tf, mins, at);
    return ES.stateAt(byTf, at, price);
  } finally { db.close(); }
}

if (require.main === module) {
  const [coin, at, price] = process.argv.slice(2);
  if (!coin || !Number.isFinite(+at)) { process.stderr.write("usage: node cockpit/tools/entry-state.js <COIN> <entry ms> [entry price]\n"); process.exit(2); }
  process.stdout.write(JSON.stringify(entryState(coin.toUpperCase(), +at, price == null ? null : +price)));
}

module.exports = { entryState, BACK };
