// The swing over years of real candles, no AI: what the script says at every close, knowing nothing after it, held against the plain rule written
// apart from it (lab/swing.js): the leg, its point and name, the last four turns, the way, both prices. Then the rule broken on purpose, each way.
//   node cockpit/lab/swing-years.js [windows a market and timeframe, 4 when not said] [seed]
"use strict";
const { DatabaseSync } = require("node:sqlite");
const T = require("../tools/history-candles.js"), { script, judge, RULE, weak } = require("./swing.js"), { flip } = require("./structure-years.js");
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"], TFS = { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 }, LONG = 420, WALK = 120;
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const WRONG = {
  "a turn needs nine candles": { len: RULE.len - 1 },
  "a turn needs eleven candles": { len: RULE.len + 1 },
  "an equal low or high is not enough to turn": { lowest: (b, i, n) => i >= n - 1 && b.slice(i - n + 1, i).every((c) => c.low > b[i].low), highest: (b, i, n) => i >= n - 1 && b.slice(i - n + 1, i).every((c) => c.high < b[i].high) },
  "a turn needs a close, not a wick": { lowest: (b, i, n) => i >= n - 1 && b.slice(i - n + 1, i).every((c) => c.low >= b[i].close), highest: (b, i, n) => i >= n - 1 && b.slice(i - n + 1, i).every((c) => c.high <= b[i].close) },
  "the candle that ends the leg counts for its point": { span: (a, z) => [a, z] },
  "the same price counts as past": { beyond: (v, old) => v >= old },
  "of two equal points the last one holds": { first: false },
  "every higher high is HH, every lower low LL": { strong: (x) => (x.high ? "HH" : "LL") },
  "a Low between them is forgotten": { strong: (x, before) => { const y = before.findLast((q) => q.high === x.high && q.name !== weak(x.high)); return y && (x.high ? x.p > y.p : x.p < y.p) ? (x.high ? "HH" : "LL") : x.high ? "High" : "Low"; } },
  "the way turns only once the turn stands": { way: (live, hi, lo) => RULE.way(null, hi, lo) },
  "the way follows the leg": { way: (live) => (live ? (live.high ? 1 : -1) : 0) },
};
const key = (r) => JSON.stringify([r.leg, r.swing, r.live, r.turns, r.turn, r.past, r.then]);
const OTHER = { up: "down", down: "up", mixed: "mixed", HH: "LL", LL: "HH", High: "Low", Low: "High", LH: "HL", HL: "LH" };
const turnedOver = (r) => { const f = (x) => x && { ...x, name: OTHER[x.name], p: -x.p }, n = (v) => (v == null ? null : -v); return { leg: OTHER[r.leg], swing: OTHER[r.swing], live: f(r.live), turns: r.turns.map(f), turn: n(r.turn), past: n(r.past), then: r.then && OTHER[r.then] }; };

function run(windows, seed) {
  const db = new DatabaseSync(T.HISTORY, { readOnly: true }), rnd = random(seed), weeks = require("../../docs/build/split.json").weeks.study;
  const count = {}, bad = [], noticed = Object.fromEntries(Object.keys(WRONG).map((k) => [k, 0])), add = (k) => { count[k] = (count[k] || 0) + 1; }; let closes = 0;
  for (const coin of COINS) for (const [tf, step] of Object.entries(TFS)) for (let n = 0; n < windows; n++) {
    const end = Date.parse(weeks[Math.floor(rnd() * weeks.length)]) + Math.floor(rnd() * 7 * 24) * 3600000, b = T.load(db, coin, tf, end - LONG * 2 * step, end).slice(-LONG);
    if (b.length < LONG) { add("window left out, history too short"); continue; }
    // every third window starts at the first candle of its history: names and ways from nothing
    const from = n % 3 === 2 ? 12 : LONG - WALK, plain = judge(b), over = judge(flip(b)), wrong = Object.entries(WRONG).map(([k, r]) => [k, judge(b, { ...RULE, ...r })]); let was = null;
    for (let i = from; i < from + WALK; i++) {
      const live = script(b.slice(0, i + 1)), a = key(live); closes++;
      if (a !== key(plain[i])) bad.push(`${coin} ${tf} window ${n} close ${i}: script ${a}, plain rule ${key(plain[i])}`);
      // upside down the first leg starts the other way, so only once both histories have their turns
      if (from > 12 && key(turnedOver(over[i])) !== key(plain[i])) add("upside down it reads differently");
      for (const [k, l] of wrong) if (key(l[i]) !== key(plain[i])) noticed[k]++;
      if (was) {
        const t = live.turns.at(-1); if (t && t.made === b[i].time) add(`turn stands: ${t.name}`);
        if (was.live && live.live && was.leg === live.leg && was.live.name !== live.live.name) add(`the running point goes from ${was.live.name} to ${live.live.name}`);
        if (was.swing !== live.swing) add(`the way turns ${live.swing}`);
        if (was.turn != null && (was.leg === "up" ? b[i].low : -b[i].high) === (was.leg === "up" ? was.turn : -was.turn)) add("the turn reached to the tick");
        if (was.leg !== live.leg && (was.leg === "up" ? b[i].high > was.live?.p : b[i].low < was.live?.p)) add("one candle makes the furthest point and ends the leg");
      }
      was = live;
    }
  }
  db.close(); return { closes, bad, count, noticed };
}
module.exports = { run, WRONG, key };
if (require.main === module) {
  const t0 = Date.now(), r = run(+process.argv[2] || 4, +process.argv[3] || 1);
  console.log(`${r.closes} closes read as if live. Different: ${r.bad.length}.`); r.bad.slice(0, 3).forEach((x) => console.log("  " + x));
  Object.entries(r.count).sort().forEach(([k, v]) => console.log(`  ${k}: ${v}`));
  console.log("The rule broken on purpose, and at how many closes it showed:"); Object.entries(r.noticed).forEach(([k, v]) => console.log(`  ${k}: ${v}`));
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exitCode = r.bad.length || Object.values(r.noticed).some((v) => !v) ? 1 : 0;
}
