// A probe (the trader's question of 17 December 2026): when does price move fastest, by Berlin half hour? Read only, and no
// outcome of any setup: only how big each 5m candle was. The facts half of the recent Study days, never a Check week.
//
//   per day     each 5m candle's size (high minus low), averaged in each Berlin half hour, then divided by that day's own
//               average 5m candle, so a wild week and a quiet week count the same. 1.0 is an ordinary half hour of that day.
//   per slot    the middle of those ratios over the days, and the share of days the half hour was above the day's average
//   days        whole days only (280 of 288 five minute candles or more), weekdays and weekends apart
//
//   node research/lab/probes/speed-by-hour.js [COIN ...]     (default BTC ETH SOL XRP)
"use strict";

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..", "..", "..");
const { HISTORY_DB } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const { RECENT_FROM } = require("../guard.js");
const { halfOf } = require("../halves.js");
const { zoneParts } = require("../mornings.js");

const MIN = 60000, HOUR = 3600000, WEEK = 7 * 86400000;
const coins = process.argv.slice(2).length ? process.argv.slice(2) : ["BTC", "ETH", "SOL", "XRP"];
const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || HISTORY_DB, { readOnly: true });
const split = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/simulator/split.json"), "utf8"));
const examFrom = Date.parse(split.exam.from + "T00:00:00Z");
const weeks = split.weeks.study.map((w) => Date.parse(w + "T00:00:00Z")).filter((t) => t >= RECENT_FROM && t + WEEK <= examFrom);
const rowsOf = db.prepare("SELECT t, h, l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");

// Berlin date and minute of the day, the offset kept per UTC hour
const offs = new Map();
function berlinOf(t) {
  const hr = t - (t % HOUR);
  let o = offs.get(hr);
  if (!o) { const p = zoneParts(hr, "Europe/Berlin"); o = { date: p.date, min: p.h * 60 + p.m }; offs.set(hr, o); }
  return { date: o.date, min: o.min + (t - hr) / MIN };
}
const halves = new Map();
const halfCached = (d) => { if (!halves.has(d)) halves.set(d, halfOf(d)); return halves.get(d); };
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };

const slots = 48;
const out = { weekday: Array.from({ length: slots }, () => []), weekend: Array.from({ length: slots }, () => []) };
const daysUsed = { weekday: 0, weekend: 0 };
for (const coin of coins) {
  const days = new Map(); // date -> Map(bucket -> [h, l])
  for (const w of weeks) {
    for (const r of rowsOf.all(coin, w - 86400000, w + WEEK + 86400000)) {
      const b = berlinOf(r.t);
      if (halfCached(b.date) !== "facts") continue;
      let d = days.get(b.date);
      if (!d) days.set(b.date, (d = new Map()));
      const k = Math.floor(b.min / 5), x = d.get(k);
      if (!x) d.set(k, [r.h, r.l]);
      else { if (r.h > x[0]) x[0] = r.h; if (r.l < x[1]) x[1] = r.l; }
    }
  }
  for (const [date, d] of days) {
    if (d.size < 280) continue;
    const size = new Map();
    let sum = 0;
    for (const [k, [h, l]] of d) { const s = h - l; size.set(k, s); sum += s; }
    const avg = sum / d.size;
    if (!(avg > 0)) continue;
    const dow = new Date(date + "T12:00:00Z").getUTCDay(), kind = dow === 0 || dow === 6 ? "weekend" : "weekday";
    daysUsed[kind]++;
    for (let s = 0; s < slots; s++) {
      let a = 0, n = 0;
      for (let k = s * 6; k < s * 6 + 6; k++) if (size.has(k)) { a += size.get(k); n++; }
      if (n >= 4) out[kind][s].push(a / n / avg);
    }
  }
  process.stderr.write(`${coin} ${days.size} days\n`);
}

const hhmm = (s) => `${String(Math.floor(s / 2)).padStart(2, "0")}:${s % 2 ? "30" : "00"}`;
const sheet = { probe: "speed by Berlin half hour", coins, weeks: `${weeks.length} recent Study weeks, facts half only`, daysUsed, weekday: [], weekend: [] };
for (const kind of ["weekday", "weekend"]) {
  for (let s = 0; s < slots; s++) {
    const v = out[kind][s];
    sheet[kind].push({ from: hhmm(s), mid: v.length ? +median(v).toFixed(2) : 0, above: v.length ? +(v.filter((x) => x > 1).length / v.length).toFixed(2) : 0, n: v.length });
  }
}
const file = path.join(require(path.join(ROOT, "cockpit/tools/data-home.js")).dataHome("lab"), "sheets", "probe-speed-by-hour.json");
fs.writeFileSync(file, JSON.stringify(sheet, null, 1));
for (const kind of ["weekday", "weekend"]) {
  console.log(`\n${kind}: ${daysUsed[kind]} market days`);
  for (const r of sheet[kind]) console.log(`${r.from}  ${String(r.mid).padEnd(5)} ${"#".repeat(Math.round(r.mid * 20))}  above on ${Math.round(r.above * 100)} in 100`);
}
console.log(`\nsaved ${file}`);
