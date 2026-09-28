#!/usr/bin/env node
// The math of prop evaluations (engine/prop-math.js), read on your own numbers or a real backtest dump.
//   node cockpit/tools/prop-math.js --target 6 --drawdown 4 [--drawdown-type trailing] [--daily 1] [--risk 0.33]
//   node cockpit/tools/prop-math.js --target 6 --drawdown 4 --win-rate 0.35 --avg-win 2.5 --avg-loss 1   (a synthetic edge)
//   node cockpit/tools/prop-math.js --target 6 --drawdown 4 --dump cockpit/data/backtest-dump.json        (a real backtest's trades)
// --target and --drawdown (percent of the account) are required: this project has not confirmed Kraken's published evaluation
// numbers (CLAUDE.md, "Open items"), so nothing here guesses them. --risk defaults to 0.33 (the killzone system's per-trade
// risk), --daily to 1 and --drawdown-type to static, all confirmed in CLAUDE.md and docs/trading-rules.md.
const fs = require("fs");
const path = require("path");
const { flag, run } = require("./cli-flags.js");
const M = require("../engine/prop-math.js");

function loadJournalSample(file) {
  const entries = JSON.parse(fs.readFileSync(file, "utf8"));
  const closed = (Array.isArray(entries) ? entries : Object.values(entries)).filter((e) => e && e.status === "closed" && Number.isFinite(e.rMultiple) && !e.blockedBy);
  return closed.map((e) => e.rMultiple);
}
function loadDumpSample(file) {
  const trades = JSON.parse(fs.readFileSync(file, "utf8"));
  return trades.filter((t) => (t.outcome === "win" || t.outcome === "loss") && Number.isFinite(t.rMultiple)).map((t) => t.rMultiple);
}
const pct = (x) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;

run(async () => {
  const argv = process.argv.slice(2);
  const targetPct = flag(argv, "target", null, { type: "number" });
  const maxDrawdownPct = flag(argv, "drawdown", null, { type: "number" });
  if (targetPct === null || maxDrawdownPct === null) throw new Error("--target and --drawdown are required (percent of the account). This project has not confirmed Kraken's published evaluation numbers, so nothing here guesses them.");
  const drawdownType = flag(argv, "drawdown-type", "static", { type: "string" });
  if (!["static", "trailing"].includes(drawdownType)) throw new Error('--drawdown-type must be "static" or "trailing"');
  const dailyLossPct = flag(argv, "daily", M.KRAKEN_DEFAULTS.dailyLossPct, { type: "number" });
  const riskPct = flag(argv, "risk", 0.33, { type: "number" });
  const runs = flag(argv, "runs", 4000, { type: "int", min: 100, max: 200000 });
  const seed = flag(argv, "seed", 1, { type: "int" });
  const dumpFile = flag(argv, "dump", "");
  const journalFile = flag(argv, "journal", "");
  const winRate = flag(argv, "win-rate", null, { type: "number" });
  const avgWin = flag(argv, "avg-win", null, { type: "number" });
  const avgLoss = flag(argv, "avg-loss", null, { type: "number" });

  let sample = null, model = null, source = "";
  if (dumpFile) { sample = loadDumpSample(path.resolve(dumpFile)); source = `${sample.length} trades from ${dumpFile}`; }
  else if (journalFile || (!winRate && fs.existsSync(path.join(__dirname, "..", "data", "journal.json")))) {
    const f = journalFile ? path.resolve(journalFile) : path.join(__dirname, "..", "data", "journal.json");
    sample = loadJournalSample(f); source = `${sample.length} closed journal trades from ${f}`;
  } else if (winRate !== null) {
    if (avgWin === null || avgLoss === null) throw new Error("--win-rate needs --avg-win and --avg-loss too");
    model = { winRate, avgWinR: avgWin, avgLossR: avgLoss, n: flag(argv, "n", 300, { type: "int", min: 30 }) };
    source = `a synthetic edge: ${(winRate * 100).toFixed(0)}% win rate, ${avgWin}R average win, ${avgLoss}R average loss`;
  } else throw new Error("Give --win-rate/--avg-win/--avg-loss, --dump <file>, or have a real cockpit/data/journal.json to read.");

  if (sample && !sample.length) throw new Error(`${source} has no closed trades yet. Give --win-rate, --avg-win and --avg-loss for a synthetic edge instead, or --dump a backtest file.`);
  if (sample && sample.length < 20) console.error(`Only ${sample.length} closed trades: the pass rate below is a rough read, not a settled answer. Judge a pattern on at least 20 to 30 trades (CLAUDE.md).`);

  const exp = model ? M.expectancyR(model) : sample.reduce((a, x) => a + x, 0) / sample.length;
  const rules = { targetPct, maxDrawdownPct, drawdownType, dailyLossPct, riskPct };
  const res = M.simulate(Object.assign({ rules, runs, seed, order: sample ? "bootstrap" : "shuffle" }, sample ? { sample } : { model }));

  console.log(`Source: ${source}`);
  console.log(`Expectancy: ${exp >= 0 ? "+" : ""}${exp.toFixed(3)}R a trade${model ? ` (break-even win rate at this reward:risk: ${(M.breakEvenWinRate(avgWin / avgLoss) * 100).toFixed(1)}%)` : ""}`);
  console.log(`Account: ${riskPct}% risk a trade, ${dailyLossPct}% daily loss cap, ${targetPct}% target, ${maxDrawdownPct}% ${drawdownType} max drawdown`);
  console.log(`${runs} simulated attempts (${sample ? "bootstrapped from your own trades" : "drawn from the synthetic edge"}, seed ${seed}):`);
  console.log(`  pass  ${pct(res.passRate)}   median ${res.medianTradesToPass ?? "-"} trades, ${res.medianDaysToPass ?? "-"} days`);
  console.log(`  fail  ${pct(res.failRate)}   median ${res.medianTradesToFail ?? "-"} trades, ${res.medianDaysToFail ?? "-"} days`);
  if (res.undecidedRate > 0.01) console.log(`  neither in ${pct(res.undecidedRate)}: the sample ran out before either boundary. Add more trades or more simulated attempts.`);
  console.log("\nSame trades, different order, can pass or fail (the video this is built on): this is the chance across every order your real trades could have come in, not a guarantee about the one order you actually get.");
}, { name: "prop-math" });
