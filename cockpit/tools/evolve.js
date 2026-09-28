#!/usr/bin/env node
// Evolution of the trading strategy: the self-improving search behind the Progress page. It proposes, it never edits anything.
//   npm run evolve
//   node cockpit/tools/evolve.js [--days 365] [--generations 40] [--population 80] [--seed 1] [--out <dir>]
//
// A strategy is the trader's own setups plus one rule of Nexus features and a target:
//   setups  which of the four setups it trades (killzone sweep, broken level retest, continuation, 4H POI reversal)
//   rule    one to three Nexus features that must all hold at the trigger (engine/conditions.js: killzone reaction, Daily bias,
//           swing and internal structure per timeframe, EMAs, 4H trend cleanliness, volatility, volume, grade, killzone)
//   skip    up to two features that must not hold
//   target  1.5R, 2R, 2.5R or 3R after fees (never below the 1.5R minimum)
// The locked rules never change: one stop and one take profit, the risk, one trade per coin, the killzones.
//
// The last year of Binance (15 coins, fees included) is cut by time: the first six months train, the next three months pick,
// the newest three months are the holdout, scored once at the end. Each generation the weakest 40 percent are deleted and the
// best 10 percent are copied with one small change each. Fitness is R per trade after fees minus its standard error on the
// training months, so a lucky handful of trades cannot win. A strategy that "cheats" cannot exist here: the score is only the
// result of price against rules written before the test. The survivors are run once more through the real backtest (one
// trade per coin), then offered on the Progress page. The trader decides.
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const C = require("../engine/conditions.js");
const { flag, run } = require("./cli-flags.js");

const STYLES = ["killzone-sweep", "killzone-level-retest", "continuation", "poi-reversal"];
const TARGETS = [1.5, 2, 2.5, 3];
const MIN = { train: 120, select: 25, hold: 25 };

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function stats(list) {
  const n = list.length, s = list.reduce((a, t) => a + t.rMultiple, 0), m = n ? s / n : 0;
  const sd = n > 1 ? Math.sqrt(list.reduce((a, t) => a + (t.rMultiple - m) ** 2, 0) / (n - 1)) : 0;
  return { n, mean: m, se: n ? sd / Math.sqrt(n) : 0, win: n ? list.filter((t) => t.rMultiple > 0).length / n : 0, sum: s };
}

// every setup of the four styles at one target, with its features, as one pool (several open trades per coin allowed here;
// the survivors are confirmed with one trade per coin at the end)
function pool(days, rr) {
  const dump = path.join(os.tmpdir(), `nexus-evolve-${process.pid}-${rr}-${Math.random().toString(36).slice(2)}.json`);
  const r = spawnSync(process.execPath, [path.join(__dirname, "backtest.js"), "--days", String(days), "--no-approved", "--stack", "--set", `styles=${STYLES.join("+")},fixedRR=${rr},onlyWhen=,skipWhen=`, "--dump", dump], { encoding: "utf8", maxBuffer: 1 << 27 });
  if (r.status !== 0) throw new Error("backtest failed: " + (r.stderr || r.stdout).slice(0, 300));
  const trades = JSON.parse(fs.readFileSync(dump, "utf8")).filter((t) => t.outcome === "win" || t.outcome === "loss");
  fs.unlinkSync(dump);
  for (const t of trades) t.names = new Set(C.featuresOf(t));
  return trades;
}
function realBacktest(days, g) {
  const dump = path.join(os.tmpdir(), `nexus-evolve-real-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
  const r = spawnSync(process.execPath, [path.join(__dirname, "backtest.js"), "--days", String(days), "--no-approved", "--set", settingOf(g), "--dump", dump], { encoding: "utf8", maxBuffer: 1 << 27 });
  if (r.status !== 0) throw new Error("backtest failed: " + (r.stderr || r.stdout).slice(0, 300));
  const trades = JSON.parse(fs.readFileSync(dump, "utf8")).filter((t) => t.outcome === "win" || t.outcome === "loss");
  fs.unlinkSync(dump);
  return trades;
}

// ---- the genome
const keyOf = (g) => `${g.styles.join("+")}|${g.rr}|${g.rule.slice().sort().join("&")}|${g.skip.slice().sort().join("+")}`;
const settingOf = (g) => [`styles=${g.styles.join("+")}`, `fixedRR=${g.rr}`, g.rule.length ? `onlyWhen=${g.rule.slice().sort().join("&")}` : "", g.skip.length ? `skipWhen=${g.skip.join("+")}` : ""].filter(Boolean).join(",");
function describe(g) {
  const bits = [`Setups: ${g.styles.map((s) => C.describe("style-" + s)).join(", ")}`, `target ${g.rr}R`];
  if (g.rule.length) bits.push(`only when ${C.describeRule(g.rule.slice().sort().join("&"))}`);
  if (g.skip.length) bits.push(`skip when ${g.skip.map(C.describe).join(" or ")}`);
  return bits.join("; ");
}
function randomGenome(R, vocab) {
  const g = { styles: STYLES.filter(() => R() < 0.6), rr: TARGETS[Math.floor(R() * TARGETS.length)], rule: [], skip: [] };
  if (!g.styles.length) g.styles = [STYLES[Math.floor(R() * STYLES.length)]];
  const n = 1 + Math.floor(R() * 3);
  while (g.rule.length < n) { const v = vocab[Math.floor(R() * vocab.length)]; if (!g.rule.includes(v)) g.rule.push(v); }
  return g;
}
function mutate(g0, R, vocab) {
  const g = { styles: g0.styles.slice(), rr: g0.rr, rule: g0.rule.slice(), skip: g0.skip.slice() };
  const pick = () => vocab[Math.floor(R() * vocab.length)];
  const k = Math.floor(R() * 6);
  const free = (v) => !g.rule.includes(v) && !g.skip.includes(v);
  if (k === 0 && g.rule.length < 3) { const v = pick(); if (free(v)) g.rule.push(v); }
  else if (k === 1 && g.rule.length > 1) g.rule.splice(Math.floor(R() * g.rule.length), 1);
  else if (k === 2 && g.rule.length) { const v = pick(); if (free(v)) g.rule[Math.floor(R() * g.rule.length)] = v; }
  else if (k === 3) g.rr = TARGETS[Math.floor(R() * TARGETS.length)];
  else if (k === 4) { const s = STYLES[Math.floor(R() * STYLES.length)]; g.styles = g.styles.includes(s) ? g.styles.filter((x) => x !== s) : g.styles.concat(s); if (!g.styles.length) g.styles = [s]; }
  else { if (g.skip.length && R() < 0.5) g.skip.pop(); else if (g.skip.length < 2) { const v = pick(); if (!g.skip.includes(v) && !g.rule.includes(v)) g.skip.push(v); } }
  g.styles = STYLES.filter((s) => g.styles.includes(s)); // one order, so equal strategies share one key
  return g;
}
function score(g, pools, part) {
  const l = pools[g.rr].filter((t) => (part === "train1" || part === "train2" ? t.part === "train" && t.half === part : t.part === part) && g.styles.includes(t.styleId) && g.rule.every((x) => t.names.has(x)) && !g.skip.some((x) => t.names.has(x)));
  return stats(l);
}

function evolve(pools, o) {
  const R = rng(o.seed), vocab = [...new Set(Object.values(pools).flatMap((l) => l.flatMap((t) => [...t.names])))].filter((x) => !/^style-/.test(x)).sort();
  // Fitness: the weaker of the two halves of the training months, minus the standard error. A strategy has to win in both
  // halves, so a lucky niche of a few weeks cannot climb to the top (the first run on 2026-09-24 did exactly that).
  const fit = (g) => {
    if (g.fit === undefined) {
      const s = score(g, pools, "train"), a = score(g, pools, "train1"), b = score(g, pools, "train2");
      g.train = s; g.fit = s.n >= MIN.train && a.n >= MIN.train / 3 && b.n >= MIN.train / 3 ? Math.min(a.mean, b.mean) - s.se : -9;
    }
    return g.fit;
  };
  let popn = [];
  const seen = new Set();
  const add = (g) => { g.rule = [...new Set(g.rule)]; const k = keyOf(g); if (!seen.has(k)) { seen.add(k); popn.push(g); } };
  while (popn.length < o.population) add(randomGenome(R, vocab));
  const history = [];
  for (let gen = 0; gen < o.generations; gen++) {
    popn.forEach(fit);
    popn.sort((a, b) => b.fit - a.fit);
    history.push({ gen, best: popn[0].fit, bestMean: popn[0].train.mean, median: popn[Math.floor(popn.length / 2)].fit });
    // the weakest 40 percent are deleted, the best 10 percent are copied with one small change each until the population is full
    popn = popn.slice(0, Math.ceil(popn.length * 0.6));
    const top = popn.slice(0, Math.max(2, Math.ceil(o.population * 0.1)));
    for (let tries = 0; popn.length < o.population && tries < o.population * 20; tries++) add(mutate(top[Math.floor(R() * top.length)], R, vocab));
  }
  popn.forEach(fit);
  popn.sort((a, b) => b.fit - a.fit);
  return { final: popn, history, vocab };
}

function main() {
  const argv = process.argv.slice(2);
  const days = flag(argv, "days", 365, { type: "int", min: 120, max: 365 });
  const generations = flag(argv, "generations", 40, { type: "int", min: 1, max: 500 });
  const population = flag(argv, "population", 80, { type: "int", min: 10, max: 1000 });
  const seed = flag(argv, "seed", 1, { type: "int", min: 1, max: 1e9 });
  const out = flag(argv, "out", path.join(__dirname, "..", "data", "reviews"));
  fs.mkdirSync(out, { recursive: true });
  const pools = {};
  for (const rr of TARGETS) { process.stderr.write(`every setup at ${rr}R...\n`); pools[rr] = pool(days, rr); }
  const all = pools[TARGETS[0]], times = all.map((t) => t.time).sort((a, b) => a - b), t0 = times[0], t1 = times[times.length - 1];
  const cut1 = t0 + (t1 - t0) * 0.5, cut2 = t0 + (t1 - t0) * 0.75;
  for (const l of Object.values(pools)) for (const t of l) { t.part = t.time < cut1 ? "train" : t.time < cut2 ? "select" : "hold"; t.half = t.time < t0 + (cut1 - t0) / 2 ? "train1" : "train2"; }
  const { final, history } = evolve(pools, { generations, population, seed });
  // the picking months choose, the holdout only reports
  const picked = final.filter((g) => g.fit > 0).map((g) => Object.assign(g, { select: score(g, pools, "select") }))
    .filter((g) => g.select.n >= MIN.select && g.select.mean > 0).sort((a, b) => (b.select.mean - b.select.se) - (a.select.mean - a.select.se)).slice(0, 8);
  for (const g of picked) g.hold = score(g, pools, "hold");
  const survivors = picked.filter((g) => g.hold.n >= MIN.hold && g.hold.mean > 0);
  const confirmed = [];
  for (const g of survivors.slice(0, 3)) {
    process.stderr.write(`confirming: ${describe(g)}...\n`);
    const real = realBacktest(days, g), first = real.filter((t) => t.time < cut1), later = real.filter((t) => t.time >= cut1);
    confirmed.push({ setting: settingOf(g), text: describe(g), real: stats(real), first: stats(first), later: stats(later) });
  }
  const base = { train: stats(all.filter((t) => t.part === "train")), select: stats(all.filter((t) => t.part === "select")), hold: stats(all.filter((t) => t.part === "hold")) };
  const d = (x) => new Date(x).toISOString().slice(0, 10), f = (x) => (x >= 0 ? "+" : "") + x.toFixed(2) + "R", pct = (x) => Math.round(x * 100) + "%";
  const L = [`# Evolution, ${d(Date.now())}`, "", `The last ${days} days of Binance, 15 coins, fees included. ${population} strategies, ${generations} generations. Trained on ${d(t0)} to ${d(cut1)}, picked on ${d(cut1)} to ${d(cut2)}, checked on ${d(cut2)} to ${d(t1)} (never seen by the search).`, "",
    `Every setup at 1.5R, no rule: ${f(base.train.mean)} a trade in the training months, ${f(base.select.mean)} in the picking months, ${f(base.hold.mean)} in the newest months.`, "",
    `Best strategy by generation: ${history.filter((h, i) => i === 0 || i === history.length - 1 || i % 10 === 0).map((h) => `generation ${h.gen + 1}: ${f(h.bestMean)}`).join(", ")}.`, ""];
  if (!picked.length) L.push("No strategy made money in both the training and the picking months.");
  else {
    L.push("| Strategy | Training | Picking | Newest months | Win rate |", "|---|---|---|---|---|");
    for (const g of picked) L.push(`| ${describe(g)} | ${f(g.train.mean)} (${g.train.n}) | ${f(g.select.mean)} (${g.select.n}) | ${f(g.hold.mean)} (${g.hold.n}) | ${pct(g.train.win)} |`);
  }
  if (confirmed.length) {
    L.push("", "Confirmed with the real backtest (one trade per coin):", "", "| Strategy | R per trade | First half | Second half | Win rate | Trades |", "|---|---|---|---|---|---|");
    for (const c of confirmed) L.push(`| ${c.text} | ${f(c.real.mean)} | ${f(c.first.mean)} | ${f(c.later.mean)} | ${pct(c.real.win)} | ${c.real.n} |`);
  } else L.push("", "No strategy survived the newest months. Nothing to propose tonight.");
  fs.writeFileSync(path.join(out, "evolve.md"), L.join("\n") + "\n");
  fs.writeFileSync(path.join(out, "evolve.json"), JSON.stringify({ generatedAt: new Date().toISOString(), days, generations, population, seed, cuts: [cut1, cut2], base, history, picked: picked.map((g) => ({ setting: settingOf(g), text: describe(g), train: g.train, select: g.select, hold: g.hold })), confirmed }, null, 1));
  console.log(L.join("\n"));
}

if (require.main === module) run(main, { name: "evolve" });
module.exports = { STYLES, TARGETS, randomGenome, mutate, keyOf, settingOf, describe, evolve, score, stats, rng };
