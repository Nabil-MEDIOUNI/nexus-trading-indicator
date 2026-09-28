#!/usr/bin/env node
// Writes the frozen plan of research batch 12 (cockpit/research/plans/batch-12.json). Frozen before any batch-12 result exists.
// Two new ideas, both from real published trading concepts (ICT Power of Three / AMD, ICT Silver Bullet), neither tried before
// in this project's search:
//   after-reversal   the killzone right before this one was itself a clean sweep-and-reversal (kz.prevKind == "reversal",
//                     candidates-2026-09-27-c): the AMD model's own claim is that a session's manipulation (a reversal) sets up
//                     the next session's distribution, a continuation of the direction the reversal pointed to. Testable now
//                     that kz.prevKind exists; not tried in batch 11, which only read the CURRENT killzone's own kind.
//   silver-bullet     a narrower time window inside the killzone (ICT's own sub-window idea: not the whole 2.5 to 3 hour
//                     killzone, a band in its middle third) instead of "any time after the first 30 minutes." Read on top of
//                     the plain baseline, so this batch says whether the window itself narrows in on better trades.
// Each session keeps the stop this project already knows works for it (London: previous day; NY AM: break-leg-extreme; NY PM:
// both, since nothing is settled there yet), so only the two new conditions are being read, not the stop question again.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const c = (feature, op, value, text) => ({ feature, op, value, text });
const FAM = {
  "after-reversal": { family: "the previous killzone was itself a clean sweep-and-reversal", conditions: [c("kz.prevKind", "eq", "reversal", "the killzone right before this one swept the one before that and reversed, in a direction this trade continues")], hypothesis: "ICT's own AMD model: a session's manipulation (a reversal) sets up the next session's distribution, a continuation of that reversal's direction. Untested before kz.prevKind existed." },
  "after-continuation": { family: "the previous killzone was itself a clean break-and-hold", conditions: [c("kz.prevKind", "eq", "continuation", "the killzone right before this one broke its own previous level and held, in a direction this trade continues")], hypothesis: "The mirror comparison: does a continuation before this killzone predict this killzone as well as a reversal does." },
  "silver-bullet": { family: "a narrower window inside the killzone (ICT's own sub-window idea)", conditions: [c("kz.minutesIn", "gte", 45, "at least 45 minutes into the killzone"), c("kz.minutesIn", "lte", 105, "at most 105 minutes into the killzone")], hypothesis: "Not the whole killzone, a band in its middle third: ICT's own claim is that a session's real setups concentrate there, not spread evenly across it." },
  "silver-bullet-reversal": { family: "the narrow window, and this killzone is itself a sweep-and-reversal", conditions: [c("kz.minutesIn", "gte", 45, "at least 45 minutes into the killzone"), c("kz.minutesIn", "lte", 105, "at most 105 minutes into the killzone"), c("kz.soFarKind", "eq", "reversal", "this killzone swept the previous one's high or low against the trade and closed back inside, in the trade's favour")], hypothesis: "The trader's own reversal picture, narrowed to the window ICT itself says concentrates the real setups: fewer signals, better ones." },
  base: { family: "baseline", conditions: [], hypothesis: "Every closed CHoCH / BOS after the first 30 minutes, the reference point for the new conditions above." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of this window's baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
// Each session keeps the stop this project already knows works best for it (batches 08 to 11); NY PM has no known winner yet,
// so both are read. Targets: the wide one that works for London (z) and the narrow one that works fast for NY AM (l), both
// read on every session so the read says which target actually fits the new conditions, not assumed from the old ones.
const SESS_STOPS = { London: ["level-pd"], NYAM: ["break-leg-extreme"], NYPM: ["break-leg-extreme", "level-pd"] };
const TARGETS = { l: { groups: ["levels"], skip: true }, z: { groups: ["levels", "swings", "zones"], skip: true } };

const specs = [];
for (const [s, stops] of Object.entries(SESS_STOPS)) for (const [k, f] of Object.entries(FAM)) for (const stop of stops) for (const [tl, tg] of Object.entries(TARGETS)) {
  const sl = stop === "level-pd" ? "pd" : "ble";
  const spec = T.make({ specId: `b12-${s.toLowerCase()}-${k}-${sl}-${tl}`, sessions: [s], family: f.family, conditions: f.conditions, stopKind: stop, targetGroups: tg.groups, hypothesis: f.hypothesis, createdAt: "2026-09-27T18:00:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: null } });
  spec.targetRule = Object.assign({}, spec.targetRule, { firstAtLeastMinimum: true });
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-12", frozenAt: "2026-09-27T18:00:00Z", parentBatch: "batch-11",
  motivation: "Two ideas from real published trading concepts (ICT Power of Three / AMD, ICT Silver Bullet), read for the first time now that the engine can tell them apart: does the killzone right before this one having been a clean sweep-and-reversal (its own manipulation) predict this killzone continuing that direction (its own distribution, AMD's own claim), and does narrowing to a band in the killzone's middle third, instead of the whole window, concentrate the better trades the way ICT's own Silver Bullet idea claims. Each session keeps the stop already found to work best for it in batches 08 to 11, so only these two new conditions are being read.",
  priorPeeks: ["Batches 01 to 11 and the direction study were seen before this plan. Batch 11 read kz.soFarKind (this killzone's own reversal or continuation) alone and mixed with cascade, bias.against and an early-minutes bound; it did not read kz.prevKind (the killzone before this one) at all, and did not read a bounded middle window. Those two reads are what is new here."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "each read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read in batches 03 to 11", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 to 11", note: "each further read counts in the significance bar" },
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
const out = path.join(__dirname, "batch-12.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-12.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-12: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
