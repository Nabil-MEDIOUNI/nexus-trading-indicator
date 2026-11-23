// A system's rule module run over spans of the Kraken history (docs/simulator.md, After graduation): the server's check of
// a rule against the trader's own trades, and the system's backtest. It only finds the trades: the server plays every one
// with the one strict player (backtest_store.outcome_from_minutes), as it plays the forward test's.
//
//   node cockpit/tools/rule-run.js <module> <spans.json> [--daily]
//     spans.json   [{ coin, from, to }]: true times in ms, each span scanned from `from` to `to`
//     --daily      also scan each span day by day and say where the two runs differ: a rule that reads a candle after the
//                  moment it decides at finds other trades when it sees less (the lookahead check)
//   prints { trades: [{ coin, ...row }], errors: [], differ: [{ coin, day, whole, daily }] }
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

function rowsOf(mod, setup, coin, c, from, to) {
  return (mod.scan({ coin, candles: c, now: to, since: from, setup }) || []).filter((f) => f && f.key != null && f.orderAt > from && f.orderAt <= to);
}

function run(modulePath, spans, daily) {
  const mod = require(path.resolve(modulePath)), setup = { key: "rule", name: "rule" };
  if (typeof mod.scan !== "function") return { trades: [], errors: ["the module has no scan function"], differ: [] };
  const db = new DatabaseSync(T.HISTORY, { readOnly: true }), trades = [], errors = [], differ = [];
  try {
    for (const { coin, from, to } of spans) {
      try {
        const whole = rowsOf(mod, setup, coin, candlesFor(db, coin, from, to), from, to);
        trades.push(...whole.map((f) => ({ coin, ...f })));
        if (!daily) continue;
        for (let a = from; a < to; a += DAY) {
          const z = Math.min(to, a + DAY);
          const day = rowsOf(mod, setup, coin, candlesFor(db, coin, a, z), a, z);
          const w = whole.filter((f) => f.orderAt > a && f.orderAt <= z);
          const key = (l) => JSON.stringify(l.map((f) => [f.key, f.side, f.orderAt, f.entry, f.stop, f.target]));
          if (key(w) !== key(day)) differ.push({ coin, day: a, whole: w.length, daily: day.length });
        }
      } catch (e) { errors.push(`${coin}: ${e.message}`); }
    }
  } finally { db.close(); }
  return { trades, errors, differ };
}

if (require.main === module) {
  const [mod, file, flag] = process.argv.slice(2);
  process.stdout.write(JSON.stringify(run(mod, JSON.parse(fs.readFileSync(file, "utf8")), flag === "--daily")));
}
module.exports = { run };
