// Every order the reader (lab/reader.js) sets on one market in the weeks given, for lab/reader_count.py. Each week starts a read of
// its own at its Monday 00:00 UTC and sees nothing after its Sunday. The history is opened read only.
//   node reader-orders.js COIN [return | the card's switches as JSON]   weeks as JSON (["2020-01-06", ...]) on stdin   -> one line an order: { coin, week, t, price, way, dir, order }
"use strict";
const T = require("../tools/history-candles.js"), R = require("./reader.js"), C = require("./card.js"), L = require("./leg.js"), W = require("./his-way.js"), F = require("./features.js"), B = require("./four-hour.js"), K = require("./character.js"), N = require("./failed.js"), D = require("./slow.js");
const { DatabaseSync } = require("node:sqlite");
const DAY = 86400000, coin = process.argv[2], also = process.argv[3], card = also && also.startsWith("{") ? JSON.parse(also) : null; // the confirmation card (lab/card.js) with its switches, the leg (lab/leg.js) with "rule": "leg", how he enters (lab/his-way.js) with "rule": "his", or a 4H break and the way back (lab/four-hour.js) with "rule": "four", "features": true says what Nexus showed at each (lab/features.js)
let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => {
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  for (const week of JSON.parse(s)) {
    const from = Date.parse(week), to = from + 7 * DAY, bars = {};
    for (const [tf, ms] of Object.entries(R.TF)) bars[tf] = T.load(db, coin, tf, from - 1000 * ms, to).filter((c) => c.time + ms <= to);
    if (bars["1d"].length < 100 || bars["15m"].length < 1200) continue; // the market is too young here
    const close = new Map(bars["15m"].map((c) => [c.time + R.TF["15m"], c.close])), steps = card ? ({ leg: L, his: W, four: B, character: K, failed: N, slow: D }[card.rule] || C).orders({ bars, from, use: card }).map((o) => ({ ...o, kind: "order" })) : R.next({ bars, from, also });
    process.stdout.write(JSON.stringify({ coin, week, read: true }) + "\n");
    const asked = card && card.features ? { 1: F.reader(bars, 1), [-1]: F.reader(bars, -1) } : null;
    for (const e of steps) if (e.kind === "order" && (!also || card || e.way === also)) process.stdout.write(JSON.stringify({ coin, week, t: e.t, price: close.get(e.t) ?? e.price, way: e.way, dir: e.dir, bias: e.bias, facts: asked ? asked[e.dir](e) : e.facts, ...(asked && { turn: { tf: e.tf, line: e.line, low: e.low, higherLow: e.higherLow } }), until: e.until, order: e.order }) + "\n");
  }
});
