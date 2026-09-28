#!/usr/bin/env node
// Writes the frozen plan of research batch 11 (cockpit/research/plans/batch-11.json). Frozen before any batch-11 result exists.
// What this tests, and only this: the trader's own example (a screenshot: during London, a sweep of the low then a reversal
// back up into a new high) as a real, direction-aware condition, mixed with higher-timeframe bias, read symmetrically across
// all three killzones (London sweeping Asia, NY AM sweeping London, NY PM sweeping NY AM, engine/killzone-compare.js PREV).
// engine/candidates.js candidates-2026-09-27-c adds kz.soFarKind and kz.prevKind for exactly this: K.fits(label, dir) already
// says a sweep-back-inside "fits" the trade the same as a break-that-holds, but they are different trades built on different
// structure, and this batch reads them apart. A continuation family is read alongside the reversal ones on the same stops and
// targets, so the read says which is actually working, not just that "something fits" passed. The killzone-sweep-and-reversal
// idea was tested broadly once before (2026-09-24, with an RSI-cross-50 and a volume condition) and lost on four years; this
// is a different, narrower read of the same underlying idea, with the newer bias features (cascade, symmetric prevkz-held)
// and two stops never tried on it before.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const SESS = ["London", "NYAM", "NYPM"];
const c = (feature, op, value, text) => ({ feature, op, value, text });
const FAM = {
  reversal: { family: "the killzone swept the previous one's liquidity and reversed back inside", conditions: [c("kz.soFarKind", "eq", "reversal", "this killzone swept the previous one's high or low against the trade and closed back inside, in the trade's favour")], hypothesis: "The trader's own example: London sweeps Asia's low, then reverses up, read symmetrically for every killzone against the one before it." },
  "reversal-cascade": { family: "the same reversal, Weekly also agrees", conditions: [c("kz.soFarKind", "eq", "reversal", "a sweep-and-reversal in the trade's favour"), c("cascade.htf", "gte", 1, "at least Weekly agrees with the trade")], hypothesis: "The reversal mixed with the top-down bias: the trader's own request to mix the sweep read with the bigger picture." },
  "reversal-not-against": { family: "the same reversal, no Daily, 4H or 1H swing against the trade", conditions: [c("kz.soFarKind", "eq", "reversal", "a sweep-and-reversal in the trade's favour"), c("bias.against", "eq", 0, "none of the Daily, 4H and 1H swings points against the trade")], hypothesis: "The reversal mixed with a softer bias filter than the full cascade." },
  "reversal-early": { family: "the same reversal, within the killzone's first 45 minutes", conditions: [c("kz.soFarKind", "eq", "reversal", "a sweep-and-reversal in the trade's favour"), c("kz.minutesIn", "lte", 45, "still inside the first 45 minutes of the killzone")], hypothesis: "The trader's own timing: a sweep-and-reversal seen soon after the killzone opens, not late in it." },
  continuation: { family: "the killzone broke the previous one's level and held", conditions: [c("kz.soFarKind", "eq", "continuation", "this killzone broke the previous one's high or low in the trade's direction and is holding beyond it")], hypothesis: "The mirror picture, read on the same stops and targets, so the read says which of the two is actually working, not just that something fits." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of this window's baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
// killzone-extreme is new to this line of batches: the natural stop for a sweep-reversal trade is beyond the sweep's own
// extreme, not a fixed prior level. break-leg-extreme (fast and profitable for NY AM in batch 10) and level-pd (London's own
// live stop) are read alongside it so the new stop is judged against real comparisons, not in isolation.
const STOPS = { "killzone-extreme": "kze", "break-leg-extreme": "ble", "level-pd": "pd" };
const TARGETS = { n: { groups: ["levels", "swings"], skip: false }, z: { groups: ["levels", "swings", "zones"], skip: true } };

const specs = [];
for (const s of SESS) for (const [k, f] of Object.entries(FAM)) for (const [stop, sl] of Object.entries(STOPS)) for (const [tl, tg] of Object.entries(TARGETS)) {
  const spec = T.make({ specId: `b11-${s.toLowerCase()}-${k}-${sl}-${tl}`, sessions: [s], family: f.family, conditions: f.conditions, stopKind: stop, targetGroups: tg.groups, hypothesis: f.hypothesis, createdAt: "2026-09-27T16:00:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: null } });
  if (tg.skip) spec.targetRule = Object.assign({}, spec.targetRule, { firstAtLeastMinimum: true });
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-11", frozenAt: "2026-09-27T16:00:00Z", parentBatch: "batch-10",
  motivation: "The trader, with a real chart example: during London, a sweep of the low followed by a reversal back up into a new high is tradable, and the system should read the mix of higher-timeframe bias with the killzone's own behaviour before it, for all three killzones, not just London. engine/candidates.js now tells a sweep-and-reversal apart from a break-and-hold (kz.soFarKind, candidates-2026-09-27-c), where the existing kz.soFarFits treated both as simply 'fits'. This batch reads the reversal picture alone, mixed with the top-down cascade, mixed with a softer bias filter, and bounded to the killzone's first 45 minutes, against a continuation comparison, on a new stop built for it (the sweep's own extreme) next to two already-tested ones.",
  priorPeeks: ["Batches 01 to 10 and the direction study were seen before this plan. The killzone-sweep-and-reversal idea itself was tested broadly on 2026-09-24 (an RSI-cross-50 condition, a volume condition, the killzone-sweep style in detector.js) and lost on four years; this batch does not repeat that read, it is a different, narrower vocabulary (candidates.js conditions, a new stop, mixed with cascade and bias.against) never tried on this idea before."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "each read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read in batches 03 to 10", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 to 10", note: "each further read counts in the significance bar" },
  },
  coinGroups: { A: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"], B: ["BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"] },
  successCriterion: {
    development: "settled (filled) >= 150; mean R > 0; 90% lower bound > 0; at least 4 of 6 folds positive; both coin groups positive",
    finalists: "per session at most 2 passing specs with the highest 90% lower bounds; placebo specs can never be finalists",
    holdouts: "each finalist is read once on the old years and once on the new coins (then, if both pass, once on 2020-09 to 2022-08): settled >= 100 or 150, mean R > 0 and cluster-bootstrap p(mean <= 0) below 0.10 / (all reads of that window so far). Validated only when every read passes.",
    unit: "gross mechanical R per settled observation; median hours to resolve and percent resolved within 24 hours are also reported for every finalist, measured, never gated",
  },
  specs,
};
const out = path.join(__dirname, "batch-11.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-11.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-11: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
