// The numbers of the fib study (docs/concepts/fibonacci/rules.md, step 3 of 12:28): every entry method of try 4 by timeframe,
// stop and target, years 1 to 3 and year 4 apart, against chance and the twins, with 95 percent intervals from whole UTC days
// resampled (2,000 draws). R is counted in the order's risk (12:18): a target pays reward over risk, a stop costs 1R.
// Run: node read.js   reads <data home>/concepts/fib/*.jsonl, writes docs/concepts/fibonacci/read.md
"use strict";
const fs = require("fs");
const path = require("path");
const M = require("../../../engine/market.js");
const H = require("../../../tools/data-home.js");

const DIR = H.dataHome("concepts", "fib"), DOC = path.join(__dirname, "../../../../docs/concepts/fibonacci/read.md");
const L = [];
for (const m of M.WATCHLIST) { const f = path.join(DIR, `${m}.jsonl`); if (fs.existsSync(f)) for (const l of fs.readFileSync(f, "utf8").split("\n")) if (l) L.push(JSON.parse(l)); }
let seed = 7; const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
const day = (t) => Math.floor(t / 86400000);
function boot(items) {
  if (!items.length) return null;
  const byDay = new Map(); for (const x of items) { const d = day(x.t); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(x.v); }
  const ds = [...byDay.values()], mean = items.reduce((s, x) => s + x.v, 0) / items.length, ms = [];
  for (let b = 0; b < 2000; b++) { let s = 0, n = 0; for (let k = 0; k < ds.length; k++) { const g = ds[Math.floor(rnd() * ds.length)]; for (const v of g) { s += v; n++; } } ms.push(s / n); }
  ms.sort((a, b) => a - b);
  return { n: items.length, mean, lo: ms[50], hi: ms[1949] };
}
const pc = (b) => (b ? `${(100 * b.mean).toFixed(1)} (${(100 * b.lo).toFixed(1)} to ${(100 * b.hi).toFixed(1)}), ${b.n}` : "-");
const rr = (b) => (b ? `${b.mean >= 0 ? "+" : ""}${b.mean.toFixed(3)} (${b.lo.toFixed(3)} to ${b.hi.toFixed(3)}), ${b.n}` : "-");
const played = (q) => q && typeof q === "object" && (q.exit === "target" || q.exit === "stop");
const Rof = (q) => (q.exit === "target" ? q.rr : -1);

// every played trade of a leg (or a twin) as [method, stop, target, trade]
function tradesOf(x) {
  const out = [];
  for (const tg of ["t236", "t618"]) {
    if (x.E1) out.push(["E1 limit at 0.5", "beyond 1", tg, x.E1[tg]]);
    if (x.e4 && x.e4.trade) out.push(["E4 limit at the FVG on the 0.5", "beyond 1", tg, x.e4.trade[tg]]);
    for (const [lt, v] of Object.entries(x.lt || {})) {
      if (!v || typeof v !== "object") continue;
      for (const st of ["beyond1", "beyondExtreme"]) {
        const sn = st === "beyond1" ? "beyond 1" : "beyond the retracement";
        if (v.E2) out.push([`E2 ${lt} CHoCH market`, sn, tg, v.E2[st][tg]]);
        if (v.E3 && typeof v.E3 === "object") out.push([`E3 ${lt} come back to its FVG`, sn, tg, v.E3[st][tg]]);
      }
    }
  }
  for (const [lt, v] of Object.entries(x.B || {})) if (v && typeof v === "object") out.push([`B ${lt} retracement 0 to 0.5`, "beyond 0", "0.5", v.B1]);
  return out.filter((t) => played(t[3]));
}

const YRS = [["Y1 to 3", (l) => l.year <= 3], ["Y4", (l) => l.year === 4]];
const out = ["# The fib study: the numbers", "", `Read ${new Date().toISOString().slice(0, 10)} by \`cockpit/research/concepts/fib/read.js\` from ${L.length} legs on ${new Set(L.map((l) => l.coin)).size} markets, internal CHoCHs. Each cell: the value, its 95 percent interval from whole days resampled, the count. R in the order's risk. Y1 to 3 describe, Y4 checks, Y5 sealed.`, ""];
out.push("## Every entry method", "", "| Timeframe | Method | Stop | Target | Years | Win rate | Chance | R a trade | Twin R a trade |", "|---|---|---|---|---|---|---|---|---|");
for (const tf of ["1h", "4h", "1d", "1w"]) {
  const legs = L.filter((l) => l.tf === tf && l.kind === "internal");
  const groups = new Map();
  for (const l of legs) {
    for (const [m, s, t, q] of tradesOf(l)) { const k = `${m}|${s}|${t}`; if (!groups.has(k)) groups.set(k, { real: [], twin: [] }); groups.get(k).real.push({ t: l.at, y: l.year, q }); }
    for (const tw of l.twins || []) if (tw) for (const [m, s, t, q] of tradesOf(tw)) { const k = `${m}|${s}|${t}`; if (!groups.has(k)) groups.set(k, { real: [], twin: [] }); groups.get(k).twin.push({ t: l.at, y: l.year, q }); }
  }
  for (const [k, g] of [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1))) for (const [yn] of YRS) {
    const yf = yn === "Y4" ? (x) => x.y === 4 : (x) => x.y <= 3, real = g.real.filter(yf), twin = g.twin.filter(yf);
    const [m, s, t] = k.split("|");
    const w = boot(real.map((x) => ({ t: x.t, v: x.q.exit === "target" ? 1 : 0 }))), ch = real.length ? real.reduce((s2, x) => s2 + x.q.chance, 0) / real.length : null;
    out.push(`| ${tf} | ${m} | ${s} | ${t} | ${yn} | ${pc(w)} | ${ch == null ? "-" : (100 * ch).toFixed(1)} | ${rr(boot(real.map((x) => ({ t: x.t, v: Rof(x.q) }))))} | ${rr(boot(twin.map((x) => ({ t: x.t, v: Rof(x.q) }))))} |`);
  }
}
fs.writeFileSync(DOC, out.join("\n") + "\n");
console.log(`legs ${L.length}, written ${DOC}`);
