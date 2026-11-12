// The profile of phase 5's discovery (docs/ideas/idea-01/prompt.md section 10): every touch of discover.jsonl sorted by what came
// first after it (half an Asia range back, half an Asia range further, neither by London's close + 3 hours), then for
// every fact at the touch, how the kinds of day share out in each of its buckets, how many years the bucket leans the
// same way, and the geometry of the days that turned. The losers of the phase setups sorted by the kind of day.
// Observations only: no rule is chosen.
//
// Run: node cockpit/research/ideas/idea-01/profile.js
//   Writes docs/ideas/idea-01/discovery.md.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], YEARS = ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const KIND = { "half an Asia range back first": "reversal", "half an Asia range further first": "continuation" };
const kindOf = (x) => KIND[x.happened.half] || "chop";
const pc = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
const q = (a, p) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); return s.length ? s[Math.floor(p * (s.length - 1))] : null; };

// every fact flattened, numbers cut into buckets
function bucket(k, v) {
  if (v == null) return null;
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v !== "number") return String(v);
  if (/rsi/.test(k)) return v < 30 ? "under 30" : v < 40 ? "30 to 40" : v < 50 ? "40 to 50" : v < 60 ? "50 to 60" : v < 70 ? "60 to 70" : "70 or more";
  if (/Pos/.test(k)) return v < 0.33 ? "low third" : v < 0.67 ? "middle third" : "high third";
  if (/coins/.test(k)) return v === 0 ? "0" : v <= 3 ? "1 to 3" : "4 or more";
  if (/minutesIn/.test(k)) return v <= 60 ? "first hour" : v <= 120 ? "second hour" : "third hour";
  if (/liq|Atr/.test(k)) return v < 0 ? "behind" : v < 1 ? "under 1 ATR" : v < 3 ? "1 to 3 ATR" : "3 ATR or more";
  return v < 0.75 ? "under 0.75" : v < 1.25 ? "0.75 to 1.25" : v < 2 ? "1.25 to 2" : "2 or more";
}
function flat(x) {
  const o = { "touch: minutes into London": x.minutesIn };
  for (const [k, v] of Object.entries(x.day1)) o[`the day before and the night: ${k}`] = v;
  for (const [k, v] of Object.entries(x.london)) o[`London: ${k}`] = v;
  for (const [tf, f] of Object.entries(x.nexus)) if (f) for (const [k, v] of Object.entries(f)) if (k !== "gaps") o[`Nexus ${tf}: ${k}`] = v;
  for (const [tf, f] of Object.entries(x.ob || {})) if (f) for (const [k, v] of Object.entries(f)) o[`Order block ${tf}: ${k}`] = v;
  return o;
}

function main() {
  const all = [];
  for (const s of SETS) all.push(...lines(path.join(C.dataRoot(s), "discover.jsonl")));
  const n = all.length, base = { reversal: 0, continuation: 0, chop: 0 };
  for (const x of all) { x.kind = kindOf(x); base[x.kind]++; x.f = flat(x); }
  const L = ["# Idea 1, phase 5: what every touch did", "", `Written by \`node cockpit/research/ideas/idea-01/profile.js\` on \`discover.jsonl\` (${n} London touches of an untouched Asia level, 2019 to 7 November 2026, every coin). Observations, no rule chosen. A day's kind is what came first after the touch, by London's close + 3 hours: **reversal** (half an Asia range back through the level), **continuation** (half an Asia range further the push's way), **chop** (neither). Distances in 15m ATR (the average 15m candle range).`, ""];
  L.push("## 1. The kinds of day", "", "| Kind | Touches | Share |", "|---|---|---|");
  for (const [k, v] of Object.entries(base)) L.push(`| ${k} | ${v} | ${pc(v, n)} |`);
  L.push("", "| Year | Touches | Reversal | Continuation | Chop |", "|---|---|---|---|---|");
  for (const y of YEARS) { const s = all.filter((x) => x.year === y); L.push(`| ${y} | ${s.length} | ${pc(s.filter((x) => x.kind === "reversal").length, s.length)} | ${pc(s.filter((x) => x.kind === "continuation").length, s.length)} | ${pc(s.filter((x) => x.kind === "chop").length, s.length)} |`); }
  // 2. the geometry of the reversal and continuation days
  const rev = all.filter((x) => x.kind === "reversal"), con = all.filter((x) => x.kind === "continuation");
  L.push("", "## 2. How the days moved", "", "| Measure | Reversal days | Continuation days |", "|---|---|---|");
  const row = (name, f) => L.push(`| ${name} | ${[rev, con].map((s) => { const v = s.map(f); return `median ${q(v, 0.5)}, 25th ${q(v, 0.25)}, 75th ${q(v, 0.75)}`; }).join(" | ")} |`);
  row("minutes from the touch to half an Asia range", (x) => x.happened.halfMin);
  row("the push beyond the level, in ATR (the sweep, on reversal days)", (x) => x.happened.pushMaxAtr15);
  row("the move back through the level, in ATR", (x) => x.happened.revMaxAtr15);
  row("an Asia range in ATR", (x) => x.units.asiaInAtr15);
  row("minutes to the first 5m change of character against the push", (x) => (x.happened.trig5 ? x.happened.trig5.min : null));
  row("the heat beyond the sweep extreme after the 5m change of character, in ATR", (x) => x.happened.heatAfter5mTrigAtr15);
  L.push("", "Which trigger formed, by kind of day:", "", "| Kind | A 5m change of character against the push | A 15m one | A 5m break with the push |", "|---|---|---|---|");
  for (const [k, s] of [["reversal", rev], ["continuation", con], ["chop", all.filter((x) => x.kind === "chop")]]) L.push(`| ${k} | ${pc(s.filter((x) => x.happened.trig5).length, s.length)} | ${pc(s.filter((x) => x.happened.trig15).length, s.length)} | ${pc(s.filter((x) => x.happened.break).length, s.length)} |`);
  // the level reached first in each way
  const firstLevel = (s, way) => { const c = {}; for (const x of s) { const r = x.happened.reached.find((l) => l.way === way); const k = r ? r.name : "none"; c[k] = (c[k] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${pc(v, s.length)}`).join(", "); };
  L.push("", `The first level reached on the reversal days, the reversal's way: ${firstLevel(rev, "reversal")}.`, `The first level reached on the continuation days, the push's way: ${firstLevel(con, "push")}.`);
  // 3. every fact by kind of day
  const keys = Array.from(new Set(all.flatMap((x) => Object.keys(x.f)))), rows = [];
  for (const k of keys) {
    const groups = new Map();
    for (const x of all) { const b = bucket(k, x.f[k]); if (b == null) continue; (groups.get(b) || groups.set(b, []).get(b)).push(x); }
    for (const [b, s] of groups) {
      if (s.length < 150) continue;
      const r = s.filter((x) => x.kind === "reversal").length / s.length, c = s.filter((x) => x.kind === "continuation").length / s.length;
      const yearsRev = YEARS.filter((y) => { const ys = s.filter((x) => x.year === y), all_y = all.filter((x) => x.year === y); return ys.length >= 10 && ys.filter((x) => x.kind === "reversal").length / ys.length > all_y.filter((x) => x.kind === "reversal").length / all_y.length; }).length;
      rows.push({ k, b, n: s.length, r, c, ch: 1 - r - c, tiltR: r - base.reversal / n, tiltC: c - base.continuation / n, yearsRev });
    }
  }
  const tbl = (title, list) => { L.push("", `## ${title}`, "", "| Fact | Bucket | Touches | Reversal | Continuation | Chop | Years leaning to reversal |", "|---|---|---|---|---|---|---|"); for (const r of list) L.push(`| ${r.k} | ${r.b} | ${r.n} | ${pc(r.r, 1)} | ${pc(r.c, 1)} | ${pc(r.ch, 1)} | ${r.yearsRev} of 8 |`); };
  tbl("3. The facts most tilted to reversal", rows.slice().sort((a, b) => b.tiltR - a.tiltR).slice(0, 25));
  tbl("4. The facts most tilted to continuation", rows.slice().sort((a, b) => b.tiltC - a.tiltC).slice(0, 25));
  tbl("5. The facts most tilted to chop", rows.slice().sort((a, b) => b.ch - a.ch).slice(0, 15));
  // 6. the losers of the setups by kind of day
  L.push("", "## 6. The trades of the setups by the kind of day they fell on", "", "| Setup | Kind of day | Trades | Won |", "|---|---|---|---|");
  const byKey = new Map(all.map((x) => [`${x.coin}|${x.day}`, x]));
  for (const setup of ["B0", "G1", "C5", "B0RD"]) {
    const tr = []; for (const s of SETS) for (const t of lines(path.join(C.dataRoot(s), `play3-${setup}.jsonl`))) if (t.exit === "target" || t.exit === "stop") tr.push(t);
    for (const kind of ["reversal", "continuation", "chop"]) { const s = tr.filter((t) => { const x = byKey.get(`${t.coin}|${t.day}`); return x && x.kind === kind; }); if (s.length) L.push(`| ${setup} | ${kind} | ${s.length} | ${pc(s.filter((t) => t.exit === "target").length, s.length)} |`); }
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/discovery.md"), L.join("\n") + "\n");
  console.log(`${n} touches: ${JSON.stringify(base)}`);
}

if (require.main === module) main();
