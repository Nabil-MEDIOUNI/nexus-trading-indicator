// The one split of the history (PLAN.md Chapter 2): four parts, cut once for the whole platform and every simulation,
// before anything is counted. The same days never both shape a rule and prove it.
//
//   Study    half of the whole UTC weeks before the Exam year: him in the simulator, and the code
//   Check    the other half: code only, the backtest of frozen rules
//   Exam     the last 12 full months before the build day: code only, once a setup version
//   Forward  every day after the build day: the live detector
// The days between the Exam's end and the build day, and the week that straddles the Exam's start, belong to no part.
// Split by time, never by market: every market of a day is in the same part. Weeks are dealt to Study or Check by a
// seeded shuffle inside each quarter, so both hold every season. docs/simulator/split.json keeps the seed, the dates and
// the week lists under version control (server/history_split.py reads the same file).
//
//   build({ seed, from, examFrom, examTo, buildDay }) -> the split as it is saved
//   partOf(t, split) -> "study" | "check" | "exam" | "forward" | null
//   refuseOutside(part, from, to)  throws when a span given to a route leaves its part
//   inPart(part, t, hold)          a window that opens in the part and stays in it for its longest hold
//   node history-split.js write   writes docs/simulator/split.json from the dates below
"use strict";
const fs = require("fs");
const path = require("path");

const DAY = 86400000, WEEK = 7 * DAY;
const FILE = path.join(__dirname, "..", "..", "docs", "simulator", "split.json");
// the split a reader answers from: the trader's, or the one a test server names (NEXUS_SPLIT_FILE)
const READ = () => process.env.NEXUS_SPLIT_FILE || FILE;
// the dates of the split, decided once (docs/simulator/conflicts.md 13): the history from the first Monday after Kraken's
// BTC archive begins (2013-10-06), the Exam the last 12 full months before the build day 2026-11-25
const DATES = {
  seed: 20261125,
  from: Date.UTC(2013, 9, 7),
  examFrom: Date.UTC(2025, 10, 1),
  examTo: Date.UTC(2026, 10, 1),
  buildDay: Date.UTC(2026, 10, 25),
};

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const iso = (t) => new Date(t).toISOString().slice(0, 10);

function build({ seed, from, examFrom, examTo, buildDay } = DATES) {
  if (new Date(from).getUTCDay() !== 1) throw new Error("the split starts on a Monday");
  // whole weeks that end by the Exam's start: a week that would cross into it belongs to no part
  const weeks = [];
  for (let w = from; w + WEEK <= examFrom; w += WEEK) weeks.push(w);
  const byQuarter = new Map();
  for (const w of weeks) {
    const d = new Date(w), q = `${d.getUTCFullYear()}Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
    if (!byQuarter.has(q)) byQuarter.set(q, []);
    byQuarter.get(q).push(w);
  }
  const rnd = random(seed), study = [], check = [];
  for (const [, list] of [...byQuarter].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const order = [...list];
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    // an odd quarter gives its extra week to Study and Check by turns, so neither grows from the rounding
    const half = order.length % 2 === 0 ? order.length / 2 : (study.length <= check.length ? Math.ceil : Math.floor)(order.length / 2);
    study.push(...order.slice(0, half));
    check.push(...order.slice(half));
  }
  study.sort((a, b) => a - b);
  check.sort((a, b) => a - b);
  return {
    about: "The one split of the history, PLAN.md Chapter 2: whole UTC weeks Monday to Sunday, dealt to Study or Check by a seeded shuffle inside each quarter. Written by cockpit/tools/history-split.js, read by it and by cockpit/server/history_split.py. Never edited by hand.",
    seed,
    from: iso(from),
    exam: { from: iso(examFrom), to: iso(examTo) },
    buildDay: iso(buildDay),
    forwardFrom: iso(buildDay + DAY),
    weeks: { study: study.map(iso), check: check.map(iso) },
  };
}

// the split as the file holds it, made ready to answer fast: a week's start -> its part
function ready(split) {
  if (split.__ready) return split.__ready;
  const at = (s) => Date.parse(`${s}T00:00:00Z`);
  const parts = new Map();
  for (const w of split.weeks.study) parts.set(at(w), "study");
  for (const w of split.weeks.check) parts.set(at(w), "check");
  const r = { parts, from: at(split.from), examFrom: at(split.exam.from), examTo: at(split.exam.to), forwardFrom: at(split.forwardFrom) };
  Object.defineProperty(split, "__ready", { value: r, enumerable: false });
  return r;
}
let saved = null;
const load = () => (saved = saved || JSON.parse(fs.readFileSync(READ(), "utf8")));

function partOf(t, split = load()) {
  const r = ready(split);
  if (!(t >= r.from)) return null;
  if (t >= r.forwardFrom) return "forward";
  if (t >= r.examFrom) return t < r.examTo ? "exam" : null;
  const monday = t - ((new Date(t - (t % DAY)).getUTCDay() + 6) % 7) * DAY - (t % DAY);
  return r.parts.get(monday) || null;
}

const PARTS = ["study", "check", "exam", "forward"];
// a span given to a route: every day of [from, to) in the part, or an Error naming the first day outside it
function refuseOutside(part, from, to, split = load()) {
  if (!PARTS.includes(part)) throw new Error(`"${part}" is not a part of the history`);
  if (!(Number.isFinite(from) && Number.isFinite(to) && from < to)) throw new Error("a span is two moments, the first before the second");
  for (let t = from; t < to; t = t - (t % DAY) + DAY) {
    const got = partOf(t, split);
    if (got !== part) throw new Error(`${iso(t)} is not in ${part}${got ? ` (it is ${got})` : " (it is in no part)"}`);
  }
  if (partOf(to - 1, split) !== part) throw new Error(`the span's end is not in ${part}`);
}
// a window of a run over a scattered part: it opens in the part and stays in it for its longest hold, or it is dropped
// (PLAN.md Chapter 2: a trade opens and closes inside its own part, the purging step)
function inPart(part, t, hold = 0, split = load()) {
  if (partOf(t, split) !== part) return false;
  for (let u = t - (t % DAY) + DAY; u < t + hold; u += DAY) if (partOf(u, split) !== part) return false;
  return hold <= 0 || partOf(t + hold - 1, split) === part;
}

if (require.main === module && process.argv[2] === "write") {
  const got = build();
  fs.writeFileSync(FILE, JSON.stringify(got, null, 1) + "\n");
  console.log(`study ${got.weeks.study.length} weeks, check ${got.weeks.check.length} weeks, exam ${got.exam.from} to ${got.exam.to}, forward from ${got.forwardFrom}`);
}
module.exports = { build, partOf, load, refuseOutside, inPart, PARTS, DATES, FILE };
