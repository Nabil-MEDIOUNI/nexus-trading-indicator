// The bodyguard on its page (docs/simulator-design.md, The bodyguard. the old plan (git 118643b9^), phase 11, the deciding test
// in the browser): a setup put on watch on his word, earned once its exam passed, the account on history with what it left
// out and its three checks, and Make it a system on his word.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-account.spec.js
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const { test, expect, ASOF, seedReadable, expectNoViolations } = require("./fixtures");
const { COINS } = require("../engine/markets.js");
const H = require("../tests/fixtures/known-history.js");
const { api, post, lockedSetup } = require("./simulator-helpers");
const { check: labelsOf } = require("./words-helpers");
const { layoutProblems } = require("./layout-rules");

const dir = path.join(__dirname, ".tmp", `known-acct-${process.pid}`);
fs.mkdirSync(dir, { recursive: true });
const built = H.build(dir);
test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py"), NEXUS_KRAKEN_DB: built.file, NEXUS_SCOUT_TOO_FEW: "3", NEXUS_FAKE_SCOUT: "1" } });
const DAY = "2024-01-11";

test("a setup on watch, then earned, the account on history with what it left out, and Make it a system", async ({ page, app }) => {
  test.setTimeout(300000);
  seedReadable(app, { ...Object.fromEntries(COINS.map((c) => [c, []])), BTC: [DAY] });
  execFileSync("python", [path.join(__dirname, "seed-candles.py"), app.dir, "BTC", DAY], { stdio: "pipe", env: { ...process.env, NEXUS_KRAKEN_DB: built.file } });
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, sid } = await lockedSetup(page);
  const c = `/api/v1/courses/${cid}`;
  expect((await post(page, `${c}/setups/${sid}/backtest/bar`, { avg_r: 0, win_rate: 0 }, "bar")).status).toBe(200);
  expect((await post(page, `${c}/setups/${sid}/backtest`, {}, "bt")).status).toBe(202);
  await expect.poll(async () => (await api(page, "GET", `${c}/how`)).body.setups.find((s) => s.id === sid).backtest.run.state, { timeout: 180000 }).toBe("done");
  // the setup's page: learning, then on watch on his word. Earned waits for its exam
  await page.goto(`/simulator/${cid}/setups/${sid}?asof=${ASOF}`);
  const state = page.locator(".sim-one-setup .sim-sec").first();
  await expect(state.locator(".pill")).toHaveText("Learning");
  await expect(state.getByRole("button", { name: "It earned its place" })).toHaveAttribute("aria-disabled", "true");
  await state.getByRole("button", { name: "Put it on watch" }).click();
  await expect(state.locator(".pill")).toHaveText("On watch");
  await labelsOf(page, "#simulatorBody", "a setup on watch", ["Teaching", "London sweep long"]);
  // earned, as his word writes it once its exam passed (the known history holds no trade in the exam's months)
  const file = path.join(app.dir, "simulator", cid, "events.jsonl"), n = fs.readFileSync(file, "utf8").trim().split("\n").length + 1;
  fs.appendFileSync(file, JSON.stringify({ n, id: `e${n}_earn0000`, type: "setup.state", v: 1, at: Date.now(), berlin: "2027-12-01T12:00:00+01:00", key: "earn-1", data: { setup: sid, state: "earned" } }) + "\n");
  await page.reload();
  await expect(state.locator(".pill")).toHaveText("Earned");
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simSetupList tbody tr").first()).toContainText("Earned, version 1");
  // the account on history
  await page.goto(`/simulator/${cid}/account?asof=${ASOF}`);
  await expect(page.locator("h3", { hasText: "Is choosing worth it?" })).toBeVisible({ timeout: 60000 });
  await expect(page.locator(".sim-stats")).toContainText("Started");
  await expect(page.locator("#simulatorBody")).toContainText("Whatever the scout finds next when free");
  await expect(page.locator("#simulatorBody")).toContainText("A trade was still open");
  await labelsOf(page, "#simulatorBody", "the account", ["Teaching"]);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await layoutProblems(page, "#simulatorBody"), `the account at ${width}`).toEqual([]);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await expectNoViolations(page);
  // Make it a system: asked first, Not yet changes nothing
  await page.getByRole("button", { name: "Make it a system" }).click();
  await expect(page.locator("#reviewConfirmTitle")).toHaveText("Make it a system?");
  await page.locator("#reviewConfirmNo").click();
  expect((await api(page, "GET", c)).body.status).toBe("locked");
  await page.getByRole("button", { name: "Make it a system" }).click();
  await page.locator("#reviewConfirmYes").click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}$`));
  await expect(page.locator("#simSysH")).toHaveText("Live");
  const sim = (await api(page, "GET", c)).body;
  expect(sim.status).toBe("graduated");
  expect(sim.release.map((x) => x.setup)).toEqual([sid]);
});
