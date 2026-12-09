// Every page of the platform at every width from a small phone to a wide screen, his laptop (1536 by 864) included, held to
// the layout rules (layout-rules.js). One report lists every slip by page and width, so a run shows all that is left to
// fix. The test passes when the report is empty. NEXUS_SHOTS=<folder> keeps a picture of each.
// Moved from simulator, where the same check also walks the Simulator's pages.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/platform-layout.spec.js
const fs = require("fs");
const path = require("path");
const { test, expect, ASOF } = require("./fixtures");
const { layoutProblems } = require("./layout-rules");

const WIDTHS = [[320, 700], [390, 844], [768, 1024], [1280, 900], [1536, 864], [1920, 1080]];

async function sweep(page, pages, report) {
  for (const [label, url, root, ready] of pages) {
    await page.goto(url.includes("?") ? `${url}&asof=${ASOF}` : `${url}?asof=${ASOF}`);
    await expect(page.locator(ready).first()).toBeVisible({ timeout: 30000 });
    for (const [w, h] of WIDTHS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(200);
      const got = await layoutProblems(page, root, { noUpper: false });
      if (got.length) report.push({ page: label, width: w, problems: got });
      if (process.env.NEXUS_SHOTS) await page.screenshot({ path: path.join(process.env.NEXUS_SHOTS, `${label.replace(/\W+/g, "-")}-${w}.png`), fullPage: true });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }
}

test("every page of the platform, every width", async ({ page }) => {
  test.setTimeout(900000);
  const report = [];
  const parts = ["trading", "data", "privacy", "terms", "about"].map((p) => [`Settings, ${p}`, `/settings/${p}`, "main", "main h2:visible"]);
  const pages = ["live", "forward", "backtest", "reviews", "accounts", "statistics", "improve"].map((p) => [p, `/${p}`, "main", "main :is(h2, h3, table):visible"]);
  await sweep(page, [["the Chart", "/chart", "main", "#cvChart"], ["Help", "/help", "main", "main h2:visible"], ...parts, ...pages], report);
  const file = path.join(process.env.NEXUS_SHOTS || test.info().outputDir, "platform-layout-report.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(report, null, 1));
  expect(report, `the slips, also in ${file}`).toEqual([]);
});
