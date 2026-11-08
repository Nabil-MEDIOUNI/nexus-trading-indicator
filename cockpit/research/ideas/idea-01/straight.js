// Phase 8 round 16 (docs/ideas/idea-01/rules.md, 2026-11-08 18:52): the straight days by data. The strict player's 5m
// reversal (RVM10, RVM12, RVM) on days London went straight to the Asia level, against every fact the system holds at the
// moment. A value holds when its R a trade is +0.10 or more on each of 2019 to 2021, 2022 to Nov 2025 and the last year, with
// 25 trades or more in each. The luck level: the same count with the facts shuffled across the trades of the same year.
//
// Run: node cockpit/research/ideas/idea-01/straight.js [--shuffles 20]
//   Writes docs/ideas/idea-01/round-p8-16.md
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");
const SC = require("./screen.js");

const SETS = ["unseen", "learning", "sealed"], SETUPS = { RVM10: "1R", RVM12: "1.2R", RVM: "the nearest level" };
const PERIOD = (d) => (d < "2022-01-01" ? 0 : d < "2025-11-07" ? 1 : 2), MIN_N = 25, MIN_R = 0.1;
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const tercile = (v) => { const a = v.filter((x) => x != null && Number.isFinite(x)).sort((x, y) => x - y); return a.length < 30 ? null : [a[Math.floor(a.length / 3)], a[Math.floor((2 * a.length) / 3)]]; };
const bucket = (x, c) => (x == null || !Number.isFinite(x) ? "none" : !c ? null : x < c[0] ? "low" : x < c[1] ? "middle" : "high");

// every fact of a 5m reversal moment, as "name=value"
function factMaps() {
  const touch = SC.touchFacts(), trig = new Map(), ctx = new Map(), htf = new Map(), seq = new Map(), early = {};
  for (const s of SETS) {
    const dir = C.dataRoot(s);
    for (const x of lines(path.join(dir, "trigfacts.jsonl"))) if (x.path === "5m") { trig.set(`${x.coin}|${x.day}`, x.f); if (x.day < "2022") for (const [tf, v] of Object.entries(x.f)) for (const n of ["rsi", "vol", "legRatio"]) (early[`${tf} ${n}`] = early[`${tf} ${n}`] || []).push(v[n]); }
    for (const x of lines(path.join(dir, "context-B0.jsonl"))) ctx.set(`${x.coin}|${x.day}`, x);
    for (const x of lines(path.join(dir, "htffib.jsonl"))) if (x.path === "5m") htf.set(`${x.coin}|${x.day}`, x.f);
    for (const x of lines(path.join(dir, "seqfacts.jsonl"))) if (x.path === "5m") seq.set(`${x.coin}|${x.day}`, x.f);
  }
  const cuts = Object.fromEntries(Object.entries(early).map(([k, v]) => [k, tercile(v)]));
  return (k) => {
    const out = [...(touch.get(k) || [])];
    const t = trig.get(k); if (t) for (const [tf, v] of Object.entries(t)) for (const [n, x] of Object.entries(v)) { if (["rsi", "vol", "legRatio"].includes(n)) { const b = bucket(x, cuts[`${tf} ${n}`]); if (b) out.push(`trigger ${tf} ${n}=${b}`); } else if (x != null) out.push(`trigger ${tf} ${n}=${x}`); }
    const c = ctx.get(k); if (c) for (const [n, x] of Object.entries(c)) if (!["coin", "day", "setup"].includes(n) && x != null) out.push(`context ${n}=${x}`);
    const h = htf.get(k); if (h) for (const [tf, v] of Object.entries(h)) for (const [n, x] of Object.entries(v)) if (x != null) out.push(`fib ${tf} ${n}=${x}`);
    const q = seq.get(k); if (q) for (const [n, x] of Object.entries(q)) if (x != null) out.push(`${n}=${x}`);
    return out;
  };
}

// the values that hold: R a trade of MIN_R or more on each period with MIN_N trades
function holding(trades) {
  const acc = new Map();
  for (const t of trades) for (const f of t.f) { let a = acc.get(f); if (!a) { a = [[0, 0], [0, 0], [0, 0]]; acc.set(f, a); } a[t.p][0]++; a[t.p][1] += t.R; }
  const out = [];
  for (const [f, a] of acc) if (a.every(([n, R]) => n >= MIN_N && R / n >= MIN_R)) out.push({ f, per: a.map(([n, R]) => ({ n, r: R / n })) });
  return { held: out, tries: acc.size };
}

function shuffleFacts(trades, seed) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const byYear = new Map(); trades.forEach((t, i) => { const y = t.day.slice(0, 4); if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(i); });
  const out = trades.map((t) => ({ ...t }));
  for (const idx of byYear.values()) { const v = idx.map((i) => trades[i].f); for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; } idx.forEach((i, n) => { out[i].f = v[n]; }); }
  return out;
}

function main() {
  const shuffles = Number((process.argv[process.argv.indexOf("--shuffles") + 1]) || 20) || 20;
  const factsOf = factMaps(), L = ["# Idea 1, round 16: the straight days, by data", "", "Written by `node cockpit/research/ideas/idea-01/straight.js` (rules.md 2026-11-08 18:52). The strict player's 5m reversal on straight days. A value holds when its R a trade is +0.10 or more on each of 2019 to 2021, 2022 to Nov 2025 and the last year, 25 trades or more in each. Luck: the same count with the facts shuffled within each year.", ""];
  for (const [setup, name] of Object.entries(SETUPS)) {
    const trades = [];
    for (const s of SETS) {
      const cases = new Map(); for (const coin of C.COINS) for (const c of lines(path.join(C.dataRoot(s), `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
      for (const t of lines(path.join(C.dataRoot(s), `play3-${setup}.jsonl`))) {
        if (t.exit !== "target" && t.exit !== "stop") continue;
        const c = cases.get(`${t.coin}|${t.day}`);
        if (!c || c.london.path_to_touch !== "straight") continue;
        trades.push({ day: t.day, p: PERIOD(t.day), R: t.R, w: t.exit === "target" ? 1 : 0, f: factsOf(`${t.coin}|${t.day}`) });
      }
    }
    const base = [0, 1, 2].map((p) => { const x = trades.filter((t) => t.p === p); return x.length ? x.reduce((s, t) => s + t.R, 0) / x.length : 0; });
    const real = holding(trades), luck = [];
    for (let i = 0; i < shuffles; i++) luck.push(holding(shuffleFacts(trades, 20261108 + i)).held.length);
    const lm = luck.reduce((s, x) => s + x, 0) / luck.length, lx = Math.max(...luck);
    L.push(`## ${setup} (${name}), ${trades.length} straight day trades, R a trade by period ${base.map((r) => r.toFixed(3)).join(", ")}`, "", `${real.tries} values tried. Values that hold: ${real.held.length}. Luck (20 shuffles): mean ${lm.toFixed(1)}, most ${lx}.`, "", "| Value | 2019 to 2021 | 2022 to Nov 2025 | The last year |", "|---|---|---|---|");
    for (const h of real.held.sort((a, b) => Math.min(...b.per.map((p) => p.r)) - Math.min(...a.per.map((p) => p.r)))) L.push(`| ${h.f} | ${h.per.map((p) => `${p.n}, ${p.r >= 0 ? "+" : ""}${p.r.toFixed(3)}R`).join(" | ")} |`);
    L.push("");
    console.log(`${setup}: ${trades.length} trades, ${real.tries} values, ${real.held.length} hold, luck mean ${lm.toFixed(1)} most ${lx}`);
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-16.md"), L.join("\n") + "\n");
}

if (require.main === module) main();
