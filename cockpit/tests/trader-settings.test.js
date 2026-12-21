// The trader's settings as the node tools read them (tools/trader-settings.js): the near warning and the alert hours
// he sets on Settings, Trading, read from the server's own file, with the server's defaults. The server's side:
// tests/test_trader_settings.py. Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const TS = require("../tools/trader-settings.js");

function withFile(body, fn) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-trader-settings-"));
  const file = path.join(d, "settings.json");
  try { if (body !== undefined) fs.writeFileSync(file, JSON.stringify(body)); return fn(file); } finally { fs.rmSync(d, { recursive: true, force: true }); }
}

test("the alert hours: 08:00 to 22:00 Berlin by default, his own when the file holds them, every hour when he turned them off", () => {
  assert.deepStrictEqual(withFile(undefined, TS.alertHoursOf), { from: "08:00", to: "22:00" }, "no file: the default");
  assert.deepStrictEqual(withFile({ sounds: true }, TS.alertHoursOf), { from: "08:00", to: "22:00" }, "no key: the default");
  assert.deepStrictEqual(withFile({ alertHours: { from: "07:30", to: "23:00" } }, TS.alertHoursOf), { from: "07:30", to: "23:00" });
  assert.deepStrictEqual(withFile({ alertHours: { from: "22:00", to: "06:00" } }, TS.alertHoursOf), { from: "22:00", to: "06:00" }, "a span past midnight");
  assert.strictEqual(withFile({ alertHours: null }, TS.alertHoursOf), null, "turned off: every hour");
  assert.strictEqual(withFile({ alertHours: { from: "8:00", to: "22:00" } }, TS.alertHoursOf), null, "hours it cannot read: every hour, as the page and the server");
});

test("the near warning in minutes, as Settings saves it", () => {
  assert.deepStrictEqual(withFile({ near: { min: 12 } }, TS.nearOf), { min: 12 });
  assert.strictEqual(withFile({ near: null }, TS.nearOf), null);
});
