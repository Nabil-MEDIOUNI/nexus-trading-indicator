// The page itself: the rail and its pages, the first frame, the keyboard, accessibility and every screen width.
const { test, expect, openApp, expectNoViolations, hasHorizontalOverflow, seedReviewTrades, SYS, sysUrl } = require("./fixtures");
const spacingAudit = require("./spacing-audit"); // the spacing as the eye sees it
const seeThroughAudit = require("./see-through-audit"); // nothing shows through a see-through fill

test.describe("the desk", () => {
  test("on a system's page the rail holds the Simulator, Search and the Chart, then the system's seven pages; the tabs of before are gone", async ({ page }) => {
    await page.goto(`${SYS}/live`);
    // 2026-11-18: the rail shows its icons only by default, so its words are read from each link's name
    const rail = await page.locator("#rail a").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    // 2026-11-21, docs/simulator.md: the Simulator and the Chart, then a system's own pages in its group, shown on
    // its pages: trade now (Live, Reviews), its trades (Backtest, Forward), the account and the numbers (Accounts, Statistics, Improve)
    expect(rail).toEqual(["Simulator", "Search", "Trials", "Chart", "Live", "Reviews", "Backtest", "Forward", "Accounts", "Statistics", "Improve"]);
    await expect(page.locator("#rail .rail-group")).toHaveCount(4); // 2026-11-08: the groups each under its heading
    await expect(page.locator("#railLive")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#liveTab")).toBeVisible();
    await expect(page.locator("#mainTabs, #subTabs, #viewTabs")).toHaveCount(0);
    for (const name of ["Forward Testing", "Backtesting", "Evidence", "Plan"]) await expect(page.getByRole("tab", { name, exact: true })).toHaveCount(0);
  });

  test("a file that came without its content is fetched anew and the page opens by itself, once and never in a loop", async ({ page }) => {
    // 25 Dec 2026: the browser had lost its copy of 12 files, the desk said "not changed", and the chart page stood there empty
    let empty = 1, asked = 0, opened = 0;
    page.on("framenavigated", (f) => { if (f === page.mainFrame()) opened++; });
    await page.route("**/chart-view.js", (route) => { asked++; return empty-- > 0 ? route.fulfill({ status: 200, contentType: "text/javascript", body: "" }) : route.continue(); });
    await page.goto("/help");
    await expect.poll(() => page.evaluate(() => typeof ChartView).catch(() => "")).toBe("object"); // gone at first, there after the page opened again
    expect(opened).toBe(2);
    await page.unroute("**/chart-view.js"); opened = 0; asked = 0;
    await page.route("**/chart-view.js", (route) => { asked++; return route.fulfill({ status: 200, contentType: "text/javascript", body: "" }); }); // and one that stays empty
    await page.goto("/help"); await page.waitForTimeout(1500);
    expect(opened).toBe(1); // mended a moment ago: no second try within the minute
  });

  test("the rail's links look alike", async ({ page }) => {
    await page.goto(`${SYS}/live`);
    const look = (sel) => page.locator(sel).evaluate((el) => { const s = getComputedStyle(el); return { h: Math.round(el.getBoundingClientRect().height), font: s.fontSize + " " + s.fontWeight, radius: s.borderRadius }; });
    const one = await look("#railChart");
    for (const id of ["#railSimulator", "#railForward", "#railBacktest", "#railReviews", "#railStatistics", "#railImprove"]) expect(await look(id)).toEqual(one);
  });

  test("no dash used as punctuation and no semicolon in any text of any page, nor in a tooltip, a placeholder or a label", async ({ page }) => {
    // 2026-10-11, the trader: "never have dashes or ; in any of the application text ever"
    const sweep = () => page.evaluate(() => {
      const re = /[‒-―;]|\s-\s/, hits = new Set();
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) { const p = n.parentElement; if (!p || p.closest("script,style,svg,code,[hidden]")) continue; if (re.test(n.textContent)) hits.add(n.textContent.trim().slice(0, 120)); }
      for (const el of document.querySelectorAll("[data-tip],[placeholder],[title],[aria-label]")) for (const a of ["data-tip", "placeholder", "title", "aria-label"]) { const v = el.getAttribute(a); if (v && re.test(v)) hits.add(`${a}: ${v.slice(0, 120)}`); }
      return [...hits];
    });
    for (const p of ["/", "/simulator", "/forward", "/backtest", "/reviews", "/statistics", "/improve", "/chart", "/settings"]) {
      await page.goto(sysUrl(p) + "?asof=1789806660000"); await page.waitForTimeout(1500);
      expect(await sweep(), p).toEqual([]);
    }
  });

  test("the arrow keys, Home and End move along the rail", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=1789806660000`);
    await page.locator("#railLive").focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#railReviews")).toBeFocused(); // the rail's order
    await expect(page.locator("#railReviews")).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("End");
    await expect(page.locator("#railImprove")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#railImprove")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(page.locator("#railSimulator")).toHaveAttribute("aria-current", "page"); // the first area of the rail
    await expect(page.locator("#railSimulator")).toBeFocused();
  });

  test("an address of before: the server leads it to the Simulator, a link inside the page opens it in the system as the page's own", async ({ page }) => {
    for (const [old, now, rail, panel] of [["/stats", "/statistics", "#railStatistics", "#statisticsTab"], ["/review", "/reviews", "#railReviews", "#reviewsTab"], ["/backtest/found", "/backtest", "#railBacktest", "#reviewsTab"]]) {
      expect((await page.request.get(old + "?asof=1789806660000", { maxRedirects: 0 })).headers().location, old).toBe("/simulator?asof=1789806660000");
      await page.goto(old + "?asof=1789806660000");
      expect(await page.evaluate(() => location.pathname + location.search), old).toBe("/simulator?asof=1789806660000");
      await expect(page.locator("#simulatorTab"), old).toBeVisible();
      // a link inside the page to the old address: its page opens in the system, the address written as the page's own
      await page.goto("/chart?asof=1789806660000");
      await page.evaluate((u) => { history.pushState({ nx: 1 }, "", u + location.search); readHash(); }, old);
      await expect(page.locator(panel), old).toBeVisible();
      await expect(page.locator(rail), old).toHaveAttribute("aria-current", "page");
      expect(await page.evaluate(() => location.pathname), old).toBe(SYS + now);
    }
    // the tab names of before in a /#tab= address: a system page's tab leads to the Simulator, the Chart's still opens it
    for (const [tab, panel] of [["reports", "#simulatorTab"], ["lab", "#simulatorTab"], ["day", "#simulatorTab"], ["chart", "#chartTab"]]) {
      await page.goto("/settings?asof=1789806660000");
      await page.goto("/?asof=1789806660000#tab=" + tab);
      await expect(page.locator(panel), tab).toBeVisible();
    }
  });

  test("every place has its address, an address of a page that no longer exists is not found, and the gear opens Settings", async ({ page }) => {
    for (const [path, area, panel] of [["/", "railLive", "#liveTab"], ["/simulator", "railSimulator", "#simulatorTab"], ["/forward", "railForward", "#reviewsTab"], ["/backtest", "railBacktest", "#reviewsTab"], ["/reviews", "railReviews", "#reviewsTab"], ["/statistics", "railStatistics", "#statisticsTab"], ["/improve", "railImprove", "#improveTab"], ["/chart", "railChart", "#chartTab"], ["/backtest/setups", "railBacktest", "#reviewsTab"]]) {
      await page.goto(sysUrl(path) + "?asof=1789806660000");
      await expect(page.locator("#" + area), path).toHaveAttribute("aria-current", "page");
      await expect(page.locator(panel), path).toBeVisible();
    }
    // the pages of before are gone, and so are their addresses: the server answers not found
    for (const old of ["/plan", "/today", "/playbook", "/setups", "/setups/found", "/analytics", "/reports", "/journal", "/journal/closed", "/journal/stats", "/lab", "/review.html", "/screenshots/a.png"]) expect((await page.request.get(old)).status(), old).toBe(404);
    await page.goto("/#tab=chart");
    await expect(page).toHaveURL(/\/chart(\?[^#]*)?$/);
    await page.goto(`${SYS}/live`);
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

  test("Settings, Trading: a near warning saved in ATR shows its own number and unit, and a change keeps the unit", async ({ page }) => {
    const post = (b) => page.evaluate((x) => fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);
    const near = () => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.near));
    await page.goto(`${SYS}/live?asof=1789806660000`); // a system's part of Settings is opened from inside the system
    await page.goto("/settings/trading?asof=1789806660000");
    await expect(page.locator("#setTrading")).toBeVisible();
    expect(await post({ near: { atr: 1.5 } })).toBe(200);
    await page.reload();
    await expect(page.locator("#setTrading")).toBeVisible();
    const field = page.locator("#stNearMin");
    await expect(page.locator("#stNear")).toBeChecked();
    await expect(field).toHaveValue("1.5");
    await expect(field.locator("xpath=following-sibling::span")).toHaveText("ATR");
    await field.fill("2.5");
    await field.blur();
    await expect(page.locator("#stNote")).toHaveText("Saved.");
    expect(await near()).toEqual({ atr: 2.5 });
    expect(await post({ near: { min: 8 } })).toBe(200);
    await page.reload();
    await expect(page.locator("#setTrading")).toBeVisible();
    await expect(field).toHaveValue("8");
    await expect(field.locator("xpath=following-sibling::span")).toHaveText("min");
    for (const w of [1440, 1024, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      expect(await hasHorizontalOverflow(page)).toBe(false);
    }
  });

  test("Settings: what is kept and where, export, clear the browser, delete only on the typed word; privacy, terms, credits", async ({ page }) => {
    // the trader's data and the honest pages; the chart library's attribution (its logo is hidden on the chart)
    await page.goto("/settings?asof=1789806660000"); // home: what every simulation shares (decision 57)
    await expect(page.locator(".set-nav a")).toHaveText(["Simulator", "Your data", "Privacy", "Terms", "About and credits"]);
    await expect(page.locator('.set-nav a[aria-current="page"]')).toHaveText("Simulator");
    await page.locator('.set-nav a[data-part="data"]').click();
    await expect(page.locator('.set-nav a[aria-current="page"]')).toHaveText("Your data");
    await expect(page.locator(".set-table tbody tr")).toHaveCount(5); // folded under the actions, the Simulator's path first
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
    await page.goto(`${SYS}/statistics?asof=${at}`);
    // a year of backtest trades on three coins, a loss in every fifth: enough rows for every card and for a 4-digit count
    const rows = Array.from({ length: 1200 }, (_, k) => { const coin = ["ALGO", "BTC", "SOL"][k % 3], t = at - (k + 1) * 6 * 3600000; return { id: `found|${coin}|${t}|1|s${k}`, coin, tf: k % 2 ? "15m" : "5m", side: 1, kz: ["London", "NYAM", "NYPM", "Asia"][k % 4], setup: "London: Asia high reversal, 5m entry", orderAt: t, touchAt: t, entry: 1, stop: 0.99, target: 1.015, facts: [], result: { exit: k % 5 ? "target" : "stop", R: k % 5 ? 1.5 : -1, at: t + 3600000 } }; });
    expect(await page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { trades: rows, source: "backtest" })).toBe(200);
    await page.goto(`${SYS}/statistics?asof=${at}`);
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
    await page.goto(`${SYS}/statistics?asof=1789806660000`);
    const at = 1789806660000, post = (b) => page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);
    const mk = (k, R, h, setup, coin = "ALGO") => ({ id: `found|${coin}|${at - h * 3600000}|1|s${k}`, coin, tf: "15m", side: 1, kz: "London", setup, orderAt: at - h * 3600000, touchAt: at - h * 3600000, entry: 0.0968, stop: 0.0958, target: 0.0983, facts: [], result: { exit: R > 0 ? "target" : "stop", R, at: at - (h - 1) * 3600000 } });
    expect(await post({ trades: [mk(1, 1.5, 30, "London: Asia high reversal, 5m entry"), mk(2, -1, 20, "London: Asia high reversal, 5m entry"), mk(3, 1.5, 10, "NY AM: London low break, 5m entry")], source: "backtest" })).toBe(200);
    await page.goto(`${SYS}/statistics?asof=1789806660000`);
    await expect(page.locator(".rp-head h2")).toHaveText("Statistics");
    await expect(page.locator(".rp-src button")).toHaveText(["System", "Forward test", "Backtest"]); // the system first
    await expect(page.locator('.rp-src [data-src="system"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#rpSays")).toContainText("Every trade the system took: the backtest until the forward test began, then the live forward test.");
    // the trader: "I'm not sure on how many years are you backtesting ... it should be visible in the statistics"
    await expect(page.locator("#rpSpan")).toHaveText(/^(\d+\.\d years|1 day|\d+ days): \d+ \w+ \d{4} to \d+ \w+ \d{4}$/);
    await page.locator('.rp-src [data-src="forward"]').click();
    await expect(page.locator("#statisticsBody .empty-state-title")).toHaveText("No forward trade has closed yet");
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
    await page.route(/chart-view\.js|reviews-view\.js|main\.js|live-view\.js/, (route) => route.abort());
    for (const [path, rail, panel] of [["/#tab=chart", "#railChart", "#chartTab"], ["/forward", "#railForward", "#reviewsTab"], ["/backtest", "#railBacktest", "#reviewsTab"], ["/live/trade/x", "#railLive", "#reviewsTab"], ["/statistics", "#railStatistics", "#statisticsTab"], ["/", "#railLive", "#liveTab"]]) {
      await page.goto(sysUrl(path));
      await expect(page.locator(rail), path).toHaveAttribute("aria-current", "page");
      await expect(page.locator(panel), path).toBeVisible();
    }
  });

  test("Back returns to the previous area", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=1789806660000`);
    await page.locator("#railChart").click();
    await expect(page.locator("#chartTab")).toBeVisible();
    await page.goBack();
    await expect(page.locator("#railLive")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#liveTab")).toBeVisible();
  });

  test("the killzone cards show the three killzones in Berlin time, with the windows between them", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=1789806660000`);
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
      await page.goto(`${SYS}/live?asof=${asof}`);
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
  test("? opens the list and Escape closes it", async ({ page }) => {
    await openApp(page);
    await page.locator("body").press("?");
    await expect(page.locator("#shortcutsDialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#shortcutsDialog")).toBeHidden();
  });

  test("shortcuts do nothing while typing in a field", async ({ page }) => {
    await page.goto(`${SYS}/reviews?asof=1789806660000`);
    await page.locator("#reviewSearch").fill("");
    await page.locator("#reviewSearch").press("?");
    await expect(page.locator("#shortcutsDialog")).toBeHidden();
    await expect(page.locator("#reviewSearch")).toHaveValue("?");
  });
});

for (const width of [320, 768, 1440]) {
  test(`axe finds no violations and nothing scrolls sideways at ${width}px`, async ({ page }) => {
    test.setTimeout(120000); // axe on four pages: near the 60 second default on a busy machine
    await page.setViewportSize({ width, height: 900 });
    for (const [p, label] of [["/backtest", "backtest"], ["/forward", "forward"], ["/", "live"], ["/statistics", "statistics"]]) {
      await page.goto(sysUrl(p) + "?asof=1789806660000");
      await page.waitForTimeout(800);
      await expectNoViolations(page, `${label}, ${width}px`);
      expect(await hasHorizontalOverflow(page), label).toBe(false);
    }
  });
}

test.describe("every page loads, reloads and holds still", () => {
  // 2026-10-04: "things are seen before the full page is loaded", "layout shifts on reload", "reloading pages don't break the app"
  test("each address loads and reloads with no script error and no layout shift", async ({ page, app }) => {
    const fs = require("fs"), path = require("path");
    const AT = Date.UTC(2026, 8, 19, 4, 30);
    seedReviewTrades(app, [{ id: `mine|${AT}|page`, coin: "ALGO", side: 1, entryTime: AT, entry: 0.0968, stop: 0.0955, target: 0.099 }]);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => { window.__shift = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shift += e.value; }).observe({ type: "layout-shift", buffered: true }); });
    for (const u of ["/", "/simulator", "/#tab=chart", "/backtest/found", `/trade/${encodeURIComponent(`mine|${AT}|page`)}`, "/trade/new"]) {
      for (const pass of ["load", "reload"]) {
        if (pass === "load") await page.goto(sysUrl(u)); else await page.reload();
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
    await page.goto(`${SYS}/live`);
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
    await page.goto(`${SYS}/live?asof=` + Date.UTC(2026, 9, 7, 7, 0)); // 09:00 Berlin: London runs until 11:00
    await expect(page.locator("#kzPill")).toHaveText("London ends in 2h 00m");
    await expect(page.locator("#kzPill")).toHaveClass(/on/);
    await page.goto(`${SYS}/live?asof=` + Date.UTC(2026, 9, 7, 10, 0)); // 12:00 Berlin: NY AM next, at 15:30
    await expect(page.locator("#kzPill")).toHaveText(/^NY AM starts in 3h 30m$/);
  });

  for (const width of [1440, 1280, 1024]) {
    test(`every page at ${width}px: each tooltip lies whole inside the window, no visible text is clipped`, async ({ page }) => {
      // the trader, 2026-10-10: "make sure none of the text is cut, or tooltips are cut on hovering"
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/", "/simulator", "/statistics", "/chart", "/backtest", "/backtest/found", "/settings/data"]) {
        await page.goto(sysUrl(path) + "?asof=1789806660000");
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
    test(`every page breathes at ${width}px: nothing touching, no text under 11px, nothing cut or out of its box, room in every card, nothing seen through a fill`, async ({ page }) => {
      // the trader, 2026-10-11: "look on how text is broken ... again i want the full application to never have such bugs ... no
      // spacing being applied at the bottom, no breathing space". The Review's audit (e2e/spacing-audit.js) on every page.
      // Not measured: what the chart library draws, and the Nexus table (TradingView's own small table, the trader's look).
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/", "/simulator", "/statistics", "/chart", "/backtest", "/backtest/found", "/settings/data"]) {
        await page.goto(sysUrl(path) + "?asof=1789806660000");
        await expect(page.locator("html")).not.toHaveClass(/booting/);
        await page.waitForTimeout(path === "/chart" ? 1500 : 500);
        const r = await page.evaluate(`(${spacingAudit.toString()})("body", 6, 11, ".tv-lightweight-charts, .sr, .nx-table")`);
        expect([...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut " + x), ...r.room.map((x) => "room " + x)], `${path} at ${width}px`).toEqual([]);
        // 2026-11-20, the trader: the path's line seen through the Simulator's gold check. No page shows anything through a fill.
        expect(await page.evaluate(`(${seeThroughAudit.toString()})("body", ".tv-lightweight-charts, .sr, .nx-table")`), `${path} at ${width}px`).toEqual([]);
      }
    });
  }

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
    await page.goto(`${SYS}/backtest/setups?asof=1789806660000`);
    await expect(page.locator("#reviewsTab")).toBeVisible();
    await expect(page.locator("#setupsTab")).toHaveCount(0);
    await expect(page.locator("#railBacktest")).toHaveAttribute("aria-current", "page");
    await page.locator("#railChart").click();
    await expect(page).toHaveURL(/\/chart(\?asof=[^&#]*)?(#.*)?$/);
  });

  test("the Chart's Plan of the day: the day's windows one row each, your day from the book, the setups now, and nothing that spills out of the panel", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=1789806660000`); // a system's panel: the Chart opened from inside the system (decision 57)
    await page.goto("/chart?asof=1789806660000"); // the Plan page lives in the Chart's right rail
    await page.locator('#cvRail [data-panel="plan"]').click();
    await expect(page.locator('#cvRail [data-panel="plan"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#cvPlanHost #planBody")).toBeVisible();
    // the trader: "improve plan of the day layout, it's so broken and super complicated and overloaded with text"
    await expect(page.locator("#planBody .plan-date")).toContainText("Berlin");
    await expect(page.locator("#planBody .plan-win li")).toHaveCount(await page.evaluate(() => NexusKillzones.day(Date.now()).length));
    await expect(page.locator("#planBody .plan-win li").first()).toContainText(/\d\d:\d\d to \d\d:\d\d/);
    await expect(page.locator('#planBody [aria-label="Your day"] dt')).toHaveText(["Today", "Account", "Your trade", "Next"]);
    // nothing in play on a fresh data folder: the part holds the one empty state (ui-kit.js emptyState), no counts of 0
    await expect(page.locator('#planBody [aria-label="Setups now"] .empty-state-title')).toHaveText("No setup in play");
    await expect(page.locator('#planBody [aria-label="Setups now"] dt')).toHaveCount(0);
    // every line inside the panel: no text runs past its right edge
    const spill = await page.evaluate(() => { const box = document.querySelector("#cvPanelPlan").getBoundingClientRect(); return [...document.querySelectorAll("#planBody *")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > box.right + 0.5).map((e) => e.className || e.tagName); });
    expect(spill).toEqual([]);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await expectNoViolations(page, "the chart with its plan panel");
  });

  test("Settings, Trading: sounds, the account, risk and the coins watched save and come back, in the shared look", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=1789806660000`); // a system's part of Settings: opened from inside the system (decision 57)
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

  test("Settings, Trading: the near warning and the alert hours save and come back, the page's alerts read them", async ({ page }) => {
    // autolab/questioner/forming.md: his word, warned about 5 minutes before a trade enters, and his phone quiet from 22:00 to 08:00 Berlin
    const saved = () => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => [j.settings.near, j.settings.alertHours]));
    await page.goto(`${SYS}/live?asof=1789806660000`);
    await page.goto("/settings/trading?asof=1789806660000");
    await expect(page.locator("#setTrading")).toBeVisible();
    // his defaults, shown as they are
    await expect(page.locator("#stNear")).toBeChecked();
    await expect(page.locator("#stNearMin")).toHaveValue("5");
    await expect(page.locator("#stHoursOn")).toBeChecked();
    await expect(page.locator("#stHoursFrom")).toHaveValue("08:00");
    await expect(page.locator("#stHoursTo")).toHaveValue("22:00");
    for (const [id, words] of [["stNearMin", "Warn this early"], ["stHoursFrom", "From"], ["stHoursTo", "To"]]) await expect(page.locator(`label[for="${id}"]`)).toHaveText(words);
    // a number saves when its field is left, a time when it is picked, on the 24 hour clock
    await page.locator("#stNearMin").fill("8");
    await page.locator("#stNearMin").press("Tab");
    await expect.poll(saved).toEqual([{ min: 8 }, { from: "08:00", to: "22:00" }]);
    await page.locator("#stHoursFrom").selectOption("07:30");
    await page.locator("#stHoursTo").selectOption("23:30");
    await expect.poll(saved).toEqual([{ min: 8 }, { from: "07:30", to: "23:30" }]);
    await expect(page.locator("#stNote")).toHaveText("Saved.");
    expect(await page.evaluate(() => NexusAlerts.settings.alertHours)).toEqual({ from: "07:30", to: "23:30" }); // the chime's rule reads them
    // a switch off: saved as off, its fields greyed and kept
    await page.locator("#stNear").uncheck();
    await page.locator("#stHoursOn").uncheck();
    await expect.poll(saved).toEqual([null, null]);
    await expect(page.locator("#stNearMin")).toBeDisabled();
    await expect(page.locator("#stHoursFrom")).toBeDisabled();
    await page.reload();
    await expect(page.locator("#stNear")).not.toBeChecked();
    await expect(page.locator("#stHoursOn")).not.toBeChecked();
    await expect(page.locator("#stNearMin")).toBeDisabled();
    // on again: the fields come back with his defaults
    await page.locator("#stNear").check();
    await page.locator("#stHoursOn").check();
    await expect.poll(saved).toEqual([{ min: 5 }, { from: "08:00", to: "22:00" }]);
    // a time the server refuses never saves: two equal times
    await page.locator("#stHoursTo").selectOption("08:00");
    await expect(page.locator("#stNote")).toHaveText("Alert hours: two different Berlin times.");
    expect(await saved()).toEqual([{ min: 5 }, { from: "08:00", to: "22:00" }]);
    // the same look as the account's numbers, and every control inside its card
    const look = (sel) => page.locator(sel).evaluate((e) => { const s = getComputedStyle(e); return [s.height, s.fontSize, s.borderRadius, s.borderTopColor]; });
    expect(await look("#stNearMin")).toEqual(await look("#stRisk"));
    expect(await look("#stHoursFrom")).toEqual(await look("#stRisk"));
    expect(await page.locator("#stHoursFrom option").allTextContents()).toContain("13:00"); // never AM or PM
    const spill = await page.evaluate(() => { const el = document.querySelector("#stAlertsH").closest(".set-card"), card = el.getBoundingClientRect(); return [...el.querySelectorAll("*")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > card.right + 0.5 || r.left < card.left - 0.5); }).map((e) => e.id || e.className); });
    expect(spill).toEqual([]);
  });

  test("Statistics: by year, killzone, coin, timeframe, weekday and after a loss, on the backtest", async ({ page }) => {
    await page.goto(`${SYS}/statistics?asof=1789806660000`);
    const at = 1789806660000, post = (b) => page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);
    const mk = (k, R, h, setup, coin = "ALGO") => ({ id: `found|${coin}|${at - h * 3600000}|1|s${k}`, coin, tf: "15m", side: 1, kz: "London", setup, orderAt: at - h * 3600000, touchAt: at - h * 3600000, entry: 0.0968, stop: 0.0958, target: 0.0983, facts: [], result: { exit: R > 0 ? "target" : "stop", R, at: at - (h - 1) * 3600000 } });
    expect(await post({ trades: [mk(1, 1.5, 26, "London: Asia high reversal, 5m entry"), mk(2, -1, 5, "NY AM: London low break, 5m entry")], source: "backtest" })).toBe(200);
    await page.goto(`${SYS}/statistics?asof=1789806660000`);
    await page.locator('.rp-src [data-src="backtest"]').click();
    for (const h of ["By year", "By killzone", "By coin", "By timeframe", "By weekday", "After a loss"]) await expect(page.locator("#statisticsBody h3", { hasText: h }).first()).toBeVisible();
    await expect(page.locator("#statisticsBody h3", { hasText: "By setup" })).toHaveCount(0); // the records table holds the setups
    await expect(page.locator("#statisticsBody .rp-card", { hasText: "By coin" }).locator("tbody tr th").first()).toContainText("ALGO");
    await expect(page.locator("#statisticsBody h3", { hasText: "What each mistake cost" })).toHaveCount(0);
  });
});
