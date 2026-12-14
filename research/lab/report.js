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
const table = (head, rows) => `<div class="rtable"><table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
const stampLine = (s) => `<p class="stamp">Made ${esc(s.made.slice(0, 16).replace("T", " "))} UTC, commit ${esc(s.commit || "not known")}${s.uncommitted ? ", with changes not yet committed" : ""}.</p>`;
const notRun = (what) => `<p class="none">${esc(what)} is not run yet.</p>`;

// a small reader of the inventory's markdown: headings, bullets, bold and code
function markdown(md) {
  const inline = (x) => esc(x).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`(.+?)`/g, "<code>$1</code>");
  const out = [];
  let list = null, item = null, para = null;
  const flushItem = () => { if (item != null) { out.push(`<li>${inline(item)}</li>`); item = null; } };
  const flushList = () => { flushItem(); if (list) { out.push(`</${list}>`); list = null; } };
  const flushPara = () => { if (para != null) { out.push(`<p>${inline(para)}</p>`); para = null; } };
  for (const line of md.split(/\r?\n/)) {
    const bullet = line.match(/^- (.*)$/), numbered = line.match(/^\d+\. (.*)$/);
    if (bullet || numbered) {
      flushPara();
      const kind = bullet ? "ul" : "ol";
      if (list !== kind) { flushList(); out.push(`<${kind}>`); list = kind; }
      flushItem(); item = (bullet || numbered)[1]; continue;
    }
    if (/^\s+\S/.test(line) && item != null) { item += " " + line.trim(); continue; }
    if (!line.trim()) { flushList(); flushPara(); continue; }
    if (/^# /.test(line)) { flushList(); flushPara(); continue; }
    if (/^## /.test(line)) { flushList(); flushPara(); out.push(`<h3>${inline(line.slice(3))}</h3>`); continue; }
    flushList();
    para = para == null ? line.trim() : `${para} ${line.trim()}`;
  }
  flushList(); flushPara();
  return out.join("\n");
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

// the page: the trader's mock, part by part, with his real numbers (LAB.md, What the lab makes). Parts 0 to 4 are read from
// the sheets. Parts 5 to 12 keep their headings and say which step fills them. The plan and the tools tabs stay as he
// wrote them.
const P = require("./report-parts.js");
const MOCK = path.join(__dirname, "report", "mock.html");
const NEXT = [["marks", 5], ["prove", 6], ["accounts", 7], ["exam", 8], ["system", 9], ["live", 10], ["improve", 11], ["edges", 12]];
const CSS = `
/* the family report: what the lab adds to the mock's pen */
.tbd{margin-top:16px;max-width:38em;border-left:6px solid var(--soft);background:var(--tint);padding:14px 18px;border-radius:0 10px 10px 0}
.tbd b{font-weight:700}
.tbd-line{color:var(--soft);font-size:17px;margin-top:6px}
.rtable{margin-top:14px;max-width:100%;overflow-x:auto}
.rtable table{border-collapse:collapse;font-size:16px;line-height:1.35}
.rtable th,.rtable td{border-top:1px solid var(--rule);padding:8px 12px 8px 0;text-align:left;vertical-align:top}
.rtable th{font-weight:700;border-top:1.5px solid var(--ink)}
.card-md{padding:4px 18px 12px;font-size:17px}
.card-md h3{font-size:18px;margin-top:16px}
.card-md p,.card-md ul{margin-top:8px}
.card-md ul,.card-md ol{padding-left:1.15em;display:grid;gap:6px;margin-top:8px}
`;

function build(sheets) {
  const read = (name) => { const f = path.join(sheets, name); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
  const S = {};
  for (const n of ["1.2-history.json", "1.8-rehearsal.json", "1.9-pace.json", "2-family.json", "3.1-examples.json", "3.2-map-counted.json", "3.3-two-ways.json", "3.4-gate1.json", "3.5-watch.json", "4-early.json", "4-london.json", "4-late.json"]) S[n] = read(n);
  S["answers/3.1-examples.json"] = read(path.join("..", "answers", "3.1-examples.json"));
  S.word = read(path.join("..", "answers", "4.3-word.json"));
  const cardFile = path.join(ROOT, "research/ideas/london/FAMILY-CARD.md");
  const card = fs.existsSync(cardFile) ? markdown(fs.readFileSync(cardFile, "utf8").replace(/^Written on[\s\S]*?\n\n/m, "")) : null;
  let html = fs.readFileSync(MOCK, "utf8");
  const st = stamp();
  // the note on top: this page is the report, no longer a mock
  html = html.replace(/<div class="mockbar">[\s\S]*?<\/div>/, `<div class="mockbar"><p><b>This is the family report.</b> The same page as your mock, part by part, with your real numbers. Every number is read from a saved sheet.</p><p>A part not run yet keeps its headings and says which step fills it. It shows no invented number.</p><p>Built ${P.esc(st.made.slice(0, 16).replace("T", " "))} UTC, commit ${P.esc(st.commit || "not known")}${st.uncommitted ? ", with changes not yet committed" : ""}. Berlin time. Everything in R.</p></div>`);
  html = html.replace("</style>", `${CSS}</style>`);
  const extra = (S["1.8-rehearsal.json"] ? `<h3>The rehearsal, on invented markets</h3>${rehearsal(S["1.8-rehearsal.json"])}` : "") + (S["1.9-pace.json"] ? `<h3>The pace of a backtest</h3>${pace(S["1.9-pace.json"])}` : "");
  const swap = (id, fn) => { const s = P.sectionOf(html, id); html = html.slice(0, s.start) + fn(html) + html.slice(s.end); };
  swap("start", (h) => P.part0(h, S));
  swap("road", (h) => P.part1(h, S, extra));
  swap("say", (h) => P.part2(h, S, card));
  swap("count", (h) => P.part3(h, S));
  swap("price", (h) => P.part4(h, S));
  for (const [id, step] of NEXT) swap(id, (h) => P.notRunPart(h, id, step, "Not run yet."));
  return html;
}

function main(argv) {
  const sheets = argv.includes("--sheets") ? argv[argv.indexOf("--sheets") + 1] : path.join(DATA_HOME, "lab", "sheets");
  const out = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : path.join(DATA_HOME, "lab", "report", "index.html");
  const html = build(sheets);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  // the same page on the desk on 1111, which serves cockpit/web live: http://localhost:1111/lab-report.html (not in git)
  if (!argv.includes("--out")) fs.writeFileSync(path.join(ROOT, "cockpit/web/lab-report.html"), html);
  console.log(`the report: ${out}`);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { markdown, build };
