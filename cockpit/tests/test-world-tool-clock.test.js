// The tools the server starts read the time of day from the one clock (tools/clock.js, PLAN.md Chapter 15 part 2), and
// measure how long something took on the system's clock, so a stopped test clock never stops a time budget.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const TOOLS = path.join(__dirname, "..", "tools");
// started by the server: the detector, its daily re-run, the market map and the scout
const SERVER_TOOLS = ["detect-live.js", "live-vs-backtest.js", "build-map.js", "scout.js"];

test("every tool the server starts loads the clock before anything else", () => {
  for (const f of SERVER_TOOLS) {
    const lines = fs.readFileSync(path.join(TOOLS, f), "utf8").split(/\r?\n/);
    const strict = lines.findIndex((l) => l.trim() === '"use strict";');
    assert.ok(strict >= 0, f);
    assert.match(lines[strict + 1], /^require\("\.\/clock\.js"\);/, `${f}: the clock comes right after "use strict"`);
  }
});

test("no tool the server starts measures a duration with the time of day", () => {
  for (const f of SERVER_TOOLS) {
    const src = fs.readFileSync(path.join(TOOLS, f), "utf8");
    assert.doesNotMatch(src, /Date\.now\(\)\s*-\s*t0|t0\s*=\s*Date\.now\(\)/, `${f}: a duration goes on performance.now()`);
  }
});

test("under a stopped test clock the time of day stands still and a duration still runs", () => {
  const at = 1772323200000;
  const out = spawnSync(process.execPath, ["-e", `
    require(${JSON.stringify(path.join(TOOLS, "clock.js"))});
    const a = Date.now(), p = performance.now();
    const until = p + 60; while (performance.now() < until) {}
    process.stdout.write(JSON.stringify([a, Date.now(), new Date().getTime(), performance.now() - p >= 60]));
  `], { env: { ...process.env, NEXUS_CLOCK: `${at},0,0` }, encoding: "utf8", timeout: 20000 });
  assert.strictEqual(out.status, 0, out.stderr);
  assert.deepStrictEqual(JSON.parse(out.stdout), [at, at, at, true]);
});

test("without a test clock a tool reads the system's clock", () => {
  const env = { ...process.env };
  delete env.NEXUS_CLOCK;
  const out = spawnSync(process.execPath, ["-e", `require(${JSON.stringify(path.join(TOOLS, "clock.js"))}); process.stdout.write(String(Date.now()))`], { env, encoding: "utf8", timeout: 20000 });
  assert.ok(Math.abs(Number(out.stdout) - Date.now()) < 5000);
});
