#!/usr/bin/env node
// Coins: how each of the 15 coins behaves, so the trader (and the nightly agent) knows when a coin moves and how its sweeps do.
// For every coin, from the Binance history (fees included, one trade per coin):
//   - when it moves: the average 15m candle range per Berlin hour over the last year, the three busiest hours, and each killzone
//   - how fast: how long its sweeps took to reach the stop or the take profit
//   - its sweeps (every sweep, the gate off, so there are enough trades) on each of the last four years, and the live rule's trades
//   - its best and worst killzone for sweeps (both years must agree before it counts as a lead)
//   - its 4H market: how often the 4H trend was clean, mixed or choppy at the sweeps
//   node cockpit/research/coin-study.js [--days 1460] [--out <dir>]
// Writes coins.md and coins.json. It changes nothing; a coin rule reaches the detector only through the nightly ideas and the trader.
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const C = require("../engine/conditions.js");
const E = require("../engine/market.js");
const S = require("../engine/detector.js");
const { flag, run } = require("../tools/cli-flags.js");

const YEAR = 365 * 86400000, CACHE = path.join(__dirname, "..", "data", "cache");
const SESS = { London: "London", NYAM: "NY AM", NYPM: "NY PM" };

function sweeps(days) {
  const dump = path.join(os.tmpdir(), `nexus-coins-${process.pid}.json`);
  const r = spawnSync(process.execPath, [path.join(__dirname, "..", "tools", "backtest.js"), "--days", String(days), "--no-approved", "--set", "styles=killzone-sweep,onlyWhen=,skipWhen=,gateMode=none", "--dump", dump], { encoding: "utf8", maxBuffer: 1 << 29 });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout);
  const all = JSON.parse(fs.readFileSync(dump, "utf8")).filter((t) => t.outcome === "win" || t.outcome === "loss");
  fs.unlinkSync(dump);
  return all;
}
// the newest cached 15m candles of a coin (the backtest above has just filled the cache)
function m15Of(coin) {
  const files = fs.readdirSync(CACHE).filter((x) => x.startsWith(`${coin}_15m_`)).map((x) => [x, +x.split("_")[2], x.split("_")[3]]).sort((a, b) => b[2].localeCompare(a[2]) || b[1] - a[1]);
  return files.length ? JSON.parse(fs.readFileSync(path.join(CACHE, files[0][0]), "utf8")) : [];
}
const berlinHour = (ms) => +new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" }).format(ms);
const mean = (l) => (l.length ? l.reduce((a, x) => a + x, 0) / l.length : 0);
const median = (l) => { if (!l.length) return null; const s = l.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const st = (l) => ({ n: l.length, r: l.length ? mean(l.map((t) => t.rMultiple)) : 0, win: l.length ? l.filter((t) => t.rMultiple > 0).length / l.length : 0 });

function profile(coin, trades, m15, now) {
  // 1. when it moves: range of each 15m candle as a share of its price, by Berlin hour, the last year
  const byHour = Array.from({ length: 24 }, () => []), from = now - YEAR, byKz = {};
  for (const b of m15) {
    if (b.time < from || !(b.close > 0)) continue;
    const rng = (b.high - b.low) / b.close;
    byHour[berlinHour(b.time)].push(rng);
    const s = E.sessionOf(b.time);
    if (SESS[s]) (byKz[s] = byKz[s] || []).push(rng);
  }
  const hourly = byHour.map((l) => mean(l)), dayMean = mean(hourly.filter((x) => x > 0)) || 1;
  const busiest = hourly.map((v, h) => [h, v]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h, v]) => ({ hour: h, vsDay: v / dayMean }));
  const killzones = Object.fromEntries(Object.keys(SESS).map((k) => [k, byKz[k] ? mean(byKz[k]) / dayMean : null]));
  // 2. how fast its sweeps ended
  const mins = (t) => (Number.isFinite(t.resolvedTime) ? (t.resolvedTime - t.time) / 60000 : null);
  const wins = trades.filter((t) => t.rMultiple > 0).map(mins).filter(Number.isFinite), losses = trades.filter((t) => t.rMultiple <= 0).map(mins).filter(Number.isFinite);
  // 3. its sweeps per year (0 = the last year) and the live rule's share of them
  const years = [0, 1, 2, 3].map((y) => st(trades.filter((t) => Math.floor((now - t.time) / YEAR) === y)));
  const live = trades.filter((t) => { const n = C.featuresOf(t); return S.DEFAULTS.onlyWhen.some((r) => C.matches(n, r)) && !S.DEFAULTS.skipWhen.some((x) => C.matches(n, x)) && n.includes("h1-with") && !n.includes("ema15-against") && !n.includes("ema5-against"); });
  // 4. its killzones for sweeps, on the last two years and the two before; a lead only when both halves agree
  const recent = trades.filter((t) => now - t.time < 2 * YEAR), older = trades.filter((t) => now - t.time >= 2 * YEAR);
  const kz = Object.keys(SESS).map((k) => ({ sess: k, recent: st(recent.filter((t) => t.sess === k)), older: st(older.filter((t) => t.sess === k)) }));
  const agree = kz.filter((x) => x.recent.n >= 30 && x.older.n >= 30);
  const best = agree.filter((x) => x.recent.r > 0 && x.older.r > 0).sort((a, b) => Math.min(b.recent.r, b.older.r) - Math.min(a.recent.r, a.older.r))[0] || null;
  const worst = agree.filter((x) => x.recent.r < 0 && x.older.r < 0).sort((a, b) => Math.max(a.recent.r, a.older.r) - Math.max(b.recent.r, b.older.r))[0] || null;
  // 5. its 4H market at the sweeps
  const share = (tag) => (trades.length ? trades.filter((t) => C.featuresOf(t).includes(tag)).length / trades.length : 0);
  return {
    coin, sweeps: trades.length, years, all: st(trades), live: st(live),
    busiest, killzoneRange: killzones,
    minutesToTarget: median(wins), minutesToStop: median(losses),
    killzones: kz, bestKz: best && best.sess, worstKz: worst && worst.sess,
    trend4h: { clean: share("trend4h-clean"), mixed: share("trend4h-mixed"), choppy: share("trend4h-choppy") },
  };
}

function main() {
  const argv = process.argv.slice(2);
  const days = flag(argv, "days", 1460, { type: "int", min: 365, max: 1460 });
  const out = flag(argv, "out", path.join(__dirname, "..", "data", "reviews"));
  fs.mkdirSync(out, { recursive: true });
  const all = sweeps(days), now = Date.now();
  const coins = E.WATCHLIST.map((coin) => profile(coin, all.filter((t) => t.coin === coin), m15Of(coin), now));
  const f = (x) => (x >= 0 ? "+" : "") + x.toFixed(2) + "R", pct = (x) => Math.round(x * 100) + "%", hm = (m) => (m === null ? "-" : m < 90 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1)} h`);
  const hh = (h) => String(h).padStart(2, "0") + ":00";
  const L = [`# Coins, ${new Date(now).toISOString().slice(0, 10)}`, "", `Every killzone sweep of the last ${Math.round(days / 365)} years (the gate off, so each coin has enough trades), fees included. "Busiest hours" is the average 15m candle range per Berlin hour over the last year against the coin's day average. A best or worst killzone counts only when the last two years and the two before agree.`, "",
    "| Coin | Busiest hours (Berlin) | Sweeps: last year / 2 / 3 / 4 | Live rule | Best killzone | Worst killzone | Time to target / stop | 4H clean / mixed / choppy |", "|---|---|---|---|---|---|---|---|"];
  for (const c of coins) {
    L.push(`| ${c.coin} | ${c.busiest.map((b) => `${hh(b.hour)} (${b.vsDay.toFixed(1)}x)`).join(", ")} | ${c.years.map((y) => `${f(y.r)} (${y.n})`).join(" / ")} | ${c.live.n ? `${f(c.live.r)} (${c.live.n})` : "-"} | ${c.bestKz ? SESS[c.bestKz] : "-"} | ${c.worstKz ? SESS[c.worstKz] : "-"} | ${hm(c.minutesToTarget)} / ${hm(c.minutesToStop)} | ${pct(c.trend4h.clean)} / ${pct(c.trend4h.mixed)} / ${pct(c.trend4h.choppy)} |`);
  }
  fs.writeFileSync(path.join(out, "coins.md"), L.join("\n") + "\n");
  fs.writeFileSync(path.join(out, "coins.json"), JSON.stringify({ generatedAt: new Date(now).toISOString(), engineVersion: S.ENGINE_VERSION, days, coins }, null, 1));
  console.log(L.join("\n"));
}

if (require.main === module) run(main, { name: "coin_study" });
module.exports = { profile };
