// The lab's guard refuses what its step may not read (LAB.md Step 1, board line 1.5).
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const fs = require("fs");
const { allow, kindOf } = require("../guard.js");

const split = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "..", "docs/simulator/split.json"), "utf8"));
const at = (s) => Date.parse(s + "T00:00:00Z");
const week = (s) => [at(s), at(s) + 7 * 86400000];
const recentCheck = split.weeks.check.find((w) => w >= "2022-01-01");
const olderCheck = split.weeks.check.find((w) => w < "2021-11-01");
const recentStudy = split.weeks.study.find((w) => w >= "2022-01-01");
const olderStudy = split.weeks.study[0];

test("a Study week is read at every step", () => {
  for (const s of [1, 4, 6, 8, 11]) {
    assert.doesNotThrow(() => allow(s, ...week(recentStudy)));
    assert.doesNotThrow(() => allow(s, ...week(olderStudy)));
  }
});

test("a recent Check week is refused before Step 6, read from it", () => {
  assert.equal(kindOf(at(recentCheck)), "check");
  for (const s of [1, 2, 3, 4, 5]) assert.throws(() => allow(s, ...week(recentCheck)), /Check week, read from Step 6/);
  assert.doesNotThrow(() => allow(6, ...week(recentCheck)));
});

test("an older Check week is refused at every step", () => {
  assert.equal(kindOf(at(olderCheck)), "older check");
  for (let s = 1; s <= 11; s++) assert.throws(() => allow(s, ...week(olderCheck), { exam: true }), /older Check week/);
});

test("the blind year and the newest days wait for the exam", () => {
  assert.throws(() => allow(4, at("2026-03-02"), at("2026-03-03")), /blind year/);
  assert.throws(() => allow(8, at("2026-03-02"), at("2026-03-03")), /blind year/);
  assert.doesNotThrow(() => allow(8, at("2026-03-02"), at("2026-03-03"), { exam: true }));
  assert.throws(() => allow(5, at("2026-12-10"), at("2026-12-11")), /newest days/);
});

test("a day of no part is refused, and a span that only ends in Check is refused", () => {
  assert.throws(() => allow(8, at("2026-11-24"), at("2026-11-25"), { exam: true }), /no part/);
  const [a] = week(recentStudy);
  const span = [a, at(recentCheck) + 86400000];
  if (recentCheck > recentStudy) assert.throws(() => allow(4, ...span), /refused/);
});

test("a step that is no step is refused", () => {
  assert.throws(() => allow(0, ...week(recentStudy)), /not a step/);
  assert.throws(() => allow(12, ...week(recentStudy)), /not a step/);
});
