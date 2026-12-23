// A or B at a level, counted. JeaFx, "Always wait for this before entering trades": a candle that closes past the last swing goes on
// (A), one that only wicks past it and closes back turns (B). The trader, 23 Dec 2026: "how a/b scenarios is helpful to reliable zones".
//
//   node cockpit/lab/level-ways.js [learn | confirm]
// The first candle past a swing of its timeframe (two candles on each side), or past yesterday's high or low on the 1H. From its close
// price must go one average candle of that timeframe the way the sentence says before it goes one the other way: 50 in 100 is a coin.
// Read on the 15m. Both in one 15m candle, or neither by the end of the week: left out. Written before it was run: a sentence holds when its share is
// over 50 with a t of 2.6 or more on "learn" (10 questions), then again over 50 with 1.65 on "confirm".
"use strict";
const { DatabaseSync } = require("node:sqlite"), { createHash } = require("node:crypto");
const T = require("../tools/history-candles.js"), C = require("./card.js"), E = require("../engine/market.js"), { TF } = require("./reader.js");
const DAY = TF["1d"], COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"];
const half = (week) => ["learn", "confirm"][createHash("sha256").update(week).digest()[0] % 2];
const turned = (b) => ({ time: b.time, open: -b.open, high: -b.low, low: -b.high, close: -b.close });

// the ways of one market's bars after `from`, for its highs: [{ t, what, way: "close" | "wick", trend, won }]
function ways(bars, from) {
  const out = [], low = bars["15m"], ema = E.emaChannelSeries(bars["1d"]);
  const judge = (t, price, size, dir) => {
    for (let k = C.count(low, 0, t - 1); k < low.length; k++) {
      const up = low[k].high >= price + size, down = low[k].low <= price - size;
      if (up && down) return null;
      if (up || down) return up === (dir === 1);
    }
    return null;
  };
  const say = (what, tf, i, level, atr) => {
    const c = bars[tf][i], t = c.time + TF[tf], dir = c.close > level ? 1 : -1, won = judge(t, c.close, atr[i], dir), d = C.count(bars["1d"], DAY, t) - 1;
    if (won !== null) out.push({ t, what, way: dir === 1 ? "close" : "wick", trend: ema[d].state * dir, won });
  };
  for (const tf of ["15m", "1h", "4h"]) {
    const b = bars[tf], atr = C.atrs(b), tops = C.swings(b, TF[tf], true), open = [];
    let n = 0;
    for (let i = 0; i < b.length; i++) {
      while (n < tops.length && tops[n].knownAt <= b[i].time) open.push(tops[n++].p);
      const past = open.filter((p) => b[i].high > p);
      if (!past.length) continue;
      for (const p of past) open.splice(open.indexOf(p), 1);
      if (b[i].time >= from) say(`${tf} swing`, tf, i, Math.max(...past), atr);
    }
  }
  const h = bars["1h"], atr = C.atrs(h);
  for (let i = 0, seen = null; i < h.length; i++) {
    const day = Math.floor(h[i].time / DAY) * DAY, d = bars["1d"][C.count(bars["1d"], DAY, h[i].time) - 1];
    if (h[i].time < from || !d || d.time !== day - DAY || seen === day || h[i].high <= d.high) continue;
    seen = day;
    if (h[i].open <= d.high) say("yesterday", "1h", i, d.high, atr);
  }
  return out;
}

function line(name, list) {
  const days = new Map(), n = list.length, share = list.filter((x) => x.won).length / n;
  for (const x of list) { const d = Math.floor(x.t / DAY); days.set(d, (days.get(d) || 0) + (x.won - share)); }
  const error = Math.sqrt([...days.values()].reduce((s, v) => s + v * v, 0)) / n;
  return `${name.padEnd(44)}${String(n).padStart(7)}  ${(share * 100).toFixed(1)} in 100  t ${((share - 0.5) / error).toFixed(1)}`;
}

if (require.main === module) {
  const part = process.argv[2] || "learn", weeks = require("../../docs/build/split.json").weeks.study.filter((w) => half(w) === part), db = new DatabaseSync(T.HISTORY, { readOnly: true }), all = [];
  for (const coin of COINS) for (const week of weeks) {
    const from = Date.parse(week), to = from + 7 * DAY, bars = {};
    for (const [tf, ms] of Object.entries(TF)) bars[tf] = T.load(db, coin, tf, from - 300 * ms, to).filter((c) => c.time + ms <= to);
    if (bars["1d"].length < 100 || bars["15m"].length < 800) continue;
    all.push(...ways(bars, from), ...ways(Object.fromEntries(Object.entries(bars).map(([tf, b]) => [tf, b.map(turned)])), from));
  }
  for (const what of ["15m swing", "1h swing", "4h swing", "yesterday"]) for (const way of ["close", "wick"]) {
    const list = all.filter((x) => x.what === what && x.way === way), says = way === "close" ? "a close past it goes on" : "a wick past it turns";
    console.log(line(`${what}: ${says}`, list));
    console.log(line("   with the daily EMAs", list.filter((x) => x.trend === 1)));
    console.log(line("   against them", list.filter((x) => x.trend === -1)));
  }
}
module.exports = { ways };
