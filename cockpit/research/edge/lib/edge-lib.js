// What every research track of the edge program shares (D142, stage 3): the master dataset's tables, the trade played from a
// candle on the 5m and 1m candles by the trading rules (the Journal's), the shared result format (cases, win rate, average R,
// expectancy with and without fees, the longest losing run, by year, coin, weekday and window), the random baseline (the same
// entries on random candles of the same window and side with the same stop and target distances) and the walk forward split.
// Node only. One coin's candles in memory at a time.
"use strict";
const fs = require("fs"), path = require("path");
const { DatabaseSync } = require("node:sqlite");
const T = require("../../../tools/find-setups.js");
const B = require("../00_master_dataset/build.js");
const Fe = require("../../../engine/features.js");

// D160: no time exit (the trading rules since 2026-09-23; the trader, 2026-10-19: "if the trade is open, still running, never close
// it"). NEXUS_CAP_HOURS=36 gives the program's first record back (it closed a trade 36 hours after its entry).
const MIN = 60000, M5 = 5 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR, CAP = Number(process.env.NEXUS_CAP_HOURS) > 0 ? Number(process.env.NEXUS_CAP_HOURS) * HOUR : Infinity;
const FEE = 0.0005, SLIP = 0.0002; // the Journal's fee, 0.05 percent round trip (D52), and slippage of 0.02 percent a side
const GROUP_A = new Set(["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"]);
const WINDOW = { 1: "Asia", 2: "London", 3: "after London", 4: "New York AM", 5: "NY midday", 6: "New York PM", 7: "after New York PM" };
const coins = () => T.COINS.filter((c) => fs.existsSync(path.join(B.OUT, `${c}-5m.json`)));
const groupOf = (c) => (GROUP_A.has(c) ? "A" : "B");

// ---- the candles of one coin, for the trades
let db = null, cur = { coin: null, b5: null, m1: null };
function candlesOf(coin) {
  if (cur.coin === coin) return cur;
  db ||= new DatabaseSync(T.HISTORY, { readOnly: true });
  const b5 = T.load(db, coin, "5m", Date.UTC(2016, 11, 1), Date.now());
  const m1q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  cur = { coin, b5, m1: (a, z) => m1q.all(coin, a, z).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c })) };
  return cur;
}
const at = (b, t) => { let lo = 0, hi = b.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b[m].time < t) lo = m + 1; else hi = m; } return lo; };

// a trade entered at the market at time `from` (a candle's close), stop and target prices, played on the 5m candles: the first of
// stop or target (a candle reaching both read by its minutes, the stop when the minutes cannot say), never closed by time (D160). Returns { R, exit, exitAt, hours } or null when no candles follow.
function play(coin, side, from, entry, stop, target) { return playOn(candlesOf(coin), side, from, entry, stop, target); }
// the same on given candles ({ b5, m1(from, to) }): the tests feed synthetic ones
function playOn({ b5, m1 }, side, from, entry, stop, target) {
  const risk = Math.abs(entry - stop);
  if (!(risk > 0) || side * (target - entry) <= 0) return null;
  const i0 = at(b5, from), cap = from + CAP;
  for (let i = i0; i < b5.length; i++) {
    const b = b5[i];
    if (b.time + M5 > cap) { const last = b5[Math.max(i0, i - 1)]; return { R: (side * (last.close - entry)) / risk, exit: "time", exitAt: last.time + M5, hours: (last.time + M5 - from) / HOUR }; }
    const s = side === 1 ? b.low <= stop : b.high >= stop, g = side === 1 ? b.high >= target : b.low <= target;
    if (s && g) {
      const m = m1(b.time, b.time + M5);
      let out = "stop";
      for (const x of m) { const ms = side === 1 ? x.low <= stop : x.high >= stop, mg = side === 1 ? x.high >= target : x.low <= target; if (ms) { out = "stop"; break; } if (mg) { out = "target"; break; } }
      return out === "stop" ? { R: -1, exit: "stop", exitAt: b.time, hours: (b.time - from) / HOUR } : { R: Math.abs(target - entry) / risk, exit: "target", exitAt: b.time, hours: (b.time - from) / HOUR };
    }
    if (s) return { R: -1, exit: "stop", exitAt: b.time, hours: (b.time - from) / HOUR };
    if (g) return { R: Math.abs(target - entry) / risk, exit: "target", exitAt: b.time, hours: (b.time - from) / HOUR };
  }
  return null;
}
// the fee and slippage in R for a trade (the round trip as a share of the price, against the risk as a share of the price)
const feeR = (entry, stop) => (FEE + 2 * SLIP) / (Math.abs(entry - stop) / entry);

// ---- the shared result format
function measure(list) {
  const done = list.filter((t) => t && t.R != null);
  let run = 0, worst = 0, won = 0, sum = 0, sumNet = 0, eq = 0, peak = 0, dd = 0;
  for (const t of done.slice().sort((a, z) => (a.exitAt || a.time) - (z.exitAt || z.time))) { sum += t.R; sumNet += t.R - (t.feeR || 0); eq += t.R; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); if (t.R > 0) { won++; run = 0; } else worst = Math.max(worst, ++run); }
  const n = done.length;
  return { n, win: n ? won / n : null, avgR: n ? sum / n : null, avgRnet: n ? sumNet / n : null, sumR: sum, longestLosing: worst, maxDrawdownR: dd };
}
function report(list) {
  const out = { all: measure(list), byYear: {}, byCoin: {}, byGroup: {}, byWeekday: {}, byWindow: {} };
  const put = (k, key, t) => (out[k][key] ||= []).push(t);
  for (const t of list) { put("byYear", new Date(t.time).getUTCFullYear(), t); put("byCoin", t.coin, t); put("byGroup", groupOf(t.coin), t); put("byWeekday", t.weekday, t); put("byWindow", WINDOW[t.window] || t.window, t); }
  for (const k of ["byYear", "byCoin", "byGroup", "byWeekday", "byWindow"]) for (const key of Object.keys(out[k])) out[k][key] = measure(out[k][key]);
  return out;
}
const fmt = (m) => (m && m.n ? `${m.n} trades, ${Math.round(100 * m.win)}% won, ${m.avgR >= 0 ? "+" : ""}${m.avgR.toFixed(2)}R (${m.avgRnet >= 0 ? "+" : ""}${m.avgRnet.toFixed(2)}R after fees), longest losing run ${m.longestLosing}` : "no trades");

// ---- the random baseline: for each trade a random candle of the same coin and window code, entered the same way with the same
// stop and target distances (percent of the entry), the same side; seeded
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648); }
// the candles a baseline draws from, per coin and timeframe, read once (the autopsy program reads a baseline per rule, D145)
const poolCache = new Map();
function poolOf(coin, tf) {
  const key = `${coin}|${tf}`;
  if (poolCache.has(key)) return poolCache.get(key);
  const tab = B.read(coin, tf), W = tab.CI.window, Cc = tab.CI.close, nC = tab.cols.length, pool = {}, times = new Float64Array(tab.n), closes = new Float32Array(tab.n);
  for (let r = 0; r < tab.n; r++) { const w = tab.rows[r * nC + W]; (pool[w] ||= []).push(r); times[r] = tab.time(r); closes[r] = tab.rows[r * nC + Cc]; }
  const p = { pool, times, closes };
  poolCache.set(key, p);
  return p;
}
function baseline(trades, tf = "5m", seed = 11) {
  const rnd = rng(seed), out = [], byCoin = {};
  for (const t of trades) (byCoin[t.coin] ||= []).push(t);
  for (const [coin, list] of Object.entries(byCoin)) {
    const { pool, times, closes } = poolOf(coin, tf);
    for (const t of list) {
      const cand = pool[t.window] || pool[Object.keys(pool)[0]]; if (!cand || !cand.length) continue;
      const r = cand[Math.floor(rnd() * cand.length)], time = times[r], close = closes[r];
      const stop = close * (1 - t.side * (Math.abs(t.entry - t.stop) / t.entry)), target = close * (1 + t.side * (Math.abs(t.target - t.entry) / t.entry));
      const o = play(coin, t.side, time + Fe.TF_MS[tf], close, stop, target);
      if (o) out.push({ ...o, coin, side: t.side, time, window: t.window, weekday: t.weekday, entry: close, stop, target, feeR: feeR(close, stop), tag: t.tag }); // tag: the caller's own key (a rule), kept
    }
  }
  return out;
}

// ---- the walk forward split: the years as folds, the trades of a rule that holds on a year it did not choose on. For a rule
// without parameters the folds are the yearly reports; a track that tunes a threshold picks it on each fold's training years
// (train) and reports the test year.
const YEARS = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
function walkForward(trades, pick) {
  const out = [];
  for (let y = 2020; y <= 2026; y++) {
    const train = trades.filter((t) => { const yy = new Date(t.time).getUTCFullYear(); return yy >= y - 3 && yy < y; }), test = trades.filter((t) => new Date(t.time).getUTCFullYear() === y);
    const chosen = pick ? pick(train) : null, tt = pick ? test.filter((t) => chosen(t)) : test;
    out.push({ year: y, trainN: train.length, test: measure(tt) });
  }
  return out;
}

// ---- writing a track's results in one format
function write(dir, name, { hypothesis, rule, trades, extra }) {
  fs.mkdirSync(dir, { recursive: true });
  const rep = report(trades), base = extra && extra.baseline ? report(extra.baseline).all : null, wf = walkForward(trades);
  const res = { name, hypothesis, rule, result: rep, baseline: base, walkForward: wf, ...((extra && extra.more) || {}) };
  fs.writeFileSync(path.join(dir, `${name.replace(/[\/\:*?"<>|]/g, "-")}.json`), JSON.stringify(res, null, 1)); // a file name without the characters a file name cannot hold
  const lines = [`## ${name}`, "", `**Hypothesis:** ${hypothesis}`, "", `**Rule:** ${rule}`, "", `**Result:** ${fmt(rep.all)}${base ? `. **Random baseline:** ${fmt(base)}` : ""}`, "",
    "| Year | Trades | Won | R a trade |", "|---|---|---|---|", ...Object.entries(rep.byYear).map(([y, m]) => `| ${y} | ${m.n} | ${Math.round(100 * m.win)}% | ${m.avgR >= 0 ? "+" : ""}${m.avgR.toFixed(2)} |`), "",
    `By coin group: A ${fmt(rep.byGroup.A)}; B ${fmt(rep.byGroup.B)}.`, `By window: ${Object.entries(rep.byWindow).map(([k, m]) => `${k} ${m.n} at ${Math.round(100 * m.win)}% ${m.avgR >= 0 ? "+" : ""}${m.avgR.toFixed(2)}R`).join("; ")}.`,
    `Weekdays ${fmt(measure(trades.filter((t) => t.weekday > 0 && t.weekday < 6)))}; weekends ${fmt(measure(trades.filter((t) => t.weekday === 0 || t.weekday === 6)))}.`, ""];
  fs.appendFileSync(path.join(dir, "results.md"), lines.join("\n") + "\n");
  return res;
}

module.exports = { coins, groupOf, candlesOf, play, playOn, feeR, measure, report, fmt, baseline, walkForward, write, WINDOW, YEARS, MIN, M5, HOUR, DAY, read: B.read, OUT: B.OUT, Fe };
