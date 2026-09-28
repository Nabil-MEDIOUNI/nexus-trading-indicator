#!/usr/bin/env node
// Writes the frozen plan of research batch 08 (cockpit/research/plans/batch-08.json). Frozen before any batch-08 result exists.
// What this tests, and only this: does a stop or target on a 1H or 4H order block or fair value gap (engine/order-blocks.js,
// engine/candidates.js candidates-2026-09-27-a) beat the previous-day level and the swing-leg stops already in use? The trader's
// own words: "the stop loss shall be set beyond a reasonable level like a swing leg, not internal, or a previous swept killzone
// or the previous day" and "we're missing order blocks, fair value gaps, fib of higher time frames that would cause the market
// to turn around". Entry is held at the trigger close throughout (batches 04 and 07 already covered retrace and retest entries
// on the older stop and target vocabulary; mixing that with a brand new stop family would not say which change did anything).
// Families are the two the trader's board already picked out (the London 4H CHoCH / 1H swing picture, NY AM Asia held with a
// mixed bias), plus the general mixed-bias and no-bias-against tests from batch 07, so the new stops are read against the same
// entries the live and provisional rules already use.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const SESS = ["London", "NYAM", "NYPM"];
const c = (feature, op, value, text) => ({ feature, op, value, text });
const FAM = {
  base: { family: "baseline", conditions: [], hypothesis: "Every closed CHoCH / BOS after the first 30 minutes." },
  "not-against": { family: "no Daily, 4H or 1H swing against the trade", conditions: [c("bias.against", "eq", 0, "none of the Daily, 4H and 1H swings points against the trade")], hypothesis: "Bias that is not against, not necessarily all with (batch 07)." },
  "mostly-with": { family: "at least 2 of Daily, 4H and 1H swings with the trade", conditions: [c("bias.score", "gte", 1, "at least 2 of the Daily, 4H and 1H swings point the trade's way")], hypothesis: "A majority of the bias timeframes, the table mixed (batch 07)." },
  "h4-choch-h1": { family: "4H CHoCH with the trade, 1H swing with it", conditions: [c("ev.H4", "eq", "CHoCH", "the last 4H break is a CHoCH in the trade's direction"), c("sw.H1", "eq", 1, "the 1H swing points the trade's way")], hypothesis: "The trader's A+ picture; the live London candidate uses this family with a previous-day stop (batch 07)." },
  "asia-held-mixed": { family: "Asia broken and held, at most one bias timeframe against", conditions: [c("held.asia", "truthy", null, "the Asia extreme in the trade direction was broken and held"), c("bias.against", "lte", 1, "at most one of the Daily, 4H and 1H swings points against the trade")], hypothesis: "Asia already broken, the killzone carries on the same way; the live NY AM candidate uses this family with a previous-4H stop (batch 07)." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of the baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
// Stops: the two already read as promising in batch 07 (the previous day level, the 1H / 4H swing leg) next to the four new
// order block / fair value gap kinds, so the new ones are judged against the same yardstick, not in isolation.
const STOPS = { "level-pd": "pd", "swing-1h": "s1h", "swing-4h": "s4h", "ob-1h": "ob1h", "ob-4h": "ob4h", "fvg-1h": "fvg1h", "fvg-4h": "fvg4h" };
// Targets: the nearest of levels and swings (as before), and the same plus zones (order blocks and fair value gaps as
// reversal-point targets, skipping a nearer one below 1.5R, same rule as batch 07's "s" target).
const TARGETS = { n: { groups: ["levels", "swings"], skip: false }, z: { groups: ["levels", "swings", "zones"], skip: true } };

const specs = [];
for (const s of SESS) for (const [k, f] of Object.entries(FAM)) for (const [stop, sl] of Object.entries(STOPS)) for (const [tl, tg] of Object.entries(TARGETS)) {
  const spec = T.make({ specId: `b08-${s.toLowerCase()}-${k}-${sl}-${tl}`, sessions: [s], family: f.family, conditions: f.conditions, stopKind: stop, targetGroups: tg.groups, hypothesis: f.hypothesis, createdAt: "2026-09-27T08:00:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: `b08-${s.toLowerCase()}-base-pd-n` } });
  if (tg.skip) spec.targetRule = Object.assign({}, spec.targetRule, { firstAtLeastMinimum: true });
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-08", frozenAt: "2026-09-27T08:00:00Z", parentBatch: "batch-07",
  motivation: "The trader: stops are being set in vague places instead of a high-probability one, and the system is missing order blocks and fair value gaps as the concept behind where price turns around. Engine candidates-2026-09-27-a adds 1H and 4H order block and fair value gap stop and target references (engine/order-blocks.js, the trader's own definitions, learned from real chart examples). This batch reads them next to the previous-day and swing-leg stops already tested in batch 07, entry held at the trigger close throughout so only the stop and target vocabulary changes.",
  priorPeeks: ["Batches 01 to 07 and the direction study were seen before this plan. Batch 07 found the previous-day and swing-leg stops positive but not statistically validated; this batch does not repeat those reads, it adds the new stop and target kinds alongside them on the same families."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "each read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read in batches 03 to 07", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 to 07", note: "each further read counts in the significance bar" },
  },
  coinGroups: { A: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"], B: ["BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"] },
  successCriterion: {
    development: "settled (filled) >= 150; mean R > 0; 90% lower bound > 0; at least 4 of 6 folds positive; both coin groups positive",
    finalists: "per session at most 2 passing specs with the highest 90% lower bounds; placebo specs can never be finalists",
    holdouts: "each finalist is read once on the old years and once on the new coins (then, if both pass, once on 2020-09 to 2022-08): settled >= 100 or 150, mean R > 0 and cluster-bootstrap p(mean <= 0) below 0.10 / (all reads of that window so far). Validated only when every read passes.",
    unit: "gross mechanical R per settled observation",
  },
  specs,
};
const out = path.join(__dirname, "batch-08.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-08.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-08: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
