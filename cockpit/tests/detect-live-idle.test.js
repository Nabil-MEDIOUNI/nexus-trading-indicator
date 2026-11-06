// With no setup to run the detector answers at once (2026-11-06): no history opened, no feature table built. Before, a run with
// an empty setups file took about 3 minutes of the computer's cores every five minutes to find nothing.
//   node --test cockpit/tests/detect-live-idle.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const TOOL = path.join(__dirname, "..", "tools", "detect-live.js");

test("an empty setups file: an idle answer at once, and the history is never opened", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-idle-"));
  const setups = path.join(dir, "setups.json");
  fs.writeFileSync(setups, JSON.stringify({ setups: [] }));
  const env = { ...process.env, NEXUS_AUTOPSY_SETUPS: setups, NEXUS_KRAKEN_DB: path.join(dir, "no-such-history.sqlite") };
  delete env.NEXUS_LONDON_SETUP;
  const t0 = Date.now(), r = spawnSync(process.execPath, ["--no-warnings", TOOL], { env, encoding: "utf8" });
  assert.strictEqual(r.status, 0, r.stderr);
  const got = JSON.parse(r.stdout);
  assert.deepStrictEqual(got.findings, []);
  assert.deepStrictEqual(got.errors, []);
  assert.strictEqual(got.idle, "no setup to run");
  assert.ok(Date.now() - t0 < 10000, "answers in seconds");
  assert.ok(!fs.existsSync(path.join(dir, "no-such-history.sqlite")), "the history was not opened");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("the London setup switched on still runs the scan", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-idle-"));
  const setups = path.join(dir, "setups.json");
  fs.writeFileSync(setups, JSON.stringify({ setups: [] }));
  const env = { ...process.env, NEXUS_AUTOPSY_SETUPS: setups, NEXUS_LONDON_SETUP: "1", NEXUS_KRAKEN_DB: path.join(dir, "no-such-history.sqlite") };
  const r = spawnSync(process.execPath, ["--no-warnings", TOOL], { env, encoding: "utf8" });
  assert.ok(!/"idle"/.test(r.stdout || ""), "not idle when a setup is on");
  fs.rmSync(dir, { recursive: true, force: true });
});
