// The playground's anonymous deck (research/lab/PLAYGROUND.md, part 4): the cases of one setup on the 8 markets, one a
// date, in an order drawn from a secret made once. Neither the market nor the date is ever on the page:
//
//   lab/playground/deck-<setup>.json     the server's own map, never sent: each day's market, date, its shift and scale
//   lab/sheets/pg-deck-<setup>.json      the page's sheet: each day's number and its shifted times, nothing else
//
// The shift: each day's clock is moved by whole weeks into 2008, so the address and the candles carry a date that never
// was a trading day of these markets. Whole weeks keep the weekday, the UTC days and the 4H blocks. The weeks are picked so New York and
// Berlin keep the same clock offset that day, so the sessions sit where they sat. The scale: prices divided so the price at
// the Asia open is 100 (the server applies it). A deck once made is never dealt again: its secret stays, and the run only
// says so. Read only on the history.
//
//   node research/lab/playground-deck.js [--setups london]
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const ROOT = path.join(__dirname, "..", "..");
const { DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const { rng } = require(path.join(ROOT, "cockpit/tools/paths.js"));
const { clocksOf } = require("./clocks.js");
const { zoneInstant } = require("./mornings.js");

const DAY = 86400000, WEEK = 7 * DAY;
const NAMES = { early: "Early Sweep", london: "London Sweep", late: "Late Sweep" };
// 2008: before any market of the lab traded on Kraken, so a deck day's date is plainly not a real one, and in the past, so the
// chart reads it as history (a date after today would wait on live candles). New York and Europe change clocks by today's
// rules since 2007
const YEAR = 2008;

// a zone's offset from UTC at a moment, in minutes
function offsetOf(t, zone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(t / 60000) * 60000) / 60000);
}

// the whole weeks that move a day's clock into YEAR, with New York and Berlin on the same offsets at each of its
// moments (from the day before, for the previous day's lines, to the day after)
function shiftOf(date) {
  const c = clocksOf(date), moments = [c.previousDay.from, c.asia.from, c.london.from, c.nyOpen, c.dayEnd, c.dayEnd + DAY];
  const [y, m, dd] = date.split("-").map(Number);
  const base = Math.round((Date.UTC(YEAR, m - 1, Math.min(dd, 28)) - Date.UTC(y, m - 1, Math.min(dd, 28))) / WEEK);
  for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) {
    const s = (base + d) * WEEK;
    if (moments.every((t) => offsetOf(t, "America/New_York") === offsetOf(t + s, "America/New_York") && offsetOf(t, "Europe/Berlin") === offsetOf(t + s, "Europe/Berlin"))) return s;
  }
  throw new Error(`${date}: no shift keeps the clocks`);
}

function deal(setup) {
  const dir = path.join(DATA_HOME, "lab", "playground");
  const mapFile = path.join(dir, `deck-${setup}.json`), sheetFile = path.join(DATA_HOME, "lab", "sheets", `pg-deck-${setup}.json`);
  if (fs.existsSync(mapFile)) return `${setup}: dealt already on ${JSON.parse(fs.readFileSync(mapFile, "utf8")).made}, kept`;
  const data = JSON.parse(fs.readFileSync(path.join(dir, `${setup}.json`), "utf8"));
  // one case a date: the first market of the 8 in a shuffled order of the secret, so no date shows twice
  const secret = crypto.randomBytes(16).toString("hex");
  const r = rng(parseInt(secret.slice(0, 8), 16));
  const byDate = new Map();
  for (const c of data.cases) { if (!byDate.has(c.date)) byDate.set(c.date, []); byDate.get(c.date).push(c); }
  const days = [...byDate.values()].map((list) => list[Math.floor(r() * list.length)]);
  for (let i = days.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [days[i], days[j]] = [days[j], days[i]]; }
  const map = [], examples = [];
  days.forEach((c, i) => {
    const n = i + 1, k = clocksOf(c.date), shift = shiftOf(c.date);
    map.push({ n, id: c.id, coin: c.coin, date: c.date, shift });
    examples.push({ n, id: `d${n}`, setupName: NAMES[setup], asiaFrom: k.asia.from + shift, dayStart: zoneInstant(c.date, 0, 0, "Europe/Berlin") + shift, dayEnd: k.dayEnd + shift });
  });
  fs.mkdirSync(path.dirname(sheetFile), { recursive: true });
  const made = new Date().toISOString();
  fs.writeFileSync(mapFile, JSON.stringify({ setup, made, secret, days: map }));
  fs.writeFileSync(sheetFile, JSON.stringify({ name: `pg-deck-${setup}`, setup, setupName: NAMES[setup], made, question: "Your reading and your trade, on a day with no market and no date", examples }));
  return `${setup}: ${examples.length} days dealt`;
}

if (require.main === module) {
  const argv = process.argv.slice(2), i = argv.indexOf("--setups");
  for (const s of i >= 0 ? argv[i + 1].split(",") : ["early", "london", "late"]) process.stdout.write(deal(s) + "\n");
}

module.exports = { shiftOf, offsetOf };
