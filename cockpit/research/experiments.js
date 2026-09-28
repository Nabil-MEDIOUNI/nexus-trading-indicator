#!/usr/bin/env node
// Runs a frozen research plan (cockpit/research/plans/<batch>.json) and appends every spec's result to the append-only ledger.
// Research only: user-invoked, writes files, changes no settings, schedules nothing.
//   node --max-old-space-size=12000 cockpit/research/experiments.js freeze --plan cockpit/research/plans/batch-01.json
//   node --max-old-space-size=12000 cockpit/research/experiments.js development --plan cockpit/research/plans/batch-01.json [--coins BTC]
//   node --max-old-space-size=12000 cockpit/research/experiments.js holdout --plan cockpit/research/plans/batch-01.json
// development  every spec on the development window, walk-forward folds, coin groups, trigger timeframes, paired stop and
//              target comparisons on common candidates, the walk-forward selection test, pass / fail by the plan's criterion,
//              and the finalists (at most 2 per session). Never reads the holdout window.
// holdout      reads the holdout window ONCE for the finalists of a development run; a spec hash already read is refused.
// Every evaluation goes through engine/specs.js evaluate and engine/settlement.js, the code the detector uses.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { flag, run } = require("../tools/cli-flags.js");
const E = require("../engine/market.js");
const CA = require("../engine/candidates.js");
const SP = require("../engine/specs.js");
const ST = require("../engine/settlement.js");
const S = require("../engine/stats.js");
const C = require("../engine/canonical.js");
const M = require("./killzone-matrix-v2.js");

const LEDGER_DIR = path.join(__dirname, "ledger");
const LEDGER = path.join(LEDGER_DIR, "experiments.jsonl");
const HOLDOUT_LOG = path.join(LEDGER_DIR, "holdout-access.jsonl");
const RUNS = path.join(__dirname, "runs");
const BIG = path.join(__dirname, "..", "data", "research", "experiments");
const day = (s) => Date.parse(s + "T00:00:00Z");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);

function appendLedger(line) { fs.mkdirSync(LEDGER_DIR, { recursive: true }); fs.appendFileSync(LEDGER, JSON.stringify(Object.assign({ at: new Date().toISOString() }, line)) + "\n"); }
function readJsonl(f) { return fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []; }
function loadPlan(file) {
  const plan = JSON.parse(fs.readFileSync(file, "utf8")), hash = C.hashOf(plan);
  for (const s of plan.specs) { const p = SP.validateSpec(s); if (p.length) throw new Error(`${s.specId}: ${p.join("; ")}`); }
  return { plan, hash };
}
function requireFrozen(plan, hash) {
  const f = readJsonl(LEDGER).find((x) => x.type === "plan-frozen" && x.batchId === plan.batchId);
  if (!f) throw new Error(`${plan.batchId} is not frozen; run: experiments.js freeze --plan <file>`);
  if (f.planSha256 !== hash) throw new Error(`${plan.batchId} changed after it was frozen (ledger ${f.planSha256.slice(0, 12)}, file ${hash.slice(0, 12)})`);
}

// Evaluates every spec on every event of one coin in [from, to). Returns per-spec rows and rejection counts.
function runCoin(coin, specs, from, to, source) {
  const L = M.loadCoin(coin, source);
  const c = CA.prepare(L.data, L.provenance);
  const evsN = CA.events(c, { symbol: coin, fromTime: from, toTime: to });
  // specs with entryRule.fade trade the opposite of each break: they read the same events built for the other direction
  const evsF = specs.some((sp) => sp.entryRule.fade) ? CA.events(c, { symbol: coin, fromTime: from, toTime: to, fade: true }) : [];
  const evs = evsN.concat(evsF);
  const rows = specs.map(() => []), rejects = specs.map(() => ({}));
  const bySession = new Map();
  specs.forEach((s, k) => { for (const ss of s.sessions) { if (!bySession.has(ss)) bySession.set(ss, []); bySession.get(ss).push(k); } });
  for (const ev of evs) {
    const idx = (bySession.get(ev.session) || []).filter((k) => !!specs[k].entryRule.fade === !!ev.isFade);
    if (ev.invalidReason) { for (const k of idx) rejects[k][ev.invalidReason] = (rejects[k][ev.invalidReason] || 0) + 1; continue; }
    ev.features = CA.features(ev);
    const q = [];
    for (const k of idx) {
      const rev = SP.retraceEvent(specs[k], ev);
      const res = rev ? SP.evaluate(specs[k], rev) : { qualified: false, rejectReason: "no break-leg reference" };
      if (res.qualified) q.push([k, res.plan]);
      else { const why = /^first realistic target/.test(res.rejectReason) ? "first target below 1.5R" : res.rejectReason; rejects[k][why] = (rejects[k][why] || 0) + 1; }
    }
    if (!q.length) continue;
    const paths = new Map();
    for (const [k, plan] of q) {
      const rf = specs[k].entryRule.retraceFraction || specs[k].entryRule.retestLevel || specs[k].entryRule.retraceToFvg;
      if (rf) {
        // a limit order at the retracement: it fills only if price comes back (rule limit-fill/1), then runs to the stop or the target
        const exp = (specs[k].entryRule.expiryMinutes || 180) * 60000;
        const fl = ST.fillLimit({ dir: ev.dir, level: plan.entry, stop: plan.stop, cancelPrice: plan.target, confirmedAt: ev.confirmedAt, expiryMs: exp }, c.data.m5, Infinity);
        if (!fl.filled) { rejects[k]["no fill: " + fl.reason] = (rejects[k]["no fill: " + fl.reason] || 0) + 1; continue; }
        const res = fl.stoppedOnFillBar ? { outcome: "stop" } : ST.resolve(ST.pathOf({ dir: ev.dir, entry: plan.entry, stop: plan.stop, confirmedAt: fl.fillBar + 300000 }, c.data.m5, Infinity, plan.plannedR + 1e-9), plan.plannedR);
        rows[k].push({ coin, t: ev.confirmedAt, tf: ev.triggerTimeframe, dir: ev.dir, outcome: res.outcome, r: res.outcome === "stop" ? -1 : res.outcome === "target" ? plan.plannedR : null, plannedR: plan.plannedR, sameBar: !!res.sameBarAmbiguous,
          censoring: res.censoringReason || null, logicalSignalId: ev.logicalSignalId, overlapClusterId: ev.overlapClusterId, marketClusterId: ev.marketClusterId, riskPct: Math.abs(plan.entry - plan.stop) / plan.entry, filled: true });
        continue;
      }
      const key = plan.stop;
      if (!paths.has(key)) {
        const maxR = Math.max(...q.filter(([, p]) => p.stop === key).map(([, p]) => p.plannedR));
        paths.set(key, ST.pathOf({ dir: ev.dir, entry: ev.entry, stop: plan.stop, confirmedAt: ev.confirmedAt }, c.data.m5, Infinity, maxR + 1e-9));
      }
      const res = ST.resolve(paths.get(key), plan.plannedR);
      rows[k].push({ coin, t: ev.confirmedAt, tf: ev.triggerTimeframe, dir: ev.dir, outcome: res.outcome, r: res.outcome === "stop" ? -1 : res.outcome === "target" ? plan.plannedR : null, plannedR: plan.plannedR, sameBar: !!res.sameBarAmbiguous,
        censoring: res.censoringReason || null, logicalSignalId: ev.logicalSignalId, overlapClusterId: ev.overlapClusterId, marketClusterId: ev.marketClusterId, riskPct: Math.abs(ev.entry - plan.stop) / ev.entry });
    }
  }
  return { rows, rejects, provenance: L.provenance, events: evs.length };
}

function runAll(specs, coins, from, to, source) {
  const rows = specs.map(() => []), rejects = specs.map(() => ({})), provenance = {};
  let events = 0;
  for (const coin of coins) {
    let r;
    try { r = runCoin(coin, specs, from, to, source); } catch (e) { console.error(`${coin}: skipped (${e.message})`); provenance[coin] = { skipped: e.message }; continue; }
    r.rows.forEach((x, k) => rows[k].push(...x));
    r.rejects.forEach((x, k) => { for (const [w, n] of Object.entries(x)) rejects[k][w] = (rejects[k][w] || 0) + n; });
    provenance[coin] = r.provenance; events += r.events;
    console.error(`${coin}: ${r.events} events`);
  }
  return { rows, rejects, provenance, events };
}

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const settledOf = (rows) => rows.filter((x) => x.outcome === "stop" || x.outcome === "target");

function judge(plan, spec, rows) {
  const sm = S.summarize(rows, { iterations: 2000 });
  const st = settledOf(rows);
  const folds = plan.windows.folds.map(([a, b]) => { const x = st.filter((r) => r.t >= day(a) && r.t < day(b)); return { from: a, to: b, settled: x.length, avgR: r3(mean(x.map((r) => r.r))) }; });
  const groups = Object.fromEntries(Object.entries(plan.coinGroups).map(([g, cs]) => { const x = st.filter((r) => cs.includes(r.coin)); return [g, { settled: x.length, avgR: r3(mean(x.map((r) => r.r))) }]; }));
  const byTf = Object.fromEntries(["5m", "15m"].map((tf) => { const x = st.filter((r) => r.tf === tf); return [tf, { settled: x.length, avgR: r3(mean(x.map((r) => r.r))) }]; }));
  const byDir = Object.fromEntries([[1, "long"], [-1, "short"]].map(([d, n]) => { const x = st.filter((r) => r.dir === d); return [n, { settled: x.length, avgR: r3(mean(x.map((r) => r.r))) }]; }));
  const bySymbol = {};
  for (const r of st) { const b = (bySymbol[r.coin] = bySymbol[r.coin] || { settled: 0, sum: 0 }); b.settled++; b.sum += r.r; }
  for (const b of Object.values(bySymbol)) { b.avgR = r3(b.sum / b.settled); delete b.sum; }
  const foldsPositive = folds.filter((f) => f.avgR > 0).length;
  const reasons = [];
  if (!(sm.settled >= 150)) reasons.push(`settled ${sm.settled} < 150`);
  if (!(sm.avgR > 0)) reasons.push(`mean R ${sm.avgR} <= 0`);
  if (!(sm.ci90 && sm.ci90[0] > 0)) reasons.push(`90% lower bound ${sm.ci90 ? sm.ci90[0] : null} <= 0`);
  if (foldsPositive < 4) reasons.push(`${foldsPositive} of 6 folds positive`);
  if (!Object.values(groups).every((g) => g.avgR > 0)) reasons.push("not positive in both coin groups");
  return { summary: sm, folds, foldsPositive, groups, byTf, byDir, bySymbol, passes: reasons.length === 0, failReasons: reasons };
}

// Stop and target variants against their parent: the common logical signals (fixed entry; the variant's own stop and target)
// and the full cohorts, with the change in eligible counts.
function paired(specs, rows) {
  const out = {};
  const byId = new Map(specs.map((s, k) => [s.specId, k]));
  specs.forEach((s, k) => {
    if (!["stop-variant", "target-variant"].includes(s.role)) return;
    const pk = byId.get(s.parent);
    if (pk === undefined) return;
    const a = new Map(settledOf(rows[pk]).map((r) => [r.logicalSignalId, r])), b = new Map(settledOf(rows[k]).map((r) => [r.logicalSignalId, r]));
    const common = [...a.keys()].filter((id) => b.has(id));
    out[s.specId] = {
      parent: s.parent, commonSignals: common.length, parentOnly: a.size - common.length, variantOnly: b.size - common.length,
      commonParentAvgR: r3(mean(common.map((id) => a.get(id).r))), commonVariantAvgR: r3(mean(common.map((id) => b.get(id).r))),
      commonChangedOutcome: common.filter((id) => a.get(id).outcome !== b.get(id).outcome).length,
      commonStopThenVariantTarget: common.filter((id) => a.get(id).outcome === "stop" && b.get(id).outcome === "target").length,
      commonTargetThenVariantStop: common.filter((id) => a.get(id).outcome === "target" && b.get(id).outcome === "stop").length,
      fullParentAvgR: r3(mean([...a.values()].map((r) => r.r))), fullVariantAvgR: r3(mean([...b.values()].map((r) => r.r))),
      parentUnresolved: rows[pk].length - a.size, variantUnresolved: rows[k].length - b.size,
    };
  });
  return out;
}

// Walk-forward selection: at each fold start pick, per session, the spec with the best 90% lower bound on the development data
// before that fold, then read its result inside the fold.
function walkForward(plan, specs, rows) {
  const out = [];
  const devFrom = day(plan.windows.development.from);
  for (const [a, b] of plan.windows.folds) {
    for (const sess of ["London", "NYAM", "NYPM"]) {
      let best = null;
      specs.forEach((s, k) => {
        if (!s.sessions.includes(sess)) return;
        const train = settledOf(rows[k]).filter((r) => r.t >= devFrom && r.t < day(a));
        if (train.length < 60) return;
        const ci = S.clusterBootstrap(train.map((r) => ({ r: r.r, cluster: r.marketClusterId })), { iterations: 500 });
        if (ci.lo !== null && (!best || ci.lo > best.lo)) best = { k, lo: ci.lo, trainAvgR: r3(mean(train.map((r) => r.r))), trainSettled: train.length };
      });
      if (!best) { out.push({ fold: [a, b], session: sess, chosen: null }); continue; }
      const test = settledOf(rows[best.k]).filter((r) => r.t >= day(a) && r.t < day(b));
      out.push({ fold: [a, b], session: sess, chosen: specs[best.k].specId, trainLower90: best.lo, trainAvgR: best.trainAvgR, trainSettled: best.trainSettled, testSettled: test.length, testAvgR: r3(mean(test.map((r) => r.r))) });
    }
  }
  const agg = {};
  for (const sess of ["London", "NYAM", "NYPM"]) {
    const f = out.filter((x) => x.session === sess && x.chosen);
    const n = f.reduce((s, x) => s + x.testSettled, 0), tot = f.reduce((s, x) => s + (x.testAvgR || 0) * x.testSettled, 0);
    agg[sess] = { folds: f.length, testSettled: n, testAvgR: n ? r3(tot / n) : null, positiveFolds: f.filter((x) => x.testAvgR > 0).length };
  }
  return { perFold: out, bySession: agg };
}

// Written line by line: a batch holds millions of rows, more than one string can hold.
function writeRows(dir, specs, rows) {
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, "outcomes.jsonl"), fd = fs.openSync(f, "w"), h = crypto.createHash("sha256");
  let buf = [];
  const flush = () => { if (!buf.length) return; const s = buf.join(""); fs.writeSync(fd, s); h.update(s); buf = []; };
  specs.forEach((s, k) => { for (const r of rows[k]) { buf.push(JSON.stringify(Object.assign({ specId: s.specId }, r)) + "\n"); if (buf.length >= 20000) flush(); } });
  flush();
  fs.closeSync(fd);
  return h.digest("hex");
}

async function development(argv, plan, hash) {
  requireFrozen(plan, hash);
  const coins = flag(argv, "coins", E.WATCHLIST, { type: "list", allowed: E.WATCHLIST });
  const w = plan.windows.development, t0 = Date.now();
  const specs = plan.specs.map((s) => Object.assign({}, s, { role: s.role || "family" }));
  const { rows, rejects, provenance, events } = runAll(specs, coins, day(w.from), day(w.to), "binance");
  const results = specs.map((s, k) => Object.assign({ specId: s.specId, family: s.family, role: s.role, parent: s.parent || null, sessions: s.sessions, specHash: SP.specHash(s),
    conditions: (s.entryRule.conditions || []).map((c) => c.text), stopKind: s.stopRule.kind, targetGroups: s.targetRule.referencePolicy.groups, triggerKinds: s.trigger.confirmation.kinds, triggerTfs: s.trigger.allowedTimeframes, minMinutes: s.trigger.confirmation.minMinutesIntoKillzone,
    rejections: rejects[k] }, judge(plan, s, rows[k])));
  const finalists = [];
  for (const sess of ["London", "NYAM", "NYPM"]) {
    const ok = results.filter((r) => r.passes && r.role !== "placebo" && r.sessions.includes(sess)).sort((a, b) => b.summary.ci90[0] - a.summary.ci90[0]);
    finalists.push(...ok.slice(0, 2).map((r) => ({ session: sess, specId: r.specId, specHash: r.specHash, devLower90: r.summary.ci90[0], devAvgR: r.summary.avgR, devSettled: r.summary.settled })));
  }
  const runId = `${plan.batchId}-development${coins.length < E.WATCHLIST.length ? "-" + coins.join("-") : ""}`;
  const big = path.join(BIG, runId), dir = path.join(RUNS, runId);
  const rowsHash = writeRows(big, specs, rows);
  const out = {
    schema: "nexus-run-manifest/1", kind: "research-development", runId, batchId: plan.batchId, planSha256: hash, command: `node cockpit/research/experiments.js development ${argv.join(" ")}`.trim(),
    generatedAt: new Date().toISOString(), runSeconds: Math.round((Date.now() - t0) / 1000), window: w, coins, events, source: plan.source,
    code: Object.fromEntries(["engine/candidates.js", "engine/specs.js", "engine/settlement.js", "engine/stats.js", "engine/market.js", "research/experiments.js"].map((f) => [f, sha(fs.readFileSync(path.join(__dirname, "..", f)))])),
    inputs: provenance, outputs: { outcomes: path.relative(path.join(__dirname, ".."), path.join(big, "outcomes.jsonl")).replace(/\\/g, "/"), outcomesSha256: rowsHash },
    trials: specs.length, passing: results.filter((r) => r.passes).map((r) => r.specId), finalists,
  };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(dir, "results.json"), JSON.stringify({ results, paired: paired(specs, rows), walkForward: walkForward(plan, specs, rows) }, null, 2));
  for (const r of results) appendLedger({ type: "spec-run", phase: "development", runId, batchId: plan.batchId, specId: r.specId, specHash: r.specHash, parent: r.parent, role: r.role, changed: { conditions: r.conditions, stopKind: r.stopKind, targetGroups: r.targetGroups, triggerKinds: r.triggerKinds, triggerTfs: r.triggerTfs, minMinutes: r.minMinutes }, rationale: plan.specs.find((s) => s.specId === r.specId).hypothesis, window: w, source: plan.source.exchange, coins: coins.length, result: { settled: r.summary.settled, unresolved: r.summary.unresolved, avgR: r.summary.avgR, ci90: r.summary.ci90, foldsPositive: r.foldsPositive, passes: r.passes, failReasons: r.failReasons } });
  appendLedger({ type: "run-complete", phase: "development", runId, batchId: plan.batchId, trials: specs.length, passing: out.passing.length, finalists: finalists.map((f) => f.specId) });
  console.error(`${runId}: ${specs.length} specs, ${out.passing.length} pass development, finalists: ${finalists.map((f) => f.specId).join(", ") || "none"} (${out.runSeconds} s)`);
}

// One read of an untouched window for a list of finalists. kind: "time" (plan.windows.holdout) or "new-coins".
async function readHoldout(argv, plan, hash, kind) {
  requireFrozen(plan, hash);
  const dev = JSON.parse(fs.readFileSync(path.join(RUNS, `${plan.batchId}-development`, "manifest.json"), "utf8"));
  if (dev.planSha256 !== hash) throw new Error("the development run used a different plan");
  let finals = dev.finalists;
  const log = readJsonl(HOLDOUT_LOG);
  if (kind === "time" && plan.windows.newCoinHoldout && !argv.includes("--no-gate")) { // --no-gate: read the time window for every finalist (provisional evidence, never validation)
    const nc = path.join(RUNS, `${plan.batchId}-new-coins`, "results.json");
    if (!fs.existsSync(nc)) throw new Error("run the new-coin holdout first: only its passing finalists may read the time holdout");
    const passed = new Set(JSON.parse(fs.readFileSync(nc, "utf8")).results.filter((r) => r.validated).map((r) => r.specId));
    finals = finals.filter((f) => passed.has(f.specId));
  }
  if (!finals.length) { appendLedger({ type: "holdout-skipped", batchId: plan.batchId, kind, reason: kind === "time" ? "no finalist passed the earlier gates" : "no finalists passed development" }); console.error(`no finalists for the ${kind} holdout: it stays untouched`); return; }
  const used = log.filter((x) => (x.kind || "time") === kind);
  const again = finals.filter((f) => used.some((x) => x.specHash === f.specHash));
  if (again.length) throw new Error(`the ${kind} holdout was already read for ${again.map((f) => f.specId).join(", ")}: it can be read only once`);
  const specs = finals.map((f) => plan.specs.find((s) => s.specId === f.specId));
  const w = kind === "time" ? plan.windows.holdout : kind === "old-years" ? plan.windows.oldYears : plan.windows.newCoinHoldout;
  for (const f of finals) fs.appendFileSync(HOLDOUT_LOG, JSON.stringify({ at: new Date().toISOString(), kind, batchId: plan.batchId, specId: f.specId, specHash: f.specHash, window: w }) + "\n");
  const priorReads = used.length; // every earlier read of this window kind counts against the significance bar
  const alpha = 0.1 / (priorReads + specs.length), minSettled = kind === "time" || kind === "old-years" ? 100 : 150;
  const coins = kind === "time" ? E.WATCHLIST : w.coins, srcSet = kind === "old-years" ? "binance-2018-19" : "binance", t0 = Date.now();
  const { rows, provenance, events } = runAll(specs, coins, day(w.from), day(w.to), srcSet);
  const results = specs.map((s, i) => {
    const sm = S.summarize(rows[i], { iterations: 4000 });
    const validated = sm.settled >= minSettled && sm.avgR > 0 && sm.pNotPositive !== null && sm.pNotPositive < alpha;
    return { specId: s.specId, specHash: SP.specHash(s), session: s.sessions[0], summary: sm, validated, threshold: { pNotPositiveBelow: r3(alpha), settledAtLeast: minSettled, readsCounted: priorReads + specs.length }, bySymbol: judge(plan, s, rows[i]).bySymbol };
  });
  const runId = `${plan.batchId}-${kind === "time" ? "holdout" : kind}`, dir = path.join(RUNS, runId);
  const rowsHash = writeRows(path.join(BIG, runId), specs, rows);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ schema: "nexus-run-manifest/1", kind: kind === "time" ? "research-holdout" : kind === "old-years" ? "research-old-years-holdout" : "research-new-coin-holdout", runId, batchId: plan.batchId, planSha256: hash, generatedAt: new Date().toISOString(), runSeconds: Math.round((Date.now() - t0) / 1000), window: w, coins, events, inputs: provenance, outcomesSha256: rowsHash, command: `node cockpit/research/experiments.js ${kind === "time" ? "holdout" : "new-coins"} ${argv.join(" ")}`.trim() }, null, 2));
  fs.writeFileSync(path.join(dir, "results.json"), JSON.stringify({ results }, null, 2));
  for (const r of results) appendLedger({ type: "spec-run", phase: kind === "time" ? "holdout" : kind === "old-years" ? "old-years-holdout" : "new-coin-holdout", runId, batchId: plan.batchId, specId: r.specId, specHash: r.specHash, window: w, source: "Binance", result: { settled: r.summary.settled, avgR: r.summary.avgR, ci90: r.summary.ci90, pNotPositive: r.summary.pNotPositive, validated: r.validated, alpha: r.threshold.pNotPositiveBelow } });
  console.error(results.map((r) => `${r.specId}: ${r.summary.settled} settled, mean ${r.summary.avgR}R, p ${r.summary.pNotPositive} (needs < ${r.threshold.pNotPositiveBelow}) -> ${r.validated ? "VALIDATED (proxy)" : "not validated"}`).join("\n"));
}
const holdout = (argv, plan, hash) => readHoldout(argv, plan, hash, "time");

async function main() {
  const argv = process.argv.slice(2), cmd = argv[0];
  const { plan, hash } = loadPlan(flag(argv, "plan", path.join(__dirname, "plans", "batch-01.json")));
  if (cmd === "freeze") {
    if (readJsonl(LEDGER).some((x) => x.type === "plan-frozen" && x.batchId === plan.batchId)) throw new Error(`${plan.batchId} is already frozen`);
    appendLedger({ type: "plan-frozen", batchId: plan.batchId, planSha256: hash, specs: plan.specs.length, windows: plan.windows, successCriterion: plan.successCriterion, priorPeeks: plan.priorPeeks || [] });
    console.error(`${plan.batchId} frozen: ${hash}`);
    return;
  }
  if (cmd === "development") return development(argv.slice(1), plan, hash);
  if (cmd === "holdout") return holdout(argv.slice(1), plan, hash);
  if (cmd === "old-years") return readHoldout(argv.slice(1), plan, hash, "old-years");
  if (cmd === "new-coins") return readHoldout(argv.slice(1), plan, hash, "new-coins");
  throw new Error("usage: experiments.js freeze|development|new-coins|old-years|holdout --plan <file>");
}

if (require.main === module) run(main, { name: "experiments" });
module.exports = { runCoin, judge, paired, walkForward, loadPlan };
