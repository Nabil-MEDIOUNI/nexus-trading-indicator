#!/usr/bin/env node
// Audits every setup the engine finds on the cached Binance history against the written rules (docs/trading-rules.md, CLAUDE.md).
//   node scanner/tools/audit_rules.js [--days 700] [--coins BTC,ETH]
// It runs the same backtest as backtest2.js, keeps every setup, and checks each one. Exit code 1 when a rule is broken.
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const E = require("../engine.js");
const O = require("../outcome.js");
const { flag, run } = require("./cli.js");

const TF_MS = { m5: 300000, m15: 900000 };
const KILLZONES = new Set(["London", "NYAM", "NYPM"]);
const RULES = {
  "the killzone is London, NY AM or NY PM": (t) => KILLZONES.has(t.sess),
  "the confirmation candle opens inside its killzone": (t) => E.sessionOf(t.entryTime) === t.sess,
  "the entry is at or before the end of the killzone (the close of the confirmation candle)": (t) => E.sessionOf(t.entryTime + TF_MS[t.execTf] - 1) === t.sess,
  "the reward to risk is at least 1.5R": (t) => t.rewardR >= 1.5 - 1e-6,
  "the stop and the target are on the correct sides of the entry": (t) => (t.dir === 1 ? t.stop < t.entry && t.entry < t.target : t.target < t.entry && t.entry < t.stop),
  "the target is at the planned reward": (t) => Math.abs(Math.abs(t.target - t.entry) / Math.abs(t.entry - t.stop) - t.rewardR) < 1e-3,
  "the round trip fee costs at most 0.15R": (t) => t.feeR <= 0.15 + 1e-9,
  "the stop is at least 0.15 percent away": (t) => t.riskPct >= 0.0015 - 1e-9,
  "the grade is A or A+": (t) => t.grade === "A" || t.grade === "A+",
  "no result after 16:00 New York (no overnight)": (t) => t.outcome === "open" || t.resolvedTime == null || t.resolvedTime < O.dayEndUtc(t.entryTime),
  "the entry is before 16:00 New York": (t) => t.entryTime + TF_MS[t.execTf] <= O.dayEndUtc(t.entryTime),
};

function main() {
  const argv = process.argv.slice(2);
  const days = flag(argv, "days", 700, { type: "int", min: 30, max: 2000 });
  const coins = flag(argv, "coins", E.WATCHLIST, { type: "list", allowed: E.WATCHLIST });
  const dump = path.join(os.tmpdir(), `nexus-audit-${process.pid}.json`);
  const r = spawnSync(process.execPath, [path.join(__dirname, "backtest2.js"), "--days", String(days), "--coins", coins.join(","), "--dump", dump], { encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error("the backtest failed: " + (r.stderr || r.stdout).slice(0, 300));
  const setups = JSON.parse(fs.readFileSync(dump, "utf8"));
  fs.unlinkSync(dump);

  let broken = 0;
  console.log(`${setups.length} setups, ${coins.length} coins, ${days} days\n`);
  for (const [name, ok] of Object.entries(RULES)) {
    const bad = setups.filter((t) => !ok(t));
    console.log(`${bad.length ? "FAIL" : "ok  "} ${name}${bad.length ? `: ${bad.length} setups, for example ${bad.slice(0, 2).map((t) => t.coin + " " + t.key).join(" | ")}` : ""}`);
    if (bad.length) broken++;
  }
  // one trade per killzone per direction per coin: the priority rule keeps only the first style
  const seen = new Map();
  for (const t of setups) { const k = [t.coin, t.groupKey || t.key.split("|").slice(0, 2).join("|"), t.dir].join("|"); seen.set(k, (seen.get(k) || 0) + 1); }
  const dupes = [...seen].filter(([, n]) => n > 1);
  console.log(`${dupes.length ? "FAIL" : "ok  "} one trade per coin, killzone and direction${dupes.length ? `: ${dupes.length} groups, for example ${dupes[0][0]}` : ""}`);
  if (dupes.length) broken++;
  const keys = new Set(setups.map((t) => t.coin + "|" + t.key));
  console.log(`${keys.size === setups.length ? "ok  " : "FAIL"} every trade has its own key (${keys.size} keys for ${setups.length} setups)`);
  if (keys.size !== setups.length) broken++;
  // several trades on one coin in a day must not block each other
  const perDay = new Map();
  for (const t of setups) { const k = t.coin + "|" + String(t.key).split("|")[0]; perDay.set(k, (perDay.get(k) || 0) + 1); }
  console.log(`info ${[...perDay.values()].filter((n) => n > 1).length} coin-days had two or more trades, the most on one coin in a day was ${Math.max(...perDay.values())}`);
  console.log(broken ? `\n${broken} rules broken.` : "\nEvery setup follows every rule.");
  process.exitCode = broken ? 1 : 0;
}

if (require.main === module) run(main, { name: "audit_rules" });
module.exports = { RULES };
