// The reader of conditions for the server (server/simulator_conditions.py): one JSON request on stdin, one JSON answer
// on stdout, so the server checks, says and counts with the same code the backtest and Live read with.
//   { "do": "check", "part", "condition", "known": [names other lines keep] } -> { problems, words }
//   { "do": "setup", "setup" }                                                -> { problems, words }
//   { "do": "count", "setup", "markets", "from", "to", "part" }               -> { markets: { coin: { formings, days } } }
//     part: "study" | "check" | "exam" (PLAN.md Chapter 2: counts may be read on every part, outcomes may not). Formings
//     and days outside it are not counted. Leaving it out counts the whole span (the tools' own tests only)
//       where the setup would have appeared on the Kraken history (NEXUS_KRAKEN_DB): the reader runs as it does
//       everywhere, a plan standing until its fill or its cancel, and each new plan is counted. No outcome is read
//   { "do": "calls", "setups", "days": [{ coin, from, to }] }                  -> { days: [[events of each setup]] }
//       what each setup calls on each day alone: the seal of a new day, a run again of days already learned from
//   { "do": "versions" }                                                      -> { reader, facts }
//   { "do": "catalogue" }                                                     -> the facts a condition may name
"use strict";
const crypto = require("crypto");
// a Berlin date of Study is in the half a session serves from, or in the half the facts read: fixed, the same every count
const servedHalf = (day) => crypto.createHash("sha256").update(`serve|${day}`).digest()[0] % 2 === 0;
const R = require("./condition-reader.js");
const F = require("./fact-catalogue.js");
const K = require("./rule-kit.js");
const P = require("./paths.js"); // the year check of Paths' cases
const T = require("./history-candles.js");

const DAY = 86400000;
// the facts' version: the code every fact and the reader rest on. Any change to it is a new version of every lock, a
// changed comment too, so nothing that changes what a setup finds can keep an old fingerprint
const fs = require("fs"), path = require("path");
const SOURCES = ["tools/rule-kit.js", "tools/condition-reader.js", "tools/fact-catalogue.js", "engine/map-events.js", "engine/market.js", "engine/nexus-overlay.js", "engine/fvg.js", "engine/liquidity-swings.js"];
function versions() {
  const h = crypto.createHash("sha256");
  for (const f of SOURCES) h.update(f).update(fs.readFileSync(path.join(__dirname, "..", f)));
  return { reader: R.VERSION, facts: h.digest("hex").slice(0, 16) };
}

// the candles of a market behind [from, to), from far enough back for every layer's warm up, and its minutes
function candlesOf(db, coin, from, to) {
  const load = (tf, back) => T.load(db, coin, tf, from - back, to);
  const ask = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  return {
    b5: load("5m", 10 * DAY), b15: load("15m", 20 * DAY), b1h: load("1h", 60 * DAY),
    htf: { "4h": load("4h", 240 * DAY), "1d": load("1d", 700 * DAY), "1w": load("1w", 1400 * DAY) },
    minutes: (a, z) => ask.all(coin, a, Math.min(z, to)),
  };
}
const open = () => { const { DatabaseSync } = require("node:sqlite"); return new DatabaseSync(process.env.NEXUS_KRAKEN_DB || T.HISTORY, { readOnly: true }); };

// the calls of several setups on days: each day's candles loaded once, every setup read over that day alone
function calls(setups, days) {
  const db = open();
  try {
    return days.map((d) => {
      const c = candlesOf(db, d.coin, d.from, d.to);
      return setups.map((s) => R.run(K.handle(c, d.to), s, { from: d.from, to: d.to }).events);
    });
  } finally { db.close(); }
}

function count(setup, markets, from, to, part) {
  const H = require("./history-split.js");
  if (part != null && !H.PARTS.includes(part)) throw new Error(`"${part}" is not a part of the history`);
  const inside = (t) => part == null || H.partOf(t) === part;
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || T.HISTORY, { readOnly: true });
  const out = {}, ask = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  try {
    for (const coin of markets) {
      // the candles behind the span, from far enough back for every layer's warm up
      const load = (tf, back) => T.load(db, coin, tf, from - back, to);
      const c = {
        b5: load("5m", 10 * DAY), b15: load("15m", 20 * DAY), b1h: load("1h", 60 * DAY),
        htf: { "4h": load("4h", 240 * DAY), "1d": load("1d", 700 * DAY), "1w": load("1w", 1400 * DAY) },
        minutes: (a, z) => ask.all(coin, a, z),
      };
      const got = R.run(K.handle(c, to), setup, { from, to });
      const days = c.b5.length ? new Set(c.b5.filter((b) => b.time >= from && b.time < to && inside(b.time)).map((b) => K.berlin(b.time + 300000).day)).size : 0;
      out[coin] = { formings: got.events.filter((e) => e.kind === "forming" && !e.again && inside(e.t)).length, days };
    }
  } finally { db.close(); }
  return out;
}

// an idea's windows counted (PLAN.md Chapter 3 step 4): every market over [from, to) in the reader's windows mode, each
// window sorted to its part of the history. Study gives the whole story, Check and the Exam their counts only
function ideaCount(idea, markets, from, to) {
  const { DatabaseSync } = require("node:sqlite");
  const H = require("./history-split.js");
  const Search = require("./search.js");
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || T.HISTORY, { readOnly: true });
  const parts = { study: [], check: [], exam: [] };
  let out_facts = null, out_paths = null;
  const byCoin = {};
  try {
    for (const coin of markets) {
      byCoin[coin] = Search.ideaWindows(db, null, coin, idea, from, to);
      for (const e of byCoin[coin]) {
        const p = H.partOf(e.t);
        if (parts[p]) parts[p].push({ coin, t: e.t });
      }
    }
    // the facts are measured on half his Study days and the windows he trades blind are served from the other half, never
    // the same day: a fact sheet never tells him how a window he is served ended (the review of Chapter 4, H1)
    const factDays = {};
    for (const coin of markets) factDays[coin] = byCoin[coin].filter((e) => !servedHalf(K.berlin(e.t).day));
    out_facts = Search.ideaFacts({ db, idea, markets, from, to, windows: factDays });
    if (out_facts) out_facts.half = true;
    // Paths (UPDATE-1.md Chapter 16, Part 2): on the same half, with the two comparisons. Kept small: the fan every 5
    // minutes, a comparison's fan as its middle half, each cell's range of luck; never a case as it is
    const mine = Search.ideaPaths({ db, idea, markets, windows: factDays });
    const comp = Search.ideaComparisons({ db, idea, markets, windows: factDays, paths: mine });
    const thin = (fan, keep) => fan.filter((x) => x.i % 5 === 0).map((x) => Object.fromEntries(Object.entries(x).filter(([k]) => keep.includes(k))));
    const range = (r) => (r ? { value: +r.value.toFixed(3), low: +r.low.toFixed(3), high: +r.high.toFixed(3), days: r.days, cases: r.cases } : null);
    out_paths = {
      half: true, yardstick: mine.yardstick, side: mine.side, cases: mine.cases, days: mine.days, unclean: mine.unclean,
      fan: thin(mine.fan, ["i", "n", "p10", "p25", "p50", "p75", "p90"]), first: mine.first,
      normal: { cases: comp.normal.cases, days: comp.normal.days, fan: thin(comp.normal.fan, ["i", "p25", "p50", "p75"]) },
      move: { cases: comp.move.cases, days: comp.move.days, fan: thin(comp.move.fan, ["i", "p25", "p50", "p75"]) },
      level: comp.level ? { cases: comp.level.cases, days: comp.level.days } : null,
      verdict: comp.verdict, // the move explains it, the level adds nothing (c16-s03)
      // the year check (UPDATE-1.md Chapter 16, frozen facts): the other years must predict each year left out. One word
      years: (({ word, years }) => ({ word, years: years.map((y) => ({ year: y.year, cases: y.cases, holds: y.holds })) }))(
        P.yearCheck(mine._cases, { yearOf: (c) => new Date(K.berlin(c.t).day * 86400000).getUTCFullYear() })),
      cells: comp.cells.map((c) => ({ target: c.target, stop: c.stop, idea: range(c.idea), normal: range(c.normal), move: range(c.move), level: range(c.level), differs: c.differs })),
    };
    // the plain version (Chapter 16 Part 2): the idea's windows and the normal moments traded the same simplest way, in R
    const plain = Search.plainTrades({ db, idea, markets, windows: factDays, paths: mine });
    const atNormal = Search.plainTrades({ db, idea, markets, windows: factDays, paths: { _cases: comp._normal } });
    const sum = (p) => ({ trades: p.trades.length, days: p.days, mean: range(p.mean), won: range(p.won) });
    out_paths.plain = { side: plain.side, ...sum(plain), normal: sum(atNormal), rule: "in at the next 1m open, stop and target one yardstick away, out at the window's end" };
  } finally { db.close(); }
  // the weeks of each part inside the span: a part's windows a week are over its own weeks
  const split = H.load(), iso = (t) => new Date(t).toISOString().slice(0, 10), monday = (t) => iso(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY);
  const weeksOf = (list) => list.filter((w) => w >= monday(from) && w < iso(to)).length;
  const weeks = { study: weeksOf(split.weeks.study), check: weeksOf(split.weeks.check), exam: Math.max(0, Math.round((Math.min(to, Date.parse(split.exam.to)) - Math.max(from, Date.parse(split.exam.from))) / (7 * DAY))) };
  const days = (list) => new Set(list.map((w) => K.berlin(w.t).day)).size;
  // each figure with its windows and its days: the sample size and the number of days on every figure (c3-004)
  const by = (list, key) => {
    const out = {};
    for (const w of list) { const k = key(w); (out[k] = out[k] || { windows: 0, days: new Set() }).windows += 1; out[k].days.add(`${w.coin}|${K.berlin(w.t).day}`); }
    for (const k of Object.keys(out)) out[k].days = new Set([...out[k].days].map((x) => x.split("|")[1])).size;
    return out;
  };
  const WD = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const out = {};
  for (const [p, list] of Object.entries(parts)) {
    out[p] = { windows: list.length, days: days(list), weeks: weeks[p], a_week: weeks[p] ? Math.round((list.length / weeks[p]) * 10) / 10 : null };
  }
  const s = parts.study;
  out.study.by_year = by(s, (w) => new Date(w.t).getUTCFullYear());
  out.study.by_market = by(s, (w) => w.coin);
  out.study.by_weekday = by(s, (w) => WD[K.berlin(w.t).weekday]);
  // the clustering: on a day with a window, how many it holds across his markets
  out.study.a_day = out.study.days ? Math.round((s.length / out.study.days) * 10) / 10 : null;
  out.facts = out_facts; // what price usually does after its Study windows, beside a random minute (Study only)
  out.paths = out_paths; // what price did next, in yardsticks, beside its two comparisons (Update 1, Chapter 16 Part 2)
  // the windows a session serves from (PLAN.md Chapter 4), the half of Study the facts never read: its count stays `windows`
  out.study.moments = s.filter((w) => servedHalf(K.berlin(w.t).day)).map((w) => [w.coin, w.t]);
  return out;
}

function answer(q) {
  if (q.do === "versions") return versions();
  // what Claude may name: the facts, their timeframes and windows (server/simulator_conditions.py writes it in the prompt)
  if (q.do === "catalogue") return { timeframes: F.TIMEFRAMES, windows: F.WINDOWS, sessions: F.SESSIONS, facts: F.FACTS.map((f) => ({ name: f.name, says: f.says, ...(f.each ? { each: true } : {}), ...(f.only ? { only: f.only } : {}), ...(f.fields ? { fields: f.fields } : { gives: f.gives }), ...(f.values ? { values: f.values } : {}) })) };
  if (q.do === "check") {
    // a family's condition holds {open} where each of its setups puts its own value: it is checked with each value that
    // place can take, and said back as written
    const tries = JSON.stringify(q.condition).includes("{open}")
      ? [...F.TIMEFRAMES, ...F.WINDOWS, "high", "low", "long", "short"].map((v) => JSON.parse(JSON.stringify(q.condition).split("{open}").join(v)))
      : [q.condition];
    const problems = tries.map((x) => R.partProblems(q.part, x, q.known || [])).sort((a, b) => a.length - b.length)[0];
    const words = problems.length ? "" : R.say(q.part === "invalidation" ? { checks: q.condition.checks } : q.condition.level ? { level: q.condition.level, name: q.part } : { steps: q.condition.steps });
    return { problems, words };
  }
  // an idea (PLAN.md Chapter 3): its read parts as one condition in the reader's windows mode, every weekday of its window
  if (q.do === "idea") {
    const idea = R.assemble({ side: undefined, bind: { windows: q.windows || [q.window], weekdays: [1, 2, 3, 4, 5, 6, 7] }, lines: q.lines || [] });
    delete idea.side;
    const p = R.problems(idea, [], { windowsOnly: true });
    return { idea, problems: p, words: p.length ? "" : R.say({ steps: idea.steps }) };
  }
  // an idea's examples from Study (PLAN.md Chapter 3 step 2): clear cases, near misses and edge cases
  if (q.do === "ideaCount") return ideaCount(q.idea, q.markets, q.from, q.to);
  // the engine's facts at a moment, as a condition reads them at the 5m close it falls in (plan-additions A3: what Claude
  // reads beside his drawings, never a picture)
  // charts shaped like the one before his cursor (plan-additions A10): Study only, proposals, never a condition
  if (q.do === "shapes") {
    const SS = require("./shape-search.js"), Search = require("./search.js"), db = Search.openHistory(process.env.NEXUS_KRAKEN_DB || T.HISTORY);
    try { return SS.shapes({ db, coin: q.coin, at: q.at, tf: q.tf || "1h", markets: q.markets, from: q.from, to: q.to, k: q.k || 10 }); } finally { db.close(); }
  }
  if (q.do === "chartAt") {
    const Search = require("./search.js"), db = Search.openHistory(process.env.NEXUS_KRAKEN_DB || T.HISTORY);
    try {
      const at = Math.floor(q.t / 300000) * 300000, from = at - 3 * DAY; // the last close at or before his moment
      const X = require("./facts-index.js"), ask = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
      const cs = X.candles(db, q.coin, from, at + 300000);
      cs.minutes = (a, z) => ask.all(q.coin, a, Math.min(z, at));
      const chart = K.at(K.handle(cs, at), at);
      return { at, chart: JSON.parse(JSON.stringify(chart)) };
    } finally { db.close(); }
  }
  if (q.do === "moments") {
    // marked moments (Update 1, Chapter 16 Part 1): the chart at each, as chartAt reads it, its checks, and those shared
    const Search = require("./search.js"), db = Search.openHistory(process.env.NEXUS_KRAKEN_DB || T.HISTORY);
    try {
      const X = require("./facts-index.js"), ask = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
      const each = (q.moments || []).map((m) => {
        const at = Math.floor(m.t / 300000) * 300000, from = at - 3 * DAY;
        const cs = X.candles(db, m.coin, from, at + 300000);
        cs.minutes = (a, z) => ask.all(m.coin, a, Math.min(z, at));
        return { coin: m.coin, at, checks: Search.momentChecks(K.at(K.handle(cs, at), at)) };
      });
      return { each, shared: Search.sharedChecks(each.map((x) => x.checks)) };
    } finally { db.close(); }
  }
  if (q.do === "whyNot") {
    const Search = require("./search.js"), db = Search.openHistory(process.env.NEXUS_KRAKEN_DB || T.HISTORY);
    try { return Search.whyNot({ db, idea: q.idea, coin: q.coin, t: q.t, parts: q.parts || [] }); } finally { db.close(); }
  }
  if (q.do === "fixtures") {
    const Search = require("./search.js");
    return { broken: Search.checkFixtures({ history: process.env.NEXUS_KRAKEN_DB || T.HISTORY, idea: q.idea, fixtures: q.fixtures || [] }) };
  }
  if (q.do === "ideaExamples") {
    const Search = require("./search.js");
    return Search.ideaExamples({ history: process.env.NEXUS_KRAKEN_DB || T.HISTORY, idea: q.idea, parts: q.parts, markets: q.markets, from: q.from, to: q.to, part: "study", seed: q.seed || 1, budgetMs: q.budgetMs || 8000, excludeDates: q.excludeDates || [] });
  }
  if (q.do === "readingsDiffer") {
    const Search = require("./search.js");
    return Search.readingsDiffer({ history: process.env.NEXUS_KRAKEN_DB || T.HISTORY, ideas: q.ideas, markets: q.markets, from: q.from, to: q.to, part: "study", seed: q.seed || 1, budgetMs: q.budgetMs || 8000, excludeDates: q.excludeDates || [] });
  }
  if (q.do === "setup") { const p = R.problems(q.setup); return { problems: p, words: p.length ? "" : R.say(q.setup) }; }
  if (q.do === "count") return { markets: count(q.setup, q.markets, q.from, q.to, q.part), versions: versions() };
  if (q.do === "calls") return { days: calls(q.setups, q.days) };
  throw new Error(`no such request: ${q.do}`);
}

let input = "";
process.stdin.on("data", (d) => { input += d; });
process.stdin.on("end", () => {
  try { process.stdout.write(JSON.stringify(answer(JSON.parse(input)))); }
  catch (e) { process.stdout.write(JSON.stringify({ error: String(e.message || e) })); process.exitCode = 1; }
});
