#!/usr/bin/env node
// The improvement study: the heart of the self-improving loop, run every night by tools/nightly.js.
//   node cockpit/research/improvement-study.js [--days 270] [--holdout 95] [--out <dir>] [--journal cockpit/data/journal.json]
// The backtests run over days + holdout: the newest `days` are the study window, the older `holdout` days are never used to
// pick anything and only confirm (a candidate must not be worse there).
// 1. What went wrong: the journal's recent trades told as stories (engine/trade-story.js), and which entry conditions (tags)
//    the losses share.
// 2. Does it hold on history: the same tags on every trade of the Binance backtest (backtest.js --tags), R per trade with and
//    without each tag, per time block and in the last 90 days.
// 3. Candidates: every stop, target and filter setting of the study list, plus "skip trades with tag X" for each tag that is
//    worse in most blocks, each judged against the control by engine/evidence.js (ready, promising, reject).
// 4. Forward check: live journal trades of the current engine version against what its backtest promised.
// Writes improvement-study.md (for people) and improvement-study.json (for the Progress page and the nightly agent).
// It never edits the detector: a "ready" candidate is a proposal the trader approves.
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const E = require("../engine/market.js");
const S = require("../engine/detector.js");
const V = require("../engine/evidence.js");
const T = require("../engine/trade-story.js");
const { flag, run } = require("../tools/cli-flags.js");
// Stop and target variants, the first is the control (the current defaults). Every one is a --set for backtest.js.
const CANDIDATES = [
  ["control (today's rules)", ""],
  ["target 1.5R before fees (the old rule)", "netRR=false"],
  ["skip when a killzone, Daily or 4H level blocks the target", "pathCheck=htf"],
  ["skip when any level, 15m and 1H swings too, blocks the target", "pathCheck=all"],
  ["the next candle must hold the CHoCH or BOS", "confirmHold=true"],
  ["hold, and a clear path to the target", "confirmHold=true,pathCheck=htf"],
  ["clear path, target 2R", "pathCheck=htf,fixedRR=2"],
  ["stop beyond the last 15m swing", "structStop=swing15"],
  ["stop beyond the last 1H swing", "structStop=swing1h"],
  ["stop beyond the previous killzones", "structStop=session"],
  ["stop beyond the last 15m swing, at most 1.5 times the risk", "structStop=swing15,maxStopR=1.5"],
  ["target 1.5R", "fixedRR=1.5"],
  ["target 2R", "fixedRR=2"],
  ["target 3R", "fixedRR=3"],
  ["target at the nearest level, at least 1.5R", "targetMode=level"],
  ["target at the nearest level, capped at 2R", "targetMode=capped,capRR=2"],
  ["stop beyond the last 15m swing, target at the nearest level", "structStop=swing15,targetMode=level"],
];

const COCKPIT = path.join(__dirname, "..");
// settings tried on top of the stop and target study. The live rules (engine 2026-09-24-b) already skip grade A, a 4H internal
// structure against the trade and a mixed 4H trend, so a new skip is added to that list, never in place of it.
const skipAlso = (x) => "skipWhen=" + S.DEFAULTS.skipWhen.concat(x).join("+");
const EXTRA = [
  ["also skip when the killzone reacted against the trade", skipAlso("kzreact-against")],
  ["also skip wild volatility", skipAlso("vol-wild")],
  ["also skip when the 15m internal structure is against the trade", skipAlso("int15-against")],
  ["only sweeps that reached a previous Daily or 4H level", "onlyWhen=grade-A+&rsi-cross50&volume-back-stronger&sweep-at-level"],
  ["only a 15m confirmation", "onlyWhen=grade-A+&rsi-cross50&volume-back-stronger&tf-15m"],
  ["without the volume rule (more trades)", "onlyWhen=grade-A+&rsi-cross50"],
  ["without the RSI rule", "onlyWhen=grade-A+&volume-back-stronger"],
  ["grade A too", "onlyWhen=rsi-cross50&volume-back-stronger"],
  // the trader's written rules and setups (docs/trading-rules.md), built and waiting for evidence and approval
  ["wait for the retracement: entry at the broken level", "entryMode=level"],
  ["wait for the retracement: entry at the middle of the leg", "entryMode=half"],
  ["add the broken level retest", "styles=killzone-sweep+killzone-level-retest"],
  ["add the continuation setup", "styles=killzone-sweep+continuation"],
  ["add the 4H POI reversal setup", "styles=killzone-sweep+poi-reversal"],
  ["the three setups: sweep, continuation, 4H POI reversal", "styles=killzone-sweep+continuation+poi-reversal"],
];
// tags a detector setting can test for real (skipWhen); the others are estimates from the control
const AS_SETTING = { "grade-A": "grade-A", "trend4h-mixed": "trend4h-mixed", "trend4h-choppy": "trend4h-choppy", "4h-internal-against": "h4int-against", "vol-wild": "vol-wild", "vol-calm": "vol-calm" };

// the trades of one setting, split into the study window (newest `days`) and the holdout before it
function backtest(days, hold, set, tags) {
  const cut = Date.now() - days * 86400000;
  const trades = runBacktest(days + hold, set, tags);
  return { win: trades.filter((t) => t.time >= cut), hold: trades.filter((t) => t.time < cut) };
}
function runBacktest(days, set, tags) {
  const dump = path.join(os.tmpdir(), `nexus-improve-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
  const args = [path.join(COCKPIT, "tools", "backtest.js"), "--days", String(days), "--dump", dump];
  if (set) args.push("--set", set);
  if (tags) args.push("--tags");
  const r = spawnSync(process.execPath, args, { encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`backtest failed for "${set}": ` + (r.stderr || r.stdout).slice(0, 400));
  const trades = JSON.parse(fs.readFileSync(dump, "utf8")).filter((t) => t.outcome === "win" || t.outcome === "loss");
  fs.unlinkSync(dump);
  return trades;
}
const f3 = (x) => (Number.isFinite(x) ? (x >= 0 ? "+" : "") + x.toFixed(3) : "-");
const pct = (x) => (Number.isFinite(x) ? (x * 100).toFixed(0) + "%" : "-");
const WORDS = {
  "4h-against": "4H swing against the trade", "4h-internal-against": "4H internal structure against the trade", "entry-at-level": "entry right at a level on the target side (under 0.3R)",
  "level-before-target": "a level between 0.3R and the target", "stop-before-level": "stop just before a level (a sweep of it takes the stop)", "stop-unprotected": "no level between entry and stop",
  "trend4h-choppy": "4H trend choppy", "trend4h-mixed": "4H trend mixed", "trend4h-clean": "4H trend clean", "vol-calm": "calm volatility", "vol-normal": "normal volatility", "vol-wild": "wild volatility",
  "trust-skip": "trust Skip", "trust-maybe": "trust Maybe", "trust-take": "trust Take", "grade-A": "grade A", "grade-A+": "grade A+", "kz-London": "London", "kz-NYAM": "NY AM", "kz-NYPM": "NY PM",
  "style-killzone-sweep": "sweep setups", "style-killzone-level-retest": "broken level retests",
};
const word = (t) => WORDS[t] || t;

function main() {
  const argv = process.argv.slice(2);
  const days = flag(argv, "days", 270, { type: "int", min: 60, max: 365 });
  const hold = flag(argv, "holdout", 95, { type: "int", min: 0, max: 305 }); // days + holdout stay inside one year
  const out = flag(argv, "out", path.join(COCKPIT, "data", "reviews"));
  const jfile = flag(argv, "journal", path.join(COCKPIT, "data", "journal.json"));
  fs.mkdirSync(out, { recursive: true });
  const L = [], J = { generatedAt: new Date().toISOString(), engineVersion: S.ENGINE_VERSION, days, rules: V.RULES };

  // ---- 1. the journal: what went wrong
  let journal = [];
  try { const j = JSON.parse(fs.readFileSync(jfile, "utf8")); journal = (Array.isArray(j) ? j : j.entries || []).filter((e) => e.status === "closed" && Number.isFinite(e.rMultiple) && !e.blockedBy && !e.manualOverride); } catch (e) { /* no journal yet */ }
  const told = journal.map((e) => ({ e, s: T.storyOf(e) }));
  L.push(`# Improvement study, ${new Date().toLocaleDateString("en-GB", { timeZone: "Europe/Berlin" })}`, "", `Engine ${S.ENGINE_VERSION}. Binance history: the newest ${days} days are the study window, the ${hold} days before them the holdout. 15 coins, fees included. Journal: ${journal.length} closed trades.`, "");
  L.push("## 1. What went wrong in the journal", "");
  const losses = told.filter((x) => x.e.rMultiple < 0), wins = told.filter((x) => x.e.rMultiple > 0);
  const tagShare = (list, tag) => (list.length ? list.filter((x) => x.s.tags.includes(tag)).length / list.length : 0);
  const jt = [...new Set(told.flatMap((x) => x.s.tags))].filter(T.isEntryTag);
  const jRows = jt.map((tag) => { const w = told.filter((x) => x.s.tags.includes(tag)); return { tag, n: w.length, exp: V.stats(w.map((x) => x.e)).exp, inLosses: tagShare(losses, tag), inWins: tagShare(wins, tag) }; })
    .filter((r) => r.n >= 3).sort((a, b) => (b.inLosses - b.inWins) - (a.inLosses - a.inWins));
  L.push(`${losses.length} losses and ${wins.length} wins. The conditions below are sorted by how much more often they appear in losses than in wins.`, "");
  L.push("| Condition at the entry | Trades | R per trade | In losses | In wins |", "|---|---|---|---|---|");
  for (const r of jRows.slice(0, 14)) L.push(`| ${word(r.tag)} | ${r.n} | ${f3(r.exp)} | ${pct(r.inLosses)} | ${pct(r.inWins)} |`);
  const recent = told.filter((x) => (x.e.closedAt || 0) * 1000 >= Date.now() - 3 * 86400000).slice(-8);
  if (recent.length) {
    L.push("", "Trades of the last 3 days and what they teach:", "");
    for (const { e, s } of recent) L.push(`- ${e.coin} ${e.dir === 1 ? "long" : "short"}, ${e.pattern}, ${f3(e.rMultiple)}R: ${s.learn.join(" ")}`);
  }
  J.journal = { closed: journal.length, losses: losses.length, wins: wins.length, tags: jRows };

  // ---- 2. the same conditions on the Binance history
  process.stderr.write("control backtest with entry tags...\n");
  const both = backtest(days, hold, "", true), control = both.win, controlHold = both.hold;
  const table = V.tagTable(control, (t) => t.tags);
  L.push("", "## 2. The same conditions on the Binance history", "");
  const ctl = V.stats(control);
  L.push(`Control: ${control.length} trades, ${f3(ctl.exp)}R per trade, win rate ${pct(ctl.winRate)}. "Worse blocks" counts the ${V.RULES.blocks} time blocks where trades with the condition did worse than trades without it (blocks with at least 10 such trades).`, "");
  const holdTable = new Map(V.tagTable(controlHold.length ? controlHold : control, (t) => t.tags).map((r) => [r.tag, r]));
  L.push(`| Condition | Share of trades | With: R per trade | Without | Last ${V.RULES.recentDays} days with / without | Worse blocks | Holdout with / without | Journal R per trade (trades) |`, "|---|---|---|---|---|---|---|---|");
  for (const r of table.slice().sort((a, b) => (a.with.all.exp - a.without.all.exp) - (b.with.all.exp - b.without.all.exp))) {
    const j = jRows.find((x) => x.tag === r.tag);
    const h = controlHold.length ? holdTable.get(r.tag) : null;
    L.push(`| ${word(r.tag)} | ${pct(r.share)} | ${f3(r.with.all.exp)} (${r.with.all.n}) | ${f3(r.without.all.exp)} | ${f3(r.with.recent.exp)} / ${f3(r.without.recent.exp)} | ${r.worseBlocks} of ${V.RULES.blocks} | ${h ? `${f3(h.with.all.exp)} / ${f3(h.without.all.exp)}` : "-"} | ${j ? `${f3(j.exp)} (${j.n})` : "-"} |`);
  }
  J.tags = table.map((r) => ({ tag: r.tag, share: r.share, withR: r.with.all.exp, withoutR: r.without.all.exp, recentWithR: r.with.recent.exp, recentWithoutR: r.without.recent.exp, worseBlocks: r.worseBlocks, withN: r.with.all.n }));

  // ---- 3. candidates
  const cands = [];
  for (const [name, set] of CANDIDATES.slice(1).concat(EXTRA)) {
    process.stderr.write(`${name}...\n`);
    try { const b = backtest(days, hold, set, false); cands.push({ name, set, kind: "setting", trades: b.win, hold: b.hold }); } catch (e) { cands.push({ name, set, kind: "setting", error: e.message }); }
  }
  // "skip trades with this condition": removing them from the control is an estimate (a skipped trade can free the coin for
  // another one); a ready filter is then built as a detector setting and tested again before it goes live
  for (const r of table) {
    if (r.with.all.exp < r.without.all.exp && r.worseBlocks >= 3 && r.share < 0.7 && !/^(style|kz)-/.test(r.tag) && !AS_SETTING[r.tag]) {
      const keep = (t) => !(t.tags || []).includes(r.tag);
      cands.push({ name: `skip trades with: ${word(r.tag)}`, set: `skip ${r.tag}`, kind: "filter (estimate)", trades: control.filter(keep), hold: controlHold.filter(keep) });
    }
  }
  // the strategies the evolution confirmed tonight (evolve.json in the same folder), as settings the trader can approve
  try {
    const ev = JSON.parse(fs.readFileSync(path.join(out, "evolve.json"), "utf8"));
    for (const c of ev.confirmed || []) {
      if (!(c.real && c.real.mean > 0)) continue;
      process.stderr.write(`evolved: ${c.text}...\n`);
      try { const b = backtest(days, hold, c.setting, false); cands.push({ name: c.text, set: c.setting, kind: "setting (evolution)", trades: b.win, hold: b.hold }); } catch (e) { /* reported by the evolution */ }
    }
  } catch (e) { /* no evolution tonight */ }
  for (const c of cands) if (c.trades) c.j = V.judge(control, c.trades, controlHold.length ? { holdout: { control: controlHold, candidate: c.hold || [] } } : null);
  const order = { ready: 0, promising: 1, reject: 2 };
  cands.sort((a, b) => (a.j ? order[a.j.verdict] : 3) - (b.j ? order[b.j.verdict] : 3) || (b.j && Number.isFinite(b.j.gain) ? b.j.gain : -9) - (a.j && Number.isFinite(a.j.gain) ? a.j.gain : -9));
  L.push("", "## 3. Candidates against the control", "", `Ready: better per trade (at least ${V.RULES.minGainR}R), in ${V.RULES.blocksToWin} of ${V.RULES.blocks} time blocks, not worse in the last ${V.RULES.recentDays} days with at least ${V.RULES.minRecent} trades there, keeps at least ${V.RULES.minKeepShare * 100} percent of the trades or more R in total, and is not worse on the holdout. Promising: better overall and recently, in 2 blocks. The trader decides every change.`, "");
  L.push("| Verdict | Candidate | Kind | R per trade | Gain | Blocks won | Last 90 days | Holdout gain | Win rate | Trades |", "|---|---|---|---|---|---|---|---|---|---|");
  for (const c of cands) {
    if (!c.j) { L.push(`| error | ${c.name} | ${c.kind} | - | - | - | - | - | - | ${c.error.slice(0, 60)} |`); continue; }
    // a candidate without trades (the live rule takes few, a narrow idea on top of it can take none) has nothing to compare
    if (!c.j.candidate) { L.push(`| ${c.j.verdict} | ${c.name} | ${c.kind} | - | - | - | - | - | - | ${(c.j.reasons || []).join(" ")} |`); continue; }
    const { candidate: b, control: a } = c.j;
    L.push(`| ${c.j.verdict} | ${c.name} | ${c.kind} | ${f3(b.all.exp)} | ${f3(c.j.gain)} | ${c.j.blocksWon} of ${V.RULES.blocks} | ${f3(a.recent.exp)} to ${f3(b.recent.exp)} (${b.recent.n}) | ${f3(c.j.holdoutGain)} | ${pct(a.all.winRate)} to ${pct(b.all.winRate)} | ${b.all.n} |`);
  }
  J.candidates = cands.map((c) => (c.j && !c.j.candidate ? { name: c.name, set: c.set, kind: c.kind, verdict: c.j.verdict, reasons: c.j.reasons, trades: 0 } : c.j ? { name: c.name, set: c.set, kind: c.kind, verdict: c.j.verdict, gain: c.j.gain, holdoutGain: c.j.holdoutGain, exp: c.j.candidate.all.exp, blocksWon: c.j.blocksWon, recentR: c.j.candidate.recent.exp, winRate: c.j.candidate.all.winRate, trades: c.j.candidate.all.n, reasons: c.j.reasons } : { name: c.name, set: c.set, kind: c.kind, verdict: "error", error: c.error }));
  J.control = { trades: control.length, exp: ctl.exp, winRate: ctl.winRate, holdoutTrades: controlHold.length, holdoutExp: V.stats(controlHold).exp };

  // ---- 4. forward check of the current engine version
  const live = journal.filter((e) => e.snapshot && e.snapshot.engineVersion === S.ENGINE_VERSION);
  const fw = V.forwardCheck(live, ctl.exp);
  L.push("", "## 4. Going forward", "", `Engine ${S.ENGINE_VERSION} on the journal: ${fw.text}`);
  J.forward = fw;

  const ready = cands.filter((c) => c.j && c.j.verdict === "ready"), promising = cands.filter((c) => c.j && c.j.verdict === "promising");
  L.push("", "## Summary", "", ready.length ? `Ready for the trader's decision: ${ready.map((c) => `${c.name} (${f3(c.j.gain)}R per trade)`).join("; ")}. Filters marked as estimates are rebuilt as a detector setting and tested again before they go live.` : "No candidate is ready tonight.", promising.length ? `Promising, watched on the next nights: ${promising.map((c) => c.name).join("; ")}.` : "");
  J.summary = { ready: ready.map((c) => c.name), promising: promising.map((c) => c.name) };

  fs.writeFileSync(path.join(out, "improvement-study.md"), L.join("\n") + "\n");
  fs.writeFileSync(path.join(out, "improvement-study.json"), JSON.stringify(J, null, 1));
  console.log(L.join("\n"));
}

if (require.main === module) run(main, { name: "improvement_study" });
module.exports = { EXTRA, WORDS };
