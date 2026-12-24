// How many of the seven markets point the way of a turn: the 4H arrow (the side of its last internal break) of each, from 4H candles closed by the
// turn's moment. The prompter's fifth idea, 24 Dec 2026. The history is opened read only.
//   node agree.js FILE OUT   the trades of lab/feature_count.py, each with facts.agree (five or more), facts.own (its own market does) and
//                            facts.known (five markets or more had an arrow then)
"use strict";
const E = require("../engine/market.js"), H4 = 14400000, COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"], NEED = 5;

// bars of the 4H, oldest first -> (t) => 1, -1, or 0 when nothing broke yet
function arrow(bars) {
  const s = E.internalStructureSeries(bars, 1);
  return (t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time + H4 <= t) lo = m + 1; else hi = m; } return lo ? s[lo - 1].state : 0; };
}
function ask(arrows, coin, t, dir) {
  const all = Object.values(arrows).map((f) => f(t));
  return { agree: all.filter((d) => d === dir).length >= NEED, own: arrows[coin](t) === dir, known: all.filter(Boolean).length >= NEED };
}
module.exports = { arrow, ask };

if (require.main === module) {
  const fs = require("node:fs"), T = require("../tools/history-candles.js"), { DatabaseSync } = require("node:sqlite"), [file, out] = process.argv.slice(2);
  const rows = fs.readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l)), end = rows.reduce((m, r) => Math.max(m, r.t), 0), db = new DatabaseSync(T.HISTORY, { readOnly: true });
  const arrows = Object.fromEntries(COINS.map((c) => [c, arrow(T.load(db, c, "4h", 0, end))]));
  fs.writeFileSync(out, rows.map((r) => JSON.stringify({ ...r, facts: { ...r.facts, ...ask(arrows, r.coin, r.t, r.dir) } })).join("\n") + "\n");
}
