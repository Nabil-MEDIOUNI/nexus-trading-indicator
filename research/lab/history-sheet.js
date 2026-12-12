// The lab sheet (LAB.md Step 1, board line 1.2): the stored history and the split, printed. Read only, and no outcome:
// only which minutes exist.
//
//   the markets      each market of engine/markets.js: its first and last stored minute, Berlin time
//   the last day     the last Berlin day every market holds whole
//   the silences     the exchange's silences (engine/silences.js, BTC and ETH), by year, and the longest
//   the pauses       for each market, the stretches of 15 minutes or more of the week with no candle in any of the
//                    weeks read: a market that stops each night or each weekend. Spot coins that are only quiet do not
//                    show, because some week trades in those minutes
//   the split        docs/simulator/split.json: Study and Check weeks, recent and older, the blind year, the newest days
//
//   node research/lab/history-sheet.js [--out FILE] [--weeks N]
"use strict";

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..", "..");
const { MARKETS, isFutures } = require(path.join(ROOT, "cockpit/engine/markets.js"));
const SIL = require(path.join(ROOT, "cockpit/engine/silences.js"));
const { HISTORY_DB } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const { zoneParts } = require("./mornings.js");
const { RECENT_FROM } = require("./guard.js");

const MIN = 60000, DAY = 86400000, WEEK = 7 * DAY;
const berlin = (t) => { const p = zoneParts(t, "Europe/Berlin"); return `${p.date} ${String(p.h).padStart(2, "0")}:${String(p.m).padStart(2, "0")}`; };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// a minute of the week (from Monday 00:00 UTC) as a Berlin clock time, in winter (UTC plus 1): the weeks read are winter weeks
const weekClock = (m) => { const x = (m + 60) % (7 * 1440); return `${DAYS[Math.floor(x / 1440)]} ${String(Math.floor((x % 1440) / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };

function main(argv) {
  const out = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : null;
  const nWeeks = argv.includes("--weeks") ? Number(argv[argv.indexOf("--weeks") + 1]) : 5;
  const file = process.env.NEXUS_KRAKEN_DB || HISTORY_DB;
  const db = new DatabaseSync(file, { readOnly: true });
  const first = db.prepare("SELECT MIN(t) AS t FROM m1 WHERE pair=?"), last = db.prepare("SELECT MAX(t) AS t FROM m1 WHERE pair=?");

  // ---- the markets
  const markets = MARKETS.map((m) => {
    const a = first.get(m.coin).t, b = last.get(m.coin).t;
    return { coin: m.coin, kind: isFutures(m.coin) ? "futures" : "spot", first: a && berlin(a), last: b && berlin(b), firstT: a, lastT: b };
  });
  const lastAll = Math.min(...markets.map((m) => m.lastT));
  const p = zoneParts(lastAll + MIN, "Europe/Berlin");
  const lastWholeDay = p.h === 0 && p.m === 0 ? p.date : new Date(Date.parse(p.date + "T00:00:00Z") - DAY).toISOString().slice(0, 10);

  // ---- the silences of the exchange, from BTC and ETH
  const times = (coin) => db.prepare("SELECT t FROM m1 WHERE pair=? ORDER BY t").all(coin).map((r) => r.t);
  const btc = times("BTC"), eth = times("ETH");
  const from = btc[0], to = btc[btc.length - 1] + MIN;
  const sil = SIL.silencesOfBoth(btc, eth, from, to);
  const byYear = {};
  for (const [a, b] of sil) { const y = new Date(a).getUTCFullYear(); byYear[y] = byYear[y] || { count: 0, hours: 0 }; byYear[y].count++; byYear[y].hours += (b - a) / 3600000; }
  for (const y in byYear) byYear[y].hours = +byYear[y].hours.toFixed(1);
  const longest = [...sil].sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])).slice(0, 5).map(([a, b]) => ({ from: berlin(a), to: berlin(b), hours: +((b - a) / 3600000).toFixed(1) }));
  const recent = sil.filter(([a]) => a >= Date.now() - 365 * DAY).map(([a, b]) => ({ from: berlin(a), to: berlin(b), minutes: (b - a) / MIN }));

  // ---- the pauses: the last whole UTC weeks before the newest stored minute
  const thisMonday = (() => { const d = new Date(lastAll - (lastAll % DAY)); return d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY; })();
  const wFrom = thisMonday - nWeeks * WEEK, wTo = thisMonday;
  const pauses = [];
  for (const m of markets) {
    const seen = new Uint8Array(7 * 1440);
    const rows = db.prepare("SELECT t FROM m1 WHERE pair=? AND t>=? AND t<?").all(m.coin, wFrom, wTo);
    for (const r of rows) seen[Math.floor(((r.t - wFrom) % WEEK) / MIN)] = 1;
    const spans = [];
    for (let i = 0; i < seen.length; ) {
      if (seen[i]) { i++; continue; }
      let j = i; while (j < seen.length && !seen[j]) j++;
      if (j - i >= 15) spans.push({ from: weekClock(i), to: weekClock(j), minutes: j - i });
      i = j;
    }
    if (spans.length || m.kind === "futures") pauses.push({ coin: m.coin, kind: m.kind, minutesStored: rows.length, spans });
  }

  // ---- the split
  const split = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/simulator/split.json"), "utf8"));
  const recentW = (list) => list.filter((w) => Date.parse(w + "T00:00:00Z") >= RECENT_FROM).length;
  const sheetSplit = {
    seed: split.seed, from: split.from,
    study: { weeks: split.weeks.study.length, recent: recentW(split.weeks.study), older: split.weeks.study.length - recentW(split.weeks.study), read: "all of them, the recent years also shown apart" },
    check: { weeks: split.weeks.check.length, recent: recentW(split.weeks.check), older: split.weeks.check.length - recentW(split.weeks.check), read: "the recent ones only, by code, three visits a setup. The older ones stay closed" },
    blindYear: { from: split.exam.from, to: new Date(Date.parse(split.exam.to + "T00:00:00Z") - DAY).toISOString().slice(0, 10), read: "once, by the exam" },
    noPart: { from: split.exam.to, to: split.buildDay },
    newestDays: { from: split.forwardFrom, read: "closed until the exam is read" },
    recentYearsFrom: new Date(RECENT_FROM).toISOString().slice(0, 10),
  };

  const sheet = {
    sheet: "1.2 the history and the split", ...require("./stamp.js").stamp(), history: file,
    span: { first: berlin(Math.min(...markets.map((m) => m.firstT))), last: berlin(Math.max(...markets.map((m) => m.lastT))), lastWholeDay, markets: markets.length, spot: markets.filter((m) => m.kind === "spot").length, futures: markets.filter((m) => m.kind === "futures").length },
    youngMarkets: { since2021_11: markets.filter((m) => m.firstT >= RECENT_FROM).length, before: markets.filter((m) => m.firstT < RECENT_FROM).length },
    markets: markets.map(({ firstT, lastT, ...m }) => m),
    silences: { rule: "15 minutes or more with no BTC candle, or 3 or more with neither BTC nor ETH (engine/silences.js)", count: sil.length, byYear, longest, lastYear: recent },
    pauses: { weeks: `${berlin(wFrom)} to ${berlin(wTo)}, ${nWeeks} whole UTC weeks`, markets: pauses },
    split: sheetSplit,
  };
  if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(sheet, null, 1)); }
  process.stdout.write(JSON.stringify(sheet, null, 1) + "\n");
}

if (require.main === module) main(process.argv.slice(2));
