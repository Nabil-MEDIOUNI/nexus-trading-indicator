// D174: every script of the Cockpit parses. tools/stress-forming.js did not for a day (a comment swallowed the rest of a line on
// 2026-10-21, D172) and nothing said so: the lint reads the Python files only, and no test loaded that tool.
// Run: node --test cockpit/tests/scripts-parse.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  if (e.isDirectory()) return e.name === "vendor" || e.name === "node_modules" ? [] : walk(p);
  return e.name.endsWith(".js") ? [p] : [];
});

test("every script of the engine, the page, the tools and the research parses", () => {
  const files = ["engine", "web", "tools", "research"].flatMap((d) => walk(path.join(ROOT, d)));
  assert.ok(files.length > 50, `${files.length} scripts`);
  const broken = files.filter((f) => spawnSync(process.execPath, ["--check", f], { encoding: "utf8" }).status !== 0).map((f) => path.relative(ROOT, f));
  assert.deepStrictEqual(broken, []);
});
