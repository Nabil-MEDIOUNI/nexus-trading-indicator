// The trading styles on the desk (docs/styles/design.md, step 3): one switch in the top bar, All, Sprint, Session, Swing,
// kept in this browser. Backtest, Forward, Statistics and Accounts show the chosen style only, or every style for All with
// a small table by style. A record with no style is a Session one. The account strip always says the whole account.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/styles.spec.js
const { test, expect, ASOF, hasHorizontalOverflow } = require("./fixtures");

const H = 3600000, AT = ASOF - 8 * H;
const post = (page, body) => page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), body);
const seg = (page, key) => page.locator(`#styleSeg button[data-style="${key}"]`);
const pressed = (page) => page.locator('#styleSeg button[aria-pressed="true"]');
// the backtest trades of two ideas: idea 1 has three Session trades (one names no style, one a made up style), idea 2 three
// Sprint trades, idea 3 one Swing trade. Each wins 1R but the Sprint ones, which lose 1R
const bt = (k, idea, style) => ({ id: `idea-0${idea}|K|learning|ALGO|${AT - k * 60000}`, coin: "ALGO", tf: "15m", side: 1, kz: "London", setup: `Setup ${k}`, orderAt: AT - k * 60000, touchAt: AT - k * 60000 - 600000, entry: 0.0968, stop: 0.0958, target: 0.0978, facts: [], result: { exit: style === "sprint" ? "stop" : "target", R: style === "sprint" ? -1 : 1, at: AT - k * 60000 + H }, ...(style ? { style } : {}) });
const BACKTEST = [bt(1, 1), bt(2, 1, "session"), bt(3, 2, "sprint"), bt(4, 2, "sprint"), bt(5, 2, "sprint"), bt(6, 3, "swing"), bt(7, 1, "made up")];
// the forward trades: one Sprint, two with no style (Session), each on its own day
const fw = (k, R, style) => ({ id: `live|ALGO|f${k}|${k}|-1`, coin: "ALGO", tf: "5m", side: -1, kz: "London", setup: `Forward family ${k}, 5m entry`, orderAt: AT - k * 24 * H, touchAt: AT - k * 24 * H - 600000, entry: 0.097, stop: 0.098, target: 0.0955, facts: [], result: { exit: R > 0 ? "target" : "stop", R, at: AT - k * 24 * H + H }, live: { state: "closed", since: AT - k * 24 * H }, ...(style ? { style } : {}) });
const FORWARD = [fw(1, 1.5, "sprint"), fw(2, -1), fw(3, 1.5)];
async function open(page, path) { await page.goto(`${path}?asof=${ASOF}`); await expect(page.locator("html")).not.toHaveClass(/booting/); await expect(page.locator("html")).not.toHaveClass(/top-wait/); }
async function seed(page) {
  await open(page, "/settings");
  expect(await post(page, { findings: BACKTEST, source: "autopsy" })).toBe(200);
  expect(await post(page, { findings: FORWARD, source: "live" })).toBe(200);
}

test.describe("the trading style switch of the top bar", () => {
  test("All, Sprint, Session, Swing in the shared look: All first, the choice kept in this browser, one event a change", async ({ page }) => {
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    await open(page, "/backtest");
    await expect(page.locator("#styleSeg button")).toHaveText(["All", "Sprint", "Session", "Swing"]);
    await expect(pressed(page)).toHaveText(["All"]);
    await expect(page.locator("#styleSeg")).toBeVisible();
    await expect(page.locator("#styleSelect")).toBeHidden(); // the menu is the narrow window's
    // the look of every segment of the desk (.lab-seg): the Backtest list's own filter row beside it
    const look = (sel) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el), p = getComputedStyle(el.parentElement); return [c.fontSize, c.fontWeight, c.fontFamily, c.color, c.backgroundColor, c.borderRadius, c.paddingLeft, p.height, p.backgroundColor, p.borderRadius, p.padding]; });
    await page.evaluate(() => { document.getElementById("labFoundRow").hidden = false; });
    expect(await look('#styleSeg button[aria-pressed="true"]')).toEqual(await look('.lab-found-seg button[aria-pressed="true"]'));
    expect(await look('#styleSeg button[aria-pressed="false"]')).toEqual(await look('.lab-found-seg button[aria-pressed="false"]'));
    // one event on window a change, with the choice. The same choice again fires nothing
    await page.evaluate(() => { window.__styles = []; window.addEventListener("nexus:style", (e) => window.__styles.push(e.detail.style)); });
    await seg(page, "sprint").click();
    await expect(pressed(page)).toHaveText(["Sprint"]);
    await seg(page, "sprint").click();
    expect(await page.evaluate(() => window.__styles)).toEqual(["sprint"]);
    expect(await page.evaluate(() => [NexusStyle.get(), localStorage.getItem("nexusStyle")])).toEqual(["sprint", "sprint"]);
    // kept: the next load opens with Sprint pressed, and so does another page of the desk
    await page.reload();
    await expect(pressed(page)).toHaveText(["Sprint"]);
    await open(page, "/stats");
    await expect(pressed(page)).toHaveText(["Sprint"]);
    await seg(page, "").click();
    await expect(pressed(page)).toHaveText(["All"]);
    expect(await page.evaluate(() => localStorage.getItem("nexusStyle"))).toBe(null);
    // a saved value that names no style is All
    await page.evaluate(() => localStorage.setItem("nexusStyle", "made up"));
    await page.reload();
    await expect(pressed(page)).toHaveText(["All"]);
    expect(await page.evaluate(() => NexusStyle.get())).toBe("");
    // each button says what its style is (cockpit/styles/styles.json)
    await expect(seg(page, "sprint")).toHaveAttribute("data-tip", /^Sprint\. Minutes/);
    expect(errors).toEqual([]);
  });

  test("with the browser's storage blocked the switch still works, for as long as the page is open", async ({ page }) => {
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new Error("storage blocked"); } }); });
    await open(page, "/backtest");
    await expect(pressed(page)).toHaveText(["All"]);
    await seg(page, "swing").click();
    await expect(pressed(page)).toHaveText(["Swing"]);
    expect(await page.evaluate(() => NexusStyle.get())).toBe("swing");
    await page.reload();
    await expect(pressed(page)).toHaveText(["All"]); // nothing could be kept
    expect(errors).toEqual([]);
  });

  test("the account strip says the whole account whatever the style", async ({ page }) => {
    await seed(page);
    await open(page, "/forward");
    await expect(page.locator("#topAcct")).toBeVisible();
    const strip = () => page.locator("#topAcct").evaluate((el) => [el.textContent, el.dataset.tip]);
    const all = await strip();
    for (const k of ["sprint", "session", "swing"]) {
      await seg(page, k).click();
      await page.evaluate(() => document.dispatchEvent(new Event("nexus-fresh"))); // the strip asks the server again
      await page.waitForTimeout(400);
      expect(await strip(), k).toEqual(all);
    }
  });

  test("a saved style moves nothing while a page loads", async ({ page }) => {
    await seed(page);
    await page.evaluate(() => localStorage.setItem("nexusStyle", "session"));
    await page.addInitScript(() => { window.__shift = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shift += e.value; }).observe({ type: "layout-shift", buffered: true }); });
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      for (const p of ["/backtest", "/forward", "/stats", "/accounts", "/"]) {
        await page.goto(`${p}?asof=${ASOF}`);
        await expect(page.locator("html")).not.toHaveClass(/booting/);
        await page.waitForTimeout(1200);
        if (w >= 1024) await expect(pressed(page)).toHaveText(["Session"]); else await expect(page.locator("#styleSelect")).toHaveValue("session");
        expect(await page.evaluate(() => window.__shift), `${p} at ${w}px`).toBeLessThan(0.001);
      }
    }
  });

  for (const [w, h] of [[360, 740], [390, 844], [768, 1024], [1024, 768], [1280, 800], [1440, 900]]) test(`the switch fits at ${w}px: the bar is one row, nothing is cut or covered`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await seed(page); // an account in the strip, as on the trader's desk
    for (const p of ["/forward", "/backtest", "/stats", "/accounts", "/chart"]) {
      await open(page, p);
      const ctl = page.locator(w >= 1024 ? "#styleSeg" : "#styleSelect");
      await expect(ctl, p).toBeVisible();
      await expect(page.locator(w >= 1024 ? "#styleSelect" : "#styleSeg"), p).toBeHidden();
      expect(await hasHorizontalOverflow(page), `${p}: no sideways scroll`).toBe(false);
      const got = await page.evaluate((sel) => {
        const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width }; };
        const bar = box(document.querySelector(".topbar")), c = box(document.querySelector(sel)), brand = box(document.querySelector(".topbar .brand"));
        const right = [...document.querySelectorAll(".top-right > *")].filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== "hidden").map(box);
        const el = document.querySelector(sel), words = sel === "#styleSeg" ? [...el.querySelectorAll("button")].every((b) => b.scrollWidth <= b.clientWidth) : true;
        return { bar, c, brand, right, words, vw: innerWidth };
      }, w >= 1024 ? "#styleSeg" : "#styleSelect");
      expect(got.bar.b - got.bar.t, `${p}: one row`).toBeLessThanOrEqual(60);
      expect(got.c.l, `${p}: clear of the brand`).toBeGreaterThanOrEqual(got.brand.r);
      expect(got.c.r, `${p}: inside the window`).toBeLessThanOrEqual(got.vw);
      expect(got.c.t >= got.bar.t && got.c.b <= got.bar.b, `${p}: inside the bar`).toBe(true);
      for (const r of got.right) { expect(r.l, `${p}: the right side clear of the switch`).toBeGreaterThanOrEqual(got.c.r); expect(r.r, `${p}: the right side inside the window`).toBeLessThanOrEqual(got.vw + 0.5); }
      expect(got.words, `${p}: no word cut`).toBe(true);
    }
    // a longer word in the status takes its room from the menu, never from the screen
    if (w < 768) {
      await page.evaluate(() => { document.getElementById("liveStatus").textContent = "Catching up"; });
      const tight = await page.evaluate(() => { const box = (el) => el.getBoundingClientRect(), c = box(document.getElementById("styleSelect")); return { c: [c.left, c.right, c.width], right: [...document.querySelectorAll(".top-right > *")].filter((el) => el.getClientRects().length).map((el) => [box(el).left, box(el).right]), vw: innerWidth, over: document.documentElement.scrollWidth > innerWidth }; });
      expect(tight.over).toBe(false);
      expect(tight.c[2]).toBeGreaterThanOrEqual(44);
      for (const [l, r] of tight.right) { expect(l).toBeGreaterThanOrEqual(tight.c[1]); expect(r).toBeLessThanOrEqual(tight.vw + 0.5); }
    }
    // the narrow window's menu is the same switch
    if (w < 1024) {
      await page.selectOption("#styleSelect", "swing");
      expect(await page.evaluate(() => [NexusStyle.get(), document.querySelector('#styleSeg button[aria-pressed="true"]').dataset.style])).toEqual(["swing", "swing"]);
    }
  });
});

test.describe("the pages follow the switch", () => {
  test("Backtest: the switch is the page's style filter, each idea is named with its style", async ({ page }) => {
    await seed(page);
    await open(page, "/backtest");
    await expect(page.locator("#labCount")).toHaveText("7 trades");
    await expect(page.locator("#labStyle")).toHaveCount(0); // one state: the top bar's switch, no second filter on the page
    await page.locator(".lab-more summary").click();
    await expect.poll(() => page.locator("#labIdea option").allTextContents()).toEqual(["Every idea", "Idea 1, Session (3)", "Idea 2, Sprint (3)", "Idea 3, Swing (1)"]);
    await page.keyboard.press("Escape");
    await seg(page, "sprint").click();
    await expect(page.locator("#labCount")).toHaveText("3 trades");
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(3);
    await expect.poll(() => page.locator("#labIdea option").allTextContents()).toEqual(["Every idea", "Idea 2, Sprint (3)"]);
    await seg(page, "session").click();
    await expect(page.locator("#labCount")).toHaveText("3 trades"); // the one with no style and the one with an unknown style too
    await seg(page, "swing").click();
    await expect(page.locator("#labCount")).toHaveText("1 trade");
    // the choice is still on after a reload, and the page's own Clear leaves it alone (it is the desk's, not the list's)
    await page.reload();
    await expect(page.locator("#labCount")).toHaveText("1 trade");
    await page.locator(".lab-more summary").click();
    await page.locator("#labClear").click();
    await expect(page.locator("#labCount")).toHaveText("1 trade");
    await seg(page, "").click();
    await expect(page.locator("#labCount")).toHaveText("7 trades");
  });

  test("Forward: the list is the chosen style's, an empty one says which style it shows", async ({ page }) => {
    await seed(page);
    await open(page, "/forward");
    await expect(page.locator("#labCount")).toHaveText("3 trades");
    await seg(page, "sprint").click();
    await expect(page.locator("#labCount")).toHaveText("1 trade");
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(1);
    await seg(page, "session").click();
    await expect(page.locator("#labCount")).toHaveText("2 trades"); // a trade with no style is a Session trade
    await seg(page, "swing").click();
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(0);
    const empty = page.locator("#labDetail .lab-empty-state"); // in the trade's place from 1280, the list keeps the title
    await expect(empty.locator(".t")).toHaveText("No Swing trade here");
    await expect(empty.locator(".why")).toHaveText("The switch at the top shows Swing trades only.");
    await empty.locator("[data-lab-all-styles]").click();
    await expect(pressed(page)).toHaveText(["All"]);
    await expect(page.locator("#labCount")).toHaveText("3 trades");
    // the trader's own reviews are not the system's trades: the switch leaves them alone
    await seg(page, "swing").click();
    await page.locator("#railReviews").click();
    await expect(page.locator(".lab-empty-state [data-lab-all-styles]")).toHaveCount(0);
  });

  test("Statistics: one style's numbers alone, or all together with a small table by style", async ({ page }) => {
    await seed(page);
    await open(page, "/stats");
    await page.locator('.rp-src [data-src="backtest"]').click();
    await expect(page.locator("#rpN")).toHaveText(/^7 trades/);
    await expect(page.locator("#rpStyle")).toHaveCount(0);
    // all together: every style beside the others, in the file's order: trades, won, the R a trade, the total
    const rows = () => page.locator("#rpByStyle tbody tr").evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.replace(/ few$/, ""))));
    await expect(page.locator("#rpByStyle thead th")).toHaveText(["Style", "Trades", "Won", "Average", "Total"]);
    expect(await rows()).toEqual([["Sprint", "3", "0%", "-1R", "-3R"], ["Session", "3", "100%", "+1R", "+3R"], ["Swing", "1", "100%", "+1R", "+1R"]]);
    const tile = (label) => page.locator(".rp-tile", { has: page.locator(".rp-k", { hasText: label }) }).locator(".rp-v");
    await expect(tile("Total")).toHaveText("+1R");
    // one style: its trades only, said in words, and no table by style
    await seg(page, "sprint").click();
    await expect(page.locator("#rpN")).toHaveText(/^3 trades/);
    await expect(page.locator("#rpStyle")).toHaveText("Sprint trades only.");
    await expect(tile("Total")).toHaveText("-3R");
    await expect(tile("Won")).toHaveText("0%");
    await expect(page.locator("#rpByStyle")).toHaveCount(0);
    await seg(page, "session").click();
    await expect(page.locator("#rpN")).toHaveText(/^3 trades/);
    await expect(tile("Total")).toHaveText("+3R");
    // the forward test the same way: one Sprint trade, two Session ones
    await page.locator('.rp-src [data-src="forward"]').click();
    await expect(page.locator("#rpN")).toHaveText(/^2 trades/);
    await expect(tile("Total")).toHaveText("+0.5R");
    await seg(page, "swing").click();
    await expect(page.locator(".rp-empty")).toHaveText("No Swing trade here yet. The switch at the top shows Swing trades only.");
    // the families are the style's too
    await seg(page, "").click();
    await expect(page.locator(".rp-edge-t tbody tr")).toHaveCount(10);
    await seg(page, "sprint").click();
    await expect(page.locator(".rp-edge-t tbody th")).toHaveText(["Forward family 1", "Setup 3", "Setup 4", "Setup 5"], { ignoreCase: false, useInnerText: false });
  });

  // three accounts made up in the browser (nothing is written): Sprint traded in the running one and the passed one
  const ACCOUNTS = (() => {
    const t0 = ASOF - 20 * 24 * H;
    const tr = (k, coin, R, style) => ({ id: "x" + k, coin, tf: "5m", side: 1, family: "Made up family", orderAt: t0 + k * 30 * H, exitAt: R == null ? null : t0 + k * 30 * H + 3 * H, R, pnlPct: R, ...(style ? { style } : {}) });
    return {
      state: { targetPct: 10, floorPct: -6, today: { dayStart: ASOF - 5 * H, stopped: false, lostPct: 0, budgetPct: 1 } },
      accounts: [
        { n: 3, start: ASOF - 6 * 24 * H, end: null, result: null, equityPct: 2, peakPct: 3.1, lowPct: -1.2, trades: [tr(14, "BTC", 1.5, "sprint"), tr(15, "ETH", -1), tr(16, "SOL", 1.5, "swing")] },
        { n: 2, start: t0, end: ASOF - 6 * 24 * H, result: "passed", equityPct: 10.2, peakPct: 10.2, lowPct: -2.4, trades: [tr(1, "XRP", 1.5), tr(2, "ADA", -1, "sprint")] },
        { n: 1, start: t0 - 30 * 24 * H, end: t0, result: "failed", equityPct: -6.1, peakPct: 1.5, lowPct: -6.1, trades: [tr(-20, "LTC", -1)] },
      ],
    };
  })();
  for (const [w, h] of [[1440, 900], [390, 844]]) test(`Accounts at ${w}px: one style's trades alone, or every account with a small table by style`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.route(/\/api\/accounts$/, (r) => r.fulfill({ json: ACCOUNTS }));
    await open(page, "/accounts");
    const pick = (k) => (w >= 1024 ? seg(page, k).click() : page.selectOption("#styleSelect", k));
    await expect(page.locator("#accountsBody tr.ac-row")).toHaveCount(3);
    const cells = (sel) => page.locator(sel).evaluateAll((trs) => trs.map((tr) => [...tr.children].filter((c) => getComputedStyle(c).display !== "none").map((c) => c.textContent)));
    // all together: each style's trades, its R a trade and the accounts it traded in that passed or touched the floor
    // Style, Trades, Won, R a trade, Total, Accounts, Passed, Floor touched: a table, on a phone a card for each style
    const want = [["Sprint", "2", "50%", "+0.25R", "+0.50R", "2", "1", "0"], ["Session", "3", "33%", "-0.17R", "-0.50R", "3", "1", "1"], ["Swing", "1", "100%", "+1.50R", "+1.50R", "1", "0", "0"]];
    expect(await cells("#acByStyle tbody tr")).toEqual(want);
    // every number of the table whole on the screen, none cut by its card
    expect(await page.evaluate(() => { const card = document.getElementById("acByStyle").getBoundingClientRect(); return [...document.querySelectorAll("#acByStyle tbody :is(th, td)")].filter((c) => { const r = c.getBoundingClientRect(); return r.width < 1 || r.left < card.left || r.right > card.right + 0.5 || c.scrollWidth > c.clientWidth + 1; }).map((c) => c.textContent); })).toEqual([]);
    const trades = () => page.locator("#accountsBody tr.ac-row td[data-l='Trades']").allTextContents();
    expect(await trades()).toEqual(["3", "2", "1"]);
    await expect(page.locator("#accountsBody tr.ac-trade")).toHaveCount(3); // the running account is open
    await expect(page.locator("#acStyle")).toHaveCount(0);
    const account = () => page.locator("#accountsBody .rp-tile").first().locator(".rp-v").textContent();
    const whole = await account();
    // Sprint alone: its trades in each account, its own line, the account's balance as it is
    await pick("sprint");
    await expect(page.locator("#acStyle")).toHaveText("Sprint trades only. The balance, the target and the floor are the whole account's.");
    expect(await trades()).toEqual(["1", "1", "0"]);
    await expect(page.locator("#accountsBody tr.ac-trade")).toHaveCount(1);
    await expect(page.locator("#accountsBody tr.ac-trade")).toContainText("BTC");
    expect(await cells("#acByStyle tbody tr")).toEqual([want[0]]);
    await expect(page.locator("#accountsBody .rp-tile .rp-k").last()).toHaveText("Sprint trades");
    await expect(page.locator("#accountsBody .rp-tile .rp-v").last()).toHaveText("1");
    expect(await account()).toBe(whole);
    // an account the style never traded in says so when opened
    await page.locator('#accountsBody tr.ac-row[data-acc="1"]').click();
    await expect(page.locator("#accountsBody tr.ac-none")).toHaveText("No Sprint trade in this account.");
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await pick("");
    expect(await trades()).toEqual(["3", "2", "1"]);
  });
});

test("Help has one part for the trading styles, each from its profile", async ({ page }) => {
  await open(page, "/help/trading-styles");
  await expect(page.locator('#helpNav a[data-help-part="styles"]')).toHaveText("Trading styles");
  await expect(page.locator("#helpStyles h3")).toHaveText(["Sprint", "Session", "Swing"]);
  await expect(page.locator("#helpStyles ul").nth(0)).toContainText("No forming time");
  await expect(page.locator("#helpStyles ul").nth(1)).toContainText("15 minutes or more before its order");
  await expect(page.locator("#helpStyles ul").nth(2)).toContainText("One still open after 4 weeks is read apart");
  expect(await hasHorizontalOverflow(page)).toBe(false);
});

test("Backtest says the bar of the chosen style at the top of its list, and nothing for All", async ({ page }) => {
  await seed(page);
  await open(page, "/backtest");
  await expect(page.locator("#labCount")).not.toBeEmpty();
  await expect(page.locator("#labStyleBar")).toBeHidden();
  await seg(page, "session").click();
  await expect(page.locator("#labStyleBar")).toHaveText("The Session bar: seen forming 15 minutes or more before the order, at most 15 percent of trades closed within 15 minutes, 100 trades a year or more.");
  await seg(page, "sprint").click();
  await expect(page.locator("#labStyleBar")).toContainText("The Sprint bar: no forming time");
  await seg(page, "").click();
  await expect(page.locator("#labStyleBar")).toBeHidden();
  // a saved style shows its bar when the page opens
  await seg(page, "swing").click();
  await page.reload();
  await expect(page.locator("#labStyleBar")).toContainText("The Swing bar");
  expect(await hasHorizontalOverflow(page)).toBe(false);
});
