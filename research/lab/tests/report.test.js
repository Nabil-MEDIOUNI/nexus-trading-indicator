// The report builder (LAB.md Step 1, board line 1.6): the same sheets give the same page, a part with no sheet says it is
// not run, and a number on the page is the number in its sheet.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const BUILD = path.join(__dirname, "..", "report.js");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lab-report-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const sheets = path.join(dir, "sheets");
fs.mkdirSync(sheets);
const stamp = { made: "2026-12-12T10:00:00.000Z", commit: "abc1234", uncommitted: false };
fs.writeFileSync(path.join(sheets, "1.5-guard.json"), JSON.stringify({ sheet: "1.5 the guard", ...stamp, asks: [{ step: 4, from: "2021-11-08", to: "2021-11-15", said: "refused: 2021-11-08 is a Check week" }] }));
fs.writeFileSync(path.join(sheets, "1.9-pace.json"), JSON.stringify({ sheet: "1.9", ...stamp, reader: { what: "the reader", seconds: 2.5 }, scout: { what: "the scout", seconds: 3.4 }, estimate: { perMarketYearPerSide: 3.4, marketYears: { recent: 149.8, whole: 214.8 }, recentMinutes: 8, wholeMinutes: 12, says: "one side" } }));

const build = (out) => { execFileSync(process.execPath, [BUILD, "--sheets", sheets, "--out", out]); return fs.readFileSync(out, "utf8").replace(/Built [^<]*?UTC/, "Built").replace(/commit [0-9a-f]{7}(, with changes not yet committed)?\. Berlin/, "commit. Berlin"); };

test("the same sheets give the same page", () => {
  assert.equal(build(path.join(dir, "a.html")), build(path.join(dir, "b.html")));
});

test("a part with no sheet says it is to be determined, and by which step", () => {
  const page = build(path.join(dir, "c.html"));
  assert.match(page, /The outcome sheets are not saved\. This part is filled by Step 4 of the plan/);
  assert.match(page, /To be determined by Step 5\./);
  assert.match(page, /To be determined by Step 12\./);
  assert.ok(!/>mock numbers<\/text>|in mock numbers|mock paths/.test(page.replace(/<div class="panel" id="plan">[\s\S]*$/, "")), "a mock number left on the idea tab");
});

test("the page is the trader's mock: its three tabs and its thirteen parts, in order", () => {
  const page = build(path.join(dir, "f.html"));
  for (const tab of ["idea", "plan", "tools"]) assert.match(page, new RegExp(`<div class="panel" id="${tab}">`));
  const ids = [...page.matchAll(/<section class="step[^"]*" id="([a-z]+)" data-where/g)].map((m) => m[1]);
  assert.deepStrictEqual(ids, ["start", "road", "say", "count", "price", "marks", "prove", "accounts", "exam", "system", "live", "improve", "edges"]);
  assert.match(page, /This is the family report\./);
});

test("a number on the page is the number of its sheet, with the sheet's stamp", () => {
  const page = build(path.join(dir, "d.html"));
  assert.match(page, /about 3\.4 seconds/);
  assert.match(page, /commit abc1234/);
});

test("no semicolon in the words of the page", () => {
  const words = build(path.join(dir, "e.html")).replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<script>[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ");
  assert.ok(!words.includes(";"), "a semicolon in the page's words");
});

test("Checkpoint 1: a setup goes on when one group goes on, even when all its cases do not", () => {
  const { goesOn, cpWord } = require("../report-parts.js");
  assert.strictEqual(goesOn({ allCasesGoOn: false, groupsThatGoOn: ["bias: with"] }), true);
  assert.strictEqual(goesOn({ allCasesGoOn: false, groupsThatGoOn: [] }), false);
  assert.match(cpWord({ allCasesGoOn: false, groupsThatGoOn: ["a", "b"] }), /^goes on, 2 groups, not all cases$/);
});

test("the trader's word on each setup shows once it is given, and a box waits for it before", () => {
  const { wordOf } = require("../report-parts.js");
  assert.match(wordOf(null), /To be determined/);
  const at = Date.parse("2026-12-14T17:00:00Z");
  const w = wordOf({ words: { "London Sweep": { word: "go on", with: ["reversal", "continuation"], at } } });
  assert.match(w, /Your word, 14 December\.<\/b> London Sweep: goes on, with the reversal and the continuation\./);
});
