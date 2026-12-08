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
