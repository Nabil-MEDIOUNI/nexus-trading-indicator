// D172, the trader (2026-10-22): "it's been 2 days now, I didn't see any trade enter ... I'm not sure if you're breaking my system
// or you're improving it". The live detector against the backtest of the same setups on the same days: the detector replayed at
// the end of each day (it reads yesterday's and today's windows, so every trade of a day is seen), each trade it takes set beside
// the Backtest list (04_setups/found.json) by coin, setup, side and order minute. Both must hold the same trades:
//   same      in both, with the same entry, stop and target
//   differ    in both, at another price
//   liveOnly  the detector took it and it closed, the backtest has none (the detector reads a rule otherwise)
//   stillOpen the detector took it and it runs on past the backtest's data: the backtest keeps only trades that ended (no time exit)
//   btOnly    the backtest has it, the detector did not take it (a missed trade)
//   unfilled  a limit order the detector placed that never filled (D173): no trade, and none in the backtest either
//     node cockpit/tools/live-vs-backtest.js [--days 5] [--to <ms>] [--coins BTC,SOL] [--out file.json]
"use strict";
const fs = require("fs"), path = require("path");
const D = require("./detect-live.js");
const T = require("./find-setups.js");

const DAY = 864e5, MIN = 60000;
const a = process.argv.slice(2), arg = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
const SET = process.env.NEXUS_SETUPS_DIR || path.join(__dirname, "..", "research", "autopsy", "04_setups"); // a test folder of setups and their trades
const bt = JSON.parse(fs.readFileSync(path.join(SET, "found.json"), "utf8"));
const keys = new Set(JSON.parse(fs.readFileSync(path.join(SET, "setups.json"), "utf8")).setups.map((s) => String(s.key).toLowerCase()));
// a backtest trade is found|COIN|ORDER|SIDE|TAG (base C's tags a1 to a5 are the setups C1 to C5), a live one live|COIN|autopsy|KEY|ORDER|SIDE
const keyOf = (id) => { const p = String(id).split("|"), t = (p[0] === "live" ? p[3] : p[p.length - 1]).toLowerCase(); return /^a\d+$/.test(t) ? "c" + t.slice(1) : t; };
// the backtest covers its trades up to the last one it holds: compare only the days both cover
const btEnd = +arg("--to", Math.max(...bt.map((x) => x.orderAt)));
const days = +arg("--days", 5), from = btEnd - days * DAY;
// the research data's end: a trade still running then is not in the backtest (it keeps the trades that ended)
const DATA = process.env.AUTOPSY_OUT || path.join(process.env.LOCALAPPDATA || require("os").homedir(), "nexus-cockpit", "research", "autopsy-v3");
const dataEnd = (() => { try { return Math.max(...fs.readdirSync(DATA).filter((f) => /^baseL-.*\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")).to || 0)); } catch (e) { return btEnd; } })();
const coins = arg("--coins") ? arg("--coins").split(",") : T.COINS;
const said = (x) => +(+x).toPrecision(6);
const sig = (x) => `${x.coin}|${keyOf(x.id)}|${x.side}|${x.orderAt}`;

const live = new Map();
const t0 = Date.now();
// the detector at each day's end (UTC), and once at the backtest's end
for (let now = from - (from % DAY) + DAY; ; now += DAY) {
  const at = Math.min(now, btEnd + 5 * MIN);
  const res = D.run({ coins, now: at });
  for (const f of res.findings) {
    if (!f.entry || !(f.orderAt >= from && f.orderAt <= btEnd)) continue; // trades only, inside the span both cover
    if (String(f.id).split("|")[2] !== "autopsy") continue;
    if (!keys.has(keyOf(f.id))) continue;
    live.set(sig(f), f);
  }
  if (res.errors.length) console.error(res.errors.join("\n"));
  if (at >= btEnd) break;
}
const back = new Map(bt.filter((x) => x.orderAt >= from && x.orderAt <= btEnd && coins.includes(x.coin) && keys.has(keyOf(x.id))).map((x) => [sig(x), x]));
const out = { from, to: btEnd, same: 0, differ: [], liveOnly: [], stillOpen: [], btOnly: [], unfilled: [], seconds: 0 };
for (const [k, f] of live) {
  const b = back.get(k);
  if (f.live && f.live.state === "expired") { if (b) out.btOnly.push(k); else out.unfilled.push(k); continue; } // an order that never filled
  if (!b) { (f.result && f.result.at && f.result.at <= dataEnd ? out.liveOnly : out.stillOpen).push(k); continue; }
  if (said(b.entry) !== said(f.entry) || said(b.stop) !== said(f.stop) || said(b.target) !== said(f.target)) out.differ.push({ k, live: [f.entry, f.stop, f.target], backtest: [b.entry, b.stop, b.target] });
  else out.same++;
}
for (const k of back.keys()) if (!live.has(k)) out.btOnly.push(k);
out.seconds = Math.round((Date.now() - t0) / 1000);
const clock = (t) => new Date(t).toISOString().slice(0, 16);
console.log(JSON.stringify({ span: `${clock(from)} to ${clock(btEnd)} UTC`, live: live.size, backtest: back.size, same: out.same, differ: out.differ.length, liveOnly: out.liveOnly.length, stillOpen: out.stillOpen.length, unfilled: out.unfilled.length, btOnly: out.btOnly.length, seconds: out.seconds }));
if (arg("--out")) fs.writeFileSync(arg("--out"), JSON.stringify(out, null, 1));
