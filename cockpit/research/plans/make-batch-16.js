#!/usr/bin/env node
// Writes the frozen plan of research batch 16 (cockpit/research/plans/batch-16.json). Frozen before any batch-16 result exists.
// The trader's own ICT reading (the AI review research, docs/cockpit.md): a genuine reversal or breakout candle often leaves a
// fair value gap behind, and the real entry is the retracement into that gap's mitigation, not an arbitrary fraction of the
// leg. engine/order-blocks.js legFvg and engine/candidates.js candidates-2026-09-27-d (triggerFvg on every event, known no
// later than confirmation) and engine/specs.js retraceToFvg (a new entry rule, alongside retraceFraction and retestLevel) are
// built for exactly this, tested, and read here for the first time: alone, and mixed with NY PM's own live EMA condition, on a
// stop built for it (the leg's own extreme, the same leg the gap came from), symmetric across all three killzones.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const SESS = ["London", "NYAM", "NYPM"];
const c = (feature, op, value, text) => ({ feature, op, value, text });
const FAM = {
  "fvg-entry": { family: "retrace into the break leg's own fair value gap, no other condition", conditions: [], hypothesis: "The gap mitigation entry alone: does waiting for the specific gap the leg left, instead of an arbitrary fraction of it, do better on its own." },
  "fvg-entry-ema": { family: "the same, with NY PM's own live condition (15m EMA against, 1H EMA not against)", conditions: [c("ema.M15", "eq", -1, "the 15m EMA channel is against the trade"), c("ema.H1", "ne", -1, "the 1H EMA channel is not against the trade")], hypothesis: "The gap mitigation entry mixed with the condition that already works for NY PM's own live candidate, read for all three killzones." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of this window's baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
const TARGETS = { n: { groups: ["levels", "swings"], skip: false }, z: { groups: ["levels", "swings", "zones"], skip: true } };

const specs = [];
for (const s of SESS) for (const [k, f] of Object.entries(FAM)) for (const [tl, tg] of Object.entries(TARGETS)) {
  const spec = T.make({ specId: `b16-${s.toLowerCase()}-${k}-${tl}`, sessions: [s], family: f.family, conditions: f.conditions, stopKind: "break-leg-extreme", targetGroups: tg.groups, hypothesis: f.hypothesis, createdAt: "2026-09-28T04:00:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: k === "fvg-entry-ema" && s === "NYPM" ? "b04-nypm-ema-pullback-f50-leg" : null } });
  spec.entryRule = Object.assign({}, spec.entryRule, { retraceToFvg: true, expiryMinutes: 180, fillRule: "limit-fill/1: fills on the first closed 5m candle that trades through the gap's near edge; cancelled at the first structural target or after 3 hours" });
  if (tg.skip) spec.targetRule = Object.assign({}, spec.targetRule, { firstAtLeastMinimum: true });
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-16", frozenAt: "2026-09-28T04:00:00Z", parentBatch: "batch-13",
  motivation: "The trader's own ICT reading: a genuine reversal or breakout candle often leaves a fair value gap behind, and the real entry is the gap's mitigation, not an arbitrary fraction of the leg (batch 13's retrace-to-50%-of-leg mechanic). This batch reads a new entry rule built for exactly that (engine/specs.js retraceToFvg, engine/candidates.js triggerFvg, engine/order-blocks.js legFvg), alone and mixed with NY PM's own live EMA condition, symmetric across all three killzones, on the leg's own extreme as the stop.",
  priorPeeks: ["Batches 01 to 15 and the direction study were seen before this plan. Batch 13 read the retrace-to-a-fixed-fraction mechanic; this is the first read of retracing to the leg's own fair value gap instead."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "each read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read in batches 03 to 15", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 to 15", note: "each further read counts in the significance bar" },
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
const out = path.join(__dirname, "batch-16.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-16.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-16: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
