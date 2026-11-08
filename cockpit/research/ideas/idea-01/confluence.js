// Phase 8 round 21 (docs/ideas/idea-01/rules.md, 2026-11-08 19:43): confluence on each category of the book B5. Every fact
// the system holds at the category's own moment, each value against the category's own trades by period. A value lifts a
// category when in each of the three periods it has 15 trades or more, a win rate 5 points or more above the category's and
// an R a trade not lower. The luck level: 20 shuffles of the facts across the category's trades of the same year.
//
// Run: node cockpit/research/ideas/idea-01/confluence.js
//   Writes docs/ideas/idea-01/round-p8-21.md
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");
const SC = require("./screen.js");

const SETS = ["unseen", "learning", "sealed"], MIN_N = 15, LIFT = 0.05;
const PATH_OF = { "K1W-5c": "first close", "K1-15c": "15m first close", "K1-5b": "break", "K1-15b": "15m break", K2: "5m", K3: "15m" };
const CONTEXT_OF = { "first close": "CX2", break: "CB2", "5m": "B0", "15m": "R15" };
const PERIOD = (d) => (d < "2022-01-01" ? 0 : d < "2025-11-07" ? 1 : 2);
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const tercile = (v) => { const a = v.filter((x) => x != null && Number.isFinite(x)).sort((x, y) => x - y); return a.length < 30 ? null : [a[Math.floor(a.length / 3)], a[Math.floor((2 * a.length) / 3)]]; };
const bucket = (x, c) => (x == null || !Number.isFinite(x) ? "none" : !c ? null : x < c[0] ? "low" : x < c[1] ? "middle" : "high");

function facts() {
  const touch = SC.touchFacts(), by = { trig: new Map(), htf: new Map(), seq: new Map(), ctx: new Map() }, early = {};
  for (const s of SETS) {
    const dir = C.dataRoot(s);
    for (const x of lines(path.join(dir, "trigfacts.jsonl"))) { by.trig.set(`${x.coin}|${x.day}|${x.path}`, x.f); if (x.day < "2022") for (const [tf, v] of Object.entries(x.f)) for (const n of ["rsi", "vol", "legRatio"]) (early[`${tf} ${n}`] = early[`${tf} ${n}`] || []).push(v[n]); }
    for (const x of lines(path.join(dir, "htffib.jsonl"))) by.htf.set(`${x.coin}|${x.day}|${x.path}`, x.f);
    for (const x of lines(path.join(dir, "seqfacts.jsonl"))) by.seq.set(`${x.coin}|${x.day}|${x.path}`, x.f);
    for (const [p, setup] of Object.entries(CONTEXT_OF)) for (const x of lines(path.join(dir, `context-${setup}.jsonl`))) by.ctx.set(`${x.coin}|${x.day}|${p}`, x);
  }
  const cuts = Object.fromEntries(Object.entries(early).map(([k, v]) => [k, tercile(v)]));
  return (coin, day, p) => {
    const k = `${coin}|${day}|${p}`, out = [...(touch.get(`${coin}|${day}`) || [])];
    const t = by.trig.get(k); if (t) for (const [tf, v] of Object.entries(t)) for (const [n, x] of Object.entries(v)) { if (["rsi", "vol", "legRatio"].includes(n)) { const b = bucket(x, cuts[`${tf} ${n}`]); if (b) out.push(`trigger ${tf} ${n}=${b}`); } else if (x != null) out.push(`trigger ${tf} ${n}=${x}`); }
    const h = by.htf.get(k); if (h) for (const [tf, v] of Object.entries(h)) for (const [n, x] of Object.entries(v)) if (x != null) out.push(`fib ${tf} ${n}=${x}`);
    const q = by.seq.get(k); if (q) for (const [n, x] of Object.entries(q)) if (x != null) out.push(`${n}=${x}`);
    const c = by.ctx.get(`${coin}|${day}|${p.replace(/^15m /, "")}`); if (c) for (const [n, x] of Object.entries(c)) if (!["coin", "day", "setup"].includes(n) && x != null) out.push(`context ${n}=${x}`);
    return out;
  };
}

function lifts(trades) {
  const base = [0, 1, 2].map((p) => { const x = trades.filter((t) => t.p === p); return { w: x.length ? x.reduce((s, t) => s + t.w, 0) / x.length : 0, r: x.length ? x.reduce((s, t) => s + t.R, 0) / x.length : 0 }; });
  const acc = new Map();
  for (const t of trades) for (const f of t.f) { let a = acc.get(f); if (!a) { a = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; acc.set(f, a); } a[t.p][0]++; a[t.p][1] += t.w; a[t.p][2] += t.R; }
  const out = [];
  for (const [f, a] of acc) if (a.every(([n, w, R], p) => n >= MIN_N && w / n >= base[p].w + LIFT && R / n >= base[p].r)) out.push({ f, per: a.map(([n, w, R]) => ({ n, w: w / n, r: R / n })) });
  return { out, tries: acc.size, base };
}
function shuffle(trades, seed) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const byYear = new Map(); trades.forEach((t, i) => { const y = t.day.slice(0, 4); if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(i); });
  const out = trades.map((t) => ({ ...t }));
  for (const idx of byYear.values()) { const v = idx.map((i) => trades[i].f); for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; } idx.forEach((i, n) => { out[i].f = v[n]; }); }
  return out;
}

function main() {
  const factsOf = facts(), book = [];
  for (const s of SETS) book.push(...lines(path.join(C.dataRoot(s), "play3-B5.jsonl")));
  const L = ["# Idea 1, round 21: confluence on each category of the book B5", "", "Written by `node cockpit/research/ideas/idea-01/confluence.js` (rules.md 2026-11-08 19:43). Each value of every fact at the category's own moment. A value lifts when in each period it has 15 trades or more, a win rate 5 points above the category's and an R a trade not lower. Luck: 20 shuffles within each year.", ""];
  const kept = {};
  for (const [cat, p] of Object.entries(PATH_OF)) {
    const trades = book.filter((t) => t.cat === cat).map((t) => ({ day: t.day, p: PERIOD(t.day), w: t.exit === "target" ? 1 : 0, R: t.R, f: factsOf(t.coin, t.day, p) }));
    if (!trades.length) continue;
    const real = lifts(trades), luck = [];
    for (let i = 0; i < 20; i++) luck.push(lifts(shuffle(trades, 20261108 + i)).out.length);
    const lm = luck.reduce((s, x) => s + x, 0) / luck.length, lx = Math.max(...luck);
    kept[cat] = real.out.length > lx ? real.out.map((x) => x.f) : [];
    L.push(`## ${cat} (${trades.length} trades, by period ${real.base.map((b) => `${(100 * b.w).toFixed(1)} percent ${b.r.toFixed(3)}R`).join(", ")})`, "", `${real.tries} values. Lifting: ${real.out.length}. Luck: mean ${lm.toFixed(1)}, most ${lx}. ${real.out.length > lx ? "Above luck." : "Not above luck: the category stays whole."}`, "", "| Value | 2019 to 2021 | 2022 to Nov 2025 | The last year |", "|---|---|---|---|");
    for (const h of real.out) L.push(`| ${h.f} | ${h.per.map((x) => `${x.n}, ${(100 * x.w).toFixed(1)} percent, ${x.r >= 0 ? "+" : ""}${x.r.toFixed(3)}R`).join(" | ")} |`);
    L.push("");
    console.log(`${cat}: ${trades.length} trades, ${real.tries} values, ${real.out.length} lift, luck mean ${lm.toFixed(1)} most ${lx}`);
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-21.md"), L.join("\n") + "\n");
  fs.writeFileSync(path.join(C.dataRoot(), "confluence-kept.json"), JSON.stringify(kept, null, 1));
}

if (require.main === module) main();
