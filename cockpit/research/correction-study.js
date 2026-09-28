#!/usr/bin/env node
// Nightly: the AI corrections the trader kept, tested on the history. Research only: it never changes a live setting.
//   node cockpit/research/correction-study.js [--url http://127.0.0.1:8000] [--out <dir>] [--days 365] [--holdout 365]
// It reads the AI records and the journal through the server and
//   1. summarizes today's closed trades (Berlin day) and their post-trade AI reviews, auto and manual apart, and asks the server
//      for the review of any of today's losses that has none yet
//   2. groups the corrections by their Nexus condition, counts kept, rejected and "later" cases, auto and manual apart
//   3. tests every condition with at least one kept case: the live rules (control) against the live rules plus the condition
//      (candidate) on the last year, the year before as holdout, and the last 90 days (engine/evidence.js judge), with the
//      trade count
//   4. saves the result per condition (POST /api/ai/research) and writes corrections.md and corrections.json
// A condition becomes "eligible for your approval" only with enough kept cases, a better result than control, a positive
// holdout, a recent period that is not worse, a fair share of the trades kept and no block clearly worse. It still needs the
// trader's Valid on the Progress page to go live; rejected corrections are never tested.
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const S = require("../engine/detector.js");
const V = require("../engine/evidence.js");
const J = require("../engine/journal-rules.js");
const { flag, run } = require("../tools/cli-flags.js");

const MIN_CASES = 3; // kept cases a condition needs before it can be eligible
const MIN_RECENT = 5; // the live rule makes about a dozen trades in 90 days: the usual 30 would never be reached
const DAY = 86400000;
const keyOf = (c) => c.condition || "text:" + String(c.text || "").toLowerCase().replace(/\W+/g, " ").trim();

async function api(url, method, p, body) {
  const res = await fetch(url + p, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${p}: ${d.message || res.status}`);
  return d;
}

// The live settings plus one condition, as backtest.js --set text. Tighten: skip:<feature>, only:<feature>. Loosen (from a
// trade Nexus missed): relax:only-<name> drops a name from the onlyWhen rule, relax:skip-<name> drops a skip, relax:gate-<part>
// drops a gate requirement, style:<id> adds a not-live setup to the live ones.
function setFor(condition) {
  const o = S.effectiveOptions(), i = condition.indexOf(":"), kind = condition.slice(0, i), name = condition.slice(i + 1);
  const only = (rules) => "onlyWhen=" + rules.join("|");
  if (kind === "skip") return "skipWhen=" + (o.skipWhen || []).concat(name).join("+");
  if (kind === "only") return only((o.onlyWhen || []).length ? o.onlyWhen.map((r) => `${r}&${name}`) : [name]);
  if (kind === "style") return "styles=" + S.liveStyles().map((s) => s.id).concat(name).join("+");
  if (kind === "relax") {
    const [what, ...rest] = name.split("-"), x = rest.join("-");
    if (what === "only") return only((o.onlyWhen || []).map((r) => r.split("&").filter((n) => n !== x).join("&")).filter(Boolean));
    if (what === "skip") return "skipWhen=" + (o.skipWhen || []).filter((s) => s !== x).join("+");
    if (what === "gate") return "gateMode=" + (String(o.gateMode || "").split("+").filter((p) => p !== x).join("+") || "none");
  }
  throw new Error("unknown condition " + condition);
}
function backtest(days, hold, set) {
  const dump = path.join(os.tmpdir(), `nexus-corr-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
  const r = spawnSync(process.execPath, [path.join(__dirname, "..", "tools", "backtest.js"), "--days", String(days + hold), "--dump", dump].concat(set ? ["--set", set] : []), { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error((r.stderr || r.stdout).slice(0, 300));
  const all = JSON.parse(fs.readFileSync(dump, "utf8")).filter((t) => t.outcome === "win" || t.outcome === "loss");
  fs.unlinkSync(dump);
  const cut = Date.now() - days * DAY;
  return { main: all.filter((t) => t.time >= cut), hold: all.filter((t) => t.time < cut) };
}
const mean = (l) => (l.length ? l.reduce((a, t) => a + t.rMultiple, 0) / l.length : null);

// Pure: the groups of corrections with their cases. corrections and decisions: the AI sections.
function groupCorrections(corrections, decisions) {
  const groups = new Map();
  for (const c of Object.values(corrections || {})) {
    const k = keyOf(c), g = groups.get(k) || { key: k, condition: c.condition || "", text: c.text, kept: 0, rejected: 0, later: 0, open: 0, auto: 0, manual: 0, ids: [] };
    const d = decisions && decisions[c.id];
    if (!d) g.open++;
    else if (d.decision === "keep") { g.kept++; if (c.source === "manual") g.manual++; else g.auto++; }
    else if (d.decision === "reject") g.rejected++;
    else g.later++;
    g.ids.push(c.id);
    groups.set(k, g);
  }
  return [...groups.values()];
}
// Pure: the status of a tested group.
function statusOf(g, j, holdGain) {
  if (!g.kept) return g.rejected ? "rejected by the trader, not tested" : "waiting for your decision";
  if (!g.condition) return "kept, but it names no Nexus condition, so it cannot be tested";
  if (!j) return "not tested";
  const pass = j.verdict === "ready" && Number.isFinite(holdGain) && holdGain >= 0;
  if (pass && g.kept >= MIN_CASES) return "eligible for your approval, not live";
  if (pass) return `passed the test, needs ${MIN_CASES} kept cases (has ${g.kept}), not live`;
  if (j.verdict === "promising" || j.verdict === "ready") return "promising, not live";
  return "did not pass the test, not live";
}

async function main() {
  const argv = process.argv.slice(2);
  const url = flag(argv, "url", process.env.NEXUS_URL || "http://127.0.0.1:8000");
  const out = flag(argv, "out", path.join(__dirname, "..", "data", "reviews"));
  const days = flag(argv, "days", 365, { type: "int", min: 90, max: 1460 }), hold = flag(argv, "holdout", 365, { type: "int", min: 0, max: 1460 });
  fs.mkdirSync(out, { recursive: true });
  try { S.applyApproved(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "approved-settings.json"), "utf8"))); } catch (e) { /* the detector's own defaults */ }
  const state = await api(url, "GET", "/api/ai");
  if (!state.enabled) {
    fs.writeFileSync(path.join(out, "corrections.md"), "# AI corrections\n\nThe AI review is off (NEXUS_AI_REVIEW=1 turns it on). Nothing to test.\n");
    fs.writeFileSync(path.join(out, "corrections.json"), JSON.stringify({ enabled: false }));
    console.log("The AI review is off.");
    return;
  }
  const journal = (await api(url, "GET", "/api/journal")).entries || [];
  const now = Date.now(), today = J.berlinDayOf(now);
  // 1. today
  const todays = journal.filter((e) => e.status === "closed" && Number.isFinite(e.rMultiple) && J.berlinDayOf(e.resolvedTime || (e.closedAt || 0) * 1000) === today);
  for (const e of todays.filter((x) => (x.rMultiple < 0 || x.source !== "auto") && !(state.postTrade || {})[x.id])) {
    try { await api(url, "POST", "/api/ai/post-review", { id: e.id }); } catch (err) { console.error(`review of ${e.id} not started: ${err.message}`); }
  }
  const post = state.postTrade || {};
  const today_ = { closed: todays.length, losses: todays.filter((e) => e.rMultiple < 0).length, auto: todays.filter((e) => e.source === "auto").length, manual: todays.filter((e) => e.source !== "auto").length,
    reviewed: todays.filter((e) => post[e.id] && post[e.id].status === "done").length, lossTypes: {} };
  for (const e of todays) { const p = post[e.id]; if (p && p.lossType) today_.lossTypes[p.lossType] = (today_.lossTypes[p.lossType] || 0) + 1; }
  // 2. and 3. the groups, tested
  const groups = groupCorrections(state.corrections, state.decisions);
  let control = null;
  const items = [];
  for (const g of groups) {
    let j = null, holdGain = null, nums = null;
    if (g.kept && g.condition) {
      control = control || backtest(days, hold, "");
      const cand = backtest(days, hold, setFor(g.condition));
      j = V.judge(control.main, cand.main, { holdout: { control: control.hold, candidate: cand.hold }, minRecent: MIN_RECENT });
      holdGain = mean(cand.hold) !== null && mean(control.hold) !== null ? mean(cand.hold) - mean(control.hold) : null;
      nums = {
        control: { trades: control.main.length, r: mean(control.main) }, candidate: { trades: cand.main.length, r: mean(cand.main) },
        holdout: { control: mean(control.hold), candidate: mean(cand.hold), gain: holdGain },
        recent: j.candidate && j.candidate.recent ? { control: j.control.recent.exp, candidate: j.candidate.recent.exp, trades: j.candidate.recent.n } : null,
        tradesKept: control.main.length ? cand.main.length / control.main.length : null, blocksWon: j.blocksWon, verdict: j.verdict, reasons: j.reasons,
      };
    }
    items.push({ key: g.key, condition: g.condition, text: g.text, cases: { kept: g.kept, rejected: g.rejected, later: g.later, open: g.open, auto: g.auto, manual: g.manual }, status: statusOf(g, j, holdGain), test: nums, days, holdoutDays: hold });
  }
  if (items.length) await api(url, "POST", "/api/ai/research", { items });
  // 4. the report
  const f = (x) => (Number.isFinite(x) ? (x >= 0 ? "+" : "") + x.toFixed(2) + "R" : "-");
  const L = [`# AI corrections, ${today}`, "", `Research only: nothing here is live. A correction reaches your approval only with ${MIN_CASES} kept cases and a passed test (better than control, positive holdout, recent ${MIN_RECENT}+ trades not worse, a fair share of trades kept, no block clearly worse).`, "",
    `Today: ${today_.closed} closed trades (${today_.auto} automatic, ${today_.manual} manual), ${today_.losses} losses, ${today_.reviewed} reviewed by the AI.${Object.keys(today_.lossTypes).length ? " Loss types: " + Object.entries(today_.lossTypes).map(([k, v]) => `${k.replace(/_/g, " ")} ${v}`).join(", ") + "." : ""}`, ""];
  if (!items.length) L.push("No AI corrections yet.");
  for (const it of items) {
    L.push(`## ${it.text || it.condition}`, "", `Condition: ${it.condition || "none"}. Cases: kept ${it.cases.kept} (automatic ${it.cases.auto}, manual ${it.cases.manual}), rejected ${it.cases.rejected}, later ${it.cases.later}, undecided ${it.cases.open}.`);
    if (it.test) L.push(`Control: ${f(it.test.control.r)} per trade, ${it.test.control.trades} trades. Candidate: ${f(it.test.candidate.r)} per trade, ${it.test.candidate.trades} trades. Holdout: ${f(it.test.holdout.candidate)} (control ${f(it.test.holdout.control)}). Recent 90 days: ${it.test.recent ? f(it.test.recent.candidate) + " (control " + f(it.test.recent.control) + ")" : "-"}. Blocks won: ${it.test.blocksWon} of ${V.RULES.blocks}.`);
    L.push(`Status: ${it.status}.`, "");
  }
  fs.writeFileSync(path.join(out, "corrections.md"), L.join("\n") + "\n");
  fs.writeFileSync(path.join(out, "corrections.json"), JSON.stringify({ generatedAt: new Date(now).toISOString(), engineVersion: S.ENGINE_VERSION, today: today_, items }, null, 1));
  console.log(L.join("\n"));
}

if (require.main === module) run(main, { name: "correction_study" });
module.exports = { groupCorrections, statusOf, setFor, MIN_CASES };
