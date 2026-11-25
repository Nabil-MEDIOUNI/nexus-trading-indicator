// A simulation's life from the page, by the keyboard only (PLAN.md Chapter 2, c2-001): copy, pause, resume, retire and
// bring back, from its row's menu. Every step is a key: Tab and Enter to the menu, the arrows inside it, Enter to choose.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-life.spec.js
const { test, expect, ASOF } = require("./fixtures");
const { post } = require("./simulator-helpers");

test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01" } });

// the row's menu opened and one item chosen, by keys only: focus walks to the row's More button with Tab
async function choose(page, name, item) {
  const more = page.getByRole("button", { name: `More for ${name}` });
  await page.locator("body").focus();
  for (let i = 0; i < 80 && !(await more.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(more).toBeFocused();
  await page.keyboard.press("Enter");
  const menu = page.locator("#simRowMenu");
  const want = menu.getByRole("menuitem", { name: item, exact: true });
  await expect(want).toBeVisible();
  for (let i = 0; i < 8 && !(await want.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press("ArrowDown");
  await expect(want).toBeFocused();
  await page.keyboard.press("Enter");
}

test("copy, pause, resume, retire and bring back a simulation with the keyboard", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "London mornings", style: "swing", sessions: ["london"] }, "life-new");
  expect(made.status).toBe(201);
  await page.goto(`/simulator?asof=${ASOF}`);
  const row = (name) => page.locator("#simList tbody tr", { has: page.getByRole("link", { name, exact: true }) });
  await expect(row("London mornings")).toHaveCount(1);

  // pause: the row says so, and its menu now offers Resume
  await choose(page, "London mornings", "Pause");
  await expect(row("London mornings").locator(".sim-stands")).toHaveText("Paused");
  await choose(page, "London mornings", "Resume");
  await expect(row("London mornings").locator(".sim-stands")).toHaveText("Learning how you trade");

  // copy: the name dialog takes a name by keyboard, then the copy opens with the same style
  await choose(page, "London mornings", "Copy");
  const name = page.locator("#simRenameName");
  await expect(page.locator("#simRenameH")).toHaveText("Copy the simulation");
  await expect(name).toBeFocused();
  await expect(name).toHaveValue("London mornings copy");
  await page.keyboard.press("Control+A");
  await page.keyboard.type("Swing copy");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/simulator\/c_[a-z0-9]+$/);
  const list = await page.evaluate(() => fetch("/api/v1/courses").then((r) => r.json()));
  const copy = list.courses.find((x) => x.name === "Swing copy");
  expect(copy, "the copy is listed").toBeTruthy();
  const full = await page.evaluate((id) => fetch(`/api/v1/courses/${id}`).then((r) => r.json()), copy.id);
  expect([full.config.goal.style, full.config.windows.checkpoints, full.copied_from]).toEqual(["swing", ["london"], made.body.id]);

  // retire, then bring back from the Retired list
  await page.goto(`/simulator?asof=${ASOF}`);
  await choose(page, "London mornings", "Retire");
  await expect(row("London mornings")).toHaveCount(0);
  const retired = page.locator(".sim-archived summary");
  await expect(retired.locator("b")).toHaveText("Retired");
  await retired.focus();
  await page.keyboard.press("Enter");
  await choose(page, "London mornings", "Bring back");
  await expect(row("London mornings")).toHaveCount(1);
});
