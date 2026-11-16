// The read of the Fibonacci study (docs/concepts/fibonacci/rules.md): Q1 to Q4 by timeframe, kind and clean flag, years 1 to
// 3 and year 4 apart, against chance and the twins, with 95 percent intervals from whole UTC days resampled (2,000 draws).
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
// mean of f over items with a 95 percent interval from whole days resampled; items: [{ t, v }]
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
const decided = (q) => q && typeof q === "object";
// rules.md 12:40, Q3 try 2: a trade paying more than 10R (a stop of a tick or two) is skipped
const TOO_TIGHT = 10;
const played = (q) => decided(q) && (q.exit === "target" || q.exit === "stop") && q.rr <= TOO_TIGHT;
const twinItems = (xs, f) => xs.flatMap((l) => (l.twins || []).filter(Boolean).map((t) => f(t, l)).filter((x) => x));

const out = ["# The Fibonacci study: the read", "", `Read ${new Date().toISOString().slice(0, 10)} by \`cockpit/research/concepts/fib/read.js\` from ${L.length} legs on ${new Set(L.map((l) => l.coin)).size} markets. Each cell: the share or the R a trade, its 95 percent interval from whole days resampled, and the count. Y1 to 3 describe, Y4 checks, Y5 sealed.`, ""];
const GROUPS = [];
for (const tf of ["1h", "4h"]) for (const kind of ["internal", "swing"]) for (const [cn, cf] of [["all", () => true], ["displacement", (l) => l.disp], ["liquidity", (l) => l.liq], ["clean (both)", (l) => l.disp && l.liq]]) GROUPS.push({ name: `${tf} ${kind}, ${cn}`, f: (l) => l.tf === tf && l.kind === kind && cf(l) });
const YRS = [["Y1 to 3", (l) => l.year <= 3], ["Y4", (l) => l.year === 4]];

out.push("## Q1, the come back to the 0.5 before the origin breaks", "", "| Group | Years | Filled, percent | Twin filled |", "|---|---|---|---|");
for (const g of GROUPS) for (const [yn, yf] of YRS) {
  const xs = L.filter((l) => g.f(l) && yf(l));
  out.push(`| ${g.name} | ${yn} | ${pc(boot(xs.map((l) => ({ t: l.at, v: l.q1 === "filled" ? 1 : 0 }))))} | ${pc(boot(twinItems(xs, (t, l) => ({ t: l.at, v: t.q1 === "filled" ? 1 : 0 }))))} |`);
}
out.push("", "## Q2, from the 0.5: a new leg extreme before the origin breaks (chance 50)", "", "| Group | Years | Continued, percent | Twin continued |", "|---|---|---|---|");
for (const g of GROUPS) for (const [yn, yf] of YRS) {
  const xs = L.filter((l) => g.f(l) && yf(l));
  const one = (q2, t) => (q2 === "continued" || q2 === "failed" ? { t, v: q2 === "continued" ? 1 : 0 } : null);
  out.push(`| ${g.name} | ${yn} | ${pc(boot(xs.map((l) => one(l.q2, l.at)).filter(Boolean)))} | ${pc(boot(twinItems(xs, (t, l) => one(t.q2, l.at))))} |`);
}
out.push("", "## Q3, the 5m CHoCH entry after the fill, the target the leg's end, 1R to 10R (rules.md 12:40)", "", "| Group | Years | Entry | Win rate | Chance | R a trade | Twin R a trade |", "|---|---|---|---|---|---|---|");
for (const g of GROUPS) for (const [yn, yf] of YRS) for (const en of ["market", "comeBack"]) {
  const xs = L.filter((l) => g.f(l) && yf(l)), tr = xs.filter((l) => decided(l.q3) && played(l.q3[en]));
  const w = boot(tr.map((l) => ({ t: l.at, v: l.q3[en].exit === "target" ? 1 : 0 }))), ch = tr.length ? tr.reduce((s, l) => s + l.q3[en].chance, 0) / tr.length : null;
  const R = boot(tr.map((l) => ({ t: l.at, v: l.q3[en].exit === "target" ? l.q3[en].rr : -1 })));
  const tR = boot(twinItems(xs, (t, l) => (decided(t.q3) && played(t.q3[en]) ? { t: l.at, v: t.q3[en].exit === "target" ? t.q3[en].rr : -1 } : null)));
  out.push(`| ${g.name} | ${yn} | ${en === "market" ? "market" : "come back"} | ${pc(w)} | ${ch == null ? "-" : (100 * ch).toFixed(1)} | ${rr(R)} | ${rr(tR)} |`);
}
out.push("", "## Q4, the context at the fill (every leg of the timeframe and kind, Q2 and the come back R)", "", "| Group | Split | Value | Years | Q2 continued, percent | Q3 come back R a trade |", "|---|---|---|---|---|---|");
for (const tf of ["1h", "4h"]) for (const kind of ["internal", "swing"]) for (const [sn, sf, vals] of [["daily bias", (l) => l.ctx && l.ctx.d, ["with", "against", "mixed"]], ["4H bias", (l) => l.ctx && l.ctx.h4, ["with", "against", "mixed"]], ["EMA on the CHoCH timeframe", (l) => l.ctx && l.ctx.ema, ["with", "against", "flat"]], ["killzone of the fill", (l) => l.ctx && l.ctx.kz, ["London", "NY AM", "NY PM", "none"]]]) for (const v of vals) for (const [yn, yf] of YRS) {
  const xs = L.filter((l) => l.tf === tf && l.kind === kind && sf(l) === v && yf(l));
  const q2 = boot(xs.filter((l) => l.q2 === "continued" || l.q2 === "failed").map((l) => ({ t: l.at, v: l.q2 === "continued" ? 1 : 0 })));
  const tr = xs.filter((l) => decided(l.q3) && played(l.q3.comeBack));
  out.push(`| ${tf} ${kind} | ${sn} | ${v} | ${yn} | ${pc(q2)} | ${rr(boot(tr.map((l) => ({ t: l.at, v: l.q3.comeBack.exit === "target" ? l.q3.comeBack.rr : -1 }))))} |`);
}
fs.writeFileSync(DOC, out.join("\n") + "\n");
console.log(`legs ${L.length}, written ${DOC}`);
