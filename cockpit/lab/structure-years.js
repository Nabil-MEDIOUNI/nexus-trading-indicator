// Structure by the scripts alone, over years of real candles, no AI (the trader, 24 Dec 2026: "how to do tests ... for claude extensions and
// scripts alone"). Each window walks candle by candle: what the engine says at a close, knowing nothing after it, is held against the same
// engine reading all of the history at once, and against the second build of the rule (tools/chart-check/engine.js), written apart from it.
//   node cockpit/lab/structure-years.js [windows a market and timeframe, 6 when not said] [seed]
// It ends with the situations it met, and with the rule broken on purpose in each way: every one has to be noticed.
"use strict";
const { DatabaseSync } = require("node:sqlite");
const T = require("../tools/history-candles.js"), M = require("../engine/market.js"), S = require("../tools/chart-check/engine.js");
const { SETTINGS } = require("../engine/nexus-overlay.js");
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"], TFS = { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 };
const LONG = 400, WALK = 120; // candles of a window, and how many of its last closes are read as if live
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// what one close says: the break it made, the way of the newest break, both levels to pass, the swing
function engine(b) {
  const s = M.internalStructureSeries(b, SETTINGS.cbLength), w = M.swingStructureSeries(b, SETTINGS.swingLen), e = s.at(-1);
  return { word: e && e.event ? `${e.isChoch ? "CHoCH" : "BOS"} ${e.dir > 0 ? "up" : "down"} ${e.level}` : null, state: e ? e.state : 0, up: s.pending.up, down: s.pending.down, swing: w.at(-1) ? w.at(-1).bias : 0 };
}
// the same by the second build. RULE is the rule in its plain words, so it can be broken on purpose
const RULE = { high: (b, i) => b[i].high >= b[i - 1].high && b[i].high > b[i + 1].high, low: (b, i) => b[i].low <= b[i - 1].low && b[i].low < b[i + 1].low, over: (c, p) => c.close > p, under: (c, p) => c.close < p, same: (a, b) => a === b };
function plain(b, rule = RULE) {
  let up = null, down = null, way = 0; const out = [];
  for (let i = 0; i < b.length; i++) {
    if (i > 1) { if (rule.high(b, i - 1)) up = b[i - 1].high; if (rule.low(b, i - 1)) down = b[i - 1].low; }
    let word = null;
    if (up != null && rule.over(b[i], up)) { word = `${way === 0 || rule.same(way, 1) ? "BOS" : "CHoCH"} up ${up}`; way = 1; up = null; }
    else if (down != null && rule.under(b[i], down)) { word = `${way === 0 || rule.same(way, -1) ? "BOS" : "CHoCH"} down ${down}`; way = -1; down = null; }
    out.push({ word, state: way, up, down });
  }
  return out;
}
const WRONG = {
  "a wick counts as a break": { over: (c, p) => c.high > p, under: (c, p) => c.low < p },
  "a close exactly on the level counts": { over: (c, p) => c.close >= p, under: (c, p) => c.close <= p },
  "of two equal highs the first is the turn": { high: (b, i) => b[i].high > b[i - 1].high && b[i].high >= b[i + 1].high, low: (b, i) => b[i].low < b[i - 1].low && b[i].low <= b[i + 1].low },
  "an equal high before it stops the turn": { high: (b, i) => b[i].high > b[i - 1].high && b[i].high > b[i + 1].high, low: (b, i) => b[i].low < b[i - 1].low && b[i].low < b[i + 1].low },
  "BOS and CHoCH swapped": { same: (a, b) => a !== b },
};
const flip = (b) => b.map((c) => ({ ...c, open: -c.open, high: -c.low, low: -c.high, close: -c.close }));
const turned = (r) => ({ word: r.word && r.word.replace(/(up|down) (-?)/, (_, w, m) => `${w === "up" ? "down" : "up"} ${m ? "" : "-"}`), state: -r.state || 0, up: r.down == null ? null : -r.down, down: r.up == null ? null : -r.up });
const same = (a, b) => a.word === b.word && a.state === b.state && a.up === b.up && a.down === b.down;

function run(windows, seed) {
  const db = new DatabaseSync(T.HISTORY, { readOnly: true }), rnd = random(seed), weeks = require("../../docs/build/split.json").weeks.study;
  const count = {}, bad = [], noticed = Object.fromEntries(Object.keys(WRONG).map((k) => [k, 0])), add = (k) => { count[k] = (count[k] || 0) + 1; };
  let closes = 0;
  for (const coin of COINS) for (const [tf, step] of Object.entries(TFS)) for (let n = 0; n < windows; n++) {
    const end = Date.parse(weeks[Math.floor(rnd() * weeks.length)]) + Math.floor(rnd() * 7 * 24) * 3600000, b = T.load(db, coin, tf, end - LONG * 2 * step, end).slice(-LONG);
    if (b.length < LONG) { add("window left out, history too short"); continue; }
    const all = M.internalStructureSeries(b, SETTINGS.cbLength), swings = M.swingStructureSeries(b, SETTINGS.swingLen), other = plain(b), mirror = plain(flip(b)), build = new Map(S.breaks(b.map((c) => [c.time, c.open, c.high, c.low, c.close]), 1, 1e9).list.map((x) => [x.t2, `${x.choch ? "CHoCH" : "BOS"} ${x.dir > 0 ? "up" : "down"} ${x.y}`]));
    const wrong = Object.fromEntries(Object.entries(WRONG).map(([k, r]) => [k, plain(b, { ...RULE, ...r })]));
    let was = null;
    for (let i = 3; i < WALK; i += 4) if (S.structure(b.slice(0, i + 1).map((x) => [x.time, x.open, x.high, x.low, x.close]), SETTINGS.swingLen).bias !== swings[i].bias) bad.push(`${tf} window ${n} candle ${i} of a new history: swing ${swings[i].bias}, second build differs`);
    for (let i = LONG - WALK; i < LONG; i++) {
      const live = engine(b.slice(0, i + 1)), c = b[i], p = b[i - 1], late = all[i]; closes++;
      const hind = late.event ? `${late.isChoch ? "CHoCH" : "BOS"} ${late.dir > 0 ? "up" : "down"} ${late.level}` : null, at = `${tf} window ${n} close ${i}`;
      if (live.word !== hind || live.state !== late.state || live.swing !== swings[i].bias) bad.push(`${at}: live ${live.word}, in hindsight ${hind}`);
      if (!same(live, other[i])) bad.push(`${at}: engine ${JSON.stringify(live)}, plain rule ${JSON.stringify(other[i])}`);
      if ((build.get(c.time) || null) !== live.word) bad.push(`${at}: engine ${live.word}, second build ${build.get(c.time)}`);
      if (i % 10 === 0 && S.structure(b.slice(0, i + 1).map((x) => [x.time, x.open, x.high, x.low, x.close]), SETTINGS.swingLen).bias !== live.swing) bad.push(`${at}: swing ${live.swing}, second build differs`);
      if (!same(turned(mirror[i]), other[i])) bad.push(`${at}: upside down it reads ${JSON.stringify(turned(mirror[i]))}`);
      for (const k in wrong) if (!same(wrong[k][i], other[i])) noticed[k]++;
      if (was) for (const [side, h, s] of [["up", "high", 1], ["down", "low", -1]]) {
        const q = was[side], broke = live.word && live.word.includes(` ${side} `);
        if (broke) add(`${live.word.split(" ")[0]} ${side}`);
        if (q != null && c[h] * s > q * s && !broke) add(`wick only ${side}`);
        if (q != null && c.close === q) add(`close exactly on it ${side}`);
        if (q != null && live[side] != null && live[side] !== q) add(`level moved ${side}`);
        if (live[side] == null) add(`no turn yet ${side}`);
        if (live[side] != null && live[side] !== q && p[h] === b[i - 2][h]) add(`equal turn ${side}`);
        if (broke && live.word.startsWith("CHoCH") && other.slice(0, i).findLast((x) => x.word)?.word.startsWith("CHoCH")) add(`CHoCH straight back ${side}`);
      }
      if (live.state !== live.swing) add("internal against swing");
      if (was && live.swing !== was.swing && !live.word) add("swing turns without a break");
      if (c.time - p.time > step) add("missing candles before it");
      if (c.high === c.low) add("a flat candle");
      if (new Date(c.time).getUTCDay() === 1 && c.time % 86400000 === 0) add("first candle of a week");
      was = live;
    }
  }
  db.close();
  return { closes, bad, count, noticed };
}
module.exports = { run, plain, engine, RULE, WRONG, flip };
if (require.main === module) {
  const t0 = Date.now(), r = run(+process.argv[2] || 6, +process.argv[3] || 1);
  console.log(`${r.closes} closes read as if live. Different: ${r.bad.length}.`); r.bad.slice(0, 6).forEach((x) => console.log("  " + x));
  Object.entries(r.count).sort().forEach(([k, v]) => console.log(`  ${k}: ${v}`));
  console.log("The rule broken on purpose, and at how many closes it showed:"); Object.entries(r.noticed).forEach(([k, v]) => console.log(`  ${k}: ${v}`));
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exitCode = r.bad.length || Object.values(r.noticed).some((v) => !v) ? 1 : 0;
}
