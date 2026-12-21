// How much warning a card's near alert gives (autolab/questioner/forming.md, change 5). Read only, like stress-forming.js:
// the one reader (tools/condition-reader.js) on the stored history, with the trader's near setting, and for each market:
//   plans     the plans it formed (a plan read again on a new day counts again: it is a new order to set)
//   market    the plans whose entry was already through the price when they formed: no warning can come before them
//   warned    the fills that had a near first, and the minutes from the near minute's close to the fill minute (median, and the
//             share at 3 minutes or more)
//   false     the near warnings whose plan never filled (called off, read again or still standing at the end)
//   missed    the fills with no near before them
// What passes is his to say (for example 8 in 10 fills warned, false under 5 in 10, a median lead of 3 minutes or more).
//
//   node cockpit/tools/lead-forming.js --card <file.json> [--days 30] [--to <ms>] [--coins BTC,ETH] [--near min:5 | atr:1]
//     --card   a reader setup (a condition), or a setups.json entry with { condition }. Without it: every condition setup
//              of the setups file (NEXUS_SETUPS_FILE or cockpit/setups/setups.json)
//     --near   the near setting to measure, else the trader's own (tools/trader-settings.js)
//   const L = require("./lead-forming.js"); L.measure(events) -> the counts above for one market's events
"use strict";
const fs = require("fs");
const R = require("./condition-reader.js");
const K = require("./rule-kit.js");
const T = require("./history-candles.js");
const TS = require("./trader-settings.js");

const MIN = 60000, DAY = 86400000;

const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// the counts for one market's reader events
function measure(events) {
  const by = new Map();
  for (const e of events) {
    if (!by.has(e.plan)) by.set(e.plan, {});
    const p = by.get(e.plan);
    if (e.kind === "forming") p.forming = e;
    else if (e.kind === "near") p.near = e;
    else if (e.kind === "entry") p.fill = e;
  }
  const leads = [];
  let plans = 0, market = 0, warned = 0, falseNear = 0, missed = 0, fills = 0;
  for (const p of by.values()) {
    if (!p.forming) continue;
    plans += 1;
    if (p.forming.atMarket) market += 1;
    if (p.fill) {
      fills += 1;
      if (p.near) { warned += 1; leads.push((p.fill.t - p.near.t) / MIN); } else missed += 1;
    } else if (p.near) falseNear += 1;
  }
  return {
    plans, market, fills, warned, false: falseNear, missed,
    leadMedian: median(leads), leadAtLeast3: leads.length ? leads.filter((x) => x >= 3).length / leads.length : null,
  };
}

// one market's candles for [from, to), warm as the scout reads them
function candlesOf(db, coin, from, to) {
  const load = (tf, back) => T.load(db, coin, tf, from - back, to);
  const ask = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  return {
    b5: load("5m", 10 * DAY), b15: load("15m", 20 * DAY), b1h: load("1h", 60 * DAY),
    htf: { "4h": load("4h", 240 * DAY), "1d": load("1d", 700 * DAY), "1w": load("1w", 1400 * DAY) },
    minutes: (a, z) => ask.all(coin, a, Math.min(z, to)),
  };
}

function market(db, coin, setup, { from, to, near }) {
  return measure(R.run(K.handle(candlesOf(db, coin, from, to), to), setup, { from, to, near }).events);
}

function cardsOf(file) {
  if (file) { const x = JSON.parse(fs.readFileSync(file, "utf8")); return [{ name: x.name || x.key || file, condition: x.condition || x }]; }
  const SETUPS = process.env.NEXUS_SETUPS_FILE || require("path").join(__dirname, "..", "setups", "setups.json");
  let list = [];
  try { list = JSON.parse(fs.readFileSync(SETUPS, "utf8")).setups || []; } catch (e) { list = []; }
  return list.filter((s) => s && s.condition).map((s) => ({ name: s.name || s.key, condition: s.condition }));
}

function nearArg(x) {
  if (!x) return TS.nearOf();
  const [k, v] = String(x).split(":");
  return R.nearSetting({ [k]: +v });
}

if (require.main === module) {
  const a = process.argv.slice(2), arg = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
  const { DatabaseSync } = require("node:sqlite");
  const days = +arg("--days", 30), to = +arg("--to", Date.now() - (Date.now() % (5 * MIN))), from = to - days * DAY;
  const coins = arg("--coins") ? arg("--coins").split(",") : T.COINS, near = nearArg(arg("--near"));
  const cards = cardsOf(arg("--card"));
  if (!cards.length) { console.log("No card to measure: give one with --card, or add a condition setup to the setups file."); process.exit(0); }
  if (!near) console.log("The near warning is off in your settings: every fill counts as missed. Give --near min:5 to measure one.");
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || T.HISTORY, { readOnly: true });
  const pct = (x) => (x == null ? "none" : `${Math.round(100 * x)} percent`);
  try {
    for (const c of cards) {
      console.log(`${c.name}, ${days} days, near ${near ? (near.min != null ? `${near.min} minutes of travel` : `${near.atr} ATR of the 5m`) : "off"}`);
      for (const coin of coins) {
        let m;
        try { m = market(db, coin, c.condition, { from, to, near }); } catch (e) { console.log(`  ${coin}: not read, ${e.message}`); continue; }
        if (!m.plans) continue;
        console.log(`  ${coin}: ${m.plans} plans, ${m.market} at market, ${m.fills} filled, ${m.warned} warned (median lead ${m.leadMedian == null ? "none" : `${Math.round(m.leadMedian * 10) / 10} minutes`}, ${pct(m.leadAtLeast3)} at 3 minutes or more), ${m.false} near with no fill, ${m.missed} fills with no near`);
      }
    }
  } finally { db.close(); }
}

module.exports = { measure, market, candlesOf };
