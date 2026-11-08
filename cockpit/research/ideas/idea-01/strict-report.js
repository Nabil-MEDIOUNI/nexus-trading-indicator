// The report of idea 1 step 4 (docs/ideas/idea-01/rules.md, 2026-11-08 01:50): the trader's reversal trade played by the
// strict player (strict.py) in 480 variants, each with its win rate and Wilson lower bound against its break even, its R a
// trade with the interval and t statistic from whole days, the random entry after the same touch and the difference from
// whole days, the years, the coin groups, the shuffled count, and the account for the variant the trader names.
//
// Run: node cockpit/research/ideas/idea-01/strict-report.js
//   Reads <data home>/idea-01/learning/strict-<coin>.jsonl, writes strict-report.json there and docs/ideas/idea-01/strict.md.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");
const PM = require("../../../engine/prop-math.js");

const SEED = 20261108, PATHS = ["5m", "15m"], ENTRIES = ["line", "close"], WINDOWS = ["W0", "W1"];
const STOPS = ["0.75", "1.0", "1.25"], TARGETS = ["level", "1.0", "1.5", "2.0", "3.0"], LATEST = [Infinity, 30, 60, 90];
const ACCOUNT = { targetPct: 10, maxDrawdownPct: 6, dailyLossPct: 1, riskPct: 1, drawdownType: "static" };

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wilsonLow = (w, n) => { if (!n) return null; const z = 1.96, p = w / n, den = 1 + (z * z) / n; return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den; };
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

// a day bootstrap of the mean of `val` over rows: the 95 percent interval and the standard error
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
  const recs = [];
  for (const coin of C.COINS) { const f = path.join(dir, `strict-${coin}.jsonl`); if (fs.existsSync(f)) for (const l of fs.readFileSync(f, "utf8").split("\n")) if (l.trim()) recs.push(JSON.parse(l)); }
  const variants = [];
  for (const p of PATHS) for (const e of ENTRIES) for (const w of WINDOWS) for (const s of STOPS) for (const t of TARGETS) for (const L of LATEST) variants.push({ p, e, w, s, t, L });
  const rowsOf = (v) => {
    const rows = [], other = {};
    for (const r of recs) {
      if (r.path !== v.p || r.minutes > v.L) continue;
      const room = r.res[`${v.e}|${v.w}`];
      if (room === "no room") { other["no room"] = (other["no room"] || 0) + 1; continue; }
      const x = r.res[`${v.e}|${v.w}|${v.s}|${v.t}`];
      if (!x) continue;
      if (x.exit !== "target" && x.exit !== "stop") { other[x.exit] = (other[x.exit] || 0) + 1; continue; }
      const bs = x.base.filter((b) => typeof b === "number");
      rows.push({ day: r.day, year: r.year, group: r.group, key: `${r.coin}|${r.day}|${r.path}`, win: x.exit === "target" ? 1 : 0, R: x.R, tR: x.tR, b: bs.length ? mean(bs) : null });
    }
    return { rows, other };
  };
  const summ = (rows, v, seed) => {
    const n = rows.length, w = rows.reduce((s, x) => s + x.win, 0), tR = median(rows.map((x) => x.tR));
    const be = 1 / (1 + (v.t === "level" ? tR || 1.5 : Number(v.t)));
    const R = mean(rows.map((x) => x.R)), bRows = rows.filter((x) => x.b != null), b = mean(bRows.map((x) => x.b));
    const o = { n, days: new Set(rows.map((x) => x.day)).size, wins: w, winRate: n ? w / n : null, wilsonLow: wilsonLow(w, n), breakEven: be, medianTargetR: tR, R, totalR: rows.reduce((s, x) => s + x.R, 0), randomR: b, diff: R != null && b != null ? mean(bRows.map((x) => x.R - x.b)) : null };
    if (seed) { const bi = boot(rows, (x) => x.R, seed); o.Rci = bi ? [bi.lo, bi.hi] : null; o.t = bi && bi.se > 0 ? R / bi.se : null; const bd = boot(bRows, (x) => x.R - x.b, seed + 1); o.diffCi = bd ? [bd.lo, bd.hi] : null; }
    return o;
  };
  const out = { idea: 3, step: 4, run: new Date().toISOString(), records: recs.length, variants: [] };
  const allRows = [];
  variants.forEach((v, i) => {
    const { rows, other } = rowsOf(v);
    allRows.push(rows);
    const s = summ(rows, v, SEED + 2 * i);
    const byYear = {}, byGroup = {};
    for (const y of ["2022", "2023", "2024", "2025"]) byYear[y] = summ(rows.filter((x) => x.year === y), v, null);
    for (const g of ["majors", "large", "thin"]) byGroup[g] = summ(rows.filter((x) => x.group === g), v, null);
    const pass = s.wilsonLow != null && s.wilsonLow > s.breakEven && s.Rci && s.Rci[0] > 0 && s.diffCi && s.diffCi[0] > 0;
    const leak = (s.winRate != null && s.winRate > 0.9) || (v.t !== "level" && Number(v.t) >= 2 && s.n >= 30 && Object.values(byYear).every((y) => y.n === 0 || y.R > 0));
    out.variants.push({ path: v.p, entry: v.e, window: v.w, stop: Number(v.s), target: v.t, latest: v.L === Infinity ? "any" : v.L, ...s, other, byYear, byGroup, pass, leakFlag: leak });
  });
  // the shuffled count: within each day each trade's R swaps with its random entry's mean R with probability one half
  const keys = Array.from(new Set(allRows.flat().map((x) => x.key))), r = rng(SEED), maxes = [];
  const realBest = Math.max(...out.variants.filter((v) => v.n >= 30 && v.diff != null).map((v) => v.diff));
  for (let k = 0; k < 200; k++) {
    const flip = new Map(keys.map((x) => [x, r() < 0.5]));
    let best = -Infinity;
    for (const rows of allRows) {
      let n = 0, s = 0;
      for (const x of rows) { if (x.b == null) continue; n++; s += flip.get(x.key) ? x.b - x.R : x.R - x.b; }
      if (n >= 30) best = Math.max(best, s / n);
    }
    maxes.push(best);
  }
  maxes.sort((a, b) => a - b);
  out.shuffled = { realBest, median: maxes[100], p95: maxes[190], shareAtOrAbove: maxes.filter((x) => x >= realBest).length / maxes.length };
  // the account for the variant the trader names: 5m, line, stop 1, the level rule, any moment, W0
  const named = out.variants.find((v) => v.path === "5m" && v.entry === "line" && v.window === "W0" && v.stop === 1 && v.target === "level" && v.latest === "any");
  const namedRows = allRows[out.variants.indexOf(named)];
  out.account = PM.simulate({ sample: namedRows.map((x) => x.R), rules: ACCOUNT, runs: 2000, seed: SEED, order: "bootstrap" });
  out.account.rules = ACCOUNT;
  out.passing = out.variants.filter((v) => v.pass).length;
  out.leakFlags = out.variants.filter((v) => v.leakFlag).length;
  fs.writeFileSync(path.join(dir, "strict-report.json"), JSON.stringify(out));
  write(out, named);
  console.log(`idea 1 strict: ${recs.length} records, ${out.variants.length} variants, ${out.passing} pass the screen, ${out.leakFlags} leak flags, named ${named.n} trades win ${(named.winRate * 100).toFixed(1)} R ${named.R.toFixed(3)}, best difference ${realBest.toFixed(3)}R against shuffled p95 ${out.shuffled.p95.toFixed(3)}R`);
}

const pc = (x) => (x == null ? "" : `${Math.round(x * 1000) / 10}`);
const r3 = (x) => (x == null ? "" : `${Math.round(x * 1000) / 1000}`);
const iv = (c) => (c ? `${r3(c[0])} to ${r3(c[1])}` : "");
function write(o, named) {
  const L = [];
  L.push("# Idea 1, step 4: the trade on the strict player", "");
  L.push(`Written by \`node cockpit/research/ideas/idea-01/strict-report.js\` (${o.run.slice(0, 16)} UTC) on the trades of`);
  L.push("`python cockpit/research/ideas/idea-01/strict.py learning`. The rules are in `rules.md` 2026-11-08 01:50. Learning");
  L.push("years only. Win rates in percent, R a trade in R, intervals from whole days resampled.", "");
  L.push("## The trader's trade (5m, entry at the line, stop at the sweep extreme, nearest level of 1R or more, any moment, W0)", "");
  L.push("| Trades | Days | Win rate | Wilson low | Break even | Median target | R a trade | Interval | t | Random entry | Difference | Interval |");
  L.push("|---|---|---|---|---|---|---|---|---|---|---|---|");
  L.push(`| ${named.n} | ${named.days} | ${pc(named.winRate)} | ${pc(named.wilsonLow)} | ${pc(named.breakEven)} | ${r3(named.medianTargetR)}R | ${r3(named.R)} | ${iv(named.Rci)} | ${r3(named.t)} | ${r3(named.randomR)} | ${r3(named.diff)} | ${iv(named.diffCi)} |`);
  L.push("", `Not traded: ${JSON.stringify(named.other)}.`, "");
  L.push("| Slice | Trades | Win rate | R a trade | Random entry |", "|---|---|---|---|---|");
  for (const [k, s] of [...Object.entries(named.byYear), ...Object.entries(named.byGroup)]) L.push(`| ${k} | ${s.n} | ${pc(s.winRate)} | ${r3(s.R)} | ${r3(s.randomR)} |`);
  L.push("", "## The account", "");
  L.push(`\`engine/prop-math.js\` simulate on the trader's trade's R multiples, bootstrap order, 2,000 runs, +10 percent before -6 percent`);
  L.push(`static, 1 percent risk, 1 percent day stop: pass ${pc(o.account.passRate)} percent, fail ${pc(o.account.failRate)} percent, undecided ${pc(o.account.undecidedRate)} percent, median trades to pass ${o.account.medianTradesToPass}, to fail ${o.account.medianTradesToFail}.`, "");
  L.push("## The shuffled count", "");
  L.push(`The largest R a trade difference against the random entry over the variants with 30 trades or more: ${r3(o.shuffled.realBest)}R.`);
  L.push(`200 shuffles within days: median ${r3(o.shuffled.median)}R, 95th percentile ${r3(o.shuffled.p95)}R, share at or above the real best ${pc(o.shuffled.shareAtOrAbove)} percent.`, "");
  L.push(`## The variants that pass the screen: ${o.passing} of ${o.variants.length}`, "");
  L.push("A variant passes when its Wilson lower bound clears its break even, its R a trade's day interval sits above 0 and");
  L.push(`its difference against the random entry's day interval sits above 0. Leak flags (win rate over 90, or no losing year at 2R or more): ${o.leakFlags}.`, "");
  if (o.passing) {
    L.push("| Path | Entry | Window | Stop | Target | Latest | Trades | Win rate | Wilson low | Break even | R a trade | Difference |", "|---|---|---|---|---|---|---|---|---|---|---|---|");
    for (const v of o.variants.filter((x) => x.pass)) L.push(`| ${v.path} | ${v.entry} | ${v.window} | ${v.stop} | ${v.target} | ${v.latest} | ${v.n} | ${pc(v.winRate)} | ${pc(v.wilsonLow)} | ${pc(v.breakEven)} | ${r3(v.R)} | ${r3(v.diff)} |`);
    L.push("");
  }
  for (const p of PATHS) for (const e of ENTRIES) {
    L.push(`## The ${p} path, entry at the ${e}, W0, any moment`, "");
    L.push("| Stop | Target | Trades | Win rate | Wilson low | Break even | R a trade | Interval | Random entry | Difference | Interval |", "|---|---|---|---|---|---|---|---|---|---|---|");
    for (const v of o.variants.filter((x) => x.path === p && x.entry === e && x.window === "W0" && x.latest === "any")) L.push(`| ${v.stop} | ${v.target} | ${v.n} | ${pc(v.winRate)} | ${pc(v.wilsonLow)} | ${pc(v.breakEven)} | ${r3(v.R)} | ${iv(v.Rci)} | ${r3(v.randomR)} | ${r3(v.diff)} | ${iv(v.diffCi)} |`);
    L.push("");
  }
  L.push("Every variant with its years and coin groups is in `%LOCALAPPDATA%/nexus-trading-indicator/idea-01/learning/strict-report.json`.");
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/strict.md"), L.join("\n") + "\n");
}

if (require.main === module) main();
