// The live detector: every few minutes, from the Kraken history the keeper keeps current, each setup of cockpit/setups/setups.json
// runs on the recent closed candles of every market. The server (live_detect.py) runs this and imports what it prints under the
// source "live", so the page can raise Forming and Entry alerts and Live shows the open trades.
//
// A setup in setups.json names the module that reads it:
//   { "key": "s1", "name": "The setup's name", "module": "cockpit/setups/<setup>/live.js", "n": 120, "win": 0.58 }
//   module   a path from the repo's root. It exports scan({ coin, candles, now, since, setup }) -> [trade] where a trade is
//            { key, side, orderAt, entry, stop, target, facts, live: { state, since }, result, tf, kz, touchAt, plan, endsAt }
//            and live.state is "near", "forming", "entry", "active", "closed" or "expired". The same module runs the setup's
//            backtest, so the backtest, the forward test and Live give the same trades (tools/live-vs-backtest.js checks it)
//   n, win   what the setup did in its backtest, for the label of a trade that fires while another one of the coin is open
// With no setup in the file the detector is idle and reads nothing.
//   node cockpit/tools/detect-live.js [--coins BTC,ETH] [--now <ms>] [--since <ms>]   prints { at, trades, errors }
"use strict";
require("./clock.js"); // the time of day from the test world's clock when the server runs one (PLAN.md Chapter 15)
const path = require("path"), fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const T = require("./history-candles.js");

const MIN = 60000, M5 = 5 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
const ROOT = path.join(__dirname, "..", "..");
const SETUPS_FILE = process.env.NEXUS_SETUPS_FILE || path.join(__dirname, "..", "setups", "setups.json");

// every graduated system's own setups file (data/systems/<id>/setups.json, server/system_rules.py): its rules run beside
// the setups of setups.json, each trade tagged with its system
const SYSTEMS_DIR = process.env.NEXUS_SYSTEMS_DIR || "";
function systemFiles() {
  if (!SYSTEMS_DIR) return [];
  try { return fs.readdirSync(SYSTEMS_DIR).map((d) => path.join(SYSTEMS_DIR, d, "setups.json")).filter((f) => fs.existsSync(f)); } catch (e) { return []; }
}

// the setups of the file and of every system, each with its module loaded (a setup whose module cannot load is said in the run's errors)
function setupsOf(file = SETUPS_FILE, systems = file === SETUPS_FILE ? systemFiles() : []) {
  let list = [];
  for (const f of [file, ...systems]) {
    try { list = list.concat(JSON.parse(fs.readFileSync(f, "utf8")).setups || []); } catch (e) { /* a file that cannot be read adds no setup */ }
  }
  return list.map((s) => {
    // a system's rule is never loaded here: it runs in its own fenced process with this market's candles only (rule-host.js)
    if (s.system) return { setup: s, rule: path.resolve(ROOT, String(s.module || "")) };
    try { return { setup: s, mod: require(path.resolve(ROOT, String(s.module || ""))) }; } catch (e) { return { setup: s, error: `${s.key}: its module cannot be read (${e.message})` }; }
  });
}

// the closed candles of a coin up to `now`, with the warm up the engines need. A candle is closed when its last minute is
// stored, not when the clock passed its end: a candle read before the keeper stored its last minute would give a wrong close
function candlesOf(db, coin, now) {
  let cov = null; try { cov = db.prepare("SELECT MAX(t1) AS t FROM span WHERE pair=?").get(coin); } catch (e) { cov = null; } // a store without spans: the clock
  const end = cov && cov.t ? Math.min(now, cov.t) : now;
  const closed = (tf, from, ms) => T.load(db, coin, tf, from, now).filter((b) => b.time + ms <= end);
  const m1q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  return {
    b5: closed("5m", now - 50 * DAY, M5), b15: closed("15m", now - 70 * DAY, 15 * MIN), b1h: closed("1h", now - 140 * DAY, HOUR),
    htf: { "4h": closed("4h", now - 430 * DAY, 4 * HOUR), "1d": closed("1d", now - 610 * DAY, DAY), "1w": closed("1w", now - 1600 * DAY, 7 * DAY) },
    minutes: (a, z) => m1q.all(coin, a, Math.min(z, now)).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c })),
  };
}

// each system rule's time in this run: a rule that runs too long is stopped for the rest of the run, so one rule never
// keeps the other systems' trades from Live (a review, 2026-11-23: 73 markets of a hanging rule outran the whole run)
const RULE_BUDGET = 240000, RULE_TIMEOUT = Number(process.env.NEXUS_RULE_TIMEOUT) || 60000, spent = new Map(), stopped = new Set();

// a trade of the live list
function liveTrade(coin, setup, f) {
  const own = { coin, source: "live", setup: setup.name || setup.key, id: `live|${coin}|${setup.key}|${f.key}` };
  // a system's row: the host's fields come last, a rule's row never names another market, system or setup
  if (setup.system) return Object.assign({ tf: "5m" }, f, own, { system: setup.system });
  return Object.assign({ coin, tf: "5m", source: "live", setup: setup.name || setup.key }, f, { id: own.id });
}

// every trade of one coin: each setup's own, then the label of a trade that fires while another trade of the coin is open
function scan(coin, c, now, from, setups = setupsOf(), errors = []) {
  const out = [];
  // two days back, or back to the last run when the computer slept longer (14 days at most: the candles reach 50)
  const since = Math.max(now - 14 * DAY, Math.min(now - 2 * DAY, Number.isFinite(from) ? from : Infinity));
  for (const { setup, mod, rule } of setups) {
    if (rule) {
      if (stopped.has(rule)) continue;
      const H = require("./rule-host.js"), t0 = Date.now(), left = RULE_BUDGET - (spent.get(rule) || 0);
      const job = { coin, from: since, to: now, candles: H.pack(c, H.readsMinutes(rule) ? since - 2 * DAY : NaN, now) };
      const got = H.run(rule, { key: setup.key, name: setup.name }, [job], Math.max(1000, Math.min(RULE_TIMEOUT, left))), r = got.error ? got : got.results[0];
      spent.set(rule, (spent.get(rule) || 0) + Date.now() - t0);
      if (got.error === "the rule ran too long" || spent.get(rule) >= RULE_BUDGET) {
        stopped.add(rule);
        errors.push(`${setup.key}: stopped for this run, it ran too long`);
      }
      if (r.error) { errors.push(`${coin} ${setup.key}: ${r.error}`); continue; }
      for (const f of r.rows) out.push(liveTrade(coin, setup, f));
      continue;
    }
    if (!mod || typeof mod.scan !== "function") continue;
    for (const f of mod.scan({ coin, candles: c, now, since, setup }) || []) if (f && f.key != null) out.push(liveTrade(coin, setup, f));
  }
  const stats = Object.fromEntries(setups.map(({ setup }) => [setup.name || setup.key, setup]));
  // another trade of this coin is open when a row fires: a label, never a gate
  const open = out.filter((f) => f.live && (f.live.state === "entry" || f.live.state === "active") && f.entry > 0).sort((a, b) => a.orderAt - b.orderAt);
  const berlin = (t) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date(t));
  for (const f of out) {
    if (!f.live || f.live.state === "closed" || !f.entry) continue;
    const other = open.find((g) => g !== f && g.orderAt < f.orderAt);
    if (!other) continue;
    const mine = stats[f.setup], theirs = stats[other.setup], known = mine && theirs && Number.isFinite(mine.win) && Number.isFinite(theirs.win);
    f.busy = { setup: other.setup, since: other.orderAt, higherWin: known ? mine.win > theirs.win : null, longerBacktest: known ? mine.n > theirs.n : null };
    const cmp = known ? ` This setup has the ${mine.win > theirs.win ? "higher" : "lower"} win rate (${Math.round(100 * mine.win)} against ${Math.round(100 * theirs.win)} percent) and the ${mine.n > theirs.n ? "longer" : "shorter"} backtest (${mine.n} against ${theirs.n} trades).` : "";
    f.facts = (f.facts || []).concat([{ t: f.orderAt, text: `Another trade of this coin is open: ${other.setup}, since ${berlin(other.orderAt)} Berlin.${cmp}`.slice(0, 300) }]);
  }
  return out;
}

// nothing to detect: no setup in the file, so no candle is read
const idle = (setups = setupsOf()) => !setups.length;

function run(opts = {}) {
  const setups = opts.setups || setupsOf(), now = opts.now || Date.now();
  if (idle(setups)) return { at: now, trades: [], errors: [], idle: "no setup to run" };
  const errors = setups.filter((s) => s.error).map((s) => s.error), trades = [];
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  try {
    for (const coin of opts.coins || T.COINS) {
      try { trades.push(...scan(coin, candlesOf(db, coin, now), now, opts.since, setups, errors)); } catch (e) { errors.push(`${coin}: ${e.message}`); }
    }
  } finally { db.close(); }
  return { at: now, trades, errors };
}

if (require.main === module) {
  const a = process.argv.slice(2), get = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : null);
  const res = run({ coins: get("--coins") ? get("--coins").split(",") : undefined, now: get("--now") ? +get("--now") : undefined, since: get("--since") ? +get("--since") : undefined });
  process.stdout.write(JSON.stringify(res));
}
module.exports = { scan, run, candlesOf, idle, setupsOf };
