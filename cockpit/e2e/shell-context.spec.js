// Home and a system (docs/simulator-design.md, decision 57). The Simulator is home: it makes systems. A system is entered
// to see its pages. So every part of the frame shows only what fits where he is:
//   home, no system yet       the Simulator, the Chart, Help and Settings. Nothing that needs a system
//   home, a system exists     the same, and the bell's filters for a system's setups and trades (they reach him anywhere)
//   inside a system           its rail, the detector's state, Pause and the account, the Chart's Live trades and Plan of the
//                             day, its own part of Settings (Trading) and of Help (the cycle, what to do, scout and bodyguard)
// Today's session shows where today's market is on screen: the Chart and a system's own pages. And every address leads
// somewhere: a locked page to the Simulator, a part of Settings or Help that is not there to that page's first part, an
// address of nothing to a page that says so.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/shell-context.spec.js
const { test, expect, SYS, ASOF } = require("./fixtures");

const shownRail = (page) => page.locator("#rail .rail-btn:not(.rail-fold):visible").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
const shownTop = (page) => page.locator(".top-right > *").evaluateAll((els) => els.filter((e) => e.offsetParent !== null && getComputedStyle(e).display !== "none" && !e.hidden).map((e) => e.id || e.className.split(" ")[0]));
const navParts = (page, sel) => page.locator(`${sel} a`).evaluateAll((els) => els.filter((e) => e.offsetParent !== null).map((e) => e.textContent.replace(/\s+/g, " ").trim()));
const shelves = (page, sel) => page.locator(`${sel} .rs-shelf`).evaluateAll((els) => els.filter((e) => e.offsetParent !== null).map((e) => e.textContent.replace(/\s+/g, " ").trim()));
const panelsOfChart = (page) => page.locator("#cvRail button[data-panel]").evaluateAll((els) => els.filter((e) => e.offsetParent !== null).map((e) => e.getAttribute("aria-label")));
async function bellFilters(page) {
  await page.locator("#alertsBtn").click();
  await expect(page.locator("#inboxSeg button").first()).toBeVisible();
  const out = await page.locator("#inboxSeg button").evaluateAll((els) => els.filter((e) => e.offsetParent !== null).map((e) => e.dataset.inboxFilter));
  await page.keyboard.press("Escape");
  return out;
}
async function keyGroups(page) {
  await page.locator("#shortcutsBtn").click();
  await expect(page.locator("#shortcutsDialog")).toBeVisible();
  const out = await page.locator("#shortcutsDialog .keys-group").evaluateAll((els) => els.filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
  await page.keyboard.press("Escape");
  return out;
}
// the desk's status leads the top bar on every page (master, 2026-12-09: the loader moved from the footer to the top bar)
const HOME_TOP = ["deskStatus", "top-status", "alertsBtn", "shortcutsBtn"];
const HOME_SETTINGS = ["Simulator", "Your data", "Privacy", "Terms", "About and credits"];
const HOME_HELP = ["The Simulator", "The Chart"];

test.describe("home with no system", () => {
  test.use({ system: false });

  test("the frame shows the Simulator's world only, on every page of it", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const [url, panel] of [["/simulator", "#simulatorTab"], ["/simulator/new", "#simulatorTab"], ["/settings", "#settingsTab"], ["/help", "#helpTab"], ["/chart", "#chartTab"]]) {
      await page.goto(`${url}?asof=${ASOF}`);
      await expect(page.locator(panel), url).toBeVisible();
      expect(await shownRail(page), url).toEqual(["Simulator", "Search", "Trials", "Chart", "Help", "Settings"]);
      // the clock, the bell and the shortcuts. Today's session only on the Chart, never the detector's state, Pause or the account
      await expect.poll(() => shownTop(page), url).toEqual(url === "/chart" ? ["deskStatus", "kzPill", ...HOME_TOP.slice(1)] : HOME_TOP);
      await expect(page.locator("#liveChip"), url).toBeHidden();
      await expect(page.locator("#pauseBtn"), url).toBeHidden();
      await expect(page.locator("#topAcct"), url).toBeHidden();
    }
    expect(errors).toEqual([]);
  });

  test("Settings holds what every simulation shares, and opens on the Simulator", async ({ page }) => {
    await page.goto(`/settings?asof=${ASOF}`);
    expect(await navParts(page, ".set-nav")).toEqual(HOME_SETTINGS);
    expect(await shelves(page, ".set-nav")).toEqual([]); // one group: nothing to tell apart
    await expect(page.locator(".set-nav [aria-current=page]")).toHaveText("Simulator");
    await expect(page.locator("#settingsBody h2").first()).toHaveText("Simulator");
    await page.goto(`/settings/data?asof=${ASOF}`);
    await expect(page.locator("#setFreshCard")).toHaveCount(0); // a system's account is started fresh inside the system
    await expect(page.locator("#settingsBody")).not.toContainText(/forward test|your accounts|Pause the system/i);
  });

  test("Help explains the Simulator and the Chart, nothing of a system's pages", async ({ page }) => {
    await page.goto(`/help?asof=${ASOF}`);
    expect(await navParts(page, "#helpNav")).toEqual(HOME_HELP);
    await expect(page.locator("#helpSetupsH")).toBeHidden();
    await page.locator("#helpNav a", { hasText: "The Chart" }).click();
    await expect(page).toHaveURL(/\/help\/chart(\?|$)/);
    await expect(page.locator("#helpBody [data-help-pane=chart] h2")).toHaveText("The Chart");
    await expect(page.locator("#helpBody [data-help-pane=chart] #helpKz li")).toHaveCount(4); // the killzone hours live here
  });

  test("the bell, the Chart's panels and the shortcuts: only what works with no system", async ({ page }) => {
    await page.goto(`/chart?asof=${ASOF}`);
    expect(await panelsOfChart(page)).toEqual(["Watchlist", "Alerts"]);
    expect(await bellFilters(page)).toEqual(["", "unread", "alert"]);
    expect(await keyGroups(page)).toEqual(["On the chart", "Drawing on the chart", "In a replay", "On a day of a simulation"]); // the day's keys (4e9401d)
  });

  test("every address of a system's or a missing part leads somewhere that says what is there", async ({ page }) => {
    const cases = [
      // a system's page, with no system: the Simulator
      ["/live", /\/simulator$/], ["/backtest/trade/x", /\/simulator$/], ["/systems/c_nosuchsys0/live", /\/simulator$/], ["/systems", /\/simulator$/],
      // a part of Settings or Help that is a system's, or none: the page's first part
      ["/settings/trading", /\/settings$/], ["/settings/nothing", /\/settings$/], ["/settings/", /\/settings\/$/],
      ["/help/cycle", /\/help$/], ["/help/what-to-do", /\/help$/], ["/help/scout-and-bodyguard", /\/help$/], ["/help/setup/london-sweep", /\/help$/], ["/help/nothing", /\/help$/],
      // home
      ["/", /\/$/], ["/simulator/", /\/simulator\/$/],
      // capitals: the names in small letters, then where they lead
      ["/LIVE", /\/simulator$/], ["/Help/What-To-Do", /\/help$/],
      // a broken address of Help, a trailing slash on a part
      ["/help/%E0", /\/help$/], ["/help/chart/", /\/help\/chart\/?$/],
    ];
    for (const [from, to] of cases) {
      await page.goto(`${from}?asof=${ASOF}`);
      await expect(page, from).toHaveURL(new RegExp(to.source.replace("$", `(\\?asof=${ASOF})?$`)));
    }
  });
});

test.describe("home, a system exists", () => {
  test("home stays home: the system's pages wait inside it, its notifications reach him anywhere", async ({ page }) => {
    await page.goto(`/simulator?asof=${ASOF}`);
    expect(await shownRail(page)).toEqual(["Simulator", "Search", "Trials", "Chart", "Help", "Settings"]);
    await expect.poll(() => shownTop(page)).toEqual(HOME_TOP);
    expect(await bellFilters(page)).toEqual(["", "unread", "setup", "trade", "alert"]);
    await page.goto(`/chart?asof=${ASOF}`);
    expect(await panelsOfChart(page)).toEqual(["Watchlist", "Alerts"]);
    await page.goto(`/settings?asof=${ASOF}`);
    expect(await navParts(page, ".set-nav")).toEqual(HOME_SETTINGS);
    await page.goto(`/help?asof=${ASOF}`);
    expect(await navParts(page, "#helpNav")).toEqual(HOME_HELP);
  });
});

test.describe("inside a system", () => {
  test("its pages carry its rail, the detector's state, Pause and the account, and today's session", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await expect(page.locator("#liveTab")).toBeVisible();
    expect(await shownRail(page)).toEqual(["Simulator", "Search", "Trials", "Chart", "Live", "Reviews", "Backtest", "Forward", "Accounts", "Statistics", "Improve", "Help", "Settings"]);
    expect(await bellFilters(page)).toEqual(["", "unread", "setup", "trade", "alert"]);
    await expect.poll(() => shownTop(page)).toEqual(expect.arrayContaining(["deskStatus", "kzPill", "top-status", "pauseBtn", "alertsBtn", "shortcutsBtn"]));
    await expect(page.locator("#liveChip")).toBeVisible();
    expect(await keyGroups(page)).toEqual(["On the chart", "Drawing on the chart", "In a replay", "On a day of a simulation", "In Reviews"]);
  });

  test("Settings and Help opened from it lead with its own part, under its name, then what every simulation shares", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await page.locator("#settingsBtn").click();
    await expect(page).toHaveURL(/\/settings(\/trading)?(\?|$)/);
    await expect(page.locator(".set-nav [aria-current=page]")).toHaveText("Trading");
    expect(await shelves(page, ".set-nav")).toEqual(["Test system", "Everywhere"]);
    expect(await navParts(page, ".set-nav")).toEqual(["Trading", ...HOME_SETTINGS]);
    await expect(page.locator("#setFreshCard")).toBeVisible(); // its account started fresh, here
    await expect(page.locator("#liveChip")).toBeVisible(); // the detector's state, Pause and the account stay on every page inside it
    await expect(page.locator("#pauseBtn")).toBeVisible();
    await expect(page.locator("#kzPill")).toBeHidden(); // Settings shows no market
    await page.locator("#helpBtn").click();
    // the setups' heading waits hidden until the setups are in: this system has none, so it never shows (it flashed before)
    expect(await shelves(page, "#helpNav")).toEqual(["Test system", "Everywhere"]);
    await page.waitForTimeout(500);
    expect(await shelves(page, "#helpNav")).toEqual(["Test system", "Everywhere"]);
    expect(await navParts(page, "#helpNav")).toEqual(["The cycle", "What to do", "Scout and bodyguard", ...HOME_HELP]);
    // Back and Forward bring each page with the place it was in
    await page.locator("#railSimulator").click();
    await expect(page.locator("#liveChip")).toBeHidden();
    await page.goBack();
    await expect(page).toHaveURL(/\/help(\?|$)/);
    await expect.poll(() => shelves(page, "#helpNav")).toEqual(["Test system", "Everywhere"]);
    await expect(page.locator("#pauseBtn")).toBeVisible();
    await page.goForward();
    await expect(page.locator("#simulatorTab")).toBeVisible();
    await expect(page.locator("#pauseBtn")).toBeHidden();
    await page.goBack();
    await page.reload(); // and a reload keeps it
    await expect.poll(() => shelves(page, "#helpNav")).toEqual(["Test system", "Everywhere"]);
    // the Chart opened from it: its Live trades and Plan of the day are there
    await page.locator("#railChart").click();
    expect(await panelsOfChart(page)).toEqual(["Watchlist", "Alerts", "Live trades", "Plan of the day"]);
    await page.locator("#cvRail [data-panel=now]").click();
    await expect(page.locator("#cvPanelNow")).toBeVisible();
    // home again: the system's panel gives way to the watchlist, its part of Settings to the Simulator's
    await page.locator("#railSimulator").click();
    await page.locator("#railChart").click();
    await expect(page.locator("#cvPanelNow")).toBeHidden();
    expect(await panelsOfChart(page)).toEqual(["Watchlist", "Alerts"]);
    await page.goto(`/settings/trading?asof=${ASOF}`);
    await expect(page).toHaveURL(new RegExp(`/settings(\\?asof=${ASOF})?$`));
  });

  test("a system's trade page reloads as it was, and a system address with no page of its own is an address of nothing", async ({ page }) => {
    const r = await page.goto(`${SYS}/live/trade/live%7CALGO%7Ca%7C1%7C-1?asof=${ASOF}`);
    expect(r.status()).toBe(200);
    await expect(page).toHaveURL(new RegExp(`${SYS}/live/trade/live%7CALGO`)); // the trade's id keeps its capitals
    const n = await page.goto(`${SYS}/nothing?asof=${ASOF}`);
    expect(n.status()).toBe(404);
    await expect(page.locator(".empty-state")).toContainText("Page not found");
    await expect(page.locator("#rail [aria-current=page]")).toHaveCount(0);
  });

  test("an archived system: its address leads to its page and says it is archived, and a tool opened from it goes home", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await page.locator("#settingsBtn").click();
    await expect(page.locator(".set-nav [aria-current=page]")).toHaveText("Trading");
    await page.evaluate(async (id) => { const c = await (await fetch(`/api/v1/courses/${id}`)).json(); await fetch(`/api/v1/courses/${id}/archive`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "arch-sys", "If-Match": `"${c.version}"` }, body: "{}" }); }, SYS.split("/")[2]);
    await page.reload(); // a tool opened from a system that has gone: home again
    await expect(page.locator(".set-nav [aria-current=page]")).toHaveText("Simulator");
    await expect(page.locator("#liveChip")).toBeHidden();
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await expect(page).toHaveURL(new RegExp(`/simulator/${SYS.split("/")[2]}(\\?|$)`));
    await expect(page.locator("#toast")).toContainText("This system is archived");
  });

  test("a simulation that is not a system yet: its system address leads to its own page and says so", async ({ page }) => {
    await page.goto(`/simulator?asof=${ASOF}`);
    const id = await page.evaluate(async () => (await (await fetch("/api/v1/courses", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "not-yet" }, body: JSON.stringify({ name: "Not yet", style: "day" }) })).json()).id);
    await page.goto(`/systems/${id}/live?asof=${ASOF}`);
    await expect(page).toHaveURL(new RegExp(`/simulator/${id}(\\?|$)`));
    await expect(page.locator("#toast")).toContainText("not a system yet");
    await expect(page.locator("#liveChip")).toBeHidden();
  });
});

test.describe("an address of nothing", () => {
  test.use({ system: false });
  test("is a page that says so, with the way home, and answers 404", async ({ page }) => {
    for (const p of ["/foo", "/foo/bar", "/simulatorx", "/settingsx/data", "/chartx"]) {
      const r = await page.goto(`${p}?asof=${ASOF}`);
      expect(r.status(), p).toBe(404);
      await expect(page, p).toHaveURL(new RegExp(`${p}(\\?|$)`)); // the address he typed stays, so he sees what was wrong
      await expect(page.locator(".empty-state"), p).toContainText("Page not found");
      await expect(page.locator(".empty-state a"), p).toHaveText("Simulator");
      await expect(page.locator("#rail [aria-current=page]"), p).toHaveCount(0); // nothing lit: this is no page of the rail
      expect(await shownRail(page), p).toEqual(["Simulator", "Search", "Trials", "Chart", "Help", "Settings"]);
      await expect(page).toHaveTitle(/Page not found/);
    }
    await page.locator(".empty-state a").click();
    await expect(page).toHaveURL(/\/simulator(\?|$)/);
  });
  test("a page's name in capitals is the page", async ({ page }) => {
    for (const [p, to] of [["/SIMULATOR", "/simulator"], ["/Settings/Data", "/settings/data"], ["/HELP", "/help"], ["/Chart", "/chart"]]) {
      await page.goto(`${p}?asof=${ASOF}`);
      await expect(page, p).toHaveURL(new RegExp(`${to.replace(/\//g, "\\/")}(\\?|$)`)); // its name in small letters, the rest as typed
      await expect(page.locator(".empty-state", { hasText: "Page not found" }), p).toHaveCount(0);
      await expect(page.locator(`#${{ "/simulator": "simulatorTab", "/help": "helpTab", "/chart": "chartTab" }[to] || "settingsTab"}`), p).toBeVisible();
    }
  });
});
