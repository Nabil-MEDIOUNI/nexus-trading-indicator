#!/usr/bin/env node
// Writes the frozen plan of research batch 13 (cockpit/research/plans/batch-13.json). Frozen before any batch-13 result exists.
// NY PM has passed nothing in four batches (10, 11, 12) reading a trigger-close entry, the same mechanic every other candidate
// in this line of research uses. NY PM's own live candidate is not trigger-close, it is a retrace: a limit order at half the
// break leg, waiting for price to come back (b04-nypm-ema-pullback-f50-leg). This batch reads the new conditions (batches 11
// and 12: after-continuation, after-reversal, silver-bullet) on that same retrace mechanic instead, for NY PM, and reads
// London on it too: a retrace entry fills at a better price than the trigger close by construction, which may also help
// London's own resolution time, the open question since batch 10.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const SESS = ["London", "NYPM"];
const c = (feature, op, value, text) => ({ feature, op, value, text });
const FAM = {
  base: { family: "retrace at 50% of the break leg, no other condition", conditions: [], hypothesis: "The retrace mechanic alone, the reference point: does price coming back to a better price help on its own, before any of the new conditions." },
  "ema-pullback": { family: "retrace, 15m EMA against, 1H EMA not against", conditions: [c("ema.M15", "eq", -1, "the 15m EMA channel is against the trade"), c("ema.H1", "ne", -1, "the 1H EMA channel is not against the trade")], hypothesis: "NY PM's own live family (batch 04), read for London too and against the new stop and target vocabulary." },
  "after-continuation": { family: "retrace, the previous killzone was itself a clean break-and-hold", conditions: [c("kz.prevKind", "eq", "continuation", "the killzone right before this one broke its own previous level and held, in a direction this trade continues")], hypothesis: "The strongest read of batch 12 (validated on new coins for NY AM), now on a retrace entry instead of the trigger close." },
  "after-reversal": { family: "retrace, the previous killzone was itself a clean sweep-and-reversal", conditions: [c("kz.prevKind", "eq", "reversal", "the killzone right before this one swept the one before that and reversed, in a direction this trade continues")], hypothesis: "The AMD read (batch 12), now on a retrace entry." },
  "silver-bullet": { family: "retrace, a narrower window inside the killzone", conditions: [c("kz.minutesIn", "gte", 45, "at least 45 minutes into the killzone"), c("kz.minutesIn", "lte", 105, "at most 105 minutes into the killzone")], hypothesis: "The window that cut London's median hold time from about 50 hours to 25 (batch 12), now on a retrace entry, which may cut it further." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of this window's baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
const TARGETS = { n: { groups: ["levels", "swings"], skip: false }, z: { groups: ["levels", "swings", "zones"], skip: true } };

const specs = [];
for (const s of SESS) for (const [k, f] of Object.entries(FAM)) for (const [tl, tg] of Object.entries(TARGETS)) {
  const spec = T.make({ specId: `b13-${s.toLowerCase()}-${k}-${tl}`, sessions: [s], family: f.family, conditions: f.conditions, stopKind: "break-leg-extreme", targetGroups: tg.groups, hypothesis: f.hypothesis, createdAt: "2026-09-27T20:00:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: null } });
  spec.entryRule = Object.assign({}, spec.entryRule, { kind: "retrace-limit", retraceFraction: 0.5, expiryMinutes: 180, fillRule: "limit-fill/1: fills on the first closed 5m candle that trades through the level; cancelled at the first structural target or after 3 hours" });
  if (tg.skip) spec.targetRule = Object.assign({}, spec.targetRule, { firstAtLeastMinimum: true });
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-13", frozenAt: "2026-09-27T20:00:00Z", parentBatch: "batch-12",
  motivation: "NY PM has passed nothing in three batches of trigger-close entries. Its own live candidate is a retrace (a limit order at half the break leg), the only session-family in this project built that way; this batch reads the newest conditions (after-continuation, after-reversal, the silver-bullet window) on that same retrace mechanic, for NY PM and, since a better fill price may also help London's own resolution time, for London too.",
  priorPeeks: ["Batches 01 to 12 and the direction study were seen before this plan. Batches 08 to 12 read every condition on the trigger-close entry only; batch 04 is the only prior read of the retrace mechanic, on NY PM's own EMA family alone. This batch is the first to read the newer conditions on a retrace entry."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "each read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read in batches 03 to 12", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 to 12", note: "each further read counts in the significance bar" },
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
const out = path.join(__dirname, "batch-13.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-13.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-13: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
