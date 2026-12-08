// A shell script or a git hook with Windows line ends stops at its first line in bash. .gitattributes keeps them LF on every
// checkout, also with core.autocrlf true (Git for Windows' default). Run: node --test cockpit/tests/line-ends.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..", "..");
const files = execFileSync("git", ["ls-files", "*.sh", ".husky/*"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);

test("every shell script and git hook is checked out with LF line ends", () => {
  assert.ok(files.includes("indicator/validate.sh"), "the Pine check is among them");
  const crlf = files.filter((f) => fs.readFileSync(path.join(ROOT, f), "latin1").includes("\r\n"));
  assert.deepStrictEqual(crlf, [], "these have Windows line ends")
});

test(".gitattributes keeps them LF", () => {
  const attrs = execFileSync("git", ["check-attr", "eol", "--", ...files], { cwd: ROOT, encoding: "utf8" });
  for (const f of files) assert.match(attrs, new RegExp(`${f.replace(/[.*]/g, "\\$&")}: eol: lf`), f);
});
