// End-to-end tests for the Cockpit. Each test starts its own Python server on a free port with a temporary journal
// folder (see cockpit/e2e/fixtures.js), so the real journal in cockpit/data is never touched.
//
// Browser: the Playwright Chromium if it is installed, otherwise the Chrome on this computer.
// Override with PW_CHANNEL=msedge (or chrome) when neither is available.
const fs = require("fs");
const { defineConfig, devices } = require("@playwright/test");
const { chromium } = require("playwright-core");

const bundled = (() => { try { return fs.existsSync(chromium.executablePath()); } catch (e) { return false; } })();
const channel = process.env.PW_CHANNEL || (bundled ? undefined : "chrome");

module.exports = defineConfig({
  testDir: "cockpit/e2e",
  globalSetup: require.resolve("./cockpit/e2e/global-setup.js"), // D167: the servers a stopped run left behind
  outputDir: "cockpit/e2e/.tmp/results",
  timeout: 60000,
  expect: { timeout: 10000 },
  fullyParallel: true,
  workers: process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) : 4,
  retries: 1, // a browser test that only fails under the load of a full parallel run gets one more try
  reporter: [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    channel,
    viewport: { width: 1440, height: 900 },
    locale: "en-GB",
    timezoneId: "Europe/Berlin",
    permissions: ["clipboard-read", "clipboard-write"],
    trace: "retain-on-failure",
  },
});
