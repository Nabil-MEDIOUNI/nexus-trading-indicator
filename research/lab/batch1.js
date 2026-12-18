// Blind batch 1 of a setup (LAB.md Step 5, board line 5.1): 40 windows of the setup for the trader to trade blind on the
// Cockpit's chart (the lab's panel, cockpit/web/lab-view.js), saying why before each result. His trades teach the rules.
//
// The days come from the practice half of the Study weeks only (research/lab/halves.js): the facts half was read by the
// outcome sheets of Step 4, so a day of it would be a day whose outcome is already counted. Never a Check week, never the
// blind year. Never a day the trader saw already: his own mornings of Step 2 and the 24 examples of Step 3.
//
// Picked by a seed from the map's rows (3-map.json), before any of them is looked at. A clean case of the setup (no tag),
// every window from a different market and a different date, the years taken in turn so every year of the history has
// its share. Nothing about what came after the touch is read here.
//
// The card's version 2 (18 December 2026, FAMILY-CARD.md): only the four whole markets, BTC, ETH, SOL and XRP, and only on
// a day whose chart was whole in the month before it: 90 in 100 of its minutes from 00:00 to 14:30 UTC had a candle in the
// 30 days before. Known before the morning, so it reads nothing of the day itself.
//
// The panel shows the day from 00:00 to 23:59 Berlin time and opens the replay at the Asia open. It names the setup and
// never the line, the side or the time of the touch: those he finds on the chart, as live.
//
//   node research/lab/batch1.js [--setup london] [--seed N] [--n 40] [--count FILE] [--out FILE]
"use strict";

const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const { DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const { rng } = require(path.join(ROOT, "cockpit/tools/paths.js"));
const { clocksOf, berlin } = require("./clocks.js");
const { zoneInstant } = require("./mornings.js");
const { halfOf } = require("./halves.js");

const MIN = 60000;
const NAMES = { london: "London Sweep", early: "Early Sweep", late: "Late Sweep" };
const BATCH_MARKETS = ["BTC", "ETH", "SOL", "XRP"]; // the card's version 2, the trader's word of 18 December 2026
const WHOLE = { days: 30, share: 0.9, windowMs: 870 * MIN }; // 00:00 to 14:30 UTC, as the markets sheet of Step 2 reads
const SEEN = new Set(["BTC 2026-12-10", "BTC 2026-12-11", "BTC 2026-11-24"]); // the trader's own mornings of Step 2

// rows: the map's rows as objects. seen: "COIN DATE" and dates to leave out. Pure, the same answer for the same seed
// markets: the markets that may be dealt (null: every one). whole(coin, date): the chart was whole the month before
function pick(rows, { setup, n, seed, seen = new Set(), seenDates = new Set(), half = halfOf, markets = null, whole = () => true }) {
  const pool = rows.filter((r) => r.part === "study" && r.box === setup && !r.tags && r.range > 0 && (!markets || markets.includes(r.coin)) && !seen.has(`${r.coin} ${r.date}`) && !seenDates.has(r.date) && half(r.date) === "practice" && whole(r.coin, r.date));
  const r = rng(seed);
  const shuffled = pool.slice();
  for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
  const byYear = new Map();
  for (const x of shuffled) { const y = x.date.slice(0, 4); if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(x); }
  const years = [...byYear.keys()].sort();
  // the years in turn: the turn goes on from where it stopped, also when every market was used once and may come again
  const coins = new Set(), dates = new Set(), got = [];
  let y = 0, idle = 0;
  while (got.length < n && years.length) {
    const list = byYear.get(years[y % years.length]), k = list.findIndex((x) => !coins.has(x.coin) && !dates.has(x.date));
    y++;
    if (k >= 0) { const x = list.splice(k, 1)[0]; coins.add(x.coin); dates.add(x.date); got.push(x); idle = 0; continue; }
    if (++idle < years.length) continue;
    if (!coins.size) break;
    coins.clear(); idle = 0; // every market was used once: a market may come again, never on a date already dealt
  }
  if (got.length < n) throw new Error(`${NAMES[setup]}: only ${got.length} of ${n} practice days`);
  return got.sort((a, b) => a.date.localeCompare(b.date) || a.coin.localeCompare(b.coin));
}

// minutesByDay: Map(UTC day number -> minutes with a candle from 00:00 to 14:30 UTC). True when the 30 days before the
// date held 90 in 100 of their window's minutes
function wholeBefore(minutesByDay, date) {
  const d = Date.parse(`${date}T00:00:00Z`) / 86400000;
  let got = 0;
  for (let k = d - WHOLE.days; k < d; k++) got += minutesByDay.get(k) || 0;
  return got >= WHOLE.share * WHOLE.days * (WHOLE.windowMs / MIN);
}

function minutesOf(db, coin) {
  const rows = db.prepare("SELECT t/86400000 AS d, COUNT(*) AS n FROM m1 WHERE pair=? AND (t % 86400000) < ? GROUP BY d").all(coin, WHOLE.windowMs);
  return new Map(rows.map((r) => [Number(r.d), Number(r.n)]));
}

function windowOf(x) {
  const c = clocksOf(x.date);
  return {
    coin: x.coin, date: x.date, tick: x.tick,
    dayStart: zoneInstant(x.date, 0, 0, "Europe/Berlin"), dayEnd: c.dayEnd,
    asiaFrom: c.asia.from, asiaFromBerlin: berlin(c.asia.from),
    // kept for the lab's reading after he answered, never shown on the panel
    touchAt: x.at, side: x.side,
  };
}

function main(argv) {
  const arg = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
  const setup = arg("--setup", "london"), n = Number(arg("--n", 40)), seed = Number(arg("--seed", 20261214));
  const markets = argv.includes("--every-market") ? null : arg("--markets", BATCH_MARKETS.join(",")).split(",");
  if (!NAMES[setup]) throw new Error(`no setup ${setup}`);
  const sheets = path.join(DATA_HOME, "lab", "sheets");
  const count = JSON.parse(fs.readFileSync(arg("--count", path.join(sheets, "3-map.json")), "utf8"));
  const out = arg("--out", path.join(sheets, `5.1-batch1-${setup}.json`));
  if (fs.existsSync(out) && !argv.includes("--again")) throw new Error(`${out} is dealt already. Its days stay as they are`);
  const rows = count.rows.map((r) => Object.fromEntries(count.columns.map((k, i) => [k, r[i]])));
  const ex = path.join(sheets, "3.1-examples.json");
  const examples = fs.existsSync(ex) ? JSON.parse(fs.readFileSync(ex, "utf8")).examples : [];
  const seen = new Set([...SEEN, ...examples.map((e) => `${e.coin} ${e.date}`)]);
  const seenDates = new Set(examples.map((e) => e.date));
  // a batch dealt before and moved aside (its days may have been opened): never dealt again
  for (const f of fs.readdirSync(sheets).filter((x) => x.startsWith(`5.1-batch1-${setup}.`) && x.endsWith(".json") && x !== path.basename(out))) {
    for (const e of JSON.parse(fs.readFileSync(path.join(sheets, f), "utf8")).examples || []) seen.add(`${e.coin} ${e.date}`);
  }
  let whole = () => true;
  if (markets) {
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || require(path.join(ROOT, "cockpit/tools/data-home.js")).HISTORY_DB, { readOnly: true });
    const byCoin = new Map(markets.map((c) => [c, minutesOf(db, c)]));
    whole = (coin, date) => wholeBefore(byCoin.get(coin), date);
  }
  const got = pick(rows, { setup, n, seed, seen, seenDates, markets, whole });
  const examplesOut = got.map((x, i) => ({ id: `${setup}-b1-${i + 1}`, n: i + 1, setup, setupName: NAMES[setup], ...windowOf(x) }));
  const sheet = { sheet: `5.1 blind batch 1, ${NAMES[setup]}`, ...require("./stamp.js").stamp(), seed, from: "3-map.json", half: "practice", card: markets ? 2 : 1, markets: markets || "every market", whole: markets ? "90 in 100 of the minutes from 00:00 to 14:30 UTC had a candle in the 30 days before" : null, question: "Your trade on this day, as you would take it live", examples: examplesOut };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(`${out}.tmp`, JSON.stringify(sheet, null, 1));
  fs.renameSync(`${out}.tmp`, out);
  const years = {};
  for (const e of examplesOut) years[e.date.slice(0, 4)] = (years[e.date.slice(0, 4)] || 0) + 1;
  process.stdout.write(`${NAMES[setup]}: ${examplesOut.length} practice days, ${new Set(examplesOut.map((e) => e.coin)).size} markets, by year ${JSON.stringify(years)}\n${out}\n`);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { pick, windowOf, wholeBefore, BATCH_MARKETS, WHOLE };
