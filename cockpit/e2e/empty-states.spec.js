// The one empty state of every page and panel (web/ui-kit.js emptyState, the rules in web/style.css): an icon, its title
// under it, one line of text, exactly one on screen, the same look everywhere. The trader, 2026-11-19: "why
// review/backtest/forward is showing the chart section when there's no trade selected ... align all empty page style for all
// pages ... i like using the icon and below it the title and text ... don't repeat yourself in page empty content".
// Each test runs on its own server with a fresh data folder: every page starts empty.
const { test, expect, ASOF, seedReviewTrades, SYS, sysUrl } = require("./fixtures");
const { seed } = require("./desk-helpers");

// every page as it opens with no data: its address, the icon, the title, the text
const PAGES = [
  ["Live", "/", "live", "No detection now", "The detector's setups show here while they set up, enter and run. It reads the closed 5m candles every five minutes."],
  ["Reviews", "/reviews", "review", "No trade of yours yet", "A trade you start with New shows here with its review."],
  ["Backtest", "/backtest", "backtest", "No backtest trade yet", "The backtest's trades come here in one import."],
  ["Forward", "/forward", "pulse", "No forward trade yet", "Each trade the detector closes live shows here. The detector starts with the play button at the top."],
  ["Accounts", "/accounts", "list", "No trade in this account yet", "Each trade the detector enters plays in the running account and shows here."],
  ["Statistics", "/statistics", "stats", "No trade yet", "The backtest's trades and the forward test's closed trades are measured here."],
  ["Improve", "/improve", "improve", "No setup runs yet", "Each setup's backtest and forward record shows here once the setup runs."],
  ["Help, a setup not run", "/help/setup/nothing-like-this", "help", "Setup not found", "Each setup the detector runs has its page here, listed on the left."],
  ["Settings", "/settings", "eye-off", "No retired setup", "A setup retired on its page in Backtest shows here, with a button to detect it again."],
];
const TRADE_PAGES = new Set(["/reviews", "/backtest", "/forward"]);

// what the shared look is made of: the frame's spacing, the icon's disc, the title's and the text's type
const lookOnce = (page, scope = "") => page.locator(`${scope} .empty-state:visible`.trim()).evaluate((el) => {
  const c = (e, keys) => { const s = getComputedStyle(e); return keys.map((k) => s[k]).join(" "); };
  return {
    classes: [el.className, ...[...el.children].filter((x) => !x.matches(".btn")).map((x) => x.className)].join(" | "), // the one button is optional
    frame: c(el, ["paddingTop", "paddingBottom", "rowGap", "textAlign", "justifyItems"]),
    icon: c(el.querySelector(".empty-state-ic"), ["width", "height", "borderTopLeftRadius", "backgroundColor", "color", "marginBottom"]),
    title: c(el.querySelector(".empty-state-title"), ["fontSize", "fontWeight", "lineHeight", "color", "marginTop"]),
    text: c(el.querySelector(".empty-state-text"), ["fontSize", "fontWeight", "lineHeight", "color", "marginTop"]),
  };
});

// read again while the state was swapped for a new one under the read: a detached element has no computed style, every
// value blank (CI, 10 December 2026: Backtest's frame, icon and type all read "")
async function look(page, scope = "") {
  let l = null;
  await expect.poll(async () => { l = await lookOnce(page, scope).catch(() => null); return !!(l && l.frame.trim()); }).toBe(true);
  return l;
}

async function oneEmptyState(page, [name, url, icon, title, text]) {
  await page.goto(`${sysUrl(url)}?asof=${ASOF}`);
  const state = page.locator(".empty-state:visible");
  await expect(state, name).toHaveCount(1); // one message, never two saying the same
  await expect(state.locator(".empty-state-ic use"), name).toHaveAttribute("href", `#i-${icon}`);
  await expect(state.locator(".empty-state-title"), name).toHaveText(title);
  await expect(state.locator(".empty-state-text"), name).toHaveText(text);
  // the icon is drawn from the page's sprite
  expect(await page.locator(`#i-${icon}`).count(), `${name}: the icon #i-${icon} is in the sprite`).toBe(1);
  if (TRADE_PAGES.has(url)) await expect(page.locator("#reviewChart"), `${name}: no chart without a trade`).toBeHidden();
}

test.describe("the one empty state", () => {
  // Live's detections box fills what its column leaves under the account: at 1440 by 900 that is under 100px with the status line, where its
  // empty state takes the short look on purpose (style-screens.css, a short laptop screen). The shared look is measured
  // where the box has room (fix-001)
  for (const [w, h] of [[1440, 1100], [390, 844]]) {
    test(`every page opens empty with its own one empty state at ${w}px, the same look on each`, async ({ page }) => {
      test.setTimeout(120000);
      await page.setViewportSize({ width: w, height: h });
      const looks = [];
      for (const p of PAGES) { await oneEmptyState(page, p); looks.push([p[0], await look(page)]); }
      for (const [name, l] of looks) expect(l, `${name} looks like ${looks[0][0]}`).toEqual(looks[0][1]);
    });
  }

  test("the Chart's side panels: Live trades, Alerts and the Plan of the day each say so in the same look", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=${ASOF}`); // the system's panels: the Chart opened from inside the system (decision 57)
    await page.goto(`/chart/ALGO/15m?asof=${ASOF}`); // the coin the fixtures hold candles of: any other says that its candles did not load
    await expect(page.locator(".empty-state:visible")).toHaveCount(0); // the chart itself is never an empty state
    const want = { now: ["live", "No live trade now"], alerts: ["bell", "No price alert"], plan: ["live", "No setup in play"] };
    const looks = [];
    for (const [panel, [icon, title]] of Object.entries(want)) {
      await page.locator(`#cvRail [data-panel="${panel}"]`).click();
      const state = page.locator(".empty-state:visible");
      await expect(state, panel).toHaveCount(1);
      await expect(state.locator(".empty-state-ic use"), panel).toHaveAttribute("href", `#i-${icon}`);
      await expect(state.locator(".empty-state-title"), panel).toHaveText(title);
      looks.push(await look(page));
    }
    for (const l of looks) expect(l).toEqual(looks[0]);
    // the alerts' list in the bell's dialog says it with the same words, written once (NexusAlerts.EMPTY)
    await page.evaluate(() => NexusAlerts.openDialog({}));
    await expect(page.locator("#alertList .empty-state-title")).toHaveText("No price alert");
  });

  test("the notifications and Live's log say so in the same look", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1100 }); // Live's box with room: its full look (fix-001)
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    const ref = await look(page); // Live's table
    await page.locator("#alertsBtn").click();
    await expect(page.locator("#inboxList .empty-state-title")).toHaveText("No notifications");
    expect(await look(page, "#inboxList")).toEqual(ref);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /log/ }).first().click();
    await expect(page.locator("#dayLogBody .empty-state-title")).toHaveText(/^(Nothing happened that day|No event matches these filters)$/);
    expect(await look(page, "#dayLogBody")).toEqual(ref);
  });
});

test.describe("no chart without a trade", () => {
  // the trader: "why review/backtest/forward is showing the chart section when there's no trade selected"
  test("Reviews: the list's first paint has no chart column, a picked trade brings the chart and the trade", async ({ page, app }) => {
    const AT = Date.UTC(2026, 8, 19, 4, 30);
    seedReviewTrades(app, [{ id: `mine|${AT}|empty`, coin: "ALGO", tf: "15m", side: 1, entryTime: AT, entry: 0.0968, stop: 0.0955, target: 0.099 }]);
    // the trades' answer held back: the address alone decides the chart column, before the first paint
    await page.route(/\/api\/reviews\/trades$/, async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
    await page.goto(`${SYS}/reviews?asof=${ASOF}`);
    expect(await page.evaluate(() => document.querySelector(".review").classList.contains("review-nochart"))).toBe(true);
    await expect(page.locator("#reviewChart")).toBeHidden();
    await expect(page.locator("#reviewItems button[data-trade]")).toHaveCount(1);
    await expect(page.locator("#reviewChart")).toBeHidden(); // still none: nothing opens by itself
    await expect(page.locator("#reviewDetail .empty-state-title")).toHaveText("No trade open");
    await expect(page.locator(".empty-state:visible")).toHaveCount(1);
    await page.locator("#reviewItems button[data-trade]").click();
    await expect(page.locator("#reviewChart")).toBeVisible();
    await page.waitForFunction(() => ChartView.review && ChartView.chart.state.ready);
    await expect(page.locator(".empty-state:visible")).toHaveCount(0);
    await expect(page.locator("#reviewDetail .review-top")).toBeVisible();
  });

  test("Reviews: New trade shows the chart while the moment is picked and the position drawn", async ({ page }) => {
    await page.goto(`${SYS}/reviews?asof=${ASOF}`);
    await expect(page.locator("#reviewDetail .empty-state-title")).toHaveText("No trade of yours yet");
    await expect(page.locator("#reviewChart")).toBeHidden();
    await page.locator("#reviewNewBtn").click();
    await expect(page.locator("#reviewChart")).toBeVisible();
    // the trade's place holds the form now: the empty list says it, once (narrower than 1280 the list is not shown)
    await expect(page.locator("#reviewDetail .empty-state")).toHaveCount(0);
    await expect(page.locator(".empty-state:visible")).toHaveCount(1);
    await expect(page.locator("#reviewItems .empty-state-title")).toHaveText("No trade of yours yet");
  });

  for (const [rail, url] of [["#railBacktest", "/backtest"], ["#railForward", "/forward"]]) {
    test(`${url}: no chart until a trade is picked, the chart comes with it, the Chart tab gets it back and lends it again`, async ({ page }) => {
      await page.goto(`${SYS}/live?asof=${ASOF}`); await seed(page);
      await page.goto(`${sysUrl(url)}?asof=${ASOF}`);
      await expect(page.locator("#reviewItems button[data-backtest-id]").first()).toBeVisible();
      await expect(page.locator("#reviewChart")).toBeHidden();
      await expect(page.locator("#reviewDetail .empty-state-title")).toHaveText("No trade open");
      await expect(page.locator(".empty-state:visible")).toHaveCount(1);
      await page.locator("#reviewItems button[data-backtest-id]").first().click();
      await expect(page.locator("#reviewChart")).toBeVisible();
      await page.waitForFunction(() => ChartView.review && ChartView.chart.state.ready);
      await expect(page.locator(".empty-state:visible")).toHaveCount(0);
      // the chart is given back to the Chart tab and borrowed again for the next trade
      await page.locator("#railChart").click();
      await expect(page.locator("#chartTab #cvChart")).toBeVisible();
      await page.locator(rail).click(); // the page comes back with its open trade, on the chart again
      await expect(page.locator("#reviewChart")).toBeVisible();
      await page.waitForFunction(() => ChartView.review && String(ChartView.review.t.id).includes("|") && ChartView.chart.state.ready);
      await expect(page.locator("#reviewChart #cvChart")).toBeVisible();
      await expect(page.locator(".empty-state:visible")).toHaveCount(0);
    });
  }

  test("an empty list with a filter on: one empty state, its button clears the filters", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=${ASOF}`); await seed(page);
    await page.goto(`${SYS}/backtest?asof=${ASOF}`);
    await expect(page.locator("#reviewItems button[data-backtest-id]").first()).toBeVisible();
    await page.locator("#reviewSearch").fill("nothing like this");
    const state = page.locator(".empty-state:visible");
    await expect(state).toHaveCount(1);
    await expect(state.locator(".empty-state-ic use")).toHaveAttribute("href", "#i-filter");
    await expect(state.locator(".empty-state-title")).toHaveText("No trade matches these filters");
    await state.locator("[data-review-clear-all]").click();
    await expect(page.locator("#reviewItems button[data-backtest-id]").first()).toBeVisible();
    await expect(page.locator("#reviewChart")).toBeHidden();
  });

  test("Live: a detected trade opens on its own page with the chart", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=${ASOF}`); await seed(page);
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await page.locator("#dayTable tbody tr[data-id]").first().click();
    await expect.poll(() => page.evaluate(() => SystemPath.path())).toMatch(/^\/live\/trade\//);
    await expect(page.locator("#reviewChart")).toBeVisible();
    await expect(page.locator(".empty-state:visible")).toHaveCount(0);
  });
});

test("Live's detections box has its height: the empty state takes the short look only when the box is short (fix-001)", async ({ page }) => {
  for (const [h, want] of [[1100, "48px"], [900, "8px"]]) {
    await page.setViewportSize({ width: 1440, height: h });
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    // the box keeps a height and shows its empty state whole. Since the status line (32px at the window's foot, master's
    // block H) it stands near 97px at 900: the short look still fits, nothing cut (2026-12-09)
    const box = await page.locator("#liveTab .views > .tbl-wrap").evaluate((e) => e.getBoundingClientRect().height);
    expect(box, `the box stands at ${h}`).toBeGreaterThan(80);
    const fits = await page.locator(".empty-state:visible").evaluate((e) => { const b = e.getBoundingClientRect(), p = e.parentElement; return p.scrollHeight <= p.clientHeight + 1 && b.height > 0 && b.bottom <= p.getBoundingClientRect().bottom + 1; });
    expect(fits, `${h} high: the empty state shows whole`).toBe(true);
    expect(await page.locator(".empty-state:visible").evaluate((e) => getComputedStyle(e).paddingTop), `${h} high`).toBe(want);
  }
});
