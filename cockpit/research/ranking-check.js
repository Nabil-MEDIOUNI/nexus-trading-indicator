#!/usr/bin/env node
// Does the ranking work on trades it never saw? Builds the ranking model (engine/ranking.js) from the older part of a backtest
// dump only, then scores every trade of the newer part and shows how each trust tier and each fifth of the score really did.
//   node cockpit/tools/backtest.js --days 700 --dump trades.json
//   node cockpit/research/ranking-check.js trades.json [--split 0.7] [--holdout older.json]
// --holdout: a second dump (an earlier period) scored by the model built on the first one, for a third look.
const fs = require("fs");
const R = require("../engine/ranking.js");
const { flag, run } = require("../tools/cli-flags.js");

const f3 = (x) => (x >= 0 ? "+" : "") + x.toFixed(3);
const stats = (l) => { const n = l.length, m = n ? l.reduce((a, t) => a + t.rMultiple, 0) / n : 0; const se = n > 1 ? Math.sqrt(l.reduce((a, t) => a + (t.rMultiple - m) ** 2, 0) / (n - 1) / n) : 0; return { n, m, se }; };
const line = (label, l, days) => { const s = stats(l); return `| ${label} | ${s.n} | ${f3(s.m)} | ${s.se.toFixed(3)} | ${days ? (s.n / days).toFixed(2) : "-"} |`; };

function report(title, model, trades) {
  const days = trades.length ? (Math.max(...trades.map((t) => t.time)) - Math.min(...trades.map((t) => t.time))) / 86400000 : 0;
  const scored = trades.map((t) => Object.assign(t, { score: R.expectedR(model, t).expR }));
  const L = [`## ${title}`, "", `${trades.length} trades over about ${Math.round(days)} days.`, "", "| Group | Trades | Net R per trade | Standard error | Trades per day (15 coins) |", "|---|---|---|---|---|"];
  L.push(line("every trade", scored, days));
  for (const tier of ["take", "maybe", "skip"]) L.push(line(`trust: ${tier}`, scored.filter((t) => R.trustOf(t.score) === tier), days));
  const s = scored.slice().sort((a, b) => b.score - a.score), k = Math.ceil(s.length / 5);
  for (let i = 0; i < 5; i++) L.push(line(`score fifth ${i + 1} (${i === 0 ? "best" : i === 4 ? "worst" : "middle"})`, s.slice(i * k, (i + 1) * k), days));
  return L.concat("");
}

function main() {
  const argv = process.argv.slice(2);
  const file = argv.find((a) => !a.startsWith("--") && fs.existsSync(a));
  if (!file) throw new Error("give a backtest dump (node cockpit/tools/backtest.js --days 700 --dump trades.json)");
  const split = flag(argv, "split", 0.7, { type: "float", min: 0.3, max: 0.9 });
  const trades = JSON.parse(fs.readFileSync(file, "utf8")).filter((t) => t.outcome === "win" || t.outcome === "loss");
  const t0 = Math.min(...trades.map((t) => t.time)), t1 = Math.max(...trades.map((t) => t.time)), cut = t0 + (t1 - t0) * split;
  const older = trades.filter((t) => t.time < cut), newer = trades.filter((t) => t.time >= cut);
  const model = older.reduce((m, t) => R.addTrade(m, t), R.emptyModel());
  const L = ["# Ranking check", "", `The model is built from the older ${Math.round(split * 100)} percent only (${older.length} trades). Take means an expected R of at least +${R.TAKE_R}R.`, ""];
  L.push(...report("Older part (the trades the model learned from)", model, older));
  L.push(...report("Newer part (never seen by the model)", model, newer));
  const hold = flag(argv, "holdout", "");
  if (hold) {
    const full = trades.reduce((m, t) => R.addTrade(m, t), R.emptyModel());
    const other = JSON.parse(fs.readFileSync(hold, "utf8")).filter((t) => (t.outcome === "win" || t.outcome === "loss") && t.time < t0);
    L.push(...report("Holdout: the history before the first dump (never seen)", full, other));
  }
  console.log(L.join("\n"));
}

if (require.main === module) run(main, { name: "ranking_check" });
