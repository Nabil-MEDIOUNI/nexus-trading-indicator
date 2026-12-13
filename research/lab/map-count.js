// The map counted (LAB.md Step 3, board line 3.2). It reads the count's rows (3-map.json, research/lab/count.js) and
// counts them, nothing more: no candle is read and no outcome either. For each part of the history: every morning, then
// its box. The four boxes (Early, London, Late, inside) and the mornings with no box or an unknown one add up to every
// morning, and the sheet says so. The Study weeks are counted twice: the whole history, and its four recent years beside
// the Check weeks of the same years. Each setup is split by year, by market, by weekday and by side, with its days beside
// its cases and how many markets share one morning. The yardstick of each market: its Asia range in percent of price.
//
// The plan's "stop and look" lines are read here and named in the sheet: the boxes do not add up, Study and Check differ
// by more than a fifth in the four recent years, one year holds more than half of a setup's cases, one market more than
// a quarter.
//
//   node research/lab/map-count.js [--map FILE] [--out FILE]
"use strict";

const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const { DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const SPLIT = require(path.join(ROOT, "cockpit/tools/history-split.js"));

const SETUPS = ["early", "london", "late"];
const BOXES = ["early", "london", "late", "inside"];
const APART = ["no box", "unknown"];
const PARTS = ["study", "check", "exam", "forward", "none"];
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const per100 = (n, of) => (of ? +((100 * n) / of).toFixed(1) : null);
const tally = (list, key) => { const out = {}; for (const r of list) { const k = key(r); out[k] = (out[k] || 0) + 1; } return out; };
const sortedBy = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]));
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const weekdayOf = (date) => WEEKDAYS[(new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7];

// one part's mornings in their boxes: the counts, out of 100 of the four boxes, and the sum checked
function boxesOf(rows) {
  const n = tally(rows, (r) => r.box);
  const four = BOXES.reduce((s, b) => s + (n[b] || 0), 0);
  const apart = APART.reduce((s, b) => s + (n[b] || 0), 0);
  const other = Object.keys(n).filter((b) => !BOXES.includes(b) && !APART.includes(b));
  return {
    mornings: rows.length,
    boxes: Object.fromEntries(BOXES.map((b) => [b, { count: n[b] || 0, per100: per100(n[b] || 0, four) }])),
    inFourBoxes: four,
    apart: Object.fromEntries(APART.map((b) => [b, n[b] || 0])),
    addsUp: four + apart === rows.length && !other.length,
    ...(other.length ? { otherBoxes: other } : {}),
  };
}

// one setup's cases in one span: by year, market, weekday and side, the days, and the markets of one morning
function splitsOf(cases) {
  const byDate = tally(cases, (r) => r.date);
  const perDay = Object.values(byDate);
  const byYear = tally(cases, (r) => r.date.slice(0, 4));
  const byMarket = sortedBy(tally(cases, (r) => r.coin));
  const top = (o) => { const [k, v] = Object.entries(o).sort((a, b) => b[1] - a[1])[0] || [null, 0]; return { name: k, count: v, per100: per100(v, cases.length) }; };
  return {
    cases: cases.length,
    days: perDay.length,
    marketsAMorning: { median: median(perDay), most: perDay.length ? Math.max(...perDay) : null },
    byYear,
    byMarket,
    byWeekday: Object.fromEntries(WEEKDAYS.map((d) => [d, cases.filter((r) => weekdayOf(r.date) === d).length])),
    bySide: tally(cases, (r) => r.side ?? "none"),
    biggestYear: top(byYear),
    biggestMarket: top(byMarket),
  };
}

function main(argv) {
  const arg = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
  const lab = path.join(DATA_HOME, "lab", "sheets");
  const file = arg("--map", path.join(lab, "3-map.json"));
  const out = arg("--out", path.join(lab, "3.2-map-counted.json"));
  const map = JSON.parse(fs.readFileSync(file, "utf8"));
  const col = Object.fromEntries(map.columns.map((k, i) => [k, i]));
  const rows = map.rows.map((r) => ({ coin: r[col.coin], date: r[col.date], part: r[col.part] || "none", box: r[col.box], side: r[col.side], rangePct: r[col.rangePct] }));

  // the four recent years of the Study weeks: the four years of history before the Exam starts
  const split = SPLIT.load();
  const examFrom = split.exam.from, recentFrom = `${+examFrom.slice(0, 4) - 4}${examFrom.slice(4)}`;
  const recent = (r) => r.date >= recentFrom && r.date < examFrom;

  const parts = Object.fromEntries(PARTS.map((p) => [p, boxesOf(rows.filter((r) => r.part === p))]));
  const all = boxesOf(rows);
  const study = rows.filter((r) => r.part === "study"), check = rows.filter((r) => r.part === "check");
  const studyRecent = study.filter(recent), checkRecent = check.filter(recent);

  const setups = {};
  const stops = [];
  if (!all.addsUp) stops.push("The boxes do not add up to every morning.");
  for (const p of PARTS) if (!parts[p].addsUp) stops.push(`The boxes of ${p} do not add up to its mornings.`);
  for (const s of SETUPS) {
    const of = (list) => list.filter((r) => r.box === s);
    const st = of(study), ch = of(check), sr = of(studyRecent), cr = of(checkRecent);
    const differ = cr.length ? Math.abs(sr.length - cr.length) / cr.length : null;
    setups[s] = {
      study: splitsOf(st),
      studyRecent: { cases: sr.length, days: new Set(sr.map((r) => r.date)).size },
      check: splitsOf(ch),
      checkRecent: { cases: cr.length, days: new Set(cr.map((r) => r.date)).size },
      recentStudyAgainstCheck: { study: sr.length, check: cr.length, differBy: differ != null ? +(100 * differ).toFixed(1) : null, unit: "percent of Check" },
    };
    if (differ != null && differ > 0.2) stops.push(`${s}: in the four recent years Study and Check differ by ${(100 * differ).toFixed(0)} percent, more than a fifth.`);
    for (const [part, x] of [["Study", setups[s].study], ["Check", setups[s].check]]) {
      if (x.biggestYear.per100 > 50) stops.push(`${s}, ${part}: ${x.biggestYear.name} holds ${x.biggestYear.per100} percent of the cases, more than half.`);
      if (x.biggestMarket.per100 > 25) stops.push(`${s}, ${part}: ${x.biggestMarket.name} holds ${x.biggestMarket.per100} percent of the cases, more than a quarter.`);
    }
  }

  // the yardstick: each market's Asia range in percent of price, on the Study mornings with a box
  const yard = {};
  for (const r of study) if (BOXES.includes(r.box) && r.rangePct != null) (yard[r.coin] = yard[r.coin] || []).push(r.rangePct);
  const yardstick = Object.fromEntries(Object.entries(yard).sort((a, b) => median(a[1]) - median(b[1])).map(([c, xs]) => [c, { mornings: xs.length, medianPct: +median(xs).toFixed(3) }]));

  const sheet = {
    sheet: "3.2 the map counted",
    ...require("./stamp.js").stamp(),
    from: path.basename(file),
    mapMade: map.made,
    lastDay: map.lastDay,
    note: "Counts only. No outcome is read. A morning with no box: the market had not started, or the exchange was silent in Asia. An unknown box: the exchange was silent before the touch.",
    recentYears: { from: recentFrom, to: examFrom },
    all,
    parts,
    studyRecent: boxesOf(studyRecent),
    checkRecent: boxesOf(checkRecent),
    setups,
    yardstick,
    stops,
  };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(sheet, null, 1) + "\n");
  return sheet;
}

if (require.main === module) {
  const s = main(process.argv.slice(2));
  const line = (name, b) => `${name.padEnd(13)} ${String(b.mornings).padStart(6)} mornings  ${BOXES.map((x) => `${x} ${b.boxes[x].count} (${b.boxes[x].per100})`).join("  ")}  apart ${APART.map((x) => b.apart[x]).join("/")}  adds up: ${b.addsUp}`;
  console.log(line("all", s.all));
  for (const p of PARTS) console.log(line(p, s.parts[p]));
  console.log(line("study recent", s.studyRecent));
  console.log(line("check recent", s.checkRecent));
  for (const k of SETUPS) { const x = s.setups[k]; console.log(`${k}: study ${x.study.cases} cases on ${x.study.days} days, check ${x.check.cases} on ${x.check.days}, recent study ${x.recentStudyAgainstCheck.study} against check ${x.recentStudyAgainstCheck.check} (${x.recentStudyAgainstCheck.differBy} percent), markets a morning ${x.study.marketsAMorning.median} (most ${x.study.marketsAMorning.most}), biggest year ${x.study.biggestYear.name} ${x.study.biggestYear.per100}, market ${x.study.biggestMarket.name} ${x.study.biggestMarket.per100}`); }
  console.log(s.stops.length ? `Stop and look:\n- ${s.stops.join("\n- ")}` : "Nothing to stop for.");
}
module.exports = { main, boxesOf, splitsOf };
