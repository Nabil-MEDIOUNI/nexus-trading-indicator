// Mine or not mine (docs/simulator-design.md, The measures, 2. the old plan (git 118643b9^), phase 9, the deciding test): a
// marked trade's result is never shown. A sample of the backtest's trades, marked one by one, the totals only once all are
// marked, and each trade's chart stopped at its order moment for good. On the made up history, Claude a stand-in.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-mine.spec.js
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const { test, expect, ASOF, seedReadable, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const { COINS } = require("../engine/markets.js");
const H = require("../tests/fixtures/known-history.js");
const { api, post, lockedSetup } = require("./simulator-helpers");
const { check: labelsOf } = require("./words-helpers");

const dir = path.join(__dirname, ".tmp", `known-mine-${process.pid}`);
fs.mkdirSync(dir, { recursive: true });
const built = H.build(dir);
test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py"), NEXUS_KRAKEN_DB: built.file, NEXUS_SCOUT_TOO_FEW: "3", NEXUS_FAKE_SCOUT: "1" } });
const DAY = "2024-01-11";

test("a marked trade's result is never shown: only the totals, once every trade is marked, each chart stopped at its order", async ({ page, app }) => {
  test.setTimeout(300000);
  seedReadable(app, { ...Object.fromEntries(COINS.map((c) => [c, []])), BTC: [DAY] });
  execFileSync("python", [path.join(__dirname, "seed-candles.py"), app.dir, "BTC", DAY], { stdio: "pipe", env: { ...process.env, NEXUS_KRAKEN_DB: built.file } });
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, sid } = await lockedSetup(page);
  const c = `/api/v1/courses/${cid}`;
  expect((await post(page, `${c}/setups/${sid}/backtest/bar`, { avg_r: 0, win_rate: 0 }, "bar")).status).toBe(200);
  expect((await post(page, `${c}/setups/${sid}/backtest`, {}, "bt")).status).toBe(202);
  await expect.poll(async () => (await api(page, "GET", `${c}/how`)).body.setups.find((s) => s.id === sid).backtest.run.state, { timeout: 180000 }).toBe("done");
  // the setup's page says where the sample stands, and leads to its own page: one trade at a time
  await page.goto(`/simulator/${cid}/setups/${sid}?asof=${ASOF}`);
  await page.getByRole("link", { name: "Start marking" }).click();
  await expect(page.locator(".sim-mine-page")).toBeVisible();
  const n = Number((await page.locator(".sim-head .k").innerText()).match(/of (\d+)/)[1]);
  expect(n).toBeGreaterThan(1);
  await labelsOf(page, "#simulatorBody", "mine or not mine, a trade to mark", ["Teaching", "London sweep long"]);
  const body = page.locator("#simulatorBody");
  const resultShown = async () => (await body.innerText()).match(/-?\d+(\.\d+)?R\b/);
  for (let i = 0; i < n; i++) {
    await expect(page.locator(".sim-head .k")).toContainText(`Trade ${i + 1} of ${n}`);
    expect(await resultShown(), "no result of any trade while the sample is marked").toBeNull();
    if (i % 2 === 0) await page.getByRole("button", { name: "Mine", exact: true }).click();
    else {
      await page.getByLabel("If not, what did you see that it did not?").fill("The 4H was against it.");
      await page.getByRole("button", { name: "Not mine", exact: true }).click();
    }
    await expect(page.locator(".sim-head .k")).toContainText(`${i + 1} marked`);
  }
  // every trade marked: only the totals of mine against not mine
  await expect(body).toContainText(/Mine: \d+ trades?, -?\d+(\.\d+)?R in all\. Not mine: \d+ trades?, -?\d+(\.\d+)?R in all\./);
  await page.goto(`/simulator/${cid}/setups/${sid}/mine/2?asof=${ASOF}`);
  await expect(body).toContainText("Not mine: The 4H was against it.");
  await expectNoViolations(page);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await hasHorizontalOverflow(page), `nothing overflows at ${width}`).toBe(false);
  }
  // against small changes and the exam, from the page: each number a step, the exam once
  await page.goto(`/simulator/${cid}/setups/${sid}?asof=${ASOF}`);
  const card = page.locator(".sim-how-setup");
  await card.getByRole("button", { name: "Move each number a step" }).click();
  const variants = card.locator('h5:text-is("Against small changes") + .sim-check');
  await expect(variants.locator("tbody tr")).toHaveCount(6, { timeout: 180000 });
  await expect(variants).not.toContainText("Variant ", { timeout: 180000 });
  await expect(variants).toContainText(/\d+ tries for this setup/);
  await card.getByRole("button", { name: "Take the exam" }).click();
  const exam = card.locator('h5:text-is("The exam") + .sim-check');
  await expect(exam).toContainText(/Version 1: (no trade in its months|\d+ trades?)/, { timeout: 180000 });
  await expect(card.getByRole("button", { name: "Take the exam" })).toHaveCount(0);
  await labelsOf(page, "#simulatorBody", "the variants and the exam", ["Teaching", "London sweep long"]);
  // a trade's chart: stopped at its order moment, never played past it, never left for the present
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/simulator/${cid}/setups/${sid}/mine/1?asof=${ASOF}`);
  const href = await page.getByRole("link", { name: "Open its chart" }).getAttribute("href");
  const cut = Date.parse(new URL(href, "http://x").searchParams.get("at"));
  // the server's own candles, which hold the seeded BTC day: the fixture's stand in answers ALGO only
  await page.unroute(/\/api\/candles\?/);
  await page.goto(href);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.state().on, null, { timeout: 30000 });
  const moment = () => page.evaluate(() => ChartView.chart.replay.state().moment);
  expect(await moment()).toBeLessThanOrEqual(cut);
  for (let k = 0; k < 6; k++) await page.keyboard.press("Shift+ArrowRight");
  expect(await moment(), "stepped forward: never past its order").toBeLessThanOrEqual(cut);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => ChartView.chart.replay.state().on), "Escape leaves it in its replay").toBe(true);
});
