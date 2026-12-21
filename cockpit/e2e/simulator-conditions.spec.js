// From a line to a condition, on a simulation's page (docs/simulator-design.md, From a line to a condition, Locking a
// learning. the old plan (git 118643b9^), phase 6). A kept line turned into a condition, said back by the system, kept or
// corrected in his words. A line the system cannot check yet. His bar before the count, the count on the history, the
// lock and its version. Claude is the stand-in of e2e/fake-claude.py. The count reads the real ALGO history, read only.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-conditions.spec.js
const H = require("./simulator-helpers");
const path = require("path");
const { test, expect, ASOF, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const { api, oneDay, scripted, readTrades, LONDON, TREND } = require("./simulator-helpers");

test.use({ system: false, serverEnv: { ...H.MACHINE_HISTORY, NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });
test.skip(H.NO_HISTORY, H.NO_HISTORY_WHY);

const KEEP = ["You trade when London", "Your stop", "Your entry", "Your target", "You call it off", "You want a level that is well tested"];

test("a kept line becomes a condition he keeps or corrects, his bar comes first, then the count and the lock", async ({ page, app }) => {
  test.setTimeout(300000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, ids, base } = await scripted(page, [["long", LONDON], ["long", LONDON], ["long", LONDON], ["long", TREND]]);
  await readTrades(page, base, ids);
  await page.goto(`/simulator/${cid}/how?asof=${ASOF}`);
  const how = page.locator("#simHow");
  await how.getByRole("button", { name: "Read my days" }).click();
  const line = (start) => how.locator(".sim-line").filter({ has: page.locator(".sim-line-w", { hasText: start }) });
  for (const start of KEEP.slice(0, -1)) await line(start).getByRole("button", { name: "Keep it" }).click();
  const setups = page.locator("#simSetups");
  const prop = setups.locator(".sim-how-setup").filter({ hasText: "Proposed" }).first();
  await prop.getByLabel("Name").fill("London sweep long");
  // a name typed, then the page repaints with the next answer: the name he typed stays
  await line(KEEP[KEEP.length - 1]).getByRole("button", { name: "Keep it" }).click();
  await expect(line(KEEP[KEEP.length - 1]).getByRole("button", { name: "Turn it into a condition" })).toBeVisible();
  await expect(prop.getByLabel("Name")).toHaveValue("London sweep long");
  await prop.getByRole("button", { name: "Name it" }).click();
  const setup = setups.locator(".sim-how-setup", { has: page.locator("h4", { hasText: "London sweep long" }) });
  await expect(setup.locator("h5", { hasText: "Its check" })).toBeVisible();
  // each kept line turned into a condition, said back by the system
  for (const start of KEEP) {
    await line(start).getByRole("button", { name: "Turn it into a condition" }).click();
    await expect(line(start).locator(".sim-cond")).toBeVisible();
  }
  await expect(line("You trade when London").locator(".sim-cond")).toContainText("First, the window is London, and the 5m Asia low was taken.");
  await expect(line("You want a level that is well tested").locator(".sim-cond")).toContainText("What the system cannot check yet");
  await expect(line("You want a level that is well tested").getByRole("button", { name: "Keep it" })).toHaveCount(0);
  // corrected in his words: Claude proposes again, the earlier one kept
  await line("Your stop").getByRole("button", { name: "Not what I mean" }).click();
  await line("Your stop").getByLabel("What is wrong with it?").fill("Two percent under it, not one.");
  await line("Your stop").getByRole("button", { name: "Send" }).click();
  await expect(line("Your stop").locator(".sim-cond")).toContainText("minus 2 percent");
  await expect(line("Your stop").locator("details.sd-earlier")).toContainText("minus 1 percent");
  for (const start of KEEP.slice(0, 5)) await line(start).locator(".sim-cond-box").getByRole("button", { name: "Keep it" }).click();
  await expect(setup).toContainText("5 with a kept condition, 1 the system cannot check yet");
  // his bar before the count, then the count
  await expect(setup.getByRole("button", { name: "Count it" })).toHaveCount(0);
  await setup.getByLabel("Fewest a year").fill("1");
  await setup.getByLabel("Most a year").fill("300");
  await setup.getByRole("button", { name: "Save" }).click();
  await setup.getByRole("button", { name: "Count it" }).click();
  await expect(setup).toContainText("Would have appeared", { timeout: 180000 });
  await expect(setup.locator(".pill", { hasText: "Exploring" })).toBeVisible();
  await expect(setup).toContainText("1 try");
  // settled by two later trades of it, then locked: Version 1
  const sid = await setup.getAttribute("data-setup");
  const later = await scripted(page, [["long", LONDON], ["long", LONDON]], { cid, prefix: "later" });
  await readTrades(page, base, later.ids);
  for (const [i, pid] of later.ids.entries()) expect((await api(page, "POST", `${base}/positions/${pid}/point`, { to: sid }, { "Idempotency-Key": `pt${i}` })).status).toBe(200);
  expect((await api(page, "POST", `/api/v1/courses/${cid}/how/read`, {}, { "Idempotency-Key": "rd2" })).status).toBe(200);
  expect((await api(page, "POST", `/api/v1/courses/${cid}/setups/${sid}/settle`, {}, { "Idempotency-Key": "st" })).status).toBe(200);
  await page.reload();
  await setup.getByRole("button", { name: "Lock" }).click();
  await expect(setup.locator("summary", { hasText: "Version 1" })).toBeVisible();
  await expectNoViolations(page);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await hasHorizontalOverflow(page), `nothing overflows at ${width}`).toBe(false);
  }
});
