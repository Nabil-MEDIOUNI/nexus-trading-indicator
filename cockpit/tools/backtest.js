#!/usr/bin/env node
// Backtest for the multi-style setup engine, on Binance candles (cached in cockpit/data/cache/), fees included.
//   node cockpit/tools/backtest.js --days 700
//   node cockpit/tools/backtest.js --days 700 --set gateMode=none,maxFeeR=0,fee=0.0006
//   node cockpit/tools/backtest.js --days 700 --set holdMode=same-day   (the old no overnight exit, for comparison)
//   node cockpit/tools/backtest.js --days 700 --stack   (allow several open trades on one coin, the old behaviour, for comparison)
//   node cockpit/tools/backtest.js --days 700 --styles leg-retest-4h,leg-retest-1h   (old order block and FVG styles, research only)
//   node cockpit/tools/backtest.js --days 700 --dump trades.json
//   node cockpit/tools/backtest.js --days 700 --write-ranking   (the track record the Enter now tab ranks by, cockpit/web/ranking-model.json)
//   node cockpit/tools/backtest.js --days 700 --tags --dump trades.json   (each trade gets the entry tags of the journal story,
//        trade-story.js, from the market at its entry, so the nightly study can ask "do trades with this condition lose?")
//   node cockpit/tools/backtest.js --days 700 --ablation baseline|rsi|volume|rsi-volume
//   node cockpit/tools/backtest.js --days 700 --study placement   (entry-time stop and target alternatives)
//   node cockpit/tools/backtest.js --days 365 --styles killzone-system,b07-london-h4-choch-h1-c-pd-s   (the live provisional candidates of
//        research/frozen-candidates.json by their spec id, next to the killzone system; their R is gross, one trade per coin across all of them)
// Like the live app, a trade runs until its stop or target is touched, and a coin holds one open trade at a time.
// Results are split by time: the older 70 percent is in-sample, the newer 30 percent is out-of-sample.
// A change only counts as an improvement when both halves agree and there are enough trades.

const fs = require("fs");
const path = require("path");
const E = require("../engine/market.js");
const S = require("../engine/detector.js");
const J = require("../engine/journal-rules.js");
const R = require("../engine/ranking.js");
const X = require("../engine/trade-context.js");
const T = require("../engine/trade-story.js");
const CA = require("../engine/candidates.js");
const CR = require("../engine/candidate-runner.js");
const SH = require("./shadow.js");

const args = process.argv.slice(2);
const opt = (name, d) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : d; };
const DAYS = +opt("days", 700);
// --holdout-days N: also scan the N days before the period, only for the evidence (holdout) of each group in the trust model.
// Those trades never enter the printed results, the dump or the model's condition buckets.
const HOLD_DAYS = Math.max(0, +opt("holdout-days", 0) || 0);
const STUDY = opt("study", "");
const ABLATION = opt("ablation", "");
const COINS = opt("coins", E.WATCHLIST.join(",")).split(",");
const SPLIT = +opt("split", 0.7);
let STYLE_IDS = opt("styles", "").split(",").filter(Boolean);
// the settings the trader approved on the Progress page are the live system, so they are the backtest's starting point too
// (--no-approved tests the detector's own defaults)
if (!args.includes("--no-approved")) { try { S.applyApproved(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "approved-settings.json"), "utf8"))); } catch (e) { /* nothing approved yet */ } }
const overrides = {};
for (const kv of opt("set", "").split(",").filter(Boolean)) {
  const [k, v] = kv.split("=");
  if (k === "styles") { STYLE_IDS = v.split("+"); continue; } // --set styles=killzone-sweep+continuation, so a study can test the set of setups
  if (k === "onlyWhen") { overrides.onlyWhen = v.split("|").filter(Boolean); continue; } // rules joined with |, the names of a rule with &; empty: no rule
  overrides[k] = k === "excludeTargets" || k === "skipWhen" ? v.split("+").filter(Boolean) : v === "true" ? true : v === "false" ? false : isNaN(+v) ? v : +v;
}
// Controlled detector ablation: identical candles, settlement and stop/target
// settings; only the named trigger filter changes.
if (ABLATION) {
  STYLE_IDS = ["killzone-sweep"];
  overrides.onlyWhen = ABLATION === "rsi" ? ["rsi-cross50"] : ABLATION === "volume" ? ["volume-back-stronger"] : ABLATION === "rsi-volume" ? ["rsi-cross50&volume-back-stronger"] : [];
}
// the live provisional candidates named in --styles (or --set styles=) run with the same code as the forward recorder, in gross R.
// They read the Daily and 4H history for their warm-up, so a run with a candidate loads about 430 days of the higher timeframes.
const CAND_STYLES = SH.loadCandidates().filter((c) => c.live && STYLE_IDS.includes(c.specId));
const CACHE = path.join(__dirname, "..", "data", "cache");
fs.mkdirSync(CACHE, { recursive: true });
const today = new Date().toISOString().slice(0, 10);
const INTERVAL = { m5: "5m", m15: "15m", h1: "1h", h4: "4h", d: "1d" };

// A cached file ends when it was saved. The candles since then are fetched and added before every run, so a trade is never
// left "running" only because the cache is a few hours or days old (until 2026-09-24 a cache file was reused for up to 14 days
// as it was, and the newest candles were missing from every backtest).
const TF_MS_BT = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 };
async function topUp(coin, tf, data) {
  const last = data.length ? data[data.length - 1].time : 0, now = Date.now();
  if (!last || now - last < 2 * TF_MS_BT[tf]) return { data, added: false, source: "cache", complete: true };
  try {
    const more = await E.fetchBinance(E.BINANCE_PAIRS[coin], INTERVAL[tf], last, now);
    const byTime = new Map(data.map((b) => [b.time, b]));
    for (const b of more) byTime.set(b.time, b); // the old last candle was still forming when it was saved: the new one replaces it
    return { data: [...byTime.values()].sort((a, b) => a.time - b.time), added: more.length > 0, source: more.length ? "cache+network" : "cache", complete: true };
  } catch (e) {
    process.stderr.write(`Could not add the newest ${coin} ${INTERVAL[tf]} candles (${e.message}); the data ends ${new Date(last).toISOString()}.\n`);
    // A cached series remains usable, but this fact must be visible to the
    // caller and the report. It is never silently presented as fresh data.
    return { data, added: false, source: "cache (network unavailable)", complete: false, error: e.message };
  }
}
async function bars(coin, tf, days) {
  const f = path.join(CACHE, `${coin}_${INTERVAL[tf]}_${days}_${today}.json`);
  const fresh = async (data, save, origin) => { const r = await topUp(coin, tf, data); if (save && r.added) fs.writeFileSync(f, JSON.stringify(r.data)); return { data: r.data, source: origin === "network" ? "network" : r.source, complete: r.complete, error: r.error || null }; };
  if (fs.existsSync(f)) return fresh(JSON.parse(fs.readFileSync(f, "utf8")), true, "cache");
  // reuse the newest cache file from the last 14 days instead of downloading again, so a new calendar day does not trigger a full re-download
  const pre = `${coin}_${INTERVAL[tf]}_${days}_`;
  const recent = fs.readdirSync(CACHE).filter((x) => x.startsWith(pre) && Date.now() - new Date(x.slice(pre.length, -5)).getTime() < 14 * 86400000).sort().pop();
  if (recent) return fresh(JSON.parse(fs.readFileSync(path.join(CACHE, recent), "utf8")), true, "cache");
  // a longer recent file cut to the period (a 1 year run uses the 4 year cache instead of downloading again); the big file is not rewritten
  const any = new RegExp(`^${coin}_${INTERVAL[tf]}_(\\d+)_(\\d{4}-\\d{2}-\\d{2})\\.json$`);
  const longer = fs.readdirSync(CACHE).map((x) => { const m = any.exec(x); return m && +m[1] >= days && Date.now() - new Date(m[2]).getTime() < 14 * 86400000 ? { x, d: +m[1], date: m[2] } : null; })
    .filter(Boolean).sort((a, b) => a.d - b.d || b.date.localeCompare(a.date))[0];
  if (longer) { const from = Date.now() - days * 86400000; const r = await fresh(JSON.parse(fs.readFileSync(path.join(CACHE, longer.x), "utf8")), false, "cache"); r.data = r.data.filter((b) => b.time >= from); return r; }
  const now = Date.now();
  const data = await E.fetchBinance(E.BINANCE_PAIRS[coin], INTERVAL[tf], now - days * 86400000, now);
  fs.writeFileSync(f, JSON.stringify(data));
  return { data, source: "network", complete: true, error: null };
}
async function load(coin) {
  const span = DAYS + HOLD_DAYS, htf = Math.max(span + 60, 120, CAND_STYLES.length ? 430 : 0);
  const [m5, m15, h1, h4, d] = await Promise.all([bars(coin, "m5", span), bars(coin, "m15", span), bars(coin, "h1", htf), bars(coin, "h4", htf), bars(coin, "d", htf)]);
  const series = { m5, m15, h1, h4, d };
  const bad = Object.entries(series).filter(([, r]) => !r.data.length || !r.complete);
  if (bad.length) {
    const detail = bad.map(([tf, r]) => `${tf}: ${r.data.length ? r.source : "missing"}${r.error ? ` (${r.error})` : ""}`).join(", ");
    throw new Error(`incomplete candle data for ${coin}; ${detail}. Use a cached range or retry when the data source is available`);
  }
  const closed = (a) => a.slice(0, -1); // the newest Binance candle is still forming
  return { data: { m5: closed(m5.data), m15: closed(m15.data), h1: closed(h1.data), h4: closed(h4.data), d: closed(d.data) }, provenance: Object.fromEntries(Object.entries(series).map(([tf, r]) => [tf, r.source])) };
}

function stats(list, field = "rMultiple") {
  const r = list.filter((t) => t.outcome === "win" || t.outcome === "loss");
  const n = r.length, wins = r.filter((t) => t.outcome === "win").length;
  const value = (t) => Number.isFinite(t[field]) ? t[field] : 0;
  const sum = r.reduce((a, t) => a + value(t), 0);
  const gp = r.filter((t) => value(t) > 0).reduce((a, t) => a + value(t), 0), gl = -r.filter((t) => value(t) <= 0).reduce((a, t) => a + value(t), 0);
  let eq = 0, peak = 0, dd = 0, streak = 0, worst = 0;
  for (const t of r.slice().sort((a, b) => a.time - b.time)) { const v = value(t); eq += v; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); streak = v <= 0 ? streak + 1 : 0; worst = Math.max(worst, streak); }
  return { n, wins, wr: n ? wins / n : 0, sum, exp: n ? sum / n : 0, pf: gl ? gp / gl : gp ? Infinity : 0, dd, worst, se: n > 1 ? Math.sqrt(r.reduce((a, t) => a + (value(t) - sum / n) ** 2, 0) / (n - 1)) / Math.sqrt(n) : 0 };
}
const f2 = (x) => (x >= 0 ? "+" : "") + x.toFixed(2);
// The conditions at the entry of a backtest trade, in the same words as the journal (trade-story.js tags). Only what was known
// at the entry: the exit tags are left out.
function entryTags(c, s) {
  const at = s.time + S.TF_MS[s.execTf];
  try {
    const context = Object.assign(X.contextAt(c, at, { dir: s.dir, entry: s.entry, stop: s.stop, target: s.target }), { facts: s.facts });
    const e = { dir: s.dir, pattern: s.pattern, grade: s.grade, sess: s.sess, status: "open", context, snapshot: { confluences: s.confluences, scenario: s.scenario } };
    return T.storyOf(e).tags.filter(T.isEntryTag).concat([`style-${s.styleId}`]);
  } catch (err) { return []; }
}
const line = (label, st) => `${label.padEnd(30)} n=${String(st.n).padStart(4)}  win=${(st.wr * 100).toFixed(0).padStart(3)}%  exp=${f2(st.exp).padStart(6)}R (+-${st.se.toFixed(2)})  PF=${(st.pf === Infinity ? 99 : st.pf).toFixed(2)}  maxDD=${st.dd.toFixed(1)}R  worst streak=${st.worst}`;

(async () => {
  const pool = S.STYLES_ALL.concat(S.STYLES_ZONES); // pool order is the priority when styles share a killzone // the zone styles are research only, name them with --styles leg-retest-4h,leg-retest-1h
  const styles = STYLE_IDS.length
    ? pool.filter((s) => STYLE_IDS.includes(s.id)).map((s) => s.id === S.STYLE_SYSTEM.id ? S.liveStyles().find((x) => x.id === s.id) || s : s)
    : S.liveStyles();
    console.log(`Binance, ${DAYS} days, coins ${COINS.join(",")}, styles ${styles.concat(CAND_STYLES.map((c) => ({ id: c.specId }))).map((s) => s.id).join(",")}, fee ${(overrides.fee !== undefined ? overrides.fee : S.DEFAULTS.fee) * 100}% per side`);
  if (ABLATION) console.log(`Ablation: ${ABLATION} (same data, stops, targets and settlement)`);
  const PERIOD_FROM = Date.now() - DAYS * 86400000;
  const all = [], funnel = {}; let killzones = 0, killzonesWithSetup = 0, days = new Set(), daysWithSetup = new Set(), blockedN = 0;
  let t0 = Infinity, t1 = 0;
  for (const coin of COINS) {
    const loaded = await load(coin), data = loaded.data;
    console.log(`Data ${coin}: ${Object.entries(loaded.provenance).map(([tf, source]) => `${tf}=${source}`).join(", ")}`);
    t0 = Math.min(t0, data.m15[0].time); t1 = Math.max(t1, data.m15[data.m15.length - 1].time);
    const c = S.prepare(data, overrides);
    const res = styles.length ? S.scan(c, styles, { diagnose: false, placementStudy: STUDY === "placement" ? ["protected", "killzone", "nyPm", "previous-day", "previous-4h"] : null }) : { setups: [], funnel: {} };
    res.setups.forEach((s) => { s.coin = coin; });
    // the live provisional candidates: every filled order or trigger-close entry of the period (and of the holdout years before it)
    if (CAND_STYLES.length) {
      const from = PERIOD_FROM - HOLD_DAYS * 86400000;
      for (const o of CR.run(CA, CAND_STYLES, data, { symbol: coin, fromTime: from, source: loaded.provenance })) { const row = CR.toSetup(CAND_STYLES.find((k) => k.specId === o.specId), o, coin); if (row) res.setups.push(row); }
    }
    if (args.includes("--tags")) for (const s of res.setups) s.tags = entryTags(c, s);
    if (args.includes("--stack")) all.push(...res.setups);
    else { const one = J.keepOnePerCoin(res.setups, S.TF_MS); all.push(...one.kept); blockedN += one.blocked.length; }
    for (const [k, v] of Object.entries(res.funnel)) funnel[k] = (funnel[k] || 0) + v;
    const groupsWith = new Set(res.setups.map((s) => s.groupKey));
    for (const g of c.groups) if (["London", "NYAM", "NYPM"].includes(g.sess) && g.prevIdx >= 0 && g.bars[0].time >= PERIOD_FROM) { killzones++; days.add(coin + g.day); if (groupsWith.has(g.key)) { killzonesWithSetup++; daysWithSetup.add(coin + g.day); } }
  }
  // the holdout year stays apart: only the evidence of the trust model uses it
  const holdout = all.filter((t) => t.time < PERIOD_FROM);
  if (holdout.length) { const inPeriod = all.filter((t) => t.time >= PERIOD_FROM); all.length = 0; all.push(...inPeriod); }
  // at most N trades per killzone and direction across all coins (one market move is one idea, not eight): the first N by time
  if (overrides.maxPerKz > 0) {
    const nyDay = (ms) => new Date(ms - E.nyOffsetHours(ms) * 3600000).toISOString().slice(0, 10), seen = new Map();
    const kept = [];
    for (const s of all.slice().sort((a, b) => a.time - b.time)) { const k = `${nyDay(s.time)}|${s.sess}|${s.dir}`, n = seen.get(k) || 0; if (n < overrides.maxPerKz) { kept.push(s); seen.set(k, n + 1); } }
    all.length = 0; all.push(...kept);
  }
  const cut = t0 + (t1 - t0) * SPLIT;
  const show = (title, list) => { console.log(`\n== ${title} ==`); console.log(line("ALL", stats(list))); console.log(line("older 70% (in-sample)", stats(list.filter((t) => t.time < cut)))); console.log(line("newer 30% (out-of-sample)", stats(list.filter((t) => t.time >= cut)))); };
  show("every setup", all);
  const best = S.bestPerKillzone(all);
  show("best setup per killzone per coin (one trade per killzone)", best);
  console.log("\n-- by style (every setup)");
  for (const st of styles.concat(CAND_STYLES.map((c) => ({ id: c.specId })))) console.log(line(st.id, stats(all.filter((t) => t.styleId === st.id))));
  console.log("-- by grade"); for (const g of ["A+", "A"]) console.log(line(g, stats(all.filter((t) => t.grade === g))));
  console.log("-- by killzone"); for (const s of ["London", "NYAM", "NYPM"]) console.log(line(s, stats(all.filter((t) => t.sess === s))));
  console.log("-- by direction"); for (const [n, d] of [["long", 1], ["short", -1]]) console.log(line(n, stats(all.filter((t) => t.dir === d))));
  if (all.some((t) => t.zone.kind !== "sweep")) console.log("-- by zone kind and CHoCH link");
  if (all.some((t) => t.zone.kind !== "sweep")) for (const k of ["OB", "FVG"]) console.log(line(k, stats(all.filter((t) => t.zone.kind === k))));
  if (all.some((t) => t.zone.kind !== "sweep")) for (const k of ["origin", "continuation"]) console.log(line("CHoCH " + k, stats(all.filter((t) => t.zone.chochType === k))));
  console.log("-- by target"); for (const k of [...new Set(all.map((t) => t.targetKind))]) console.log(line(k, stats(all.filter((t) => t.targetKind === k))));
  console.log("-- by killzone scenario"); for (const k of [...new Set(all.map((t) => t.scenario))]) console.log(line(String(k), stats(all.filter((t) => t.scenario === k))));
  console.log("-- with and without each confluence");
  const names = [...new Set(all.flatMap((t) => Array.isArray(t.confluences) ? t.confluences : []))];
  // System setups do not use the older zone confluence array. Missing confluences mean none, not a broken report.
  for (const nme of names) {
    const has = (t) => Array.isArray(t.confluences) && t.confluences.includes(nme);
    console.log(line("with: " + nme, stats(all.filter(has))));
    console.log(line("without", stats(all.filter((t) => !has(t)))));
  }
  console.log("-- by confluence points"); for (const p of [...new Set(all.map((t) => t.points))].sort()) console.log(line(p + " points", stats(all.filter((t) => t.points === p))));
  console.log(`\nCoverage: ${killzonesWithSetup} of ${killzones} killzones (${(100 * killzonesWithSetup / killzones).toFixed(0)}%) had at least one setup, and ${daysWithSetup.size} of ${days.size} coin-days (${(100 * daysWithSetup.size / days.size).toFixed(0)}%). About ${(all.length / (DAYS * COINS.length)).toFixed(2)} setups per coin per day.`);
  console.log("Funnel:", Object.entries(funnel).map(([k, v]) => `${k}=${v}`).join("  "));
  console.log(args.includes("--stack") ? "Stacking allowed (--stack): several open trades per coin." : `One trade per coin: ${blockedN} setups skipped because a trade on the same coin was still open.`);
  console.log(`Hold: ${overrides.holdMode || S.DEFAULTS.holdMode}. Still open at the end of the data: ${all.filter((t) => t.outcome === "open").length}.`);
  if (STUDY === "placement") {
    console.log("\n== placement study (research only, same entry and settlement) ==");
    const keys = [...new Set(all.map((t) => `${t.stopMethod}|${t.targetMethod}`))].sort();
    for (const key of keys) {
      const [stop, target] = key.split("|");
      const st = stats(all.filter((t) => t.stopMethod === stop && t.targetMethod === target));
      const gross = stats(all.filter((t) => t.stopMethod === stop && t.targetMethod === target), "rGross");
      console.log(`${key.padEnd(28)} trades=${String(st.n).padStart(4)} win=${(st.wr * 100).toFixed(1).padStart(5)}% gross=${f2(gross.exp)}/trade net=${f2(st.exp)}/trade grossTotal=${f2(gross.sum)} netTotal=${f2(st.sum)} drawdownR=${st.dd.toFixed(2).padStart(6)} losingRun=${st.worst}`);
    }
  }
  if (ABLATION) {
    const st = stats(all);
    const gross = stats(all, "rGross");
    console.log(`Ablation result ${ABLATION}: trades=${st.n} wins=${st.wins} winRate=${(st.wr * 100).toFixed(1)}% grossR/trade=${f2(gross.exp)} netR/trade=${f2(st.exp)} grossTotal=${f2(gross.sum)} netTotal=${f2(st.sum)} drawdownR=${st.dd.toFixed(2)} longestLosingRun=${st.worst}`);
  }
  const unf = all.filter((t) => t.outcome === "unfilled");
  if (unf.length) console.log(`Entry ${overrides.entryMode || S.DEFAULTS.entryMode}: ${all.length - unf.length} of ${all.length} setups filled; not filled: ${["target-first", "expired", "stop-first"].map((w) => `${w} ${unf.filter((t) => t.unfilled === w).length}`).join(", ")}.`);
  if (opt("dump")) fs.writeFileSync(opt("dump"), JSON.stringify(all));
  if (args.includes("--write-ranking")) {
    // The track record the Enter now tab ranks setups by (engine/ranking.js). Sums per bucket only, never single trades.
    const closedAll = all.filter((t) => t.outcome === "win" || t.outcome === "loss");
    const model = closedAll.reduce((m, t) => R.addTrade(m, t), R.emptyModel());
    // evidence per group: the period, the holdout year before it (--holdout-days), and the last 90 days
    const recentFrom = Date.now() - 90 * 86400000, closed = (l) => l.filter((t) => t.outcome === "win" || t.outcome === "loss");
    for (const t of closedAll) { R.addEvidence(model, t, "main"); if (t.time >= recentFrom) R.addEvidence(model, t, "recent"); }
    for (const t of closed(holdout)) R.addEvidence(model, t, "hold");
    model.evidenceDays = { main: DAYS, hold: HOLD_DAYS, recent: 90 };
    Object.assign(model, { generatedAt: new Date().toISOString(), days: DAYS, coins: COINS, engineVersion: S.ENGINE_VERSION, holdMode: overrides.holdMode || S.DEFAULTS.holdMode, onePerCoin: !args.includes("--stack"), trades: model.buckets.all ? model.buckets.all[0] : 0 });
    fs.writeFileSync(path.join(__dirname, "..", "web", "ranking-model.json"), JSON.stringify(model));
    console.log(`Wrote cockpit/web/ranking-model.json (${model.trades} trades, ${Object.keys(model.buckets).length} buckets)`);
  }
  if (args.includes("--write-coverage")) {
    const nyDay = (ms) => new Date(ms - E.nyOffsetHours(ms) * 3600000).toISOString().slice(0, 10);
    const allDays = new Set(), anyDays = new Set(), perSess = { London: [0, 0], NYAM: [0, 0], NYPM: [0, 0] };
    const spanDays = Math.round((t1 - Math.max(t0, PERIOD_FROM)) / 86400000); // the period only, never the holdout year
    for (const s of all) anyDays.add(nyDay(s.time));
    const per = {};
    for (const s of all) per[s.sess] = (per[s.sess] || 0) + 1;
    const cov = { generatedAt: new Date().toISOString(), days: spanDays, coins: COINS, styles: styles.map((s) => s.id), fee: overrides.fee !== undefined ? overrides.fee : S.DEFAULTS.fee,
      daysWithAnySetup: anyDays.size, shareOfDaysWithAnySetup: +(anyDays.size / spanDays).toFixed(3), setupsPerDayAllCoins: +(all.length / spanDays).toFixed(2), setupsPerKillzone: per,
      killzonesWithSetupShare: +(killzonesWithSetup / killzones).toFixed(3), tradesTested: all.length, expectancyR: +stats(all).exp.toFixed(3) };
    fs.writeFileSync(path.join(__dirname, "..", "web", "coverage.json"), JSON.stringify(cov, null, 1));
    console.log("Wrote cockpit/web/coverage.json", JSON.stringify(cov));
  }
})().catch((e) => { console.error("backtest: " + ((e && e.message) || e)); process.exit(1); });
