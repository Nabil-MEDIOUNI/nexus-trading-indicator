// The page itself: the main tabs (Journal, Playbook, Chart: D47), the first frame, the keyboard, accessibility and every screen width.
const { test, expect, openApp, seedTrade, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const spacingAudit = require("./spacing-audit"); // D106, D113: the spacing as the eye sees it

test.describe("the main tabs", () => {
  test("the pages of a trading day in order, the Journal shown first; the empty strategy tabs are gone", async ({ page }) => {
    // D146: Trade, Setups, Journal, Research (Settings behind the gear), each with its views in a row under the bar
    await page.goto("/");
    await expect(page.getByRole("tab", { name: "Journal" })).toHaveAttribute("aria-selected", "true");
    const names = await page.locator("#mainTabs [role=tab]").evaluateAll((els) => els.map((e) => e.childNodes[0].textContent.trim()));
    expect(names).toEqual(["Trade", "Setups", "Journal", "Research"]);
    const views = await page.locator("#subTabs [role=tab]").evaluateAll((els) => els.map((e) => e.textContent.trim()));
    expect(views).toEqual(["Trades", "Reviews", "Statistics"]);
    for (const name of ["Setups", "Research"]) await expect(page.getByRole("tab", { name, exact: true })).toHaveCount(1); // "Soon" is not in the name
    for (const name of ["Forward Testing", "Backtesting", "Evidence"]) await expect(page.getByRole("tab", { name })).toHaveCount(0);
  });

  test("the row of views under the bar is the Journal's tabs (one look for every control, D129)", async ({ page }) => {
    // the twin test: a view tab against an Open or History tab of the Journal, the same height, font, border and colour
    await page.goto("/journal");
    const style = (sel) => page.locator(sel).first().evaluate((el) => { const s = getComputedStyle(el); return { h: el.getBoundingClientRect().height, font: s.font, border: s.borderBottomWidth + " " + s.borderBottomStyle, radius: s.borderRadius, pad: s.padding, color: s.color }; });
    const twin = await style("#viewTabs [role=tab][aria-selected='true']"), mine = await style("#subTabs [role=tab][aria-selected='true']");
    expect(mine).toEqual(twin);
    await page.getByRole("tab", { name: "Trade", exact: true }).click();
    expect(await page.locator("#subTabs [role=tab]").allTextContents()).toEqual(["Chart", "Plan"]);
    await page.getByRole("tab", { name: "Research" }).click();
    await expect(page.locator("#subTabs [role=tab]")).toHaveCount(0); // one view: the row stays, empty, so nothing moves (D56)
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
    for (const p of ["/trade", "/trade/plan", "/journal", "/journal/reviews", "/journal/stats", "/setups", "/setups/found", "/setups/live", "/research", "/settings"]) {
      await page.goto(p + "?asof=1789806660000"); await page.waitForTimeout(1500);
      expect(await sweep(), p).toEqual([]);
    }
  });

  test("the arrow keys, Home and End move between the tabs with one tab stop", async ({ page }) => {
    await openApp(page);
    await page.getByRole("tab", { name: "Journal" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Research" })).toBeFocused();
    await page.keyboard.press("Home");
    await expect(page.getByRole("tab", { name: "Trade", exact: true })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("End");
    await expect(page.getByRole("tab", { name: "Research" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#mainTabs [role=tab][tabindex='0']")).toHaveCount(1);
    // the row of views under the bar moves the same way (D146)
    await page.getByRole("tab", { name: "Trade", exact: true }).click();
    await page.getByRole("tab", { name: "Chart" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Plan" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#subTabs [role=tab][tabindex='0']")).toHaveCount(1);
  });

  test("every page has its address, the old ones forward, and the gear opens Settings", async ({ page }) => {
    // D91: /today /chart /journal /review /setups /reports /research /settings; / and /#tab=chart still open their page
    for (const [path, tab, panel] of [["/trade", "Trade", "#chartTab"], ["/trade/plan", "Trade", "#todayTab"], ["/journal", "Journal", "#journalTab"], ["/journal/reviews", "Journal", "#labTab"], ["/journal/stats", "Journal", "#reportsTab"], ["/setups", "Setups", "#setupsTab"], ["/setups/found", "Setups", "#labTab"], ["/research", "Research", "#researchTab"]]) {
      await page.goto(path + "?asof=1789806660000");
      await expect(page.getByRole("tab", { name: tab, exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(page.locator(panel)).toBeVisible();
    }
    await expect(page.locator("#researchTab .rs-nav")).toBeVisible(); // D143: the page holds the research, no longer a promise
    // the addresses of before forward (D91, D93, D146)
    for (const [old, now] of [["/plan", /\/trade\/plan/], ["/today", /\/trade\/plan/], ["/chart", /\/trade(\?|$)/], ["/playbook", /\/setups$/], ["/analytics", /\/journal\/stats/], ["/reports", /\/journal\/stats/], ["/review", /\/journal\/reviews/]]) { await page.goto(old); await expect(page).toHaveURL(now); }
    await page.goto("/#tab=chart");
    await expect(page).toHaveURL(/\/trade(\?[^#]*)?$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/journal/);
    await page.getByRole("tab", { name: "Statistics", exact: true }).click();
    await expect(page).toHaveURL(/\/journal\/stats/);
    await expect(page.getByRole("tab", { name: "Journal" })).toHaveAttribute("aria-selected", "true");
    await page.goBack();
    await expect(page.getByRole("tab", { name: "Trades" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#journalTab")).toBeVisible();
    await page.locator("#settingsBtn").click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(page.locator("#settingsTab")).toBeVisible();
    await expect(page.locator("#settingsBtn")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#berlinClock")).toHaveText(/^\d\d:\d\d$/);
  });

  test("Settings: what is kept and where, export, clear the browser, delete only on the typed word; privacy, terms, credits", async ({ page }) => {
    // D91: the trader's data and the honest pages; the chart library's attribution (its logo is hidden on the chart)
    await page.goto("/settings?asof=1789806660000");
    await expect(page.locator(".set-nav a")).toHaveText(["Trading", "Your data", "Privacy", "Terms", "About and credits"]); // D143: Trading first
    await expect(page.locator('.set-nav a[aria-current="page"]')).toHaveText("Trading");
    await page.locator('.set-nav a[data-part="data"]').click();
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
    await expect(page.locator(".rp-head h2")).toHaveText("Statistics");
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
    await expect(page.getByRole("tab", { name: "Trade", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#chartTab")).toBeVisible();
    await expect(page.locator("#journalTab")).toBeHidden();
    await page.goto("/setups/found");
    await expect(page.getByRole("tab", { name: "Setups" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#labTab")).toBeVisible();
    await expect(page.locator("#journalTab")).toBeHidden();
    await page.goto("/journal/stats"); // a view's own address, before the app scripts
    await expect(page.getByRole("tab", { name: "Journal", exact: true })).toHaveAttribute("aria-selected", "true");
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
    await page.getByRole("tab", { name: "Reviews" }).click();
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
      for (const path of ["/trade/plan", "/trade", "/journal", "/journal/reviews", "/journal/stats", "/setups", "/setups/found", "/research", "/settings/data"]) {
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
      for (const path of ["/trade/plan", "/trade", "/journal", "/journal/reviews", "/journal/stats", "/setups", "/setups/found", "/research", "/settings/data"]) {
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

// D143, 10.10: the Research, Playbook and Plan pages, read from the research folder, the rules and the live data
test.describe("the research pages", () => {
  // the question goes to a file of the test's own, never the repo's research/edge/questions.md
  const QFILE = require("path").join(require("os").tmpdir(), `nexus-questions-${process.pid}-${Date.now()}.md`);
  test.use({ serverEnv: { NEXUS_QUESTIONS_FILE: QFILE } });
  test("Research shows the edge program's summary first, any file of the shelves on a click, one section of the design document, and takes a question", async ({ page, app }) => {
    await page.goto("/research?asof=1789806660000");
    const doc = page.locator("#rsDoc");
    await expect(doc.locator("h1").first()).toContainText(/edge program/i);
    await expect(page.locator(".rs-nav a[aria-current=page]")).toHaveText("Summary, Part 1");
    await page.locator(".rs-nav a", { hasText: "Concept findings (0.5)" }).click();
    await expect(page).toHaveURL(/f=docs%2Fcockpit.md%230.5/);
    await expect(doc.locator("h3").first()).toContainText("0.5 Concept findings");
    await expect(doc).not.toContainText("0.6 The concept research program");
    await page.locator(".rs-nav a", { hasText: "Research questions" }).click();
    await page.locator("#rsQ").fill("Does the London reversal at the Asia level hold on the 15m?");
    await page.getByRole("button", { name: "Ask" }).click();
    await expect(doc).toContainText("Does the London reversal at the Asia level hold on the 15m?");
    expect(require("fs").readFileSync(QFILE, "utf8")).toContain("- [ ] ");
    expect(require("fs").existsSync(require("path").join(__dirname, "..", "research", "edge", "questions.md"))).toBe(false); // the repo's file untouched
    require("fs").unlinkSync(QFILE);
    // the controls are the shared ones (D129): the Ask button is a .btn like the page's others
    const [a, b] = await Promise.all([page.locator("#rsAsk .btn").evaluate((e) => { const s = getComputedStyle(e); return [s.height, s.fontSize, s.borderRadius]; }), page.locator("#settingsBtn").evaluate((e) => getComputedStyle(e).fontSize)]);
    expect(a[1]).toBe(b);
  });

  test("Playbook lists the validated setups by where they held, opens one with its rules, and its link opens Found filtered by the setup", async ({ page }) => {
    await page.goto("/playbook?asof=1789806660000");
    const nav = page.locator("#setupsTab .rs-nav");
    // D145: the autopsy program's families first (the setups in Found and in the detector), then the records of the edge program and the second round
    await expect(nav.locator(".rs-shelf").first()).toContainText("60 percent in each of the last 4 years");
    await expect(nav.locator(".rs-shelf").nth(1)).toContainText("edge program");
    expect(await nav.locator("a").count()).toBeGreaterThanOrEqual(13); // at least the four of the program and the nine of the second round
    // a family page: its variants in one table, and its Found link filters the whole family through the search box
    const family = (await nav.locator("a").first().textContent()).trim();
    await nav.locator("a").first().click();
    await expect(page.locator("#setupsTab .rs-body h2").first()).toHaveText(family);
    await expect(page.locator("#setupsTab .rs-body table").first()).toContainText("Variant");
    await page.locator("#setupsTab .rs-body a.btn", { hasText: "Every trade of this setup in Found" }).click();
    await expect(page).toHaveURL(/\/setups\/found\?setup=/);
    await expect(page.locator("#labSearch")).toHaveValue(family);
    await page.goto("/setups?asof=1789806660000");
    await nav.locator("a", { hasText: "Judas swing over the London high, sell, target 1.5R" }).click();
    await expect(page.locator("#setupsTab .rs-body h2").first()).toContainText("Judas swing over the London high");
    await expect(page.locator("#setupsTab .rs-body .md")).toContainText(/rule/i);
    await page.locator("#setupsTab .rs-body a.btn", { hasText: "Every trade of this setup in Found" }).click();
    await expect(page).toHaveURL(/\/setups\/found\?setup=/);
    await expect(page.locator('#labTab [data-source="found"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('#labFoundRow [data-found=""]')).toHaveAttribute("aria-pressed", "true"); // All
    await expect(page.locator("#labResult")).toHaveValue("");
    await page.getByRole("tab", { name: "Trade", exact: true }).click();
    await expect(page).toHaveURL(/\/trade(\?asof=[^&#]*)?(#.*)?$/); // the Review's query stays with the Review
  });

  test("Plan shows the day's killzones in Berlin time, the day's R, the setups now, every coin's bias on the three timeframes and the Step by step rules", async ({ page, app }) => {
    await seedTrade(app);
    await page.goto("/plan?asof=1789806660000");
    await expect(page.locator("#planBody h2")).toHaveText("Plan");
    await expect(page.locator("#planBody .kz")).toHaveCount(3);
    await expect(page.locator("#planBody .kz").first()).toContainText("Berlin");
    await expect(page.locator('#planBody [aria-label="Your day"] .big')).toBeVisible();
    await expect(page.locator('#planBody [aria-label="Setups now"]')).toBeVisible();
    await expect(page.locator("#planMarket tbody tr")).toHaveCount(15);
    await expect(page.locator('#planMarket tr[data-coin="ALGO"] td').first()).toHaveText(/Up|Down|Flat/, { timeout: 20000 });
    await expect(page.locator("#planSteps")).toContainText("Follow the steps in order");
    await expect(page.locator("#planSteps ol li")).toHaveCount(9);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await expectNoViolations(page, "plan");
  });

  test("Settings, Trading: sounds, the account, risk, the coins watched and the setups active save and come back, in the shared look (D129)", async ({ page }) => {
    await page.goto("/settings/trading?asof=1789806660000");
    await expect(page.locator("#setTrading")).toBeVisible();
    await expect(page.locator("#stSounds")).toBeChecked();
    await page.locator("#stSounds").uncheck();
    await page.locator("#stRisk").fill("0.5");
    await page.locator('#stCoins input[value="BTC"]').check();
    await page.locator('#stCoins input[value="SOL"]').check();
    await page.locator("#stSave").click();
    await expect(page.locator("#stNote")).toHaveText("Saved.");
    const mine = await page.locator("#stRisk").evaluate((e) => { const s = getComputedStyle(e); return [s.height, s.fontSize, s.borderRadius, s.borderTopColor]; });
    await page.reload();
    await expect(page.locator("#stSounds")).not.toBeChecked();
    await expect(page.locator("#stRisk")).toHaveValue("0.5");
    await expect(page.locator('#stCoins input:checked')).toHaveCount(2);
    expect(await page.evaluate(() => NexusAlerts.settings.coins)).toEqual(["BTC", "SOL"]);
    // the refusal reads in plain words and nothing changes
    await page.locator("#stRisk").fill("9");
    await page.locator("#stSave").click();
    await expect(page.locator("#stNote")).toContainText("Not saved");
    // the same input as the Your data page's (D129)
    await page.locator('.set-nav a[data-part="data"]').click();
    const twin = await page.locator("#setDeleteWord").evaluate((e) => { const s = getComputedStyle(e); return [s.height, s.fontSize, s.borderRadius, s.borderTopColor]; });
    expect(mine).toEqual(twin);
  });

  test("Analytics: each setup beside its backtest, the killzones, coins, timeframes, weekdays and after a loss, on the Journal's trades", async ({ page, app }) => {
    await seedTrade(app, { id: "TRADE|ALGO|a", time: 1789806660000 - 26 * 3600000, sess: "London", setup: "London Asia Sweep, 5m CHoCH 0.5", mistakes: ["chased"] });
    await seedTrade(app, { id: "TRADE|ALGO|b", time: 1789806660000 - 5 * 3600000, sess: "NYAM" });
    await page.goto("/analytics?asof=1789806660000");
    await page.locator('.rp-src [data-src="journal"]').click();
    for (const h of ["By setup, beside its backtest", "By killzone", "By coin", "By timeframe", "By weekday", "After a loss", "What each mistake cost"]) await expect(page.locator("#reportsBody h3", { hasText: h })).toBeVisible();
    await expect(page.locator("#reportsBody .rp-card", { hasText: "By killzone" }).locator("tbody tr")).toHaveCount(2);
    await expect(page.locator("#reportsBody .rp-card", { hasText: "What each mistake cost" }).locator("tbody tr th")).toContainText(["chased"]);
    await expect(page.locator("#reportsBody .rp-card", { hasText: "By coin" }).locator("tbody tr th").first()).toContainText("ALGO");
  });
});
