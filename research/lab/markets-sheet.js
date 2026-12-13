// The lab sheet of the markets (LAB.md Step 2, the markets): how whole each market's 1m chart is in the hours the family
// reads. Read only, and no outcome: only which minutes exist and whether a minute moved.
//
//   the window   each day from 00:00 to 14:30 UTC: the Asia session, London and the hours to the New York AM open, in
//                summer and in winter
//   the weeks    the recent Study weeks (from 1 November 2021 to the blind year), and only those a market held whole
//   per market   filled: the share of the window's minutes with a candle
//                flat: the share of those candles with one price (open, high, low and close the same), a sign of thin trade
//                holed days: the share of days with 15 minutes or more in a row with no candle, beside BTC's own share
//                (the exchange's silences hit every market)
//                the longest run with no candle in the window
//
//   node research/lab/markets-sheet.js [--from YYYY-MM-DD] [--out FILE]   (--from: a later start than the recent years)
"use strict";

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..", "..");
const { MARKETS, isFutures } = require(path.join(ROOT, "cockpit/engine/markets.js"));
const { HISTORY_DB } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const { RECENT_FROM } = require("./guard.js");

const MIN = 60000, DAY = 86400000, WEEK = 7 * DAY;
const WIN = 870; // 00:00 to 14:30 UTC, in minutes
const HOLE = 15;

function measure(rows, weeks) {
  const days = new Map();
  for (const w of weeks) for (let d = 0; d < 7; d++) days.set(w + d * DAY, new Uint8Array(WIN));
  let flat = 0, filled = 0;
  for (const r of rows) {
    const day = r.t - (r.t % DAY), m = (r.t - day) / MIN;
    const seen = days.get(day);
    if (!seen || m >= WIN) continue;
    seen[m] = 1; filled++;
    if (r.o === r.h && r.h === r.l && r.l === r.c) flat++;
  }
  let holed = 0, longest = 0;
  for (const seen of days.values()) {
    let run = 0, worst = 0;
    for (let i = 0; i < WIN; i++) { run = seen[i] ? 0 : run + 1; if (run > worst) worst = run; }
    if (worst >= HOLE) holed++;
    if (worst > longest) longest = worst;
  }
  const n = days.size;
  return { days: n, filled: n ? +(filled / (n * WIN)).toFixed(4) : null, flat: filled ? +(flat / filled).toFixed(4) : null, holedDays: n ? +(holed / n).toFixed(4) : null, longestRun: longest };
}

function main(argv) {
  const out = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : null;
  const file = process.env.NEXUS_KRAKEN_DB || HISTORY_DB;
  const db = new DatabaseSync(file, { readOnly: true });
  const split = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/simulator/split.json"), "utf8"));
  const examFrom = Date.parse(split.exam.from + "T00:00:00Z");
  const since = argv.includes("--from") ? Date.parse(argv[argv.indexOf("--from") + 1] + "T00:00:00Z") : RECENT_FROM;
  const study = split.weeks.study.map((w) => Date.parse(w + "T00:00:00Z")).filter((t) => t >= since && t + WEEK <= examFrom);
  const first = db.prepare("SELECT MIN(t) AS t FROM m1 WHERE pair=?");
  const rowsOf = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<?");

  const markets = [];
  for (const m of MARKETS) {
    const f = first.get(m.coin).t;
    const weeks = study.filter((w) => f != null && w >= f);
    const rows = weeks.length ? rowsOf.all(m.coin, weeks[0], weeks[weeks.length - 1] + WEEK) : [];
    markets.push({ coin: m.coin, kind: isFutures(m.coin) ? "futures" : "spot", weeks: weeks.length, ...measure(rows, weeks) });
    process.stderr.write(`${m.coin} `);
  }
  process.stderr.write("\n");
  markets.sort((a, b) => (b.filled ?? -1) - (a.filled ?? -1));
  const sheet = {
    sheet: "2.2 the markets", ...require("./stamp.js").stamp(), history: file,
    window: "00:00 to 14:30 UTC each day", weeks: `${study.length} recent Study weeks, from ${new Date(study[0]).toISOString().slice(0, 10)} to ${new Date(study[study.length - 1] + WEEK - DAY).toISOString().slice(0, 10)}`,
    hole: `${HOLE} minutes or more in a row with no candle`, markets,
  };
  if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(sheet, null, 1)); }
  process.stdout.write(JSON.stringify(sheet, null, 1) + "\n");
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { measure };
