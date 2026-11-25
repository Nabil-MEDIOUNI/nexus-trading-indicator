// A long search run over the trader's history, detached (docs/simulator/plan-additions.md A5, a5-002): the facts index of
// every market, then the count of one condition over the span, each market logged with its time. The history is opened
// read only. The index and the log go under the data home, never into the repo or the history.
//
//   node search-run.js <request.json>   { setup, markets (default: the 73 of engine/markets.js), from, to, log }
//   one JSON line a step in the log: { stage: "index" | "count", coin, ms, done, of }, then { finished, ... }
"use strict";
const fs = require("fs");
const path = require("path");
const X = require("./facts-index.js");
const S = require("./search.js");
const T = require("./history-candles.js");
const D = require("./data-home.js");
const M = require("../engine/markets.js");

const q = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const markets = q.markets || M.COINS;
const home = path.join(D.DATA_HOME, "search");
fs.mkdirSync(home, { recursive: true });
const index = q.index || path.join(home, "facts-index.sqlite");
const log = q.log || path.join(home, "search-run.log");
const say = (x) => fs.appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), ...x }) + "\n");
const history = process.env.NEXUS_KRAKEN_DB || T.HISTORY;

const t0 = performance.now();
say({ start: true, markets: markets.length, from: q.from, to: q.to, index });
for (let i = 0; i < markets.length; i++) {
  const coin = markets[i], t = performance.now();
  if (X.load(index, coin, q.from, q.to)) { say({ stage: "index", coin, kept: true, done: i + 1, of: markets.length }); continue; }
  X.build({ history, out: index, markets: [coin], from: q.from, to: q.to });
  say({ stage: "index", coin, ms: Math.round(performance.now() - t), done: i + 1, of: markets.length });
}
const indexMs = performance.now() - t0, t1 = performance.now();
let last = performance.now();
const got = S.count({
  history, index, setup: q.setup, markets, from: q.from, to: q.to,
  onProgress: (p) => { const now = performance.now(); say({ stage: "count", coin: p.coin, ms: Math.round(now - last), done: p.done, of: p.of }); last = now; },
});
say({ finished: true, windows: got.windows, done: got.done, fingerprint: got.fingerprint, indexMs: Math.round(indexMs), countMs: Math.round(performance.now() - t1), indexBytes: fs.statSync(index).size });
