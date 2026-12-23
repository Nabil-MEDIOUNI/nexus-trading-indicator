// The frame of every page, as the trader saw it broken on 23 December 2026: the lists lost their full height when he went
// from one to the other, Help scrolled in the middle of the window, an empty page was a few words over a grey field, and a
// page's title, text and button stood on one line.
const { test, expect, ASOF, SYS } = require("./fixtures");
const { fillDesk } = require("./filled-helpers");
const at = (u) => `${u}?asof=${ASOF}`;
const LISTS = ["reviews", "backtest", "forward"];
const PAGES = [["Trials", "/trials"], ["Accounts", `${SYS}/accounts`], ["Statistics", `${SYS}/statistics`], ["Improve", `${SYS}/improve`]];
const box = (page, sel) => page.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) }; });

test("going from one list to another keeps the full page, as a fresh load of it does", async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1485, height: 790 });
  const fresh = {};
  for (const l of LISTS) { await page.goto(at(`${SYS}/${l}`)); await expect(page.locator("#reviewDetail .empty-state")).toBeVisible(); fresh[l] = await box(page, ".review"); expect(fresh[l].bottom, l).toBeGreaterThan(790 - 32); }
  for (const from of LISTS) for (const to of LISTS.filter((l) => l !== from)) {
    await page.goto(at(`${SYS}/${from}`)); await expect(page.locator("#reviewDetail .empty-state")).toBeVisible();
    await page.locator(`.rail a[href$="/${to}"]`).click(); await expect(page).toHaveURL(new RegExp(`/${to}`));
    await expect.poll(() => box(page, ".review"), { message: `${from} to ${to}` }).toEqual(fresh[to]);
    await page.goBack(); await expect.poll(() => box(page, ".review"), { message: `${to} back to ${from}` }).toEqual(fresh[from]);
  }
});

for (const [w, h] of [[1485, 790], [1024, 768], [390, 844]]) {
  test(`a page's title, its text and its controls each have their place, and an empty page fills the window, ${w} px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const [name, url] of PAGES) {
      await page.goto(at(url)); const head = page.locator("main section:visible .rp-head");
      await expect(head.locator("h2")).toHaveText(name); await expect(page.locator("main section:visible [aria-busy=true]")).toHaveCount(0);
      const t = await box(page, "main section:visible .rp-head h2"), lead = await box(page, "main section:visible .rp-lead");
      expect(lead.top, `${name}: the text is under the title`).toBeGreaterThanOrEqual(t.bottom); expect(lead.left, name).toBe(t.left);
      for (const c of await page.locator("main section:visible :is(.rp-ctl, .rp-head-acts) > *").all()) { const r = await c.boundingBox(); if (r && r.height) expect(r.y >= t.bottom || r.x > lead.right, `${name}: a control beside the title`).toBe(true); }
      const empty = page.locator("main section:visible > div > .empty-state"); if (!(await empty.count())) continue;
      const e = await box(page, "main section:visible > div > .empty-state"), foot = w < 768 ? await page.locator(".rail").evaluate((r) => r.getBoundingClientRect().top) : h;
      expect(foot - e.bottom, `${name}: the empty state ends at the window's foot`).toBeLessThanOrEqual(32); expect(foot - e.bottom, name).toBeGreaterThanOrEqual(8);
      const words = await box(page, "main section:visible > div > .empty-state > .empty-state-title"); expect(Math.abs((words.left + words.right) / 2 - (e.left + e.right) / 2), `${name}: centred`).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), `${name}: nothing to scroll`).toBeLessThanOrEqual(0);
    }
  });
}

test("Help scrolls with the window, its two columns stand in the middle and its contents stay in view", async ({ page }) => {
  for (const w of [1485, 1100]) {
    await page.setViewportSize({ width: w, height: 737 }); await page.goto("/help"); await expect(page.locator("#helpBody h2:visible").first()).toBeVisible();
    expect(await page.evaluate(() => [...document.querySelectorAll("#helpTab, #helpTab *")].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).map((e) => e.id || e.className)), "no scrollbar inside the page").toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)).toBe(true);
    const main = await page.evaluate(() => { const m = document.querySelector("main > .wrap").getBoundingClientRect(); return { left: m.left, right: m.right }; }), nav = await box(page, "#helpNav"), card = await box(page, "#helpBody [data-help-pane]:not([hidden])");
    expect(Math.abs((nav.left - main.left) - (main.right - card.right)), `as much room on both sides at ${w}`).toBeLessThanOrEqual(2);
    await page.mouse.move(w / 2, 500); await page.mouse.wheel(0, 600); await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200);
    expect((await box(page, "#helpNav")).top).toBeGreaterThanOrEqual(49);
    await page.locator("#helpNav a", { hasText: "The Chart" }).click(); await expect.poll(() => page.evaluate(() => scrollY), { message: "a new part opens at its top" }).toBe(0);
  }
});

test("a page with something in it keeps its button at the right edge, away from the title", async ({ page, app }) => {
  await fillDesk(app, page); await page.setViewportSize({ width: 1485, height: 790 }); await page.goto("/trials"); await expect(page.locator(".tr-row").first()).toBeVisible();
  const b = await box(page, "#trPlay"), card = await box(page, "#trialsBody > .rp-card"); expect(Math.abs(b.right - card.right)).toBeLessThanOrEqual(1);
});

test("a folded list with no trade open can still be opened again", async ({ page }) => {
  await page.setViewportSize({ width: 1485, height: 790 }); await page.goto(at(`${SYS}/backtest`)); await expect(page.locator("#reviewDetail .empty-state")).toBeVisible();
  await expect(page.locator("#reviewListToggle")).toBeHidden();
  await page.evaluate(() => document.getElementById("reviewListToggle").click()); await expect(page.locator("#reviewListToggle")).toBeVisible();
  await page.locator("#reviewListToggle").click(); await expect(page.locator("#reviewSearch, .review-list input").first()).toBeVisible(); await expect(page.locator("#reviewListToggle")).toBeHidden();
});

test("Settings leaves no hole beside a card, and says its text in cards", async ({ page }) => {
  await page.setViewportSize({ width: 1485, height: 790 });
  await page.goto(at(`${SYS}/live`)); // a tool opened from a system keeps the system's part of Settings
  for (const part of ["trading", "data", "privacy", "terms", "about"]) {
    await page.goto(`/settings/${part}`); await expect(page.locator("#settingsBody h2:not(.rs-shelf)").first()).toHaveText({ trading: "Trading", data: "Your data", privacy: "Privacy", terms: "Terms", about: "About and credits" }[part]); await expect(page.locator("#settingsBody .set-card").first()).toBeVisible(); await expect(page.locator("#settingsBody [aria-busy=true]")).toHaveCount(0);
    // each row of cards reaches the right edge: within 160 px of height no half is left empty
    const holes = await page.evaluate(() => { const b = document.querySelector("#settingsBody .set-body").getBoundingClientRect(), cards = [...document.querySelectorAll("#settingsBody .set-card")].map((c) => c.getBoundingClientRect()).filter((r) => r.height); const top = Math.min(...cards.map((r) => r.top)), foot = Math.max(...cards.map((r) => r.bottom)); const out = []; for (const x of [b.left + b.width * 0.25, b.left + b.width * 0.75]) { let run = 0; for (let y = top; y < foot; y += 8) { run = cards.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) ? 0 : run + 8; if (run > 160) { out.push(Math.round(y)); break; } } } return out; });
    expect(holes, part).toEqual([]);
  }
});

test("a trial that is not there has one way back, the size of a button", async ({ page }) => {
  await page.setViewportSize({ width: 1485, height: 790 }); await page.goto("/trials/nothing-here"); const back = page.locator('#trialsBody a[href="/trials"]');
  await expect(back).toHaveCount(1); expect((await back.boundingBox()).width).toBeLessThan(200);
});

test("the left menu: the fold button at its top, apart from the pages, over the icons when folded", async ({ page }) => {
  for (const h of [790, 600]) {
    await page.setViewportSize({ width: 1485, height: h }); await page.goto(at(`${SYS}/live`)); await page.evaluate(() => localStorage.removeItem("nexusRail")); await page.reload();
    const mid = (sel) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }), first = async () => page.locator("#rail .rail-group .rail-btn:visible").first().evaluate((e) => e.getBoundingClientRect().top);
    let f = await box(page, "#railFold"); expect(Math.abs((await mid("#railFold svg")).x - (await mid("#railLive svg")).x)).toBeLessThanOrEqual(1); expect(f.bottom).toBeLessThanOrEqual(await first());
    await page.locator("#railFold").click(); f = await box(page, "#railFold"); expect(Math.abs((await mid("#railFold")).y - (await mid("#railHLearn")).y), "on the first heading's line").toBeLessThanOrEqual(2); expect(f.bottom).toBeLessThanOrEqual(await first());
    expect((await box(page, "#settingsBtn")).bottom).toBeLessThanOrEqual(h); expect(await page.locator("#rail").evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
    await page.locator("#railFold").click();
  }
});
