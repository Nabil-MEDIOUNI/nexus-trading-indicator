#!/usr/bin/env node
// Builds the population of zone-free sweep setups (no gate) on the Binance cache with every fact attached,
// then screens single and paired conditions on the older 70 percent and the newer 30 percent.
//   node research_sweep.js --dump pop.json          build the population
//   node research_sweep.js --screen pop.json        screen conditions from a saved population
// Fees are re-applied per trade from rGross and the risk share, so any fee can be tested offline.

const fs = require("fs");
const path = require("path");
const E = require("../engine.js");
const S = require("../setups.js");

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const DAYS = +opt("days", 700);
const FEE = +opt("fee", 0.0005);
const CACHE = path.join(__dirname, "..", ".cache");
const today = new Date().toISOString().slice(0, 10);
const INTERVAL = { m5: "5m", m15: "15m", h1: "1h", h4: "4h", d: "1d" };

function load(coin) {
  const htf = Math.max(DAYS + 60, 120), o = {};
  for (const k of Object.keys(INTERVAL)) {
    const days = k === "m5" || k === "m15" ? DAYS : htf;
    o[k] = JSON.parse(fs.readFileSync(path.join(CACHE, `${coin}_${INTERVAL[k]}_${days}_${today}.json`), "utf8")).slice(0, -1);
  }
  return o;
}

function build(overrides) {
  const all = [];
  for (const coin of E.WATCHLIST) {
    const c = S.prepare(load(coin), Object.assign({ gateMode: "none", fee: FEE }, overrides));
    for (const s of S.scan(c, S.STYLES).setups) { s.coin = coin; all.push(s); }
  }
  return all;
}

const net = (t, fee) => (t.outcome === "open" ? 0 : t.rGross - 2 * fee * t.entry / (Math.abs(t.entry - t.stop)));
function stats(list, fee) {
  const r = list.filter((t) => t.outcome !== "open");
  const n = r.length;
  if (!n) return { n: 0, exp: 0, gross: 0, wr: 0, se: 0 };
  const xs = r.map((t) => net(t, fee)), m = xs.reduce((a, b) => a + b, 0) / n;
  const se = n > 1 ? Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1)) / Math.sqrt(n) : 0;
  return { n, exp: m, gross: r.reduce((a, t) => a + t.rGross, 0) / n, wr: r.filter((t) => t.outcome === "win").length / n, se };
}
const f2 = (x) => (x >= 0 ? "+" : "") + x.toFixed(2);

// candidate conditions, all known at the confirmation candle
const C = {
  "London": (t) => t.sess === "London", "NY AM": (t) => t.sess === "NYAM", "NY PM": (t) => t.sess === "NYPM",
  "long": (t) => t.dir === 1, "short": (t) => t.dir === -1,
  "15m confirm": (t) => t.execTf === "m15", "5m confirm": (t) => t.execTf === "m5",
  "1H swing agrees": (t) => t.facts.h1Sw === t.dir, "1H swing against": (t) => t.facts.h1Sw === -t.dir,
  "4H swing agrees": (t) => t.facts.h4Sw === t.dir, "4H swing against": (t) => t.facts.h4Sw === -t.dir,
  "Daily swing agrees": (t) => t.facts.dSw === t.dir, "Daily swing against": (t) => t.facts.dSw === -t.dir,
  "D+4H+1H swing agree": (t) => t.facts.dSw === t.dir && t.facts.h4Sw === t.dir && t.facts.h1Sw === t.dir,
  "D+4H+1H swing against": (t) => t.facts.dSw === -t.dir && t.facts.h4Sw === -t.dir && t.facts.h1Sw === -t.dir,
  "1H internal agrees": (t) => t.facts.h1Int === t.dir, "1H internal against": (t) => t.facts.h1Int === -t.dir,
  "4H internal agrees": (t) => t.facts.h4Int === t.dir, "4H internal against": (t) => t.facts.h4Int === -t.dir,
  "15m EMA agrees": (t) => t.facts.ema15 === t.dir, "15m EMA against": (t) => t.facts.ema15 === -t.dir, "15m EMA neutral": (t) => t.facts.ema15 === 0,
  "5m EMA agrees": (t) => t.facts.ema5 === t.dir, "5m EMA against": (t) => t.facts.ema5 === -t.dir,
  "4H EMA agrees": (t) => t.facts.ema4h === t.dir, "4H EMA against": (t) => t.facts.ema4h === -t.dir,
  "no EMA against": (t) => t.facts.ema15 !== -t.dir && t.facts.ema5 !== -t.dir,
  "reward 2R or more": (t) => t.rewardR >= 2, "reward under 2R": (t) => t.rewardR < 2,
  "stop 0.4% or wider": (t) => t.riskPct >= 0.004, "stop 0.8% or wider": (t) => t.riskPct >= 0.008, "stop under 0.4%": (t) => t.riskPct < 0.004,
  "sweep hit Daily/4H level": (t) => t.confluences.includes("sweep reached a previous Daily or 4H level"),
  "prev close away from swept side": (t) => t.confluences.includes("previous killzone closed away from the swept side"),
  "target Asia/prev killzone extreme": (t) => /high$|low$/.test(t.targetKind) && !/Daily|4H/.test(t.targetKind),
  "target previous Daily": (t) => /Daily/.test(t.targetKind), "target previous 4H": (t) => /4H/.test(t.targetKind),
  "scenario swept back inside": (t) => /swept/.test(t.scenario || ""), "scenario broke, holding": (t) => /broke/.test(t.scenario || ""),
};

function screen(pop, cut) {
  const older = pop.filter((t) => t.time < cut), newer = pop.filter((t) => t.time >= cut);
  const rows = [];
  const names = Object.keys(C);
  const evalCond = (label, fn) => {
    const a = stats(older.filter(fn), FEE), b = stats(newer.filter(fn), FEE), all = stats(pop.filter(fn), FEE);
    rows.push({ label, a, b, all });
  };
  for (const n of names) evalCond(n, C[n]);
  return rows;
}

function printRows(rows, minN) {
  console.log("condition".padEnd(44), "  n(all)  net    gross | older n  net   | newer n  net");
  for (const r of rows.filter((x) => x.all.n >= minN).sort((x, y) => (y.a.exp + y.b.exp) - (x.a.exp + x.b.exp)))
    console.log(r.label.padEnd(44), String(r.all.n).padStart(6), f2(r.all.exp).padStart(6), f2(r.all.gross).padStart(6), "|", String(r.a.n).padStart(5), f2(r.a.exp).padStart(6), "|", String(r.b.n).padStart(5), f2(r.b.exp).padStart(6));
}

// Pairs screen: choose on the older part only, then report what the same pairs did on the newer part.
function pairs(pop, cut, minOlder, top) {
  const older = pop.filter((t) => t.time < cut), newer = pop.filter((t) => t.time >= cut);
  const names = Object.keys(C);
  const res = [];
  const oMask = names.map((n) => older.map(C[n])), nMask = names.map((n) => newer.map(C[n]));
  const agg = (list, mask) => { let n = 0, s = 0; for (let k = 0; k < list.length; k++) if (mask(k) && list[k].outcome !== "open") { n++; s += net(list[k], FEE); } return { n, exp: n ? s / n : 0 }; };
  for (let a = 0; a < names.length; a++) for (let b = a; b < names.length; b++) {
    const ao = agg(older, (k) => oMask[a][k] && oMask[b][k]);
    if (ao.n < minOlder) continue;
    res.push({ label: a === b ? names[a] : names[a] + " AND " + names[b], a: ao, b: agg(newer, (k) => nMask[a][k] && nMask[b][k]) });
  }
  res.sort((x, y) => y.a.exp - x.a.exp);
  console.log("chosen on the older part (n >= " + minOlder + "), tested on the newer part. Tested combinations: " + res.length);
  for (const r of res.slice(0, top)) console.log(r.label.padEnd(70), "older n", String(r.a.n).padStart(5), f2(r.a.exp).padStart(6), "| newer n", String(r.b.n).padStart(5), f2(r.b.exp).padStart(6));
  const top50 = res.slice(0, 50), avgNewer = top50.reduce((a, r) => a + r.b.exp, 0) / top50.length;
  console.log("top 50 chosen on older: mean older", f2(top50.reduce((a, r) => a + r.a.exp, 0) / 50), "mean newer", f2(avgNewer));
  return res;
}

if (require.main === module) {
  if (opt("pairs")) {
    const pop = JSON.parse(fs.readFileSync(opt("pairs"), "utf8"));
    const t0 = Math.min(...pop.map((t) => t.time)), t1 = Math.max(...pop.map((t) => t.time));
    pairs(pop, t0 + (t1 - t0) * 0.7, +opt("minOlder", 300), +opt("top", 15));
  }
  if (opt("dump")) {
    const ov = {};
    for (const kv of opt("set", "").split(",").filter(Boolean)) { const [k, v] = kv.split("="); ov[k] = isNaN(+v) ? v : +v; }
    const pop = build(ov);
    fs.writeFileSync(opt("dump"), JSON.stringify(pop));
    console.log("trades", pop.length);
  }
  if (opt("screen")) {
    const pop = JSON.parse(fs.readFileSync(opt("screen"), "utf8"));
    const t0 = Math.min(...pop.map((t) => t.time)), t1 = Math.max(...pop.map((t) => t.time)), cut = t0 + (t1 - t0) * 0.7;
    console.log("population", pop.length, "all:", JSON.stringify(stats(pop, FEE)), "older", JSON.stringify(stats(pop.filter((t) => t.time < cut), FEE)), "newer", JSON.stringify(stats(pop.filter((t) => t.time >= cut), FEE)));
    printRows(screen(pop, cut), +opt("minN", 150));
  }
}
module.exports = { build, stats, C, screen, net };
