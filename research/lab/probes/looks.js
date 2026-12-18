// The looking session (the trader's word of 18 December 2026): one line at a time on the cone of a setup, on the playground's
// cases (the seven markets of the London card version 2, the facts half only). A look names no try and changes no rule.
// It reads with the playground's own counting code (cockpit/web/lab-playground.js), so the page and this agree.
//
// For each group of a split: how many cases on how many dates, which came first from the alert (a quarter of the Asia range
// on beyond the line, or back inside), at 15:30 and at 23:59, with its range of luck, beside an ordinary minute. And how far
// the middle case went each way by 15:30. A group under 100 cases on 50 dates is not read.
//
//   node research/lab/probes/looks.js <setup> <split id> [<split id> ...]     (the ids of PG.SPLITS)
"use strict";

const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const PG = require(path.join(ROOT, "cockpit/web/lab-playground.js"));
const { DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));

const [setup, ...ids] = process.argv.slice(2);
const cases = JSON.parse(fs.readFileSync(path.join(DATA_HOME, "lab", "playground", `${setup}.json`), "utf8")).cases;
for (const c of cases) { c.day = c.date; c.recent = c.date >= "2021-11-01"; } // as the server marks them (lab_playground.py)
const pct = (x) => (Number.isFinite(x) ? Math.round(x * 100) : "-");
const luckOf = (l) => (l && Number.isFinite(l.low) ? `${pct(l.low)} to ${pct(l.high)}` : "-");

function read(group, label) {
  const days = PG.daysOf(group);
  if (group.length < PG.MIN_CASES || days < PG.MIN_DAYS) return { label, cases: group.length, days, read: false };
  const { own, base } = PG.races(group, "start");
  const row = { label, cases: group.length, days, read: true };
  for (const h of ["ny", "end"]) {
    const o = PG.shares(own, h), b = PG.shares(base, h);
    row[h] = { on: PG.shareOf(own, h), luck: o.luck, neither: o.neither / o.cases, normal: PG.shareOf(base, h), normalLuck: b.luck };
  }
  // how far from the alert by 15:30, each way, in Asia ranges: the middle case and 9 in 10
  const on = [], back = [];
  for (const c of group) {
    const p = PG.dayPath(c);
    if (!p || c.ref == null) continue;
    const to = Math.min(p.length - 1, Math.floor(c.ny / 5) - 1);
    let hi = c.ref, lo = c.ref;
    for (let i = 0; i <= to; i++) if (p[i] != null) { hi = Math.max(hi, p[i]); lo = Math.min(lo, p[i]); }
    on.push((hi - c.ref) / 100); back.push((c.ref - lo) / 100);
  }
  const q = (a, x) => +PG.quantile(a, x).toFixed(2);
  row.moves = { beyond: { half: q(on, 0.5), nine: q(on, 0.9) }, back: { half: q(back, 0.5), nine: q(back, 0.9) } };
  return row;
}

const out = { setup, cases: cases.length, days: PG.daysOf(cases), looks: [] };
out.looks.push({ split: "every case", groups: [read(cases, "every case")] });
for (const id of ids) {
  const s = PG.splitOf(id);
  if (!s) throw new Error(`no split ${id}`);
  out.looks.push({ split: s.name, groups: s.groups.map(([v, label]) => read(PG.select(cases, { split: id, group: v }), label)) });
}

for (const l of out.looks) {
  console.log(`\n${l.split}`);
  for (const g of l.groups) {
    if (!g.read) { console.log(`  ${g.label}: ${g.cases} cases on ${g.days} dates, too few to read`); continue; }
    const f = (h) => `went on first ${pct(g[h].on)} in 100 (luck ${luckOf(g[h].luck)}), an ordinary minute ${pct(g[h].normal)} (luck ${luckOf(g[h].normalLuck)})`;
    console.log(`  ${g.label}: ${g.cases} cases on ${g.days} dates`);
    console.log(`    by 15:30  ${f("ny")}, neither yet ${pct(g.ny.neither)}`);
    console.log(`    by 23:59  ${f("end")}`);
    if (g.moves) console.log(`    by 15:30, furthest from the alert in Asia ranges: beyond, half ${g.moves.beyond.half}, 9 in 10 within ${g.moves.beyond.nine}. Back inside, half ${g.moves.back.half}, 9 in 10 within ${g.moves.back.nine}`);
  }
}
if (process.argv.includes("--json")) process.stdout.write(JSON.stringify(out) + "\n");
