// Liquidity by the scripts alone, over years of real candles, no AI (concept 4, the plan: blind-trial skill, references/plans/liquidity.md).
// At each close lab/sweeps.js, knowing nothing after it, is held against lab/sweeps-check.js, which walks the raw minutes.
//   node cockpit/lab/sweeps-years.js [windows a market and timeframe, 8 when not said] [seed]
// It ends with the situations it met, and with the rule broken on purpose in each way: every one has to be noticed.
"use strict";
const { DatabaseSync } = require("node:sqlite");
const T = require("../tools/history-candles.js"), S = require("./sweeps.js"), K = require("./sweeps-check.js"), M = require("../engine/map-events.js"), L = require("./levels.js"), N = require("./turns.js"), J = require("./turns-check.js");
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"], TFS = ["5m", "15m", "1h", "4h", "1d"], MIN = 60000, DAY = 1440 * MIN;
const BACK = { "5m": 7, "15m": 14, "1h": 21, "4h": 56, "1d": 280 }, WALK = { "5m": 160, "15m": 120, "1h": 80, "4h": 60, "1d": 40 }; // days read before, closes read as if live
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const WRONG = {
  "a touch called a sweep": { how: (far, close, p, s) => (close * s <= p * s ? "swept" : "past") },
  "a close past called a sweep": { how: (far, close, p) => (far === p ? "touched" : "swept") },
  "a level used twice": { once: false },
  "the nearer of two equal highs holds the stops": { further: (a, b, s) => (a * s > b * s ? b : a) },
  "equal means a fifth of a candle": { near: 0.2 },
  "a turn known one candle early": { known: 2 },
  "a pair passed before it was known still holds": { dead: false },
  "a story ends when its level is replaced": { watch: false },
  "a sweep that did not hold is not told": { undo: false },
  "hours past a level are told as a sweep that did not hold": { hold: Infinity },
  "a session of yesterday still counts": { aged: false },
  "the day of the exchange in place of his": { day: (t) => Math.floor(t / 86400000) },
  "the next period and session known one candle late": { ahead: false },
  "the running period used as the last": { before: (blocks, now) => blocks.findLast((b) => b.t <= now) },
};
// the V after a sweep, broken in each way
const BENT = {
  "V: a touch counts as a sweep": { counts: (how) => how !== "past" },
  "V: a level still past counts as a sweep": { counts: () => true },
  "V: hours past a level still count as a sweep": { most: Infinity },
  "V: no liquidity needed": { needs: () => true },
  "V: one arm may be as long as it likes": { uneven: Infinity },
  "V: a rest at the point is let through": { rest: 1 },
  "V: any depth": { deep: 0 },
  "V: any width": { steep: 0 },
};
const turn = (x) => (x ? `${x.dir} ${x.level} point ${x.point.p ?? x.point} ${x.shape ? `${x.shape.word} ${x.shape.in} ${x.shape.out}` : `${x.word} ${x.in} ${x.out}`} ${x.v} ${row(x.swept)}` : "none");
// one reading in words, the same for both
const row = (l) => l.map((x) => `${x.name} ${x.p}${x.how ? ` ${x.how}` : ""}${x.candles ? ` after ${x.candles}` : ""}${x.state ? ` ${x.state}` : ""}`).join(" | "), near = (x) => (x ? `${x.p} ${x.names.join("+")}` : "none");
const any = (l) => row(l).split(" | ").sort().join(" | "); // met and back keep their order, the furthest first
const said = (r) => `${near(r.over)} # ${near(r.under)} # ${any(r.rest)} # ${row(r.met)} # ${row(r.back)} # ${row(r.undone.map((x) => ({ ...x, how: x.was })))} # ${any(r.used)} # ${any(r.open)}`;
// the script's reading of one closed candle, with the levels that candle still had and that hold nothing any more
const script = (ask, c) => { const r = S.read(ask); return { ...r, used: r.all.filter((l) => l.born <= c.time && l.gone > c.time && l.state !== "stands").map(({ name, side, p, state }) => ({ name, side, p, state })) }; };
// the levels of the periods are the very ones Nexus draws at that candle
const drawn = (bars, tf, c) => L.lines(Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, l.filter((x) => x.time <= c.time)])), tf).list.filter((l) => l.until != null).map((l) => `${l.name} ${l.p}`).sort().join(" | ");

function run(windows, seed) {
  const db = new DatabaseSync(T.HISTORY, { readOnly: true }), rnd = random(seed), weeks = require("../../docs/build/split.json").weeks.study.map((d) => Date.parse(d));
  const raw = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t"), offset = (zone, t) => +new Date(t).toLocaleString("en-US", { timeZone: zone, hour: "2-digit", hourCycle: "h23" });
  const odd = weeks.filter((t) => (offset("Europe/Berlin", t + 12 * 60 * MIN) - offset("America/New_York", t + 12 * 60 * MIN) + 24) % 24 === 5);
  const count = {}, bad = [], noticed = Object.fromEntries([...Object.keys(WRONG), ...Object.keys(BENT)].map((k) => [k, 0])), add = (k) => { count[k] = (count[k] || 0) + 1; };
  let closes = 0;
  for (const coin of COINS) for (const tf of TFS) for (let n = 0; n < windows; n++) {
    const step = L.TF[tf], where = n % 4 === 1 ? odd : weeks, monday = where[Math.floor(rnd() * where.length)], from = n % 4 === 3 ? monday - 6 * step : monday + Math.floor((rnd() * 7 * DAY) / step) * step;
    // both start at one whole Monday: the average candle of the equal highs remembers its first candle
    const start = Math.floor((from - BACK[tf] * DAY - 4 * DAY) / (7 * DAY)) * 7 * DAY + 4 * DAY, to = from + WALK[tf] * step;
    const minutes = raw.all(coin, start, to).map((r) => [r.t, r.o, r.h, r.l, r.c]);
    if (!minutes.length || minutes[0][0] > start + DAY) { add("window left out, history too short"); continue; }
    const first = minutes[0][0], bars = Object.fromEntries(["5m", "15m", "1h", "4h", "1d", "1w"].map((k) => [k, T.load(db, coin, k, start, to)])), marks = M.events(bars[tf], tf, ["equal"]);
    if (bars[tf][0].time > first) throw new Error("the two readings do not start together");
    const judge = new Map(K.walk(minutes, tf).map((x) => [x.t, x])), wrong = Object.entries(WRONG).map(([k, r]) => [k, new Map(K.walk(minutes, tf, undefined, { ...K.RULE, ...r }).map((x) => [x.t, said(x)]))]);
    const vee = J.turns(minutes, tf), bent = Object.entries(BENT).map(([k, r]) => [k, J.turns(minutes, tf, undefined, { ...J.RULE, ...r })]);
    let before = 0;
    for (const c of bars[tf].filter((x) => x.time >= from && x.time + step <= to)) {
      const a = script({ tf, moment: c.time + step, bars, marks }, c), b = judge.get(c.time), one = said(a), two = said(b); closes++;
      if (one !== two) bad.push(`${coin} ${tf} window ${n} close ${closes}: script ${one}\n     judge  ${two}`);
      if (closes % 7 === 0) { const mine = S.levels(Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, l.filter((x) => x.time <= c.time)])), tf, c.time + step, marks).filter((l) => /^P/.test(l.name) && l.born <= c.time && l.gone > c.time).map((l) => `${l.name} ${l.p}`).sort().join(" | "), chart = drawn(bars, tf, c); add("held against the chart's own lines"); if (mine !== chart) bad.push(`${coin} ${tf} close ${closes}: script ${mine}, the chart ${chart}`); }
      for (const [k, w] of wrong) if (w.get(c.time) !== two) noticed[k]++;
      const kind = (x) => (/^P/.test(x.name) ? "a period's level" : /^EQ/.test(x.name) ? "equal highs or lows" : "a session's level");
      for (const x of b.met) add(`${kind(x)} ${x.how}, ${x.side}`);
      for (const x of b.back) add(`${kind(x)} swept late, ${x.candles === 1 ? "the next candle" : x.candles < 10 ? "under ten candles" : "ten or more"}`);
      for (const x of b.undone) add(`${kind(x)} ${x.was}, then closed past`);
      if (b.met.length > 1) add(new Set(b.met.map((x) => x.side)).size > 1 ? "one candle meets a level on each side" : new Set(b.met.map((x) => x.p)).size > 1 ? "one candle meets two levels of a side" : "two names at one price met");
      if (b.met.length && b.met[0].side === "high" && c.open > b.met[0].p) add("opened past the level");
      if (!b.over || !b.under) add("nothing stands on a side");
      const now = c.time + step, mine = turn(N.read({ tf, moment: now, bars, marks })), his = vee.get(now);
      if (mine !== turn(his)) bad.push(`${coin} ${tf} close ${closes}: turn ${mine}\n     judge ${turn(his)}`);
      for (const [k, w] of bent) if (turn(w.get(now)) !== turn(his)) noticed[k]++;
      if (his) { add(`CHoCH, ${his.v === "yes" ? "a level swept and a V" : his.v === "no" ? `a level swept, ${his.word}` : "no level swept"}`); if (his.swept.some((x) => x.how === "late")) add("CHoCH after a late sweep"); }
      if (before && c.time - before > step) add("candles missing");
      before = c.time;
    }
    if (where === odd) add("windows where one side changed its clock");
  }
  db.close();
  return { closes, bad, count, noticed };
}
module.exports = { run, said, script, turn, WRONG, BENT };
if (require.main === module) {
  const t0 = Date.now(), r = run(+process.argv[2] || 8, +process.argv[3] || 1);
  console.log(`${r.closes} closes read as if live. Different: ${r.bad.length}.`); r.bad.slice(0, 5).forEach((x) => console.log("  " + x));
  Object.entries(r.count).sort().forEach(([k, v]) => console.log(`  ${k}: ${v}`));
  console.log("The rule broken on purpose, and at how many closes it showed:"); Object.entries(r.noticed).forEach(([k, v]) => console.log(`  ${k}: ${v}`));
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exitCode = r.bad.length || Object.values(r.noticed).some((v) => !v) ? 1 : 0;
}
