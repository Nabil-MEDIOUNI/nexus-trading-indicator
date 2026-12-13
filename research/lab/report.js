// The family report (LAB.md, What the lab makes): one page, with the parts of the idea tab of the mock, built from the
// saved sheets and from nothing else. A part whose sheet is not saved yet says so. Every number on the page is read from
// a sheet. The look follows the mock: ink, one blue, grey for what is not alive, text beside its picture.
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
const { zoneParts } = require("./mornings.js");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (x) => (x == null ? "not known" : typeof x === "number" ? x.toLocaleString("en-GB") : esc(x));
const hm = (t) => { const p = zoneParts(t, "Europe/Berlin"); return `${String(p.h).padStart(2, "0")}:${String(p.m).padStart(2, "0")}`; };
const table = (head, rows) => `<div class="scroll"><table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
const stampLine = (s) => `<p class="stamp">Made ${esc(s.made.slice(0, 16).replace("T", " "))} UTC, commit ${esc(s.commit || "not known")}${s.uncommitted ? ", with changes not yet committed" : ""}.</p>`;
const notRun = (what) => `<p class="none">${esc(what)} is not run yet.</p>`;
const BOX = { early: "Early Sweep", london: "London Sweep", late: "Late Sweep", inside: "inside morning, no case", unknown: "unknown, left out", "no box": "no Asia box, no case" };

// a small reader of the lab's markdown: headings, bullets, numbered lines, tables, bold and code
function markdown(md) {
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`(.+?)`/g, "<code>$1</code>");
  const out = [];
  let list = null, rows = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } if (rows) { out.push(table(rows[0], rows.slice(1).map((r) => r.map(inline)))); rows = null; } };
  for (const line of md.split(/\r?\n/)) {
    if (/^\|/.test(line)) {
      const cells = line.split("|").slice(1, -1).map((c) => c.trim());
      if (cells.every((c) => /^-+$/.test(c))) continue;
      if (list) { out.push(`</${list}>`); list = null; }
      rows = rows || [];
      rows.push(cells);
      continue;
    }
    const bullet = /^- /.test(line), numbered = /^\d+\. /.test(line);
    if (bullet || numbered) {
      const kind = bullet ? "ul" : "ol";
      if (rows) close();
      if (list !== kind) { if (list) out.push(`</${list}>`); out.push(`<${kind}>`); list = kind; }
      out.push(`<li>${inline(line.replace(/^(- |\d+\. )/, ""))}`);
      continue;
    }
    if (/^ {2,3}\S/.test(line) && list) { out[out.length - 1] += " " + inline(line.trim()); continue; }
    close();
    if (/^# /.test(line)) continue;
    if (/^## /.test(line)) out.push(`<h3>${inline(line.slice(3))}</h3>`);
    else if (/^_.*_$/.test(line.trim())) out.push(`<p class="note">${inline(line.trim().slice(1, -1))}</p>`);
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  close();
  return out.join("\n");
}

// ---- the picture of a morning: the Asia box, the three boxes, the 5m candles, the lines, the touch
function morningSvg(candles, clock, got, { w = 720, h = 250, small = false, holes = [] } = {}) {
  const padL = small ? 6 : 8, padR = small ? 6 : 8, top = small ? 18 : 30, bot = small ? 18 : 34;
  const t0 = clock.asiaFrom, t1 = clock.nyOpen;
  const x = (t) => padL + ((t - t0) / (t1 - t0)) * (w - padL - padR);
  const his = candles.map((c) => c.h), los = candles.map((c) => c.l);
  let hi = Math.max(...his, got.high ?? -Infinity), lo = Math.min(...los, got.low ?? Infinity);
  const m = (hi - lo) * 0.08 || 1; hi += m; lo -= m;
  const y = (p) => top + ((hi - p) / (hi - lo)) * (h - top - bot);
  const f = (v) => v.toFixed(1);
  const parts = [];
  // the boxes of the morning
  const bands = [["Asia", clock.asiaFrom, clock.asiaTo, "asia"], ["Early", clock.asiaTo, clock.londonFrom, "b1"], ["London", clock.londonFrom, clock.londonTo, "b2"], ["Late", clock.londonTo, clock.nyOpen, "b1"]];
  for (const [name, a, b, cls] of bands) {
    parts.push(`<rect class="${cls}${got.box && name.toLowerCase() === got.box ? " on" : ""}" x="${f(x(a))}" y="${top - (small ? 4 : 8)}" width="${f(x(b) - x(a))}" height="${f(h - top - bot + (small ? 8 : 16))}"/>`);
    parts.push(`<text class="${small ? "t sm" : "t"}" x="${f((x(a) + x(b)) / 2)}" y="${small ? 12 : 18}" text-anchor="middle">${name}</text>`);
  }
  for (const [a, b] of holes) parts.push(`<rect class="hole" x="${f(x(a))}" y="${top}" width="${f(Math.max(2, x(b) - x(a)))}" height="${f(h - top - bot)}"/>`);
  // the Asia lines: alive in blue until the touch, then grey dashes
  const end = got.at ?? t1;
  for (const [side, p] of [["high", got.high], ["low", got.low]]) {
    if (p == null) continue;
    const taken = got.at != null && (got.side === side || got.side === null);
    parts.push(`<path class="line" d="M${f(x(clock.asiaTo))} ${f(y(p))}H${f(x(taken ? end : t1))}"/>`);
    if (taken) parts.push(`<path class="dead" d="M${f(x(end))} ${f(y(p))}H${f(x(t1))}"/>`);
  }
  // the candles, high to low. A small picture draws the closes as one line, and a bar only where a candle reached
  // well beyond its neighbours, so a hand-made minute shows and a quiet day stays one line
  if (small) {
    const ranges = candles.map((c) => c.h - c.l).sort((a, b) => a - b), med = ranges[Math.floor(ranges.length / 2)] || 0;
    let d = "", prev = null;
    for (const c of candles) { const cx = x(c.t + 150000); d += `${prev !== null && c.t - prev > 300000 ? "M" : d ? "L" : "M"}${f(cx)} ${f(y(c.c))}`; prev = c.t; }
    parts.push(`<path class="close" d="${d}"/>`);
    for (const c of candles) if (c.h - c.l > 2 * med + 1e-9) parts.push(`<path class="up" d="M${f(x(c.t + 150000))} ${f(y(c.h))}V${f(y(c.l))}"/>`);
  } else {
    for (const c of candles) {
      const cx = x(c.t + 150000);
      parts.push(`<path class="${c.c >= c.o ? "up" : "dn"}" d="M${f(cx)} ${f(y(c.h))}V${f(y(c.l))}"/>`);
    }
    for (const [side, p] of [["high", got.high], ["low", got.low]]) if (p != null) parts.push(`<text class="t ac" x="${f(x(clock.asiaTo) - 4)}" y="${f(y(p) + (side === "high" ? -6 : 16))}" text-anchor="end">Asia ${side} ${esc(num(p))}</text>`);
  }
  if (got.at != null) {
    const p = got.side === "high" ? got.high : got.side === "low" ? got.low : (got.high + got.low) / 2;
    parts.push(`<circle class="touch" cx="${f(x(got.at))}" cy="${f(y(p))}" r="${small ? 3.5 : 5}"/>`);
  }
  if (!small) {
    for (const t of [clock.asiaFrom, clock.asiaTo, clock.londonFrom, clock.londonTo, clock.nyOpen]) {
      parts.push(`<path class="tick" d="M${f(x(t))} ${h - bot + 8}v6"/><text class="t m" x="${f(Math.min(w - 22, Math.max(22, x(t))))}" y="${h - 6}" text-anchor="middle">${hm(t)}</text>`);
    }
  }
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(got.box ? BOX[got.box] : "a morning")}">${parts.join("")}</svg>`;
}

function family(s, card) {
  if (!s) return notRun("The family sheet");
  const ms = s.mornings.map((m) => {
    const g = m.got;
    const what = g.at == null ? BOX[g.box] : `${g.side === null ? "both lines" : `the Asia ${g.side}`} taken at ${hm(g.at)}, known at ${hm(g.knownAt)}`;
    const extra = g.atLondonOpen ? `. At the London open price was ${g.atLondonOpen}` : "";
    return `<figure><div class="scroll wide">${morningSvg(m.candles, m.clock, g)}</div><figcaption><b>${esc(m.coin)}, ${esc(m.date)}: ${esc(BOX[g.box] || g.box)}.</b> Asia ${num(g.low)} to ${num(g.high)}, ${esc(what)}${esc(extra)}.${g.tags.length ? ` Tags: ${esc(g.tags.join(", "))}.` : ""}</figcaption></figure>`;
  }).join("");
  const agree = (k) => k.got.box === k.want.box && (!("side" in k.want) || k.got.side === k.want.side) && (!k.want.tag || k.got.tags.includes(k.want.tag)) && (!("tradable" in k.want) || k.got.tradable === k.want.tradable);
  const right = s.hand.filter(agree).length;
  const cases = s.hand.map((k) => `<div class="case"><p class="cid">${esc(k.id)} <span class="${agree(k) ? "ok" : "bad"}">${agree(k) ? "answers as written" : "does not answer as written"}</span></p>${morningSvg(k.candles, s.handClock, k.got, { w: 300, h: 120, small: true, holes: k.holes })}<p>${esc(k.words)}</p><p class="m">${esc(k.says)}</p><p class="got">The map: ${esc(BOX[k.got.box] || k.got.box)}${k.got.side ? `, ${esc(k.got.side)} side` : ""}${k.got.at != null ? ` at ${hm(k.got.at)}` : ""}.${k.got.tags.length ? ` Tags: ${esc(k.got.tags.join(", "))}.` : ""}</p></div>`).join("");
  return `${stampLine(s)}
<p class="lead">Every morning falls in one box: the minute an Asia line is first touched decides it. Your three mornings, drawn from their 1m candles in 5m steps, from the Asia open to 15:30.</p>
${ms}
<h3>The hand-made cases: ${right} of ${s.hand.length} answer as written</h3>
<p>Asia made 100 to 110 on a quiet winter day. Each case changes a few minutes by hand, and its right answer was written in LAB.md before the map existed. Blue is a line still alive, grey dashes a line after its touch, the dot the touch, a grey band a silence of the exchange.</p>
<div class="cases">${cases}</div>
<p class="note">Cases M and N are about a trade, not a morning: a stop at 15:31 is a loss of 1R, counted, and a trade open at 23:59 ends at its target the next day. Both are tested on the strict player.</p>
<h3>The family card</h3>
<div class="card">${markdown(card)}</div>`;
}

function labSheet(s) {
  if (!s) return notRun("The lab sheet");
  const sp = s.split;
  return `${stampLine(s)}
<p>The history: ${num(s.span.markets)} markets (${num(s.span.spot)} spot, ${num(s.span.futures)} futures), from ${esc(s.span.first)} to ${esc(s.span.last)}, Berlin time. The last day every market holds whole: ${esc(s.span.lastWholeDay)}. ${num(s.youngMarkets.since2021_11)} markets began on 1 November 2021 or later.</p>
${table(["Part", "What", "Read"], [
    ["Study weeks", `${num(sp.study.weeks)}: ${num(sp.study.recent)} recent, ${num(sp.study.older)} older`, esc(sp.study.read)],
    ["Check weeks", `${num(sp.check.weeks)}: ${num(sp.check.recent)} recent, ${num(sp.check.older)} older`, esc(sp.check.read)],
    ["The blind year", `${esc(sp.blindYear.from)} to ${esc(sp.blindYear.to)}`, esc(sp.blindYear.read)],
    ["No part", `${esc(sp.noPart.from)} to ${esc(sp.noPart.to)}`, "no test counts a trade on them"],
    ["The newest days", `from ${esc(sp.newestDays.from)}`, esc(sp.newestDays.read)],
  ])}
<p>The silences of the exchange: ${num(s.silences.count)} in all. ${esc(s.silences.rule)}.</p>`;
}

function mornings(s) {
  if (!s) return notRun("The three mornings");
  const rows = s.mornings.map((m) => [esc(`${m.coin} ${m.day}`), `${num(m.asia.own.low)} to ${num(m.asia.own.high)}`,
    ...["high", "low"].map((side) => { const t = m.taken[side]; return t.at ? `${esc(t.at.slice(11))}, engine ${esc((t.engine || "never").slice(11))}. ${esc(t.box)}` : "not taken by 15:30"; })]);
  return `${stampLine(s)}<p>Each morning read twice, from the 1m candles alone and by the engine. Nothing after 15:30 is read.</p>
${table(["Morning", "Asia", "Asia high taken", "Asia low taken"], rows)}`;
}

function guard(s) {
  if (!s) return notRun("The guard");
  return `${stampLine(s)}${table(["Step", "Span", "The guard said"], s.asks.map((a) => [num(a.step), `${esc(a.from)} to ${esc(a.to)}`, esc(a.said)]))}`;
}

function rehearsal(s) {
  if (!s) return notRun("The rehearsal");
  const r = (x) => (x ? `${num(x.value)} (${num(x.low)} to ${num(x.high)})` : "none");
  return `${stampLine(s)}<p>Worlds of invented markets, each with its answer key. No number here goes in the family's results.</p>
${table(["World", "Found", "Each case to its key", "R a trade", "Before the Exam year", "In the Exam year"], s.worlds.map((w) => [esc(w.world), `${num(w.found)} of ${num(w.key)}`, w.exact ? "yes" : "no", r(w.all), r(w.beforeExam), r(w.exam)]))}
${table(["World", "Wanted", "Result"], (s.judged || []).map((j) => [esc(j.world), esc(j.want), j.pass ? "pass" : "fail"]))}`;
}

function pace(s) {
  if (!s) return notRun("The pace");
  return `${stampLine(s)}<p>One market, one year, one side: about ${num(s.estimate.perMarketYearPerSide)} seconds. The whole history holds ${num(s.estimate.marketYears.whole)} market years: about ${num(s.estimate.wholeMinutes)} minutes. The recent years: about ${num(s.estimate.recentMinutes)} minutes. ${esc(s.estimate.says)}.</p>`;
}

const LATER = [
  ["3", "See it, and count it"], ["4", "What price did, from the touch to 23:59"], ["5", "Mark the trade, and name the variants"], ["6", "Prove it"],
  ["7", "Play the accounts"], ["8", "The blind year, the bridge, then live"], ["9", "The family verdict, then the system"], ["10", "Live, accounts and payouts"], ["11", "Review, retire, improve"],
];

function main(argv) {
  const sheets = argv.includes("--sheets") ? argv[argv.indexOf("--sheets") + 1] : path.join(DATA_HOME, "lab", "sheets");
  const out = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : path.join(DATA_HOME, "lab", "report", "index.html");
  const read = (name) => { const f = path.join(sheets, name); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
  const inventory = fs.readFileSync(path.join(ROOT, "research/ideas/london/code-inventory.md"), "utf8");
  const card = fs.readFileSync(path.join(ROOT, "research/ideas/london/FAMILY-CARD.md"), "utf8");
  const st = stamp();
  const parts = [
    ["1", "Open the lab", `<h3>The history and the split</h3>${labSheet(read("1.2-history.json"))}<h3>Your three mornings, two readings</h3>${mornings(read("1.4-mornings.json"))}<h3>The guard refuses</h3>${guard(read("1.5-guard.json"))}<h3>The rehearsal, on invented markets</h3>${rehearsal(read("1.8-rehearsal.json"))}<h3>The pace of a backtest</h3>${pace(read("1.9-pace.json"))}<h3>What the code holds, and the whole road</h3><div class="card">${markdown(inventory)}</div>`],
    ["2", "Say the family", family(read("2-family.json"), card)],
    ...LATER.map(([n, t]) => [n, t, notRun(`Part ${n}`)]),
  ];
  const later = (body) => /^<p class="none">/.test(body);
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>London family report</title>
<meta name="claude:search" content="The lab report of one trading idea, the London family: an Asia line is taken, then the trader trades. Each step of the lab fills its part with real numbers and pictures read from saved sheets. Charts of single mornings with the Asia box, the three setups and the touch.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400..800&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#121417);--ink:light-dark(#17191c,#e7e9ec);--soft:light-dark(#59616d,#a3aab5);--rule:light-dark(#dde1e6,#2e333a);--tint:light-dark(#f2f4f6,#1c2025);--ac:light-dark(#1a5fc0,#82b4f6);--bad:light-dark(#b3261e,#f2938c)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 "Source Sans 3",system-ui,sans-serif;overflow-x:clip}
main{max-width:1060px;margin:0 auto;padding:0 max(16px,4vw) 80px}
h1{font-size:clamp(34px,5vw,52px);line-height:1.05;letter-spacing:-.02em;font-weight:800;margin:56px 0 0}
.lede{font-size:21px;color:var(--soft);margin:14px 0 0;max-width:34em}
nav{display:flex;flex-wrap:wrap;gap:6px;margin:28px 0 0;padding:12px 0 0;border-top:3px solid var(--ink)}
nav a{display:grid;place-items:center;min-width:44px;height:44px;padding:0 8px;border-radius:22px;border:1.5px solid var(--rule);color:var(--soft);font-weight:700;text-decoration:none}
nav a.done{border-color:var(--ink);color:var(--ink)}
section{position:relative;padding:40px 0 8px 64px}
section::before{content:"";position:absolute;left:24px;top:0;bottom:0;width:3px;background:var(--ink)}
.n{position:absolute;left:0;top:40px;width:51px;height:51px;border-radius:50%;background:var(--bg);border:3px solid var(--ink);display:grid;place-items:center;font-size:22px;font-weight:800}
section.later .n{border-color:var(--rule);color:var(--soft)}section.later::before{background:var(--rule)}
h2{font-size:clamp(26px,3.4vw,34px);line-height:1.12;font-weight:800;margin:6px 0 0}
h3{font-size:20px;margin:30px 0 8px}
p{margin:8px 0;max-width:42em}.lead{font-size:20px}
.stamp,.m,.note{color:var(--soft);font-size:15px}
.none{color:var(--soft);font-style:italic}
.scroll{overflow-x:auto;margin:10px 0 16px}.wide svg{min-width:560px}
table{border-collapse:collapse;font-size:15px}td,th{border-bottom:1px solid var(--rule);padding:6px 10px;text-align:left;vertical-align:top}th{font-weight:700;border-bottom:1.5px solid var(--ink)}
code{font-size:.86em;background:var(--tint);padding:1px 5px;border-radius:4px;overflow-wrap:anywhere}
.card{border:1.5px solid var(--ink);border-radius:10px;padding:4px 20px 12px;margin:12px 0}
.card h3{font-size:18px;margin:20px 0 6px}
ul,ol{padding-left:1.3em;max-width:42em}li{margin:6px 0}
figure{margin:20px 0}figcaption{color:var(--soft);font-size:15.5px;margin-top:6px;max-width:44em}figcaption b{color:var(--ink)}
svg{display:block;width:100%;height:auto}
svg .asia{fill:var(--tint)}svg .b1{fill:transparent}svg .b2{fill:var(--tint);fill-opacity:.5}svg .on{fill:var(--ac);fill-opacity:.1}
svg .t{font:15px "Source Sans 3",sans-serif;fill:var(--soft)}svg .sm{font-size:13px}svg .ac{fill:var(--ac)}svg .close{stroke:var(--ink);stroke-width:1.4;fill:none;opacity:.7}svg .m{fill:var(--soft)}
svg .line{stroke:var(--ac);stroke-width:2;fill:none}svg .dead{stroke:var(--soft);stroke-width:1.25;stroke-dasharray:4 3;fill:none}
svg .up,svg .dn{stroke:var(--ink);stroke-width:1.4;fill:none;opacity:.75}svg .dn{opacity:.45}
svg .touch{fill:var(--ac);stroke:var(--bg);stroke-width:1.5}svg .tick{stroke:var(--soft)}svg .hole{fill:var(--soft);fill-opacity:.35}
.cases{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:22px 24px;margin-top:14px}
.case p{font-size:15px;margin:4px 0}.cid{font-weight:800;font-size:17px!important}.cid span{font-weight:600;font-size:13.5px;margin-left:6px}
.ok{color:var(--ac)}.bad{color:var(--bad)}.got{font-weight:600}
@media(max-width:640px){section{padding-left:44px}section::before{left:15px}.n{width:33px;height:33px;font-size:16px;border-width:2.5px}}
</style></head><body><main>
<h1>The London family: the lab report</h1>
<p class="lede">An Asia line is taken. Then you trade. Each step of the lab fills its part with your real numbers. A part not run yet says so, and shows no number.</p>
<p class="stamp">Built ${esc(st.made.slice(0, 16).replace("T", " "))} UTC from the saved sheets, commit ${esc(st.commit || "not known")}. Every clock time is Berlin time. Everything is in R.</p>
<nav>${parts.map(([n, , body]) => `<a href="#part-${n}" class="${later(body) ? "" : "done"}">${n}</a>`).join("")}</nav>
${parts.map(([n, h, body]) => `<section id="part-${n}" class="${later(body) ? "later" : ""}"><div class="n">${n}</div><h2>${esc(h)}</h2>\n${body}</section>`).join("\n")}
</main></body></html>
`;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`the report: ${out}`);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { markdown, morningSvg };
