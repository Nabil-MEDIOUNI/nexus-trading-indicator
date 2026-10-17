// The iterations of the second round (D139): on the three training years only (2022-10-17 to 2025-10-17), every scenario (window and
// reference, the state before the open, the first side, reversal or continuation) with every confirmation, entry, stop and target,
// alone and with up to two of the features, judged by S1. The hold outs are not read here (holdout.js reads them once).
//   node cockpit/research/session-edge2/search.js <iteration name>
// Writes v<N>/<iteration>/candidates.json, behaviour.csv (the outside windows beside the killzones), top.csv.
//
// Iteration 1 (ledger `session-edge2-search`, rules S1 and S2 as recorded there: 150 trades, 50 percent, +0.10R, 2 of 3 years, both
// coin groups; the hold outs 2019 to 2022 and the check year) is kept in v1/i1. From iteration 2 the features are read per
// confirmation (the audit of 2026-10-17) and the rules are these.
// DECISION RULES, written before the first run of iteration 2 (do not edit after seeing results):
//  S1  A training rule is a candidate when it has at least 150 trades, wins at least 55 percent, makes at least +0.15R a trade, is
//      above 0 in each of the 3 training years and not below 0 in either coin group. Up to three features combine: a third joins
//      only pairs that passed. Candidates that share more than 70 percent of their trades with a better one (by R a trade times the
//      square root of the trades) are the same setup and fold into it.
//  Iteration 3 (written after iteration 2's hold outs rejected all 51 of its candidates, before any iteration 3 result): the same
//      search with iteration 1's bar, 50 percent won, +0.10R, above 0 in 2 of the 3 training years, at most two features (no third),
//      on the corrected engine and the new features. It asks whether the new features add setups at the level that held.
//  S2  (holdout.js) accepted only when it holds on 2017-01-01 to 2018-12-31 (never read before: at least 30 trades, 50 percent won,
//      an expectancy above 0) and also on 2019-01-01 to 2022-10-17 and on the check year (each at least 40 trades, 47 percent, above
//      0; both were read once for iteration 1, so they are the second guard, not the first).
"use strict";
const fs = require("fs"), path = require("path");
const H = require("../lib/harness.js");
const E = require("../../engine/session-edge2.js");
const L = require("./label.js");

const YEAR = 365.25 * 864e5, TRAIN = [Date.UTC(2022, 9, 17), Date.UTC(2025, 9, 17)], CHECK = Date.UTC(2025, 9, 17);
const windowOf = (t) => (t >= CHECK ? "check" : t >= TRAIN[0] ? Math.min(2, Math.floor((t - TRAIN[0]) / YEAR)) : t >= Date.UTC(2019, 0, 1) ? "early" : "early1");
const FEATURES = ["zone", "zoneHTF", "zoneFvg", "zoneOb", "zoneSr", "premium", "trendWith", "trendAgainst", "topDown", "topDownAgainst", "d1IntWith", "h4IntWith", "h1With", "m15With", "volTake", "volConf", "volLeg", "shallow", "quick", "disp", "choch", "weekend", "takesPD", "takesP4", "takesEq", "rejected", "lateTake", "firstHalf", "htfLevel", "liqLevel", "tightRef", "clearPath", "refReversed", "refContinued", "refNothing"];
const NOT = new Set(["weekend", "rejected", "clearPath", "lateTake"]); // a feature also tried as its absence
const RULES = { i2: { n: 150, win: 0.55, avgR: 0.15, years: 3, third: true }, i3: { n: 150, win: 0.5, avgR: 0.1, years: 2, third: false } };
const RULE = RULES[process.argv[2]] || RULES.i3;

function load(keep) {
  const out = [];
  for (const f of fs.readdirSync(L.OUT).filter((x) => /^rows-.*\.jsonl$/.test(x)).sort()) {
    for (const line of fs.readFileSync(path.join(L.OUT, f), "utf8").split("\n")) {
      if (!line) continue;
      const r = JSON.parse(line);
      r.w = windowOf(r.start); r.group = H.groupOf(r.coin);
      if (keep(r)) out.push(r);
    }
  }
  return out;
}

// the scenarios: pair, before (or any), first side, kind
function scenarios(rows) {
  const by = new Map();
  for (const r of rows) {
    if (!r.k || !r.first) continue;
    for (const kind of Object.keys(r.k)) for (const before of [r.before, "any"]) {
      const key = `${r.pair}|${before}|${r.first}|${kind}`;
      if (!by.has(key)) by.set(key, { pair: r.pair, before, first: r.first, kind, rows: [] });
      by.get(key).rows.push(r);
    }
  }
  return [...by.values()];
}

// the filters: none, one feature, two features (and the absence of the ones in NOT); a third joins the pairs that passed
function filterSets() {
  const one = FEATURES.map((f) => [f]).concat([...NOT].map((f) => ["!" + f]));
  const sets = [[]].concat(one);
  for (let a = 0; a < one.length; a++) for (let b = a + 1; b < one.length; b++) if (one[a][0].replace("!", "") !== one[b][0].replace("!", "")) sets.push([one[a][0], one[b][0]]);
  return sets;
}
const singles = () => FEATURES.map((f) => f).concat([...NOT].map((f) => "!" + f));

// every scenario and filter set and trade key, judged on the training rows (S1)
function search(train) {
  const sets = filterSets(), cands = [];
  for (const sc of scenarios(train)) {
    if (sc.rows.length < RULE.n) continue;
    const xs = sc.rows.map((r) => r.k[sc.kind]), n = xs.length, nk = E.KEYS.length;
    const R = new Float64Array(n * nk).fill(NaN);
    for (let i = 0; i < n; i++) for (let k = 0; k < nk; k++) { const v = xs[i].res[E.KEYS[k]]; if (v && v[0] != null) R[k * n + i] = v[0]; }
    const w = sc.rows.map((r) => r.w), g = sc.rows.map((r) => r.group);
    // the features depend on the confirmation only (the first part of the key): one mask per filter set and confirmation
    const masks = new Map();
    const maskOf = (fs, conf) => { const id = fs.join("+") + "|" + conf; if (!masks.has(id)) { const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = fs.every((f) => E.feature(xs[i], f, conf)) ? 1 : 0; if (masks.size > 4000) masks.clear(); masks.set(id, m); } return masks.get(id); };
    const judge = (fs, k, out) => {
      const conf = E.KEYS[k].split("|")[0], m = maskOf(fs, conf), idx = [];
      for (let i = 0; i < n; i++) if (m[i] && R[k * n + i] === R[k * n + i]) idx.push(i);
      if (idx.length < RULE.n) return false;
      let s = 0, won = 0;
      const ws = [0, 0, 0], wn = [0, 0, 0], gs = { A: 0, B: 0 };
      for (const i of idx) { const v = R[k * n + i]; s += v; if (v > 0) won++; ws[w[i]] += v; wn[w[i]]++; gs[g[i]] += v; }
      const c = idx.length;
      if (won / c < RULE.win || s / c < RULE.avgR) return false;
      if (ws.filter((x, j) => wn[j] && x > 0).length < RULE.years || gs.A < 0 || gs.B < 0) return false;
      out.push({ pair: sc.pair, before: sc.before, first: sc.first, kind: sc.kind, filters: fs, key: E.KEYS[k], n: c, win: won / c, avgR: s / c, w: ws.map((x, j) => (wn[j] ? x / wn[j] : null)), groupA: gs.A, groupB: gs.B, score: (s / c) * Math.sqrt(c), ids: idx.map((i) => sc.rows[i].coin + "|" + sc.rows[i].start) });
      return true;
    };
    const passedPairs = [];
    for (const fs of sets) for (let k = 0; k < nk; k++) if (judge(fs, k, cands) && fs.length === 2 && RULE.third) passedPairs.push([fs, k]);
    // a third feature on the pairs that passed, the same key
    const seen = new Set();
    for (const [fs, k] of passedPairs) for (const f of singles()) {
      if (fs.some((q) => q.replace("!", "") === f.replace("!", ""))) continue;
      const three = fs.concat(f).sort(), id = three.join("+") + "|" + k;
      if (seen.has(id)) continue;
      seen.add(id);
      judge(three, k, cands);
    }
  }
  // fold the same setup: more than 70 percent of the trades shared with a better one
  cands.sort((a, z) => z.score - a.score);
  const kept = [];
  for (const c of cands) {
    const set = new Set(c.ids);
    const same = kept.find((k) => k.kind === c.kind && k.first === c.first && k.pair.split("|")[0] === c.pair.split("|")[0] && k.ids.filter((x) => set.has(x)).length > 0.7 * Math.min(set.size, k.ids.length));
    if (same) { same.folded = (same.folded || 0) + 1; continue; }
    kept.push(c);
  }
  return { all: cands.length, kept };
}

// what the windows do, the outside ones beside the killzones (the first round's phase 1 measure, training years)
function behaviour(train) {
  const out = [];
  for (const pair of [...new Set(train.map((r) => r.pair))]) for (const first of [1, -1]) {
    const l = train.filter((r) => r.pair === pair && r.first === first), sh = train.filter((r) => r.pair === pair && r.shadowFirst === first);
    const p = (list, k, f) => (list.length ? (100 * list.filter((r) => r[f] === k).length) / list.length : null);
    out.push({ pair, first: first === 1 ? "high" : "low", n: l.length, reversal: p(l, "reversal", "during"), continuation: p(l, "continuation", "during"), both: p(l, "both", "during"), shadowReversal: p(sh, "reversal", "shadow"), shadowContinuation: p(sh, "continuation", "shadow") });
  }
  return out;
}

if (require.main === module) {
  const name = process.argv[2] || "i1";
  const reg = H.register("session-edge2-search-" + name, __filename, { source: "kraken", period: "2022-10-17..2025-10-17", iteration: name });
  const dir = path.join(__dirname, "v2", name);
  fs.mkdirSync(dir, { recursive: true });
  const train = load((r) => typeof r.w === "number");
  const res = search(train);
  const S = require("../session-edge/lib.js");
  S.csv(path.join(dir, "behaviour.csv"), behaviour(train));
  const strip = (c) => ({ ...c, ids: undefined, w0R: c.w[0], w1R: c.w[1], w2R: c.w[2], filters: c.filters.join(" + ") });
  fs.writeFileSync(path.join(dir, "candidates.json"), JSON.stringify(res.kept.map((c) => ({ ...c, ids: undefined })), null, 1));
  S.csv(path.join(dir, "top.csv"), res.kept.map(strip), ["pair", "before", "first", "kind", "filters", "key", "n", "win", "avgR", "w0R", "w1R", "w2R", "groupA", "groupB", "folded"]);
  const out = { iteration: name, rows: train.length, tested: "every scenario x " + filterSets().length + " filter sets (and a third feature on the pairs that passed) x " + E.KEYS.length + " trade keys", passedS1: res.all, distinct: res.kept.length, rulesHash: reg.hash };
  H.record("session-edge2-search-" + name, out);
  console.log(JSON.stringify(out, null, 1));
  for (const c of res.kept.slice(0, 25)) console.log(`${c.pair} ${c.before} ${c.first === 1 ? "high" : "low"} ${c.kind} [${c.filters.join(" + ")}] ${c.key}: n ${c.n} win ${(100 * c.win).toFixed(0)}% ${c.avgR.toFixed(3)}R`);
}
module.exports = { load, search, scenarios, filterSets, FEATURES, RULE, windowOf };
