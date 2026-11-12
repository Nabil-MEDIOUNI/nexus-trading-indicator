// The event table of idea 1 (docs/ideas/idea-01/rules.md, 2026-11-07 18:00, step 1): the earlier study's event, line for line, written
// into idea 1's sets and data folder. The event code is the earlier study's (`idea-01/event/events.js` lines, `lib/levels.js`, `lib/find.js`):
// nothing of the reading changed. Only the sets, the folder and the sealed set are idea 1's. The 30 lines of the earlier study's run
// are repeated here because the earlier study's run is bound to the earlier study's fingerprinted sets.
//
// Run: node cockpit/research/ideas/idea-01/events.js <learning|sealed|check> [--coins A,B]
//   Writes %LOCALAPPDATA%/nexus-trading-indicator/idea-01/<set>/days-<coin>.jsonl, cores.json, silences.json, summary.json.
//   The sealed set is written with a SEALED file beside it and is not read before step 7.
"use strict";
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const M = require("../../../engine/market.js");
const SIL = require("../../../engine/silences.js");
const E = require("../lib/levels.js");
const F = require("../lib/find.js");
const E2 = require("./event/events.js");
const C2 = require("./event/common.js");
const C = require("./common.js");

const DAY = 86400000;

function run(set, coinList, log = console.log) {
  const { from: fromDay, to: toDay } = C.SETS[set];
  const root = C.dataRoot(set), from = Date.parse(fromDay + "T00:00:00Z"), to = Date.parse(toDay + "T00:00:00Z");
  fs.mkdirSync(root, { recursive: true });
  if (set === "sealed") fs.writeFileSync(C.path.join(root, "SEALED"), "The sealed year of idea 1. Read once in step 7 on the rules as written (docs/ideas/idea-01/prompt.md).\n");
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const t0 = Date.now(), others = {}, refs = {};
  const summary = { idea: 1, set, from: fromDay, to: toDay, eventCode: "idea-01/event/events.js", rule: C2.TH.rule, eventFingerprint: C2.FINGERPRINT, coins: {}, startedAt: new Date().toISOString() };
  try {
    const times = (coin) => db.prepare("SELECT t FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY).map((r) => r.t);
    const silences = SIL.silencesOfBoth(times("BTC"), times("ETH"), from - 2 * DAY, to + 2 * DAY);
    summary.silences = silences.length;
    for (const coin of [...new Set([...coinList, "BTC", "ETH"])]) {
      const c = F.load(db, coin, from, to);
      if (!c.b5.length) { log(`${coin}: no candles`); continue; }
      others[coin] = E.cores(c, from, to).list;
      if (coin === "BTC" || coin === "ETH") refs[coin] = E.reference(c);
    }
    fs.writeFileSync(C.path.join(root, "cores.json"), JSON.stringify(others));
    fs.writeFileSync(C.path.join(root, "silences.json"), JSON.stringify(silences));
    for (const coin of coinList) {
      if (!others[coin]) continue;
      const t1 = Date.now(), c = F.load(db, coin, from, to), ctx = E.prepare(c, from, to);
      const out = E2.lines(ctx, others, refs[E.refCoinOf(coin)] || null, silences), file = C.path.join(root, `days-${coin}.jsonl`);
      fs.writeFileSync(file + ".tmp", out.map((x) => JSON.stringify(x)).join("\n") + (out.length ? "\n" : ""));
      fs.renameSync(file + ".tmp", file);
      const n = {};
      for (const x of out) { const k = x.state + (x.why ? `: ${x.why}${x.which ? " " + x.which : ""}` : ""); n[k] = (n[k] || 0) + 1; }
      summary.coins[coin] = { days: out.length, states: n, seconds: Math.round((Date.now() - t1) / 100) / 10 };
      log(`${coin}: ${out.length} days ${JSON.stringify(n)} in ${summary.coins[coin].seconds}s`);
    }
  } finally { db.close(); }
  summary.seconds = Math.round((Date.now() - t0) / 100) / 10;
  summary.commit = (() => { try { return require("child_process").execSync("git rev-parse --short HEAD", { cwd: __dirname, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { return null; } })();
  fs.writeFileSync(C.path.join(root, "summary.json"), JSON.stringify(summary, null, 1));
  return summary;
}

function main() {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const coinsArg = opt("--coins"), set = args[0];
  if (!C.SETS[set]) { console.error("usage: node cockpit/research/ideas/idea-01/events.js <learning|sealed|check> [--coins A,B]"); process.exit(2); }
  const s = run(set, coinsArg ? coinsArg.split(",") : M.WATCHLIST);
  console.log(`idea 1 ${set} ${s.from} to ${s.to}: ${s.seconds}s`);
}

if (require.main === module) main();
module.exports = { run };
