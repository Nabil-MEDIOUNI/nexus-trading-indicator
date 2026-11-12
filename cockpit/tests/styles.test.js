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

// ---- step 3 of the design: the top bar's switch and what the pages show for it
test("the switch: a known style is itself, anything else is All", () => {
  assert.equal(S.choice("sprint"), "sprint");
  for (const x of ["", null, undefined, "all", "made up", "Sprint"]) assert.equal(S.choice(x), "", String(x));
});

test("only: the records of the chosen style, every record for All, a record with no style a Session one", () => {
  const list = [{ id: 1 }, { id: 2, style: "sprint" }, { id: 3, style: "swing" }, { id: 4, style: "made up" }, { id: 5, style: "session" }];
  const ids = (key) => S.only(list, key).map((r) => r.id);
  assert.deepEqual(ids(""), [1, 2, 3, 4, 5]);
  assert.deepEqual(ids("made up"), [1, 2, 3, 4, 5]); // an unknown choice is All
  assert.deepEqual(ids("sprint"), [2]);
  assert.deepEqual(ids("session"), [1, 4, 5]);
  assert.deepEqual(ids("swing"), [3]);
  assert.deepEqual(S.only(null, "sprint"), []);
});

test("split: the records by style in the file's order, a style with none left out", () => {
  const got = S.split([{ id: 1, style: "swing" }, { id: 2 }, { id: 3, style: "swing" }]);
  assert.deepEqual(got.map((g) => [g.key, g.name, g.list.map((r) => r.id)]), [["session", "Session", [2]], ["swing", "Swing", [1, 3]]]);
  assert.deepEqual(S.split([]), []);
});

test("the accounts by style: each style's own trades and R, and the accounts it traded in that passed or failed", () => {
  const t = (R, style) => (style ? { R, style } : { R });
  const list = [
    { n: 3, result: null, trades: [t(1.5, "sprint"), t(-1), t(null, "sprint")] }, // running, one Sprint trade still open
    { n: 2, result: "passed", trades: [t(1.5), t(1.5), t(-1, "sprint")] },
    { n: 1, result: "failed", trades: [t(-1), t(-1, "made up")] },
  ];
  const by = Object.fromEntries(S.accounts(list).map((x) => [x.key, x]));
  assert.deepEqual(Object.keys(by), ["sprint", "session"]); // no Swing trade: no Swing line
  assert.deepEqual(by.sprint, { key: "sprint", name: "Sprint", trades: 3, closed: 2, won: 1, totalR: 0.5, avgR: 0.25, accounts: 2, passed: 1, failed: 0 });
  assert.deepEqual(by.session, { key: "session", name: "Session", trades: 5, closed: 5, won: 2, totalR: 0, avgR: 0, accounts: 3, passed: 1, failed: 1 });
  assert.deepEqual(S.accounts([]), []);
});

test("the top bar's buttons and its menu name the styles of the file, All first", () => {
  const html = require("fs").readFileSync(path.join(__dirname, "..", "web", "index.html"), "utf8");
  const want = [["", "All"], ...S.keys().map((k) => [k, S.profile(k).name])];
  const seg = html.match(/<div class="lab-seg" id="styleSeg"[^>]*>(.*?)<\/div>/s)[1], sel = html.match(/<select id="styleSelect"[^>]*>(.*?)<\/select>/s)[1];
  assert.deepEqual([...seg.matchAll(/<button type="button" data-style="([a-z]*)"[^>]*>([^<]+)<\/button>/g)].map((m) => [m[1], m[2]]), want);
  assert.deepEqual([...sel.matchAll(/<option value="([a-z]*)">([^<]+)<\/option>/g)].map((m) => [m[1], m[2]]), want);
});
