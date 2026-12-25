// The V over two timeframes by the scripts alone, over years of real candles, no AI (concept 4, the plan: references/plans/liquidity.md).
// At each close lab/vees.js, knowing nothing after it, is held against lab/vees-check.js, which walks the raw minutes.
//   node cockpit/lab/vees-years.js [windows a market and timeframe, 3 when not said] [seed]
// It ends with the situations it met, and with the rule broken on purpose in each way: every one has to be noticed.
"use strict";
const { DatabaseSync } = require("node:sqlite");
const T = require("../tools/history-candles.js"), V = require("./vees.js"), J = require("./vees-check.js"), M = require("../engine/map-events.js"), L = require("./levels.js");
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"], TFS = ["5m", "15m", "1h", "4h", "1d"], MIN = 60000, DAY = 1440 * MIN;
const BACK = { "5m": 7, "15m": 14, "1h": 21, "4h": 56, "1d": 280 }, WALK = { "5m": 160, "15m": 120, "1h": 80, "4h": 60, "1d": 40 }; // days read before, closes read as if live
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const WRONG = {
  "three candles count as a wick": { most: 2 },
  "the turn may come a candle later still": { waits: 2 },
  "no turn after the close back": { waits: 0 },
  "price past the point again is let through": { beats: false },
  "a turn before the point counts": { after: false },
  "the first of two equal points": { last: (a, b) => a > b },
  "only a CHoCH turns price": { bos: false },
  "one arm may be as long as it likes": { uneven: Infinity },
  "a fast arm is still called slow": { fast: Infinity },
  "a rest at the point is let through": { rest: 1 },
  "any depth": { deep: 0 },
  "any width": { steep: 0 },
  "a turn still past the level counts": { home: false },
  "a sweep is dropped when the next one comes": { each: false },
  "the arms count candles, a silence is speed": { clock: false },
  "the wrong timeframe down": { down: (tf) => ({ "5m": 5, "15m": 5, "1h": 15, "4h": 60, "1d": 240 })[tf] * MIN },
};
const lv = (l) => l.map((x) => `${x.name} ${x.p}`).join("+"), said = (list) => (list || []).map((x) => `${x.side} ${lv(x.levels)} ${x.from}-${x.back} at ${x.point.t} ${x.point.p} ${x.word}${x.turn ? ` ${x.turn.kind} ${x.turn.level} ${x.turn.at}` : x.kind ? ` ${x.kind} ${x.line} ${x.at}` : ""}${x.shape ? ` ${x.turn.done} ${x.shape.in}/${x.shape.out}` : x.done ? ` ${x.done} ${x.in}/${x.out}` : ""}${x.lost ? ` lost ${x.lost}` : ""}`).join(" | ") || "none";

function run(windows, seed) {
  const db = new DatabaseSync(T.HISTORY, { readOnly: true }), rnd = random(seed), weeks = require("../../docs/build/split.json").weeks.study.map((d) => Date.parse(d));
  const raw = db.prepare("SELECT t, o, h, l, c, v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t"), offset = (zone, t) => +new Date(t).toLocaleString("en-US", { timeZone: zone, hour: "2-digit", hourCycle: "h23" });
  const odd = weeks.filter((t) => (offset("Europe/Berlin", t + 12 * 60 * MIN) - offset("America/New_York", t + 12 * 60 * MIN) + 24) % 24 === 5);
  const count = {}, bad = [], noticed = Object.fromEntries(Object.keys(WRONG).map((k) => [k, 0])), add = (k) => { count[k] = (count[k] || 0) + 1; };
  let closes = 0;
  for (const coin of COINS) for (const tf of TFS) for (let n = 0; n < windows; n++) {
    const step = L.TF[tf], where = n % 4 === 1 ? odd : weeks, monday = where[Math.floor(rnd() * where.length)], from = n % 4 === 2 ? monday - 6 * step : monday + Math.floor((rnd() * 7 * DAY) / step) * step;
    const start = Math.floor((from - BACK[tf] * DAY - 4 * DAY) / (7 * DAY)) * 7 * DAY + 4 * DAY, to = from + WALK[tf] * step, rows = raw.all(coin, start, to);
    if (!rows.length || rows[0].t > start + DAY) { add("window left out, history too short"); continue; }
    const minutes = rows.map((r) => [r.t, r.o, r.h, r.l, r.c]), bars = Object.fromEntries(["5m", "15m", "1h", "4h", "1d", "1w"].map((k) => [k, T.load(db, coin, k, start, to)])), marks = M.events(bars[tf], tf, ["equal"]);
    bars["1m"] = rows.map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
    const small = V.LOWER[tf], breaks = M.events(bars[small], small, ["internal"]), judge = J.vees(minutes, tf), wrong = Object.entries(WRONG).map(([k, r]) => [k, J.vees(minutes, tf, undefined, { ...J.RULE, ...r })]);
    for (const c of bars[tf].filter((x) => x.time >= from && x.time + step <= to)) {
      const moment = c.time + step, his = judge.get(moment) || [], one = said(V.read({ tf, moment, bars, marks, breaks })), two = said(his); closes++;
      if (one !== two) bad.push(`${coin} ${tf} window ${n} ${new Date(moment).toISOString()}: script ${one}\n     judge  ${two}`);
      for (const [k, w] of wrong) if (said(w.get(moment)) !== two) noticed[k]++;
      if (new Set(his.map((x) => x.side)).size > 1) add("one of each side at once"); if (new Set(his.map((x) => x.side)).size < his.length) add("a sweep while the one before is still open");
      for (const x of his) {
        const at = x.back === moment ? "at the close back" : "a candle later"; add(`${tf}, ${x.kind ? "turned" : x.word}`); add(`${at}: ${x.word}`); if (x.kind) add(`the turn is a ${x.kind.toUpperCase()}`);
        if (x.back === moment) add(x.back - x.from > step ? "taken by two candles" : "taken by one candle"); if (x.levels.length > 1) add("two levels or more at once"); if (x.kind && x.at < x.back) add("turned before the close back"); if (x.lost) add(`${x.word}, lost since`); if (x.done > x.at) add("broke first, back over the level later");
      }
    }
  }
  db.close();
  return { closes, bad, count, noticed };
}
module.exports = { run, said, WRONG };
if (require.main === module) {
  const t0 = Date.now(), r = run(+process.argv[2] || 3, +process.argv[3] || 1);
  console.log(`${r.closes} closes read as if live. Different: ${r.bad.length}.`); r.bad.slice(0, 5).forEach((x) => console.log("  " + x));
  Object.entries(r.count).sort().forEach(([k, v]) => console.log(`  ${k}: ${v}`));
  console.log("The rule broken on purpose, and at how many closes it showed:"); Object.entries(r.noticed).forEach(([k, v]) => console.log(`  ${k}: ${v}`));
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exitCode = r.bad.length || Object.values(r.noticed).some((v) => !v) ? 1 : 0;
}
