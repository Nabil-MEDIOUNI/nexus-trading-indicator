// The pace of a backtest (LAB.md Step 1, board line 1.9): one market, one year, on this laptop. Every long run is sized
// from it. Two timings, because a backtest reads outcomes and the lab reads no outcome before its step:
//
//   the reader on real candles   the one reader (tools/condition-reader.js, through tools/condition-cli.js count) walks
//                                every 5m close of BTC over one year of the stored history. A count reads no outcome,
//                                and counts may be read on every part (condition-cli.js)
//   the whole backtest on a world  tools/scout.js market(): the reader, the strict player and 20 sets of random moments,
//                                on one invented market of one year (the small world of test-world/markets.js)
//
// The setup is the repo's own test setup (tests/scout.test.js), not an idea of the trader: only its time is kept.
//
//   node research/lab/pace.js --world FILE --history SHEET-1.2 [--out FILE]
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..", "..");
const S = require(path.join(ROOT, "cockpit/tools/scout.js"));

const SWEPT = { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } };
const SETUP = {
  side: "long", bind: { windows: ["London", "Out1"], weekdays: [1, 2, 3, 4, 5] },
  steps: [
    { checks: [{ ref: { fact: "session" }, is: "London" }, { ref: SWEPT, exists: true }], keep: { swept: SWEPT } },
    { checks: [{ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "high" } }, exists: true }], wait: 60 },
  ],
  entry: { ref: { kept: "swept", field: "price" }, pct: 0.25 }, stop: { ref: { kept: "swept", field: "price" }, pct: -0.1 },
  target: { r: 0.5 }, cancel: [],
};

function main(argv) {
  const world = argv[argv.indexOf("--world") + 1];
  const out = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : null;
  const from = Date.UTC(2024, 10, 1), to = Date.UTC(2025, 10, 1);

  let t0 = Date.now();
  const answer = execFileSync(process.execPath, [path.join(ROOT, "cockpit/tools/condition-cli.js")], { input: JSON.stringify({ do: "count", setup: SETUP, markets: ["BTC"], from, to }), maxBuffer: 1 << 26 });
  const reader = { what: "the one reader, BTC, 2024-11-01 to 2025-10-31, every 5m close, no outcome", seconds: +((Date.now() - t0) / 1000).toFixed(1), days: JSON.parse(answer).markets.BTC.days };

  const db = new DatabaseSync(world, { readOnly: true });
  const coin = db.prepare("SELECT DISTINCT pair FROM m1 LIMIT 1").get().pair;
  const span = db.prepare("SELECT MIN(t) AS a, MAX(t) AS b FROM m1 WHERE pair=?").get(coin);
  t0 = Date.now();
  const got = S.market(db, coin, SETUP, { from: span.a, to: span.b + 60000, sets: 20, seed: 1 });
  const scout = { what: `the whole backtest (reader, strict player, 20 random sets), invented market ${coin}, one year`, seconds: +((Date.now() - t0) / 1000).toFixed(1), trades: got.trades.length, days: got.days };
  db.close();

  // the size of a long run: a run reads its span whole and keeps the weeks of its part, so it costs the years it spans.
  // The years each market holds come from the history sheet (1.2)
  const perMarketYear = Math.max(reader.seconds, scout.seconds);
  const hist = JSON.parse(fs.readFileSync(argv[argv.indexOf("--history") + 1], "utf8"));
  const end = Date.UTC(2025, 9, 27), recentFrom = Date.UTC(2021, 10, 1), YEAR = 365.25 * 86400000;
  const years = (since) => hist.markets.reduce((s, m) => s + Math.max(0, (end - Math.max(since, Date.parse(m.first.slice(0, 10) + "T00:00:00Z"))) / YEAR), 0);
  const sheet = {
    sheet: "1.9 the pace of a backtest", ...require("./stamp.js").stamp(), reader, scout,
    estimate: {
      perMarketYearPerSide: perMarketYear,
      marketYears: { recent: +years(recentFrom).toFixed(1), whole: +years(0).toFixed(1) },
      recentMinutes: Math.round((perMarketYear * years(recentFrom)) / 60),
      wholeMinutes: Math.round((perMarketYear * years(0)) / 60),
      says: "one side, one core. Two sides double it. Split over the cores, it shrinks by about their number",
    },
  };
  if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(sheet, null, 1)); }
  process.stdout.write(JSON.stringify(sheet, null, 1) + "\n");
}

if (require.main === module) main(process.argv.slice(2));
