// Every dialog opens centered, never stuck to a corner (a stray CSS class once removed the auto margins of the help dialog).
const { test, expect, openApp } = require("./fixtures");

async function expectCentered(page, selector) {
  const box = await page.locator(selector).boundingBox();
  const vp = page.viewportSize();
  // The page keeps its scrollbar gutter while a dialog is open (so nothing behind jumps), which moves the centre by half of it at most.
  expect(Math.abs(box.x + box.width / 2 - vp.width / 2), `${selector} horizontal centre`).toBeLessThan(9);
  expect(box.y, `${selector} top`).toBeGreaterThan(0);
  expect(box.y + box.height, `${selector} bottom`).toBeLessThanOrEqual(vp.height);
}

for (const width of [1440, 1024, 390]) {
  test(`the help and shortcuts dialogs open in the middle at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openApp(page);
    await page.locator("#helpBtn").click();
    await expect(page.locator("#helpDialog")).toBeVisible();
    await expectCentered(page, "#helpDialog");
    await page.keyboard.press("Escape");
    await page.locator("#footHelpBtn").click();
    await expect(page.locator("#helpDialog")).toBeVisible();
    await expectCentered(page, "#helpDialog");
    await page.keyboard.press("Escape");
    await page.locator("#shortcutsBtn").click();
    await expect(page.locator("#shortcutsDialog")).toBeVisible();
    await expectCentered(page, "#shortcutsDialog");
  });
}

test("the add trade dialog opens in the middle", async ({ page }) => {
  await openApp(page, { hash: "#view=journaled" });
  await page.locator("#addTradeBtn").click();
  await expect(page.locator("#addDialog")).toBeVisible();
  await expectCentered(page, "#addDialog");
});
