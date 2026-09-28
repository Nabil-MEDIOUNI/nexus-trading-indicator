#!/usr/bin/env node
// Writes the frozen plan of research batch 10 (cockpit/research/plans/batch-10.json). Frozen before any batch-10 result exists.
// What this tests, and only this: can all three killzones (London included, symmetric treatment this time, not just its own
// narrow 4H CHoCH picture) trade with a TIGHT stop and a NEAR target, so trades resolve in about a day, not a week? Measured
// directly (docs/cockpit.md section 14 has the real numbers, tools/hold-time-study.js): the live killzone-system (NY AM, NY PM,
// stop at the protected level, i.e. the extreme of the leg that made the break) resolves in a median of 1.2 hours, 99% within a
// day. London's current provisional candidate (stop at the previous day level, target search reaching levels, swings and zones)
// resolves in a median of 56 hours, only 27% within a day, some trades over 2000 hours (94 days). The two live things that
// differ: how far the stop sits from the entry, and how far the target search is allowed to reach. This batch reads three
// stops (the tight break-leg-extreme every killzone-system trade already uses, next to the previous-day level and the 1H swing
// already tested) against three target searches (the existing levels+swings, the existing levels+swings+zones, and a new
// levels-only search, the narrowest), on five entry families read symmetrically across London, NY AM and NY PM (not one
// narrow picture per session): the plain baseline, the previous killzone's own extreme already broken and held (the general
// form of NY AM's live "Asia held" idea, since every session has a previous killzone by definition), a 4H CHoCH alone, the
// cascade starting at Weekly, and no bias timeframe against the trade. Entry held at the trigger close throughout, same as
// every batch in this line (04, 07, 08, 09).
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const SESS = ["London", "NYAM", "NYPM"];
const c = (feature, op, value, text) => ({ feature, op, value, text });
const FAM = {
  base: { family: "baseline", conditions: [], hypothesis: "Every closed CHoCH / BOS after the first 30 minutes, read fresh against the tight stop and the narrow target." },
  "prevkz-held": { family: "the previous killzone's own extreme already broken and held", conditions: [c("held.prevKz", "truthy", null, "the previous killzone's high or low in the trade direction was broken and held")], hypothesis: "The general form of NY AM's live family (Asia held): every killzone has a previous one, read symmetrically for the first time." },
  "h4-choch": { family: "4H CHoCH with the trade, no condition on the 1H swing", conditions: [c("ev.H4", "eq", "CHoCH", "the last 4H break is a CHoCH in the trade's direction")], hypothesis: "London's own picture (batch 07/08), now read for NY AM and NY PM too, and against the tight stop." },
  "cascade-any": { family: "Weekly agrees with the trade (the cascade at least starts)", conditions: [c("cascade.htf", "gte", 1, "at least Weekly agrees with the trade")], hypothesis: "Batch 09's weaker top-down read, now for all three killzones." },
  "not-against": { family: "no Daily, 4H or 1H swing against the trade", conditions: [c("bias.against", "eq", 0, "none of the Daily, 4H and 1H swings points against the trade")], hypothesis: "Bias that is not against, not necessarily all with (batch 07), read symmetrically." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of this window's baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
// The tight stop every killzone-system trade already uses (break-leg-extreme), next to the previous-day level and the 1H
// swing already tested for London. Not every stop kind: this batch is about the tight-vs-wide hypothesis, not an exhaustive
// stop sweep (batch 08 already read order blocks and fair value gaps as stops and found no clear win beyond London's target).
const STOPS = { "break-leg-extreme": "ble", "level-pd": "pd", "swing-1h": "s1h" };
// levels-only ("l") is new: the narrowest search, never reaching a swing or a zone. n and z repeat the existing vocabulary
// (batch 07, batch 08) so the read is comparable, not just a new number with nothing to compare it to.
const TARGETS = { l: { groups: ["levels"], skip: true }, n: { groups: ["levels", "swings"], skip: false }, z: { groups: ["levels", "swings", "zones"], skip: true } };

const specs = [];
for (const s of SESS) for (const [k, f] of Object.entries(FAM)) for (const [stop, sl] of Object.entries(STOPS)) for (const [tl, tg] of Object.entries(TARGETS)) {
  const spec = T.make({ specId: `b10-${s.toLowerCase()}-${k}-${sl}-${tl}`, sessions: [s], family: f.family, conditions: f.conditions, stopKind: stop, targetGroups: tg.groups, hypothesis: f.hypothesis, createdAt: "2026-09-27T14:00:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: null } });
  if (tg.skip) spec.targetRule = Object.assign({}, spec.targetRule, { firstAtLeastMinimum: true });
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-10", frozenAt: "2026-09-27T14:00:00Z", parentBatch: "batch-09",
  motivation: "The trader: London's live candidate waits too long to resolve (confirmed: median 56 hours, only 27% within a day) for everyday trading, while the live killzone-system (NY AM, NY PM) resolves in a median of 1.2 hours, 99% within a day. Wants all three killzones read symmetrically, not one narrow picture reserved for London, with a stop and target that keep trades resolving inside a day where the market allows it, still built from real Nexus structure (never a fixed R:R chosen to make the number work). This batch reads a tight stop (break-leg-extreme, what the live system already uses) and a narrow target search (levels only, a new addition) against the wider ones already tested, on five entry families read the same way across London, NY AM and NY PM.",
  priorPeeks: ["Batches 01 to 09 and the direction study were seen before this plan. This batch does not repeat their reads of level-pd / swing-1h / the existing target groups on the families already tried (London's h4-choch-h1, NY AM's asia-held-mixed, batch 09's cascade and isolated families); it reads break-leg-extreme and the levels-only target for the first time, and reads five families symmetrically across all three killzones where earlier batches read narrower, session-specific pictures."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "each read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read in batches 03 to 09", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 to 09", note: "each further read counts in the significance bar" },
  },
  coinGroups: { A: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"], B: ["BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"] },
  successCriterion: {
    development: "settled (filled) >= 150; mean R > 0; 90% lower bound > 0; at least 4 of 6 folds positive; both coin groups positive",
    finalists: "per session at most 2 passing specs with the highest 90% lower bounds; placebo specs can never be finalists",
    holdouts: "each finalist is read once on the old years and once on the new coins (then, if both pass, once on 2020-09 to 2022-08): settled >= 100 or 150, mean R > 0 and cluster-bootstrap p(mean <= 0) below 0.10 / (all reads of that window so far). Validated only when every read passes.",
    unit: "gross mechanical R per settled observation; median hours to resolve and percent resolved within 24 hours are also reported for every finalist, measured, never gated (this project's significance bar is only ever about R, not about speed)",
  },
  specs,
};
const out = path.join(__dirname, "batch-10.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-10.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-10: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
