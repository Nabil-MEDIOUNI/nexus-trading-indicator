// live-vs-backtest.js with no setup or no backtest of them (the platform as it starts: setups.json empty, no found.json):
// it says there is nothing to compare and ends cleanly, it never throws on the missing file.
// Run: node --test cockpit/tests/live-vs-backtest-idle.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const TOOL = path.join(__dirname, "..", "tools", "live-vs-backtest.js");

function run(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-lvb-"));
  try {
    for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), JSON.stringify(body));
    return spawnSync(process.execPath, [TOOL, "--days", "1"], { env: { ...process.env, NEXUS_SETUPS_DIR: dir }, encoding: "utf8", timeout: 60000 });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("no setup and no backtest file: nothing to compare, a clean end", () => {
  const r = run({ "setups.json": { setups: [] } });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /nothing to compare/);
});

test("a setup but no backtest of it yet: nothing to compare, a clean end", () => {
  const r = run({ "setups.json": { setups: [{ key: "s1", name: "A setup", module: "cockpit/setups/s1/live.js" }] } });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /nothing to compare/);
});
