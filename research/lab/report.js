// The family report (LAB.md, What the lab makes): one page built from the saved sheets, and from nothing else. A part
// whose sheet is not saved yet says so. Every number on the page is read from a sheet. Plain is fine, wrong is not.
//
//   node research/lab/report.js [--sheets FOLDER] [--out FILE]
//     --sheets  the saved sheets (default: the lab's folder in the data home, sheets)
//     --out     the page (default: the lab's folder in the data home, report/index.html)
"use strict";

const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const { DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const { stamp } = require("./stamp.js");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const num = (x) => (x == null ? "not known" : typeof x === "number" ? x.toLocaleString("en-GB") : esc(x));
const table = (head, rows) => `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`;
const stampLine = (s) => `<p class="stamp">Made ${esc(s.made.slice(0, 16).replace("T", " "))} UTC, commit ${esc(s.commit || "not known")}${s.uncommitted ? ", with changes not yet committed" : ""}.</p>`;
const notRun = (what) => `<p class="none">${esc(what)} is not run yet.</p>`;

// a small reader of the inventory's markdown: headings, bullets, bold and code
function markdown(md) {
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`(.+?)`/g, "<code>$1</code>");
  const out = [];
  let list = false;
  for (const line of md.split(/\r?\n/)) {
    if (/^- /.test(line)) { if (!list) { out.push("<ul>"); list = true; } out.push(`<li>${inline(line.slice(2))}`); continue; }
    if (/^  \S/.test(line) && list) { out[out.length - 1] += " " + inline(line.trim()); continue; }
    if (list) { out.push("</ul>"); list = false; }
    if (/^# /.test(line)) continue;
    if (/^## /.test(line)) out.push(`<h3>${inline(line.slice(3))}</h3>`);
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  if (list) out.push("</ul>");
  return out.join("\n");
}

function labSheet(s) {
  if (!s) return notRun("The lab sheet");
  const sp = s.split;
  const years = Object.entries(s.silences.byYear).map(([y, v]) => [y, num(v.count), num(v.hours)]);
  const paused = s.pauses.markets.filter((m) => m.spans.length);
  return `${stampLine(s)}
<p>The history: ${num(s.span.markets)} markets (${num(s.span.spot)} spot, ${num(s.span.futures)} futures), from ${esc(s.span.first)} to ${esc(s.span.last)}, Berlin time. The last day every market holds whole: ${esc(s.span.lastWholeDay)}.</p>
<p>Young markets: ${num(s.youngMarkets.since2021_11)} began on 1 November 2021 or later. ${num(s.youngMarkets.before)} began before.</p>
<h3>The split</h3>
${table(["Part", "What", "Read"], [
    ["Study weeks", `${num(sp.study.weeks)}: ${num(sp.study.recent)} recent, ${num(sp.study.older)} older`, esc(sp.study.read)],
    ["Check weeks", `${num(sp.check.weeks)}: ${num(sp.check.recent)} recent, ${num(sp.check.older)} older`, esc(sp.check.read)],
    ["The blind year", `${esc(sp.blindYear.from)} to ${esc(sp.blindYear.to)}`, esc(sp.blindYear.read)],
    ["No part", `${esc(sp.noPart.from)} to ${esc(sp.noPart.to)}`, "no test counts a trade on them"],
    ["The newest days", `from ${esc(sp.newestDays.from)}`, esc(sp.newestDays.read)],
  ])}
<p>The recent years start on ${esc(sp.recentYearsFrom)}. The split's seed is ${esc(sp.seed)}.</p>
<h3>The silences of the exchange</h3>
<p>${esc(s.silences.rule)}. ${num(s.silences.count)} in all.</p>
${table(["Year", "Silences", "Hours"], years)}
<p>The longest: ${s.silences.longest.map((x) => `${esc(x.from)} to ${esc(x.to)} (${num(x.hours)} hours)`).join(", ")}.</p>
<p>In the last 365 days: ${s.silences.lastYear.map((x) => `${esc(x.from)} (${num(x.minutes)} min)`).join(", ")}.</p>
<h3>Does a market pause?</h3>
<p>Read on ${esc(s.pauses.weeks)}. A pause would be a stretch of 15 minutes or more with no candle in any of those weeks, at the same time each night or each weekend. ${num(paused.length)} markets have such stretches. Their count and their times follow.</p>
${table(["Market", "Kind", "Minutes stored", "Stretches", "The first ones, Berlin time"], s.pauses.markets.map((m) => [esc(m.coin), esc(m.kind), num(m.minutesStored), num(m.spans.length), m.spans.slice(0, 4).map((x) => `${esc(x.from)} to ${esc(x.to)}`).join(", ") || "none"]))}
<h3>The markets</h3>
${table(["Market", "Kind", "First minute", "Last minute"], s.markets.map((m) => [esc(m.coin), esc(m.kind), esc(m.first), esc(m.last)]))}`;
}

function mornings(s) {
  if (!s) return notRun("The three mornings");
  const rows = [];
  for (const m of s.mornings) {
    rows.push([esc(`${m.coin} ${m.day}`), `${num(m.asia.own.low)} to ${num(m.asia.own.high)}`, m.asia.engine ? `${num(m.asia.engine.low)} to ${num(m.asia.engine.high)}` : "none", esc(m.clock.londonOpen.slice(11)),
      ...["high", "low"].map((side) => { const t = m.taken[side]; return t.at ? `${esc(t.at.slice(11))} at the price, ${esc((t.beyond || "never").slice(11))} beyond, engine ${esc((t.engine || "never").slice(11))}. ${esc(t.box)}` : "not taken by 15:30"; }),
      `Berlin ${esc(m.previousDay.berlinDay.day)}: ${num(m.previousDay.berlinDay.low)} to ${num(m.previousDay.berlinDay.high)}. Exchange ${esc(m.previousDay.exchangeDay.day)}: ${num(m.previousDay.exchangeDay.low)} to ${num(m.previousDay.exchangeDay.high)}`,
      `${esc(m.previous4h.from.slice(11))} to ${esc(m.previous4h.to.slice(11))}: ${num(m.previous4h.low)} to ${num(m.previous4h.high)}`]);
  }
  return `${stampLine(s)}
<p>Each morning read twice: from the 1m candles alone, with the clock of the time zone database, and by the engine. Nothing after 15:30 is read.</p>
${table(["Morning", "Asia, 1m candles", "Asia, engine", "London opens", "Asia high taken", "Asia low taken", "Previous day, two clocks", "Previous 4H at the London open"], rows)}`;
}

function guard(s) {
  if (!s) return notRun("The guard");
  return `${stampLine(s)}${table(["Step", "Span", "The guard said"], s.asks.map((a) => [num(a.step), `${esc(a.from)} to ${esc(a.to)}`, esc(a.said)]))}`;
}

function rehearsal(s) {
  if (!s) return notRun("The rehearsal");
  const r = (x) => (x ? `${num(x.value)} (${num(x.low)} to ${num(x.high)}), ${num(x.cases)} cases on ${num(x.days)} days` : "none");
  return `${stampLine(s)}
<p>Worlds of invented markets, each with its answer key. No number here goes in the family's results. The range holds 90 results in 100, built from whole days.</p>
${table(["World", "Cases in the key", "Found", "Each case to its key", "R a trade, all", "Before the Exam year", "In the Exam year"], s.worlds.map((w) => [esc(w.world), num(w.key), num(w.found), w.exact ? "yes" : "no", r(w.all), r(w.beforeExam), r(w.exam)]))}
${table(["World", "Wanted", "Result"], (s.judged || []).map((j) => [esc(j.world), esc(j.want), j.pass ? "pass" : "fail"]))}`;
}

function pace(s) {
  if (!s) return notRun("The pace");
  return `${stampLine(s)}
${table(["What", "Seconds"], [[esc(s.reader.what), num(s.reader.seconds)], [esc(s.scout.what), num(s.scout.seconds)]])}
<p>One market, one year, one side: about ${num(s.estimate.perMarketYearPerSide)} seconds. The recent years hold ${num(s.estimate.marketYears.recent)} market years: about ${num(s.estimate.recentMinutes)} minutes. The whole history holds ${num(s.estimate.marketYears.whole)}: about ${num(s.estimate.wholeMinutes)} minutes. ${esc(s.estimate.says)}.</p>`;
}

function main(argv) {
  const sheets = argv.includes("--sheets") ? argv[argv.indexOf("--sheets") + 1] : path.join(DATA_HOME, "lab", "sheets");
  const out = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : path.join(DATA_HOME, "lab", "report", "index.html");
  const read = (name) => { const f = path.join(sheets, name); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
  const inventory = fs.readFileSync(path.join(ROOT, "research/ideas/london/code-inventory.md"), "utf8");
  const st = stamp();
  const parts = [
    ["The lab sheet: the span, the markets, the silences and the split", labSheet(read("1.2-history.json"))],
    ["Your three mornings", mornings(read("1.4-mornings.json"))],
    ["The guard refuses", guard(read("1.5-guard.json"))],
    ["What the code already holds", markdown(inventory)],
    ["The rehearsal, on invented markets", rehearsal(read("1.8-rehearsal.json"))],
    ["The pace of a backtest", pace(read("1.9-pace.json"))],
  ];
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>The London family, the lab report</title>
<style>
body { font: 15px/1.5 system-ui, sans-serif; max-width: 1100px; margin: 24px auto; padding: 0 16px; color: #111; }
h1 { font-size: 24px; } h2 { font-size: 19px; margin-top: 32px; border-top: 1px solid #ccc; padding-top: 16px; } h3 { font-size: 16px; }
table { border-collapse: collapse; margin: 8px 0 16px; font-size: 13px; } td, th { border: 1px solid #ccc; padding: 4px 8px; text-align: left; vertical-align: top; }
.stamp { color: #555; font-size: 13px; } .none { color: #a00; } code { font-size: 13px; }
</style></head><body>
<h1>The London family: the lab report</h1>
<p class="stamp">Built ${esc(st.made.slice(0, 16).replace("T", " "))} UTC from the sheets in ${esc(sheets)}, commit ${esc(st.commit || "not known")}. Every clock time is Berlin time unless it says UTC. Everything is in R.</p>
${parts.map(([h, body]) => `<h2>${esc(h)}</h2>\n${body}`).join("\n")}
</body></html>
`;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`the report: ${out}`);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { markdown };
