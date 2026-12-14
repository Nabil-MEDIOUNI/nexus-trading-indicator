// The parts of the family report that the lab fills (LAB.md, What the lab makes). The page is the trader's own mock
// (research/lab/report/mock.html, his page "Nexus: one idea, the whole cycle"), part by part, with his real numbers in
// place of the invented ones. Each function takes the saved sheets and returns HTML in the mock's own classes and
// drawings. A part not run yet keeps its headings and says by which step it is filled. Every number is read from a
// sheet, none is typed here.
"use strict";

// Checkpoint 1 as the plan writes it: a setup goes on when one group differs from a normal minute, clear of luck, in
// three of the four recent years. All its cases going on is one way, a group is the other
const goesOn = (c1) => Boolean(c1.allCasesGoOn || c1.groupsThatGoOn.length);
const cpWord = (c1) => (c1.allCasesGoOn ? `goes on, all cases and ${num(c1.groupsThatGoOn.length)} groups` : c1.groupsThatGoOn.length ? `goes on, ${num(c1.groupsThatGoOn.length)} groups, not all cases` : "does not go on");

// the trader's word on each setup (4.3), from the lab's answers. Before it is given, a box says what it is waiting for
const wordOf = (w) => {
  if (!w) return tbd("Your word for each setup: go on with the reversal, the continuation or both, add one context, or park. Nothing is parked without your word.");
  const said = Object.entries(w.words).map(([name, x]) => `${esc(name)}: ${x.word === "go on" ? `goes on, with ${x.with.map((v) => (v === "reversal" ? "the reversal" : "the continuation")).join(" and ")}` : esc(x.word)}`);
  const day = new Date(Math.max(...Object.values(w.words).map((x) => x.at))).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/Berlin" });
  return `<div class="gate cp"><p><b>Your word, ${esc(day)}.</b> ${said.join(". ")}.</p><p class="got">Next: blind batch 1 for each setup, then Step 5 marks the trade.</p></div>`;
};

const { berlin } = require("./clocks.js");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (x) => (x == null ? "not known" : typeof x === "number" ? x.toLocaleString("en-GB") : esc(x));
const pc = (x) => (x == null ? "not known" : String(Math.round(x * 100)));
const r1 = (x) => Math.round(x * 10) / 10;
const fx = (x, d = 2) => (x == null ? "not known" : Number(x).toFixed(d));
const SETUPS = [["early", "Early Sweep"], ["london", "London Sweep"], ["late", "Late Sweep"]];
const BIAS = { with: "With the touch", against: "Against the touch", mixed: "Mixed" };
const HZ = [["m30", "After 30 minutes"], ["h1", "After 1 hour"], ["h3", "After 3 hours"], ["ny", "By 15:30"], ["end", "By 23:59"]];

const table = (head, rows) => `<div class="rtable"><table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
const stampOf = (s) => `<p class="note">Read from the sheet "${esc(s.sheet)}", made ${esc(String(s.made).slice(0, 16).replace("T", " "))} UTC, commit ${esc(s.commit || "not known")}${s.uncommitted ? ", with changes not yet committed" : ""}.</p>`;
const tbd = (what) => `<div class="tbd"><p><b>To be determined.</b> ${esc(what)}</p></div>`;
const svg = (h, label, body) => `<svg viewBox="0 0 360 ${h}" role="img" aria-label="${esc(label)}">${body}</svg>`;
const fig = (svgHtml, caption, hero) => `<figure class="pic${hero ? " hero" : ""}"><div class="pic-scroll">${svgHtml}</div><figcaption>${esc(caption)}</figcaption></figure>`;
const t = (x, y, s, cls = "sm", anchor) => `<text class="${cls}" x="${r1(x)}" y="${r1(y)}"${anchor ? ` text-anchor="${anchor}"` : ""}>${esc(s)}</text>`;

// ---------------------------------------------------------------- the page's own pieces: the mock's sections split
// a section of the mock: its opening (through the plan's line) and its blocks, one for each h3 (the first holds the lead)
function sectionOf(html, id) {
  const at = html.indexOf(`id="${id}" data-where`);
  if (at < 0) throw new Error(`no part ${id} in the mock`);
  const start = html.lastIndexOf("<section", at), end = html.indexOf("</section>", at) + "</section>".length;
  const sec = html.slice(start, end);
  const plan = sec.indexOf('<p class="plan">'), headEnd = sec.indexOf("</p>", plan) + 4;
  const tail = "</div></section>";
  const body = sec.slice(headEnd, sec.length - tail.length);
  const parts = body.split(/(?=<h3>)/);
  const blocks = parts.map((p) => { const m = p.match(/^<h3>([\s\S]*?)<\/h3>/); return { h3: m ? m[1] : null, html: p }; });
  return { start, end, head: sec.slice(0, headEnd), blocks, tail };
}
const join = (s) => s.head + s.blocks.map((b) => b.html).join("") + s.tail;
const setBlock = (s, h3, html) => { const b = s.blocks.find((x) => x.h3 === h3); if (!b) throw new Error(`no block "${h3}"`); b.html = `<h3>${h3}</h3>${html}`; };
const leadOf = (s) => { const m = s.blocks[0].html.match(/<p class="lead">[\s\S]*?<\/p>/); return m ? m[0] : ""; };

// a part not run yet: its lead and its headings stay, each heading says which step fills it
function notRunPart(html, id, step, why) {
  const s = sectionOf(html, id);
  const blocks = [{ h3: null, html: `${leadOf(s)}${tbd(`${why} This part is filled by Step ${step} of the plan. Until then it shows no number.`)}` }];
  for (const b of s.blocks.slice(1)) if (b.h3 && !/^Why it is done this way/.test(b.h3)) { const h = b.h3.replace(/ of the mock$/, ""); blocks.push({ h3: h, html: `<h3>${h}</h3><p class="tbd-line">To be determined by Step ${step}.</p>` }); }
  return join({ ...s, blocks });
}

// ---------------------------------------------------------------- drawings, in the mock's pen
// one row of three bars out of 100: reversed first (blue), continued first (ink), neither (tint), as the mock draws them
function bar3(y, h, back, on, rest) {
  const W = 330, x0 = 14, gap = 2;
  const a = W * back, b = W * on, c = Math.max(0, W - a - b - 2 * gap);
  const cell = (x, w, cls, v, inv) => (w <= 0 ? "" : `<rect class="${cls}" x="${r1(x)}" y="${y}" width="${r1(w)}" height="${h}" rx="2"/>${w >= 22 ? t(x + w / 2, y + h / 2 + 5, pc(v), `sm b${inv ? " inv" : ""}`, "middle") : ""}`);
  return cell(x0, a, "fa", back, true) + cell(x0 + a + gap, b, "fk", on, true) + cell(x0 + a + b + 2 * gap, c, "fto", rest, false);
}
const legend3 = (y, neither = "neither yet") => `<rect class="fa" x="14" y="${y}" width="14" height="12" rx="2"/>${t(34, y + 12, "came back first: reversed")}<rect class="fk" x="14" y="${y + 20}" width="14" height="12" rx="2"/>${t(34, y + 32, "went on first: continued")}<rect class="fto" x="14" y="${y + 40}" width="14" height="12" rx="2"/>${t(34, y + 52, neither)}`;
const restOf = (sh) => Math.max(0, 1 - (sh.on ? sh.on.value : 0) - (sh.back ? sh.back.value : 0));

function whichFirstSvg(name, w) {
  let y = 46, body = t(14, 20, `${name}: which came first`, "b");
  for (const [h, words] of HZ) {
    const sh = w.whichCameFirst[h];
    body += t(14, y, words) + bar3(y + 6, 28, sh.back.value, sh.on.value, restOf(sh));
    y += 62;
  }
  body += `<path class="r2" d="M14 ${y - 14}L346 ${y - 14}"/>` + legend3(y - 4);
  body += t(14, y + 72, `${num(w.cases)} cases on ${num(w.days)} days, from the touch.`, "m sm");
  return svg(y + 86, `${name}, which came first, out of 100 cases, after 30 minutes, 1 hour, 3 hours, by 15:30 and by 23:59. ${HZ.map(([h, words]) => `${words}: came back first ${pc(w.whichCameFirst[h].back.value)}, went on first ${pc(w.whichCameFirst[h].on.value)}.`).join(" ")}`, body);
}

// the sample of single mornings: 90 real paths from the touch to 23:59, every 5 minutes, in Asia ranges, beyond up
function pathsSvg(name, w) {
  const P = w.paths || [], X0 = 44, X1 = 340, Y0 = 166, K = 74, CLAMP = 1.25;
  const maxN = Math.max(...P.map((p) => p.closes.length), 2) - 1;
  const xOf = (i) => X0 + ((X1 - X0) * i) / maxN, yOf = (v) => Y0 - K * Math.max(-CLAMP, Math.min(CLAMP, v));
  const cls = { back: "ap", on: "kp" };
  const order = (p) => (p.first === "back" ? 2 : p.first === "on" ? 1 : 0);
  let body = t(14, 20, `${name}: single mornings, to 23:59`, "b") + t(14, 40, `${P.length} real cases of the Study weeks, picked by a seed`, "m sm");
  body += `<path class="s" d="M${X0} ${Y0}L${X1} ${Y0}"/><path class="s d" d="M${X0} ${Y0 - K / 4}L${X1} ${Y0 - K / 4}"/><path class="s d" d="M${X0} ${Y0 + K / 4}L${X1} ${Y0 + K / 4}"/>`;
  for (const p of [...P].sort((a, b) => order(a) - order(b))) body += `<path class="${cls[p.first] || "gp"}" d="${p.closes.map((v, i) => `${i ? "L" : "M"}${r1(xOf(i))} ${r1(yOf(v))}`).join("")}"/>`;
  body += `<circle class="fa" cx="${X0}" cy="${Y0}" r="4.5"/>`;
  body += t(36, Y0 - K + 5, "+1", "m sm", "end") + t(36, Y0 + 5, "0", "m sm", "end") + t(36, Y0 + K + 5, "-1", "m sm", "end");
  body += t(X1, Y0 - K * CLAMP - 8, "price went on", "m sm", "end") + t(X1, Y0 + K * CLAMP + 18, "price came back inside", "m sm", "end");
  const ticks = [[0, "the touch", "start"], [Math.round(maxN / 2), `${Math.round((maxN * 5) / 120)} h`, "middle"], [maxN, `${Math.round((maxN * 5) / 60)} h`, "end"]];
  for (const [i, s, a] of ticks) body += `<path class="s" d="M${r1(xOf(i))} 284L${r1(xOf(i))} 290"/>` + t(xOf(i), 306, s, "m sm", a);
  const n = (k) => P.filter((p) => p.first === k).length;
  body += `<path class="ap lg" d="M14 329L38 329"/>${t(44, 334, `came back first: ${n("back")} of ${P.length}`, "sm b ac")}<path class="kp lg" d="M14 350L38 350"/>${t(44, 355, `went on first: ${n("on")} of ${P.length}`, "sm b")}<path class="gp lg" d="M14 371L38 371"/>${t(44, 376, `neither by 23:59: ${P.length - n("on") - n("back")} of ${P.length}`)}<path class="s d" d="M14 392L38 392"/>${t(44, 397, "a quarter of the Asia range, each way")}`;
  body += t(14, 418, "Past 1.25 ranges a path is drawn at the edge.", "m sm");
  return svg(432, `${P.length} real paths of ${name}, each from the touch to 23:59, in Asia ranges, beyond the line up. Came back first: ${n("back")}. Went on first: ${n("on")}.`, body);
}

// the fan: the middle path and the bands of half and 80 in 100, with a normal minute's 10, 50 and 90 at the horizons
function fanSvg(name, w) {
  const F = w.fan || [], X0 = 44, X1 = 340, Y0 = 150, K = 64;
  const maxM = F.length ? F[F.length - 1].minute : 1;
  const xOf = (m) => X0 + ((X1 - X0) * m) / maxM, yOf = (v) => Y0 - K * Math.max(-1.5, Math.min(1.5, v));
  const band = (lo, hi, cls) => `<path class="${cls}" d="${F.map((f, i) => `${i ? "L" : "M"}${r1(xOf(f.minute))} ${r1(yOf(f[hi]))}`).join("")}${[...F].reverse().map((f) => `L${r1(xOf(f.minute))} ${r1(yOf(f[lo]))}`).join("")}Z"/>`;
  let body = t(14, 20, `${name}: the cases as bands`, "b");
  body += band("p10", "p90", "b80") + band("p25", "p75", "b50");
  body += `<path class="s" d="M${X0} ${Y0}L${X1} ${Y0}"/>`;
  body += `<path class="k" d="${F.map((f, i) => `${i ? "L" : "M"}${r1(xOf(f.minute))} ${r1(yOf(f.p50))}`).join("")}"/>`;
  // a normal minute: its 10 and 90 in 100 at the horizons it was read at, as dashes
  const at = { m30: 30, h1: 60, h3: 180 };
  for (const [h, m] of Object.entries(at)) { const n = w.normalAt[h]; if (!n || m > maxM) continue; body += `<path class="s d" d="M${r1(xOf(m))} ${r1(yOf(n.p90))}L${r1(xOf(m))} ${r1(yOf(n.p10))}"/>`; }
  body += `<circle class="fa" cx="${X0}" cy="${Y0}" r="4.5"/>`;
  body += t(36, Y0 - K + 5, "+1", "m sm", "end") + t(36, Y0 + 5, "0", "m sm", "end") + t(36, Y0 + K + 5, "-1", "m sm", "end");
  for (const [m, s, a] of [[60, "1 h", "middle"], [180, "3 h", "middle"], [maxM, `${Math.round(maxM / 60)} h`, "end"]]) if (m <= maxM) body += `<path class="s" d="M${r1(xOf(m))} 254L${r1(xOf(m))} 260"/>` + t(xOf(m), 276, s, "m sm", a);
  body += t(X1, 44, "price went on", "m sm", "end") + t(52, 246, "price came back inside", "m sm");
  body += `<path class="k" d="M14 297L38 297"/>${t(44, 302, "the middle path")}<rect class="b50" x="180" y="290" width="24" height="12" rx="0"/>${t(210, 302, "half of the cases")}<rect class="b80" x="14" y="311" width="24" height="12" rx="0"/>${t(44, 323, "80 in 100")}<path class="s d" d="M192 311L192 325"/>${t(210, 323, "a normal minute")}`;
  body += t(14, 344, "Drawn while 30 paths or more are left.", "m sm");
  return svg(358, `The fan of ${name}: the middle path and the bands that held half and 80 in 100 of the cases, from the touch, in Asia ranges, beside a normal minute of the same hours.`, body);
}

// how far price went each way: the middle case and the half around it, by 15:30 and by 23:59
function howFarSvg(name, w) {
  const X0 = 104, X1 = 336, MAX = 2, xOf = (v) => X0 + ((X1 - X0) * Math.min(v, MAX)) / MAX;
  const row = (y, label, q, cls, dot) => `${t(14, y + 5, label, "m sm")}<path class="r2" d="M${X0} ${y}L${X1} ${y}"/><path class="${cls}" d="M${r1(xOf(q.half[0]))} ${y}L${r1(xOf(q.half[1]))} ${y}"/><circle class="${dot}" cx="${r1(xOf(q.middle))}" cy="${y}" r="5.5"/><circle class="fp" cx="${r1(xOf(q.middle))}" cy="${y}" r="2"/>`;
  let body = t(14, 20, `${name}: how far price went, each way`, "b"), y = 50;
  for (const [k, words] of [["by15_30", "By 15:30"], ["by23_59", "By 23:59"]]) {
    body += t(14, y, words, "sm b") + row(y + 20, "went on", w.howFar.beyond[k], "k3", "fk") + row(y + 40, "came back", w.howFar.inside[k], "a", "fa");
    y += 74;
  }
  for (const v of [0, 1, 2]) body += `<path class="s" d="M${r1(xOf(v))} ${y - 14}L${r1(xOf(v))} ${y - 8}"/>` + t(xOf(v), y + 8, String(v), "m sm", "middle");
  body += t(14, y + 8, "Asia ranges", "m sm");
  body += `<path class="k3" d="M14 ${y + 27}L38 ${y + 27}"/><circle class="fk" cx="26" cy="${y + 27}" r="5.5"/><circle class="fp" cx="26" cy="${y + 27}" r="2"/>${t(44, y + 32, "half of the cases, and the middle one")}`;
  body += t(14, y + 54, "Measured from the line that was taken.", "m sm");
  return svg(y + 66, `${name}, how far price went from the line, in Asia ranges. By 15:30 it went on ${fx(w.howFar.beyond.by15_30.middle)} at the middle and came back ${fx(w.howFar.inside.by15_30.middle)}. By 23:59: ${fx(w.howFar.beyond.by23_59.middle)} and ${fx(w.howFar.inside.by23_59.middle)}.`, body);
}

// a split's groups, each as one row of bars by 23:59, with a normal minute of the same days beside it in words
function groupsSvg(title, sub, groups) {
  let body = t(14, 20, title, "b") + t(14, 40, sub, "m sm"), y = 66;
  for (const g of groups) {
    const sh = g.shares.end;
    body += t(14, y, `${BIAS[g.label] || g.label}: ${num(g.cases)} cases`, "sm b") + (g.checkpoint.goesOn ? t(346, y, "differs", "sm b ac", "end") : "");
    body += bar3(y + 7, 24, sh.back.value, sh.on.value, restOf(sh));
    body += t(14, y + 48, `A normal minute of the same days went on first ${pc(g.checkpoint.normal.end.on.value)}.`, "m sm");
    y += 80;
  }
  body += `<path class="r2" d="M14 ${y - 12}L346 ${y - 12}"/>` + legend3(y - 2, "neither by 23:59");
  return svg(y + 58, `${title}. ${groups.map((g) => `${g.label}: came back first ${pc(g.shares.end.back.value)}, went on first ${pc(g.shares.end.on.value)}, out of 100 by 23:59.`).join(" ")}`, body);
}

function threeSvg(sheets) {
  let body = t(14, 20, "Three setups, three sheets", "b") + t(14, 40, "which came first by 23:59, out of 100 cases", "m sm"), y = 66;
  for (const [key, name] of SETUPS) {
    const w = sheets[key].whole.fromTheLine, sh = w.whichCameFirst.end, nm = w.comparisons.normal.end;
    body += t(14, y, name, "sm b") + t(346, y, "your word: to be given", "sm b ac", "end");
    body += bar3(y + 7, 24, sh.back.value, sh.on.value, restOf(sh));
    body += t(14, y + 48, `A normal minute of its hours: went on ${pc(nm.on.value)}, came back ${pc(nm.back.value)}.`, "m sm");
    y += 80;
  }
  body += `<path class="r2" d="M14 ${y - 12}L346 ${y - 12}"/>` + legend3(y - 2, "neither by 23:59");
  return svg(y + 58, `The three setups by 23:59. ${SETUPS.map(([k, n]) => `${n}: came back first ${pc(sheets[k].whole.fromTheLine.whichCameFirst.end.back.value)}, went on first ${pc(sheets[k].whole.fromTheLine.whichCameFirst.end.on.value)}.`).join(" ")}`, body);
}

// the year check: each recent year beside what the other years said, as the plan reads it
function yearRows(w) {
  return table(["Year", "Cases", "Days", "Held", "The bands that held"], w.yearCheck.years.map((y) => [esc(y.year), num(y.cases), num(y.days), y.holds ? "yes" : "no", y.bands ? y.bands.map((b) => `${esc({ m30: "30 minutes", h1: "1 hour", ny: "15:30", end: "23:59" }[b.at] || b.at)}: ${pc(b.inside)} in 100 inside${b.holds ? "" : ", no"}`).join(", ") : ""]));
}

// ---------------------------------------------------------------- Part 0: the hero of the four boxes, from the map
function heroSvg(c) {
  const b = c.parts.study.boxes, all = c.parts.study.mornings;
  const W = 332, e = b.early.per100 / 100, l = b.london.per100 / 100, la = b.late.per100 / 100, ins = b.inside.per100 / 100;
  const xL = 14 + W * e, xLa = xL + W * l, xI = xLa + W * la;
  const n = (v) => Math.round(v);
  let body = t(14, 20, "Every morning falls in one box", "b") + t(14, 40, "out of 100 mornings of the Study weeks, every market", "m sm");
  body += t(14, 68, "Before the open, 06:00 to 08:00") + `<rect class="fst" x="14" y="76" width="${r1(W * e)}" height="30" rx="3"/>` + t(14 + (W * e) / 2, 96, "Early Sweep", "sm b", "middle") + `<rect class="bx" x="${r1(xL)}" y="76" width="${r1(346 - xL)}" height="30" rx="3"/>` + t((xL + 346) / 2, 96, `alive: ${n(100 - b.early.per100)}`, "m sm", "middle");
  body += t(14, 124, `${n(b.early.per100)} mornings`) + `<path class="s d" d="M${r1(xL)} 106L${r1(xL)} 156"/>` + (xL + 170 < 346 ? t(xL + 7, 148, "London, 08:00 to 11:00") : t(xL - 6, 148, "London, 08:00 to 11:00", "sm", "end"));
  body += `<rect class="fa" x="${r1(xL)}" y="156" width="${r1(W * l)}" height="30" rx="3"/>` + t(xL + (W * l) / 2, 176, W * l >= 100 ? "London Sweep" : "London", "sm b inv", "middle") + `<rect class="bx" x="${r1(xLa)}" y="156" width="${r1(346 - xLa)}" height="30" rx="3"/>`;
  body += t(xL, 204, `${n(b.london.per100)} mornings`) + `<path class="s d" d="M${r1(xLa)} 186L${r1(xLa)} 236"/>` + t(xLa - 6, 228, "After London, 11:00 to 15:30", "sm", "end");
  body += `<rect class="fst" x="${r1(xLa)}" y="236" width="${r1(W * la)}" height="30" rx="3"/><rect class="bx" x="${r1(xI)}" y="236" width="${r1(W * ins)}" height="30" rx="3"/>`;
  body += `<path class="s" d="M${r1(xLa + (W * la) / 2)} 266L${r1(xLa + (W * la) / 2)} 276"/>` + t(xLa + (W * la) / 2 + 6, 290, `Late Sweep: ${n(b.late.per100)} mornings`, "sm b", "end");
  body += `<path class="s" d="M${r1(xI + (W * ins) / 2)} 266L${r1(xI + (W * ins) / 2)} 296"/>` + t(346, 312, `no touch by 15:30: ${n(b.inside.per100)}`, "m sm", "end");
  body += t(14, 342, "Early Sweep: a line is taken before London opens.") + t(14, 362, "London Sweep: London is the first to take one.") + t(14, 382, "Late Sweep: the first touch comes after London.") + t(14, 408, `${num(all)} mornings of the Study weeks, counted.`, "m sm");
  return svg(434, `Three rows of bars, out of 100 mornings of the Study weeks, every market. An Asia line is first taken before the open on ${n(b.early.per100)}, in London on ${n(b.london.per100)}, after London on ${n(b.late.per100)}. No line is taken by 15:30 on ${n(b.inside.per100)}.`, body);
}

function part0(html, S) {
  const s = sectionOf(html, "start");
  const c = S["3.2-map-counted.json"];
  if (!c) { const b = s.blocks.find((x) => x.h3 === "The idea, as you said it"); b.html = b.html.replace(/<figure class="pic hero">[\s\S]*?<\/figure>/, `<div class="txt">${tbd("How the mornings fall in the boxes. Filled by Step 3, the count.")}</div>`); }
  if (c) {
    const b = s.blocks.find((x) => x.h3 === "The idea, as you said it");
    b.html = b.html.replace(/<figure class="pic hero">[\s\S]*?<\/figure>/, fig(heroSvg(c), `The three setups split the mornings by one question: when was an Asia line first taken? No morning is in two boxes, and none is lost. Read from your map of ${num(c.all.mornings)} mornings, made on ${String(c.mapMade).slice(0, 10)}.`, true));
  }
  return join(s);
}

// ---------------------------------------------------------------- Part 1: the road, and Step 1 in your data
function part1(html, S, extra) {
  const s = sectionOf(html, "road");
  // two lines of the road carry the mock's own numbers: they wait for the steps that make them
  for (const b of s.blocks) b.html = b.html.replace(/ In the mock that is about 32 trades\. Luck alone moves their average by 0\.40R\./, "").replace(/<li><b>What this mock shows\.<\/b>[\s\S]*?<\/li>/, "<li><b>What your count shows.</b> To be determined by Step 9, the family verdict.</li>");
  const h = S["1.2-history.json"];
  let mine = "";
  if (h) {
    const sp = h.split;
    mine += `<p>Your history holds ${num(h.span.markets)} markets, ${num(h.span.spot)} spot and ${num(h.span.futures)} futures, from ${esc(h.span.first)} to ${esc(h.span.last)}, Berlin time. ${num(h.youngMarkets.since2021_11)} of them began on 1 November 2021 or later.</p>`;
    mine += table(["Part", "Weeks", "What reads it"], [
      ["Study weeks", `${num(sp.study.weeks)}: ${num(sp.study.recent)} recent, ${num(sp.study.older)} older`, esc(sp.study.read)],
      ["Check weeks", `${num(sp.check.weeks)}: ${num(sp.check.recent)} recent, ${num(sp.check.older)} older`, esc(sp.check.read)],
      ["The blind year", `${esc(sp.blindYear.from)} to ${esc(sp.blindYear.to)}`, esc(sp.blindYear.read)],
      ["No part", `${esc(sp.noPart.from)} to ${esc(sp.noPart.to)}`, "no test counts a trade on them"],
      ["The newest days", `from ${esc(sp.newestDays.from)}`, esc(sp.newestDays.read)],
    ]);
    mine += `<p>The exchange's silences: ${num(h.silences.count)} in all (${esc(h.silences.rule)}).</p>${stampOf(h)}`;
  }
  mine += extra || "";
  s.blocks.push({ h3: "Step 1, in your data", html: `<h3>Step 1, in your data</h3>${mine || tbd("Step 1's sheets are not saved.")}` });
  return join(s);
}

// a hand-made case read as its test reads it (tests/family-map.test.js): the box, and the side, the tag, the place at
// 08:00, the minute it is known (Berlin) and whether it can be traded, where the case names them
function handAgrees(w, g) {
  if (!g || g.box !== w.box) return false;
  if ("side" in w && g.side !== w.side) return false;
  if (w.tag && !(g.tags || []).includes(w.tag)) return false;
  if (w.atLondonOpen && g.atLondonOpen !== w.atLondonOpen) return false;
  if (w.knownAt && berlin(g.knownAt) !== w.knownAt) return false;
  if ("tradable" in w && g.tradable !== w.tradable) return false;
  return true;
}

// ---------------------------------------------------------------- Part 2: say the family
function part2(html, S, card) {
  const s = sectionOf(html, "say");
  const f = S["2-family.json"];
  if (card) setBlock(s, "The family card", `<p>Your words, turned into the card on 13 December. It is fixed before any count. A change after a result is a new version.</p><div class="card"><p class="card-t">The family card<span>London</span></p><div class="card-md">${card}</div></div>`);
  if (f) {
    const ok = f.hand.filter((x) => handAgrees(x.want, x.got)).length;
    setBlock(s, "Hand-made cases pin the words", `<p>Each case is tiny and made by hand. Its right answer was written before the map ran. The map gave ${num(ok)} of ${num(f.hand.length)} as written.</p><dl class="pairs">${f.hand.map((x) => `<div><dt>${esc(x.id)}. ${esc(x.words)}</dt><dd>${esc(x.says)}</dd></div>`).join("")}</dl>${stampOf(f)}`);
    const m = f.mornings.map((x) => [esc(`${x.coin}, ${x.date}`), esc(x.got.box ? ({ early: "Early Sweep", london: "London Sweep", late: "Late Sweep", inside: "an inside morning" }[x.got.box] || x.got.box) : "no box"), esc(x.got.side || "none"), x.got.atLondonOpen ? esc(x.got.atLondonOpen) : ""]);
    s.blocks.splice(s.blocks.findIndex((b) => b.h3 === "The choices you make once"), 0, { h3: "Your three mornings", html: `<h3>Your three mornings</h3><p>The mornings you named, read by the map from their candles.</p>${table(["Morning", "Box", "Side", "At 08:00"], m)}` });
  }
  setBlock(s, "The choices you make once", `<p>Every choice is written in the family card above, with the date of your word. The plan lists each one with its default: <a href="#p-say">Step 2</a>.</p>`);
  return join(s);
}

// ---------------------------------------------------------------- Part 3: see it, and count it
function part3(html, S) {
  const s = sectionOf(html, "count");
  const ex = S["3.1-examples.json"], an = S["answers/3.1-examples.json"], g = S["3.4-gate1.json"], c = S["3.2-map-counted.json"], two = S["3.3-two-ways.json"], w = S["3.5-watch.json"];
  let out = leadOf(s);
  out += `<h3>The examples</h3>`;
  if (ex && an) {
    const ans = an.answers || {};
    const rows = SETUPS.map(([k, name]) => { const list = ex.examples.filter((e) => e.setup === k), yes = list.filter((e) => ans[e.id] && ans[e.id].answer === "yes").length, said = list.filter((e) => ans[e.id]).length, ag = g && g.setups[k].examples; return [esc(name), num(list.length), num(said), num(yes), num(said - yes), ag ? `${num(ag.agreed)} of ${num(ag.of)}` : "not known"]; });
    out += `<ul class="plain"><li><b>For each setup you saw 8 charts</b> on your own chart, each cut at its event: clear cases, near misses and hard cases.</li><li><b>You said yes or no to each, with why.</b> A near miss is meant to get a no. Every answer is kept, the earlier ones too.</li></ul>${table(["Setup", "Charts", "Answered", "Yes", "No", "Agreed with the map"], rows)}${stampOf(ex)}`;
  } else out += tbd("Your answers to the examples are not saved.");
  out += `<h3>The count</h3>`;
  if (c && g) {
    const per = (k) => c.parts.study.boxes[k];
    out += `<ul class="plain"><li><b>Every morning of the Study weeks:</b> ${num(c.parts.study.mornings)}. The map sorts them into four boxes: ${num(per("early").count)} Early Sweep, ${num(per("london").count)} London Sweep, ${num(per("late").count)} Late Sweep and ${num(per("inside").count)} inside.</li><li><b>Then each setup cleans its own box.</b> Thin cases and young markets are shown apart. They count in no gate.</li><li><b>Days matter more than cases.</b> When Bitcoin takes its Asia high, many coins take theirs in the same minutes.</li></ul>`;
    out += table(["Setup", "In the box", "Clean cases, Study", "Days", "Study, recent years", "Check, recent years", "A week"], SETUPS.map(([k, name]) => { const x = g.setups[k]; return [esc(name), num(x.study.steps[1].cases), num(x.study.clean.cases), num(x.study.clean.days), num(x.studyRecent.clean.cases), num(x.check.clean.cases), num(x.studyRecent.perWeek)]; }));
    const pass = SETUPS.map(([k, name]) => `${name} ${g.setups[k].gate1.passed ? "yes" : "no"}`).join(", ");
    out += `<div class="gate"><p><b>Gate 1.</b> For each setup: 8 of 8 examples. At least ${num(g.gate.cases)} clean cases on ${num(g.gate.days)} different days of the Study weeks, with the same in the Check weeks.</p><p class="got"><b>Your count:</b> ${SETUPS.map(([k, name]) => `${name}: ${num(g.setups[k].examples.agreed)} of ${num(g.setups[k].examples.of)} examples, ${num(g.setups[k].studyRecent.clean.cases)} clean cases in the recent Study weeks and ${num(g.setups[k].check.clean.cases)} in the Check weeks`).join(". ")}. ${esc(pass)}.</p></div>${stampOf(g)}`;
  } else out += tbd("The count is not saved.");
  out += `<h3>Two ways that must agree</h3>`;
  if (two) out += `<p>The lab's map and the platform's own session events, on the same mornings and the same 1m candles: ${num(two.same)} of ${num(two.compared)} mornings in the same box. London Sweeps: ${num(two.londonSweeps.lab)} by the lab, ${num(two.londonSweeps.platform)} by the platform. The ${num(two.differCount)} that differ are mornings the platform has no session for.</p>${stampOf(two)}`;
  else out += tbd("The two ways are not compared yet.");
  out += `<h3>The watch on live candles</h3>`;
  if (w) {
    const tt = w.totals;
    out += `<ul class="plain"><li><b>The family's reader runs on your live candles</b> since ${esc(String(w.startedAt).slice(0, 16).replace("T", " "))} UTC, by itself, kept by your desk.</li><li><b>Each finished day is checked the night after it</b> against a fresh count of that day: the same, missing, extra, or late.</li></ul>`;
    out += tbd(tt.events >= w.goal ? `${num(tt.events)} events checked, ${num(tt.wrong)} wrong.` : `Once ${num(w.goal)} events are checked. So far ${num(tt.events)} are checked, ${num(tt.wrong)} wrong. The first day is checked on 15 December at 00:30.`);
  }
  return join({ ...s, blocks: [{ h3: null, html: out }] });
}

// ---------------------------------------------------------------- Part 4: what price did
function part4(html, S) {
  const s = sectionOf(html, "price");
  const sheets = Object.fromEntries(SETUPS.map(([k]) => [k, S[`4-${k}.json`]]));
  if (SETUPS.some(([k]) => !sheets[k])) return notRunPart(html, "price", 4, "The outcome sheets are not saved.");
  const L = sheets.london.whole.fromTheLine, LA = sheets.london.whole.fromTheAlert;
  const q = (x) => `${pc(x.value)} (${pc(x.low)} to ${pc(x.high)})`;

  // the question: the mock's picture stays, its words follow the plan of 3 December (to 23:59)
  setBlock(s, "London Sweep first: the question", s.blocks.find((b) => b.h3 === "London Sweep first: the question").html.replace(/^<h3>[\s\S]*?<\/h3>/, "")
    .replace(/<li><b>Each path runs to 15:30\.<\/b>[\s\S]*?<\/li>/, "<li><b>Each path runs to 23:59,</b> the end of your day. Each sheet is read at 15:30 and at 23:59.</li>")
    .replace(/<li><b>In the plan since 3 December:<\/b>[\s\S]*?<\/li>/, "")
    .replace(/the watch ends/, "read here, and at 23:59")
    .replace(/Then London takes one, and the watch runs to 15:30\./, "Then London takes one, and the watch runs to 23:59.")
    .replace(/<li><b>Only the Study weeks are read\.<\/b>[\s\S]*?<\/li>/, `<li><b>Only the Study weeks are read,</b> and only the half of their days kept for facts. The other half is kept for your blind practice. The Check weeks and the blind year stay closed.</li>`)
    .replace(/<figure class="pic[^"]*">(?![\s\S]*<figure class="pic)[\s\S]*?<\/figure>/, fig(pathsSvg("London Sweep", L), "These are the mornings themselves, not a simulation. Each line is one real case, from its touch to 23:59.", true))
    );

  setBlock(s, "Reversal or continuation, in percent", `<div class="duo wide"><div class="txt"><ul class="plain">
<li><b>Two distances are fixed before the count:</b> a quarter of the Asia range beyond the line, and a quarter back inside.</li>
<li><b>The first one price reaches names the case:</b> it went on first, or it came back first.</li>
<li><b>The share is counted at set times:</b> after 30 minutes, 1 hour, 3 hours, at 15:30 and at 23:59.</li>
<li><b>A share of outcomes is not a win rate.</b> A trade needs an entry, a stop and a target first.</li>
<li><b>Your London Sweep, by 23:59:</b> price went on first in ${q(L.whichCameFirst.end.on)} cases of 100 and came back first in ${q(L.whichCameFirst.end.back)}. A normal minute of the same hours went on first in ${q(L.comparisons.normal.end.on)}.</li>
<li><b>So read from the line, the touch leans to going on.</b> Its range of luck is clear of a normal minute.</li>
<li><b>A warning stands beside it.</b> Read from the alert, the 5m close where a case is known, price went on first in ${q(LA.whichCameFirst.end.on)}, and a normal minute ${q(LA.comparisons.normal.end.on)}. Most of the lean is the minute of the crossing itself. Step 6 tests your real trades against trades at random minutes for this reason.</li>
</ul></div>${fig(whichFirstSvg("London Sweep", L), "An outcome is counted forward from the touch, at set times. An outcome named at the end of the day is hindsight.", true)}</div>`);

  const bias = (sh) => sh.whole.fromTheLine.splits.find((x) => x.split === "bias").groups.filter((g) => g.shown);
  const lb = bias(sheets.london);
  const byLabel = (gs, l) => gs.find((g) => g.label === l);
  const bl = (l) => byLabel(lb, l);
  setBlock(s, "Does the bias have a role?", s.blocks.find((b) => b.h3 === "Does the bias have a role?").html.replace(/^<h3>[\s\S]*?<\/h3>/, "")
    .replace(/<li><b>In the mock the bias tilts the odds\.[\s\S]*?(?=<li><b>The board is split)/, `<li><b>Your London Sweep, by 23:59:</b> ${lb.map((g) => `${BIAS[g.label] || esc(g.label)}, ${num(g.cases)} cases, went on first in ${pc(g.shares.end.on.value)} of 100`).join(". ")}.</li><li><b>Against a normal minute of the same days:</b> ${lb.map((g) => `${BIAS[g.label] || esc(g.label)} ${g.checkpoint.goesOn ? "differs, clear of luck" : "does not differ"}`).join(". ")}.</li>`)
    .replace(/<li><b>The mock holds no number for them\.<\/b>[\s\S]*?<\/li>/, "<li><b>Each is in the sheets as a counted try,</b> with its reason written before the run. The groups that differ are listed under the three sheets below.</li>")
    .replace(/<figure class="pic[^"]*">(?![\s\S]*<figure class="pic)[\s\S]*?<\/figure>/, fig(groupsSvg("Does the bias have a role?", "London Sweep, by 23:59, out of 100 cases", ["against", "with", "mixed"].map(bl).filter(Boolean)), "The same count for each group of the bias, read at the last candle closed before the touch.", true)));

  const hf = L.howFar, st = L.stop;
  setBlock(s, "How far price moves, each way", `<div class="duo"><div class="txt"><ul class="plain">
<li><b>Two distances for each case, by 15:30 and by 23:59:</b> the furthest point beyond the line, and the furthest point back inside.</li>
<li><b>The dot is the middle case.</b> The bar holds half of the cases.</li>
<li><b>By 23:59, your London Sweep went on</b> ${fx(hf.beyond.by23_59.middle)} of the Asia range at the middle, and came back ${fx(hf.inside.by23_59.middle)}. 9 cases in 10 went on less than ${fx(hf.beyond.by23_59.nineInTen)}.</li>
<li><b>Where the stop belongs.</b> In the cases that came back first, price had gone ${fx(st.beyondBeforeComingBack.middle)} beyond the line at the middle, and 9 in 10 stayed within ${fx(st.beyondBeforeComingBack.nineInTen)}. Step 5 turns that into a line.</li>
</ul></div>${fig(howFarSvg("London Sweep", L), "This is where the stop and the target come from. A reversal needs a stop beyond \"went on\", and a target inside \"came back\".")}</div>
<p><b>First one way, then the other.</b> Which came first is only the start of the story. By 23:59 price has often gone both ways, so a reversal can go on a little before it turns. Out of 100 cases of each setup:</p>
${table(["", ...SETUPS.map(([, n]) => n)], [
    ["Went on first, then came back a quarter inside", ...SETUPS.map(([k]) => pc(sheets[k].whole.fromTheLine.bothWays.onThenBackQuarter))],
    ["... and came back a whole range inside", ...SETUPS.map(([k]) => pc(sheets[k].whole.fromTheLine.bothWays.onThenBackWhole))],
    ["Came back first, then went on a quarter beyond", ...SETUPS.map(([k]) => pc(sheets[k].whole.fromTheLine.bothWays.backThenOnQuarter))],
    ["... and went on a whole range beyond", ...SETUPS.map(([k]) => pc(sheets[k].whole.fromTheLine.bothWays.backThenOnWhole))],
    ["Moved half a range both ways", ...SETUPS.map(([k]) => pc(sheets[k].whole.fromTheLine.bothWays.halfBothWays))],
  ])}
<p class="note">Measured from the line, from each case's start to 23:59. Whether a trade pays is read only from your own entry, from Step 5 on.</p>`);

  const cmp = L.comparisons;
  setBlock(s, "The same cases, against chance", `<div class="duo"><div class="txt"><ul class="plain">
<li><b>The fan shows the middle path,</b> and the bands that held half and 80 in 100 of the cases.</li>
<li><b>Beside it stands a normal minute,</b> with no touch, on the same days and hours.</li>
<li><b>Two more comparisons.</b> The same move with no line there went on first in ${pc(cmp.move.end.on.value)} of 100. A line that means nothing, crossed the same way, went on first in ${pc(cmp.level.end.on.value)}. Your Asia line: ${pc(L.whichCameFirst.end.on.value)}.</li>
<li><b>So the Asia line does not beat a line that means nothing.</b> That is the warning above, seen from another side.</li>
<li><b>Each share has its range of luck,</b> built from whole days. Many coins in one minute are one day.</li>
</ul></div>${fig(fanSvg("London Sweep", L), "Numbers are read from the bands, never from single lines. A fan needs 30 cases or more.")}</div>
<p>The year check. The facts of the other years must predict each year left out. Your London Sweep: <b>${esc(L.yearCheck.word)}</b>.</p>${yearRows(L)}`);

  const rows = SETUPS.map(([k, name]) => {
    const w = sheets[k].whole.fromTheLine, a = sheets[k].whole.fromTheAlert, c1 = sheets[k].whole.checkpoint1;
    return [esc(name), `${num(w.cases)} on ${num(w.days)} days`, `${pc(w.whichCameFirst.end.on.value)} / ${pc(w.whichCameFirst.end.back.value)}`, pc(w.comparisons.normal.end.on.value), w.comparisons.level.end.on ? pc(w.comparisons.level.end.on.value) : "not read from 08:00", `${pc(a.whichCameFirst.end.on.value)} against ${pc(a.comparisons.normal.end.on.value)}`, cpWord(c1), esc(w.yearCheck.word)];
  });
  const groupsOf = (k) => sheets[k].whole.checkpoint1.warning.groupsAlsoFromTheAlert;
  setBlock(s, "Three setups, three sheets", `<div class="duo"><div class="txt"><ul class="plain">
<li><b>Each setup gets the same sheet,</b> against a normal minute of its own hours.</li>
<li><b>Each case starts where it could be traded.</b> London Sweep at the minute London first takes an Asia line, from 08:00 to 11:00. Late Sweep at the first touch from 11:00 to 15:30. Early Sweep at 08:00: its touch before the open is context, and nothing is traded before London opens. So Early Sweep is set beside normal minutes at 08:00.</li>
${SETUPS.map(([k, name]) => { const w = sheets[k].whole.fromTheLine; return `<li><b>${name}.</b> Went on first in ${pc(w.whichCameFirst.end.on.value)} of 100 by 23:59, against ${pc(w.comparisons.normal.end.on.value)} for a normal minute. Year check: ${esc(w.yearCheck.word)}.</li>`; }).join("")}
<li><b>The groups that hold from the alert too,</b> the warning's test: ${SETUPS.map(([k, name]) => `${name}: ${groupsOf(k).length ? groupsOf(k).map(esc).join(", ") : "none"}`).join(". ")}.</li>
</ul></div>${fig(threeSvg(sheets), "Each setup's sheet, read at 23:59. The reading at 15:30 stands beside it, and decides nothing alone.")}</div>
${table(["Setup", "Cases", "Went on / came back", "Normal minute, went on", "A line that means nothing", "From the alert", "Checkpoint 1", "Year check"], rows)}
<div class="gate cp"><p><b>Checkpoint 1.</b> Is there anything? A setup goes on when one group differs from a normal minute of its hours, clear of luck, in three of the four recent years.</p><p class="got"><b>Your sheets:</b> ${SETUPS.map(([k, name]) => `${name} ${goesOn(sheets[k].whole.checkpoint1) ? "goes on" : "does not go on"}`).join(", ")}. Read from the line, as the plan writes it, your word of 14 December.</p>${SETUPS.filter(([k]) => { const c = sheets[k].whole.checkpoint1; return !c.allCasesGoOn && c.groupsThatGoOn.length; }).map(([k, name]) => `<p class="got"><b>${esc(name)} goes on through its groups,</b> not all its cases: ${esc(sheets[k].whole.checkpoint1.groupsThatGoOn.join(", "))}.</p>`).join("")}</div>
${wordOf(S.word)}
<p class="note">Read from the sheets of Step 4, made ${esc(String(sheets.london.made).slice(0, 16).replace("T", " "))} UTC, commit ${esc(sheets.london.commit || "not known")}${sheets.london.uncommitted ? ", with changes not yet committed" : ""}.</p>`);
  return join(s);
}

module.exports = { wordOf, goesOn, cpWord, sectionOf, notRunPart, part0, part1, part2, part3, part4, esc, num, table, stampOf, tbd };
