// The trade table: fills the width without a scrollbar, one type style, one pointer, and focus rings only on controls.
const { test, expect, openApp, startScan, seedTrade } = require("./fixtures");

async function seed(app) {
  await seedTrade(app, { id: "ALGO|c1" }, "closed");
  await seedTrade(app, { id: "BTC|t1", coin: "BTC", time: 1789806600000, entry: 60000, stop: 30000, target: 120000 }, "open"); // another coin, so the ALGO setup stays
}

for (const width of [1280, 1366, 1440, 1600, 1920]) {
  for (const drawer of [false, true]) {
    test(`table has no scrollbar and stretches at ${width}px${drawer ? " with the panel open" : ""}`, async ({ page, app }) => {
      await page.setViewportSize({ width, height: 900 });
      await seed(app);
      await openApp(page, { start: true });
      if (drawer) { await page.locator("#enterTable .row-open").first().click(); await expect(page.locator("#drawer")).toBeVisible(); }
      for (const view of ["enter", "open", "history"]) {
        await page.evaluate((v) => setView(v), view); // the open panel covers the tabs, so switch the list directly
        const m = await page.evaluate((v) => { const w = document.querySelector(`.tbl-wrap[data-for="${v}"]`), t = document.getElementById(v + "Table"); return { scroll: w.scrollWidth > w.clientWidth, wrap: w.clientWidth, table: t.getBoundingClientRect().width, doc: document.documentElement.scrollWidth > document.documentElement.clientWidth }; }, view);
        expect(m.scroll, view).toBe(false);
        expect(m.doc, view).toBe(false);
        expect(Math.abs(m.table - m.wrap), `${view} fills the width`).toBeLessThan(2);
      }
    });
  }
}

test("every column has a visible title, including Actions", async ({ page, app }) => {
  await seed(app);
  await openApp(page, { hash: "#view=history" });
  const heads = await page.locator("#historyTable thead th").evaluateAll((t) => t.map((x) => x.textContent.trim()));
  expect(heads).toContain("Actions");
  expect(heads.every(Boolean)).toBe(true);
});

test("headers and cells use one type style in every table", async ({ page, app }) => {
  await seed(app);
  await openApp(page, { start: true });
  const read = () => page.evaluate(() => {
    const out = { th: new Set(), td: new Set(), num: new Set() };
    for (const t of document.querySelectorAll("table.trades")) {
      if (!t.getClientRects().length) continue;
      for (const th of t.querySelectorAll("th")) { const c = getComputedStyle(th); out.th.add(`${c.fontFamily.split(",")[0].replace(/"/g, "")}|${c.fontSize}|${c.fontWeight}`); }
      for (const td of t.querySelectorAll("tbody tr:not(.empty) td")) { const c = getComputedStyle(td); (td.classList.contains("num") ? out.num : out.td).add(`${c.fontFamily.split(",")[0].replace(/"/g, "")}|${c.fontSize}`); }
    }
    return { th: [...out.th], td: [...out.td], num: [...out.num] };
  });
  for (const view of ["enter", "open", "history"]) {
    await page.locator(`#tab-${view}`).click();
    const r = await read();
    expect(r.th, `${view} headers`).toEqual(["Geist|14px|500"]);
    expect(r.td.every((x) => x.endsWith("|15px")), `${view} cells ${r.td}`).toBe(true);
    expect(r.num.every((x) => x.startsWith("Geist Mono|15px")), `${view} numbers ${r.num}`).toBe(true);
  }
  await page.locator("#tabBacktestBtn").click();
  await page.locator("#symbol").selectOption("ALGO");
  await page.locator("#daysBack").fill("5");
  await page.locator("#runBtn").click();
  await expect(page.locator("#status")).toContainText(/Done/, { timeout: 60000 });
  const r = await read();
  expect(r.th).toEqual(["Geist|14px|500"]);
  expect(r.td.every((x) => x.endsWith("|15px")), `backtest cells ${r.td}`).toBe(true);
});

test("the whole row shows the pointer and the hover color, in every table", async ({ page, app }) => {
  await seed(app);
  await openApp(page, { start: true });
  for (const view of ["enter", "open", "history"]) {
    await page.locator(`#tab-${view}`).click();
    const row = page.locator(`#${view}Table tbody tr[data-k]`).first();
    for (const i of [1, 4, 6]) {
      const td = row.locator("td").nth(i);
      if (!(await td.isVisible())) continue;
      expect(await td.evaluate((e) => getComputedStyle(e).cursor), `${view} cell ${i}`).toBe("pointer");
    }
    await row.locator("td").nth(1).hover();
    expect(await row.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
    await row.locator("td").nth(1).click();
    await expect(page.locator("#drawer")).toBeVisible();
    await page.keyboard.press("Escape");
  }
});

test("clicking anywhere on a row opens the trade (padding included)", async ({ page, app }) => {
  await seed(app);
  await openApp(page, { hash: "#view=history" });
  const box = await page.locator("#historyTable tbody tr[data-k] td").nth(3).boundingBox();
  await page.mouse.click(box.x + 3, box.y + 3);
  await expect(page.locator("#drawer")).toBeVisible();
});

test("no container, only controls, ever shows a focus ring", async ({ page, app }) => {
  await seed(app);
  await openApp(page, { start: true });
  const bad = () => page.evaluate(() => {
    const interactive = "a[href], button, input, select, textarea, summary, [role=tab], canvas, [tabindex='0']";
    return [...document.querySelectorAll("body *")].filter((e) => e.getClientRects().length && !e.closest("[hidden]")).filter((e) => {
      if (e.matches(interactive)) return false;
      const c = getComputedStyle(e);
      const ring = (c.outlineStyle !== "none" && parseFloat(c.outlineWidth) > 0) || /rgb\(11, 92, 173\)/.test(c.boxShadow);
      return ring && e.matches(":focus, :focus-visible, :focus-within") === false ? false : ring;
    }).map((e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + "." + String(e.className).slice(0, 20));
  });
  await page.locator(".skip").focus();
  await page.keyboard.press("Enter"); // the skip link puts focus on main
  expect(await bad(), "after the skip link").toEqual([]);
  for (const id of ["#tab-history", "#tab-open", "#tab-enter"]) { await page.locator(id).click(); expect(await bad(), id).toEqual([]); }
  await page.locator("#enterTable .row-open").first().click();
  expect(await bad(), "panel open").toEqual([]);
  for (let i = 0; i < 25; i++) { await page.keyboard.press("Tab"); expect(await bad(), `tab ${i}`).toEqual([]); }
  await page.keyboard.press("Escape");
  await page.locator("#main").focus();
  expect(await page.locator("#main").evaluate((e) => getComputedStyle(e).outlineStyle)).toBe("none");
  expect(await page.locator(".tbl-wrap").first().evaluate((e) => getComputedStyle(e).outlineStyle)).toBe("none");
});
