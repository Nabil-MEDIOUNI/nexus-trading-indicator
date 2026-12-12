// The lab's guard (LAB.md Step 1): before a lab script reads an outcome, what price did after an event, it asks the guard
// whether its step may read that span. Built on the one split (cockpit/tools/history-split.js, docs/simulator/split.json).
// A fact known at a close, such as a count of cases or an Asia line, is not an outcome, and the guard is not asked.
//
//   Study weeks       every step may read their outcomes
//   Check weeks       from Step 6 (the Check run), and only those of the recent years, from 1 November 2021
//   older Check weeks  never: a reserve of sealed history (LAB.md, The older Check weeks)
//   the blind year    from Step 8 (the exam), and only through the exam command
//   the newest days   from Step 8, once the exam is read (LAB.md: their results stay closed until the exam is read)
//   no part           never (1 to 25 November 2026, and the weeks that cross a part's edge)
//
//   allow(step, from, to, { exam })  -> nothing, or throws an Error that says the first day refused and why
//   node research/lab/guard.js STEP FROM TO     one question: prints allowed or the refusal
//   node research/lab/guard.js proof [--out F]  the asks of board line 1.5, printed and saved
"use strict";

const path = require("path");
const SPLIT = require(path.join(__dirname, "..", "..", "cockpit/tools/history-split.js"));

const DAY = 86400000;
const RECENT_FROM = Date.UTC(2021, 10, 1); // the four recent years before the blind year
const iso = (t) => new Date(t).toISOString().slice(0, 10);

function kindOf(t, split) {
  const part = SPLIT.partOf(t, split);
  if (part === "check" && t < RECENT_FROM) return "older check";
  if (part === "forward") return "newest";
  return part; // study, check, exam or null
}

function reason(kind, step, exam) {
  if (kind === "study") return null;
  if (kind === "check") return step >= 6 ? null : `a Check week, read from Step 6 only (this is Step ${step})`;
  if (kind === "older check") return "an older Check week, before November 2021: closed at every step";
  if (kind === "exam") return step >= 8 && exam ? null : "the blind year: read once, by the exam command of Step 8";
  if (kind === "newest") return step >= 8 && exam ? null : "one of the newest days: closed until the exam is read, in Step 8";
  return "a day of no part: no test counts a trade on it";
}

function allow(step, from, to, { exam = false, split } = {}) {
  if (!(Number.isInteger(step) && step >= 1 && step <= 11)) throw new Error(`"${step}" is not a step of the lab`);
  if (!(Number.isFinite(from) && Number.isFinite(to) && from < to)) throw new Error("a span is two moments, the first before the second");
  for (let t = from; t < to; t = t - (t % DAY) + DAY) {
    const why = reason(kindOf(t, split), step, exam);
    if (why) throw new Error(`refused: ${iso(t)} is ${why}`);
  }
  const why = reason(kindOf(to - 1, split), step, exam);
  if (why) throw new Error(`refused: ${iso(to - 1)} is ${why}`);
}

// the proof of board line 1.5: the first recent Check week, the first older Check week, the first recent Study week and a
// day of the blind year, each asked at the steps that matter. Saved as a sheet when --out is given
function proof(split) {
  const s = split || JSON.parse(require("fs").readFileSync(SPLIT.FILE, "utf8"));
  const at = (d) => Date.parse(d + "T00:00:00Z"), next = (d) => new Date(at(d) + 7 * DAY).toISOString().slice(0, 10);
  const recentCheck = s.weeks.check.find((w) => at(w) >= RECENT_FROM), olderCheck = s.weeks.check[0];
  const recentStudy = s.weeks.study.find((w) => at(w) >= RECENT_FROM);
  const asks = [[4, recentCheck, next(recentCheck)], [6, recentCheck, next(recentCheck)], [6, olderCheck, next(olderCheck)], [11, olderCheck, next(olderCheck)], [4, recentStudy, next(recentStudy)], [5, "2026-03-02", "2026-03-03"], [5, "2026-12-10", "2026-12-11"], [8, "2026-11-24", "2026-11-25"]];
  return asks.map(([step, from, to]) => {
    try { allow(step, at(from), at(to), { split: s }); return { step, from, to, said: "allowed" }; }
    catch (e) { return { step, from, to, said: e.message }; }
  });
}

if (require.main === module && process.argv[2] === "proof") {
  const got = proof();
  for (const g of got) console.log(`Step ${g.step}, ${g.from} to ${g.to}: ${g.said}`);
  const i = process.argv.indexOf("--out");
  if (i > 0) { const f = process.argv[i + 1]; require("fs").mkdirSync(path.dirname(f), { recursive: true }); require("fs").writeFileSync(f, JSON.stringify({ sheet: "1.5 the guard", ...require("./stamp.js").stamp(), asks: got }, null, 1)); }
} else if (require.main === module) {
  const [step, from, to] = process.argv.slice(2);
  try {
    allow(Number(step), Date.parse(from + "T00:00:00Z"), Date.parse(to + "T00:00:00Z"));
    console.log(`allowed: Step ${step} may read the outcomes of ${from} to ${to}`);
  } catch (e) {
    console.log(`Step ${step}, ${from} to ${to}: ${e.message}`);
    process.exitCode = 2;
  }
}

module.exports = { allow, kindOf, proof, RECENT_FROM };
