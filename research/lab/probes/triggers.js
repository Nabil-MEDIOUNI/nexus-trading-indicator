// The looking session, line 5 (the trader's word of 18 December 2026): his triggers. For each tool of the playground, read
// from the 5m close that showed it, after the alert and before 15:30: which came first from there, a quarter of the Asia range
// on beyond the line or a quarter back inside, by 15:30 and by 23:59. Beside it, every case of the setup at the same minute
// after its alert, fired or not (does the trigger add anything to the time alone?). The playground's own counting, the seven
// markets, the facts half only. A look: no try is named and no rule changes.
//
//   node research/lab/probes/triggers.js <setup>
"use strict";

const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const PG = require(path.join(ROOT, "cockpit/web/lab-playground.js"));
const { DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));

const setup = process.argv[2] || "london";
const cases = JSON.parse(fs.readFileSync(path.join(DATA_HOME, "lab", "playground", `${setup}.json`), "utf8")).cases;
for (const c of cases) { c.day = c.date; c.recent = c.date >= "2021-11-01"; }
const pct = (x) => (Number.isFinite(x) ? Math.round(x * 100) : "-");

// the path from the alert: step j is the close at start + j x 5m, step 0 the price at the alert
const pathOf = (c) => { const p = PG.dayPath(c); return p && c.ref != null ? [c.ref, ...p] : null; };
const nyStep = (c) => Math.floor(c.ny / 5);
const raceAt = (c, k) => { const p = pathOf(c); if (!p || k >= p.length - 1 || p[k] == null) return null; return { day: c.day, recent: c.recent, ny: k < nyStep(c) ? PG.raceOn(p, k, nyStep(c)) : null, end: PG.raceOn(p, k, p.length - 1) }; };
// how far each way from step k to 15:30, in Asia ranges
const reachAt = (c, k) => { const p = pathOf(c), to = Math.min(p.length - 1, nyStep(c)); let hi = p[k], lo = p[k]; for (let j = k + 1; j <= to; j++) if (p[j] != null) { hi = Math.max(hi, p[j]); lo = Math.min(lo, p[j]); } return { on: (hi - p[k]) / 100, back: (p[k] - lo) / 100 }; };

const baseCache = new Map();
function baseAt(k) {
  if (!baseCache.has(k)) baseCache.set(k, cases.map((c) => raceAt(c, k)).filter(Boolean));
  return baseCache.get(k);
}

console.log(`${setup}: ${cases.length} cases on ${PG.daysOf(cases)} dates, the seven markets, facts half. Read from the 5m close that showed the tool.`);
for (const [key, name] of PG.TOOLS) {
  const fired = cases.filter((c) => c.events && c.events[key] != null && c.events[key] < c.ny);
  const own = [], base = [], reach = [], mins = [];
  for (const c of fired) {
    const k = Math.round(c.events[key] / 5), r = raceAt(c, k);
    if (!r || r.ny == null) continue;
    own.push(r); mins.push(c.events[key]); reach.push(reachAt(c, k));
    base.push(...baseAt(k)); // every case at the same minute after its alert, weighed by how often the tool fired there
  }
  const days = PG.daysOf(own);
  console.log(`\n${name}: fired by 15:30 on ${fired.length} of ${cases.length} cases, half of them within ${PG.quantile(mins, 0.5)} minutes of the alert`);
  if (own.length < PG.MIN_CASES || days < PG.MIN_DAYS) { console.log(`  ${own.length} cases on ${days} dates, too few to read`); continue; }
  for (const h of ["ny", "end"]) {
    const s = PG.shares(own, h);
    const back = (xs) => { const b = xs.filter((x) => x[h] === "back").length, o = xs.filter((x) => x[h] === "on").length; return b + o ? b / (b + o) : NaN; };
    const lb = PG.luck(own, back, { seed: 7 });
    console.log(`  by ${h === "ny" ? "15:30" : "23:59"}: came back inside first ${pct(back(own))} in 100 (luck ${pct(lb.low)} to ${pct(lb.high)}), went on ${pct(1 - back(own))}, neither ${pct(s.neither / s.cases)}. Every case at the same minute: back first ${pct(back(base))}`);
  }
  const q = (a, x) => PG.quantile(a, x).toFixed(2);
  console.log(`  by 15:30, from the trigger: back inside, half ${q(reach.map((r) => r.back), 0.5)}, 9 in 10 within ${q(reach.map((r) => r.back), 0.9)}. Beyond, half ${q(reach.map((r) => r.on), 0.5)}, 9 in 10 within ${q(reach.map((r) => r.on), 0.9)} (Asia ranges)`);
  console.log(`  ${own.length} cases on ${days} dates`);
  // the plan's checkpoint: does it hold in each of the four recent years (November to October), beside the same minute
  const years = [["2021-11", "2022-11"], ["2022-11", "2023-11"], ["2023-11", "2024-11"], ["2024-11", "2025-11"]];
  const yr = years.map(([a, b]) => {
    const o = [], bs = [];
    for (const c of fired) { if (c.date < a || c.date >= b) continue; const k = Math.round(c.events[key] / 5), r = raceAt(c, k); if (!r || r.ny == null) continue; o.push(r); bs.push(...baseAt(k).filter((x) => x.day >= a && x.day < b)); }
    const back = (xs) => { const bb = xs.filter((x) => x.ny === "back").length, oo = xs.filter((x) => x.ny === "on").length; return bb + oo ? bb / (bb + oo) : NaN; };
    return `${a.slice(0, 4)}-${b.slice(2, 4)}: ${pct(back(o))} of ${o.length} (same minute ${pct(back(bs))})`;
  });
  console.log(`  back first by 15:30, by recent year: ${yr.join(", ")}`);
}
