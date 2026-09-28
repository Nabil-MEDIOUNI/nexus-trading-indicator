#!/usr/bin/env node
// Backtest one change to the live rule against the live rule itself, the same way the nightly correction test does: the last
// year, the year before as holdout and the last 90 days (engine/evidence.js judge). Research only: it never writes a setting.
//   node cockpit/tools/test-change.js --variant variant:stop-1h-swing     another stop or target for the same setups
//   node cockpit/tools/test-change.js --condition relax:gate-ema          an AI correction (skip:, only:, relax:, style:)
//   node cockpit/tools/test-change.js --set structStop=swing1h            any backtest.js --set text
//   [--days 365] [--holdout 365]
// Prints one JSON object on stdout. The server runs it in the background for the What if panel and the AI review
// (server/whatif.py). The live rule's own run is cached for the day in data/cache, so a second change costs one backtest.
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const S = require("../engine/detector.js");
const V = require("../engine/evidence.js");
const P = require("../engine/post-review.js");
const { flag, run } = require("./cli-flags.js");

const DAY = 86400000;
const CACHE = path.join(__dirname, "..", "data", "cache");

// A research variant as backtest.js --set text: { structStop: "swing1h" } -> "structStop=swing1h".
function setOfVariant(id) {
  const v = P.VARIANTS.find((x) => x.id === id);
  if (!v) throw new Error("unknown variant " + id);
  return Object.entries(v.opts).map(([k, x]) => `${k}=${x}`).join(",");
}
function backtest(days, hold, set) {
  const dump = path.join(os.tmpdir(), `nexus-change-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
  const r = spawnSync(process.execPath, [path.join(__dirname, "backtest.js"), "--days", String(days + hold), "--dump", dump].concat(set ? ["--set", set] : []), { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || "the backtest failed").slice(0, 300));
  const all = JSON.parse(fs.readFileSync(dump, "utf8")).filter((t) => t.outcome === "win" || t.outcome === "loss").map((t) => ({ time: t.time, rMultiple: t.rMultiple }));
  fs.unlinkSync(dump);
  return all;
}
// The live rule's trades, once a day per engine version and period.
function control(days, hold) {
  const file = path.join(CACHE, `test-change-control-${S.ENGINE_VERSION}-${days}-${hold}-${new Date().toISOString().slice(0, 10)}.json`);
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { /* not run yet today */ }
  const all = backtest(days, hold, "");
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(all));
  return all;
}
const stat = (l) => ({ n: l.length, exp: l.length ? l.reduce((a, t) => a + t.rMultiple, 0) / l.length : null, sum: l.reduce((a, t) => a + t.rMultiple, 0), winRate: l.length ? l.filter((t) => t.rMultiple > 0).length / l.length : null });
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
const round = (s) => ({ n: s.n, exp: r3(s.exp), sum: r3(s.sum), winRate: r3(s.winRate) });

// Pure: the comparison of two trade lists split at cut (the main period starts there).
function compare(c0, c1, cut) {
  const main0 = c0.filter((t) => t.time >= cut), main1 = c1.filter((t) => t.time >= cut);
  const hold0 = c0.filter((t) => t.time < cut), hold1 = c1.filter((t) => t.time < cut);
  const j = V.judge(main0, main1, { holdout: { control: hold0, candidate: hold1 }, minRecent: 5 });
  const recentCut = Date.now() - 90 * DAY, rec = (l) => round(stat(l.filter((t) => t.time >= recentCut)));
  return {
    control: round(stat(main0)), candidate: round(stat(main1)),
    holdout: { control: round(stat(hold0)), candidate: round(stat(hold1)) },
    recent: { control: rec(main0), candidate: rec(main1) },
    verdict: j.verdict, reasons: j.reasons, blocksWon: j.blocksWon || 0, blocks: V.RULES.blocks, keepShare: r3(j.keepShare),
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const days = flag(argv, "days", 365, { type: "int", min: 90, max: 1460 }), hold = flag(argv, "holdout", 365, { type: "int", min: 0, max: 1460 });
  try { S.applyApproved(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "approved-settings.json"), "utf8"))); } catch (e) { /* the detector's own defaults */ }
  const variant = flag(argv, "variant", ""), condition = flag(argv, "condition", "");
  let set = flag(argv, "set", "");
  if (variant) set = setOfVariant(variant);
  else if (condition) set = require("../research/correction-study.js").setFor(condition);
  if (!set) throw new Error("--variant, --condition or --set is required");
  const cut = Date.now() - days * DAY;
  const out = Object.assign({ variant: variant || null, condition: condition || null, set, days, holdoutDays: hold, engineVersion: S.ENGINE_VERSION, at: new Date().toISOString() },
    compare(control(days, hold), backtest(days, hold, set), cut));
  process.stdout.write(JSON.stringify(out));
}

if (require.main === module) run(main, { name: "test_change" });
module.exports = { setOfVariant, compare };
