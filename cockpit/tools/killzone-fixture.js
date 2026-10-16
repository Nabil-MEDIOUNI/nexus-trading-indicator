// Writes cockpit/tests/fixtures/killzone-trades.json (D134): the candles of the trader's five reviewed London trades, as much as
// the finder reads on their days, so tests/killzone-setups.test.js checks the finder finds them without the history database.
//   node cockpit/tools/killzone-fixture.js
// It refuses to write when the trimmed candles give other findings than the full history (the trim must change nothing).
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const T = require("./find-setups.js");

const DAY = 864e5;
const TRADES = [["SOL", "2026-10-04"], ["SOL", "2026-10-05"], ["JTO", "2026-10-10"], ["BTC", "2026-09-30"], ["BTC", "2026-10-06"]];
const db = new DatabaseSync(T.HISTORY, { readOnly: true });
const out = [];
const strip = (f) => f.map((x) => ({ setup: x.setup, side: x.side, orderAt: x.orderAt, entry: x.entry, stop: x.stop, target: x.target }));
for (const [coin, day] of TRADES) {
  const from = Date.parse(day + "T00:00:00Z"), to = from + DAY, full = T.candlesOf(db, coin, from, to);
  const keep = (bars, back) => bars.filter((b) => b.time >= from - back && b.time < to + DAY);
  const m1 = full.minutes(from - 2 * 3600000, to).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume]);
  const c = { b5: keep(full.b5, 3 * DAY), b1h: keep(full.b1h, 40 * DAY), htf: { "4h": keep(full.htf["4h"], 120 * DAY), "1d": keep(full.htf["1d"], 400 * DAY), "1w": keep(full.htf["1w"], 1500 * DAY) } };
  const rows = (bars) => bars.map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume]);
  const trimmed = Object.assign({}, c, { minutes: (a, z) => m1.filter((r) => r[0] >= a && r[0] < z).map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] })) });
  const a = JSON.stringify(strip(T.findIn(full, coin, from, to))), b = JSON.stringify(strip(T.findIn(trimmed, coin, from, to)));
  if (a !== b) throw new Error(`${coin} ${day}: the trimmed candles find something else\n${a}\n${b}`);
  out.push({ coin, day, from, to, b5: rows(c.b5), b1h: rows(c.b1h), h4: rows(c.htf["4h"]), d1: rows(c.htf["1d"]), w1: rows(c.htf["1w"]), m1 });
}
db.close();
const file = path.join(__dirname, "..", "tests", "fixtures", "killzone-trades.json");
fs.writeFileSync(file, JSON.stringify(out));
console.log(`wrote ${file}: ${(fs.statSync(file).size / 1e6).toFixed(2)} MB`);
