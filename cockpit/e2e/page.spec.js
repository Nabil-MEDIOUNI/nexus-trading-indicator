// The page itself: the rail and its pages, the first frame, the keyboard, accessibility and every screen width.
const { test, expect, openApp, seedTrade, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const spacingAudit = require("./spacing-audit"); // the spacing as the eye sees it

test.describe("the desk", () => {
  test("a rail of eight areas in three groups, Live is home; the tabs of before are gone", async ({ page }) => {
    await page.goto("/");
    // 2026-11-18: the rail shows its icons only by default, so its words are read from each link's name
    const rail = await page.locator("#rail a").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    // the trader's order (2026-11-06): trade now (Live, Chart, Reviews), the system's trades (Backtest, Forward), the account
    // and the numbers (Accounts, Statistics, Improve)
    expect(rail).toEqual(["Live", "Chart", "Reviews", "Backtest", "Forward", "Accounts", "Statistics", "Improve"]);
    await expect(page.locator("#rail .rail-group")).toHaveCount(3); // 2026-11-08: three groups, each under its heading (they were split by lines)
    await expect(page.locator("#railLive")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#liveTab")).toBeVisible();
    await expect(page.locator("#mainTabs, #subTabs, #viewTabs")).toHaveCount(0);
    for (const name of ["Forward Testing", "Backtesting", "Evidence", "Plan"]) await expect(page.getByRole("tab", { name, exact: true })).toHaveCount(0);
  });

  test("the rail's links look alike", async ({ page }) => {
    await page.goto("/");
    const look = (sel) => page.locator(sel).evaluate((el) => { const s = getComputedStyle(el); return { h: Math.round(el.getBoundingClientRect().height), font: s.fontSize + " " + s.fontWeight, radius: s.borderRadius }; });
    const one = await look("#railChart");
    for (const id of ["#railForward", "#railBacktest", "#railReviews", "#railStatistics", "#railImprove"]) expect(await look(id)).toEqual(one);
  });

  test("no dash used as punctuation and no semicolon in any text of any page, nor in a tooltip, a placeholder or a label", async ({ page, app }) => {
    // 2026-10-11, the trader: "never have dashes or ; in any of the application text ever"
    await seedTrade(app);
    const sweep = () => page.evaluate(() => {
      const re = /[‒-―;]|\s-\s/, hits = new Set();
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) { const p = n.parentElement; if (!p || p.closest("script,style,svg,code,[hidden]")) continue; if (re.test(n.textContent)) hits.add(n.textContent.trim().slice(0, 120)); }
      for (const el of document.querySelectorAll("[data-tip],[placeholder],[title],[aria-label]")) for (const a of ["data-tip", "placeholder", "title", "aria-label"]) { const v = el.getAttribute(a); if (v && re.test(v)) hits.add(`${a}: ${v.slice(0, 120)}`); }
      return [...hits];
    });
    for (const p of ["/", "/forward", "/backtest", "/reviews", "/statistics", "/improve", "/chart", "/settings"]) {
      await page.goto(p + "?asof=1789806660000"); await page.waitForTimeout(1500);
      expect(await sweep(), p).toEqual([]);
    }
  });

  test("the arrow keys, Home and End move along the rail", async ({ page }) => {
    await page.goto("/?asof=1789806660000");
    await page.locator("#railLive").focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#railChart")).toBeFocused(); // the rail's order
    await expect(page.locator("#railChart")).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("End");
    await expect(page.locator("#railImprove")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#railImprove")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(page.locator("#railLive")).toHaveAttribute("aria-current", "page");
  });

  test("an address of before forwards to the page's own: /stats, /review, /backtest/found, an old tab name and a link inside the page", async ({ page }) => {
    for (const [old, now, rail, panel] of [["/stats", "/statistics", "#railStatistics", "#statisticsTab"], ["/review", "/reviews", "#railReviews", "#reviewsTab"], ["/backtest/found", "/backtest", "#railBacktest", "#reviewsTab"]]) {
      expect((await page.request.get(old + "?asof=1789806660000", { maxRedirects: 0 })).headers().location, old).toBe(now + "?asof=1789806660000");
      await page.goto(old + "?asof=1789806660000");
      expect(await page.evaluate(() => location.pathname + location.search), old).toBe(now + "?asof=1789806660000");
      await expect(page.locator(rail), old).toHaveAttribute("aria-current", "page");
      await expect(page.locator(panel), old).toBeVisible();
      // a link inside the page to the old address: the page opens and the address is written as its own
      await page.goto("/chart?asof=1789806660000");
      await page.evaluate((u) => { history.pushState({ nx: 1 }, "", u + location.search); readHash(); }, old);
      await expect(page.locator(panel), old).toBeVisible();
      expect(await page.evaluate(() => location.pathname), old).toBe(now);
    }
    // the tab names of before in a /#tab= address
    for (const [tab, panel] of [["reports", "#statisticsTab"], ["lab", "#reviewsTab"], ["day", "#liveTab"]]) {
      await page.goto("/chart?asof=1789806660000");
      await page.goto("/?asof=1789806660000#tab=" + tab);
      await expect(page.locator(panel), tab).toBeVisible();
    }
  });

  test("every place has its address, an address of a page that no longer exists is not found, and the gear opens Settings", async ({ page }) => {
    for (const [path, area, panel] of [["/", "railLive", "#liveTab"], ["/forward", "railForward", "#reviewsTab"], ["/backtest", "railBacktest", "#reviewsTab"], ["/reviews", "railReviews", "#reviewsTab"], ["/statistics", "railStatistics", "#statisticsTab"], ["/improve", "railImprove", "#improveTab"], ["/chart", "railChart", "#chartTab"], ["/backtest/setups", "railBacktest", "#reviewsTab"]]) {
      await page.goto(path + "?asof=1789806660000");
      await expect(page.locator("#" + area), path).toHaveAttribute("aria-current", "page");
      await expect(page.locator(panel), path).toBeVisible();
    }
    // the pages of before are gone, and so are their addresses: the server answers not found
    for (const old of ["/plan", "/today", "/playbook", "/setups", "/setups/found", "/analytics", "/reports", "/journal/stats", "/lab", "/review.html"]) expect((await page.request.get(old)).status(), old).toBe(404);
    await page.goto("/#tab=chart");
    await expect(page).toHaveURL(/\/chart(\?[^#]*)?$/);
    await page.goto("/");
    await page.locator("#railStatistics").click();
    await expect(page).toHaveURL(/\/statistics$/);
    await page.goBack();
    await expect(page.locator("#liveTab")).toBeVisible();
    await page.locator("#settingsBtn").click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(page.locator("#settingsTab")).toBeVisible();
    await expect(page.locator("#settingsBtn")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#berlinClock")).toHaveText(/^\d\d:\d\d$/);
  });

  test("Settings: what is kept and where, export, clear the browser, delete only on the typed word; privacy, terms, credits", async ({ page }) => {
    // the trader's data and the honest pages; the chart library's attribution (its logo is hidden on the chart)
    await page.goto("/settings?asof=1789806660000");
    await expect(page.locator(".set-nav a")).toHaveText(["Trading", "Your data", "Privacy", "Terms", "About and credits"]); // Trading first
    await expect(page.locator('.set-nav a[aria-current="page"]')).toHaveText("Trading");
    await page.locator('.set-nav a[data-part="data"]').click();
    await expect(page.locator('.set-nav a[aria-current="page"]')).toHaveText("Your data");
    await expect(page.locator(".set-table tbody tr")).toHaveCount(5); // folded under the actions
    await expect(page.getByRole("link", { name: "Export", exact: true })).toHaveAttribute("href", "/api/data/export");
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
    await expect(page.locator("#settingsTab .set-body h2")).toHaveText("Privacy");
    await expect(page.locator("#settingsTab .set-body")).toContainText("no cookies");
    await page.getByRole("link", { name: "About and credits" }).click();
    await expect(page.locator("#settingsTab .set-body")).toContainText("TradingView Lightweight Charts");
    await expect(page.getByRole("link", { name: "TradingView" })).toHaveAttribute("href", "https://www.tradingview.com");
    await page.goBack();
    await expect(page.locator("#settingsTab .set-body h2")).toHaveText("Privacy");
    await expectNoViolations(page);
  });

  test("Statistics' layout: every tile's value on one line, no chart label outside its chart or over another, the short tables in columns at their own heights", async ({ page }) => {
    // the trader: "the statistics layout. It's broken. Text is overlapping, cards are small, tables are so big"
    await page.setViewportSize({ width: 1440, height: 900 });
    const at = 1789806660000;
    await page.goto(`/statistics?asof=${at}`);
    // a year of backtest trades on three coins, a loss in every fifth: enough rows for every card and for a 4-digit count
    const rows = Array.from({ length: 1200 }, (_, k) => { const coin = ["ALGO", "BTC", "SOL"][k % 3], t = at - (k + 1) * 6 * 3600000; return { id: `found|${coin}|${t}|1|s${k}`, coin, tf: k % 2 ? "15m" : "5m", side: 1, kz: ["London", "NYAM", "NYPM", "Asia"][k % 4], setup: "London: Asia high reversal, 5m entry", orderAt: t, touchAt: t, entry: 1, stop: 0.99, target: 1.015, facts: [], result: { exit: k % 5 ? "target" : "stop", R: k % 5 ? 1.5 : -1, at: t + 3600000 } }; });
    expect(await page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { trades: rows, source: "backtest" })).toBe(200);
    await page.goto(`/statistics?asof=${at}`);
    await expect(page.locator(".rp-tile .rp-v").first()).toBeVisible();
    await page.locator('.rp-src [data-src="backtest"]').click();
    await expect(page.locator("#rpEquity svg")).toBeVisible();
    const m = await page.evaluate(() => {
      // 2026-11-08, device round 4: the seven tiles may take two full rows (Total takes two places): the values of each row of
      // tiles on one line
      const tops = [...document.querySelectorAll(".rp-tile")].map((t) => Math.round(t.getBoundingClientRect().top) + "|" + Math.round(t.querySelector(".rp-v").getBoundingClientRect().top - t.getBoundingClientRect().top));
      const tileRows = new Set([...document.querySelectorAll(".rp-tile")].map((t) => Math.round(t.getBoundingClientRect().top))).size;
      const out = [], over = [];
      for (const s of document.querySelectorAll(".rp-chart svg")) {
        const W = s.getBoundingClientRect(), ts = [...s.querySelectorAll("text")].map((t) => [t.textContent, t.getBoundingClientRect()]);
        for (const [x, r] of ts) if (r.left < W.left - 0.5 || r.right > W.right + 0.5) out.push(x);
        for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) { const a = ts[i][1], b = ts[j][1]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) over.push(`${ts[i][0]} / ${ts[j][0]}`); }
      }
      const cards = [...document.querySelectorAll(".rp-flow > .rp-card")].map((c) => c.getBoundingClientRect()), holes = [];
      for (const c of cards) { const below = cards.filter((d) => Math.abs(d.left - c.left) < 2 && d.top > c.top).sort((a, b) => a.top - b.top)[0]; if (below && below.top - c.bottom > 16) holes.push(Math.round(below.top - c.bottom)); }
      return { one: new Set(tops).size, tileRows, out, over, holes };
    });
    expect(m.one).toBe(m.tileRows);
    expect(m.tileRows).toBeLessThanOrEqual(2);
    expect(m.out).toEqual([]);
    expect(m.over).toEqual([]);
    expect(m.holes).toEqual([]);
  });

  test("Statistics: the backtest in R, seven tiles, the equity curve and the spread, each with its count; the System first, the forward test and the backtest", async ({ page }) => {
    await page.goto("/statistics?asof=1789806660000");
    const at = 1789806660000, post = (b) => page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);
    const mk = (k, R, h, setup, coin = "ALGO") => ({ id: `found|${coin}|${at - h * 3600000}|1|s${k}`, coin, tf: "15m", side: 1, kz: "London", setup, orderAt: at - h * 3600000, touchAt: at - h * 3600000, entry: 0.0968, stop: 0.0958, target: 0.0983, facts: [], result: { exit: R > 0 ? "target" : "stop", R, at: at - (h - 1) * 3600000 } });
    expect(await post({ trades: [mk(1, 1.5, 30, "London: Asia high reversal, 5m entry"), mk(2, -1, 20, "London: Asia high reversal, 5m entry"), mk(3, 1.5, 10, "NY AM: London low break, 5m entry")], source: "backtest" })).toBe(200);
    await page.goto("/statistics?asof=1789806660000");
    await expect(page.locator(".rp-head h2")).toHaveText("Statistics");
    await expect(page.locator(".rp-src button")).toHaveText(["System", "Forward test", "Backtest"]); // the system first
    await expect(page.locator('.rp-src [data-src="system"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#rpSays")).toContainText("Every trade the system took: the backtest until the forward test began, then the live forward test.");
    // the trader: "I'm not sure on how many years are you backtesting ... it should be visible in the statistics"
    await expect(page.locator("#rpSpan")).toHaveText(/^(\d+\.\d years|1 day|\d+ days): \d+ \w+ \d{4} to \d+ \w+ \d{4}$/);
    await page.locator('.rp-src [data-src="forward"]').click();
    await expect(page.locator(".rp-empty")).toContainText("No forward trade has closed yet");
    await page.locator('.rp-src [data-src="backtest"]').click();
    await expect(page.locator("#rpN")).toHaveText("3 trades: too few to judge (30 at least)");
    await expect(page.locator(".rp-tile .rp-k")).toHaveText(["Total", "Won", "Average", "Profit factor", "Drawdown", "Losing run", "Quality"]);
    await expect(page.locator(".rp-tile").first().locator(".rp-v")).toHaveText("+2R");
    await expect(page.locator("#rpEquity svg circle")).toHaveCount(3);
    await expect(page.locator(".rp-trades")).toHaveCount(0); // the trades are on Forward and Backtest
    const c = await page.locator("#rpEquity svg circle").nth(1).boundingBox();
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
    await expect(page.locator("#rpTip")).toContainText("Trade 2");
    await page.locator("#rpHist rect[tabindex]").first().focus();
    await expect(page.locator("#rpTip")).toBeVisible();
    await page.locator('.rp-src [data-src="system"]').click();
    await expect(page.locator("#rpN")).toHaveText("3 trades: too few to judge (30 at least)");
    await page.reload();
    await expect(page.locator('.rp-src [data-src="system"]')).toHaveAttribute("aria-pressed", "true"); // the choice is kept
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expectNoViolations(page);
  });

  test("the address bar decides the first frame, before the app scripts arrive", async ({ page }) => {
    await page.route(/journal-view\.js|chart-view\.js|reviews-view\.js|main\.js|live-view\.js/, (route) => route.abort());
    for (const [path, rail, panel] of [["/#tab=chart", "#railChart", "#chartTab"], ["/forward", "#railForward", "#reviewsTab"], ["/backtest", "#railBacktest", "#reviewsTab"], ["/live/trade/x", "#railLive", "#reviewsTab"], ["/statistics", "#railStatistics", "#statisticsTab"], ["/", "#railLive", "#liveTab"]]) {
      await page.goto(path);
      await expect(page.locator(rail), path).toHaveAttribute("aria-current", "page");
      await expect(page.locator(panel), path).toBeVisible();
    }
  });

  test("Back returns to the previous area", async ({ page }) => {
    await page.goto("/chart?asof=1789806660000");
    await page.locator("#railLive").click();
    await expect(page.locator("#liveTab")).toBeVisible();
    await page.goBack();
    await expect(page.locator("#railChart")).toHaveAttribute("aria-current", "page");
  });

  test("the killzone cards show the three killzones in Berlin time, with the windows between them", async ({ page }) => {
    await page.goto("/?asof=1789806660000");
    await expect(page.locator("#dayKz .kz:not(.gap)")).toHaveCount(4); // Asia, London, NY AM, NY PM
    await expect(page.locator("#dayKz .kz.gap")).toHaveCount(4); // yesterday's After NY PM up to 02:00 first
    await expect(page.locator("#dayKz")).toContainText("08:00 to 11:00");
    await expect(page.locator("#dayKz")).toContainText("15:30 to 17:00");
    await expect(page.locator("#dayKz")).toContainText("19:30 to 22:00");
  });
});

// the trader, 2026-11-17: "we only need Berlin time all the time, which should be really smart to adjust timing accordingly
// cause sometimes +/- 1 hour changes". The sessions sit on the clock the Nexus indicator anchors them to, so their Berlin
// hours are one hour earlier in the weeks the US and Europe are on different clocks. One date in each of the four regimes
test.describe("Berlin time only, in every clock regime", () => {
  const USUAL = ["02:00 to 06:00", "08:00 to 11:00", "15:30 to 17:00", "19:30 to 22:00"], EARLY = ["01:00 to 05:00", "07:00 to 10:00", "14:30 to 16:00", "18:30 to 21:00"];
  for (const [day, what, want] of [["2026-01-14", "both on winter time", USUAL], ["2026-03-18", "the US on summer time, Europe on winter time", EARLY], ["2026-07-15", "both on summer time", USUAL], ["2026-10-28", "Europe on winter time, the US on summer time", EARLY]]) {
    test(`${day}, ${what}: Live's cards and Help's table say the day's Berlin hours, and no New York time`, async ({ page }) => {
      const asof = Date.parse(`${day}T11:00:00Z`);
      await page.goto(`/?asof=${asof}`);
      await expect(page.locator("#dayKz .kz:not(.gap)")).toHaveCount(4);
      for (const w of want) await expect(page.locator("#dayKz")).toContainText(w);
      await expect(page.locator("#dayKz")).not.toContainText(/New York \d|UTC/);
      await page.goto(`/help?asof=${asof}`);
      await expect(page.locator("#helpKz li .mono")).toHaveText(want);
      await expect(page.locator(".help-cols")).not.toContainText(/New York|UTC/);
      await expect(page.locator(".help-kz-note")).toContainText("one hour earlier in the weeks when the US and Europe change their clocks on different dates");
      // the top bar's killzone chip and the page agree with the engine on that day
      const now = await page.evaluate(() => { const b = NexusKillzones.board(Date.now()); return b.every((k) => NexusMarket.sessionOf(k.start) === k.sess && NexusMarket.sessionOf(k.end - 60000) === k.sess); });
      expect(now).toBe(true);
    });
  }
});

test.describe("keyboard shortcuts", () => {
  test("? opens the list, g h goes to History, n opens Add trade", async ({ page }) => {
    await openApp(page);
    await page.locator("body").press("?");
    await expect(page.locator("#shortcutsDialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.locator("body").press("g");
    await page.locator("body").press("h");
    await expect(page.locator("#jrClosedH")).toBeInViewport(); // g h: the Closed block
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
    test.setTimeout(120000); // axe on six pages: near the 60 second default on a busy machine
    await seedTrade(app, { id: "TRADE|ALGO|open" }, "open");
    await seedTrade(app, { id: "TRADE|ALGO|closed" }, "closed");
    await page.setViewportSize({ width, height: 900 });
    await openApp(page);
    await expect(page.locator("#openTable tbody tr[data-k]")).toHaveCount(1);
    await expectNoViolations(page, `journal, ${width}px`);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    for (const [p, label] of [["/backtest", "backtest"], ["/forward", "forward"], ["/", "live"], ["/statistics", "statistics"]]) {
      await page.goto(p + "?asof=1789806660000");
      await page.waitForTimeout(800);
      await expectNoViolations(page, `${label}, ${width}px`);
      expect(await hasHorizontalOverflow(page), label).toBe(false);
    }
    await page.goto("/journal?asof=1789806660000");
    await page.getByRole("button", { name: "Add trade" }).click();
    await expectNoViolations(page, `add trade, ${width}px`);
  });
}

test.describe("every page loads, reloads and holds still", () => {
  // 2026-10-04: "things are seen before the full page is loaded", "layout shifts on reload", "reloading pages don't break the app"
  test("each address loads and reloads with no script error and no layout shift", async ({ page, app }) => {
    const fs = require("fs"), path = require("path");
    const AT = Date.UTC(2026, 8, 19, 4, 30);
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "review-sample.json"), JSON.stringify({ madeAt: "t", setups: [{ id: `sweep|ALGO|15m|${AT}`, set: "sweep", setTitle: "Sweep", coin: "ALGO", kz: "London", trigTf: "15m", t: AT, side: 1, entry: 0.0968, stop: 0.0955, target: 0.099, targetName: "PDH", plannedR: 1.7, outcome: { R: 1.6, exit: "target", mins: 60 }, level: "Asia low" }] }));
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => { window.__shift = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shift += e.value; }).observe({ type: "layout-shift", buffered: true }); });
    for (const u of ["/", "/#tab=chart", "/backtest/found", `/trade/${encodeURIComponent("rules|sweep|ALGO|15m|" + AT)}`, "/trade/new"]) {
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

test.describe("the shell: the killzone now, nothing cut", () => {
  // the trader, 2026-11-06: "there is a gap alignment in the top bar right section between the elements". The clock, the
  // status's dot and word and the three buttons keep one 8px gap and one centre line, whatever the status says
  test("the top bar's right section: one gap and one centre line between its elements", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#liveChip")).toBeVisible();
    for (const say of [null, "Connecting", "Live"]) {
      if (say) await page.evaluate((t) => { document.getElementById("liveStatus").textContent = t; }, say);
      const items = await page.evaluate(() => ["berlinClock", "liveDot", "liveStatus", "pauseBtn", "alertsBtn", "shortcutsBtn"].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { id, left: r.left, right: r.right, mid: r.top + r.height / 2 }; }));
      for (let i = 1; i < items.length; i++) {
        expect(Math.round(items[i].left - items[i - 1].right), `${say} ${items[i - 1].id} to ${items[i].id}`).toBe(8);
        expect(Math.abs(items[i].mid - items[0].mid), `${say} ${items[i].id} centre`).toBeLessThanOrEqual(1);
      }
    }
  });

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
      for (const path of ["/", "/statistics", "/chart", "/backtest", "/backtest/found", "/settings/data"]) {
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
      // spacing being applied at the bottom, no breathing space". The Review's audit (e2e/spacing-audit.js) on every page.
      // Not measured: what the chart library draws, and the Nexus table (TradingView's own small table, the trader's look).
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/", "/statistics", "/chart", "/backtest", "/backtest/found", "/settings/data"]) {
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
    await page.locator("#shortcutsBtn").hover(); // the top bar's last button (Help has its words on the rail)
    await expect(page.locator("#tipLayer")).toBeVisible();
    await expect(page.locator("#tipLayer")).toHaveText("Shortcuts (?)");
    expect((await page.locator("#tipLayer").boundingBox()).height).toBeLessThan(34); // one line (tips no longer wrap at the edge)
    const q = await page.locator("#tipLayer").boundingBox(), vw = page.viewportSize().width;
    expect(q.x + q.width).toBeLessThanOrEqual(vw - 7);
    await page.mouse.move(5, 400);
    await expect(page.locator("#tipLayer")).toBeHidden();
  });
});

// the old families address and the Plan, read from the rules and the live data
test.describe("the old address and the Plan", () => {
  test("the old families address opens the Backtest's trade list, and the rail stays on Backtest", async ({ page }) => {
    await page.goto("/backtest/setups?asof=1789806660000");
    await expect(page.locator("#reviewsTab")).toBeVisible();
    await expect(page.locator("#setupsTab")).toHaveCount(0);
    await expect(page.locator("#railBacktest")).toHaveAttribute("aria-current", "page");
    await page.locator("#railChart").click();
    await expect(page).toHaveURL(/\/chart(\?asof=[^&#]*)?(#.*)?$/);
  });

  test("the Chart's Plan of the day: the day's windows one row each, your day from the book, the setups now, and nothing that spills out of the panel", async ({ page, app }) => {
    await seedTrade(app);
    await page.goto("/chart?asof=1789806660000"); // the Plan page lives in the Chart's right rail
    await page.locator('#cvRail [data-panel="plan"]').click();
    await expect(page.locator('#cvRail [data-panel="plan"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#cvPlanHost #planBody")).toBeVisible();
    // the trader: "improve plan of the day layout, it's so broken and super complicated and overloaded with text"
    await expect(page.locator("#planBody .plan-date")).toContainText("Berlin");
    await expect(page.locator("#planBody .plan-win li")).toHaveCount(await page.evaluate(() => NexusKillzones.day(Date.now()).length));
    await expect(page.locator("#planBody .plan-win li").first()).toContainText(/\d\d:\d\d to \d\d:\d\d/);
    await expect(page.locator('#planBody [aria-label="Your day"] dt')).toHaveText(["Today", "Account", "Your trade", "Next"]);
    await expect(page.locator('#planBody [aria-label="Setups now"] dt')).toHaveText(["In trade", "Setting up"]);
    // every line inside the panel: no text runs past its right edge
    const spill = await page.evaluate(() => { const box = document.querySelector("#cvPanelPlan").getBoundingClientRect(); return [...document.querySelectorAll("#planBody *")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > box.right + 0.5).map((e) => e.className || e.tagName); });
    expect(spill).toEqual([]);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await expectNoViolations(page, "the chart with its plan panel");
  });

  test("Settings, Trading: sounds, the account, risk and the coins watched save and come back, in the shared look", async ({ page }) => {
    await page.goto("/settings/trading?asof=1789806660000");
    await expect(page.locator("#setTrading")).toBeVisible();
    await expect(page.locator("#stSounds")).toBeChecked();
    // the firm's three limits: the target, the floor and the daily loss limit, and what they are in dollars
    await expect(page.locator("#stPass")).toHaveValue("10");
    await expect(page.locator("#stFloor")).toHaveValue("6");
    await expect(page.locator("#stDayLoss")).toHaveValue("3");
    await expect(page.locator('label[for="stDayLoss"]')).toHaveText("Daily loss limit");
    await expect(page.locator("#stSum")).toHaveText("1R is 50 USD. The evaluation passes at 5,500 USD. It ends at 4,700 USD, or on a day that loses 150 USD.");
    await page.locator("#stDayLoss").fill("4");
    await page.locator("#stSounds").uncheck();
    await page.locator("#stRisk").fill("0.5");
    // every coin shows checked when all are watched; keep two
    for (const b of await page.locator('#stCoins input[name="coin"]').all()) await b.uncheck();
    await page.locator('#stCoins input[value="BTC"]').check();
    await page.locator('#stCoins input[value="SOL"]').check(); // every change saves by itself
    await expect(page.locator("#stNote")).toHaveText("Saved.");
    await expect.poll(() => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.coins))).toEqual(["BTC", "SOL"]);
    const mine = await page.locator("#stRisk").evaluate((e) => { const s = getComputedStyle(e); return [s.height, s.fontSize, s.borderRadius, s.borderTopColor]; });
    await page.reload();
    await expect(page.locator("#stSounds")).not.toBeChecked();
    await expect(page.locator("#stRisk")).toHaveValue("0.5");
    await expect(page.locator("#stDayLoss")).toHaveValue("4");
    expect(await page.evaluate(() => fetch("/api/backtest/trades?live=1&brief=1").then((r) => r.json()).then((j) => j.book.dayLossPct))).toBe(4); // the account is played with it
    await expect(page.locator('#stCoins input:checked')).toHaveCount(2);
    expect(await page.evaluate(() => NexusAlerts.settings.coins)).toEqual(["BTC", "SOL"]);
    // the refusal reads in plain words and nothing changes
    await page.locator("#stRisk").fill("9");
    await page.locator("#stRisk").press("Tab"); // a number saves when its field is left
    await expect(page.locator("#stNote")).toContainText("Not saved");
    // the same input as the Your data page's
    await page.locator('.set-nav a[data-part="data"]').click();
    const twin = await page.locator("#setDeleteWord").evaluate((e) => { const s = getComputedStyle(e); return [s.height, s.fontSize, s.borderRadius, s.borderTopColor]; });
    expect(mine).toEqual(twin);
  });

  test("Statistics: by year, killzone, coin, timeframe, weekday and after a loss, on the backtest", async ({ page }) => {
    await page.goto("/statistics?asof=1789806660000");
    const at = 1789806660000, post = (b) => page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);
    const mk = (k, R, h, setup, coin = "ALGO") => ({ id: `found|${coin}|${at - h * 3600000}|1|s${k}`, coin, tf: "15m", side: 1, kz: "London", setup, orderAt: at - h * 3600000, touchAt: at - h * 3600000, entry: 0.0968, stop: 0.0958, target: 0.0983, facts: [], result: { exit: R > 0 ? "target" : "stop", R, at: at - (h - 1) * 3600000 } });
    expect(await post({ trades: [mk(1, 1.5, 26, "London: Asia high reversal, 5m entry"), mk(2, -1, 5, "NY AM: London low break, 5m entry")], source: "backtest" })).toBe(200);
    await page.goto("/statistics?asof=1789806660000");
    await page.locator('.rp-src [data-src="backtest"]').click();
    for (const h of ["By year", "By killzone", "By coin", "By timeframe", "By weekday", "After a loss"]) await expect(page.locator("#statisticsBody h3", { hasText: h }).first()).toBeVisible();
    await expect(page.locator("#statisticsBody h3", { hasText: "By setup" })).toHaveCount(0); // the records table holds the setups
    await expect(page.locator("#statisticsBody .rp-card", { hasText: "By coin" }).locator("tbody tr th").first()).toContainText("ALGO");
    await expect(page.locator("#statisticsBody h3", { hasText: "What each mistake cost" })).toHaveCount(0);
  });
});
