#!/usr/bin/env node
// Evolutionary tournament for the detector settings. It proposes, it never edits the detector.
//   npm run evolve
//   node scanner/tools/evolve.js --generations 4 --population 12 --seed 1 --coins BTC,ETH
// A population of setting variants competes on the oldest half of the history. The best ones are copied with one small
// random mutation each, the current settings always stay in as the control. The winner must then beat the control on a
// second block it never trained on, and once more on a final holdout block that is scored a single time.
// Only a variant that passes every guard is reported as PASS. The trader decides, and only then is the detector edited.

const fs = require("fs");
const path = require("path");
const E = require("../engine.js");
const { flag, run } = require("./cli.js");
const S = require("../setups.js");

const MIN_TRADES = 100;
const TRAIN_SHARE = 0.5, SELECT_SHARE = 0.25; // the rest (25 percent, the newest) is the holdout

// ---------------------------------------------------------------- what may change
// Only settings that change which trades are taken or how they end. Grade modes are left out on purpose: they only
// relabel A and A+, they never change a trade, so evolving them would only add noise.
const MUTABLE = [
  { key: "stopBufferPct", type: "num", min: 0.0002, max: 0.002, step: 0.0001 },
  { key: "retestTolPct", type: "num", min: 0.0002, max: 0.0015, step: 0.0001 },
  { key: "confirmMinutes", type: "num", min: 30, max: 240, step: 15 },
  { key: "minRiskPct", type: "num", min: 0.001, max: 0.004, step: 0.0005 },
  { key: "fixedRR", type: "num", min: 1.5, max: 3, step: 0.25, when: (c) => c.targetMode === "fixed" }, // never below the 1.5R minimum
  { key: "capRR", type: "num", min: 1.5, max: 3, step: 0.25, when: (c) => c.targetMode === "capped" },
  { key: "maxFeeR", type: "num", min: 0.05, max: 0.15, step: 0.01 }, // never above the 0.15R fee cap, never switched off
  { key: "gateMode", type: "enum", values: ["h1sw+ema", "h1sw", "ema", "h1sw+h4sw+ema", "h1sw+ema15", "dsw+h1sw+ema", "h1sw+h1int+ema", "h4sw+ema"] },
  { key: "breakGate", type: "enum", values: ["ema15start+h1sw", "ema15start", "ema15start+h1sw+h4sw", "ema15start+h1sw+ema", "ema15start+h4sw"] },
  { key: "sweepConfirm", type: "enum", values: ["choch", "any"] },
  { key: "breakConfirm", type: "enum", values: ["any", "choch"] },
  { key: "sweepMode", type: "enum", values: ["reversal", "continuation", "both"] },
  { key: "targetMode", type: "enum", values: ["fixed", "level", "capped"] },
  { key: "execTf", type: "enum", values: ["both", "m15", "m5"] },
];
const MUTABLE_KEYS = MUTABLE.map((m) => m.key);

// The rules the agent can never touch. A variant whose value differs from the current one is refused.
// Killzones, the styles list and risk per grade are not settings of the engine at all, so any key that names them is refused too.
const LOCKED = ["fee", "minRR", "holdMode", "maxHoldHours"];
const FORBIDDEN_KEY = /kill|sess|style|risk(Pct)?(A|APlus)|riskPerGrade|account/i;

const baselineConfig = () => Object.fromEntries(MUTABLE_KEYS.map((k) => [k, S.DEFAULTS[k]]));

// ---------------------------------------------------------------- seeded random numbers
function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- validation and mutation
const decimals = (step) => (String(step).split(".")[1] || "").length;
const roundTo = (v, step) => +(Math.round(v / step) * step).toFixed(decimals(step) + 2);

function validateConfig(config, baseline = S.DEFAULTS) {
  const errors = [];
  for (const k of Object.keys(config)) {
    const spec = MUTABLE.find((m) => m.key === k);
    if (LOCKED.includes(k)) {
      if (config[k] !== baseline[k]) errors.push(`${k} is locked`);
      continue;
    }
    if (!spec) { errors.push(`${k} is not an allowed setting`); continue; }
    if (FORBIDDEN_KEY.test(k)) { errors.push(`${k} names a locked rule`); continue; }
    const v = config[k];
    if (spec.type === "enum") { if (!spec.values.includes(v)) errors.push(`${k}=${v} is not an allowed value`); }
    else if (!Number.isFinite(v) || v < spec.min - 1e-12 || v > spec.max + 1e-12) errors.push(`${k}=${v} is out of bounds`);
  }
  return { ok: errors.length === 0, errors };
}

// One small random change to one allowed setting. Returns a new config, the input is never touched.
// A setting that the current mode ignores (for example capRR while the target is fixed) is skipped, a no-op would only waste a slot.
function mutate(config, rng) {
  const live = MUTABLE.filter((m) => !m.when || m.when(config));
  for (let attempt = 0; attempt < 30; attempt++) {
    const spec = live[Math.floor(rng() * live.length)];
    const next = Object.assign({}, config);
    if (spec.type === "enum") {
      const others = spec.values.filter((v) => v !== config[spec.key]);
      if (!others.length) continue;
      next[spec.key] = others[Math.floor(rng() * others.length)];
    } else {
      const steps = 1 + Math.floor(rng() * 2), dir = rng() < 0.5 ? -1 : 1;
      const v = Math.min(spec.max, Math.max(spec.min, roundTo(config[spec.key] + dir * steps * spec.step, spec.step)));
      if (v === config[spec.key]) continue;
      next[spec.key] = v;
    }
    return next;
  }
  return Object.assign({}, config);
}

const configKey = (config) => JSON.stringify(MUTABLE_KEYS.map((k) => config[k]));
const diffFromBaseline = (config, baseline) => MUTABLE_KEYS.filter((k) => config[k] !== baseline[k]).map((k) => ({ key: k, from: baseline[k], to: config[k] }));

// ---------------------------------------------------------------- data blocks and scoring
// The history is cut by time into three blocks that never overlap: oldest 50 percent to train, next 25 percent to select, newest 25 percent held out.
function splitBlocks(t0, t1) {
  const c1 = t0 + (t1 - t0) * TRAIN_SHARE, c2 = t0 + (t1 - t0) * (TRAIN_SHARE + SELECT_SHARE);
  return { train: [t0, c1], select: [c1, c2], holdout: [c2, Infinity] };
}
const inBlock = (t, [from, to]) => t >= from && t < to;

function summarize(trades) {
  const n = trades.length;
  if (!n) return { n: 0, exp: 0, se: 0, wr: 0 };
  const exp = trades.reduce((a, t) => a + t.r, 0) / n;
  const sd = n > 1 ? Math.sqrt(trades.reduce((a, t) => a + (t.r - exp) ** 2, 0) / (n - 1)) : 0;
  return { n, exp, se: sd / Math.sqrt(n), wr: trades.filter((t) => t.r > 0).length / n };
}

// Net expectancy in R after fees, minus one standard error. Too few trades cannot win.
function fitness(stats, minTrades = MIN_TRADES) {
  return stats.n < minTrades ? -Infinity : stats.exp - stats.se;
}

// The last guard. The champion must beat the control on the holdout by more than one combined standard error.
function decideVerdict(champ, base, minTrades = MIN_TRADES) {
  const reasons = [];
  if (!champ || !base) return { pass: false, reasons: ["no holdout was scored"] };
  if (champ.n < minTrades) reasons.push(`only ${champ.n} holdout trades (need ${minTrades})`);
  if (base.n < minTrades) reasons.push(`the control has only ${base.n} holdout trades (need ${minTrades})`);
  if (!(champ.exp > base.exp)) reasons.push("it does not beat the control on the holdout");
  const lower = champ.exp - base.exp - Math.sqrt(champ.se ** 2 + base.se ** 2);
  if (!(lower > 0)) reasons.push("the gain over the control is within one standard error");
  return { pass: reasons.length === 0, reasons, lowerBound: lower };
}

// ---------------------------------------------------------------- the tournament
// evaluate(configs) resolves to a Map of configKey -> [{ t, r }] (closed trades, net R after fees). blocks(): the three time blocks.
async function runTournament({ baseline, evaluate, blocks, rng, populationSize = 12, generations = 4, minTrades = MIN_TRADES, onGeneration }) {
  const evaluated = new Map(); // configKey -> { config, trades }
  const baseKey = configKey(baseline);
  const remember = async (configs) => {
    const fresh = configs.filter((c) => !evaluated.has(configKey(c)));
    if (!fresh.length) return;
    const got = await evaluate(fresh);
    for (const c of fresh) evaluated.set(configKey(c), { config: c, trades: got.get(configKey(c)) || [] });
  };
  const inTrain = (e) => e.trades.filter((t) => inBlock(t.t, blocks().train));
  const trainStats = (e) => summarize(inTrain(e));

  let pop = [baseline];
  for (let guard = 0; pop.length < populationSize && guard < populationSize * 50; guard++) {
    const m = mutate(baseline, rng);
    if (!pop.some((p) => configKey(p) === configKey(m))) pop.push(m);
  }
  const rows = [];
  for (let g = 0; g < generations; g++) {
    await remember(pop);
    const scored = pop.map((c) => { const e = evaluated.get(configKey(c)), st = trainStats(e); return { config: c, key: configKey(c), stats: st, fit: fitness(st, minTrades) }; });
    scored.sort((a, b) => (b.fit === a.fit ? (a.key < b.key ? -1 : 1) : b.fit - a.fit));
    const base = scored.find((s) => s.key === baseKey);
    const row = { generation: g + 1, population: pop.length, bestFitness: scored[0].fit, bestExp: scored[0].stats.exp, bestN: scored[0].stats.n, baselineFitness: base.fit, tested: evaluated.size, hasBaseline: true };
    rows.push(row);
    if (onGeneration) onGeneration(row);
    if (g === generations - 1) break;
    const parents = scored.slice(0, Math.max(1, Math.ceil(populationSize * 0.25))).map((s) => s.config);
    const next = parents.slice();
    if (!next.some((c) => configKey(c) === baseKey)) next.push(baseline); // the control is never dropped
    for (let guard = 0, i = 0; next.length < populationSize && guard < populationSize * 50; guard++, i++) {
      const m = mutate(parents[i % parents.length], rng);
      if (!next.some((c) => configKey(c) === configKey(m))) next.push(m);
    }
    pop = next;
  }

  // Select block: the top 3 variants by train fitness (never the control) must beat the control on data they did not train on.
  // A variant that produced exactly the control's trades is the control under another name and cannot be a finalist.
  const signature = (trades) => trades.length + "|" + trades.reduce((a, t) => a + t.r, 0).toFixed(9);
  const baseSignature = signature(evaluated.get(baseKey).trades);
  const ranked = [...evaluated.values()].filter((e) => configKey(e.config) !== baseKey && signature(e.trades) !== baseSignature)
    .map((e) => ({ config: e.config, key: configKey(e.config), trainFit: fitness(trainStats(e), minTrades), trades: e.trades }))
    .filter((c) => c.trainFit > -Infinity).sort((a, b) => (b.trainFit === a.trainFit ? (a.key < b.key ? -1 : 1) : b.trainFit - a.trainFit)).slice(0, 3);
  const baseEntry = evaluated.get(baseKey);
  const selectOf = (trades) => summarize(trades.filter((t) => inBlock(t.t, blocks().select)));
  const baseSelect = selectOf(baseEntry.trades);
  const finalists = ranked.map((c) => ({ ...c, trainStats: trainStats(evaluated.get(c.key)), selectStats: selectOf(c.trades) }));
  finalists.forEach((f) => { f.passesSelect = f.selectStats.n >= minTrades && f.selectStats.exp > baseSelect.exp; });
  const champion = finalists.filter((f) => f.passesSelect).sort((a, b) => fitness(b.selectStats, minTrades) - fitness(a.selectStats, minTrades))[0] || null;

  // Holdout: scored one time, only for the champion and the control, only when someone got this far.
  let holdout = null, verdict = { pass: false, reasons: champion ? [] : ["no variant beat the control on the select block"] };
  if (champion) {
    const holdOf = (trades) => summarize(trades.filter((t) => inBlock(t.t, blocks().holdout)));
    holdout = { champion: holdOf(champion.trades), baseline: holdOf(baseEntry.trades) };
    verdict = decideVerdict(holdout.champion, holdout.baseline, minTrades);
  }
  return { rows, tested: evaluated.size, baselineTrain: trainStats(baseEntry), baselineSelect: baseSelect, finalists, champion, holdout, verdict };
}

// ---------------------------------------------------------------- report
const fr = (x) => (x >= 0 ? "+" : "") + x.toFixed(3);
const fmtVal = (v) => (typeof v === "number" ? String(v) : `"${v}"`);
function buildReport(result, meta) {
  const L = [];
  const { verdict, champion, holdout } = result;
  L.push(`# Evolution run, ${meta.when}`, "", `Coins ${meta.coins.length}, ${meta.days} days, population ${meta.population}, generations ${meta.generations}, seed ${meta.seed}. R means multiples of the planned risk, after fees. Times are Berlin time.`, "");
  L.push(`## Verdict`, "", verdict.pass
    ? `**PASS (propose to the trader).** The champion beat the current settings on train, select and holdout. Nothing has been changed. The trader decides.`
    : `**NO CHANGE (nothing beat the baseline on unseen data).** ${verdict.reasons.length ? "Why: " + verdict.reasons.join("; ") + "." : ""}`, "");
  L.push("## Generations", "", "| Generation | Variants in play | Best train fitness | Best train R (trades) | Baseline train fitness | Variants tested so far |", "|---|---|---|---|---|---|");
  for (const r of result.rows) L.push(`| ${r.generation} | ${r.population} | ${fr(r.bestFitness)} | ${fr(r.bestExp)} (${r.bestN}) | ${fr(r.baselineFitness)} | ${r.tested} |`);
  L.push("");
  L.push("## Blocks", "", `Train is the oldest 50 percent, select the next 25 percent, holdout the newest 25 percent. The blocks never overlap.`, "");
  L.push("| Variant | Train R (trades) | Select R (trades) | Holdout R (trades) |", "|---|---|---|---|");
  const cell = (s) => (s ? `${fr(s.exp)} (${s.n})` : "not scored");
  L.push(`| Baseline (current settings) | ${cell(result.baselineTrain)} | ${cell(result.baselineSelect)} | ${cell(holdout && holdout.baseline)} |`);
  result.finalists.forEach((f, i) => L.push(`| Finalist ${i + 1}${champion && f.key === champion.key ? " (champion)" : ""} | ${cell(f.trainStats)} | ${cell(f.selectStats)} | ${champion && f.key === champion.key ? cell(holdout && holdout.champion) : "not scored"} |`));
  L.push("", "The holdout is scored one time, for the champion and the baseline only.", "");
  if (champion) {
    L.push("## Champion versus the current settings", "");
    const d = diffFromBaseline(champion.config, meta.baseline);
    if (!d.length) L.push("No setting differs.", "");
    else { for (const x of d) L.push(`- ${x.key}: ${fmtVal(x.from)} to ${fmtVal(x.to)}`); L.push(""); }
    if (holdout) {
      L.push(`Holdout: champion ${fr(holdout.champion.exp)}R over ${holdout.champion.n} trades, baseline ${fr(holdout.baseline.exp)}R over ${holdout.baseline.n} trades, gain minus one combined standard error ${fr(verdict.lowerBound)}R.`, "");
      if (holdout.champion.exp <= 0) L.push("Note: even the champion is not positive after fees on the holdout. A relative gain is not an edge.", "");
    }
  }
  const luck = result.baselineTrain.se * Math.sqrt(2 * Math.log(Math.max(2, result.tested)));
  L.push("## Multiple testing note", "", `${result.tested} variants were scored on the train block. The best of ${result.tested} random variants looks good by luck alone, by roughly ${luck.toFixed(3)}R here (one standard error times the square root of 2 ln N). That is why the select block and the holdout decide, not the train score.`, "");
  L.push("## Guards", "", "- Locked and never changed: fee, the 1.5R minimum, killzones, no overnight (holdMode), risk per grade.", `- At least ${MIN_TRADES} trades in every block that is judged.`, "- The champion must beat the baseline on select, then on the holdout by more than one combined standard error.", "- This tool only writes this report. It never edits the detector.", "");
  return L.join("\n");
}

// ---------------------------------------------------------------- data (same cache as tools/backtest2.js)
const CACHE = path.join(__dirname, "..", ".cache");
const INTERVAL = { m5: "5m", m15: "15m", h1: "1h", h4: "4h", d: "1d" };
async function barsFor(coin, tf, days, today) {
  fs.mkdirSync(CACHE, { recursive: true });
  const f = path.join(CACHE, `${coin}_${INTERVAL[tf]}_${days}_${today}.json`);
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  const pre = `${coin}_${INTERVAL[tf]}_${days}_`;
  const recent = fs.readdirSync(CACHE).filter((x) => x.startsWith(pre) && Date.now() - new Date(x.slice(pre.length, -5)).getTime() < 14 * 86400000).sort().pop();
  if (recent) return JSON.parse(fs.readFileSync(path.join(CACHE, recent), "utf8"));
  const now = Date.now();
  const data = await E.fetchBinance(E.BINANCE_PAIRS[coin], INTERVAL[tf], now - days * 86400000, now);
  fs.writeFileSync(f, JSON.stringify(data));
  return data;
}
async function loadCoin(coin, days) {
  const today = new Date().toISOString().slice(0, 10), htf = Math.max(days + 60, 120);
  const [m5, m15, h1, h4, d] = await Promise.all([barsFor(coin, "m5", days, today), barsFor(coin, "m15", days, today), barsFor(coin, "h1", htf, today), barsFor(coin, "h4", htf, today), barsFor(coin, "d", htf, today)]);
  const closed = (a) => a.slice(0, -1); // the newest candle is still forming
  return { m5: closed(m5), m15: closed(m15), h1: closed(h1), h4: closed(h4), d: closed(d) };
}

// One coin in memory at a time: load it, prepare it once, run every new variant on it, drop it.
function makeEvaluator({ coins, days, log }) {
  const span = { t0: Infinity, t1: 0 };
  const evaluate = async (configs) => {
    const out = new Map(configs.map((c) => [configKey(c), []]));
    for (const coin of coins) {
      const data = await loadCoin(coin, days);
      span.t0 = Math.min(span.t0, data.m15[0].time); span.t1 = Math.max(span.t1, data.m15[data.m15.length - 1].time);
      const c = S.prepare(data, {});
      for (const cfg of configs) {
        c.o = Object.assign({}, S.DEFAULTS, cfg);
        const res = S.scan(c, S.STYLES, { diagnose: false });
        const list = out.get(configKey(cfg));
        for (const s of res.setups) if (s.outcome !== "open") list.push({ t: s.time, r: s.rMultiple });
      }
    }
    if (log) log(`  scored ${configs.length} variant(s) on ${coins.length} coins`);
    return out;
  };
  return { evaluate, blocks: () => splitBlocks(span.t0, span.t1) };
}

// ---------------------------------------------------------------- command line
async function main() {
  const args = process.argv.slice(2);
  const days = flag(args, "days", 700, { type: "int", min: 30, max: 2000 }), generations = flag(args, "generations", 4, { type: "int", min: 1, max: 30 });
  const population = flag(args, "population", 12, { type: "int", min: 4, max: 80 }), seed = flag(args, "seed", 1, { type: "int" });
  const coins = flag(args, "coins", E.WATCHLIST, { type: "list", allowed: E.WATCHLIST });
  const started = Date.now();
  console.log(`Evolution run: ${coins.length} coins, ${days} days, population ${population}, ${generations} generations, seed ${seed}`);
  const baseline = baselineConfig();
  const { evaluate, blocks } = makeEvaluator({ coins, days, log: console.log });
  const result = await runTournament({
    baseline, evaluate, blocks, rng: makeRng(seed), populationSize: population, generations,
    onGeneration: (r) => console.log(`Generation ${r.generation}: best train fitness ${fr(r.bestFitness)} (${r.bestExp >= 0 ? "+" : ""}${r.bestExp.toFixed(3)}R over ${r.bestN} trades), baseline ${fr(r.baselineFitness)}, ${r.tested} variants tested`),
  });
  const when = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Berlin" });
  const report = buildReport(result, { when, coins, days, population, generations, seed, baseline });
  const dir = path.join(CACHE, "evolve");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, new Date().toISOString().replace(/[:.]/g, "-") + ".md");
  fs.writeFileSync(file, report);
  console.log("\n" + report);
  console.log(`Report: ${file}\nRuntime: ${((Date.now() - started) / 1000).toFixed(0)} s`);
}

if (require.main === module) run(main, { name: "evolve" });

module.exports = { MUTABLE, MUTABLE_KEYS, LOCKED, MIN_TRADES, makeRng, validateConfig, mutate, configKey, baselineConfig, diffFromBaseline, splitBlocks, inBlock, summarize, fitness, decideVerdict, runTournament, buildReport };
