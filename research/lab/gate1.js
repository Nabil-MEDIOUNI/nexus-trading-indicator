// Gate 1 (LAB.md Step 3, board line 3.4): for each setup, from every morning down to its clean cases, each step with its
// count, then the gate read. It reads the count's rows (3-map.json) and the trader's answers of 3.1. No candle, no outcome.
//
// The steps (FAMILY-CARD.md, the labels): every morning of the part, the mornings in the setup's box (a morning with a
// silence of the exchange has no box or an unknown one: the holes are out here), less the thin cases (a quarter of the Asia
// range under 5 ticks), less the young markets (a market's first 90 days). What is left is clean. The other labels
// (weekend, late, at the line, no side, both taken, both sides) are counted among the clean cases and never filter.
//
// The parts (FAMILY-CARD.md, the span): Study on the whole history, its four recent years shown apart, Check on those four
// years. Gate 1 for each setup: 8 of 8 examples, 300 clean cases or more on 150 different days or more in Study and in
// Check, and a pace of one clean day a week or more in each (2026-12-13: the trades a week are the market's to give, not a
// wish. The bar is only that the setup still comes every week. Whether the pace is fast enough is Step 7's days to pass).
//
//   node research/lab/gate1.js [--map FILE] [--answers FILE] [--out FILE]
"use strict";

const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const { DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const SPLIT = require(path.join(ROOT, "cockpit/tools/history-split.js"));

const SETUPS = { early: "Early Sweep", london: "London Sweep", late: "Late Sweep" };
const LABELS = ["weekend", "late", "at the line", "no side", "both taken", "both sides"];
const GATE = { cases: 300, days: 150, perWeek: 1, examples: 8 };
const DAY = 86400000, WEEK = 7 * DAY;

const tagsOf = (s) => (s ? s.split("|") : []);
const daysOf = (rows) => new Set(rows.map((r) => r.date)).size;

// one setup on one part: the steps down to clean, the labels among the clean cases, and the pace in clean days a week
function stepsOf(rows, setup, weeks) {
  const box = rows.filter((r) => r.box === setup);
  const notThin = box.filter((r) => !r.tags.includes("thin"));
  const clean = notThin.filter((r) => !r.tags.includes("young"));
  const step = (name, list) => ({ step: name, cases: list.length, days: daysOf(list) });
  const days = daysOf(clean);
  return {
    steps: [step("every morning", rows), step("in the box", box), step("less thin", notThin), step("less young: clean", clean)],
    clean: { cases: clean.length, days },
    labels: Object.fromEntries(LABELS.map((l) => [l, clean.filter((r) => r.tags.includes(l)).length])),
    weeks,
    perWeek: weeks ? +(days / weeks).toFixed(2) : null,
  };
}

// the weeks of a part between two dates, from the split's own week lists (Study and Check are dealt by week)
function weeksOf(part, from, to, split) {
  return split.weeks[part].filter((w) => w >= from && w < to).length;
}

function main(argv) {
  const arg = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
  const lab = path.join(DATA_HOME, "lab");
  const map = JSON.parse(fs.readFileSync(arg("--map", path.join(lab, "sheets", "3-map.json")), "utf8"));
  const answers = JSON.parse(fs.readFileSync(arg("--answers", path.join(lab, "answers", "3.1-examples.json")), "utf8")).answers;
  const out = arg("--out", path.join(lab, "sheets", "3.4-gate1.json"));
  const col = Object.fromEntries(map.columns.map((k, i) => [k, i]));
  const rows = map.rows.map((r) => ({ coin: r[col.coin], date: r[col.date], part: r[col.part], box: r[col.box], tags: tagsOf(r[col.tags]) }));

  const split = SPLIT.load();
  const examFrom = split.exam.from, recentFrom = `${+examFrom.slice(0, 4) - 4}${examFrom.slice(4)}`;
  // the first week a morning of any market has a box: the weeks before it hold no case on any market (the history before
  // 2017 is all silences, 3.2), so they are not counted in the pace
  const firstBox = rows.filter((r) => r.box !== "no box" && r.box !== "unknown").reduce((a, r) => (r.date < a ? r.date : a), "9999");
  const firstWeek = new Date(Date.parse(firstBox) - ((new Date(firstBox).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
  const spans = {
    study: { label: "Study, the whole history", rows: rows.filter((r) => r.part === "study"), weeks: weeksOf("study", firstWeek, examFrom, split) },
    studyRecent: { label: "Study, the four recent years", rows: rows.filter((r) => r.part === "study" && r.date >= recentFrom && r.date < examFrom), weeks: weeksOf("study", recentFrom, examFrom, split) },
    check: { label: "Check, the four recent years", rows: rows.filter((r) => r.part === "check" && r.date >= recentFrom && r.date < examFrom), weeks: weeksOf("check", recentFrom, examFrom, split) },
  };

  const setups = {};
  for (const [setup, name] of Object.entries(SETUPS)) {
    const s = { name };
    for (const [k, v] of Object.entries(spans)) s[k] = stepsOf(v.rows, setup, v.weeks);
    setups[setup] = s;
  }
  // the examples agreed: a yes to a clear or hard case, a no to a near miss (the sheet of 3.1 says each one's kind)
  const sheet31 = JSON.parse(fs.readFileSync(path.join(lab, "sheets", "3.1-examples.json"), "utf8")).examples;
  for (const setup of Object.keys(SETUPS)) {
    const ex = sheet31.filter((e) => e.setup === setup);
    setups[setup].examples = { answered: ex.filter((e) => answers[e.id]).length, agreed: ex.filter((e) => answers[e.id] && answers[e.id].answer === (e.kind === "near miss" ? "no" : "yes")).length, of: ex.length };
  }

  for (const s of Object.values(setups)) {
    const why = [];
    if (s.examples.agreed < GATE.examples) why.push(`${s.examples.agreed} of ${GATE.examples} examples agreed`);
    for (const k of ["study", "check"]) {
      const x = s[k], name = spans[k].label;
      if (x.clean.cases < GATE.cases) why.push(`${name}: ${x.clean.cases} clean cases, fewer than ${GATE.cases}`);
      if (x.clean.days < GATE.days) why.push(`${name}: ${x.clean.days} days, fewer than ${GATE.days}`);
      if (!(x.perWeek >= GATE.perWeek)) why.push(`${name}: ${x.perWeek} clean days a week, fewer than ${GATE.perWeek}`);
    }
    s.gate1 = { passed: why.length === 0, why };
  }

  const sheet = {
    sheet: "3.4 Gate 1",
    ...require("./stamp.js").stamp(),
    from: ["3-map.json", "3.1-examples.json", "answers/3.1-examples.json"],
    gate: GATE,
    note: "Counts only, no outcome. Clean: in the setup's box, not thin, not young. The other labels are counted among the clean cases and never filter. The pace counts clean days, one trade at a time.",
    spans: Object.fromEntries(Object.entries(spans).map(([k, v]) => [k, { label: v.label, mornings: v.rows.length, weeks: v.weeks }])),
    recentYears: { from: recentFrom, to: examFrom },
    firstWeekWithABox: firstWeek,
    setups,
  };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(sheet, null, 1) + "\n");
  return sheet;
}

if (require.main === module) {
  const s = main(process.argv.slice(2));
  for (const x of Object.values(s.setups)) {
    console.log(`${x.name}: Gate 1 ${x.gate1.passed ? "passed" : "not passed"}. Examples ${x.examples.agreed} of ${x.examples.of}.`);
    for (const span of ["study", "studyRecent", "check"]) console.log(`  ${s.spans[span].label}: ${x[span].steps.map((t) => `${t.step} ${t.cases} (${t.days} days)`).join(", ")}. ${x[span].perWeek} clean days a week over ${x[span].weeks} weeks.`);
    if (x.gate1.why.length) console.log(`  Why not: ${x.gate1.why.join(". ")}.`);
  }
}
module.exports = { main, stepsOf };
