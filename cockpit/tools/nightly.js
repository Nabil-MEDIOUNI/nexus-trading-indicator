#!/usr/bin/env node
// The nightly self-improvement run (Windows Task Scheduler starts it at 23:45 Berlin, see nightly-task.ps1).
//   node cockpit/tools/nightly.js [--date 2026-09-23] [--no-agent] [--agent-only]   (--agent-only reruns just the agent on that night's reports)
// The cycle, every night:
// 1. Makes sure the server runs (the candle store), fills missing entry and exit contexts, writes the journal review.
// 2. Refreshes the one-year backtest and the ranking model, checks the ranking on trades it never saw, and runs the
//    improvement study (research/improvement-study.js): what went wrong in the journal, the same conditions on the Binance
//    history, every candidate setting against today's rules on the newest nine months and the three months before them, and the
//    live trades of the current engine against its promise. Everything goes to cockpit/data/nightly/<date>/.
// 3. Adds one progress snapshot to cockpit/data/progress.json (the Progress section of the app).
// 4. Runs the trade-improvement-analysis skill in Claude Code, read only: it can read files and nothing else (no shell, no
//    edits), so it cannot change code. It writes its findings as text, saved to findings.md and shown in the Progress section.
//    A change to the detector only happens later, in a session with the trader, after the trader says yes.
//    NEXUS_AGENT=0 or --no-agent skips it; CLAUDE_BIN points to another claude executable.
const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { flag, run } = require("./cli-flags.js");

const ROOT = path.resolve(__dirname, "..", "..");
const DATA = path.join(ROOT, "cockpit", "data");
const URL0 = "http://127.0.0.1:8000";

const berlinDate = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const log = (dir, line) => { const s = `[${new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin" })}] ${line}`; console.log(s); fs.appendFileSync(path.join(dir, "run.log"), s + "\n"); };

async function serverUp() { try { return (await fetch(URL0 + "/api/journal", { signal: AbortSignal.timeout(3000) })).ok; } catch (e) { return false; } }
async function ensureServer(dir) {
  if (await serverUp()) return null;
  log(dir, "Server not running, starting it for the night run.");
  const proc = spawn(process.env.PYTHON || "python", [path.join(ROOT, "cockpit", "server", "server.py"), "8000", "--ai-review"], { cwd: ROOT, stdio: "ignore", windowsHide: true, env: { ...process.env, NEXUS_DEV_RELOAD: "0" } });
  for (let i = 0; i < 60 && !(await serverUp()); i++) await new Promise((r) => setTimeout(r, 500));
  return proc;
}
function step(dir, name, args, outFile) {
  log(dir, `${name}...`);
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 27, timeout: 60 * 60000 });
  if (outFile) fs.writeFileSync(path.join(dir, outFile), (r.stdout || "") + (r.stderr ? "\n" + r.stderr : ""));
  log(dir, `${name}: ${r.status === 0 ? "done" : "FAILED " + String(r.stderr || r.error || "").slice(0, 200)}`);
  return r;
}

// One line of progress: what the system looks like tonight.
function snapshot(dir, date) {
  const S = require("../engine/detector.js"), R = require("../engine/ranking.js");
  const trades = JSON.parse(fs.readFileSync(path.join(dir, "trades.json"), "utf8")).filter((t) => t.outcome === "win" || t.outcome === "loss");
  const t0 = Math.min(...trades.map((t) => t.time)), t1 = Math.max(...trades.map((t) => t.time)), cut = t0 + (t1 - t0) * 0.7;
  const older = trades.filter((t) => t.time < cut), newer = trades.filter((t) => t.time >= cut);
  const mean = (l) => (l.length ? l.reduce((a, t) => a + t.rMultiple, 0) / l.length : null);
  const model = older.reduce((m, t) => R.addTrade(m, t), R.emptyModel());
  const take = newer.filter((t) => R.trustOf(R.expectedR(model, t).expR) === "take");
  const journal = JSON.parse(fs.readFileSync(path.join(DATA, "journal.json"), "utf8"));
  const list = (Array.isArray(journal) ? journal : journal.entries || []).filter((e) => e.status === "closed" && Number.isFinite(e.rMultiple) && !e.blockedBy);
  const week = Date.now() - 7 * 86400000, trustOf = (e) => (e.snapshot && e.snapshot.trust) || (e.context && e.context.trust), jt = list.filter((e) => trustOf(e) === "take");
  const r3 = (x) => (x === null ? null : Math.round(x * 1000) / 1000);
  let study = null;
  try { const s = JSON.parse(fs.readFileSync(path.join(dir, "improvement-study.json"), "utf8")); study = { ready: s.summary.ready.length, promising: s.summary.promising.length, tested: s.candidates.length, holdoutR: r3(s.control.holdoutExp), forward: s.forward && s.forward.status }; } catch (e) { /* no study tonight */ }
  return {
    date, at: new Date().toISOString(), engineVersion: S.ENGINE_VERSION,
    backtest: { trades: trades.length, netR: r3(mean(trades)), olderR: r3(mean(older)), newerR: r3(mean(newer)), winRate: r3(trades.filter((t) => t.rMultiple > 0).length / Math.max(1, trades.length)) },
    ranking: { takeTrades: take.length, takeR: r3(mean(take)), takePerDay: r3(take.length / Math.max(1, (t1 - cut) / 86400000)) },
    journal: { closed: list.length, netR: r3(list.reduce((a, e) => a + e.rMultiple, 0)), perTradeR: r3(mean(list)), winRate: r3(list.filter((e) => e.rMultiple > 0).length / Math.max(1, list.length)), lastWeekR: r3(list.filter((e) => (e.closedAt || 0) * 1000 >= week).reduce((a, e) => a + e.rMultiple, 0)), takeTrades: jt.length, takeR: r3(mean(jt)) },
    study,
  };
}

const agentPrompt = (date, rel) => `Nightly self-improvement run for ${date}. Use the trade-improvement-analysis skill in its nightly mode (read ../.agents/skills/trade-improvement-analysis/SKILL.md, the section "Nightly mode").
You can only read files tonight. Do not try to edit anything or run commands: your whole answer is saved as the findings of the night.
Tonight's reports are in ${rel}: improvement-study.md (start here), evolve.md (the strategies the evolution found), patterns.md (the winners to follow and the slop to leave out), coins.md (how each coin behaves: busiest hours, sweeps per year, best and worst killzone), corrections.md (the AI corrections the trader kept and how they tested; research only), audit-journal.md, review.md, ranking-check.md, backtest.txt, run.log. The journal is cockpit/data/journal.json (read the trades of the last days: context, exitContext, afterExit), the history of the system is cockpit/data/progress.json, the trader's decisions on earlier ideas and their notes are cockpit/data/decisions.json, what is live is cockpit/data/approved-settings.json, and the earlier nights are in cockpit/data/nightly/.
You give advice and refine; you never change the system. The trader reads your findings on the Progress page and marks each idea valid (it goes live) or not valid with a note. Respect those notes: do not propose again what the trader rejected unless the evidence changed, and say what changed.
Stay inside the trader's written system (docs/trading-rules.md): the killzones, the three setups (continuation, killzone sweep, 4H POI reversal), the levels Nexus draws, 1.5R minimum, one SL and one TP, the risk rules. Improve those setups; never invent a new strategy.
Write short findings a trader reads in two minutes: plain, easy English, short sentences, no jargon, no em dashes, no tables unless one number table helps, at most 250 words. Use exactly these sections:
# Findings ${date}
## In one line
(one sentence: what tonight means for tomorrow's trading)
## Follow
(the one or two patterns from patterns.md that won, in words a trader can spot on the chart)
## Leave out
(the one or two slop patterns, why the system took them, and what would have been better)
## Your trades
(the journal lessons of the last days in two or three sentences: good trades, slop, what to fix)
## Decide
(at most one idea from improvement-study.md or evolve.md to mark valid, with three numbers: R per trade before and after, win rate, trades; or "Nothing to decide tonight" and why)
Process first: a loss where the rules were followed is a good trade, one loss never changes the detector.
`;

// The skill, read only (Read, Grep, Glob and nothing else). Its answer is the findings file; it cannot edit code.
function runAgent(dir, date) {
  const bin = process.env.CLAUDE_BIN || (process.platform === "win32" ? "claude.cmd" : "claude");
  const prompt = agentPrompt(date, path.relative(ROOT, dir).replace(/\\/g, "/"));
  fs.writeFileSync(path.join(dir, "agent-prompt.md"), prompt);
  log(dir, "Nightly agent (trade-improvement-analysis skill, read only)...");
  // the skill lives in the parent repository (.agents/skills), so that folder is readable too
  const skills = path.resolve(ROOT, "..", ".agents", "skills"), q = (s) => (process.platform === "win32" ? `"${s}"` : s);
  const args = ["-p", "--tools", "Read,Grep,Glob", "--permission-mode", "dontAsk", "--output-format", "text"].concat(fs.existsSync(skills) ? ["--add-dir", q(skills)] : []);
  const r = spawnSync(bin, args, {
    cwd: ROOT, input: prompt, encoding: "utf8", maxBuffer: 1 << 26, timeout: 40 * 60000, windowsHide: true, shell: process.platform === "win32",
  });
  const text = String(r.stdout || "").trim();
  if (r.status === 0 && text) { fs.writeFileSync(path.join(dir, "findings.md"), text + "\n"); log(dir, "Nightly agent: findings written."); return true; }
  log(dir, `Nightly agent: FAILED (${r.status}) ${String(r.stderr || r.error || "").slice(0, 300)} ${text.slice(0, 300)}`);
  return false;
}

async function main() {
  const argv = process.argv.slice(2);
  const date = flag(argv, "date", berlinDate(Date.now()));
  const dir = path.join(DATA, "nightly", date);
  fs.mkdirSync(dir, { recursive: true });
  log(dir, `Nightly run ${date} started.`);
  if (argv.includes("--agent-only")) { runAgent(dir, date); return; }
  const server = await ensureServer(dir);
  try {
    step(dir, "Filling missing entry and exit contexts", [path.join(__dirname, "backfill-context.js")], "backfill.txt");
    step(dir, "Journal audit (every exit and after-exit verdict against the candles)", [path.join(__dirname, "audit-journal.js")], "audit-journal.md");
    step(dir, "Journal review", [path.join(__dirname, "review.js"), "--no-network", "--out", dir], null);
    const rev = fs.readdirSync(dir).find((f) => /-review\.md$/.test(f));
    if (rev) fs.renameSync(path.join(dir, rev), path.join(dir, "review.md"));
    step(dir, "One-year backtest and ranking model", [path.join(__dirname, "backtest.js"), "--days", "365", "--holdout-days", "365", "--write-ranking", "--write-coverage", "--dump", path.join(dir, "trades.json")], "backtest.txt");
    step(dir, "Ranking check on unseen trades", [path.join(ROOT, "cockpit", "research", "ranking-check.js"), path.join(dir, "trades.json")], "ranking-check.md");
    step(dir, "Evolution (strategies of the setups and the Nexus features, the weakest deleted, the best copied, checked on months it never saw)", [path.join(__dirname, "evolve.js"), "--out", dir], null);
    step(dir, "Patterns (the winners to follow and the slop to leave out)", [path.join(ROOT, "cockpit", "research", "pattern-study.js"), "--out", dir], null);
    step(dir, "Coins (when each coin moves, how its sweeps do, its best and worst killzone)", [path.join(ROOT, "cockpit", "research", "coin-study.js"), "--out", dir], null);
    step(dir, "AI corrections (the kept ones tested on the history, research only, nothing becomes live)", [path.join(ROOT, "cockpit", "research", "correction-study.js"), "--out", dir, "--url", "http://127.0.0.1:8000"], null);
    step(dir, "Improvement study (journal, history, candidates, holdout, forward check)", [path.join(ROOT, "cockpit", "research", "improvement-study.js"), "--days", "270", "--holdout", "95", "--out", dir], null);
    const snap = snapshot(dir, date);
    const file = path.join(DATA, "progress.json");
    const all = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
    fs.writeFileSync(file, JSON.stringify(all.filter((x) => x.date !== date).concat([snap]), null, 1));
    log(dir, `Progress: backtest ${snap.backtest.netR}R per trade, Take on unseen trades ${snap.ranking.takeR}R, journal ${snap.journal.closed} trades.`);
    if (!argv.includes("--no-agent") && process.env.NEXUS_AGENT !== "0") runAgent(dir, date);
  } finally {
    if (server) { try { server.kill(); } catch (e) { /* gone */ } log(dir, "Stopped the server started for the night."); }
  }
  log(dir, "Nightly run finished.");
}

if (require.main === module) run(main, { name: "nightly" });
module.exports = { snapshot, agentPrompt, runAgent };
