// Phase 1 of the session edge program (D137): what each killzone does against the session before it, on the three training
// years (the check year is not read here). Reads the labelling run (../label.js), writes v<N>/: labeled_days.csv (every row of
// all four years, without its trades), pairs.csv (per pair, before state and first side), chains.csv (the day's chain), after.csv
// (the hour after each killzone), extremes.csv (which session made the day's high and low), strong.json (the scenarios by P1).
//   node cockpit/research/session-edge/01_session_behavior_study/study.js
//
// A scenario: a pair (London on Asia, New York AM on London or Asia, New York PM on New York AM or London), the state before the
// open (high only, low only, both, neither taken), and the first side the killzone reaches (high or low). Its behaviour: the
// share of reversal (the last 5m close back inside), continuation (beyond the swept side) and both sides. The baseline: the same
// share for the shadow ranges of the same pair whose first side is the same (D137).
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  P1  A scenario is strong when it has at least 300 training cases and its reversal share or its continuation share beats the
//      shadow's same share by at least 5 points pooled and in at least 2 of the 3 training windows. A strong reversal is traded
//      against the swept side, a strong continuation with it. Every other number of this phase is description.
//  Comparisons: 40 scenarios times 2 behaviours = 80.
"use strict";
const path = require("path"), fs = require("fs");
const H = require("../../lib/harness.js");
const S = require("../lib.js");

const DRY = process.env.SE_DRY;
const reg = DRY ? { hash: "dry" } : H.register("session-edge-p1", __filename, { source: "kraken", period: "2022-10-17..2025-10-17", check: "withheld" });
const OUT = S.outDir(__dirname, reg.hash);

const all = S.rows({ trades: false });
const train = all.filter((r) => r.w !== "check");
const W = [0, 1, 2];

// labeled_days.csv: every row of the four years (the check year too: the data, not a result)
const COLS = ["coin", "group", "pair", "kz", "day", "start", "weekday", "weekend", "w", "before", "refHigh", "refLow", "H", "L", "open", "close", "first", "during", "touchAt", "backAt", "sweepExt",
  "d1Swing", "h4Swing", "h1Int", "m15Int", "ema15", "ema5", "pdh", "pdl", "takesPD", "takesP4", "takesEq", "c5intMin", "c5intChoch", "c15intMin", "c5swingMin",
  "oppKz", "oppDay", "pdhDay", "pdlDay", "favPct", "advPct", "favR", "advR", "after60", "kzHigh", "kzLow", "afterHigh", "afterLow", "shadow", "shadowFirst", "shadowUp", "shadowDown"];
S.csv(path.join(OUT, "labeled_days.csv"), all.map((r) => ({ ...r, c5intMin: r.c5int && r.c5int.min, c5intChoch: r.c5int && r.c5int.choch, c15intMin: r.c15int && r.c15int.min, c5swingMin: r.c5swing && r.c5swing.min })), COLS);

// the shadow's shares per pair and first side, pooled and per window
const shadowOf = (pair, first, w) => {
  const list = train.filter((r) => r.pair === pair && r.shadowFirst === first && (w == null || r.w === w));
  return { n: list.length, rev: S.pct(list.filter((r) => r.shadow === "reversal").length, list.length), cont: S.pct(list.filter((r) => r.shadow === "continuation").length, list.length) };
};
const share = (list, k) => S.pct(list.filter((r) => r.during === k).length, list.length);
const pairs = [], strong = [];
const PAIRS = [...new Set(train.map((r) => r.pair))];
for (const pair of PAIRS) for (const before of ["neither", "high", "low", "both"]) for (const first of [1, -1]) {
  const list = train.filter((r) => r.pair === pair && r.before === before && r.first === first);
  const sh = shadowOf(pair, first), byW = W.map((w) => { const l = list.filter((r) => r.w === w), s = shadowOf(pair, first, w); return { n: l.length, rev: share(l, "reversal"), cont: share(l, "continuation"), sRev: s.rev, sCont: s.cont }; });
  const row = {
    pair, before, first: first === 1 ? "high" : "low", n: list.length, lowConfidence: list.length < 30,
    reversal: share(list, "reversal"), continuation: share(list, "continuation"), both: share(list, "both"),
    shadowReversal: sh.rev, shadowContinuation: sh.cont,
    oppKz: S.pct(list.filter((r) => r.oppKz).length, list.length), oppDay: S.pct(list.filter((r) => r.oppDay).length, list.length),
    pdOppDay: S.pct(list.filter((r) => (first === 1 ? r.pdlDay : r.pdhDay)).length, list.length),
    takesPD: S.pct(list.filter((r) => r.takesPD).length, list.length), takesP4: S.pct(list.filter((r) => r.takesP4).length, list.length),
    medFavPct: med(list.map((r) => r.favPct)), medAdvPct: med(list.map((r) => r.advPct)), medFavR: med(list.map((r) => r.favR)), medAdvR: med(list.map((r) => r.advR)),
    weekdayRev: share(list.filter((r) => !r.weekend), "reversal"), weekendRev: share(list.filter((r) => r.weekend), "reversal"),
    groupARev: share(list.filter((r) => r.group === "A"), "reversal"), groupBRev: share(list.filter((r) => r.group === "B"), "reversal"),
  };
  W.forEach((w, k) => { row[`w${w}n`] = byW[k].n; row[`w${w}Rev`] = byW[k].rev; row[`w${w}Cont`] = byW[k].cont; });
  // P1
  for (const [k, sk, kind] of [["reversal", "shadowReversal", "rev"], ["continuation", "shadowContinuation", "cont"]]) {
    const edge = row[k] != null && row[sk] != null ? row[k] - row[sk] : null;
    const wins = byW.filter((b) => (kind === "rev" ? b.rev - b.sRev : b.cont - b.sCont) >= 5).length;
    row[`${kind}Edge`] = edge; row[`${kind}Windows`] = wins;
    if (list.length >= 300 && edge >= 5 && wins >= 2) { row.strong = (row.strong ? row.strong + " and " : "") + k; strong.push({ pair, kz: pair.split("|")[0], before, first, behaviour: kind, trade: kind === "rev" ? -first : first, n: list.length, share: row[k], shadow: row[sk], edge, windows: wins }); }
  }
  pairs.push(row);
}
function med(xs) { const v = xs.filter((x) => x != null && isFinite(x)).sort((a, z) => a - z); return v.length ? v[Math.floor(v.length / 2)] : null; }
S.csv(path.join(OUT, "pairs.csv"), pairs);

// the daily chain: London on Asia, then New York AM on London, then New York PM on New York AM
const say = (r) => (r ? `${r.kz} ${r.before === "neither" ? "" : `(${r.before} taken before) `}${r.first ? (r.first === 1 ? "high" : "low") + " " : ""}${r.during}` : "none");
const byDay = new Map();
for (const r of train) { const k = r.coin + "|" + r.day; if (!byDay.has(k)) byDay.set(k, {}); byDay.get(k)[r.pair] = r; }
const chains = {};
for (const d of byDay.values()) { const c = [say(d["London|Asia"]), say(d["NYAM|London"]), say(d["NYPM|NYAM"])].join(" > "); chains[c] = (chains[c] || 0) + 1; }
const totalDays = byDay.size;
S.csv(path.join(OUT, "chains.csv"), Object.entries(chains).sort((a, z) => z[1] - a[1]).map(([chain, n]) => ({ chain, n, pctOfDays: S.pct(n, totalDays), lowConfidence: n < 30 })));
// the short chain, by what each killzone did only (the full chain is too fine to count)
const short = {};
for (const d of byDay.values()) { const c = ["London|Asia", "NYAM|London", "NYPM|NYAM"].map((p) => (d[p] ? d[p].during : "none")).join(" > "); short[c] = (short[c] || 0) + 1; }
S.csv(path.join(OUT, "chains_short.csv"), Object.entries(short).sort((a, z) => z[1] - a[1]).map(([chain, n]) => ({ chain, n, pctOfDays: S.pct(n, totalDays), lowConfidence: n < 30 })));

// the hour after each killzone, by what it did
const after = [];
for (const kz of ["London", "NYAM", "NYPM"]) for (const during of ["reversal", "continuation", "both", "nothing"]) {
  const list = train.filter((r) => r.kz === kz && r.pair === { London: "London|Asia", NYAM: "NYAM|London", NYPM: "NYPM|NYAM" }[kz] && r.during === during && r.after60);
  after.push({ kz, during, n: list.length, kept60: S.pct(list.filter((r) => r.after60 === "kept").length, list.length), takesKzHigh2h: S.pct(list.filter((r) => r.afterHigh).length, list.length), takesKzLow2h: S.pct(list.filter((r) => r.afterLow).length, list.length) });
}
S.csv(path.join(OUT, "after.csv"), after);

// which session made the day's high and low
const dx = S.days().filter((d) => S.windowOf(d.day * 864e5) !== "check"), ex = [];
for (const k of ["Asia", "London", "NYAM", "NYLunch", "NYPM", "outside"]) ex.push({ session: k, highOfDay: S.pct(dx.filter((d) => d.highBy === k).length, dx.length), lowOfDay: S.pct(dx.filter((d) => d.lowBy === k).length, dx.length) });
S.csv(path.join(OUT, "extremes.csv"), ex);

fs.writeFileSync(path.join(OUT, "strong.json"), JSON.stringify(strong, null, 1));
const res = { rows: all.length, train: train.length, days: totalDays, scenarios: pairs.length, comparisons: pairs.length * 2, strong: strong.map((s) => `${s.pair} before ${s.before}, ${s.first === 1 ? "high" : "low"} first: ${s.behaviour} ${s.share.toFixed(1)}% against ${s.shadow.toFixed(1)}% (+${s.edge.toFixed(1)}, ${s.windows} of 3 windows, n ${s.n})`) };
if (!DRY) H.record("session-edge-p1", res);
console.log(JSON.stringify(res, null, 1));
