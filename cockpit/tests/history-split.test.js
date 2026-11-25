// The one split of the history (tools/history-split.js, docs/simulator/split.json, PLAN.md Chapter 2): every whole week
// before the Exam in exactly one of Study and Check, half and half inside each quarter, the file the seed's own answer,
// the borders where the plan puts them, and the server's reader (server/history_split.py) equal to this one.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const S = require("../tools/history-split.js");

const DAY = 86400000, WEEK = 7 * DAY;
const at = (s) => Date.parse(`${s}T00:00:00Z`);
const file = JSON.parse(fs.readFileSync(S.FILE, "utf8"));

test("the file is the seed's own answer: built again it is the same, to the last week", () => {
  assert.deepStrictEqual(S.build(), file);
  assert.notDeepStrictEqual(S.build({ ...S.DATES, seed: S.DATES.seed + 1 }).weeks, file.weeks, "another seed, other weeks");
});

test("every whole week before the Exam is in Study or Check, once, and each quarter is cut in half", () => {
  const study = new Set(file.weeks.study), check = new Set(file.weeks.check);
  for (const w of study) assert.ok(!check.has(w), w);
  let n = 0;
  for (let w = at(file.from); w + WEEK <= at(file.exam.from); w += WEEK) {
    const s = new Date(w).toISOString().slice(0, 10);
    assert.ok(study.has(s) !== check.has(s), `${s} in exactly one part`);
    assert.strictEqual(new Date(w).getUTCDay(), 1, "a week starts on Monday");
    n++;
  }
  assert.strictEqual(study.size + check.size, n);
  const quarters = new Map();
  for (const [part, list] of [["s", file.weeks.study], ["c", file.weeks.check]]) for (const w of list) {
    const d = new Date(at(w)), q = `${d.getUTCFullYear()}Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
    const x = quarters.get(q) || { s: 0, c: 0 };
    x[part]++;
    quarters.set(q, x);
  }
  for (const [q, x] of quarters) assert.ok(Math.abs(x.s - x.c) <= 1, `${q}: ${x.s} study against ${x.c} check`);
});

test("the borders: the history's start, the week that straddles the Exam, the Exam, the gap, Forward", () => {
  const p = (s) => S.partOf(Date.parse(s));
  assert.strictEqual(p("2013-10-06T23:59:59Z"), null, "before the history");
  assert.ok(["study", "check"].includes(p("2013-10-07T00:00:00Z")));
  assert.strictEqual(p("2025-10-31T23:59:59Z"), null, "the days of a week that straddles the Exam's start belong to no part");
  assert.strictEqual(p("2025-11-01T00:00:00Z"), "exam");
  assert.strictEqual(p("2026-10-31T23:59:59Z"), "exam");
  assert.strictEqual(p("2026-11-01T00:00:00Z"), null, "between the Exam and the build day: no part");
  assert.strictEqual(p("2026-11-25T23:59:59Z"), null, "the build day itself");
  assert.strictEqual(p("2026-11-26T00:00:00Z"), "forward");
  // every minute of a week is in its week's part: Sunday 23:59 and the Monday after can differ, never within a week
  const w = at(file.weeks.study[100]);
  for (const t of [w, w + 3 * DAY + 12345, w + WEEK - 60000]) assert.strictEqual(S.partOf(t), "study");
});

test("the server's reader gives the same part at 2,000 moments", () => {
  const moments = [];
  for (let k = 0; k < 2000; k++) moments.push(at("2013-09-01") + Math.floor((((k * 2654435761) >>> 0) / 4294967296) * (at("2027-02-01") - at("2013-09-01"))));
  const py = spawnSync(process.env.PYTHON || "python", ["-c", `
import json, sys
sys.path.insert(0, ${JSON.stringify(path.join(__dirname, "..", "server"))})
import history_split as H
print(json.dumps([H.part_of(t) for t in json.loads(sys.stdin.read())]))
`], { input: JSON.stringify(moments), encoding: "utf8", timeout: 60000 });
  assert.strictEqual(py.status, 0, py.stderr);
  assert.deepStrictEqual(JSON.parse(py.stdout), moments.map((t) => S.partOf(t)));
});
