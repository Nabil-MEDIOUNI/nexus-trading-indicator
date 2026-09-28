#!/usr/bin/env node
// Writes the frozen plan of research batch 07 (cockpit/research/plans/batch-07.json). Frozen before any batch-07 result exists.
// Source: the trader's Miro board and screenshots (2026-09-26) and the instruction that the rules must MIX, not demand a fully green table:
//   * The rules document: the 4H and 1H "do not need to be perfectly aligned on every trade"; the entry comes from a retracement zone
//     (flip zone, order block, FVG, Fib); the first realistic target offers at least 1.5R.
//   * The screenshots: stops sit on the previous-period levels (XRP 18 Sept: the stop is exactly PDL; ETH 17 Sept: just under P4HL),
//     targets are the 0.5 Daily fib, a swing high or a supply zone, entries follow a CHoCH and a retest, and the table is mixed on entry
//     (Daily internal red, 4H swing red, 1H / 15m / 5m green).
// Families use a bias SCORE (Daily, 4H and 1H swings with the trade) or "no more than one against", never all three aligned. Every
// family runs with three entries (the trigger close, 50 percent of the break leg, a limit at the broken level), four stops (the previous
// day level, the previous 4H level, the 15m swing, the break leg) and two target rules (the nearest structure of at least 1.5R, and the
// first reference of at least 1.5R over levels, swings and the 0.5 Daily / 4H equilibrium, skipping nearer ones).
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const SESS = ["London", "NYAM", "NYPM"];
const c = (feature, op, value, text) => ({ feature, op, value, text });
const FAM = {
  base: { family: "baseline", conditions: [], hypothesis: "Every closed CHoCH / BOS after the first 30 minutes." },
  "not-against": { family: "no Daily, 4H or 1H swing against the trade", conditions: [c("bias.against", "eq", 0, "none of the Daily, 4H and 1H swings points against the trade")], hypothesis: "Bias that is not against, not necessarily all with." },
  "mostly-with": { family: "at least 2 of Daily, 4H and 1H swings with the trade", conditions: [c("bias.score", "gte", 1, "at least 2 of the Daily, 4H and 1H swings point the trade's way")], hypothesis: "A majority of the bias timeframes, the table mixed." },
  "h4-choch-h1": { family: "4H CHoCH with the trade, 1H swing with it", conditions: [c("ev.H4", "eq", "CHoCH", "the last 4H break is a CHoCH in the trade's direction"), c("sw.H1", "eq", 1, "the 1H swing points the trade's way")], hypothesis: "The trader's A+ picture." },
  "h1-in-h4-retrace": { family: "1H continuation inside an opposing 4H swing", conditions: [c("sw.H1", "eq", 1, "the 1H swing points the trade's way"), c("sw.H4", "eq", -1, "the 4H swing points against the trade (a 4H retracement)"), c("ema.M15", "eq", 1, "the 15m EMA channel points the trade's way")], hypothesis: "1H bullish continuation to the nearest 4H POI within a bearish 4H swing retracement (the trader's XRP 18 Sept trade)." },
  "sweep-mixed": { family: "a swept level, at most one bias timeframe against", conditions: [c("kz.move", "eq", "sweep-reclaim", "a Nexus level against the trade was swept and price came back inside"), c("bias.against", "lte", 1, "at most one of the Daily, 4H and 1H swings points against the trade")], hypothesis: "The killzone sweep with a mixed bias." },
  "asia-swept-mixed": { family: "Asia swept, at most one bias timeframe against", conditions: [c("swept.asia", "truthy", null, "the Asia extreme against the trade was swept and taken back"), c("bias.against", "lte", 1, "at most one of the Daily, 4H and 1H swings points against the trade")], hypothesis: "Asia swept then a break the other way, with a mixed bias." },
  "asia-held-mixed": { family: "Asia broken and held, at most one bias timeframe against", conditions: [c("held.asia", "truthy", null, "the Asia extreme in the trade direction was broken and held"), c("bias.against", "lte", 1, "at most one of the Daily, 4H and 1H swings points against the trade")], hypothesis: "Asia already broken: the killzone carries on the same way." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of the baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
const ENTRIES = { c: null, f50: { retraceFraction: 0.5 }, rt: { retestLevel: true } };
const STOPS = { "level-pd": "pd", "level-p4h": "p4h", "swing-15m": "s15", "break-leg-extreme": "leg" };
const TARGETS = { n: { groups: ["levels", "swings"], skip: false }, s: { groups: ["levels", "swings", "fib"], skip: true } };

const specs = [];
for (const s of SESS) for (const [k, f] of Object.entries(FAM)) for (const [el, entryX] of Object.entries(ENTRIES)) for (const [stop, sl] of Object.entries(STOPS)) for (const [tl, tg] of Object.entries(TARGETS)) {
  const spec = T.make({ specId: `b07-${s.toLowerCase()}-${k}-${el}-${sl}-${tl}`, sessions: [s], family: f.family, conditions: f.conditions, stopKind: stop, targetGroups: tg.groups, hypothesis: f.hypothesis, createdAt: "2026-09-27T00:30:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: `b07-${s.toLowerCase()}-base-${el}-${sl}-${tl}` } });
  if (entryX) spec.entryRule = Object.assign({}, spec.entryRule, { kind: entryX.retestLevel ? "retest-limit" : "retrace-limit", expiryMinutes: 180, fillRule: "limit-fill/1" }, entryX);
  if (tg.skip) spec.targetRule = Object.assign({}, spec.targetRule, { firstAtLeastMinimum: true });
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-07", frozenAt: "2026-09-27T00:30:00Z", parentBatch: "batch-06",
  motivation: "Six batches with strict conditions found small, unstable positives. The trader's rules and screenshots say the setups are mixed (the 4H and 1H need not align), the stop sits on the previous day or 4H level, the target is the first realistic level of at least 1.5R (the 0.5 Daily fib among them) and the entry is a retest. This batch tests exactly that vocabulary in all three killzones.",
  priorPeeks: ["Batch-01 to batch-06 results and the direction study were seen before this plan. The trader's board and screenshots are the source of the vocabulary."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "each read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read in batches 03 to 06", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 to 06", note: "each further read counts in the significance bar" },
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
const out = path.join(__dirname, "batch-07.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-07.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-07: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
