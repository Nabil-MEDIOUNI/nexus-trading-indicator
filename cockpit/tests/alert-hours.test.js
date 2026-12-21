// The trader's alert hours, one rule for the page and the server (web/alert-hours.js, server/notify.py
// held_outside_hours): outside them the page's chime stays quiet as his phone does. The same list of cases holds both
// (tests/fixtures/alert-hours-cases.json, tests/test_alert_hours.py). Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const AH = require("../web/alert-hours.js");

const CASES = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "alert-hours-cases.json"), "utf8")).cases;

test("each case rings or stays quiet as the list says, with its words", () => {
  assert.ok(CASES.length >= 10);
  for (const c of CASES) assert.strictEqual(AH.held(c.at, c.hours), c.held, c.name);
  assert.ok(CASES.some((c) => c.held) && CASES.some((c) => !c.held), "both kinds of case");
});

test("the words are plain: no semicolon, no dash, Berlin named", () => {
  for (const c of CASES.filter((x) => x.held)) {
    assert.doesNotMatch(c.held, /[;\u2012-\u2015]/);
    assert.match(c.held, /Berlin/);
  }
});

test("the page loads the rule before its alerts", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "web", "index.html"), "utf8");
  const a = html.indexOf('src="/alert-hours.js"'), b = html.indexOf('src="/alerts.js"');
  assert.ok(a > 0 && a < b);
  const js = fs.readFileSync(path.join(__dirname, "..", "web", "alerts.js"), "utf8");
  assert.match(js, /AH\.held\(Date\.now\(\), settings\.alertHours\)/, "the chime asks the rule");
});
