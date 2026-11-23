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

const H = require("./rule-host.js");
const setup = { key: "rule", name: "rule" };
const same = (f, g) => g.key === f.key && g.side === f.side && g.orderAt === f.orderAt && g.entry === f.entry && g.stop === f.stop && g.target === f.target;

// the rule never runs in this process: it holds the history. Each run is the rule's own fenced process (tools/rule-host.js),
// and the whole run and every cut are separate processes, compared here, where the rule cannot reach (a review, 2026-11-23)
function run(modulePath, spans, daily, sample = 0) {
  const mod = path.resolve(modulePath), minutes = H.readsMinutes(mod);
  const db = new DatabaseSync(T.HISTORY, { readOnly: true }), trades = [], errors = [], differ = [];
  // the jobs of one process, on the span's candles cut at each job's end: a rule error is the span's error
  const inOne = (coin, shared, jobs) => {
    const got = H.run(mod, setup, jobs.map(([from, to]) => ({ coin, from, to })), 600000, shared);
    if (got.error) throw new Error(got.error);
    const bad = got.results.find((r) => r.error);
    if (bad) throw new Error(bad.error);
    return got.results.map((r) => r.rows);
  };
  try {
    for (const { coin, from, to } of spans) {
      try {
        const shared = H.pack(candlesFor(db, coin, from, to), minutes ? from - 2 * DAY : NaN, to);
        const [whole] = inOne(coin, shared, [[from, to]]);
        trades.push(...whole.map((f) => ({ ...f, coin })));
        if (!daily && !sample) continue;
        // the cut at each trade: the history ended at the trade's own moment must give the same trade. A rule that read
        // anything after its moment loses it. Every trade on his days (60 at most a span), or a few of a backtest's. The
        // whole run is a process of its own, and the cuts share one, earliest first: nothing of a later candle reaches a cut
        const checked = (daily ? whole.slice(0, 60) : whole.filter((_, i) => i % sample === 0).slice(0, 5)).sort((a, b) => a.orderAt - b.orderAt);
        const cuts = checked.length ? inOne(coin, shared, checked.map((f) => [from, f.orderAt])) : [];
        // both ways: the cut at T holds exactly the whole run's trades up to T, none missing and none more
        checked.forEach((f, i) => {
          const upTo = whole.filter((g) => g.orderAt <= f.orderAt);
          if (cuts[i].length !== upTo.length || !upTo.every((g) => cuts[i].some((h) => same(g, h)))) differ.push({ coin, at: f.orderAt, key: f.key });
        });
      } catch (e) { errors.push(`${coin}: ${e.message}`); }
    }
  } finally { db.close(); }
  return { trades, errors, differ };
}

if (require.main === module) {
  const [mod, file, ...flags] = process.argv.slice(2), at = flags.indexOf("--sample");
  process.stdout.write(JSON.stringify(run(mod, JSON.parse(fs.readFileSync(file, "utf8")), flags.includes("--daily"), at >= 0 ? Number(flags[at + 1]) : 0)));
}
module.exports = { run };
