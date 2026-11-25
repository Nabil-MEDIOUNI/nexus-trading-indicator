// The test world's shape, measured (PLAN.md Chapter 15, part 1: calibrate, do not copy). A few summary numbers are read
// from the trader's history, read only, and written to shape.json beside this file. No candle leaves the history: only
// the numbers below. measure() reads a made up world the same way, so the test can hold the two side by side.
//
//   measure(db, pairs, from, to) -> { minuteVol, session, weekend, cluster, together, minutes }
//     minuteVol  the median over the markets of each one's typical 1m move (the mean of |log return|, as a part)
//     session    each killzone's typical move against the whole day's (London 1.3 means 30 percent busier)
//     weekend    the weekend's typical move against the weekdays'
//     cluster    how volatility clusters: the correlation of one hour's |move| with the next hour's
//     together   how much the markets move together: the median correlation of their 1m returns, pair by pair
//
//   node calibrate.js [months]   measures the last months (3 by default) of the six biggest markets, writes shape.json
"use strict";
const fs = require("fs");
const path = require("path");
const MK = require("../../engine/market.js");

const MIN = 60000, HOUR = 60 * MIN;
const SESSIONS = ["Asia", "London", "NYAM", "NYLunch", "NYPM", "none"];

function median(xs) {
  const a = xs.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function corr(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 3) return NaN;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let s = 0, sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; s += x * y; sa += x * x; sb += y * y; }
  return sa && sb ? s / Math.sqrt(sa * sb) : NaN;
}

function measure(db, pairs, from, to) {
  const ask = db.prepare("SELECT t, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const sessionOf = new Map(); // by the hour's quarter: the sessions start and end on quarter hours
  const sessionAt = (t) => {
    const k = t - (t % (15 * MIN));
    let s = sessionOf.get(k);
    if (s === undefined) { s = MK.sessionOf(t) || "none"; sessionOf.set(k, s); }
    return s;
  };
  const per = {};
  for (const pair of pairs) {
    const rows = ask.all(pair, from, to);
    const ret = new Map(); // minute -> log return from the minute before, only when both minutes are there
    const bySession = Object.fromEntries(SESSIONS.map((s) => [s, []]));
    const weekday = [], weekend = [], hours = new Map();
    for (let i = 1; i < rows.length; i++) {
      if (rows[i].t - rows[i - 1].t !== MIN) continue;
      const r = Math.log(rows[i].c / rows[i - 1].c);
      if (!Number.isFinite(r)) continue;
      ret.set(rows[i].t, r);
      const a = Math.abs(r), wd = new Date(rows[i].t).getUTCDay();
      (wd === 0 || wd === 6 ? weekend : weekday).push(a);
      if (wd !== 0 && wd !== 6) bySession[sessionAt(rows[i].t)].push(a);
      const h = rows[i].t - (rows[i].t % HOUR);
      hours.set(h, (hours.get(h) || 0) + r);
    }
    const all = [...ret.values()].map(Math.abs);
    const mean = (xs) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
    const day = mean(weekday);
    const hs = [...hours.keys()].sort((x, y) => x - y), a = [], b = [];
    for (let i = 1; i < hs.length; i++) if (hs[i] - hs[i - 1] === HOUR) { a.push(Math.abs(hours.get(hs[i - 1]))); b.push(Math.abs(hours.get(hs[i]))); }
    per[pair] = {
      ret,
      minuteVol: mean(all),
      session: Object.fromEntries(SESSIONS.map((s) => [s, bySession[s].length ? mean(bySession[s]) / day : NaN])),
      weekend: mean(weekend) / day,
      cluster: corr(a, b),
      minutes: rows.length,
    };
  }
  const together = [];
  for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) {
    const x = per[pairs[i]].ret, y = per[pairs[j]].ret, a = [], b = [];
    for (const [t, r] of x) { const s = y.get(t); if (s !== undefined) { a.push(r); b.push(s); } }
    together.push(corr(a, b));
  }
  const ps = Object.values(per);
  return {
    minuteVol: median(ps.map((p) => p.minuteVol)),
    session: Object.fromEntries(SESSIONS.map((s) => [s, median(ps.map((p) => p.session[s]))])),
    weekend: median(ps.map((p) => p.weekend)),
    cluster: median(ps.map((p) => p.cluster)),
    together: median(together),
    minutes: ps.reduce((s, p) => s + p.minutes, 0),
  };
}

if (require.main === module) {
  const months = Number(process.argv[2] || 3);
  const T = require("../history-candles.js");
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || T.HISTORY, { readOnly: true });
  const to = Date.UTC(2026, 9, 1), from = Date.UTC(2026, 9 - months, 1); // whole months, before the Exam split moves
  const pairs = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA"];
  const got = measure(db, pairs, from, to);
  db.close();
  const out = {
    measured: { from: new Date(from).toISOString().slice(0, 10), to: new Date(to).toISOString().slice(0, 10), markets: pairs.length, minutes: got.minutes },
    minuteVol: +got.minuteVol.toPrecision(3),
    session: Object.fromEntries(Object.entries(got.session).map(([k, v]) => [k, +v.toFixed(2)])),
    weekend: +got.weekend.toFixed(2),
    cluster: +got.cluster.toFixed(2),
    together: +got.together.toFixed(2),
  };
  fs.writeFileSync(path.join(__dirname, "shape.json"), JSON.stringify(out, null, 2) + "\n");
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
}
module.exports = { measure, median, corr, SESSIONS };
