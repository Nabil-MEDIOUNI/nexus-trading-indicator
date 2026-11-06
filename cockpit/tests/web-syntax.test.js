// Every script of the page parses (2026-10-11: one name declared twice in lab-view.js stopped the whole Review from loading;
// 2026-10-20: a comment put inside a one line function swallowed its end and Live showed nothing, D166).
// A plain script that does not parse breaks every page, so it is caught here, in seconds, before any browser test.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

for (const dir of ["web", "engine"]) {
  const root = path.join(__dirname, "..", dir);
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith(".js"))) {
    test(`${dir}/${f} parses`, () => {
      try { execFileSync(process.execPath, ["--check", path.join(root, f)], { stdio: "pipe" }); }
      catch (e) { assert.fail(String(e.stderr || e.message).split("\n").slice(0, 5).join("\n")); }
    });
  }
}

// No control character in any source file (2026-10-11: a patch twice wrote a backspace where a regex held a word boundary, and
// the match silently failed: the Asia low was never marked taken). Tabs, line feeds and carriage returns only.
test("no source file holds a control character", () => {
  const bad = [];
  const ctl = new RegExp("[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f]");
  for (const dir of ["web", "engine", "server", "tools", "e2e", "tests"]) {
    const root = path.join(__dirname, "..", dir);
    for (const f of fs.readdirSync(root).filter((x) => /\.(js|py|css|html)$/.test(x))) {
      if (ctl.test(fs.readFileSync(path.join(root, f), "utf8"))) bad.push(`${dir}/${f}`);
    }
  }
  assert.deepStrictEqual(bad, []);
});
