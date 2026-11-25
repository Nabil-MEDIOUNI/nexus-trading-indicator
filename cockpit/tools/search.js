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
function source(db, index, coin, a, b, from, to) {
  const c = X.candles(db, coin, a, b);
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

function examples({ history, index, setup, markets, from, to, n = 3, seed = 1, budgetMs = 5000, part, hold, split }) {
  // examples are what he is shown: Study only, when the history is split (PLAN.md Chapter 2)
  if (part != null && part !== "study") throw new Error("examples come from Study only");
  const keepIn = partFilter(part, hold, split);
  const t0 = performance.now(), db = openHistory(history);
  // every month of every market, in an order the seed sets: a small generator, the same order on every machine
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
module.exports = { count, examples, fingerprint, codeHash, CODE_FILES };
