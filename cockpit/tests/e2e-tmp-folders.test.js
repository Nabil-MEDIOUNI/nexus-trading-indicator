// Each browser test file keeps its own folder under e2e/.tmp. CI runs every file in one Playwright process, which loads
// them all with the same pid, so two files that name the same folder build the same file twice (CI on Linux, 10 December
// 2026: "table agg already exists" in simulator-scout, after simulator-mine). Run: node --test cockpit/tests/e2e-tmp-folders.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const E2E = path.join(__dirname, "..", "e2e");

test("no two browser test files name the same folder under .tmp at load time", () => {
  const seen = new Map();
  for (const f of fs.readdirSync(E2E).filter((x) => x.endsWith(".spec.js"))) {
    const src = fs.readFileSync(path.join(E2E, f), "utf8");
    for (const m of src.matchAll(/^const \w+ = path\.join\(__dirname, "\.tmp", `([^`]+)`\)/gm)) {
      assert.ok(!seen.has(m[1]), `${f} and ${seen.get(m[1])} both build in .tmp/${m[1]}`);
      seen.set(m[1], f);
    }
  }
  assert.ok(seen.size >= 3, "the files that build a history at load time are found");
});
