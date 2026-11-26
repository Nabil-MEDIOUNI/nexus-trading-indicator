// The live detector against the backtest of the same setups on the same days: the detector replayed at the end of each day (it
// reads yesterday's and today's windows, so every trade of a day is seen), each trade it takes set beside the backtest list
// (found.json beside setups.json: the trades each setup's module gives over the history, { coin, setup, side, orderAt, entry,
// stop, target, result }) by coin, setup, side and order minute. Both must hold the same trades:
//   same      in both, with the same entry, stop and target
//   differ    in both, at another price
//   liveOnly  the detector took it and it closed, the backtest has none (the detector reads a rule otherwise)
//   stillOpen the detector took it and it runs on past the backtest's data: the backtest keeps only trades that ended
//   btOnly    the backtest has it, the detector did not take it (a missed trade)
//   unfilled  a limit order the detector placed that never filled: no trade, and none in the backtest either
//     node cockpit/tools/live-vs-backtest.js [--days 5] [--to <ms>] [--coins BTC,SOL] [--out file.json]
"use strict";
require("./clock.js"); // the time of day from the test world's clock when the server runs one (PLAN.md Chapter 15)
const fs = require("fs"), path = require("path");
const D = require("./detect-live.js");
const T = require("./history-candles.js");

const DAY = 864e5, MIN = 60000;
const a = process.argv.slice(2), arg = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);

// --ideas: an idea's windows (PLAN.md Chapter 3, c3-003). Live (condition-live.js windows on the detector's candles as they
// stood) replayed at each day's end against the scout (search.js ideaWindows) on the same span, one for one:
//   same       in both, at the same close
//   liveOnly   Live saw a window the scout has not
//   scoutOnly  the scout has a window Live never saw
//   late       a window Live first saw at a later replay than the first one after its close (it came in hindsight)
//     node live-vs-backtest.js --ideas <ideas.json: [{ name, idea }]> --from <ms> --to <ms> [--coins BTC,SOL]
function ideas({ db, list, coins, from, to }) {
  const CL = require("./condition-live.js"), S = require("./search.js");
  const out = { same: 0, liveOnly: [], scoutOnly: [], late: [] };
  for (const { name, idea } of list) {
    for (const coin of coins) {
      const scout = new Set(S.ideaWindows(db, null, coin, idea, from, to).map((w) => w.t)), live = new Map();
      for (let now = from - (from % DAY) + DAY; ; now += DAY) {
        const at = Math.min(now, to);
        for (const w of CL.windows({ candles: D.candlesOf(db, coin, at), now: at, since: from, setup: { idea, since: from } })) {
          if (live.has(w.t)) continue;
          live.set(w.t, at);
          // the first replay at or after its close must see it: one seen only later appeared in hindsight
          const first = Math.min(to, w.t - (w.t % DAY) + DAY);
          if (at > first) out.late.push(`${name}|${coin}|${w.t}`);
        }
        if (at >= to) break;
      }
      for (const t of live.keys()) if (scout.has(t)) out.same++; else out.liveOnly.push(`${name}|${coin}|${t}`);
      for (const t of scout) if (!live.has(t)) out.scoutOnly.push(`${name}|${coin}|${t}`);
    }
  }
  return out;
}
if (require.main === module && a.includes("--ideas")) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || T.HISTORY, { readOnly: true });
  const got = ideas({ db, list: JSON.parse(fs.readFileSync(arg("--ideas"), "utf8")), coins: arg("--coins") ? arg("--coins").split(",") : T.COINS, from: +arg("--from"), to: +arg("--to") });
  db.close();
  console.log(JSON.stringify({ same: got.same, liveOnly: got.liveOnly.length, scoutOnly: got.scoutOnly.length, late: got.late.length }));
  process.exit(got.liveOnly.length || got.scoutOnly.length || got.late.length ? 1 : 0);
}
const SET = process.env.NEXUS_SETUPS_DIR || path.join(__dirname, "..", "setups"); // a test folder of setups and their trades
const read = (name) => { try { return JSON.parse(fs.readFileSync(path.join(SET, name), "utf8")); } catch (e) { return null; } };
const setups = ((read("setups.json") || {}).setups) || [], bt = read("found.json");
// the platform as it starts has no setup and no backtest of one: nothing to set beside each other
if (!setups.length || !Array.isArray(bt) || !bt.length) {
  console.log(JSON.stringify({ same: 0, differ: 0, liveOnly: 0, btOnly: 0, note: !setups.length ? "no setup: nothing to compare" : "no backtest of the setups (found.json): nothing to compare" }));
  process.exit(0);
}
const names = new Set(setups.map((s) => s.name || s.key));
// the backtest covers its trades up to the last one it holds: compare only the days both cover
const btEnd = +arg("--to", Math.max(...bt.map((x) => x.orderAt)));
const days = +arg("--days", 5), from = btEnd - days * DAY;
// the backtest's data ends with its last exit: a trade still running then is not in it (it keeps the trades that ended)
const dataEnd = Math.max(btEnd, ...bt.map((x) => (x.result && x.result.at) || 0));
const coins = arg("--coins") ? arg("--coins").split(",") : T.COINS;
const said = (x) => +(+x).toPrecision(6);
const sig = (x) => `${x.coin}|${x.setup}|${x.side}|${x.orderAt}`;

const live = new Map();
const t0 = performance.now(); // how long it took: the system's clock, never the test world's
// the detector at each day's end (UTC), and once at the backtest's end
for (let now = from - (from % DAY) + DAY; ; now += DAY) {
  const at = Math.min(now, btEnd + 5 * MIN);
  const res = D.run({ coins, now: at });
  for (const f of res.trades) {
    if (!f.entry || !(f.orderAt >= from && f.orderAt <= btEnd)) continue; // trades only, inside the span both cover
    if (!names.has(f.setup)) continue;
    live.set(sig(f), f);
  }
  if (res.errors.length) console.error(res.errors.join("\n"));
  if (at >= btEnd) break;
}
const back = new Map(bt.filter((x) => x.orderAt >= from && x.orderAt <= btEnd && coins.includes(x.coin) && names.has(x.setup)).map((x) => [sig(x), x]));
const out = { from, to: btEnd, same: 0, differ: [], liveOnly: [], stillOpen: [], btOnly: [], unfilled: [], seconds: 0 };
for (const [k, f] of live) {
  const b = back.get(k);
  if (f.live && f.live.state === "expired") { if (b) out.btOnly.push(k); else out.unfilled.push(k); continue; } // an order that never filled
  if (!b) { (f.result && f.result.at && f.result.at <= dataEnd ? out.liveOnly : out.stillOpen).push(k); continue; }
  if (said(b.entry) !== said(f.entry) || said(b.stop) !== said(f.stop) || said(b.target) !== said(f.target)) out.differ.push({ k, live: [f.entry, f.stop, f.target], backtest: [b.entry, b.stop, b.target] });
  else out.same++;
}
for (const k of back.keys()) if (!live.has(k)) out.btOnly.push(k);
out.seconds = Math.round((performance.now() - t0) / 1000);
const clock = (t) => new Date(t).toISOString().slice(0, 16);
console.log(JSON.stringify({ span: `${clock(from)} to ${clock(btEnd)} UTC`, live: live.size, backtest: back.size, same: out.same, differ: out.differ.length, liveOnly: out.liveOnly.length, stillOpen: out.stillOpen.length, unfilled: out.unfilled.length, btOnly: out.btOnly.length, seconds: out.seconds }));
if (arg("--out")) fs.writeFileSync(arg("--out"), JSON.stringify(out, null, 1));
