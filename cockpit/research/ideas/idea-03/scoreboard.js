// The scoreboard of idea 3's phase 3 (docs/ideas/idea-03/rules.md, 2026-11-08 10:15): every setup played by play3.py on
// 2019 to 2026, the same measures every round, and the trader's locked winners found or not. Every setup ever played is
// on the board, so a round is read beside the baseline and the rounds before it.
//
// Run: node cockpit/research/ideas/idea-03/scoreboard.js
//   Writes docs/ideas/idea-03/scoreboard.md.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], YEARS = ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"];
const SPAN = (Date.parse("2026-11-08") - Date.parse("2019-01-01")) / (365.25 * 86400000), MIN = 60000;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });

function accounts(trades, riskPct) {
  let eq = 0, day = null, dayLoss = 0, passed = 0, failed = 0;
  for (const t of trades) {
    const d = berlinDay(t.fillAt);
    if (d !== day) { day = d; dayLoss = 0; }
    if (dayLoss <= -1) continue;
    const r = t.R * riskPct;
    eq += r; dayLoss += Math.min(0, r);
    if (eq >= 10) { passed++; eq = 0; } else if (eq <= -6) { failed++; eq = 0; }
  }
  return { passed, failed };
}
function locked() {
  const f = path.join(__dirname, "../../../data/lab/trades.json");
  if (!fs.existsSync(f)) return [];
  const raw = JSON.parse(fs.readFileSync(f, "utf8")), all = Array.isArray(raw) ? raw : Object.values(raw.trades || raw);
  return all.filter((t) => t.locked && !t.deletedAt && t.result && t.result.exit === "target").map((t) => ({ ...t, byClaude: (t.tags || []).includes("drawn by Claude") })); // the trader drew most. On 2026-11-08 Claude drew the trader's undrawn trades that a path of the system won, tagged "drawn by Claude"
}

function board(name, trades, wins) {
  const done = trades.filter((t) => t.exit === "target" || t.exit === "stop").sort((a, b) => a.fillAt - b.fillAt);
  let run = 0, streak = 0;
  for (const t of done) { if (t.exit === "stop") { run++; streak = Math.max(streak, run); } else run = 0; }
  const held = done.map((t) => (t.exitAt - t.fillAt) / MIN);
  const found = wins.filter((w) => done.concat(trades).some((t) => t.coin === w.coin && berlinDay(t.orderAt) === berlinDay(w.entryTime) && t.side === w.side && t.fillAt != null && Math.abs(t.fillAt - w.entryTime) <= 30 * MIN));
  const years = YEARS.filter((y) => { const s = done.filter((t) => t.year === y); return s.length && mean(s.map((t) => t.R)) > 0; }).length;
  return {
    name, n: done.length, perYear: done.length / SPAN, winRate: mean(done.map((t) => (t.exit === "target" ? 1 : 0))), R: mean(done.map((t) => t.R)),
    targetR: median(done.map((t) => t.targetR)), acc1: accounts(done, 1), acc05: accounts(done, 0.5), streak,
    fast5: done.filter((t) => t.exitAt - t.fillAt <= 5 * MIN).length / done.length, fast15: done.filter((t) => t.exitAt - t.fillAt <= 15 * MIN).length / done.length,
    alertToFill: median(done.map((t) => (t.fillAt - t.alertAt) / MIN)), held: median(held), years, found: found.filter((w) => !w.byClaude).length, of: wins.filter((w) => !w.byClaude).length, foundC: found.filter((w) => w.byClaude).length, ofC: wins.filter((w) => w.byClaude).length,
  };
}

function main() {
  const wins = locked(), bySetup = new Map();
  for (const s of SETS) {
    const dir = C.dataRoot(s);
    for (const f of fs.readdirSync(dir).filter((x) => /^play3-.+\.jsonl$/.test(x))) {
      const name = f.slice(6, -6);
      const rows = fs.readFileSync(path.join(dir, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((t) => YEARS.includes(t.year));
      bySetup.set(name, (bySetup.get(name) || []).concat(rows));
    }
  }
  const rows = Array.from(bySetup.entries()).map(([n, t]) => board(n, t, wins));
  const pc = (x) => (x == null ? "" : `${Math.round(x * 1000) / 10}`), r3 = (x) => (x == null ? "" : `${Math.round(x * 1000) / 1000}`);
  const L = ["# Idea 3, phase 3: the scoreboard", "", `Written by \`node cockpit/research/ideas/idea-03/scoreboard.js\` on the trades of \`play3.py\` (play_strict), 2019 to 7 November 2026. Accounts in real order: the day stops after a 1 percent loss, +10 percent passes, -6 percent fails. Locked: the trader's ${wins.length} locked winners on the Reviews page found by the setup (same coin, day and side, filled within 30 minutes of the trader's entry). The rules are in \`rules.md\` 2026-11-08 10:15.`, ""];
  L.push("| Setup | Trades | A year | Win rate | Median target | R a trade | Accounts at 1 percent | Accounts at 0.5 percent | Longest losing streak | Closed within 5 min | Within 15 min | Alert to fill (min) | In the trade (min) | Years above 0R | Locked trades found |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const b of rows) L.push(`| ${b.name} | ${b.n} | ${Math.round(b.perYear)} | ${pc(b.winRate)} | ${r3(b.targetR)}R | ${r3(b.R)} | ${b.acc1.passed} passed, ${b.acc1.failed} failed | ${b.acc05.passed} passed, ${b.acc05.failed} failed | ${b.streak} | ${pc(b.fast5)} | ${pc(b.fast15)} | ${Math.round(b.alertToFill)} | ${Math.round(b.held)} | ${b.years} of 8 | ${b.found} of ${b.of}, Claude${String.fromCharCode(39)}s ${b.foundC} of ${b.ofC} |`);
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-03/scoreboard.md"), L.join("\n") + "\n");
  for (const b of rows) console.log(`${b.name}: ${b.n} trades (${Math.round(b.perYear)}/y), win ${pc(b.winRate)}, R ${r3(b.R)}, 1%: ${b.acc1.passed}/${b.acc1.failed}, 0.5%: ${b.acc05.passed}/${b.acc05.failed}, streak ${b.streak}, fast5 ${pc(b.fast5)} fast15 ${pc(b.fast15)}, alert-fill ${Math.round(b.alertToFill)}m, held ${Math.round(b.held)}m, years ${b.years}/8, locked ${b.found}/${b.of}, Claude${String.fromCharCode(39)}s ${b.foundC}/${b.ofC}`);
}

if (require.main === module) main();
