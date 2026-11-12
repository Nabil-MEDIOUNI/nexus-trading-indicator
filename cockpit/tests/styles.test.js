// The trading styles (cockpit/styles/styles.json, docs/styles/design.md): three styles, each with every field, a record with
// no style a Session one, and the Python reader giving the same answers as this one.
// Run: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("child_process");
const path = require("path");
const S = require("../engine/styles.js").load();

const FIELDS = ["name", "what", "risk_pct", "forming_min", "fast_close", "open_after_h", "order", "fill", "tf", "detector_s", "alert", "trades_a_year"];

test("three styles, each with every field, the faster style the smaller numbers", () => {
  assert.deepEqual(S.keys(), ["sprint", "session", "swing"]);
  for (const k of S.keys()) for (const f of FIELDS) assert.ok(S.profile(k)[f] != null, `${k}.${f}`);
  const p = S.keys().map((k) => S.profile(k));
  for (const f of ["forming_min", "open_after_h", "detector_s"]) assert.ok(p[0][f] < p[1][f] && p[1][f] < p[2][f], f);
  for (const x of p) assert.ok(x.risk_pct > 0 && x.risk_pct <= 1, "a style never risks more than the account's 1 percent");
});

test("a record with no style, or an unknown one, is a Session record", () => {
  assert.equal(S.styleOf({}), "session");
  assert.equal(S.styleOf({ style: "made up" }), "session");
  assert.equal(S.styleOf({ style: "sprint" }), "sprint");
  assert.equal(S.profile("made up").name, "Session");
});

test("the Python reader gives the same answers", () => {
  const code = "import json,sys; sys.path.insert(0,sys.argv[1]); import styles; d=styles.load(); print(json.dumps([styles.keys(d), styles.style_of({},d), styles.style_of({'style':'sprint'},d), styles.profile('swing',d)['open_after_h'], styles.profile('x',d)['name']]))";
  const out = JSON.parse(execFileSync("python", ["-c", code, path.join(__dirname, "..", "server")], { encoding: "utf8" }));
  assert.deepEqual(out, [S.keys(), "session", "sprint", S.profile("swing").open_after_h, "Session"]);
});
