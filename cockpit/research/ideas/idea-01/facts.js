// The facts of a trade relative to its side (phase 3, the funnel plan, ledger.md): the structure on every timeframe with
// or against the trade, BTC's structure, the other coins' 5m triggers of the same day before this one (the market's
// direction), the room to the target. Shared by the comparison of the drawn and undrawn days and by the cards of every
// path.
//
// Run: node cockpit/research/ideas/idea-01/facts.js <setup> <set> [from day] [to day]
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const lines = (f) => fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const rel = (v, side) => (v === "up" || v === 1 ? (side === 1 ? "with" : "against") : v === "down" || v === -1 ? (side === -1 ? "with" : "against") : "none");

// the facts of one trade: t is a play3 row, c its case, trig the 5m triggers of every coin that day (closeAt, side)
function factsOf(t, c, trig) {
  const s = t.side, before = trig.filter((x) => x.coin !== t.coin && x.closeAt < t.orderAt);
  return {
    d: rel(c.week.d_swing, s), h4: rel(c.dayBefore.h4_swing, s), h1: rel(c.night.h1_swing, s), h1i: rel(c.night.h1_internal, s),
    m15: rel(c.sweep.m15_swing, s), m15i: rel(c.sweep.m15_internal, s),
    btcD: rel(c.london.btc_swing_d, s), btcH4: rel(c.london.btc_swing_h4, s), btcH1: rel(c.london.btc_swing_h1, s),
    othersSame: before.filter((x) => x.side === s).length, othersOpposite: before.filter((x) => x.side !== s).length,
    coinsAtSide: c.london.same_side_by_now, minutesIn: c.london.minutes_in, path: c.london.path_to_touch,
  };
}

function load(set) {
  const dir = C.dataRoot(set), cases = new Map();
  for (const coin of C.COINS) { const f = path.join(dir, `cases-${coin}.jsonl`); if (fs.existsSync(f)) for (const c of lines(f)) cases.set(`${coin}|${c.day}`, c); }
  const trig = new Map();
  for (const p of lines(path.join(dir, "paths.jsonl"))) if (p.path === "5m") { const k = p.day; (trig.get(k) || trig.set(k, []).get(k)).push({ coin: p.coin, closeAt: p.closeAt, side: p.side }); }
  return { cases, trig };
}

function main() {
  const [setup, set, from, to] = process.argv.slice(2);
  const { cases, trig } = load(set);
  const store = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/lab/trades.json"), "utf8"));
  const drawn = new Set((Array.isArray(store) ? store : Object.values(store.trades || store)).filter((x) => x.locked && !x.deletedAt).map((x) => `${x.coin}|${C.berlinDay(x.entryTime)}`));
  const rows = lines(path.join(C.dataRoot(set), `play3-${setup}.jsonl`)).filter((t) => (t.exit === "target" || t.exit === "stop") && (!from || (t.day >= from && t.day <= to)));
  console.log("drawn | coin day side result | D 4H 1H(swing/internal) 15m(swing/internal) | BTC D/4H/1H | other coins' 5m triggers before: same side / opposite | coins at the side | minutes in");
  for (const t of rows.sort((a, b) => a.orderAt - b.orderAt)) {
    const f = factsOf(t, cases.get(`${t.coin}|${t.day}`), trig.get(t.day) || []);
    console.log(`${drawn.has(`${t.coin}|${t.day}`) ? "DRAWN  " : "undrawn"} | ${t.coin} ${t.day} ${t.side === 1 ? "long" : "short"} ${t.exit} | ${f.d} ${f.h4} ${f.h1}/${f.h1i} ${f.m15}/${f.m15i} | ${f.btcD}/${f.btcH4}/${f.btcH1} | ${f.othersSame}/${f.othersOpposite} | ${f.coinsAtSide} | ${f.minutesIn}`);
  }
}

module.exports = { factsOf, load, rel };
if (require.main === module) main();
