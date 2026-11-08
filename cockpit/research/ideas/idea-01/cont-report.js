// The report of idea 1 step 6 (docs/ideas/idea-01/rules.md, 2026-11-08 02:22): part 1 from continuation-shares.json, the
// continuation trade of part 2 played by strict.py (cont-<coin>.jsonl) in 60 variants against the random entry with the
// reversal's gate, the target question on the continuation days, and the decision rule at the touch.
//
// Run: node cockpit/research/ideas/idea-01/cont-report.js
//   Writes <data home>/idea-01/learning/cont-report.json and docs/ideas/idea-01/continuation.md.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SEED = 20261108, MOMENTS = ["first close", "break"], ENTRIES = ["close", "line"], WINDOWS = ["W0", "W1"];
const STOPS = ["0.75", "1.0", "1.25"], TARGETS = ["level", "1.0", "1.5", "2.0", "3.0"], YEARS = ["2022", "2023", "2024", "2025"];
const ENTRY_NAME = { "first close|close": "the first close, a market", "first close|line": "the return to the level after the first close", "break|close": "the break close, a market", "break|line": "the return to the level after the break" };

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wilsonLow = (w, n) => { if (!n) return null; const z = 1.96, p = w / n, den = 1 + (z * z) / n; return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den; };
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
function boot(rows, val, seed) {
  const by = new Map();
  for (const x of rows) { const v = val(x); if (v == null) continue; const o = by.get(x.day) || { n: 0, s: 0 }; o.n++; o.s += v; by.set(x.day, o); }
  const days = Array.from(by.values()); if (days.length < 10) return null;
  const r = rng(seed), out = [];
  for (let k = 0; k < 2000; k++) { let n = 0, s = 0; for (let i = 0; i < days.length; i++) { const o = days[Math.floor(r() * days.length)]; n += o.n; s += o.s; } out.push(s / n); }
  out.sort((a, b) => a - b);
  const m = mean(out), se = Math.sqrt(mean(out.map((x) => (x - m) ** 2)));
  return { lo: out[Math.floor(0.025 * out.length)], hi: out[Math.floor(0.975 * out.length)], se };
}

function main() {
  const dir = C.dataRoot("learning");
  const shares = JSON.parse(fs.readFileSync(path.join(dir, "continuation-shares.json"), "utf8"));
  const recs = [];
  for (const coin of C.COINS) { const f = path.join(dir, `cont-${coin}.jsonl`); if (fs.existsSync(f)) for (const l of fs.readFileSync(f, "utf8").split("\n")) if (l.trim()) recs.push(JSON.parse(l)); }
  const rowsOf = (v, keep = () => true) => {
    const rows = [], other = {};
    for (const r of recs) {
      if (r.path !== v.m || !keep(r)) continue;
      const room = r.res[`${v.e}|${v.w}`];
      if (room === "no room") { other["no room"] = (other["no room"] || 0) + 1; continue; }
      const x = r.res[`${v.e}|${v.w}|${v.s}|${v.t}`];
      if (!x) continue;
      if (x.exit !== "target" && x.exit !== "stop") { other[x.exit] = (other[x.exit] || 0) + 1; continue; }
      const bs = x.base.filter((b) => typeof b === "number");
      rows.push({ day: r.day, year: r.year, group: r.group, kind: r.kind, key: `${r.coin}|${r.day}|${r.path}`, win: x.exit === "target" ? 1 : 0, R: x.R, tR: x.tR, b: bs.length ? mean(bs) : null });
    }
    return { rows, other };
  };
  const summ = (rows, v, seed) => {
    const n = rows.length, w = rows.reduce((s, x) => s + x.win, 0), tR = median(rows.map((x) => x.tR));
    const be = 1 / (1 + (v.t === "level" ? tR || 1.5 : Number(v.t)));
    const R = mean(rows.map((x) => x.R)), bRows = rows.filter((x) => x.b != null), b = mean(bRows.map((x) => x.b));
    const o = { n, days: new Set(rows.map((x) => x.day)).size, winRate: n ? w / n : null, wilsonLow: wilsonLow(w, n), breakEven: be, medianTargetR: tR, R, randomR: b, diff: bRows.length ? mean(bRows.map((x) => x.R - x.b)) : null };
    if (seed) { const bi = boot(rows, (x) => x.R, seed); o.Rci = bi ? [bi.lo, bi.hi] : null; o.t = bi && bi.se > 0 ? R / bi.se : null; const bd = boot(bRows, (x) => x.R - x.b, seed + 1); o.diffCi = bd ? [bd.lo, bd.hi] : null; }
    return o;
  };
  const out = { idea: 3, step: 6, run: new Date().toISOString(), records: recs.length, variants: [] };
  const allRows = [];
  let i = 0;
  for (const m of MOMENTS) for (const e of ENTRIES) for (const w of WINDOWS) for (const s of STOPS) for (const t of TARGETS) {
    const v = { m, e, w, s, t }, { rows, other } = rowsOf(v);
    allRows.push(rows);
    const S = summ(rows, v, SEED + 2 * i++);
    const byYear = Object.fromEntries(YEARS.map((y) => [y, summ(rows.filter((x) => x.year === y), v, null)]));
    const onCont = summ(rows.filter((x) => x.kind === "continuation"), v, null);
    out.variants.push({ moment: m, entry: e, window: w, stop: Number(s), target: t, ...S, other, byYear, onContinuationDays: onCont });
  }
  // the shuffled count, as step 4: each trade's R swaps with its random entry's mean R with probability one half
  const keys = Array.from(new Set(allRows.flat().map((x) => x.key))), r = rng(SEED), maxes = [];
  const realBest = Math.max(...out.variants.filter((v) => v.n >= 30 && v.diff != null).map((v) => v.diff));
  for (let k = 0; k < 200; k++) {
    const flip = new Map(keys.map((x) => [x, r() < 0.5]));
    let best = -Infinity;
    for (const rows of allRows) { let n = 0, s = 0; for (const x of rows) { if (x.b == null) continue; n++; s += flip.get(x.key) ? x.b - x.R : x.R - x.b; } if (n >= 30) best = Math.max(best, s / n); }
    maxes.push(best);
  }
  maxes.sort((a, b) => a - b);
  out.shuffled = { realBest, median: maxes[100], p95: maxes[190], shareAtOrAbove: maxes.filter((x) => x >= realBest).length / maxes.length };
  for (const v of out.variants) {
    v.screen = !!(v.wilsonLow != null && v.wilsonLow > v.breakEven && v.Rci && v.Rci[0] > 0 && v.diffCi && v.diffCi[0] > 0);
    v.gate = v.screen && v.n >= 100 && YEARS.every((y) => v.byYear[y].n > 0 && v.byYear[y].R > 0) && v.t >= 3 && realBest > out.shuffled.p95;
  }
  out.screen = out.variants.filter((v) => v.screen).length;
  out.gate = out.variants.filter((v) => v.gate).length;
  // the decision rule at the touch: a counting share read at the touch, else the base rates
  const counting = shares.buckets.filter((b) => b.counts && b.feature !== "A 5m or 15m break with the push in the first 30 minutes");
  out.rule = counting.length ? { buckets: counting.map((b) => `${b.feature}: ${b.bucket}`) } : { none: true, base: shares.base };
  // the rule scored by year, and the trade inside each bucket that counts, through the same screen and gate
  const kinds = fs.readFileSync(path.join(dir, "cont-kinds.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const kindOf = new Map(kinds.map((x) => [`${x.coin}|${x.day}`, x]));
  if (!out.rule.none) {
    const says = (x) => counting.some((b) => x[b.feature] === b.bucket);
    out.rule.byYear = Object.fromEntries([...YEARS, "all"].map((y) => { const s = kinds.filter((x) => y === "all" || x.year === y), c = s.filter((x) => x.kind === "continuation").length; return [y, { n: s.length, named: s.filter(says).length, right: s.filter((x) => says(x) === (x.kind === "continuation")).length / s.length, moreCommon: Math.max(c, s.length - c) / s.length }]; }));
  }
  out.inBucket = counting.map((b, q) => {
    const keep = (r) => (kindOf.get(`${r.coin}|${r.day}`) || {})[b.feature] === b.bucket;
    const vs = [];
    let j = 0;
    for (const m of MOMENTS) for (const e of ENTRIES) for (const w of WINDOWS) for (const s of STOPS) for (const t of TARGETS) {
      const v = { m, e, w, s, t }, { rows } = rowsOf(v, keep), S = summ(rows, v, SEED + 1000 * (q + 1) + 2 * j++);
      const byYear = Object.fromEntries(YEARS.map((y) => [y, summ(rows.filter((x) => x.year === y), v, null)]));
      const screen = !!(S.wilsonLow != null && S.wilsonLow > S.breakEven && S.Rci && S.Rci[0] > 0 && S.diffCi && S.diffCi[0] > 0);
      vs.push({ moment: m, entry: e, window: w, stop: Number(s), target: t, ...S, byYear, screen, gate: screen && S.n >= 100 && YEARS.every((y) => byYear[y].n > 0 && byYear[y].R > 0) && S.t >= 3 && realBest > out.shuffled.p95 });
    }
    return { feature: b.feature, bucket: b.bucket, variants: vs, screen: vs.filter((v) => v.screen).length, gate: vs.filter((v) => v.gate).length };
  });
  fs.writeFileSync(path.join(dir, "cont-report.json"), JSON.stringify(out));
  write(out, shares);
  const named = out.variants.find((v) => v.moment === "first close" && v.entry === "close" && v.window === "W0" && v.stop === 1 && v.target === "level");
  for (const B of out.inBucket) console.log(`inside ${B.feature}: ${B.bucket}: ${B.screen} pass the screen, ${B.gate} the gate`);
  console.log(`idea 1 continuation trade: ${recs.length} records, ${out.variants.length} variants, ${out.screen} pass the screen, ${out.gate} the gate, first close market stop 1 level: ${named.n} trades win ${(100 * named.winRate).toFixed(1)} R ${named.R.toFixed(3)} random ${named.randomR.toFixed(3)}, best difference ${realBest.toFixed(3)}R against shuffled p95 ${out.shuffled.p95.toFixed(3)}R`);
}

const pc = (x) => (x == null ? "" : `${Math.round(x * 1000) / 10}`);
const r3 = (x) => (x == null ? "" : `${Math.round(x * 1000) / 1000}`);
const iv = (c) => (c ? `${r3(c[0])} to ${r3(c[1])}` : "");
function write(o, sh) {
  const L = ["# Idea 1, step 6: the continuation story, the numbers", ""];
  L.push(`Written by \`node cockpit/research/ideas/idea-01/cont-report.js\` (${o.run.slice(0, 16)} UTC). The rules are in \`rules.md\``);
  L.push("2026-11-08 02:22. Learning years only. Shares and win rates in percent, R a trade in R, intervals from whole days.", "");
  const b = sh.base;
  L.push("## The two kinds of day", "");
  L.push(`${b.events} events on ${b.days} days, ${b.continuation} continuation days, ${pc(b.share)} percent. ${b.noTrigger} had no 5m change of character against the sweep inside London, the rest of the continuation days had one that failed.`, "");
  L.push("| Slice | Events | Continuation share |", "|---|---|---|");
  for (const y of YEARS) L.push(`| ${y} | ${b.byYearN[y]} | ${pc(b.byYear[y])} |`);
  for (const [g, s] of Object.entries(b.groups)) L.push(`| ${g} | ${s.n} | ${pc(s.share)} |`);
  L.push("", "## Part 1: what the continuation days share", "");
  L.push("| Family | Feature | Bucket | Events | Days | Continuation share | Against the rest | Day interval | 2022 | 2023 | 2024 | 2025 | Counts |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const x of sh.buckets) L.push(`| ${x.family} | ${x.feature} | ${x.bucket} | ${x.n} | ${x.days} | ${pc(x.share)} | ${pc(x.diff)} | ${x.ci ? `${pc(x.ci[0])} to ${pc(x.ci[1])}` : ""} | ${YEARS.map((y) => pc(x.byYear[y].diff)).join(" | ")} | ${x.counts ? "yes" : "no"} |`);
  L.push("", `The year columns are the bucket's share less the rest's in that year, in points. The shuffled count: the largest difference over every bucket, ${pc(sh.shuffled.real)} points. 200 shuffles of the kinds among each day's events: median ${pc(sh.shuffled.median)}, 95th percentile ${pc(sh.shuffled.p95)} points. Buckets that count: ${sh.buckets.filter((x) => x.counts).length} of ${sh.buckets.length}.`, "");
  L.push("## Part 2: the continuation trade on the strict player", "");
  L.push(`${o.records} moments played. ${o.screen} of ${o.variants.length} variants pass the screen, ${o.gate} pass the gate. The largest R a trade difference against the random entry over the variants with 30 trades or more: ${r3(o.shuffled.realBest)}R. 200 shuffles: median ${r3(o.shuffled.median)}R, 95th percentile ${r3(o.shuffled.p95)}R, share at or above the real best ${pc(o.shuffled.shareAtOrAbove)} percent.`, "");
  for (const m of MOMENTS) for (const e of ENTRIES) {
    L.push(`### ${ENTRY_NAME[`${m}|${e}`]}, W0`, "");
    L.push("| Stop | Target | Trades | Win rate | Wilson low | Break even | R a trade | Interval | t | Random entry | Difference | Interval | 2022 | 2023 | 2024 | 2025 | Win rate on continuation days |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
    for (const v of o.variants.filter((x) => x.moment === m && x.entry === e && x.window === "W0")) L.push(`| ${v.stop} | ${v.target} | ${v.n} | ${pc(v.winRate)} | ${pc(v.wilsonLow)} | ${pc(v.breakEven)} | ${r3(v.R)} | ${iv(v.Rci)} | ${r3(v.t)} | ${r3(v.randomR)} | ${r3(v.diff)} | ${iv(v.diffCi)} | ${YEARS.map((y) => r3(v.byYear[y].R)).join(" | ")} | ${pc(v.onContinuationDays.winRate)} |`);
    L.push("");
  }
  const scr = o.variants.filter((x) => x.screen);
  if (scr.length) {
    L.push("### Every variant through the screen", "", "| Moment | Entry | Window | Stop | Target | Trades | Win rate | R a trade | t | Difference | Years above 0 | Gate |", "|---|---|---|---|---|---|---|---|---|---|---|---|");
    for (const v of scr) L.push(`| ${v.moment} | ${v.entry} | ${v.window} | ${v.stop} | ${v.target} | ${v.n} | ${pc(v.winRate)} | ${r3(v.R)} | ${r3(v.t)} | ${r3(v.diff)} | ${YEARS.filter((y) => v.byYear[y].R > 0).length} of 4 | ${v.gate ? "yes" : "no"} |`);
    L.push("");
  }
  L.push("## The decision rule at the touch", "");
  if (o.rule.none) L.push(`No share of part 1 counts, so no rule is made. Always naming the more common kind is right ${YEARS.map((y) => `${pc(Math.max(o.rule.base.byYear[y], 1 - o.rule.base.byYear[y]))} percent in ${y}`).join(", ")}.`);
  else {
    L.push(`The buckets that count: ${o.rule.buckets.join(", ")}. The rule: that bucket says continuation, the rest says reversal.`, "");
    L.push("| Year | Events | Named continuation | Rule right | Always the more common kind |", "|---|---|---|---|---|");
    for (const [y, s] of Object.entries(o.rule.byYear)) L.push(`| ${y} | ${s.n} | ${s.named} | ${pc(s.right)} | ${pc(s.moreCommon)} |`);
    for (const B of o.inBucket) {
      L.push("", `### The continuation trade inside ${B.feature}: ${B.bucket}`, "", `${B.screen} of ${B.variants.length} variants pass the screen, ${B.gate} pass the gate.`, "");
      L.push("| Moment | Entry | Stop | Target | Trades | Win rate | Break even | R a trade | Interval | t | Random entry | Difference | Interval | 2022 | 2023 | 2024 | 2025 |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
      for (const v of B.variants.filter((x) => x.window === "W0" && x.stop === 1)) L.push(`| ${v.moment} | ${v.entry} | ${v.stop} | ${v.target} | ${v.n} | ${pc(v.winRate)} | ${pc(v.breakEven)} | ${r3(v.R)} | ${iv(v.Rci)} | ${r3(v.t)} | ${r3(v.randomR)} | ${r3(v.diff)} | ${iv(v.diffCi)} | ${YEARS.map((y) => r3(v.byYear[y].R)).join(" | ")} |`);
    }
  }
  L.push("", "Every variant with its years is in `%LOCALAPPDATA%/nexus-trading-indicator/idea-01/learning/cont-report.json`.");
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/continuation-numbers.md"), L.join("\n") + "\n");
}

if (require.main === module) main();
