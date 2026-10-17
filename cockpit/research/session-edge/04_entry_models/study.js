// Phase 4 of the session edge program (D137): for each strong scenario with the filters phase 3 chose for it, the four entries
// (E1 at the close of the confirming 5m candle, E2 the 0.5 of the leg, E3 the near edge of the move's first FVG, E4 the near edge
// of its order block) against the six targets (the opposite side of the reference range, the previous day's high or low, the
// previous 4H high or low, 1.5R, 2R, 3R; a level that pays under 1.5R is no trade), stop just past the sweep's extreme, one
// trade per coin at a time, on the three training years: win rate, average R (the expectancy), the longest losing run, per
// window, coin group, weekday and weekend. Writes v<N>/models.csv and candidates.json.
//   node cockpit/research/session-edge/04_entry_models/study.js
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  P4  A candidate is the scenario with its kept filters and the entry and target of the best training expectancy, when that is
//      at least +0.10R on at least 200 trades and above 0 in at least 2 of the 3 windows and in both coin groups; one candidate
//      per scenario (the best entry and target that meets every condition).
//  Comparisons: 15 scenarios times 24 entry and target pairs = 360.
"use strict";
const path = require("path"), fs = require("fs");
const H = require("../../lib/harness.js");
const S = require("../lib.js");
const E = require("../../../engine/session-edge.js");

const DRY = process.env.SE_DRY;
const reg = DRY ? { hash: "dry" } : H.register("session-edge-p4", __filename, { source: "kraken", period: "2022-10-17..2025-10-17", check: "withheld" });
const OUT = DRY ? path.join(require("os").tmpdir(), "se-p4-dry") : S.outDir(__dirname, reg.hash);
fs.mkdirSync(OUT, { recursive: true });
const combos = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "03_levels_layer", "v1", "combos.json"), "utf8"));
const FILTERS = require("../02_structure_layer/filters.js").concat(require("../03_levels_layer/filters.js"));
const train = S.rows({ keep: (r) => r.w !== "check" && r.first !== 0 });
const models = [], candidates = [];
for (const s of combos) {
  const rows = train.filter(S.inScenario(s)).filter((r) => s.filters.every((f) => FILTERS.find((x) => x.name === f).test(r, s.trade)));
  const ok = [];
  for (const e of E.ENTRIES) for (const tg of E.TARGETS) {
    const tr = S.tradesOf(rows, "rev", `${e}|${tg}`), m = S.byWindow(tr), A = S.measure(tr.filter((t) => t.group === "A").map((t) => t.R)), B = S.measure(tr.filter((t) => t.group === "B").map((t) => t.R));
    const wd = S.measure(tr.filter((t) => !t.weekend).map((t) => t.R)), we = S.measure(tr.filter((t) => t.weekend).map((t) => t.R));
    const x = { scenario: s.scenario, filters: s.filters.join(" + "), entry: e, target: tg, n: m.all.n, win: m.all.win, avgR: m.all.avgR, sumR: m.all.sumR, maxLosing: m.all.maxLosing, w0R: m.w[0].avgR, w1R: m.w[1].avgR, w2R: m.w[2].avgR, groupAR: A.avgR, groupBR: B.avgR, weekdayR: wd.avgR, weekendR: we.avgR, lowConfidence: m.all.n < 30 };
    x.meetsP4 = x.n >= 200 && x.avgR >= 0.1 && m.w.filter((w) => w.avgR > 0).length >= 2 && A.avgR > 0 && B.avgR > 0;
    models.push(x);
    if (x.meetsP4) ok.push(x);
  }
  ok.sort((a, z) => z.avgR - a.avgR);
  if (ok.length) candidates.push({ ...s, entry: ok[0].entry, target: ok[0].target, train: ok[0] });
}
S.csv(path.join(OUT, "models.csv"), models);
fs.writeFileSync(path.join(OUT, "candidates.json"), JSON.stringify(candidates, null, 1));
const best = combos.map((s) => models.filter((m) => m.scenario === s.scenario && m.n >= 30).sort((a, z) => z.avgR - a.avgR)[0]).filter(Boolean);
const out = { comparisons: models.length, candidates: candidates.map((c) => `${c.scenario}${c.filters.length ? " + " + c.filters.join(" + ") : ""}: ${c.entry} to ${c.target}, ${c.train.avgR.toFixed(3)}R on ${c.train.n}, win ${(100 * c.train.win).toFixed(0)}%`), bestPerScenario: best.map((m) => `${m.scenario}: ${m.entry} ${m.target} ${m.avgR.toFixed(3)}R on ${m.n} ${m.meetsP4 ? "meets P4" : ""}`) };
if (!DRY) H.record("session-edge-p4", { comparisons: out.comparisons, candidates: out.candidates });
console.log(JSON.stringify(out, null, 1));
