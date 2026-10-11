// Every script of the page parses (2026-10-11: one name declared twice in lab-view.js stopped the whole Review from loading).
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
