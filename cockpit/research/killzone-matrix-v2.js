#!/usr/bin/env node
// The active kill-zone research matrix, version 2 (matrix "kzm/2"). Research only: writes files, changes no settings, schedules
// nothing. The legacy version 1 and its reproduced output are kept as provenance in research/legacy/ and research/runs/.
//   node --max-old-space-size=8000 cockpit/research/killzone-matrix.js [--from 2022-08-15] [--to 2026-09-19] [--coins BTC,ETH]
//        [--source binance|kraken] [--out <dir>]
// What it records, per session (London, NY AM, NY PM; Asia is context only; NY Lunch never enters), from the shared candidate
// builder (engine/candidates.js), so the matrix studies exactly what the detector sees:
//   events     every closed 5m and 15m CHoCH / BOS in the killzone: the causal before / during snapshot (features), the three
//              structural stop references, the first realistic structural target for both reference policies (levels only,
//              levels plus unmitigated swings) and the settled outcome of each (engine/settlement.js, closed 5m candles, stop first
//              on a shared candle, no time exit, unresolved when the data ends or has a gap)
//   killzones  per killzone: before (gap into it, preceding behaviour), during (first side taken, range, close) and after (the
//              4 hours after it closed, in units of the preceding range; an outcome for that killzone, never an input to it)
//   funnel     windows available, data-complete windows, events, invalid events with the exact reason, stop and target
//              rejections, qualified, settled and unresolved, by session and trigger timeframe
// RSI, volume and equal highs / lows are not computed, stored or compared (tests/matrix.test.js checks the output schema).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { flag, run } = require("../tools/cli-flags.js");
const E = require("../engine/market.js");
const CA = require("../engine/candidates.js");
const ST = require("../engine/settlement.js");
const C = require("../engine/canonical.js");

const MATRIX_VERSION = "kzm/2";
const MIN = 60000, HOUR = 60 * MIN;
const STOP_KINDS = ["break-leg-extreme", "killzone-extreme", "swing-15m"];
const MIN_R = 1.5;
const POLICIES = { "levels+swings": ["levels", "swings"], levels: ["levels"] };
const TF_KEYS = { m5: "5m", m15: "15m", h1: "1h", h4: "4h", d: "1d" };

function loadCoin(coin, source) {
  if (source === "binance-2018-19") {
    const H = require("./history.js");
    const data = {}; for (const [k, tf] of Object.entries(TF_KEYS)) data[k] = H.load(coin, tf, "binance-2018-19");
    const m = H.manifest("binance-2018-19");
    return { data, provenance: { exchange: "Binance", sourceRole: "historical-proxy", symbol: H.OLD_COINS[coin], series: Object.fromEntries(Object.values(TF_KEYS).map((tf) => [tf, m.series[`${coin}_${tf}`] ? { sha256: m.series[`${coin}_${tf}`].sha256, bars: m.series[`${coin}_${tf}`].bars, gaps: m.series[`${coin}_${tf}`].gaps } : null])) } };
  }
  if (source === "binance") {
    const H = require("./history.js");
    const data = {}; for (const [k, tf] of Object.entries(TF_KEYS)) data[k] = H.load(coin, tf);
    const m = H.manifest();
    return { data, provenance: { exchange: "Binance", sourceRole: "historical-proxy", symbol: E.BINANCE_PAIRS[coin] || H.NEW_COINS[coin], series: Object.fromEntries(Object.values(TF_KEYS).map((tf) => [tf, m.series[`${coin}_${tf}`] ? { sha256: m.series[`${coin}_${tf}`].sha256, bars: m.series[`${coin}_${tf}`].bars, gaps: m.series[`${coin}_${tf}`].gaps } : null])) } };
  }
  throw new Error(`unknown source ${source}`);
}

// The baseline spec of each stop reference and target policy: no conditions, so the matrix evaluates candidates with exactly
// the code the detector uses (engine/specs.js evaluate).
const SP = require("../engine/specs.js");
const T = require("./spec-template.js");
const BASE_SPECS = Object.fromEntries(STOP_KINDS.map((k) => [k, Object.fromEntries(Object.entries(POLICIES).map(([p, g]) => [p, T.make({ specId: `matrix-${k}-${p.replace("+", "-")}`, sessions: CA.SESSIONS, stopKind: k, targetGroups: g })]))]));

// One matrix row per event. Paths are shared by the policies of one stop reference.
function rowOf(ev, bars5, closedUntil) {
  const f = CA.features(ev);
  const row = { id: ev.logicalSignalId, symbol: ev.symbol, t: ev.confirmedAt, day: ev.killzoneDay, session: ev.session, tf: ev.triggerTimeframe, kind: ev.triggerKind, dir: ev.dir, entry: ev.entry,
    overlapClusterId: ev.overlapClusterId, marketClusterId: ev.marketClusterId, invalid: ev.invalidReason, f: ev.invalidReason ? null : f, plans: {} };
  if (ev.invalidReason) return row;
  for (const kind of STOP_KINDS) {
    const evals = Object.fromEntries(Object.keys(POLICIES).map((p) => [p, SP.evaluate(BASE_SPECS[kind][p], ev)]));
    const any = Object.values(evals).find((x) => x.plan);
    if (!any) { const why = Object.values(evals)[0].rejectReason; row.plans[kind] = { no: why, stage: why.startsWith("no opposing") ? "target" : "stop" }; continue; }
    const risk = Math.abs(any.plan.entry - any.plan.stop);
    const p = { riskPct: Math.round((risk / ev.entry) * 1e6) / 1e4, policies: {} };
    const maxR = Math.max(0, ...Object.values(evals).filter((x) => x.plan).map((x) => x.plan.plannedR));
    const path = maxR >= MIN_R - 1e-9 ? ST.pathOf({ dir: ev.dir, entry: ev.entry, stop: any.plan.stop, confirmedAt: ev.confirmedAt }, bars5, closedUntil, maxR + 1e-9) : null;
    for (const [k, e] of Object.entries(evals)) {
      if (!e.plan) { p.policies[k] = { no: e.rejectReason }; continue; }
      const R = e.plan.plannedR, ref = e.plan.targetReferences[0].kind;
      if (!e.qualified) { p.policies[k] = { no: e.rejectReason.startsWith("first realistic target") ? "first target below 1.5R" : e.rejectReason, R: Math.round(R * 1000) / 1000, ref }; continue; }
      const res = ST.resolve(path, R);
      p.policies[k] = { R: Math.round(R * 1000) / 1000, ref, outcome: res.outcome, r: res.outcome === "stop" ? -1 : res.outcome === "target" ? R : null, resolvedAt: res.resolvedAt || null, sameBar: !!res.sameBarAmbiguous, censoring: res.censoringReason || null };
    }
    if (path) p.mfeBeforeStop = path.fx.length ? Math.round(path.fx[path.fx.length - 1][1] * 1000) / 1000 : 0;
    row.plans[kind] = p;
  }
  return row;
}

// Before / during / after per killzone. The 4 hours after the close are an outcome of that killzone only.
function killzoneRows(c, symbol, from, to) {
  const out = [], G = c.groups, R = c.groupRange, m5 = c.data.m5;
  for (let gi = 0; gi < G.length; gi++) {
    const g = G[gi];
    if (!CA.SESSIONS.includes(g.sess)) continue;
    const kz = CA.killzoneAt(g.bars[0].time);
    if (!kz || kz.start < from || kz.start >= to) continue;
    const expected = Math.round((kz.end - kz.start) / (15 * MIN)), complete = g.bars.length === expected && g.bars[0].time === kz.start;
    const P = g.prevIdx >= 0 ? R[g.prevIdx] : null, prng = P ? P.hi - P.lo || null : null, r = R[gi];
    let firstSide = null, firstMin = null;
    if (P) for (const b of g.bars) { const up = b.high > P.hi, dn = b.low < P.lo; if (up || dn) { firstSide = up && dn ? "both in one candle" : up ? "high" : "low"; firstMin = Math.round((b.time - kz.start) / MIN); break; } }
    const iA = ST.firstAtOrAfter(m5, kz.end), after = [];
    for (let k = iA; k < m5.length && m5[k].time < kz.end + 4 * HOUR; k++) after.push(m5[k]);
    out.push({
      symbol, day: kz.day, session: g.sess, start: kz.start, complete, bars15: g.bars.length, expected15: expected,
      before: P ? { precedingSession: G[g.prevIdx].sess, gap: prng ? Math.round(((r.open - P.close) / prng) * 1000) / 1000 : null, openVsPrevious: r.open > P.hi ? "above" : r.open < P.lo ? "below" : "inside" } : null,
      during: { firstSide, firstMinute: firstMin, rangeVsPrevious: prng ? Math.round(((r.hi - r.lo) / prng) * 1000) / 1000 : null, closeVsOpen: prng ? Math.round(((r.close - r.open) / prng) * 1000) / 1000 : null, tookHigh: P ? r.hi > P.hi : null, tookLow: P ? r.lo < P.lo : null },
      after4h: after.length ? { bars5: after.length, coverage: Math.round((after.length / 48) * 100) / 100, move: prng ? Math.round(((after[after.length - 1].close - r.close) / prng) * 1000) / 1000 : null, extendedHigh: after.some((b) => b.high > r.hi), extendedLow: after.some((b) => b.low < r.lo) } : null,
    });
  }
  return out;
}

// Build the matrix for one coin over [from, to). Returns { rows, killzones, funnel, provenance }.
function coinMatrix(coin, { from, to, source = "binance", closedUntil = Infinity, data: given } = {}) {
  const L = given || loadCoin(coin, source);
  const c = CA.prepare(L.data, L.provenance);
  const evs = CA.events(c, { symbol: coin, fromTime: from, toTime: to, closedUntil });
  const rows = evs.map((ev) => rowOf(ev, c.data.m5, closedUntil));
  return { rows, killzones: killzoneRows(c, coin, from, to), funnel: evs.funnel, provenance: L.provenance, ctx: c, events: evs };
}

// The event-to-outcome funnel by session and trigger timeframe for one stop reference and target policy.
function funnelOf(rows, killzones, stopKind = "break-leg-extreme", policy = "levels+swings") {
  const f = {};
  const cell = (s, tf) => (f[`${s}|${tf}`] = f[`${s}|${tf}`] || { windows: 0, completeWindows: 0, events: 0, invalid: {}, stopRejected: {}, targetRejected: {}, qualified: 0, settled: 0, unresolved: {} });
  for (const k of killzones) for (const tf of ["5m", "15m"]) { const x = cell(k.session, tf); x.windows++; if (k.complete) x.completeWindows++; }
  for (const r of rows) {
    const x = cell(r.session, r.tf); x.events++;
    if (r.invalid) { x.invalid[r.invalid] = (x.invalid[r.invalid] || 0) + 1; continue; }
    const p = r.plans[stopKind];
    if (p.no) { const b = p.stage === "target" ? x.targetRejected : x.stopRejected; b[p.no] = (b[p.no] || 0) + 1; continue; }
    const q = p.policies[policy];
    if (q.no) { x.targetRejected[q.no] = (x.targetRejected[q.no] || 0) + 1; continue; }
    x.qualified++;
    if (q.outcome === "unresolved") x.unresolved[q.censoring] = (x.unresolved[q.censoring] || 0) + 1; else x.settled++;
  }
  return f;
}

// The feature-coverage report: each Pine table timeframe and field against what the matrix records and where it comes from.
function featureCoverage() {
  const rows = [];
  for (const [pine, name, key, src] of [["W", "Weekly", "W", "Daily candles grouped Monday 00:00 UTC (weeksOf)"], ["D", "Daily", "D", "1d"], ["240", "4H", "H4", "4h"], ["60", "1H", "H1", "1h"], ["15", "15m", "M15", "15m"], ["5", "5m", "M5", "5m"], ["1", "1m", null, "not in the matrix: no equivalent Kraken 1m history (see docs/cockpit.md, 1m)"]]) {
    for (const field of ["swing", "internal", "EMA"]) rows.push({ pineTimeframe: pine, timeframe: name, field, matrixFeature: key ? `${field === "swing" ? "sw" : field === "internal" ? "int" : "ema"}.${key}` : null, source: src, knownAt: key ? "close of the last candle of that timeframe closed at confirmedAt" : null, recorded: !!key });
  }
  for (const [lvl, knownAt] of [["previous killzone high / low", "end of that killzone"], ["the killzone before it", "its end"], ["Asia high / low (NY AM, NY PM)", "Asia end"], ["previous NY PM high / low", "its end"], ["previous Daily high / low", "daily close"], ["previous 4H high / low", "4H close"], ["previous Weekly high / low", "weekly close (complete weeks only)"]]) rows.push({ timeframe: "levels", field: lvl, recorded: true, knownAt, source: "killzone clock on 15m candles; 4h, 1d, weekly candles" });
  for (const x of ["RSI", "volume", "equal highs / lows"]) rows.push({ timeframe: "excluded", field: x, recorded: false, knownAt: null, source: "excluded by the redesign brief: visual only, never a feature" });
  return rows;
}

const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
function writeJsonl(file, rows) { fs.writeFileSync(file, rows.map((r) => JSON.stringify(r)).join("\n") + (rows.length ? "\n" : "")); return sha(fs.readFileSync(file)); }

async function main() {
  const argv = process.argv.slice(2);
  const from = Date.parse(flag(argv, "from", "2022-08-15") + "T00:00:00Z"), to = Date.parse(flag(argv, "to", "2026-09-19") + "T00:00:00Z");
  const source = flag(argv, "source", "binance");
  const coins = flag(argv, "coins", E.WATCHLIST, { type: "list", allowed: E.WATCHLIST });
  const runId = `${MATRIX_VERSION.replace("/", "")}-${source}-${new Date(from).toISOString().slice(0, 10)}-${new Date(to).toISOString().slice(0, 10)}`;
  const out = flag(argv, "out", path.join(__dirname, "..", "data", "research", "matrix", runId));
  fs.mkdirSync(out, { recursive: true });
  const all = { rows: [], killzones: [], engineFunnel: {}, provenance: {} };
  for (const coin of coins) {
    let m;
    try { m = coinMatrix(coin, { from, to, source }); } catch (e) { console.error(`${coin}: skipped (${e.message})`); all.provenance[coin] = { skipped: e.message }; continue; }
    all.rows.push(...m.rows); all.killzones.push(...m.killzones); all.provenance[coin] = m.provenance;
    for (const [k, v] of Object.entries(m.funnel)) all.engineFunnel[k] = (all.engineFunnel[k] || 0) + v;
    console.error(`${coin}: ${m.killzones.length} killzones, ${m.rows.length} events`);
  }
  const hashes = { events: writeJsonl(path.join(out, "events.jsonl"), all.rows), killzones: writeJsonl(path.join(out, "killzones.jsonl"), all.killzones) };
  const funnels = {};
  for (const k of STOP_KINDS) for (const p of Object.keys(POLICIES)) funnels[`${k}|${p}`] = funnelOf(all.rows, all.killzones, k, p);
  fs.writeFileSync(path.join(out, "funnel.json"), JSON.stringify({ engineFunnel: all.engineFunnel, byStopAndPolicy: funnels }, null, 2));
  fs.writeFileSync(path.join(out, "feature-coverage.json"), JSON.stringify(featureCoverage(), null, 2));
  const codeFiles = ["research/killzone-matrix.js", "engine/candidates.js", "engine/settlement.js", "engine/market.js", "engine/killzone-compare.js", "engine/canonical.js"];
  const manifest = {
    schema: "nexus-run-manifest/1", kind: "research-matrix", matrixVersion: MATRIX_VERSION, runId, command: `node cockpit/research/killzone-matrix.js ${argv.join(" ")}`.trim(),
    generatedAt: new Date().toISOString(), window: { from, to }, source, coins, code: Object.fromEntries(codeFiles.map((f) => [f, sha(fs.readFileSync(path.join(__dirname, "..", f)))])),
    policies: { stopKinds: STOP_KINDS, baseSpecs: BASE_SPECS, minimumR: MIN_R, targetPolicies: POLICIES, settlement: ST.RULE, excludedFeatures: ["RSI", "volume", "EQH/EQL"] },
    provenance: all.provenance, outputs: hashes, counts: { events: all.rows.length, killzones: all.killzones.length },
  };
  fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.error(`matrix ${runId}: ${all.rows.length} events, ${all.killzones.length} killzones -> ${out}`);
}

if (require.main === module) run(main, { name: "killzone_matrix" });
module.exports = { MATRIX_VERSION, STOP_KINDS, POLICIES, MIN_R, BASE_SPECS, coinMatrix, rowOf, killzoneRows, funnelOf, featureCoverage, loadCoin };
