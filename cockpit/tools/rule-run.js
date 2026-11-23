// A system's rule module run over spans of the Kraken history (docs/simulator.md, After graduation): the server's check of
// a rule against the trader's own trades, and the system's backtest. It only finds the trades: the server plays every one
// with the one strict player (backtest_store.outcome_from_minutes), as it plays the forward test's.
//
//   node cockpit/tools/rule-run.js <module> <spans.json> [--daily]
//     spans.json   [{ coin, from, to }]: true times in ms, each span scanned from `from` to `to`
//     --daily      the lookahead check: each trade found (60 at most a span) is found again with the history cut at its own
//                  moment, or it is said in differ (a rule that read a candle after its moment loses it)
//   prints { trades: [{ coin, ...row }], errors: [], differ: [{ coin, at, key }] }
// The history is opened read only (NEXUS_KRAKEN_DB in a test).
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const T = require("./history-candles.js");

const DAY = 86400000, MIN = 60000;

// the closed candles a span needs: its own and the warm up before it, the same lookbacks the detector uses (detect-live.js
// candlesOf) counted back from the span's start, so a span of a year loads once and its engine facts are built once
function candlesFor(db, coin, from, to) {
  const closed = (tf, back, ms) => T.load(db, coin, tf, from - back, to).filter((b) => b.time + ms <= to);
  const m1q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  return {
    b5: closed("5m", 50 * DAY, 5 * MIN), b15: closed("15m", 70 * DAY, 15 * MIN), b1h: closed("1h", 140 * DAY, 60 * MIN),
    htf: { "4h": closed("4h", 430 * DAY, 240 * MIN), "1d": closed("1d", 610 * DAY, DAY), "1w": closed("1w", 1600 * DAY, 7 * DAY) },
    minutes: (a, z) => m1q.all(coin, a, Math.min(z, to)).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c })),
  };
}

const K = require("./rule-kit.js");
// a rule sees a handle, never the candle arrays: it reads the chart through the kit only
function rowsOf(mod, setup, coin, c, from, to) {
  return (mod.scan({ coin, candles: K.handle(c), now: to, since: from, setup }) || []).filter((f) => f && f.key != null && f.orderAt > from && f.orderAt <= to);
}

function run(modulePath, spans, daily, sample = 0) {
  const mod = require(path.resolve(modulePath)), setup = { key: "rule", name: "rule" };
  if (typeof mod.scan !== "function") return { trades: [], errors: ["the module has no scan function"], differ: [] };
  const db = new DatabaseSync(T.HISTORY, { readOnly: true }), trades = [], errors = [], differ = [];
  try {
    for (const { coin, from, to } of spans) {
      try {
        const whole = rowsOf(mod, setup, coin, candlesFor(db, coin, from, to), from, to);
        trades.push(...whole.map((f) => ({ coin, ...f })));
        if (!daily && !sample) continue;
        // the cut at each trade: the history ended at the trade's own moment must give the same trade. A rule that read
        // anything after its moment loses it (a cut at each midnight only saw a peek just before midnight)
        const same = (f, g) => g.key === f.key && g.side === f.side && g.orderAt === f.orderAt && g.entry === f.entry && g.stop === f.stop && g.target === f.target;
        // the check: every trade on his days (60 at most a span), or one in `sample` of a backtest's trades
        for (const f of daily ? whole.slice(0, 60) : whole.filter((_, i) => i % sample === 0).slice(0, 20)) {
          // a fresh copy of the module for each cut: what it kept in memory from the whole run never reaches the cut
          delete require.cache[require.resolve(path.resolve(modulePath))];
          const fresh = require(path.resolve(modulePath));
          const cut = rowsOf(fresh, setup, coin, candlesFor(db, coin, from, f.orderAt), from, f.orderAt);
          if (!cut.some((g) => same(f, g))) differ.push({ coin, at: f.orderAt, key: f.key });
        }
      } catch (e) { errors.push(`${coin}: ${e.message}`); }
    }
  } finally { db.close(); }
  return { trades, errors, differ };
}

if (require.main === module) {
  const [mod, file, ...flags] = process.argv.slice(2), at = flags.indexOf("--sample");
  const spans = JSON.parse(fs.readFileSync(file, "utf8"));
  require("./rule-lock.js").lock([path.dirname(path.resolve(mod))]); // from here the rule gets nothing of node's own
  process.stdout.write(JSON.stringify(run(mod, spans, flags.includes("--daily"), at >= 0 ? Number(flags[at + 1]) : 0)));
}
module.exports = { run };
