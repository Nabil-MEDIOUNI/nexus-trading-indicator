// npm run doctor (tools/doctor.js): each check says ok, or the one thing to do, and never prints a setting's value.
// Run: node --test cockpit/tests/doctor.test.js
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const D = require("../tools/doctor.js");

const runs = (table) => (cmd, args) => table[`${cmd} ${args.join(" ")}`] || { ok: false, out: "" };

test("Node 22.13 or newer passes, an older 22 does not", () => {
  assert.ok(D.checkNode("22.13.0").ok);
  assert.ok(D.checkNode("26.14.0").ok);
  assert.ok(!D.checkNode("22.12.1").ok);
  assert.match(D.checkNode("20.1.0").said, /install Node 22\.13/);
});

test("Python: missing, the Store's stand-in, too old, and a real one", () => {
  const ask = "python -c import sys; print(sys.executable); print('%d.%d.%d' % sys.version_info[:3])";
  assert.match(D.checkPython(runs({})).said, /not found/);
  assert.match(D.checkPython(runs({ [ask]: { ok: true, out: "C:\\Users\\x\\AppData\\Local\\Microsoft\\WindowsApps\\python.exe\n3.12.0\n" } })).said, /Microsoft Store/);
  assert.match(D.checkPython(runs({ [ask]: { ok: true, out: "C:\\Python311\\python.exe\n3.11.9\n" } })).said, /3\.12 or newer/);
  assert.ok(D.checkPython(runs({ [ask]: { ok: true, out: "C:\\Python313\\python.exe\n3.13.1\n" } })).ok);
});

test("the Berlin time zone, when missing, names the one command", () => {
  const r = D.checkTimeZone(runs({}));
  assert.ok(!r.ok);
  assert.match(r.said, /python -m pip install -r requirements\.txt/);
});

test("ruff must be the version CI pins", () => {
  const ok = { "python -m ruff --version": { ok: true, out: "ruff 0.15.8\n" }, "python -m pre_commit --version": { ok: true, out: "pre-commit 4.7.0\n" } };
  assert.ok(D.checkDevTools(runs(ok)).ok);
  const newer = { ...ok, "python -m ruff --version": { ok: true, out: "ruff 0.16.0\n" } };
  assert.match(D.checkDevTools(runs(newer)).said, /requirements-dev\.txt/);
});

test("a script with Windows line ends is named", () => {
  assert.ok(D.checkLineEnds(() => "#!/bin/sh\nexit 0\n").ok);
  const r = D.checkLineEnds((f) => (f.endsWith("validate.sh") ? "#!/bin/bash\r\nexit 0\r\n" : "x\n"));
  assert.ok(!r.ok);
  assert.match(r.said, /indicator\/validate\.sh/);
});

test("a clone inside OneDrive is not ok", () => {
  const env = { OneDrive: path.join("C:", "Users", "x", "OneDrive") };
  assert.ok(!D.checkFolder(path.join(env.OneDrive, "dev", "nexus"), env).ok);
  assert.ok(D.checkFolder(path.join("C:", "dev", "nexus"), env).ok);
});

test("Chrome is looked for on Windows only", () => {
  assert.strictEqual(D.checkChrome(() => false, {}, "linux"), null);
  assert.ok(!D.checkChrome(() => false, { ProgramFiles: "C:\\Program Files" }, "win32").ok);
});

test("the settings say set or not set, and never a value", () => {
  const secret = "my-long-random-topic-4711";
  const rows = D.checkSettings({ NEXUS_NTFY_TOPIC: secret, NEXUS_TRAY: "0" });
  assert.ok(rows.every((r) => !r.said.includes(secret) && !r.said.includes("\"0\"")));
  assert.match(rows.find((r) => r.name === "NEXUS_NTFY_TOPIC").said, /^set/);
  const none = D.checkSettings({}).find((r) => r.name === "NEXUS_NTFY_TOPIC");
  assert.ok(!none.ok, "no topic: the phone gets nothing, so it is a thing to do");
});

test("the clock against Kraken's: a laptop 20 seconds ahead is not ok, no answer says so", async () => {
  const ahead = await D.checkKrakenClock(async () => ({ result: { unixtime: Math.floor(Date.now() / 1000) - 20 } }));
  assert.ok(!ahead.ok);
  assert.ok((await D.checkKrakenClock(async () => ({ result: { unixtime: Math.round(Date.now() / 1000) } }))).ok);
  assert.match((await D.checkKrakenClock(async () => { throw new Error("offline"); })).said, /did not answer/);
});
