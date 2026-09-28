#!/usr/bin/env node
// Direction study (research only): does any Nexus feature carry directional information, before any stop or target is attached?
//   node --max-old-space-size=12000 cockpit/research/direction-study.js --from 2022-08-15 --to 2026-09-19 [--set binance] [--coins BTC,ETH] [--out name]
// For every closed CHoCH / BOS event after the first 30 minutes of a kill zone (the same events the detector sees) it measures the
// signed move of price from the entry (the trigger close) after 1, 2 and 4 hours, in units of the recent 4H range, so coins of
// different volatility count alike. Signed means: positive when price moved the trade's way. It then slices by every feature value
// per session and reports the mean, the cluster t value (one cluster per kill zone day, session and direction, so one market
// move is not counted many times) and a placebo row for scale. Nothing here is a trade and nothing here is a rule.
const fs = require("fs");
const path = require("path");
const { flag, run } = require("../tools/cli-flags.js");
const E = require("../engine/market.js");
const CA = require("../engine/candidates.js");
const M = require("./killzone-matrix-v2.js");

const HORIZONS = [["1h", 3600000], ["2h", 7200000], ["4h", 14400000]];
const day = (s) => Date.parse(s + "T00:00:00Z");
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);

function lowerBound(bars, t) { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; }

// numeric features are cut into a few named buckets so every slice is a category
function bucket(name, v) {
  if (v === null || v === undefined) return null;
  if (name === "loc.dayPos" || name === "loc.kzPos") return v <= 0.25 ? "q1" : v <= 0.5 ? "q2" : v <= 0.75 ? "q3" : "q4";
  if (name === "kz.minutesIn") return v <= 60 ? "30-60" : v <= 120 ? "60-120" : "120+";
  if (name === "kz.sweptCount" || name === "kz.heldCount") return v >= 3 ? "3+" : String(v);
  if (name === "kz.eventIndex") return v >= 3 ? "3+" : String(v);
  return String(v);
}
const KEEP = /^(sw|int|ema|ev)\.|^(swept|held)\.|^(kz|loc|regime|pullback|align)/;
const SKIP = /^(placebo\.bit|trigger\.tf)$/;

function collect(coin, set, from, to) {
  const L = M.loadCoin(coin, set), c = CA.prepare(L.data, L.provenance);
  const evs = CA.events(c, { symbol: coin, fromTime: from, toTime: to }), m5 = c.data.m5, h4 = c.data.h4, out = [];
  for (const ev of evs) {
    if (ev.invalidReason) continue;
    const f = CA.features(ev), i4 = CA.lastClosedIdx(h4, CA.TF_MS.h4, ev.confirmedAt);
    if (i4 < 6) continue;
    let vol = 0; for (let k = i4 - 5; k <= i4; k++) vol += h4[k].high - h4[k].low; vol /= 6;
    if (!(vol > 0)) continue;
    const mv = [];
    for (const [, h] of HORIZONS) {
      const j = lowerBound(m5, ev.confirmedAt + h - 300000); // the 5m candle whose close is at confirmedAt + h
      const b = m5[j];
      mv.push(b && b.time === ev.confirmedAt + h - 300000 ? (ev.dir * (b.close - ev.entry)) / vol : null);
    }
    out.push({ coin, sess: ev.session, dir: ev.dir, cluster: ev.marketClusterId, f, mv });
  }
  return out;
}

function stats(rows, h) {
  const g = new Map();
  for (const r of rows) { const v = r.mv[h]; if (v === null) continue; const a = g.get(r.cluster) || { s: 0, n: 0 }; a.s += v; a.n++; g.set(r.cluster, a); }
  const cm = [...g.values()].map((a) => a.s / a.n), n = cm.length;
  if (n < 30) return null;
  const mean = cm.reduce((s, x) => s + x, 0) / n, sd = Math.sqrt(cm.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1));
  return { clusters: n, events: rows.length, mean: r3(mean), t: r3(mean / (sd / Math.sqrt(n))) };
}

function study(rows) {
  const out = {};
  for (const sess of ["London", "NYAM", "NYPM"]) {
    const R = rows.filter((r) => r.sess === sess), slices = {};
    slices["ALL"] = R;
    for (const dir of [1, -1]) slices[`dir=${dir === 1 ? "long" : "short"}`] = R.filter((r) => r.dir === dir);
    for (const name of Object.keys(R[0] ? R[0].f : {})) {
      if (SKIP.test(name) || !KEEP.test(name)) continue;
      for (const r of R) { const v = bucket(name, r.f[name]); if (v === null) continue; const k = `${name}=${v}`; (slices[k] = slices[k] || []).push(r); }
    }
    slices["placebo=0"] = R.filter((r) => r.f["placebo.bit"] === 0); slices["placebo=1"] = R.filter((r) => r.f["placebo.bit"] === 1);
    out[sess] = Object.fromEntries(Object.entries(slices).map(([k, v]) => [k, HORIZONS.map(([hn], h) => [hn, stats(v, h)])]).map(([k, v]) => [k, Object.fromEntries(v)]));
  }
  return out;
}

if (require.main === module) run(async () => {
  const argv = process.argv.slice(2);
  const from = day(flag(argv, "from", "2022-08-15")), to = day(flag(argv, "to", "2026-09-19")), set = flag(argv, "set", "binance");
  const coins = flag(argv, "coins", set === "binance-2018-19" ? ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"] : E.WATCHLIST, { type: "list" });
  const name = flag(argv, "out", `direction-${set}-${argv[argv.indexOf("--from") + 1] || "dev"}`);
  const rows = [];
  for (const coin of coins) { try { const r = collect(coin, set, from, to); rows.push(...r); console.error(`${coin}: ${r.length} events`); } catch (e) { console.error(`${coin}: skipped (${e.message})`); } }
  const res = study(rows);
  const dir = path.join(__dirname, "..", "data", "research"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ set, from: argv, coins, events: rows.length, res }, null, 1));
  console.error(`written data/research/${name}.json (${rows.length} events)`);
}, { name: "direction-study" });
module.exports = { collect, study, stats, bucket };
