// The count of Step 3 (LAB.md, board line 3.2): every morning of every market put in its box by the map
// (research/lab/family-map.js), on every part of the history. Read only. No outcome: a morning is read to the New York AM
// open, and the tag "both sides" (the other line later, to 23:59) is read on the Study weeks only.
//
// For each market and Berlin day it saves one row: the part of the history, the box, the side, the minute of the touch,
// the tags, the Asia range (in price and in percent of price), and how close price came to a line in each box before the
// touch, in Asia ranges (0 when it touched). The examples of Step 3 are picked from these rows by a seed.
//
// The tick of a market is read once a month, from its last 5,000 minutes before the month (the platform reads the 30 days
// before an order: the thin tag can differ on a day the tick changed inside a month).
//
//   node research/lab/count.js [--coins BTC,ETH] [--out FILE]   (default: the lab's sheets, 3-map.json)
"use strict";

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..", "..");
const { MARKETS } = require(path.join(ROOT, "cockpit/engine/markets.js"));
const { HISTORY_DB, DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const SPLIT = require(path.join(ROOT, "cockpit/tools/history-split.js"));
const SIL = require(path.join(ROOT, "cockpit/engine/silences.js"));
const { tickOf } = require(path.join(ROOT, "cockpit/tools/scout.js"));
const { classify } = require("./family-map.js");
const { clocksOf } = require("./clocks.js");
const { zoneParts } = require("./mornings.js");

const MIN = 60000, DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

// how close price came to a line in each box before the touch, in Asia ranges
function closest(bars, c, r) {
  const out = { early: null, london: null, late: null };
  if (!(r.range > 0)) return out;
  for (const b of bars) {
    if (b.time < c.asia.to || b.time >= c.nyOpen) continue;
    if (r.at != null && b.time > r.at) break;
    const box = b.time < c.london.from ? "early" : b.time < c.london.to ? "london" : "late";
    const d = Math.max(0, Math.min(r.high - b.high, b.low - r.low)) / r.range;
    if (out[box] === null || d < out[box]) out[box] = +d.toFixed(4);
  }
  return out;
}

// the silences that cross a span, from the list sorted by start. The search starts the longest silence earlier, so a
// long one that began before the span is found too
function silencesIn(list, from, to, longest) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid][0] < from - longest) lo = mid + 1; else hi = mid; }
  const out = [];
  for (let i = lo; i < list.length && list[i][0] < to; i++) if (list[i][1] > from) out.push(list[i]);
  return out;
}

function main(argv) {
  const pick = argv.includes("--coins") ? argv[argv.indexOf("--coins") + 1].split(",") : null;
  const out = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : path.join(DATA_HOME, "lab", "sheets", "3-map.json");
  const file = process.env.NEXUS_KRAKEN_DB || HISTORY_DB;
  const db = new DatabaseSync(file, { readOnly: true });
  const split = SPLIT.load();
  const say = (s) => process.stdout.write(`${new Date().toISOString().slice(11, 19)} ${s}\n`);

  // the exchange's silences, once, from BTC and ETH
  const times = (coin) => db.prepare("SELECT t FROM m1 WHERE pair=? ORDER BY t").all(coin).map((r) => r.t);
  const btc = times("BTC"), eth = times("ETH");
  const lastAll = Math.min(...MARKETS.map((m) => db.prepare("SELECT MAX(t) AS t FROM m1 WHERE pair=?").get(m.coin).t || Infinity));
  const silences = SIL.silencesOfBoth(btc, eth, btc[0], btc[btc.length - 1] + MIN).sort((a, b) => a[0] - b[0]);
  const longest = Math.max(0, ...silences.map(([a, b]) => b - a));
  say(`silences: ${silences.length}`);

  const q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const tickQ = db.prepare("SELECT o, h, l, c FROM m1 WHERE pair=? AND t<? ORDER BY t DESC LIMIT 5000");
  const firstQ = db.prepare("SELECT MIN(t) AS t FROM m1 WHERE pair=?");
  const lastDay = iso(lastAll - DAY); // the last whole Berlin day every market holds is checked again below
  const rows = [];
  for (const m of MARKETS) {
    if (pick && !pick.includes(m.coin)) continue;
    const first = firstQ.get(m.coin).t;
    if (first == null) continue;
    let date = zoneParts(first, "Europe/Berlin").date, n = 0, month = null, tick = 0;
    const started = Date.now();
    while (date <= lastDay) {
      const c = clocksOf(date);
      if (c.dayEnd > lastAll) break;
      const part = SPLIT.partOf(c.asia.to, split);
      const ym = date.slice(0, 7);
      if (ym !== month) { month = ym; tick = tickOf(tickQ.all(m.coin, c.asia.from).map((r) => ({ open: r.o, high: r.h, low: r.l, close: r.c }))); }
      const to = part === "study" ? c.dayEnd : c.nyOpen;
      const bars = q.all(m.coin, c.asia.from, to).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
      const sil = silencesIn(silences, c.asia.from, to, longest);
      const r = classify({ bars, date, tick, firstTradeAt: first, silences: sil });
      if (part !== "study" && r.tags) r.tags = r.tags.filter((x) => x !== "both sides");
      const range = r.high != null ? r.high - r.low : null;
      rows.push([m.coin, date, part, r.box, r.side ?? null, r.at ?? null, (r.tags || []).join("|"), range != null ? +range.toPrecision(8) : null, range != null && r.low > 0 ? +((range / r.low) * 100).toFixed(4) : null, r.atLondonOpen ?? null, ...(r.box === "no box" ? [null, null, null] : Object.values(closest(bars, c, r))), r.weekend ? 1 : 0, tick]);
      n++;
      date = iso(Date.parse(date + "T00:00:00Z") + DAY);
    }
    say(`${m.coin}: ${n} days in ${Math.round((Date.now() - started) / 1000)} s`);
  }
  db.close();
  const sheet = {
    sheet: "3.2 the map counted", ...require("./stamp.js").stamp(), history: file, lastDay,
    columns: ["coin", "date", "part", "box", "side", "at", "tags", "range", "rangePct", "atLondonOpen", "closestEarly", "closestLondon", "closestLate", "weekend", "tick"],
    rows,
  };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(sheet));
  say(`saved ${rows.length} mornings to ${out}`);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { closest, silencesIn };
