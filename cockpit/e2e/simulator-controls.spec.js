// Every control of every Simulator screen answers the hand and the keyboard (the goal sheet's check 6, the trader on
// 2026-11-20: "clickable elements and their hover/click effects etc. and a11y"): a hover and a press change how it looks, a
// keyboard focus draws a ring of 2px or more, the pointer is a hand, every target is 24 by 24 px at least (control-audit.js).
// simulator.spec.js audits the home, four parts and a draft at two widths. This file audits what is left, at 1440px: the New
// game form, the other seven parts, the lock and archive dialogs, the systems card, Settings' Games and Help's Simulator part.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-controls.spec.js
const { test, expect, ASOF, SYS, SYSTEM_ID, expectNoViolations } = require("./fixtures");
const controlAudit = require("./control-audit");

const api = (page, method, path, body, headers = {}) => page.evaluate(async ([m, p, b, h]) => {
  const r = await fetch(p, { method: m, headers: { "Content-Type": "application/json", ...h }, body: b === undefined ? undefined : JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, path, body, headers]);

test.describe("every Simulator screen, at 1440px", () => {
  test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1440, height: 1000 }); });

  test("the New game form and the seven parts simulator.spec leaves out", async ({ page }) => {
    test.setTimeout(900000);
    await page.goto(`/simulator/new?asof=${ASOF}`);
    await expect(page.locator("#simNewForm")).toBeVisible();
    expect(await controlAudit(page, "#simulatorBody"), "the New game form").toEqual([]);
    const g = (await api(page, "POST", "/api/v1/games", { name: "Controls", style: "day" }, { "Idempotency-Key": "controls" })).body;
    for (const part of ["markets", "chart", "blindness", "account", "orders", "claude", "mastery", "graduation"]) {
      await page.goto(`/simulator/${g.id}/setup/${part}?asof=${ASOF}`);
      await expect(page.locator(".sim-editor")).toBeVisible();
      expect(await controlAudit(page, "#simulatorBody"), part).toEqual([]);
    }
  });

  test("the lock dialog and the archive dialog", async ({ page }) => {
    test.setTimeout(300000);
    await page.goto(`/simulator?asof=${ASOF}`);
    const g = (await api(page, "POST", "/api/v1/games", { name: "Dialogs", style: "day" }, { "Idempotency-Key": "dialogs" })).body;
    await page.goto(`/simulator/${g.id}/setup/summary?asof=${ASOF}`);
    await page.locator("#simLock").click();
    await expect(page.locator("#simLockDlg")).toBeVisible();
    expect(await controlAudit(page, "#simLockDlg"), "the lock dialog").toEqual([]);
    await page.keyboard.press("Escape");
    await page.goto(`/simulator/${g.id}?asof=${ASOF}`);
    await page.locator('#simulatorBody [data-sim="archive"]').first().click();
    await expect(page.locator("#simArchiveDlg")).toBeVisible();
    expect(await controlAudit(page, "#simArchiveDlg"), "the archive dialog").toEqual([]);
  });

  test("the systems card on the home, Settings' Games and Help's Simulator part", async ({ page }) => {
    test.setTimeout(300000);
    await page.goto(`/simulator/${SYSTEM_ID}?asof=${ASOF}`);
    await expect(page.locator(".sim-systems")).toBeVisible();
    await expect(page.locator(".sim-systems a")).toHaveAttribute("href", `${SYS}/live`);
    expect(await controlAudit(page, ".sim-systems"), "the systems card").toEqual([]);
    await page.goto(`/settings/games?asof=${ASOF}`);
    await expect(page.locator("#setGames table")).toBeVisible();
    expect(await controlAudit(page, "#settingsBody"), "Settings, Games").toEqual([]);
    await page.goto(`/help/simulator?asof=${ASOF}`);
    await expect(page.locator('[data-help-pane="simulator"]')).toBeVisible();
    expect(await controlAudit(page, '#helpNav'), "Help's contents").toEqual([]);
  });
});

// the goal sheet's check 7: axe on every Simulator screen at three widths, and the whole path with the keyboard alone
test.describe("accessibility of every Simulator screen", () => {
  test("axe finds nothing on any screen at 390px, 1024px and 1440px", async ({ page }) => {
    test.setTimeout(600000);
    await page.goto(`/simulator?asof=${ASOF}`);
    const g = (await api(page, "POST", "/api/v1/games", { name: "Axe", style: "day" }, { "Idempotency-Key": "axe" })).body;
    const screens = ["/simulator", "/simulator/new", `/simulator/${g.id}`, ...["goal", "markets", "days", "windows", "chart", "blindness", "account", "orders", "claude", "mastery", "graduation", "summary"].map((p) => `/simulator/${g.id}/setup/${p}`), `/simulator/${SYSTEM_ID}`, "/settings/games", "/help/simulator"];
    for (const [w, h] of [[390, 844], [1024, 768], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      for (const s of screens) {
        await page.goto(`${s}?asof=${ASOF}`);
        await expect(page.locator("main")).toBeVisible();
        await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0); // its content read (the live feeds never let the network rest)
        await expectNoViolations(page, `${s} at ${w}px`);
      }
    }
  });

  test("the keyboard alone: a new game, a part changed, the summary, the lock, and the level that opens", async ({ page }) => {
    test.setTimeout(300000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/simulator/new?asof=${ASOF}`);
    const tabTo = async (sel, max = 80) => { for (let i = 0; i < max; i++) { if (await page.evaluate((s) => document.activeElement && document.activeElement.matches(s), sel)) return; await page.keyboard.press("Tab"); } throw new Error(`Tab never reached ${sel}`); };
    await tabTo("#simNewName");
    await page.keyboard.type("Keys only");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/setup\/goal/);
    const id = page.url().match(/\/simulator\/(g_[a-z0-9]+)\//)[1];
    await tabTo(`#simForm .review-seg button[data-v='"scalp"']`); // the value as JSON, its quotes included
    await page.keyboard.press("Space");
    await expect(page.locator("#simSaveState")).toHaveText(/^Saved at/);
    await tabTo('.sim-parts a[href$="/summary"]');
    await page.keyboard.press("Enter");
    await expect(page.locator(".sim-summary")).toContainText("scalping", { ignoreCase: true });
    await tabTo("#simLock");
    await page.keyboard.press("Enter");
    await expect(page.locator("#simLockDlg")).toBeVisible();
    await expect(page.locator("#simLockNo")).toBeFocused(); // the safe choice has the focus
    await page.keyboard.press("Tab");
    await expect(page.locator("#simLockYes")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/simulator/${id}$`));
    await expect(page.locator('.sim-level[data-state="current"]')).toHaveCount(1);
    expect((await api(page, "GET", `/api/v1/games/${id}`)).body.status).toBe("locked");
  });
});
