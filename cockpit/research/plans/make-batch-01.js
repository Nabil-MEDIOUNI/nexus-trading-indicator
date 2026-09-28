#!/usr/bin/env node
// Writes the frozen plan of research batch 01 (cockpit/research/plans/batch-01.json). Run once; the runner refuses a plan whose
// hash differs from the one recorded in the ledger at freeze time, so a plan cannot be edited after its results are seen.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const SESS = ["London", "NYAM", "NYPM"];
const c = (feature, op, value, text) => ({ feature, op, value, text });
const FAMILIES = {
  cont4h: { family: "continuation@4H", conditions: [c("regime.H4", "eq", "continuation", "4H regime is continuation (4H swing with the trade, 4H efficiency at least 0.13)")], hypothesis: "Triggers aligned with a trending 4H swing continue far enough to reach the first opposing structure more often than 1 in (1 + R)." },
  cont4h1h: { family: "continuation@4H+1H", conditions: [c("regime.H4", "eq", "continuation", "4H regime is continuation"), c("sw.H1", "eq", 1, "1H swing with the trade")], hypothesis: "Continuation is stronger when the 1H swing also agrees." },
  pullback4h: { family: "pullback-resumption@4H", conditions: [c("regime.H4", "eq", "continuation", "4H regime is continuation"), c("pullback.M15", "truthy", null, "the 15m internal structure was against the trade before the trigger (a pullback)")], triggerKinds: ["CHoCH"], hypothesis: "A 5m/15m CHoCH that ends a 15m pullback inside a 4H trend resumes the trend." },
  retrace4h: { family: "retracement@4H", conditions: [c("regime.H4", "eq", "counter", "4H regime is counter: the trigger trades the retracement against a trending 4H swing")], hypothesis: "The countertrend retracement leg itself carries to the first opposing structure." },
  reversal: { family: "reversal@4H", conditions: [c("kz.move", "in", ["sweep-reclaim", "both"], "the killzone swept a named level against the trade and closed back (sweep and reclaim)"), c("sw.H4", "ne", 1, "the 4H swing is not with the trade (a reversal, not a continuation)")], triggerKinds: ["CHoCH"], hypothesis: "A CHoCH after a sweep and reclaim of a named level reverses the local move." },
  sideways4h: { family: "sideways@4H", conditions: [c("regime.H4", "eq", "sideways", "4H regime is sideways (efficiency below 0.13 or no swing bias)")], hypothesis: "No-trade hypothesis: events in a sideways 4H regime do worse than the baseline." },
};
const ABLATIONS = [
  ["sw-W", [c("sw.W", "eq", 1, "Weekly swing with the trade")]], ["sw-D", [c("sw.D", "eq", 1, "Daily swing with the trade")]],
  ["sw-H4", [c("sw.H4", "eq", 1, "4H swing with the trade")]], ["sw-H1", [c("sw.H1", "eq", 1, "1H swing with the trade")]],
  ["int-H4", [c("int.H4", "eq", 1, "4H internal with the trade")]], ["int-H1", [c("int.H1", "eq", 1, "1H internal with the trade")]],
  ["ema-H4", [c("ema.H4", "eq", 1, "4H EMA with the trade")]], ["ema-H1", [c("ema.H1", "eq", 1, "1H EMA with the trade")]],
  ["ema-M15", [c("ema.M15", "eq", 1, "15m EMA with the trade")]], ["ema-M15-not-against", [c("ema.M15", "ne", -1, "15m EMA not against the trade")]],
  ["move-break-hold", [c("kz.move", "eq", "break-hold", "the killzone broke a named level and holds it")]], ["move-sweep-reclaim", [c("kz.move", "eq", "sweep-reclaim", "the killzone swept a named level and reclaimed it")]],
  ["prev-fits", [c("kz.prevFits", "truthy", null, "the preceding killzone's behaviour fits the direction")]], ["sofar-fits", [c("kz.soFarFits", "truthy", null, "the killzone so far fits the direction")]],
  ["align-3", [c("align.htf", "gte", 3, "at least 3 of Weekly, Daily, 4H, 1H swings with the trade")]], ["regime-H1-cont", [c("regime.H1", "eq", "continuation", "1H regime is continuation")]],
];
const TRIGGER_ABLATIONS = [["choch-only", { triggerKinds: ["CHoCH"] }], ["bos-only", { triggerKinds: ["BOS"] }], ["tf-15m", { triggerTfs: ["15m"] }], ["tf-5m", { triggerTfs: ["5m"] }], ["after-30min", { minMinutes: 30 }]];
const INTERACTIONS = [
  ["cont4h-x-sw-D", "cont4h", [c("sw.D", "eq", 1, "Daily swing with the trade")]],
  ["cont4h-x-ema-H1", "cont4h", [c("ema.H1", "eq", 1, "1H EMA with the trade")]],
  ["cont4h-x-break-hold", "cont4h", [c("kz.move", "eq", "break-hold", "the killzone broke a named level and holds it")]],
  ["pullback4h-x-sw-D", "pullback4h", [c("sw.D", "eq", 1, "Daily swing with the trade")]],
  ["pullback4h-x-ema-H1", "pullback4h", [c("ema.H1", "eq", 1, "1H EMA with the trade")]],
  ["reversal-x-pd-swept", "reversal", [c("swept.pd", "truthy", null, "the previous day's level on the other side was swept")]],
  ["reversal-x-prev-fits", "reversal", [c("kz.prevFits", "truthy", null, "the preceding killzone's behaviour fits the direction")]],
  ["retrace4h-x-sweep", "retrace4h", [c("kz.move", "in", ["sweep-reclaim", "both"], "a named level against the trade was swept and reclaimed")]],
];

const specs = [];
const add = (o) => specs.push(T.make(Object.assign({ semanticVersion: "0.1.0", createdAt: "2026-09-26T10:00:00Z" }, o, { specId: o.specId.toLowerCase() })));
for (const s of SESS) {
  const S = s.toLowerCase();
  add({ specId: `b01-${S}-baseline`, sessions: [s], family: "baseline", hypothesis: "Every closed 5m / 15m CHoCH or BOS with a structural stop and a first structural target of at least 1.5R.", extra: { role: "baseline" } });
  for (const [k, f] of Object.entries(FAMILIES)) add({ specId: `b01-${S}-${k}`, sessions: [s], family: f.family, conditions: f.conditions, triggerKinds: f.triggerKinds, hypothesis: f.hypothesis, extra: { role: "family", parent: `b01-${S}-baseline` } });
  for (const [k, cond] of ABLATIONS) add({ specId: `b01-${S}-abl-${k}`, sessions: [s], family: "ablation", conditions: cond, hypothesis: `Adding only this condition to the baseline changes mean R: ${cond[0].text}.`, extra: { role: "ablation", parent: `b01-${S}-baseline` } });
  for (const [k, o] of TRIGGER_ABLATIONS) add(Object.assign({ specId: `b01-${S}-abl-${k}`, sessions: [s], family: "ablation", hypothesis: `Trigger restriction ${k} changes mean R.`, extra: { role: "ablation", parent: `b01-${S}-baseline` } }, o));
  for (const [k, fam, cond] of INTERACTIONS) { const f = FAMILIES[fam]; add({ specId: `b01-${S}-int-${k}`, sessions: [s], family: f.family, conditions: f.conditions.concat(cond), triggerKinds: f.triggerKinds, hypothesis: `${f.hypothesis} Interaction: ${cond[0].text}.`, extra: { role: "interaction", parent: `b01-${S}-${fam}` } }); }
  for (const base of ["baseline", "cont4h", "pullback4h", "reversal"]) {
    const f = FAMILIES[base] || { conditions: [], family: "baseline" };
    for (const sk of ["killzone-extreme", "swing-15m"]) add({ specId: `b01-${S}-${base}-stop-${sk}`, sessions: [s], family: f.family, conditions: f.conditions, triggerKinds: f.triggerKinds, stopKind: sk, hypothesis: `Stop variant ${sk} for ${base}.`, extra: { role: "stop-variant", parent: base === "baseline" ? `b01-${S}-baseline` : `b01-${S}-${base}` } });
    add({ specId: `b01-${S}-${base}-target-levels`, sessions: [s], family: f.family, conditions: f.conditions, triggerKinds: f.triggerKinds, targetGroups: ["levels"], hypothesis: `Target reference variant: levels only (no swing references) for ${base}.`, extra: { role: "target-variant", parent: base === "baseline" ? `b01-${S}-baseline` : `b01-${S}-${base}` } });
  }
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-01", frozenAt: "2026-09-26T10:00:00Z",
  motivation: "Legacy research (engine 2026-09-25-a and earlier) examined 2022-08 to 2026-09 on the same 15 coins and found stacked-check setups with about 30 trades a year; the legacy matrix shows about 83,000 CHoCH / BOS moments a year, so sparsity came from the checks, not from the events. Batch 01 restarts from an enumerated baseline with structural stops and first-realistic structural targets, then single-feature ablations, a finite set of families and interactions, and stop / target reference variants.",
  priorPeeks: ["2026-09-26 smoke test of the matrix code on BTC 2024-01-01 to 2024-07-01 (baseline stop and target policies only) before this plan was frozen; recorded in the ledger."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; Kraken keeps too little history through its API. Results are proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "untouched", note: "never read by any earlier Nexus study (all used 2022-08 onward); an EARLIER period, so regime differences (2020 to 2021 bull market, 2022 bear) are a limitation. Read once, only for the finalists." },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated", note: "examined repeatedly by earlier studies (killzone study, group backtest); used for discovery and walk-forward checks only" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
  },
  coinGroups: { A: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"], B: ["BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"] },
  successCriterion: {
    development: "settled >= 150; mean R > 0; cluster-bootstrap (market cluster) 90% interval lower bound > 0; mean R > 0 in at least 4 of the 6 walk-forward folds; mean R > 0 in both coin groups",
    finalists: "per session at most 2 specs that pass development, the highest 90% lower bounds; none when none pass",
    holdout: "each finalist read once on the holdout: settled >= 100, mean R > 0 and cluster-bootstrap one-sided p(mean <= 0) below 0.10 / (number of finalists across sessions); else not validated",
    unit: "gross mechanical R per settled observation (stop = -1R, target = planned R); unresolved counted apart",
  },
  walkForwardSelection: "for each fold and session, pick the spec with the highest 90% lower bound on development data before the fold start (settled >= 60 there), then record its result in the fold: tests whether choosing the best-looking spec generalises",
  specs,
};
const out = path.join(__dirname, "batch-01.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-01.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-01: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
