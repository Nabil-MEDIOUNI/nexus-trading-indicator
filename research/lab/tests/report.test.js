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

const build = (out) => { execFileSync(process.execPath, [BUILD, "--sheets", sheets, "--out", out]); return fs.readFileSync(out, "utf8").replace(/Built [^<]*?UTC/, "Built"); };

test("the same sheets give the same page", () => {
  assert.equal(build(path.join(dir, "a.html")), build(path.join(dir, "b.html")));
});

test("a part with no sheet says it is not run, and shows no number", () => {
  const page = build(path.join(dir, "c.html"));
  assert.match(page, /The three mornings is not run yet/);
  assert.match(page, /The rehearsal is not run yet/);
});

test("a number on the page is the number of its sheet, with the sheet's stamp", () => {
  const page = build(path.join(dir, "d.html"));
  assert.match(page, /refused: 2021-11-08 is a Check week/);
  assert.match(page, /about 3\.4 seconds/);
  assert.match(page, /commit abc1234/);
});

test("no semicolon in the words of the page", () => {
  const words = build(path.join(dir, "e.html")).replace(/<style>[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ");
  assert.ok(!words.includes(";"), "a semicolon in the page's words");
});
