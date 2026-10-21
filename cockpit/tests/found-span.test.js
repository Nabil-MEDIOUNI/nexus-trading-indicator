// D171: the L setups' trades are built over the four years their base covers. found_l.js had them fixed at 2022-10-17 to
// 2026-10-17: once Run the backtest rolled the base to 2026-10-21, no L trade of the days since was built, and Check the
// system found 7 forward trades missing from the Backtest list.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const SCRIPT = path.join(__dirname, "..", "research", "autopsy", "04_setups", "found_l.js");
const YEAR = 365.25 * 864e5;
const span = (env) => JSON.parse(execFileSync(process.execPath, ["--no-warnings", SCRIPT], { env: { ...process.env, FOUND_SPAN: "1", ...env } }).toString());

test("the L trades end where their base ends, four years back from it", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-span-"));
  const end = Date.UTC(2026, 9, 21);
  fs.writeFileSync(path.join(dir, "baseL-BTC.json"), JSON.stringify({ coin: "BTC", from: end - 4 * YEAR, to: end }));
  fs.writeFileSync(path.join(dir, "baseL-ETH.json"), JSON.stringify({ coin: "ETH", from: end - 4 * YEAR, to: end - 864e5 }));
  const s = span({ AUTOPSY_OUT: dir, AUTOPSY_END: "" });
  assert.strictEqual(s.to, end); // the latest base's end, not 2026-10-17
  assert.strictEqual(s.from, end - 4 * YEAR);
});

test("AUTOPSY_END, when given, ends them, as it ends base_l.js", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-span-"));
  const s = span({ AUTOPSY_OUT: dir, AUTOPSY_END: "2026-10-25" });
  assert.strictEqual(s.to, Date.UTC(2026, 9, 25));
});
