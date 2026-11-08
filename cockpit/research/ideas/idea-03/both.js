// The two sides of idea 3 as one account in real order, on play_strict 2019 to 2026 (phase 2 report). Run: node cockpit/research/ideas/idea-03/both.js "$PWD"
const fs = require("fs"), path = require("path");
const root = process.argv[2];
const C = require(path.join(root, "cockpit/research/ideas/idea-03/common.js"));
const read = (g, F) => { const out = []; for (const s of ["unseen", "learning", "sealed"]) { const f = path.join(C.dataRoot(s), `judge-${g}-trades.jsonl`); for (const l of fs.readFileSync(f, "utf8").split("\n")) if (l.trim()) { const t = JSON.parse(l); if ((t.exit === "target" || t.exit === "stop") && t.finalists.includes(F)) out.push(t); } } return out; };
const bd = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
function acc(seq) { let eq = 0, day = null, dl = 0, p = 0, f = 0, n = 0; const tp = []; for (const t of seq) { const d = bd(t.closeAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; eq += t.R; dl += Math.min(0, t.R); n++; if (eq >= 10) { p++; tp.push(n); eq = 0; n = 0; } else if (eq <= -6) { f++; eq = 0; n = 0; } } return `${p} passed, ${f} failed, ${tp.length ? Math.round(tp.reduce((a, b) => a + b) / tp.length) : "-"} trades to a pass`; }
for (const [name, parts] of [["G1 alone", [["G", "G1"]]], ["C1 alone", [["C", "C1"]]], ["G1 and C1", [["G", "G1"], ["C", "C1"]]], ["H1 and C1", [["H", "H1"], ["C", "C1"]]], ["G4 and C1", [["G", "G4"], ["C", "C1"]]]]) {
  const all = parts.flatMap(([g, F]) => read(g, F)).sort((a, b) => a.closeAt - b.closeAt);
  const w = all.filter((t) => t.exit === "target").length, R = all.reduce((s, t) => s + t.R, 0) / all.length;
  console.log(`${name}: ${all.length} trades (${(all.length / 7.85).toFixed(0)} a year), ${(100 * w / all.length).toFixed(1)} percent won, ${R.toFixed(3)}R a trade, ${acc(all)}`);
}
