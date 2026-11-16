// The candle loader of the tools: the closed candles of a coin from the Kraken history (read only), every market of
// engine/markets.js. Node only.
//   load(db, coin, tf, from, to)  -> [{ time, open, high, low, close, volume }] of the stored timeframe tf in [from, to)
//   COINS                         -> every coin of engine/markets.js
//   HISTORY                       -> the history database's path (NEXUS_KRAKEN_DB or the default place)
"use strict";

const COINS = require("../engine/markets.js").COINS;
const HISTORY = require("./data-home.js").HISTORY_DB;

function load(db, coin, tf, from, to) {
  return db.prepare("SELECT t, o, h, l, c, v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, from, to)
    .map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
}

module.exports = { load, COINS, HISTORY };
