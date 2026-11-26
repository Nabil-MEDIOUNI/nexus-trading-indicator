// The search (docs/simulator/plan-additions.md A5): plain code over the engine's facts, no AI, no hindsight, the same
// answer every time. A condition is run by the one reader (tools/condition-reader.js) on the candles and the facts index
// (tools/facts-index.js), so a window it finds is a window the backtest and Live find.
//
//   examples({ history, index, setup, markets, from, to, n, seed, budgetMs }) -> [{ coin, t, entry, stop, target }]
//     a few windows soon: months of markets in an order the seed sets, one window a market and a day, from as many
//     markets and years as it can, inside the time budget (5 s by default). Each month is read from two days before
//     it, so what the reader carries from close to close is warm: every example is a window of the full count
//     (tests/search.test.js)
//   count({ history, index, setup, markets, from, to, onProgress, stopped }) -> { markets: { coin: { windows, days } },
//     windows, done, fingerprint }
//     every window of every market over the span, market by market. onProgress({ done, of }) after each market.
//     stopped() true ends it after the market it is on: the answer says done false. A finished count is kept in the
//     index under its fingerprint, so the same condition is never counted twice
//   fingerprint(setup, markets, from, to)   the condition, the reader's and the engine's versions, the span, the markets
//
//   node search.js count|examples <request.json>   the same, from a file, one JSON line of progress at a time
"use strict";
const crypto = require("crypto");
const R = require("./condition-reader.js");
const K = require("./rule-kit.js");
const X = require("./facts-index.js");
const H = require("./history-split.js");

const DAY = 86400000, M5 = 300000;
// the code whose answer a count is: the reader, the kit, the facts it may name and the candles it loads, besides the
// engine (X.ENGINE). A fix in any of them is another count, never the kept one (the review of 2026-11-25)
const CODE_FILES = ["condition-reader.js", "rule-kit.js", "fact-catalogue.js", "history-candles.js"];
const codeHash = (files = CODE_FILES) => {
  const h = crypto.createHash("sha256");
  for (const f of files) h.update(f + "|" + require("fs").readFileSync(require("path").join(__dirname, f), "utf8"));
  return h.digest("hex").slice(0, 16);
};
const CODE = codeHash();
const LEAD = 2 * DAY; // what the reader carries from close to close is warm two days in

function sorted(x) {
  if (Array.isArray(x)) return x.map(sorted);
  if (x && typeof x === "object") return Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])]));
  return x;
}
function fingerprint(setup, markets, from, to) {
  const body = JSON.stringify([sorted(setup), [...markets].sort(), from, to, R.VERSION, X.ENGINE, CODE]);
  return crypto.createHash("sha256").update(body).digest("hex").slice(0, 24);
}

function openHistory(history) {
  const { DatabaseSync } = require("node:sqlite");
  return new DatabaseSync(history, { readOnly: true });
}
// one market's candles over [a, b) with its minutes and, when the index holds them, its facts
// Every minute of a market read once (UPDATE-1.md c16-s15, the count's speed): Paths, its comparisons, the plain trades
// and the facts ask the same minutes again and again, a case's 30 hours back and its window ahead. Held as typed arrays,
// two markets at most, and served in the query's own shape, the same rows in the same order: the answer never changes
// (tests/idea-paths.test.js, with and without). MINUTE_CACHE false asks the history each time.
const held = new WeakMap();
function minutesOf(db) {
  if (module.exports.MINUTE_CACHE === false) return db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  if (held.has(db)) return held.get(db);
  const count = db.prepare("SELECT COUNT(*) n FROM m1 WHERE pair=?"), every = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? ORDER BY t");
  const coins = new Map(); // coin -> { t, o, h, l, c } typed arrays, the newest last
  const of = (coin) => {
    if (coins.has(coin)) { const m = coins.get(coin); coins.delete(coin); coins.set(coin, m); return m; }
    const n = count.get(coin).n, m = { n, t: new Float64Array(n), o: new Float64Array(n), h: new Float64Array(n), l: new Float64Array(n), c: new Float64Array(n) };
    let i = 0;
    for (const r of every.iterate(coin)) { m.t[i] = r.t; m.o[i] = r.o; m.h[i] = r.h; m.l[i] = r.l; m.c[i] = r.c; i++; }
    coins.set(coin, m);
    if (coins.size > 2) coins.delete(coins.keys().next().value); // two markets at most: the memory floor
    return m;
  };
  const first = (arr, n, x) => { let a = 0, b = n; while (a < b) { const k = (a + b) >> 1; if (arr[k] < x) a = k + 1; else b = k; } return a; };
  const cache = {
    all(coin, a, b) {
      const m = of(coin), out = [];
      for (let i = first(m.t, m.n, a), z = first(m.t, m.n, b); i < z; i++) out.push({ t: m.t[i], o: m.o[i], h: m.h[i], l: m.l[i], c: m.c[i] });
      return out;
    },
  };
  held.set(db, cache);
  return cache;
}

function source(db, index, coin, a, b, from, to) {
  const c = X.candles(db, coin, a, b);
  // the history's own query: the examples walk months across markets in a shuffled order, a cache of two would reload
  const ask = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  c.minutes = (x, z) => ask.all(coin, x, Math.min(z, b));
  const facts = index ? X.load(index, coin, from, to) : null;
  if (facts) c.facts = facts;
  return c;
}
const windowsOf = (events) => events.filter((e) => e.kind === "forming" && !e.again);
const pick = (e, coin) => ({ coin, t: e.t, entry: e.entry, stop: e.stop, target: e.target });

// a part of the history given (PLAN.md Chapter 2): only windows that open in it and stay in it for `hold` count. `split`
// is his (docs/simulator/split.json) unless a test world gives its own
function partFilter(part, hold, split) {
  if (part == null) return () => true;
  if (!H.PARTS.includes(part)) throw new Error(`"${part}" is not a part of the history`);
  return (t) => H.inPart(part, t, hold || 0, split || H.load());
}

function count({ history, index, setup, markets, from, to, onProgress, stopped, part, hold, split }) {
  const keepIn = partFilter(part, hold, split);
  const fp = fingerprint(setup, markets, from, to) + (part ? `|${part}|${hold || 0}` : "");
  const kept = readKept(index, fp);
  if (kept) return { ...kept, kept: true };
  const db = openHistory(history), out = {};
  let windows = 0, done = true;
  try {
    for (let i = 0; i < markets.length; i++) {
      if (stopped && stopped()) { done = false; break; }
      const coin = markets[i], c = source(db, index, coin, from, to, from, to);
      const found = windowsOf(R.run(K.handle(c, to), setup, { from, to }).events).filter((e) => keepIn(e.t));
      const days = new Set(found.map((e) => K.berlin(e.t).day)).size;
      out[coin] = { windows: found.length, days };
      windows += found.length;
      if (onProgress) onProgress({ done: i + 1, of: markets.length, coin });
    }
  } finally {
    db.close();
  }
  const answer = { markets: out, windows, done, fingerprint: fp };
  if (done) keep(index, fp, answer);
  return answer;
}

// every month of every market, in an order the seed sets: a small generator, the same order on every machine. The one
// walk of both kinds of examples, a setup's and an idea's
function monthsOf(markets, from, to, seed) {
  const months = [];
  for (const coin of markets) {
    for (let a = from; a < to; ) {
      const d = new Date(a), next = Math.min(to, Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
      months.push({ coin, a, b: next });
      a = next;
    }
  }
  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (let i = months.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [months[i], months[j]] = [months[j], months[i]]; }
  return months;
}

function examples({ history, index, setup, markets, from, to, n = 3, seed = 1, budgetMs = 5000, part, hold, split }) {
  // examples are what he is shown: Study only, when the history is split (PLAN.md Chapter 2)
  if (part != null && part !== "study") throw new Error("examples come from Study only");
  const keepIn = partFilter(part, hold, split);
  const t0 = performance.now(), db = openHistory(history);
  const months = monthsOf(markets, from, to, seed);
  const out = [], seenDay = new Set(), seenMarket = new Set();
  try {
    for (const m of months) {
      if (out.length >= n || performance.now() - t0 > budgetMs) break;
      // a market already shown waits until every other market had its turn
      if (seenMarket.has(m.coin) && seenMarket.size < markets.length) continue;
      const start = Math.max(from, m.a - LEAD);
      const c = source(db, index, m.coin, start, m.b, from, to);
      const found = windowsOf(R.run(K.handle(c, m.b), setup, { from: start, to: m.b }).events).filter((e) => e.t >= m.a && keepIn(e.t));
      for (const e of found) {
        const day = `${m.coin}|${K.berlin(e.t).day}`;
        if (seenDay.has(day)) continue;
        seenDay.add(day);
        seenMarket.add(m.coin);
        out.push(pick(e, m.coin));
        break; // one window a market a month: the next comes from elsewhere
      }
    }
  } finally {
    db.close();
  }
  return out;
}

// ---- an idea's examples (PLAN.md Chapter 3, step 2, and plan-additions A4): from Study only, each cut at its window's
// open, the future his to never see. Three kinds:
//   clear  windows of the idea away from the edges of its session
//   near   a near miss: the idea with one of its checks left out opens a window on a day the whole idea opens none. It
//          fails the idea in exactly that check, named by its part (`parts[step]` says the card part of each step)
//   edge   windows that open in the first or the last EDGE of the session: where the wording is stretched (assumed,
//          DECISIONS.md 2026-11-26)
// One a market a day across the three, never a day in `exclude` (days seen). The reader's windows mode reads them all
const EDGE = 15 * 60000;
function loosened(idea) {
  const out = [];
  idea.steps.forEach((st, i) => st.checks.forEach((ch, j) => {
    const steps = idea.steps.map((x, k) => (k === i ? { ...x, checks: x.checks.filter((_, n) => n !== j) } : x)).filter((x) => x.checks.length);
    if (!steps.length) return;
    const s2 = { ...idea, steps };
    if (!R.problems(s2, [], { windowsOnly: true }).length) out.push({ step: i, check: j, idea: s2 });
  }));
  return out;
}
function ideaExamples({ history, index, idea, parts = [], markets, from, to, want = { clear: 3, near: 3, edge: 2 }, seed = 1, budgetMs = 8000, part, split, exclude = [], excludeDates = [] }) {
  if (part != null && part !== "study") throw new Error("examples come from Study only");
  // excludeDates: the Berlin dates seen on every market (a date he saw in any simulation is seen everywhere)
  const keepIn = partFilter(part, 0, split), skip = new Set(exclude), skipDate = new Set(excludeDates);
  const t0 = performance.now(), db = openHistory(history), loose = loosened(idea);
  // the edge of the session the window opens in, whatever the idea is bound to: an idea of any time of day has edges too
  // (the review of Chapter 3, H1: bound to all seven, no minute was ever at an edge)
  const atEdge = (t) => K.kzOf(t - EDGE) !== K.kzOf(t) || K.kzOf(t + EDGE) !== K.kzOf(t);
  const months = monthsOf(markets, from, to, seed); // the same walk as the setup's examples
  const out = { clear: [], near: [], edge: [] }, used = new Set(), failedSeen = new Set();
  // an idea of one check has no near miss (nothing to leave out): waiting for one walked every month to the budget, 9 s
  // on the full world before the first cases came (c16-s15)
  if (!loose.length) want = { ...want, near: 0 };
  const full = () => Object.keys(want).every((k) => out[k].length >= want[k]);
  const run = (c, sx, a, b) => R.run(K.handle(c, b), sx, { from: a, to: b, windowsOnly: true }).events;
  try {
    for (const m of months) {
      if (full() || performance.now() - t0 > budgetMs) break;
      const start = Math.max(from, m.a - LEAD), c = source(db, index, m.coin, start, m.b, from, to);
      const mine = run(c, idea, start, m.b).filter((e) => e.t >= m.a && keepIn(e.t));
      const dayOf = (t) => `${m.coin}|${K.berlin(t).day}`, dateOf = (t) => new Date(K.berlin(t).day * DAY).toISOString().slice(0, 10);
      const free = (t) => !used.has(dayOf(t)) && !skip.has(dayOf(t)) && !skipDate.has(dateOf(t));
      const wholeDays = new Set(mine.map((e) => dayOf(e.t)));
      for (const e of mine) {
        if (!free(e.t)) continue;
        const kind = atEdge(e.t) ? "edge" : "clear";
        if (out[kind].length >= want[kind]) continue;
        used.add(dayOf(e.t));
        out[kind].push({ coin: m.coin, t: e.t, kind, date: dateOf(e.t) });
        break; // one a market a month: the next comes from elsewhere
      }
      if (out.near.length < want.near) {
        // a part not yet shown failing comes first, so the near misses show different parts
        const order = [...loose].sort((x, y) => failedSeen.has(parts[x.step] ?? x.step) - failedSeen.has(parts[y.step] ?? y.step));
        for (const l of order) {
          const e = run(c, l.idea, start, m.b).find((w) => w.t >= m.a && keepIn(w.t) && !wholeDays.has(dayOf(w.t)) && free(w.t));
          if (!e) continue;
          const failed = parts[l.step] ?? l.step;
          used.add(dayOf(e.t));
          failedSeen.add(failed);
          out.near.push({ coin: m.coin, t: e.t, kind: "near", failed, step: l.step, check: l.check, date: dateOf(e.t) });
          break;
        }
      }
    }
  } finally {
    db.close();
  }
  return out;
}

// where two readings of his words disagree (UPDATE-1.md Chapter 16, stress test Two readings): days of Study on a market
// where one reading opens a window and the other opens none, a few each way, from the same walk of months as the
// examples. Each case says which reading opens, at the moment of its window. Never a day he saw (excludeDates)
function readingsDiffer({ history, index, ideas, markets, from, to, want = 3, seed = 1, budgetMs = 8000, part, split, excludeDates = [] }) {
  if (part != null && part !== "study") throw new Error("cases come from Study only");
  const keepIn = partFilter(part, 0, split), skipDate = new Set(excludeDates);
  const t0 = performance.now(), db = openHistory(history);
  const out = ideas.map(() => []); // out[k]: days reading k opens and the other does not
  const run = (c, sx, a, b) => R.run(K.handle(c, b), sx, { from: a, to: b, windowsOnly: true }).events;
  try {
    for (const m of monthsOf(markets, from, to, seed)) {
      if (out.every((x) => x.length >= want) || performance.now() - t0 > budgetMs) break;
      const start = Math.max(from, m.a - LEAD), c = source(db, index, m.coin, start, m.b, from, to);
      const dateOf = (t) => new Date(K.berlin(t).day * DAY).toISOString().slice(0, 10);
      const byDay = ideas.map((sx) => {
        const days = new Map();
        for (const e of run(c, sx, start, m.b)) if (e.t >= m.a && keepIn(e.t) && !skipDate.has(dateOf(e.t)) && !days.has(dateOf(e.t))) days.set(dateOf(e.t), e.t);
        return days;
      });
      byDay.forEach((days, k) => {
        for (const [date, t] of days) {
          if (out[k].length >= want) break;
          if (byDay.some((o, j) => j !== k && o.has(date))) continue;
          out[k].push({ coin: m.coin, t, date, opens: k });
          break; // one a market a month: the next comes from elsewhere
        }
      });
    }
  } finally {
    db.close();
  }
  return { cases: out.flat() };
}

// an idea's windows on one market over [from, to): the scout of an idea (PLAN.md Chapter 3 step 3), the reader's windows
// mode on the candles as they stood, read from LEAD before `from` so what it carries is warm. The count reads every market
// through it. A run cut at a window's open finds the same windows up to there (tests/idea-examples.test.js)
function ideaWindows(db, index, coin, idea, from, to) {
  const a = from - LEAD, c = source(db, index, coin, a, to, a, to);
  return R.run(K.handle(c, to), idea, { from: a, to, windowsOnly: true }).events.filter((e) => e.t >= from);
}

// ---- what price usually does after a window (PLAN.md Chapter 3 step 4, the fact sheet): measured forward from the
// window's price (the close it opened at) at fixed times, never labelled at the day's end. Beside each, the same measure
// after a random minute of the same session window on the same market's days: a fact matters only where it differs.
// Facts describe: no entry, no stop, no R.
const HORIZONS = [["30 minutes", 30 * 60000], ["1 hour", 3600000], ["3 hours", 3 * 3600000], ["the window's end", null]];
const AHEAD = 9 * 3600000; // the longest a fact reads after its open: 3 hours, or the window's end within 9
function measure(ask, coin, t, kz = K.kzOf(t)) {
  // the minute that closed at t gives the price: its close
  const before = ask.all(coin, t - 60000, t)[0];
  if (!before) return null;
  const p = before.c, rows = ask.all(coin, t, t + 3 * 3600000 + 6 * 3600000), out = {};
  let end = rows.findIndex((m) => K.kzOf(m.t) !== kz); // the window's end: the first minute outside its session window
  if (end < 0) end = rows.length;
  for (const [name, h] of HORIZONS) {
    const upto = h == null ? rows.slice(0, end) : rows.filter((m) => m.t < t + h);
    if (!upto.length) { out[name] = null; continue; }
    let hi = -Infinity, lo = Infinity;
    for (const m of upto) { if (m.h > hi) hi = m.h; if (m.l < lo) lo = m.l; }
    out[name] = { ret: (upto[upto.length - 1].c / p - 1) * 100, up: (hi / p - 1) * 100, down: (1 - lo / p) * 100 };
  }
  return out;
}
const quart = (xs) => { const s = [...xs].sort((a, b) => a - b), q = (f) => s[Math.min(s.length - 1, Math.floor(f * (s.length - 1)))]; return s.length ? { mid: +q(0.5).toFixed(3), low: +q(0.25).toFixed(3), high: +q(0.75).toFixed(3) } : null; };
// one side of the sheet: n windows on n days, and at each time the share that is higher, the middle return, and how far it ran each way
function sheet(rows) {
  const out = { n: rows.length, days: new Set(rows.map((r) => `${K.berlin(r.t).day}`)).size, at: {} };
  for (const [name] of HORIZONS) {
    const xs = rows.map((r) => r.m[name]).filter(Boolean);
    out.at[name] = { n: xs.length, days: new Set(rows.filter((r) => r.m[name]).map((r) => K.berlin(r.t).day)).size, higher: xs.length ? Math.round((100 * xs.filter((x) => x.ret > 0).length) / xs.length) : null, ret: quart(xs.map((x) => x.ret)), up: quart(xs.map((x) => x.up)), down: quart(xs.map((x) => x.down)) };
  }
  return out;
}
// the fact sheet of an idea: its Study windows, and one random minute of its session window on each Study day of each
// market with candles there (a seed sets which, the same each run)
function ideaFacts({ db, idea, markets, from, to, windows, seed = 1, part = "study", split }) {
  const ask = minutesOf(db);
  // a window or a random minute is measured only when all it reads stays in the part: facts never touch Check or the
  // Exam (the review of Chapter 3, M2). Each is measured in its own session window (M1)
  const sp = split || H.load(), inPart = (t) => H.inPart(part, t, AHEAD, sp), bound = new Set(idea.bind.windows);
  const mine = [], base = [];
  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (const coin of markets) {
    for (const w of (windows && windows[coin]) || []) {
      if (!inPart(w.t)) continue;
      const m = measure(ask, coin, w.t);
      if (m) mine.push({ t: w.t, m });
    }
    // the session window's 5m closes on each day, one picked at random: the baseline's minute
    for (let d = from - (from % DAY); d < to; d += DAY) {
      const closes = [];
      for (let t = d; t < d + DAY; t += M5) if (bound.has(K.kzOf(t)) && inPart(t)) closes.push(t);
      if (!closes.length) continue;
      const t = closes[Math.floor(rnd() * closes.length)], m = measure(ask, coin, t);
      if (m) base.push({ t, m });
    }
  }
  return { windows: sheet(mine), baseline: sheet(base), horizons: HORIZONS.map((h) => h[0]) };
}

// ---- Paths: what price did next after the idea's windows (UPDATE-1.md Chapter 16, Part 2), in yardsticks known at the
// trigger: the range of the last whole session the idea names (an idea on the Asia low: the Asia range), or the average
// range of the last 24 1H candles when it names none. Each path runs from the trigger to the window's end (the first
// minute out of its session window), 9 hours at most. Flipped so his direction points up (idea.side, long when none).
const P = require("./paths.js");
const TARGETS = [0.5, 1, 1.5, 2], STOPS = [0.5, 1, 1.5, 2];
// the session an idea names: the first `key` its checks look up (Asia, London, NYAM...), or none
function sessionOf(idea) {
  const keys = [];
  const walk = (x) => { if (x && typeof x === "object") { if (typeof x.key === "string") keys.push(x.key); for (const v of Object.values(x)) walk(v); } };
  walk(idea.steps);
  return keys[0] || null;
}
function yardstick(rows, t, key) {
  const before = rows.filter((r) => r.t < t);
  if (key) {
    // walking back from the trigger: a run of the session's minutes still running at t is skipped, the one before is whole.
    // A run ends where the session changes or the minutes jump by more than an hour (a gap between two days' sessions)
    const same = (j) => j > 0 && K.kzOf(before[j - 1].t) === key && before[j].t - before[j - 1].t <= 3600000;
    let i = before.length - 1;
    if (i >= 0 && K.kzOf(before[i].t) === key && t - before[i].t <= 3600000) { while (same(i)) i--; i--; }
    while (i >= 0 && K.kzOf(before[i].t) !== key) i--;
    let hi = -Infinity, lo = Infinity, n = 0;
    for (; i >= 0; i--) {
      hi = Math.max(hi, before[i].h); lo = Math.min(lo, before[i].l); n++;
      if (!same(i)) break;
    }
    return n ? { kind: `${key} range`, size: hi - lo, lo, hi } : null; // its low and high: the level a comparison moves
  }
  const hours = new Map();
  for (const r of before.filter((r) => r.t >= t - 24 * 3600000)) {
    const h = r.t - (r.t % 3600000), x = hours.get(h) || { hi: -Infinity, lo: Infinity };
    x.hi = Math.max(x.hi, r.h); x.lo = Math.min(x.lo, r.l); hours.set(h, x);
  }
  const ranges = [...hours.values()].map((x) => x.hi - x.lo);
  return ranges.length ? { kind: "1H range", size: ranges.reduce((a, b) => a + b, 0) / ranges.length } : null;
}
// one moment as a case: its path from t in the yardstick known at t, to its session window's end. null: unclean
function caseAt(ask, coin, t, key, side, max) {
  const back = ask.all(coin, t - 30 * 3600000, t), p0 = back.length ? back[back.length - 1].c : null;
  const y = yardstick(back, t, key);
  if (!y || !(y.size > 0)) return null; // a yardstick too small to be real
  const rows = ask.all(coin, t, t + AHEAD);
  const kz = K.kzOf(t), end = (rows.find((m) => K.kzOf(m.t) !== kz) || { t: Infinity }).t;
  const p = P.pathOf(rows, { t, p0, yard: y.size, side, until: end, max });
  return p && p.length ? { coin, t, day: K.berlin(t).day, path: p, yard: y } : null;
}
const r3 = (x) => (x == null ? x : +x.toFixed(3));
// a group of cases as it is shown: its count, its days, its fan and which came first
function groupOf(cases) {
  const paths = cases.map((c) => c.path);
  return {
    cases: cases.length,
    days: new Set(cases.map((c) => c.day)).size,
    fan: P.fan(paths).map((x) => ({ i: x.i, n: x.n, p10: r3(x.p10), p25: r3(x.p25), p50: r3(x.p50), p75: r3(x.p75), p90: r3(x.p90) })),
    first: P.grid(paths, TARGETS, STOPS),
  };
}
function ideaPaths({ db, idea, markets, windows, part = "study", split, max = 540 }) {
  const ask = minutesOf(db);
  const sp = split || H.load(), inPart = (t) => H.inPart(part, t, AHEAD, sp);
  const key = sessionOf(idea), side = idea.side === "short" ? -1 : 1, cases = [];
  let unclean = 0;
  for (const coin of markets) {
    for (const w of (windows && windows[coin]) || []) {
      if (!inPart(w.t)) continue;
      const c = caseAt(ask, coin, w.t, key, side, max);
      if (c) cases.push(c);
      else unclean++; // a yardstick too small to be real, or no minute after: unclean, counted
    }
  }
  return {
    yardstick: cases.length ? cases[0].yard.kind : null, side: side === 1 ? "long" : "short", unclean,
    ...groupOf(cases),
    _cases: cases, // for the comparisons and the range of luck: never shown as they are
  };
}

// ---- the comparisons on every figure (UPDATE-1.md Chapter 16, Part 2, "Three comparisons"): a figure matters only where
// it differs from them. For each case of the idea, up to `per` moments drawn from a seed:
//   normal  the same market, session window and minute of that window, the same kind of day (weekday or weekend),
//           within NEAR days, on a day the idea did not fire there
//   move    the same market and session window within NEAR days, on a day the idea did not fire there, where price
//           moved the same way over the last 30 minutes by a size within a quarter of the case's own (in percent)
// The third, a level moved at random, re-runs the search: it comes with the search language (U1-1)
const NEAR = 14, LOOK = 6 * M5;
const weekend = (t) => K.berlin(t).weekday >= 6;
function windowStart(t) {
  const kz = K.kzOf(t);
  let s = t;
  while (K.kzOf(s - M5) === kz && t - s < 12 * 3600000) s -= M5;
  return s;
}
function ideaComparisons({ db, idea, markets, windows, part = "study", split, seed = 1, per = 3, max = 540, paths }) {
  const ask = minutesOf(db);
  const five = db.prepare("SELECT t, c FROM agg WHERE pair=? AND tf='5m' AND t>=? AND t<? ORDER BY t");
  const sp = split || H.load(), inPart = (t) => H.inPart(part, t, AHEAD, sp);
  const key = sessionOf(idea), side = idea.side === "short" ? -1 : 1, rnd = P.rng(seed);
  const mine = paths || ideaPaths({ db, idea, markets, windows, part, split: sp, max });
  // the first moment the idea fired on each of a market's days. A comparison moment is left out only when the idea had
  // already fired at or before it that day: what was known then. Leaving out every day the idea fired at any time picked
  // the comparisons by what came after them (c16-s01: on a world with no edge, a structure idea's "normal moments" were
  // the days the structure never turned, so they rose 73 percent of the time against the idea's own 50)
  const fired = {};
  for (const m of markets) {
    fired[m] = new Map();
    for (const w of (windows && windows[m]) || []) { const d = K.berlin(w.t).day; if (!fired[m].has(d) || w.t < fired[m].get(d)) fired[m].set(d, w.t); }
  }
  const firedBy = (coin, t) => { const at = fired[coin].get(K.berlin(t).day); return at != null && at <= t; };
  const pick = (list) => {
    const out = [], left = [...list];
    while (out.length < per && left.length) out.push(left.splice(Math.floor(rnd() * left.length), 1)[0]);
    return out;
  };
  const normal = [], move = [], level = [];
  // the level the idea names: the first `where` with a side its checks look up (the Asia low), or none
  let named = null;
  const walk = (x) => { if (x && typeof x === "object") { if (!named && x.where && typeof x.where.key === "string" && /^(low|high)$/.test(x.where.side)) named = x.where; for (const v of Object.values(x)) walk(v); } };
  walk(idea.steps);
  for (const c of mine._cases) {
    const kz = K.kzOf(c.t), off = c.t - windowStart(c.t), wk = weekend(c.t);
    const free = (t) => K.kzOf(t) === kz && !firedBy(c.coin, t) && inPart(t);
    // 1. a normal moment
    const same = [];
    for (let d = -NEAR; d <= NEAR; d++) {
      const t = c.t + d * DAY;
      if (d && free(t) && t - windowStart(t) === off && weekend(t) === wk) same.push(t);
    }
    for (const t of pick(same)) { const x = caseAt(ask, c.coin, t, key, side, max); if (x) normal.push(x); }
    // 2. the same move without the idea: closes of 5m candles, a close at t is the candle that opened at t - 5m
    const closes = new Map(five.all(c.coin, c.t - (NEAR + 1) * DAY, c.t + (NEAR + 1) * DAY).map((r) => [r.t + M5, r.c]));
    const moveAt = (t) => { const a = closes.get(t - LOOK), b = closes.get(t); return a && b ? (b - a) / a : null; };
    const own = moveAt(c.t), like = [];
    if (own) {
      for (const [t] of closes) {
        if (Math.abs(t - c.t) > NEAR * DAY || !free(t)) continue;
        const m = moveAt(t);
        if (m && Math.sign(m) === Math.sign(own) && Math.abs(m) >= 0.75 * Math.abs(own) && Math.abs(m) <= 1.25 * Math.abs(own)) like.push(t);
      }
    }
    for (const t of pick(like)) { const x = caseAt(ask, c.coin, t, key, side, max); if (x) move.push(x); }
    // 3. a level that means nothing: where the idea names a session's high or low, that level moved by a seeded random 25
    // to 75 percent of the session's range, up or down. Its trigger: the first 5m close of the same session window that
    // trades through it the way a sweep does. If its paths look the same, the level adds nothing
    // The crossing must come with a move like the idea's own (as comparison 2): crossing a random level by a slow drift
    // compared a smaller move, not another level (c16-s03, a world where any fast move turns back). Up to twelve random
    // levels are tried, and up to `per` crossed by such a move are kept, as many as the other comparisons keep
    if (named && own) {
      const y = yardstick(ask.all(c.coin, c.t - 30 * 3600000, c.t), c.t, key);
      if (y && y.size > 0) {
        const L = named.side === "low" ? y.lo : y.hi, ws = windowStart(c.t), kzc = K.kzOf(c.t), mins = ask.all(c.coin, ws - M5, ws + AHEAD);
        const took = new Set();
        for (let k = 0; k < 12 && took.size < per; k++) {
          const u = (0.25 + 0.5 * rnd()) * (rnd() < 0.5 ? -1 : 1), F = L + u * y.size;
          const hit = mins.find((m) => K.kzOf(m.t + 60000) === kzc && (named.side === "low" ? m.l < F : m.h > F));
          if (!hit) continue;
          const t = Math.ceil((hit.t + 60000) / M5) * M5, mv = moveAt(t);
          if (!mv || Math.sign(mv) !== Math.sign(own) || Math.abs(mv) < 0.75 * Math.abs(own) || Math.abs(mv) > 1.25 * Math.abs(own)) continue;
          if (took.has(t)) continue; // two levels crossed at the same close are one moment
          const x = K.kzOf(t) === kzc && inPart(t) ? caseAt(ask, c.coin, t, key, side, max) : null;
          if (x) { level.push(x); took.add(t); }
        }
      }
    }
  }
  // each cell of which came first: the idea's share of target first beside each comparison's, each with its range of
  // luck from days. It differs only where its range touches neither comparison's
  const hits = (cases) => cases.map((c) => ({ day: c.day, hit: Object.fromEntries(TARGETS.flatMap((tg) => STOPS.map((st) => [`${tg}|${st}`, P.firstHit(c.path, tg, st).first === "target" ? 1 : 0]))) }));
  const H1 = hits(mine._cases), H2 = hits(normal), H3 = hits(move), H4 = hits(level);
  const share = (k) => (xs) => (xs.length ? xs.reduce((a, x) => a + x.hit[k], 0) / xs.length : null);
  const cells = [];
  for (const tg of TARGETS) {
    for (const st of STOPS) {
      const k = `${tg}|${st}`, one = (xs) => (xs.length ? P.luck(xs, share(k), { rounds: 200, seed }) : null);
      const a = one(H1), b = one(H2), c = one(H3), d = named ? one(H4) : null;
      const apart = (x, y) => x && y && (x.low > y.high || x.high < y.low);
      // it differs only where it stands apart from every comparison the idea has: the level's too when it names one
      cells.push({ target: tg, stop: st, idea: a, normal: b, move: c, level: d, differs: Boolean(apart(a, b) && apart(a, c) && (!named || apart(a, d))) });
    }
  }
  return { normal: groupOf(normal), move: groupOf(move), level: named ? groupOf(level) : null, cells, verdict: comparisonVerdict(cells, Boolean(named)), _normal: normal, _move: move, _level: level };
}

// what the comparisons say (UPDATE-1.md c16-s03): the move explains it when the idea stands apart from normal moments in
// some cell but from the same move in none, and the level adds nothing when it names a level and stands apart from the
// moved level in no cell. A cell stands apart when its range of luck touches neither range
function comparisonVerdict(cells, named) {
  const apart = (a, b) => Boolean(a && b && (a.low > b.high || a.high < b.low));
  const fromNormal = cells.some((c) => apart(c.idea, c.normal)), fromMove = cells.some((c) => apart(c.idea, c.move));
  return { moveExplains: fromNormal && !fromMove, levelAddsNothing: named ? !cells.some((c) => apart(c.idea, c.level)) : null };
}

// ---- the plain version (UPDATE-1.md Chapter 16, Part 2, "The plain version"): the simplest trade of the idea, try one
// of its family. In at the next 1m open after the trigger in his card's direction (long when none), stop and target one
// yardstick away, out at the window's end. Played by the engine's strict player (held to server/position_result.py by
// the shared strict cases), given the minutes to the expiry only: a trade it leaves open is closed at the last close
// before the expiry. The tick: the smallest price step of the 30 hours before the trigger. Each R with its day, the mean
// and the share won each with its range of luck from days
function plainTrades({ db, idea, markets, windows, part = "study", split, paths, max = 540, seed = 1 }) {
  const PP = require("../engine/position-play.js"), Sc = require("./scout.js");
  const ask = minutesOf(db);
  const mine = paths || ideaPaths({ db, idea, markets, windows, part, split, max });
  const side = idea.side === "short" ? -1 : 1, trades = [];
  for (const c of mine._cases) {
    const expiry = c.path[c.path.length - 1].t + 60000, yard = c.yard.size;
    const bars = ask.all(c.coin, c.t, expiry).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
    if (!bars.length) continue;
    const back = ask.all(c.coin, c.t - 30 * 3600000, c.t).map((r) => ({ open: r.o, high: r.h, low: r.l, close: r.c }));
    const tick = Sc.tickOf(back), entry = bars[0].open;
    if (!(tick > 0)) continue;
    const got = PP.play(bars, { side, entryTime: c.t, entry, stop: entry - side * yard, target: entry + side * yard, market: true }, [], { strict: true, tick });
    if (got.exit === "no trade" || got.exit === "unknown") continue;
    const R = got.exit === "open" ? (side * (bars[bars.length - 1].close - entry)) / yard : got.R;
    trades.push({ coin: c.coin, t: c.t, day: c.day, R, exit: got.exit === "open" ? "expiry" : got.exit, expiry, yard, tick });
  }
  const mean = (xs) => (xs.length ? xs.reduce((a, x) => a + x.R, 0) / xs.length : null);
  const won = (xs) => (xs.length ? xs.filter((x) => x.R > 0).length / xs.length : null);
  return {
    side: side === 1 ? "long" : "short", trades,
    days: new Set(trades.map((x) => x.day)).size,
    mean: trades.length ? P.luck(trades, mean, { seed }) : null,
    won: trades.length ? P.luck(trades, won, { seed }) : null,
  };
}

// ---- marking moments (UPDATE-1.md Chapter 16, Part 1, "I can also show it"): the engine's facts present at a moment he
// marks, as the checks the form offers with their values then; three marked moments give the checks they share, which
// he ticks into an idea (POST /ideas/form). Only facts that give a word or a direction: the session, and on each of
// 15m, 1h, 4h and 1d the swing direction, the last break's direction (internal), the EMA state and the last break's kind
const MOMENT_TFS = ["15m", "1h", "4h", "1d"];
function momentChecks(chart) {
  const out = [];
  if (chart && chart.session) out.push({ ref: { fact: "session" }, is: chart.session });
  for (const tf of MOMENT_TFS) {
    const f = chart && chart.tf && chart.tf[tf];
    if (!f) continue;
    for (const fact of ["swingBias", "internal", "ema"]) if (Number.isFinite(f[fact])) out.push({ ref: { tf, fact }, is: f[fact] });
    if (f.lastBreak && f.lastBreak.kind) out.push({ ref: { tf, fact: "lastBreak", field: "kind" }, is: f.lastBreak.kind });
  }
  return out;
}
// the checks every moment shares: the same fact with the same value at each, in the first moment's order
function sharedChecks(lists) {
  if (!lists.length) return [];
  const key = (c) => JSON.stringify(c.ref);
  return lists[0].filter((c) => lists.every((l) => l.some((x) => key(x) === key(c) && x.is === c.is)));
}

// ---- a case he says it missed (plan-additions A4): at the 5m close he points to, why the idea opened no window there.
// The step it waited on, each of its checks that fails with the value it found and what it wanted, by how much when it
// is a number, and the change that would let the case in. -> { found, window?, outside?, step, failed: [...] }
function whyNot({ db, index, idea, coin, t, parts = [] }) {
  const at = Math.ceil(t / M5) * M5, from = at - LEAD, c = source(db, index, coin, from, at + M5, from, at + M5);
  const h = K.handle(c, at), day = K.berlin(at).day;
  const got = R.run(h, idea, { from, to: at, windowsOnly: true });
  const that = got.events.find((e) => K.berlin(e.t).day === day && e.t <= at);
  if (that) return { found: true, window: that.t };
  const kz = K.kzOf(at);
  if (!idea.bind.windows.includes(kz)) return { found: false, outside: { at: kz, reads: idea.bind.windows } };
  // a window that opened later that day: said so (he looks back at a past Study day, the day is his to see whole)
  const dayEnd = at - (at % DAY) + 2 * DAY, c2 = source(db, index, coin, from, dayEnd, from, dayEnd);
  const later = R.run(K.handle(c2, dayEnd), idea, { from, to: dayEnd, windowsOnly: true }).events.find((e) => K.berlin(e.t).day === day && e.t > at);
  if (later) return { found: false, later: later.t };
  const step = got.state.step, chart = K.at(K.handle(c, at), at), kept = got.state.kept, side = idea.side || "long";
  const failed = [];
  for (const check of idea.steps[step].checks) {
    if (R.holds(check, chart, kept, side)) continue;
    const words = R.say({ steps: [{ checks: [check] }] }).replace(/^First, /, "").replace(/\.$/, "");
    const v = check.any ? null : R.value(check.ref, chart, kept, side);
    const out = { words, found: v };
    if (typeof v === "number" && typeof check.than === "number") {
      out.want = `${check.op} ${check.than}`;
      out.by = +Math.abs(v - check.than).toFixed(4);
      out.offer = { ...check, than: +v.toFixed(4) };
    } else if (typeof v === "number" && "within" in check) {
      out.want = `within ${check.within / 60000} minutes`;
      out.by = +((at - v - check.within) / 60000).toFixed(1);
      out.offer = { ...check, within: Math.ceil((at - v) / 60000) * 60000 };
    } else if ("is" in check) {
      out.want = check.is;
      if (v != null) out.offer = { ...check, is: v };
    } else if ("exists" in check) out.want = check.exists ? "to be there" : "to be absent";
    failed.push(out);
  }
  // every check held: its window for this value opened before (once a leg, a gap)
  if (!failed.length && idea.once) return { found: false, step, part: parts[step] ?? step, failed, once: R.value(idea.once, chart, kept, side) };
  return { found: false, step, part: parts[step] ?? step, failed };
}

// his examples kept as fixtures (plan-additions A4): each { coin, t, want: "in" | "out" }. The idea must still open a
// window on that market's Berlin day for each one he confirmed, and none for each he refused. -> the ones it breaks
function checkFixtures({ history, index, idea, fixtures }) {
  const db = openHistory(history), broken = [];
  try {
    for (const f of fixtures || []) {
      const day = K.berlin(f.t).day, a = Math.max(0, f.t - LEAD), b = f.t + DAY;
      const c = source(db, index, f.coin, a, b, a, b);
      const has = R.run(K.handle(c, b), idea, { from: a, to: b, windowsOnly: true }).events.some((e) => K.berlin(e.t).day === day);
      if (has !== (f.want === "in")) broken.push({ ...f, now: has ? "in" : "out" });
    }
  } finally {
    db.close();
  }
  return broken;
}

// the kept counts, in the index file beside the facts
function readKept(index, fp) {
  if (!index) return null;
  try {
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(index, { readOnly: true });
    try {
      const row = db.prepare("SELECT body FROM counts WHERE fingerprint=?").get(fp);
      return row ? JSON.parse(row.body) : null;
    } finally {
      db.close();
    }
  } catch {
    return null; // no index or no counts yet
  }
}
function keep(index, fp, answer) {
  if (!index) return;
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(index);
  try {
    db.exec("CREATE TABLE IF NOT EXISTS counts (fingerprint TEXT PRIMARY KEY, body TEXT NOT NULL)");
    db.prepare("INSERT OR REPLACE INTO counts VALUES (?, ?)").run(fp, JSON.stringify(answer));
  } finally {
    db.close();
  }
}

if (require.main === module) {
  const [what, file] = process.argv.slice(2);
  const q = JSON.parse(require("fs").readFileSync(file, "utf8"));
  const say = (x) => process.stdout.write(JSON.stringify(x) + "\n");
  if (what === "count") say(count({ ...q, onProgress: (p) => say({ progress: p }) }));
  else say({ examples: examples(q) });
}
module.exports = { count, examples, ideaExamples, readingsDiffer, comparisonVerdict, ideaWindows, whyNot, ideaFacts, ideaPaths, ideaComparisons, plainTrades, momentChecks, sharedChecks, windowStart, yardstick, sessionOf, HORIZONS, openHistory, checkFixtures, loosened, fingerprint, codeHash, CODE_FILES, EDGE };
