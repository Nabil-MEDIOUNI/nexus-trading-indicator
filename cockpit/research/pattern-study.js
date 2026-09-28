#!/usr/bin/env node
// Patterns: which market pictures make the setups win, and which ones are slop. Every trade of the last year (the four setups,
// no filter, one trade per coin, fees included) is grouped by what the market looked like at its entry: the setup, how the
// killzone reacted to the previous one, the Daily bias, the 4H swing and the 4H trend. A pattern to follow made money in the
// last year AND in the year before (so one lucky year does not count); the slop lost in both. Each says whether its setup is
// live today, and shows a fitting example: the latest win for a pattern to follow, the latest loss for the slop.
// The journal's closed trades are counted in the same groups, and grouped by their lesson (engine/trade-story.js).
//   node cockpit/research/pattern-study.js [--days 365] [--out <dir>] [--journal cockpit/data/journal.json]
// Writes patterns.md and patterns.json. It proposes nothing by itself; it tells the trader and the nightly agent where to look.
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const C = require("../engine/conditions.js");
const T = require("../engine/trade-story.js");
const { flag, run } = require("../tools/cli-flags.js");

const MIN_N = 20;
const PARTS = [["setup", /^style-/], ["killzone", /^kzreact-/], ["bias", /^d-/], ["4H swing", /^h4-/], ["4H trend", /^trend4h-/]];
// what would have been better, for each thing that is against a trade
const BETTER = {
  "kzreact-against": "wait until the killzone reacts in the trade's favour (a sweep that comes back, or a break that holds)",
  "kzreact-inside": "wait until the killzone leaves the previous range",
  "kzreact-both": "skip a killzone that took both sides of the previous one: there is no story",
  "d-against": "trade with the Daily bias, or treat it as a 4H POI reversal with its own checks",
  "h4-against": "trade with the 4H swing, or wait for the 4H to turn",
  "trend4h-mixed": "skip while the 4H trend is mixed (neither clean nor a clear range)",
  "trend4h-choppy": "in a choppy 4H market, only take reversals from a level",
};

const S = require("../engine/detector.js");
const YEAR = 365 * 86400000;
function trades(days) {
  const dump = path.join(os.tmpdir(), `nexus-patterns-${process.pid}.json`);
  const r = spawnSync(process.execPath, [path.join(__dirname, "..", "tools", "backtest.js"), "--days", String(days), "--no-approved", "--set", "styles=killzone-sweep+killzone-level-retest+continuation+poi-reversal,onlyWhen=,skipWhen=", "--dump", dump], { encoding: "utf8", maxBuffer: 1 << 27 });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout);
  const all = JSON.parse(fs.readFileSync(dump, "utf8")).filter((t) => t.outcome === "win" || t.outcome === "loss");
  fs.unlinkSync(dump);
  return all;
}
const keyOf = (names) => PARTS.map(([, re]) => names.find((x) => re.test(x)) || "").join("&");
const describeKey = (k) => k.split("&").filter(Boolean).map((x) => C.describe(x)).join(", ");
// the Market Direction Table at the entry, from the facts the setup saved
const tableOf = (t) => { const f = t.facts || {}, rel = (v) => (v === t.dir ? 1 : v === -t.dir ? -1 : 0); return { Daily: [rel(f.dSw), null, null], "4H": [rel(f.h4Sw), rel(f.h4Int), rel(f.ema4h)], "1H": [rel(f.h1Sw), rel(f.h1Int), null], "15m": [null, rel(f.int15), rel(f.ema15)], "5m": [null, rel(f.int5), rel(f.ema5)] }; };
function stats(list) {
  const n = list.length, s = list.reduce((a, t) => a + t.rMultiple, 0);
  return { n, mean: n ? s / n : 0, win: n ? list.filter((t) => t.rMultiple > 0).length / n : 0, sum: s };
}

function main() {
  const argv = process.argv.slice(2);
  const days = flag(argv, "days", 365, { type: "int", min: 60, max: 365 });
  const liveIds = S.liveStyles().map((s) => s.id);
  const out = flag(argv, "out", path.join(__dirname, "..", "data", "reviews"));
  const jfile = flag(argv, "journal", path.join(__dirname, "..", "data", "journal.json"));
  fs.mkdirSync(out, { recursive: true });
  // the chosen period and the year before it, which checks that a pattern was not one lucky year
  const both = trades(days + 365), cut = Date.now() - days * 86400000;
  const list = both.filter((t) => t.time >= cut), before = both.filter((t) => t.time < cut && t.time >= cut - YEAR);
  const groups = new Map(), olderGroups = new Map();
  for (const t of list) { const k = keyOf(C.featuresOf(t)); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  for (const t of before) { const k = keyOf(C.featuresOf(t)); if (!olderGroups.has(k)) olderGroups.set(k, []); olderGroups.get(k).push(t); }
  const all = stats(list), latest = (l, win) => l.filter((t) => (win ? t.rMultiple > 0 : t.rMultiple <= 0)).sort((a, b) => b.time - a.time)[0] || l.slice().sort((a, b) => b.time - a.time)[0];
  const ranked = [...groups.entries()].filter(([, l]) => l.length >= MIN_N).map(([k, l]) => {
    const o = stats(olderGroups.get(k) || []), style = (k.split("&")[0] || "").replace(/^style-/, "");
    return { key: k, text: describeKey(k), ...stats(l), older: o, live: liveIds.includes(style), list: l };
  }).sort((a, b) => b.mean - a.mean);
  const follow = ranked.filter((g) => g.mean > 0 && g.older.n >= MIN_N / 2 && g.older.mean > 0).sort((a, b) => Math.min(b.mean, b.older.mean) - Math.min(a.mean, a.older.mean)).slice(0, 5);
  const slop = ranked.filter((g) => g.mean < all.mean && g.older.n >= MIN_N / 2 && g.older.mean < 0).slice(-5).reverse();
  for (const g of follow) g.example = latest(g.list, true);
  for (const g of slop) g.example = latest(g.list, false);
  for (const g of [...follow, ...slop]) { g.wins = g.list.filter((t) => t.rMultiple > 0).length; g.losses = g.n - g.wins; }
  for (const g of slop) g.better = g.key.split("&").filter((x) => BETTER[x]).map((x) => BETTER[x]);
  // the journal: its trades in the same groups, and by lesson
  let journal = [];
  try { const j = JSON.parse(fs.readFileSync(jfile, "utf8")); journal = (Array.isArray(j) ? j : j.entries || []).filter((e) => e.status === "closed" && Number.isFinite(e.rMultiple) && !e.blockedBy); } catch (e) { /* no journal */ }
  const lessons = {};
  for (const e of journal) { const l = T.lessonOf(e); if (!l) continue; (lessons[l.kind] = lessons[l.kind] || { label: l.label, n: 0, sum: 0, trades: [] }); lessons[l.kind].n++; lessons[l.kind].sum += e.rMultiple; lessons[l.kind].trades.push({ id: e.id, coin: e.coin, dir: e.dir, time: e.time, r: e.rMultiple, text: l.text }); }
  const f = (x) => (x >= 0 ? "+" : "") + x.toFixed(2) + "R", pct = (x) => Math.round(x * 100) + "%";
  const ex = (t) => `${t.coin} ${t.dir === 1 ? "long" : "short"} ${new Date(t.time).toISOString().slice(0, 10)}`;
  const L = [`# Patterns, ${new Date().toISOString().slice(0, 10)}`, "", `The last ${days} days, 15 coins, the four setups, fees included: ${all.n} trades, ${f(all.mean)} a trade, win rate ${pct(all.win)}. A pattern is what the market looked like at the entry. Groups with at least ${MIN_N} trades.`, "", "## Follow these", ""];
  if (follow.length) { L.push("| Pattern | Live? | Trades | Win rate | R per trade | The year before | Latest win |", "|---|---|---|---|---|---|---|"); for (const g of follow) L.push(`| ${g.text} | ${g.live ? "yes" : "no"} | ${g.n} | ${pct(g.win)} | ${f(g.mean)} | ${f(g.older.mean)} (${g.older.n}) | ${ex(g.example)} |`); }
  else L.push("No pattern made money after fees in both years.");
  L.push("", "## Leave these out", "", "| Pattern | Live? | Trades | Win rate | R per trade | The year before | Better |", "|---|---|---|---|---|---|---|");
  for (const g of slop) L.push(`| ${g.text} | ${g.live ? "yes" : "no"} | ${g.n} | ${pct(g.win)} | ${f(g.mean)} | ${f(g.older.mean)} (${g.older.n}) | ${g.better.join("; ") || "skip it"} |`);
  L.push("", "## Your journal by lesson", "");
  for (const [k, v] of Object.entries(lessons)) L.push(`- ${v.label}: ${v.n} trades, ${f(v.sum)} in total.`);
  fs.writeFileSync(path.join(out, "patterns.md"), L.join("\n") + "\n");
  const pack = (g) => ({ key: g.key, text: g.text, n: g.n, win: g.win, mean: g.mean, older: { n: g.older.n, mean: g.older.mean }, live: g.live, wins: g.wins, losses: g.losses, better: g.better || [], example: { coin: g.example.coin, dir: g.example.dir, time: g.example.time, key: g.example.key, styleId: g.example.styleId, sess: g.example.sess, entry: g.example.entry, stop: g.example.stop, target: g.example.target, outcome: g.example.outcome, rMultiple: g.example.rMultiple, resolvedTime: g.example.resolvedTime, execTf: g.example.execTf, grade: g.example.grade, pattern: g.example.pattern, zone: g.example.zone, table: tableOf(g.example) } });
  fs.writeFileSync(path.join(out, "patterns.json"), JSON.stringify({ generatedAt: new Date().toISOString(), engineVersion: S.ENGINE_VERSION, live: liveIds, days, all, follow: follow.map(pack), slop: slop.map(pack), lessons }, null, 1));
  console.log(L.join("\n"));
}

if (require.main === module) run(main, { name: "pattern_study" });
module.exports = { keyOf, describeKey, tableOf, BETTER };
