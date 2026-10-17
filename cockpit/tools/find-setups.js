// The Found list's finder (D134): the trader's setups (engine/killzone-setups.js) over the Kraken history, every coin.
//   node cockpit/tools/find-setups.js [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--coins BTC,SOL] [--out file.json] [--post URL] [--recent DAYS]
// Reads the history database read-only (NEXUS_KRAKEN_DB or the default place, D22). Prints a summary; --out writes the findings
// (with their outcomes, for the study and the checks; the page never shows an outcome); --post sends them to the running
// server (POST /api/lab/findings/import), the one writer of the lab data. Node only.
"use strict";
const path = require("path");
const os = require("os");
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const K = require("../engine/killzone-setups.js");

const MIN = 60000, DAY = 24 * 60 * MIN;
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"];
const HISTORY = process.env.NEXUS_KRAKEN_DB || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "kraken-history.sqlite");

function load(db, coin, tf, from, to) {
  return db.prepare("SELECT t, o, h, l, c, v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, from, to)
    .map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
}

// the candles a coin's findings read in [from, to): 5m from 20 days earlier (the 1H swing settles, the previous day stands), the
// higher timeframes further back, the minutes on demand
function candlesOf(db, coin, from, to) {
  const m1 = db.prepare("SELECT t, o, h, l, c, v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  return {
    b5: load(db, coin, "5m", from - 20 * DAY, to + 2 * DAY), b1h: load(db, coin, "1h", from - 40 * DAY, to + 2 * DAY),
    htf: { "4h": load(db, coin, "4h", from - 120 * DAY, to + 2 * DAY), "1d": load(db, coin, "1d", from - 400 * DAY, to + 2 * DAY), "1w": load(db, coin, "1w", from - 1500 * DAY, to + 2 * DAY) },
    minutes: (a, z) => m1.all(coin, a, z).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v })),
  };
}

// the New York setups (D134): the trader's killzone checklist (docs/trading-rules.md, "Step by step"; engine newYork): New York AM
// on London's high or low, New York PM on New York AM's, with the Daily and 4H bias, reversal or continuation by the close
const NY = [
  { kz: "NYAM", level: "London", name: { reversal: "New York AM London Sweep, reversal with the bias", continuation: "New York AM London Break, continuation with the bias" } },
  { kz: "NYPM", level: "NYAM", name: { reversal: "New York PM AM Sweep, reversal with the bias", continuation: "New York PM AM Break, continuation with the bias" } },
];
const NY_STUDY = "From your killzone checklist (trading rules, Step by step). The study of 4 years (2026-10-16) found no New York template that pays on its own: your review says what makes one worth taking.";
const LONDON_STUDY = "Study of 4 years (2026-10-16): the 0.5 entry with the stop past the sweep alone lost 0.24R a trade on 438 trades. Your five London trades had more than the template: your review says what.";
const fmt = (x) => +x.toPrecision(8);

// every finding of one coin in [from, to), from its candles (the test feeds a fixture, the tool the history)
function findIn(c, coin, from, to, opts = {}) {
  if (c.b5.length < 500) return []; // too little history for the swings and the sessions
  const ctx = K.context(c.b5, c.b1h, c.htf, c.minutes), boxes = K.sessionBoxes(c.b5), days = K.dayLevels(c.b5), out = [];
  for (const kz of boxes) {
    if (kz.start < from || kz.start >= to) continue;
    if (kz.key === "London") {
      const levels = K.kzLevels(kz, boxes, days, c.b5).filter((lv) => lv.key === "Asia" && lv.today);
      for (const ev of K.touches(kz, levels, c.b5)) {
        const f = K.london(ev, ctx, days, { stopRule: opts.stop });
        if (f) out.push(Object.assign(f, { coin, tf: "5m", id: `found|${coin}|${f.orderAt}|${f.side}`, study: f.setup === "London Asia Sweep, 5m CHoCH 0.5" ? LONDON_STUDY : "" }));
      }
    }
    for (const rule of NY.filter((r) => r.kz === kz.key)) {
      const levels = K.kzLevels(kz, boxes, days, c.b5).filter((lv) => lv.key === rule.level && lv.today);
      for (const ev of K.touches(kz, levels, c.b5)) {
        const p = K.newYork(ev, ctx);
        if (!p) continue;
        const lv = ev.level, said = `the ${K.NAME[lv.key]} ${lv.side} (${fmt(lv.price)})`, way = p.side === 1 ? "up" : "down", rev = p.kind === "reversal";
        const facts = [
          { t: ev.t, text: `Daily and 4H swing ${p.bias === 1 ? "up" : "down"}, the 5m swing with them` },
          { t: ev.t, text: `Price took ${said}, the first side ${K.NAME[kz.key]} took, and the candle closed ${p.closedBeyond ? "beyond it: continuation" : "back inside: reversal"}${p.backed ? ", on the previous 4H level" : ""}` },
          { t: p.breakAt + 5 * MIN, text: `5m ${p.choch ? "change of character" : "break of structure"} ${way} closed` },
          { t: p.orderAt, text: `Entry just past the 0.5 (${fmt((p.ext + p.end) / 2)}) of the leg from ${fmt(p.ext)} to ${fmt(p.end)}` },
          { t: p.orderAt, text: `Stop just past the ${rev ? "sweep's" : "pullback's"} ${p.side === 1 ? "low" : "high"} (${fmt(p.ext)}), target 1.5R` },
        ];
        out.push({ coin, tf: "5m", id: `found|${coin}|${p.orderAt}|${p.side}|${p.kind}`, side: p.side, kz: kz.key, setup: rule.name[p.kind], orderAt: p.orderAt, touchAt: ev.t, entry: p.entry, stop: p.stop, target: p.target, facts, outcome: p.outcome, study: NY_STUDY });
      }
    }
  }
  return out;
}
const findCoin = (db, coin, from, to, opts) => findIn(candlesOf(db, coin, from, to), coin, from, to, opts);

// the Found list's share of a run (D134), chosen without looking at any outcome: the findings whose order filled (a trade happened),
// the last `recent` days of every setup, and the whole run of the trader's stricter London variants (rare: the previous day's
// level stop and the 1.5R entry). The trader asked for 20 to 100 to review.
const STRICT = /PD level stop|1\.5R entry/;
function pick(all, to, recent = 60) {
  return all.filter((f) => f.outcome && f.outcome.filled && (STRICT.test(f.setup) || f.orderAt >= to - recent * DAY));
}

async function post(url, findings) {
  // the result as the Review shows a trade's (the trader asked to see won or lost, 2026-10-16); the rest of the outcome stays here
  const body = JSON.stringify({ findings: findings.map(({ outcome, ...f }) => Object.assign(f, outcome && outcome.exit ? { result: { exit: outcome.exit, R: outcome.R, at: outcome.exitAt } } : {})) });
  const r = await fetch(url.replace(/\/$/, "") + "/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json();
}

function args(argv) {
  const o = {};
  for (let k = 0; k < argv.length; k += 2) o[argv[k].replace(/^--/, "")] = argv[k + 1];
  return o;
}

if (require.main === module) {
  const a = args(process.argv.slice(2));
  const to = a.to ? Date.parse(a.to + "T00:00:00Z") : Date.now() - (Date.now() % DAY);
  const from = a.from ? Date.parse(a.from + "T00:00:00Z") : to - 365 * DAY;
  const coins = a.coins ? a.coins.split(",") : COINS;
  const db = new DatabaseSync(HISTORY, { readOnly: true });
  const all = [];
  try {
    for (const coin of coins) { const got = findCoin(db, coin, from, to, { stop: a.stop }); all.push(...got); process.stderr.write(`${coin} ${got.length}  `); }
  } finally { db.close(); }
  process.stderr.write("\n");
  const filled = all.filter((f) => f.outcome.filled && f.outcome.exit);
  const won = filled.filter((f) => f.outcome.exit === "target").length;
  console.log(JSON.stringify({ findings: all.length, filled: filled.length, won, lost: filled.length - won, R: +filled.reduce((s, f) => s + f.outcome.R, 0).toFixed(2), bySetup: all.reduce((o, f) => ((o[f.setup] = (o[f.setup] || 0) + 1), o), {}) }));
  if (a.out) fs.writeFileSync(a.out, JSON.stringify(all, null, 1));
  if (a.post) {
    const chosen = pick(all, to, a.recent ? +a.recent : 60);
    post(a.post, chosen).then((r) => console.log(`posted ${chosen.length}: ${JSON.stringify(r)}`), (e) => { console.error(e.message); process.exitCode = 1; });
  }
}

module.exports = { findCoin, findIn, candlesOf, pick, load, COINS, HISTORY, NY };
