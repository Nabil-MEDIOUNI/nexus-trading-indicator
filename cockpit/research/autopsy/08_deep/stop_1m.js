// The deep research, stage 2 (00_rules.md, "The deep research", stage 2): every trade of the eight families (04_setups/found.json)
// read again on the 1m candles of the Kraken history: for a loser, the minute the stop was hit, whether that minute closed
// through the stop or only wicked it, how far past the stop price went within the hour in R, whether price was back at the
// entry within 15, 30 and 60 minutes after the stop, and the best excursion before the stop in R; for a winner, the worst
// excursion before the target in R and the minutes to the target. No decision is made here.
//   node cockpit/research/autopsy/08_deep/stop_1m.js [found.json] -> %LOCALAPPDATA%/nexus-cockpit/research/deep/stop1m.json
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { DatabaseSync } = require("node:sqlite");
const T = require("../../../tools/find-setups.js");

const MIN = 60000, HOUR = 60 * MIN;
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit");
const OUT = process.env.DEEP_OUT || path.join(LOCAL, "nexus-cockpit", "research", "deep");
const found = JSON.parse(fs.readFileSync(process.argv[2] || path.join(__dirname, "..", "04_setups", "found.json"), "utf8"));
const db = new DatabaseSync(T.HISTORY, { readOnly: true });
const q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
const out = {};
let n = 0;
for (const t of found) {
  const r = t.result;
  if (!r || r.R == null || !r.at) continue;
  const side = t.side, entry = t.entry, stop = t.stop, risk = side * (entry - stop);
  if (!(risk > 0)) continue;
  const m = q.all(t.coin, t.orderAt, r.at + HOUR + MIN);
  if (!m.length) continue;
  const o = { R: r.R };
  let best = -Infinity, worst = Infinity, hit = -1;
  for (let i = 0; i < m.length; i++) {
    const x = m[i];
    const fav = side === 1 ? (x.h - entry) / risk : (entry - x.l) / risk, adv = side === 1 ? (x.l - entry) / risk : (entry - x.h) / risk;
    if (x.t > r.at + MIN) break; // the exit candle of the 5m play is over
    if (side === 1 ? x.l <= stop : x.h >= stop) { hit = i; break; }
    if (fav > best) best = fav;
    if (adv < worst) worst = adv;
    if (r.R > 0 && (side === 1 ? x.h >= t.target : x.l <= t.target)) break;
  }
  o.best = Math.min(best, 20); o.worst = Math.max(worst, -1);
  if (r.R < 0 && hit >= 0) {
    const x = m[hit];
    o.stopMin = (x.t - t.orderAt) / MIN;
    o.closeThrough1m = side * (x.c - stop) < 0 ? 1 : 0;
    let past = 0, back15 = 0, back30 = 0, back60 = 0;
    for (let k = hit; k < m.length && m[k].t <= x.t + HOUR; k++) {
      const y = m[k], p = side === 1 ? (stop - y.l) / risk : (y.h - stop) / risk;
      if (p > past) past = p;
      const backAt = side === 1 ? y.h >= entry : y.l <= entry, dt = (y.t - x.t) / MIN;
      if (backAt && k > hit) { if (dt <= 15) back15 = 1; if (dt <= 30) back30 = 1; if (dt <= 60) back60 = 1; }
    }
    o.pastStopR = Math.min(past, 20); o.back15 = back15; o.back30 = back30; o.back60 = back60;
  } else if (r.R > 0) o.targetMin = (r.at - t.orderAt) / MIN;
  out[t.id] = o;
  n++;
}
db.close();
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "stop1m.json"), JSON.stringify(out));
console.log(JSON.stringify({ trades: n }));
