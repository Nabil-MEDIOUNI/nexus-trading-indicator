#!/usr/bin/env node
// Backtest for the multi-style setup engine, on Binance candles (cached in .cache/), fees included.
//   node scanner/tools/backtest2.js --days 700
//   node scanner/tools/backtest2.js --days 700 --set gateMode=none,maxFeeR=0,fee=0.0006
//   node scanner/tools/backtest2.js --days 700 --styles leg-retest-4h,leg-retest-1h   (old order block and FVG styles, research only)
//   node scanner/tools/backtest2.js --days 700 --dump trades.json
// Results are split by time: the older 70 percent is in-sample, the newer 30 percent is out-of-sample.
// A change only counts as an improvement when both halves agree and there are enough trades.

const fs = require("fs");
const path = require("path");
const E = require("../engine.js");
const S = require("../setups.js");

const args = process.argv.slice(2);
const opt = (name, d) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : d; };
const DAYS = +opt("days", 700);
const COINS = opt("coins", E.WATCHLIST.join(",")).split(",");
const SPLIT = +opt("split", 0.7);
const STYLE_IDS = opt("styles", "").split(",").filter(Boolean);
const overrides = {};
for (const kv of opt("set", "").split(",").filter(Boolean)) {
  const [k, v] = kv.split("=");
  overrides[k] = k === "excludeTargets" ? v.split("+") : v === "true" ? true : v === "false" ? false : isNaN(+v) ? v : +v;
}
const CACHE = path.join(__dirname, "..", ".cache");
fs.mkdirSync(CACHE, { recursive: true });
const today = new Date().toISOString().slice(0, 10);
const INTERVAL = { m5: "5m", m15: "15m", h1: "1h", h4: "4h", d: "1d" };

async function bars(coin, tf, days) {
  const f = path.join(CACHE, `${coin}_${INTERVAL[tf]}_${days}_${today}.json`);
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  // reuse the newest cache file from the last 14 days instead of downloading again, so a new calendar day does not trigger a full re-download
  const pre = `${coin}_${INTERVAL[tf]}_${days}_`;
  const recent = fs.readdirSync(CACHE).filter((x) => x.startsWith(pre) && Date.now() - new Date(x.slice(pre.length, -5)).getTime() < 14 * 86400000).sort().pop();
  if (recent) return JSON.parse(fs.readFileSync(path.join(CACHE, recent), "utf8"));
  const now = Date.now();
  const data = await E.fetchBinance(E.BINANCE_PAIRS[coin], INTERVAL[tf], now - days * 86400000, now);
  fs.writeFileSync(f, JSON.stringify(data));
  return data;
}
async function load(coin) {
  const htf = Math.max(DAYS + 60, 120);
  const [m5, m15, h1, h4, d] = await Promise.all([bars(coin, "m5", DAYS), bars(coin, "m15", DAYS), bars(coin, "h1", htf), bars(coin, "h4", htf), bars(coin, "d", htf)]);
  const closed = (a) => a.slice(0, -1); // the newest Binance candle is still forming
  return { m5: closed(m5), m15: closed(m15), h1: closed(h1), h4: closed(h4), d: closed(d) };
}

function stats(list) {
  const r = list.filter((t) => t.outcome !== "open");
  const n = r.length, wins = r.filter((t) => t.outcome === "win").length;
  const sum = r.reduce((a, t) => a + t.rMultiple, 0);
  const gp = r.filter((t) => t.rMultiple > 0).reduce((a, t) => a + t.rMultiple, 0), gl = -r.filter((t) => t.rMultiple <= 0).reduce((a, t) => a + t.rMultiple, 0);
  let eq = 0, peak = 0, dd = 0, streak = 0, worst = 0;
  for (const t of r.slice().sort((a, b) => a.time - b.time)) { eq += t.rMultiple; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); streak = t.rMultiple <= 0 ? streak + 1 : 0; worst = Math.max(worst, streak); }
  return { n, wins, wr: n ? wins / n : 0, sum, exp: n ? sum / n : 0, pf: gl ? gp / gl : gp ? Infinity : 0, dd, worst, se: n > 1 ? Math.sqrt(r.reduce((a, t) => a + (t.rMultiple - sum / n) ** 2, 0) / (n - 1)) / Math.sqrt(n) : 0 };
}
const f2 = (x) => (x >= 0 ? "+" : "") + x.toFixed(2);
const line = (label, st) => `${label.padEnd(30)} n=${String(st.n).padStart(4)}  win=${(st.wr * 100).toFixed(0).padStart(3)}%  exp=${f2(st.exp).padStart(6)}R (+-${st.se.toFixed(2)})  PF=${(st.pf === Infinity ? 99 : st.pf).toFixed(2)}  maxDD=${st.dd.toFixed(1)}R  worst streak=${st.worst}`;

(async () => {
  const pool = S.STYLES_ALL.concat(S.STYLES_ZONES); // pool order is the priority when styles share a killzone // the zone styles are research only, name them with --styles leg-retest-4h,leg-retest-1h
  const styles = STYLE_IDS.length ? pool.filter((s) => STYLE_IDS.includes(s.id)) : S.STYLES;
  console.log(`Binance, ${DAYS} days, coins ${COINS.join(",")}, styles ${styles.map((s) => s.id).join(",")}, fee ${(overrides.fee !== undefined ? overrides.fee : S.DEFAULTS.fee) * 100}% per side`);
  const all = [], funnel = {}; let killzones = 0, killzonesWithSetup = 0, days = new Set(), daysWithSetup = new Set();
  let t0 = Infinity, t1 = 0;
  for (const coin of COINS) {
    const data = await load(coin);
    t0 = Math.min(t0, data.m15[0].time); t1 = Math.max(t1, data.m15[data.m15.length - 1].time);
    const c = S.prepare(data, overrides);
    const res = S.scan(c, styles, { diagnose: false });
    res.setups.forEach((s) => { s.coin = coin; });
    all.push(...res.setups);
    for (const [k, v] of Object.entries(res.funnel)) funnel[k] = (funnel[k] || 0) + v;
    const groupsWith = new Set(res.setups.map((s) => s.groupKey));
    for (const g of c.groups) if (["London", "NYAM", "NYPM"].includes(g.sess) && g.prevIdx >= 0) { killzones++; days.add(coin + g.day); if (groupsWith.has(g.key)) { killzonesWithSetup++; daysWithSetup.add(coin + g.day); } }
  }
  const cut = t0 + (t1 - t0) * SPLIT;
  const show = (title, list) => { console.log(`\n== ${title} ==`); console.log(line("ALL", stats(list))); console.log(line("older 70% (in-sample)", stats(list.filter((t) => t.time < cut)))); console.log(line("newer 30% (out-of-sample)", stats(list.filter((t) => t.time >= cut)))); };
  show("every setup", all);
  const best = S.bestPerKillzone(all);
  show("best setup per killzone per coin (one trade per killzone)", best);
  console.log("\n-- by style (every setup)");
  for (const st of styles) console.log(line(st.id, stats(all.filter((t) => t.styleId === st.id))));
  console.log("-- by grade"); for (const g of ["A+", "A"]) console.log(line(g, stats(all.filter((t) => t.grade === g))));
  console.log("-- by killzone"); for (const s of ["London", "NYAM", "NYPM"]) console.log(line(s, stats(all.filter((t) => t.sess === s))));
  console.log("-- by direction"); for (const [n, d] of [["long", 1], ["short", -1]]) console.log(line(n, stats(all.filter((t) => t.dir === d))));
  if (all.some((t) => t.zone.kind !== "sweep")) console.log("-- by zone kind and CHoCH link");
  if (all.some((t) => t.zone.kind !== "sweep")) for (const k of ["OB", "FVG"]) console.log(line(k, stats(all.filter((t) => t.zone.kind === k))));
  if (all.some((t) => t.zone.kind !== "sweep")) for (const k of ["origin", "continuation"]) console.log(line("CHoCH " + k, stats(all.filter((t) => t.zone.chochType === k))));
  console.log("-- by target"); for (const k of [...new Set(all.map((t) => t.targetKind))]) console.log(line(k, stats(all.filter((t) => t.targetKind === k))));
  console.log("-- by killzone scenario"); for (const k of [...new Set(all.map((t) => t.scenario))]) console.log(line(String(k), stats(all.filter((t) => t.scenario === k))));
  console.log("-- with and without each confluence");
  const names = [...new Set(all.flatMap((t) => t.confluences))];
  for (const nme of names) { console.log(line("with: " + nme, stats(all.filter((t) => t.confluences.includes(nme))))); console.log(line("without", stats(all.filter((t) => !t.confluences.includes(nme))))); }
  console.log("-- by confluence points"); for (const p of [...new Set(all.map((t) => t.points))].sort()) console.log(line(p + " points", stats(all.filter((t) => t.points === p))));
  console.log(`\nCoverage: ${killzonesWithSetup} of ${killzones} killzones (${(100 * killzonesWithSetup / killzones).toFixed(0)}%) had at least one setup, and ${daysWithSetup.size} of ${days.size} coin-days (${(100 * daysWithSetup.size / days.size).toFixed(0)}%). About ${(all.length / (DAYS * COINS.length)).toFixed(2)} setups per coin per day.`);
  console.log("Funnel:", Object.entries(funnel).map(([k, v]) => `${k}=${v}`).join("  "));
  if (opt("dump")) fs.writeFileSync(opt("dump"), JSON.stringify(all));
  if (args.includes("--write-coverage")) {
    const nyDay = (ms) => new Date(ms - E.nyOffsetHours(ms) * 3600000).toISOString().slice(0, 10);
    const allDays = new Set(), anyDays = new Set(), perSess = { London: [0, 0], NYAM: [0, 0], NYPM: [0, 0] };
    const spanDays = Math.round((t1 - t0) / 86400000);
    for (const s of all) anyDays.add(nyDay(s.time));
    const per = {};
    for (const s of all) per[s.sess] = (per[s.sess] || 0) + 1;
    const cov = { generatedAt: new Date().toISOString(), days: spanDays, coins: COINS, styles: styles.map((s) => s.id), fee: overrides.fee !== undefined ? overrides.fee : S.DEFAULTS.fee,
      daysWithAnySetup: anyDays.size, shareOfDaysWithAnySetup: +(anyDays.size / spanDays).toFixed(3), setupsPerDayAllCoins: +(all.length / spanDays).toFixed(2), setupsPerKillzone: per,
      killzonesWithSetupShare: +(killzonesWithSetup / killzones).toFixed(3), tradesTested: all.length, expectancyR: +stats(all).exp.toFixed(3) };
    fs.writeFileSync(path.join(__dirname, "..", "coverage.json"), JSON.stringify(cov, null, 1));
    console.log("Wrote coverage.json", JSON.stringify(cov));
  }
})().catch((e) => { console.error("backtest2: " + ((e && e.message) || e)); process.exit(1); });
