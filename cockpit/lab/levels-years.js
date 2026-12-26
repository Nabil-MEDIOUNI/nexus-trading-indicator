// Levels and sessions by the scripts alone, over years of real candles, no AI (concept 3, the plan: blind-trial skill, references/plans/levels.md).
// At each close lab/levels.js, knowing nothing after it, is held against lab/levels-check.js, which reads the raw minutes alone.
//   node cockpit/lab/levels-years.js [windows a market and timeframe, 12 when not said] [seed]
// Half of the windows lie where it is hard: the weeks when only one side of the ocean changed its clock, and Mondays. It ends with the
// situations it met, and with the rule broken on purpose in each way: every one has to be noticed.
"use strict";
const { DatabaseSync } = require("node:sqlite");
const T = require("../tools/history-candles.js"), L = require("./levels.js"), K = require("./levels-check.js");
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"], TFS = ["5m", "15m", "1h", "4h", "1d"], MIN = 60000, DAY = 1440 * MIN;
const BACK = { "5m": 9, "15m": 12, "1h": 20, "4h": 40, "1d": 60 }, WALK = { "5m": 72, "15m": 40, "1h": 30, "4h": 20, "1d": 16 }; // days read before the end, closes read as if live
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const WRONG = {
  "a line ends only past its price, not at a touch": { rule: { ends: (far, p, s) => far * s > p * s } },
  "the first candle after a session is left out": { rule: { after: 1 } },
  "New York never changes its clock": { clock: (t) => Math.floor(((t - 5 * 60 * MIN) % DAY) / MIN) },
  "weeks from Sunday": { rule: { start: (t, span) => (span === K.TF["1w"] ? t - (((t / DAY | 0) + 4) % 7) * DAY - t % DAY : t - t % span) } },
  "a session of yesterday still counts": { rule: { old: () => false } },
  "at midnight's own close they still count": { rule: { now: (t) => t } },
  "the day of the exchange in place of his": { rule: { day: (t) => Math.floor(t / DAY) } },
  "of two equal extremes the last one holds": { rule: { first: (v, best, s) => v * s >= best * s } },
  "the running day used as yesterday": { rule: { before: (blocks, now) => blocks.findLast((b) => b.t <= now) } },
  "a level at the very close counts as over or under": { rule: { beyond: (p, close, s) => p * s >= close * s } },
  "a price with two names holds until the last of them ends": { rule: { end: (ends) => Math.max(...ends) } },
};
// one reading in words, the same for both, so they can be held against each other
const said = (r) => {
  const row = (x) => `${x.name} ${x.p}${/^P/.test(x.name) || !x.from ? "" : ` from ${x.from}`}${x.running ? " running" : ""}${x.old ? " old" : ""}`;
  return `${(r.all || r.list).filter((x) => x.stands !== false).map(row).sort().join(" | ")} # ${(r.gone || r.taken).map(row).sort().join(" | ")} # ${r.session || "none"} # ${JSON.stringify([r.over, r.under])}`; // the next level over and under is the answer he needs live
};
const script = (bars, tf, moment) => { const r = L.read({ tf, moment, bars }); return { ...r, session: r.session && L.NAMES[r.session], gone: r.all.filter((x) => !x.stands) }; };

function run(windows, seed) {
  const db = new DatabaseSync(T.HISTORY, { readOnly: true }), rnd = random(seed), weeks = require("../../docs/build/split.json").weeks.study.map((d) => Date.parse(d));
  const raw = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t"), offset = (zone, t) => +new Date(t).toLocaleString("en-US", { timeZone: zone, hour: "2-digit", hourCycle: "h23" });
  const odd = weeks.filter((t) => (offset("Europe/Berlin", t + 12 * 60 * MIN) - offset("America/New_York", t + 12 * 60 * MIN) + 24) % 24 === 5);
  const count = {}, bad = [], noticed = Object.fromEntries(Object.keys(WRONG).map((k) => [k, 0])), add = (k) => { count[k] = (count[k] || 0) + 1; };
  let closes = 0;
  for (const coin of COINS) for (const tf of TFS) for (let n = 0; n < windows; n++) {
    const step = L.TF[tf], where = n % 4 === 1 ? odd : weeks, week = where[Math.floor(rnd() * where.length)], from = n % 4 === 3 ? week - 6 * step : week + Math.floor((rnd() * 7 * DAY) / step) * step;
    const minutes = raw.all(coin, from - BACK[tf] * DAY, from + WALK[tf] * step).map((r) => [r.t, r.o, r.h, r.l, r.c]);
    if (!minutes.length || minutes[0][0] > from - (BACK[tf] - 1) * DAY) { add("window left out, history too short"); continue; }
    const start = minutes[0][0], bars = Object.fromEntries(["5m", "15m", "1h", "4h", "1d", "1w"].map((k) => [k, T.load(db, coin, k, start - (k === "1w" ? 21 : k === "1d" ? 3 : 0) * DAY, from + WALK[tf] * step)]));
    // the judge starts at a whole week on the daily, a whole day else: what lies half before its first minute it cannot know
    const judge = K.reader(minutes), wrong = Object.entries(WRONG).map(([k, w]) => [k, K.reader(minutes, w.clock || K.byDate, { ...K.RULE, ...w.rule })]);
    let was = null, wasLast = null;
    for (const c of bars[tf].filter((x) => x.time >= from && x.time + step <= from + WALK[tf] * step)) {
      const now = c.time + step, a = script(bars, tf, now), b = judge(tf, now), one = said(a), two = said(b); closes++;
      if (one !== two) bad.push(`${tf} window ${n} ${coin}: script ${one}, judge ${two}`);
      for (const [k, w] of wrong) if (said(w(tf, now)) !== two) noticed[k]++;
      if (was) {
        const before = was.all.filter((x) => x.stands && !x.running && !x.old), names = new Map();
        for (const x of before) { names.set(x.p, (names.get(x.p) || []).concat(x.name)); const how = was.last * (x.side === "high" ? 1 : -1) <= x.p * (x.side === "high" ? 1 : -1) && L.met(x, c), kind = /^P/.test(x.name) ? "a period's level" : "a session's line", tick = Math.abs((x.side === "high" ? c.high : c.low) - x.p) / x.p; if (how) add(`${kind} ${how} ${x.side}`); else if (tick < 2e-5) add(`${kind} missed by next to nothing ${x.side}`); }
        if ([...names.values()].some((l) => l.length > 1)) add("two names at one price");
        const took = [...a.gone]; if (took.some((x) => x.side === "high") && took.some((x) => x.side === "low")) add("one candle ends a high and a low");
        for (const x of took) if (was.session && x.name.startsWith(L.NAMES[was.session] || was.session)) add(`the first candle after the session ends its line ${x.side}`);
        for (const x of took) if (before.some((y) => /^PD/.test(y.name) && y.p === x.p)) add("a session's line ends at the day's level, which stays");
        for (const x of a.running) { const y = was.running.find((z) => z.name === x.name); if (y && y.p !== x.p) add(`a running session's ${x.name.split(" ").at(-1)} moves`); }
        if (a.all.some((x) => x.old && !was.all.some((y) => y.old && y.name === x.name))) add("a new day: yesterday's untouched session line counts no more");
        for (const p of ["P4", "PD", "PW"]) { const pair = (r) => JSON.stringify(r.all.filter((x) => x.name.startsWith(p)).map((x) => x.p)); if (pair(was) !== pair(a)) add(`${p === "P4" ? "the 4H" : p === "PD" ? "the day" : "the week"} pair changes`); }
        for (const x of before) if (!/^P/.test(x.name) && a.running.some((y) => y.name === x.name)) add("a new session stops the old untouched line");
        if (was.session !== a.session) add(`session ${a.session || "none"} begins`);
        if (c.time - wasLast > step) add(a.session ? "candles missing in a session" : "candles missing");
      }
      if (n % 4 === 1 && where === odd) add("weeks when one side changed its clock");
      was = { ...a, last: c.close }; wasLast = c.time;
    }
  }
  db.close();
  return { closes, bad, count, noticed };
}
module.exports = { run, said, script, WRONG };
if (require.main === module) {
  const t0 = Date.now(), r = run(+process.argv[2] || 12, +process.argv[3] || 1);
  console.log(`${r.closes} closes read as if live. Different: ${r.bad.length}.`); r.bad.slice(0, 5).forEach((x) => console.log("  " + x));
  Object.entries(r.count).sort().forEach(([k, v]) => console.log(`  ${k}: ${v}`));
  console.log("The rule broken on purpose, and at how many closes it showed:"); Object.entries(r.noticed).forEach(([k, v]) => console.log(`  ${k}: ${v}`));
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exitCode = r.bad.length || Object.values(r.noticed).some((v) => !v) ? 1 : 0;
}
