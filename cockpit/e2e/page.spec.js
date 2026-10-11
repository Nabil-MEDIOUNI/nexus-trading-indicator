// The page itself: the main tabs (Journal, Playbook, Chart: D47), the first frame, the keyboard, accessibility and every screen width.
const { test, expect, openApp, seedTrade, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const spacingAudit = require("./spacing-audit"); // D106, D113: the spacing as the eye sees it

test.describe("the main tabs", () => {
  test("the pages of a trading day in order, the Journal shown first; the empty strategy tabs are gone", async ({ page }) => {
    // D91, D93: Plan, Chart, Journal, Review, Playbook, Analytics, Research (the bar has no Soon pills; each page says it)
    await page.goto("/");
    await expect(page.getByRole("tab", { name: "Journal" })).toHaveAttribute("aria-selected", "true");
    const names = await page.locator("#mainTabs [role=tab]").evaluateAll((els) => els.map((e) => e.childNodes[0].textContent.trim()));
    expect(names).toEqual(["Plan", "Chart", "Journal", "Review", "Playbook", "Analytics", "Research"]);
    for (const name of ["Plan", "Playbook", "Research"]) await expect(page.getByRole("tab", { name, exact: true })).toHaveCount(1); // "Soon" is not in the name
    for (const name of ["Forward Testing", "Backtesting", "Evidence"]) await expect(page.getByRole("tab", { name })).toHaveCount(0);
  });

  test("no dash used as punctuation and no semicolon in any text of any page, nor in a tooltip, a placeholder or a label", async ({ page, app }) => {
    // 2026-10-11, the trader: "never have dashes or ; in any of the application text ever" (D105)
    await seedTrade(app);
    const sweep = () => page.evaluate(() => {
      const re = /[\u2012-\u2015;]|\s-\s/, hits = new Set();
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) { const p = n.parentElement; if (!p || p.closest("script,style,svg,code,[hidden]")) continue; if (re.test(n.textContent)) hits.add(n.textContent.trim().slice(0, 120)); }
      for (const el of document.querySelectorAll("[data-tip],[placeholder],[title],[aria-label]")) for (const a of ["data-tip", "placeholder", "title", "aria-label"]) { const v = el.getAttribute(a); if (v && re.test(v)) hits.add(`${a}: ${v.slice(0, 120)}`); }
      return [...hits];
    });
    for (const p of ["/plan", "/chart", "/journal", "/review", "/playbook", "/analytics", "/research", "/settings"]) {
      await page.goto(p + "?asof=1789806660000"); await page.waitForTimeout(1500);
      expect(await sweep(), p).toEqual([]);
    }
  });

  test("the arrow keys, Home and End move between the tabs with one tab stop", async ({ page }) => {
    await openApp(page);
    await page.getByRole("tab", { name: "Journal" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Review" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("tab", { name: "Research" })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(page.getByRole("tab", { name: "Plan" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#mainTabs [role=tab][tabindex='0']")).toHaveCount(1);
  });

  test("every page has its address, the old ones forward, and the gear opens Settings", async ({ page }) => {
    // D91: /today /chart /journal /review /setups /reports /research /settings; / and /#tab=chart still open their page
    for (const [path, tab, panel] of [["/plan", "Plan", "#todayTab"], ["/chart", "Chart", "#chartTab"], ["/journal", "Journal", "#journalTab"], ["/playbook", "Playbook", "#setupsTab"], ["/analytics", "Analytics", "#reportsTab"], ["/research", "Research", "#researchTab"]]) {
      await page.goto(path + "?asof=1789806660000");
      await expect(page.getByRole("tab", { name: tab, exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(page.locator(panel)).toBeVisible();
    }
    await expect(page.locator("#researchTab .soon-tag")).toHaveText("Coming soon");
    for (const [old, now] of [["/today", /\/plan/], ["/setups", /\/playbook$/], ["/reports", /\/analytics/]]) { await page.goto(old); await expect(page).toHaveURL(now); } // the names of D91 (D93)
    await page.goto("/#tab=chart");
    await expect(page).toHaveURL(/\/chart(\?[^#]*)?$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/journal/);
    await page.getByRole("tab", { name: "Analytics", exact: true }).click();
    await expect(page).toHaveURL(/\/analytics/);
    await page.goBack();
    await expect(page.getByRole("tab", { name: "Journal" })).toHaveAttribute("aria-selected", "true");
    await page.locator("#settingsBtn").click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(page.locator("#settingsTab")).toBeVisible();
    await expect(page.locator("#settingsBtn")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#berlinClock")).toHaveText(/^\d\d:\d\d$/);
  });

  test("Settings: what is kept and where, export, clear the browser, delete only on the typed word; privacy, terms, credits", async ({ page }) => {
    // D91: the trader's data and the honest pages; the chart library's attribution (its logo is hidden on the chart)
    await page.goto("/settings?asof=1789806660000");
    await expect(page.locator(".set-nav a")).toHaveText(["Your data", "Privacy", "Terms", "About and credits"]);
    await expect(page.locator('.set-nav a[aria-current="page"]')).toHaveText("Your data");
    await expect(page.locator(".set-table tbody tr")).toHaveCount(6);
    await expect(page.getByRole("link", { name: "Export everything" })).toHaveAttribute("href", "/api/data/export");
    const del = page.locator("#setDelete");
    await expect(del).toBeDisabled();
    await page.locator("#setDeleteWord").fill("delete");
    await expect(del).toBeDisabled(); // the exact word only
    await page.locator("#setDeleteWord").fill("DELETE");
    await expect(del).toBeEnabled();
    await del.click();
    await expect(page.locator("#setNote")).toContainText("Deleted");
    await page.getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(/\/settings\/privacy/);
    await expect(page.locator(".set-body h2")).toHaveText("Privacy");
    await expect(page.locator(".set-body")).toContainText("no cookies");
    await page.getByRole("link", { name: "About and credits" }).click();
    await expect(page.locator(".set-body")).toContainText("TradingView Lightweight Charts");
    await expect(page.getByRole("link", { name: "TradingView" })).toHaveAttribute("href", "https://www.tradingview.com");
    await page.goBack();
    await expect(page.locator(".set-body h2")).toHaveText("Privacy");
    await expectNoViolations(page);
  });

  test("Reports: the evaluation in R, the equity curve, the spread, the setups and the trades, each with its count", async ({ page, app }) => {
    // D92: from the journal's closed trades here (the test server's reviewed trades have no result)
    for (const [k, r] of [[1, 2.52], [2, -1], [3, 1.5]]) await seedTrade(app, { id: `TRADE|ALGO|rp-${k}`, time: 1789806660000 - (10 - k) * 3600000, rMultiple: r, pattern: k === 2 ? "Sweep" : "Asia touch" }, "closed");
    await page.goto("/analytics?asof=1789806660000");
    await expect(page.locator(".rp-head h2")).toHaveText("Analytics");
    await expect(page.locator(".rp-empty")).toContainText("No reviewed trade with a result yet");
    await page.locator('.rp-src [data-src="journal"]').click();
    await expect(page.locator("#rpN")).toHaveText("3 trades: too few to judge (30 at least)");
    await expect(page.locator(".rp-tile .rp-k")).toHaveText(["Evaluation", "Above the floor", "Today", "Record"]);
    await expect(page.locator(".rp-tile").first().locator(".rp-v")).toContainText("of +10R");
    await expect(page.locator("#rpEquity svg circle")).toHaveCount(3);
    await expect(page.locator(".rp-trades tbody tr")).toHaveCount(3);
    await expect(page.locator(".rp-card").nth(2).locator("tbody th").first()).toContainText("Asia touch");
    // the readout on the curve: the nearest trade's numbers, values first
    const c = await page.locator("#rpEquity svg circle").nth(1).boundingBox();
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
    await expect(page.locator("#rpTip")).toBeVisible();
    await expect(page.locator("#rpTip")).toContainText("Trade 2");
    // the bars are reachable by the keys, each says its count
    await page.locator("#rpHist rect[tabindex]").first().focus();
    await expect(page.locator("#rpTip")).toBeVisible();
    // the choice is kept
    await page.reload();
    await expect(page.locator('.rp-src [data-src="journal"]')).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expectNoViolations(page);
  });

  test("the address bar decides the first frame, before the app scripts arrive", async ({ page }) => {
    await page.route(/journal-view\.js|chart-view\.js|lab-view\.js|main\.js/, (route) => route.abort());
    await page.goto("/#tab=chart");
    await expect(page.getByRole("tab", { name: "Chart" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#chartTab")).toBeVisible();
    await expect(page.locator("#journalTab")).toBeHidden();
    await page.goto("/review");
    await expect(page.getByRole("tab", { name: "Review" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#labTab")).toBeVisible();
    await expect(page.locator("#journalTab")).toBeHidden();
    await page.goto("/analytics"); // a new page's own address, before the app scripts
    await expect(page.getByRole("tab", { name: "Analytics", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#reportsTab")).toBeVisible();
  });

  test("Back returns to the previous tab", async ({ page }) => {
    await openApp(page, { hash: "#tab=chart" });
    await page.getByRole("tab", { name: "Journal" }).click();
    await page.goBack();
    await expect(page.getByRole("tab", { name: "Chart" })).toHaveAttribute("aria-selected", "true");
  });

  test("the killzone cards show the three killzones in Berlin time", async ({ page }) => {
    await openApp(page);
    await expect(page.locator("#kzBoard .kz")).toHaveCount(3);
    await expect(page.locator("#kzBoard")).toContainText("08:00 to 11:00");
    await expect(page.locator("#kzBoard")).toContainText("15:30 to 17:00");
    await expect(page.locator("#kzBoard")).toContainText("19:30 to 22:00");
  });
});

test.describe("keyboard shortcuts", () => {
  test("? opens the list, g h goes to History, n opens Add trade", async ({ page }) => {
    await openApp(page);
    await page.locator("body").press("?");
    await expect(page.locator("#shortcutsDialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.locator("body").press("g");
    await page.locator("body").press("h");
    await expect(page.getByRole("tab", { name: /history/i })).toHaveAttribute("aria-selected", "true");
    await page.locator("body").press("n");
    await expect(page.locator("#addDialog")).toBeVisible();
  });

  test("shortcuts do nothing while typing in a field", async ({ page }) => {
    await openApp(page, { hash: "#view=history" });
    await page.locator("#fSearch").fill("");
    await page.locator("#fSearch").press("n");
    await expect(page.locator("#addDialog")).toBeHidden();
    await expect(page.locator("#fSearch")).toHaveValue("n");
  });
});

for (const width of [320, 768, 1440]) {
  test(`axe finds no violations and nothing scrolls sideways at ${width}px`, async ({ app, page }) => {
    await seedTrade(app, { id: "TRADE|ALGO|open" }, "open");
    await seedTrade(app, { id: "TRADE|ALGO|closed" }, "closed");
    await page.setViewportSize({ width, height: 900 });
    await openApp(page);
    await expect(page.locator("#openTable tbody tr[data-k]")).toHaveCount(1);
    await expectNoViolations(page, `journal, ${width}px`);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await page.getByRole("tab", { name: /history/i }).click();
    await expectNoViolations(page, `history, ${width}px`);
    await page.getByRole("tab", { name: "Review" }).click();
    await expect(page.locator("#labItems .lab-empty, #labItems button").first()).toBeVisible();
    await expectNoViolations(page, `playbook, ${width}px`);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await page.getByRole("tab", { name: "Journal" }).click();
    await page.getByRole("button", { name: "Add trade" }).click();
    await expectNoViolations(page, `add trade, ${width}px`);
  });
}

test.describe("every page loads, reloads and holds still", () => {
  // 2026-10-04: "things are seen before the full page is loaded", "layout shifts on reload", "reloading pages don't break the app"
  test("each address loads and reloads with no script error and no layout shift", async ({ page, app }) => {
    const fs = require("fs"), path = require("path");
    const AT = Date.UTC(2026, 8, 19, 4, 30);
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "review-sample.json"), JSON.stringify({ madeAt: "t", setups: [{ id: `sweep|ALGO|15m|${AT}`, set: "sweep", setTitle: "Sweep", coin: "ALGO", kz: "London", trigTf: "15m", t: AT, side: 1, entry: 0.0968, stop: 0.0955, target: 0.099, targetName: "PDH", plannedR: 1.7, outcome: { R: 1.6, exit: "target", mins: 60 }, level: "Asia low" }] }));
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => { window.__shift = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shift += e.value; }).observe({ type: "layout-shift", buffered: true }); });
    for (const u of ["/", "/#tab=chart", "/review", `/review/${encodeURIComponent("rules|sweep|ALGO|15m|" + AT)}`, "/review/new"]) {
      for (const pass of ["load", "reload"]) {
        if (pass === "load") await page.goto(u); else await page.reload();
        await expect(page.locator("html")).not.toHaveClass(/booting/);
        await page.waitForTimeout(1200);
        const shift = await page.evaluate(() => window.__shift);
        expect(shift, `${u} ${pass}`).toBeLessThan(0.001);
      }
    }
    expect(errors).toEqual([]);
  });
});

test.describe("the shell: the killzone now, nothing cut (D93)", () => {
  test("the top bar says the killzone now and its time left, or the next one", async ({ page }) => {
    await page.goto("/journal?asof=" + Date.UTC(2026, 9, 7, 7, 0)); // 09:00 Berlin: London runs until 11:00
    await expect(page.locator("#kzPill")).toHaveText("London ends in 2h 00m");
    await expect(page.locator("#kzPill")).toHaveClass(/on/);
    await page.goto("/journal?asof=" + Date.UTC(2026, 9, 7, 10, 0)); // 12:00 Berlin: NY AM next, at 15:30
    await expect(page.locator("#kzPill")).toHaveText(/^NY AM starts in 3h 30m$/);
  });

  for (const width of [1440, 1280, 1024]) {
    test(`every page at ${width}px: each tooltip lies whole inside the window, no visible text is clipped`, async ({ page }) => {
      // the trader, 2026-10-10: "make sure none of the text is cut, or tooltips are cut on hovering"
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/plan", "/chart", "/journal", "/review", "/playbook", "/analytics", "/research", "/settings/data"]) {
        await page.goto(path + "?asof=1789806660000");
        await expect(page.locator("html")).not.toHaveClass(/booting/);
        await page.waitForTimeout(path === "/chart" ? 1500 : 400);
        const out = await page.evaluate(() => {
          const vw = innerWidth, vh = innerHeight, bad = [];
          for (const el of document.querySelectorAll("[data-tip]")) {
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height || r.bottom < 0 || r.top > vh || !el.checkVisibility()) continue;
            window.NexusTip.place(el);
            const t = document.getElementById("tipLayer"), q = t.getBoundingClientRect();
            if (t.hidden || t.textContent !== el.dataset.tip || q.left < 0 || q.top < 0 || q.right > vw || q.bottom > vh) bad.push("tip " + el.dataset.tip);
          }
          window.NexusTip.hide();
          for (const el of document.querySelectorAll("body *")) {
            if (el.children.length || !el.textContent.trim() || el.closest(".sr, [hidden], dialog:not([open])") || !el.checkVisibility()) continue;
            const cs = getComputedStyle(el);
            if (cs.overflow === "visible" && cs.textOverflow !== "ellipsis") continue;
            if (el.scrollWidth > el.clientWidth + 1 && !el.title) bad.push("cut " + el.tagName + "." + el.className + " " + el.textContent.trim().slice(0, 30));
          }
          return bad;
        });
        expect(out, `${path} at ${width}px`).toEqual([]);
      }
    });
  }

  for (const width of [1440, 1280, 1024]) {
    test(`every page breathes at ${width}px: nothing touching, no text under 11px, nothing cut or out of its box, room in every card`, async ({ page }) => {
      // the trader, 2026-10-11: "look on how text is broken ... again i want the full application to never have such bugs ... no
      // spacing being applied at the bottom, no breathing space". The Review's audit (e2e/spacing-audit.js, D106) on every page.
      // Not measured: what the chart library draws, and the Nexus table (TradingView's own small table, the trader's look).
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/plan", "/chart", "/journal", "/review", "/playbook", "/analytics", "/research", "/settings/data"]) {
        await page.goto(path + "?asof=1789806660000");
        await expect(page.locator("html")).not.toHaveClass(/booting/);
        await page.waitForTimeout(path === "/chart" ? 1500 : 500);
        const r = await page.evaluate(`(${spacingAudit.toString()})("body", 6, 11, ".tv-lightweight-charts, .sr, .nx-table")`);
        expect([...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut " + x), ...r.room.map((x) => "room " + x)], `${path} at ${width}px`).toEqual([]);
      }
    });
  }

  test("the Journal with trades and the trade panel breathe at 1280 and 1440", async ({ app, page }) => {
    await seedTrade(app, { id: "TRADE|ALGO|open1" }, "open");
    await seedTrade(app, { id: "TRADE|ALGO|done1", entryNote: "clean retrace after the sweep" }, "closed");
    const audit = async (sel, label) => { const r = await page.evaluate(`(${spacingAudit.toString()})(${JSON.stringify(sel)}, 6, 11, ".tv-lightweight-charts, .sr, .nx-table")`); expect([...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut " + x), ...r.room.map((x) => "room " + x)], label).toEqual([]); };
    for (const [w, h] of [[1280, 800], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await openApp(page);
      await expect(page.locator("#openTable .row-open")).toBeVisible();
      await audit("body", `the Journal with trades at ${w}`);
      await page.locator("#openTable .row-open").click();
      await expect(page.locator("#drawer")).toBeVisible();
      await page.waitForTimeout(800);
      await audit("#drawer", `the trade panel at ${w}`);
      await page.keyboard.press("Escape");
    }
  });

  test("a tooltip shows on hover after a moment, inside the window at the right edge, and goes on leaving", async ({ page }) => {
    await openApp(page);
    await page.locator("#helpBtn").hover();
    await expect(page.locator("#tipLayer")).toBeVisible();
    await expect(page.locator("#tipLayer")).toHaveText("How it works");
    const q = await page.locator("#tipLayer").boundingBox(), vw = page.viewportSize().width;
    expect(q.x + q.width).toBeLessThanOrEqual(vw - 7);
    await page.mouse.move(5, 400);
    await expect(page.locator("#tipLayer")).toBeHidden();
  });
});
