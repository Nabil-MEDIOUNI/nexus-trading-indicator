// The live detector: every few minutes, from the Kraken history the keeper keeps current, each setup of cockpit/setups/setups.json
// runs on the recent closed candles of every market. The server (live_detect.py) runs this and imports what it prints under the
// source "live", so the page can raise Forming and Entry alerts and Live shows the open trades.
//
// A setup in setups.json names the module that reads it:
//   { "key": "s1", "name": "The setup's name", "module": "cockpit/setups/<setup>/live.js", "n": 120, "win": 0.58 }
//   module   a path from the repo's root. It exports scan({ coin, candles, now, since, setup, market }) -> [trade] where a trade is
//            { key, side, orderAt, entry, stop, target, facts, live: { state, since }, result, tf, kz, touchAt, plan, endsAt }
//            and live.state is "near", "forming", "entry", "active", "closed" or "expired". The same module runs the setup's
//            backtest, so the backtest, the forward test and Live give the same trades (tools/live-vs-backtest.js checks it).
//            market(coin) gives another coin's candles as they stood at `now`, for a setup that chooses among coins
//            wakeAt({ now, setup }) -> [ms], optional: the moments the setup needs a run at (printed as wake)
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

// the setups of the file, each with its module loaded (a setup whose module cannot load is said in the run's errors)
function setupsOf(file = SETUPS_FILE) {
  let list = [];
  try { list = JSON.parse(fs.readFileSync(file, "utf8")).setups || []; } catch (e) { list = []; }
  return list.map((s) => {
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
    storedTo: end, // the coin's minutes are stored to here: a minute before it with no row had no trade
  };
}

// a trade of the live list
function liveTrade(coin, setup, f) {
  return Object.assign({ coin, tf: "5m", source: "live", setup: setup.name || setup.key }, f, { id: `live|${coin}|${setup.key}|${f.key}` });
}

// every trade of one coin: each setup's own, then the label of a trade that fires while another trade of the coin is open
function scan(coin, c, now, from, setups = setupsOf(), market) {
  const out = [];
  // two days back, or back to the last run when the computer slept longer (14 days at most: the candles reach 50)
  const since = Math.max(now - 14 * DAY, Math.min(now - 2 * DAY, Number.isFinite(from) ? from : Infinity));
  for (const { setup, mod } of setups) {
    if (!mod || typeof mod.scan !== "function") continue;
    for (const f of mod.scan({ coin, candles: c, now, since, setup, market }) || []) if (f && f.key != null) out.push(liveTrade(coin, setup, f));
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

// another coin's candles at `now`, each coin read once a run
function marketOf(db, now, cache = new Map()) {
  return (coin) => {
    if (!cache.has(coin)) cache.set(coin, candlesOf(db, coin, now));
    return cache.get(coin);
  };
}

// nothing to detect: no setup in the file, so no candle is read
const idle = (setups = setupsOf()) => !setups.length;

function run(opts = {}) {
  const setups = opts.setups || setupsOf(), now = opts.now || Date.now();
  if (idle(setups)) return { at: now, trades: [], errors: [], idle: "no setup to run" };
  const errors = setups.filter((s) => s.error).map((s) => s.error), trades = [];
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  try {
    const market = marketOf(db, now);
    for (const coin of opts.coins || T.COINS) {
      try { trades.push(...scan(coin, market(coin), now, opts.since, setups, market)); } catch (e) { errors.push(`${coin}: ${e.message}`); }
    }
  } finally { db.close(); }
  return { at: now, trades, errors, wake: wakeOf(setups, now) };
}

// the moments a setup asks a run at (its module's wakeAt, an order minute), the next day's, soonest first. The server runs
// the detector once more 20 seconds after each, so an order due at a minute is told within seconds of it
function wakeOf(setups, now) {
  const out = new Set();
  for (const { setup, mod } of setups) {
    if (!mod || typeof mod.wakeAt !== "function") continue;
    try { for (const t of mod.wakeAt({ now, setup }) || []) if (Number.isFinite(t) && t > now && t <= now + DAY) out.add(t); } catch (e) { /* no wake: the 5m runs still read it */ }
  }
  return [...out].sort((a, b) => a - b);
}

if (require.main === module) {
  const a = process.argv.slice(2), get = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : null);
  const res = run({ coins: get("--coins") ? get("--coins").split(",") : undefined, now: get("--now") ? +get("--now") : undefined, since: get("--since") ? +get("--since") : undefined });
  process.stdout.write(JSON.stringify(res));
}
module.exports = { scan, run, candlesOf, marketOf, idle, setupsOf, wakeOf };
