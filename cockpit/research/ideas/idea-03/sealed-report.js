// The sealed year of idea 3, read once (docs/ideas/idea-03/rules.md, 2026-11-08 02:42, step 7): the trader's reversal
// trade (5m, line, W0, stop 1, the level rule) and the 15m record beside it, from strict.py on the sealed set, against the
// random entry, the 5m trade also on the order's risk and on the account, and the trader's 27 examples beside.
//
// Run: node cockpit/research/ideas/idea-03/sealed-report.js
//   Refuses when <data home>/idea-03/sealed/READ exists, writes it before any number, then writes sealed-report.json there
//   and docs/ideas/idea-03/sealed.md.
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");
const A = require("./anatomy.js");
const PM = require("../../../engine/prop-math.js");

const SEED = 20261108, DAY = 86400000, MIN = 60000;
const ACCOUNT = { targetPct: 10, maxDrawdownPct: 6, dailyLossPct: 1, riskPct: 1, drawdownType: "static" };
const RECORDS = [{ name: "the trader's trade, 5m, entry at the line", path: "5m", key: "line|W0|1.0|level", entry: "line" }, { name: "the 15m record beside it, entry at the close", path: "15m", key: "close|W0|1.0|level", entry: "close" }];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wilsonLow = (w, n) => { if (!n) return null; const z = 1.96, p = w / n, den = 1 + (z * z) / n; return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den; };
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const lines = (f) => fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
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
function summ(rows, seed, Rof = (x) => x.R) {
  const n = rows.length, w = rows.reduce((s, x) => s + x.win, 0), tR = median(rows.map((x) => x.tR)), be = 1 / (1 + (tR || 1.5));
  const R = mean(rows.map(Rof)), bRows = rows.filter((x) => x.b != null);
  const o = { n, days: new Set(rows.map((x) => x.day)).size, winRate: n ? w / n : null, wilsonLow: wilsonLow(w, n), breakEven: be, medianTargetR: tR, R, randomR: mean(bRows.map((x) => x.b)), diff: bRows.length ? mean(bRows.map((x) => Rof(x) - x.b)) : null };
  if (seed) { const bi = boot(rows, Rof, seed); o.Rci = bi ? [bi.lo, bi.hi] : null; o.t = bi && bi.se > 0 ? o.R / bi.se : null; const bd = boot(bRows, (x) => Rof(x) - x.b, seed + 1); o.diffCi = bd ? [bd.lo, bd.hi] : null; }
  o.holds = !!(o.wilsonLow != null && o.wilsonLow > o.breakEven && o.Rci && o.Rci[0] > 0 && o.diffCi && o.diffCi[0] > 0);
  return o;
}
const quarterOf = (day) => `${day.slice(0, 4)} Q${Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1}`;

function main() {
  const dir = C.dataRoot("sealed"), mark = path.join(dir, "READ");
  if (fs.existsSync(mark)) { console.error(`the sealed year was read already (${fs.readFileSync(mark, "utf8").trim()}), it is read once`); process.exit(2); }
  const recs = [];
  for (const coin of C.COINS) { const f = path.join(dir, `strict-${coin}.jsonl`); if (fs.existsSync(f)) recs.push(...lines(f)); }
  if (!recs.length) { console.error("no sealed trades yet: run cases.js, paths.js and strict.py on the sealed set first"); process.exit(2); }
  fs.writeFileSync(mark, `read ${new Date().toISOString()} by sealed-report.js\n`);
  const paths = new Map(lines(path.join(dir, "paths.jsonl")).map((p) => [`${p.coin}|${p.day}|${p.path}`, p]));
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const from = Date.parse(C.SETS.sealed.from + "T00:00:00Z"), to = Date.parse(C.SETS.sealed.to + "T00:00:00Z");
  const rowsBy = { "5m": [], "15m": [] }, other = { "5m": {}, "15m": {} };
  try {
    for (const coin of C.COINS) {
      const mine = recs.filter((r) => r.coin === coin); if (!mine.length) continue;
      const m1 = db.prepare("SELECT t,o,h,l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l }));
      for (const r of mine) {
        const T = RECORDS.find((x) => x.path === r.path), x = r.res[T.key];
        if (!x || typeof x !== "object") { other[r.path][x || "none"] = (other[r.path][x || "none"] || 0) + 1; continue; }
        if (x.exit !== "target" && x.exit !== "stop") { other[r.path][x.exit] = (other[r.path][x.exit] || 0) + 1; continue; }
        const p = paths.get(`${coin}|${r.day}|${r.path}`);
        let Rorder = x.R, fillAt = null;
        if (T.entry === "line") { const fl = A.fill(m1, "limit", p.side, p.line, p.closeAt, p.londonEnd); fillAt = fl.t; Rorder = (x.R * (p.side * (fl.price - p.extreme))) / (p.side * (p.line - p.extreme)); }
        const bs = x.base.filter((b) => typeof b === "number");
        rowsBy[r.path].push({ coin, day: r.day, group: r.group, side: p.side, line: p.line, fillAt, win: x.exit === "target" ? 1 : 0, R: x.R, Rorder, tR: x.tR, b: bs.length ? mean(bs) : null });
      }
    }
  } finally { db.close(); }
  const out = { idea: 3, step: 7, run: new Date().toISOString(), set: C.SETS.sealed, records: {} };
  RECORDS.forEach((T, i) => {
    const rows = rowsBy[T.path], s = summ(rows, SEED + 10 * i);
    const quarters = {}; for (const q of Array.from(new Set(rows.map((x) => quarterOf(x.day)))).sort()) quarters[q] = summ(rows.filter((x) => quarterOf(x.day) === q), null);
    const groups = {}; for (const g of ["majors", "large", "thin"]) groups[g] = summ(rows.filter((x) => x.group === g), null);
    out.records[T.path] = { name: T.name, key: T.key, ...s, other: other[T.path], quarters, groups };
    if (T.path === "5m") { out.records[T.path].orderRisk = summ(rows, SEED + 100, (x) => x.Rorder); out.account = PM.simulate({ sample: rows.map((x) => x.R), rules: ACCOUNT, runs: 2000, seed: SEED, order: "bootstrap" }); }
  });
  // the trader's examples beside, a check of the event
  const examples = JSON.parse(fs.readFileSync(C.dataRoot("examples.json"), "utf8")).filter((t) => t.locked).sort((a, b) => a.entryTime - b.entryTime);
  const cases = new Map(); for (const coin of C.COINS) { const f = path.join(dir, `cases-${coin}.jsonl`); if (fs.existsSync(f)) for (const c of lines(f)) cases.set(`${coin}|${c.day}`, c); }
  out.examples = examples.map((t) => {
    const day = C.berlinDay(t.entryTime), c = cases.get(`${t.coin}|${day}`), R = Math.abs(t.entry - t.stop);
    const row = { coin: t.coin, day, side: t.side === 1 ? "long" : "short", traderR: t.result ? t.result.R : null };
    if (!c) return { ...row, verdict: "not found", why: "no event that day" };
    const p = paths.get(`${t.coin}|${c.day}|5m`), tr = rowsBy["5m"].find((x) => x.coin === t.coin && x.day === c.day);
    if (!p) return { ...row, verdict: "found differently", why: `an event at the Asia ${c.side}, no 5m change of character inside London` };
    if (p.side !== t.side) return { ...row, verdict: "found differently", why: `the event's trade is the other side` };
    const off = Math.abs(p.line - t.entry) / R;
    if (off > 0.15) return { ...row, verdict: "found differently", why: `the line ${Math.round(off * 100) / 100}R off the trader's entry` };
    if (!tr) return { ...row, verdict: "found differently", why: "the line was not filled inside London" };
    return { ...row, verdict: "found", lineOffR: Math.round(off * 100) / 100, sealedR: tr.R };
  });
  fs.writeFileSync(path.join(dir, "sealed-report.json"), JSON.stringify(out, null, 1));
  write(out);
  for (const T of RECORDS) { const s = out.records[T.path]; console.log(`${T.path}: ${s.n} trades, win ${(100 * s.winRate).toFixed(1)} against ${(100 * s.breakEven).toFixed(1)}, R ${s.R.toFixed(3)} (${s.Rci.map((v) => v.toFixed(3)).join(" to ")}), random ${s.randomR.toFixed(3)}, difference ${s.diff.toFixed(3)} (${s.diffCi.map((v) => v.toFixed(3)).join(" to ")}), holds ${s.holds}`); }
  console.log(`5m on the order's risk ${out.records["5m"].orderRisk.R.toFixed(3)}, account pass ${(100 * out.account.passRate).toFixed(1)}, examples found ${out.examples.filter((e) => e.verdict === "found").length} of ${out.examples.length}`);
}

const pc = (x) => (x == null ? "" : `${Math.round(x * 1000) / 10}`);
const r3 = (x) => (x == null ? "" : `${Math.round(x * 1000) / 1000}`);
const iv = (c) => (c ? `${r3(c[0])} to ${r3(c[1])}` : "");
function write(o) {
  const L = ["# Idea 3, step 7: the sealed year, read once", ""];
  L.push(`Written by \`node cockpit/research/ideas/idea-03/sealed-report.js\` (${o.run.slice(0, 16)} UTC), the one read of ${o.set.from} to ${o.set.to} (exclusive). The rules are in \`rules.md\` 2026-11-08 02:42. Intervals from whole days resampled.`, "");
  for (const s of Object.values(o.records)) {
    L.push(`## ${s.name} (\`${s.key}\`)`, "");
    L.push("| Trades | Days | Win rate | Wilson low | Break even | R a trade | Interval | t | Random entry | Difference | Interval | Holds |", "|---|---|---|---|---|---|---|---|---|---|---|---|");
    L.push(`| ${s.n} | ${s.days} | ${pc(s.winRate)} | ${pc(s.wilsonLow)} | ${pc(s.breakEven)} | ${r3(s.R)} | ${iv(s.Rci)} | ${r3(s.t)} | ${r3(s.randomR)} | ${r3(s.diff)} | ${iv(s.diffCi)} | ${s.holds ? "yes" : "no"} |`, "");
    if (s.orderRisk) L.push(`On the order's risk: ${r3(s.orderRisk.R)}R a trade (${iv(s.orderRisk.Rci)}), difference against the random entry ${r3(s.orderRisk.diff)} (${iv(s.orderRisk.diffCi)}).`, "");
    L.push(`Not traded: ${JSON.stringify(s.other)}.`, "");
    L.push("| Slice | Trades | Win rate | R a trade | Random entry |", "|---|---|---|---|---|");
    for (const [k, v] of [...Object.entries(s.quarters), ...Object.entries(s.groups)]) L.push(`| ${k} | ${v.n} | ${pc(v.winRate)} | ${r3(v.R)} | ${r3(v.randomR)} |`);
    L.push("");
  }
  L.push("## The account", "", `The trader's trade's sealed R multiples, bootstrap order, 2,000 runs, +10 percent before -6 percent static, 1 percent risk, 1 percent day stop: pass ${pc(o.account.passRate)} percent, fail ${pc(o.account.failRate)} percent, undecided ${pc(o.account.undecidedRate)} percent.`, "");
  L.push("## The trader's 27 examples beside the sealed trades", "", "A check of the event, never a result: the examples were drawn knowing the outcome.", "");
  L.push("| Coin | Day | Side | Found | Why | Line off in R | Trader's R | Sealed R |", "|---|---|---|---|---|---|---|---|");
  for (const e of o.examples) L.push(`| ${e.coin} | ${e.day} | ${e.side} | ${e.verdict} | ${e.why || ""} | ${e.lineOffR ?? ""} | ${r3(e.traderR)} | ${r3(e.sealedR)} |`);
  const n = (v) => o.examples.filter((e) => e.verdict === v).length;
  L.push("", `Found ${n("found")}, found differently ${n("found differently")}, not found ${n("not found")}.`);
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-03/sealed.md"), L.join("\n") + "\n");
}

if (require.main === module) main();
