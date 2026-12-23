// The desk of Live (home), Forward, Backtest, Reviews, Chart, Statistics, Settings and How it works. Every page, every
// link and every address. This file: what every page shares. The rail, the top bar and its chip, the notifications, the
// dialogs and sheets on every device, the keyboard, and the audits that walk every page.
const { test, expect, ASOF, SYS, sysUrl } = require("./fixtures");
const { live, SEED, seed, home, path, current, IMPROVE_FULL } = require("./desk-helpers");
const spacingAudit = require("./spacing-audit");
const lineAudit = require("./line-audit"); // every line single
const iconAudit = require("./icon-audit"); // every icon on its text's middle line

test.describe("the desk", () => {
  test("every rail item lights its area and writes its address", async ({ page }) => {
    await home(page);
    for (const [id, word, want] of [["railForward", "Forward", /^\/forward/], ["railBacktest", "Backtest", /^\/backtest/], ["railReviews", "Reviews", /^\/(reviews|trade)/], ["railChart", "Chart", /^\/chart$/], ["railStatistics", "Statistics", /^\/statistics$/], ["railLive", "Live", /^\/live$/]]) {
      await page.locator("#" + id).click();
      await expect(current(page)).toHaveAccessibleName(word); // a phone's shorter word is in the link, hidden. 2026-11-08: the icon rail shows no word, the link keeps its name
      await expect.poll(() => path(page)).toMatch(want);
    }
  });

  test("the top bar stays put while the page scrolls, its logo over the rail's icons", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 500 });
    await home(page); await seed(page);
    await page.goto(`${SYS}/statistics?asof=${ASOF}`);
    await expect(page.locator("#rpN")).not.toHaveText("Reading the trades");
    await page.evaluate(() => window.scrollTo(0, 400));
    expect(await page.evaluate(() => Math.round(document.querySelector(".topbar").getBoundingClientRect().top))).toBe(0);
    const mid = (sel) => page.locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(); return Math.round(r.left + r.width / 2); });
    expect(Math.abs((await mid(".brand svg")) - (await mid("#railLive svg")))).toBeLessThanOrEqual(1);
  });

  test("the notification centre: filters, unread, mark all read, remove one, clear all, each row links to its trade", async ({ page }) => {
    await home(page);
    await page.evaluate(() => { localStorage.removeItem("nexusInbox"); });
    await home(page);
    await page.evaluate(() => { NexusAlerts.pushInbox("won", "ALGO short won +1.50R", "/forward/trade/x", "After London: London high or low reversal"); NexusAlerts.pushInbox("active", "ALGO short in trade", "/live/trade/y", "After London: London high or low reversal"); NexusAlerts.pushInbox("alert", "BTC reached 80000", "/chart#coin=BTC", "Asia high"); });
    await expect(page.locator("#alertsBtn .badge")).toHaveText("3");
    await page.locator("#alertsBtn").click();
    await expect(page.locator("#alertsBtn .badge")).toHaveText(""); // opening clears the bell's count
    await expect(page.locator("#inboxN")).toHaveText("3 unread");
    await expect(page.locator(".inbox-day")).toHaveText(["Today"]);
    await page.locator('[data-inbox-filter="trade"]').click();
    await expect(page.locator(".inbox-list li")).toHaveCount(1);
    await page.locator('[data-inbox-filter="alert"]').click();
    await expect(page.locator(".inbox-list li")).toHaveText([/BTC reached 80000/]);
    await page.locator('[data-inbox-filter=""]').click();
    await page.locator(".inbox-list li").first().hover();
    await page.locator(".inbox-list li").first().locator("[data-inbox-drop]").click();
    await expect(page.locator(".inbox-list li")).toHaveCount(2);
    await page.locator("#inboxRead").click();
    await expect(page.locator("#inboxN")).toHaveText("");
    await expect(page.locator(".inbox-list li.unread")).toHaveCount(0);
    await expect(page.locator("#inboxRead")).toBeDisabled();
    await page.locator(".inbox-list li a", { hasText: "ALGO short in trade" }).click();
    await expect.poll(() => path(page)).toBe("/live/trade/y");
    await expect(page.locator("#inboxDlg")).toBeHidden();
    await page.locator("#alertsBtn").click();
    await page.locator("#inboxClear").click();
    await expect(page.locator("#inboxList .empty-state-title")).toHaveText("No notifications");
  });

  for (const width of [390, 900, 1440]) {
    test(`every page at ${width}px: no script error, nothing scrolls sideways`, async ({ page }) => {
      // a narrow window once stopped the Chart's setup (a panel opened before its state existed)
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e.message || e)));
      await page.setViewportSize({ width, height: 860 });
      await home(page); await seed(page);
      for (const p of ["/", "/forward", "/backtest", "/reviews", "/chart", "/statistics", "/improve", "/settings"]) {
        await page.goto(sysUrl(p) + `?asof=${ASOF}`);
        await page.waitForTimeout(1200);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), p).toBeLessThanOrEqual(0);
      }
      expect(errors).toEqual([]);
    });
  }

  test("a catch up says how far the candles are on the status chip, and nothing else spins", async ({ page }) => {
    // the trader: "I just want one indication of it": the status chip says it, with how far the candles reach; no spinner
    await home(page);
    const pnow = await page.evaluate(() => Date.now()); // the page's own clock (the tests fix it at their moment)
    const live = { detector: true, catchingUp: true, lastRunAt: pnow - 60000, coveredUntil: pnow - 3 * 3600000 };
    await page.route(/\/api\/live\/status/, (r) => r.fulfill({ json: live }));
    await home(page);
    await expect(page.locator("#liveChip")).toContainText("Catching up");
    await expect(page.locator("#liveChip")).toHaveAttribute("data-tip", /they reach \d\d:\d\d Berlin/);
    await expect(page.locator("#activity")).not.toContainText("Catching up");
  });

  test("the top bar's chip always says whether the system works: Live, catching up, an error, late, the server gone", async ({ page }) => {
    // the trader: "an indication that the live detection is actually working ... if there's a warning or an error, I would know"
    let st = null, down = false;
    await page.route(/\/api\/live\/status/, async (route) => { if (down) return route.abort(); const now = await page.evaluate(() => Date.now()); await route.fulfill({ json: { detector: true, catchingUp: false, behind: false, lastError: null, lastRunAt: now - 60000, ...(st || {}) } }); });
    await home(page);
    const chip = page.locator("#liveChip"), say = page.locator("#liveStatus"), dot = page.locator("#liveDot");
    const again = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(chip).toBeVisible(); // no price on screen, and still there
    await expect(say).toHaveText("Live"); await expect(dot).toHaveClass(/\bon\b/);
    await expect(chip).toHaveAttribute("data-tip", /The last check was at \d\d:\d\d Berlin/);
    st = { catchingUp: true }; await again();
    await expect(say).toHaveText("Catching up"); await expect(dot).toHaveClass(/\bbusy\b/);
    st = { lastError: "the candles could not be read" }; await again();
    await expect(say).toHaveText("Detection error"); await expect(dot).toHaveClass(/\bwarn\b/);
    await expect(chip).toHaveAttribute("data-tip", /the candles could not be read/);
    const now = await page.evaluate(() => Date.now());
    st = { lastRunAt: now - 20 * 60000 }; await again();
    await expect(say).toHaveText("Detection late"); await expect(dot).toHaveClass(/\bwarn\b/);
    down = true; await again();
    await expect(say).toHaveText("Server not reachable"); await expect(dot).toHaveClass(/\bwarn\b/);
    down = false;
    st = null; await again();
    await expect(say).toHaveText("Live");
  });

  test("the logo goes home, to the Simulator, from any page", async ({ page }) => {
    await page.goto(`${SYS}/statistics?asof=${ASOF}`);
    await page.locator("a.brand").click();
    await expect.poll(() => path(page)).toBe("/");
    await expect(page.locator("#simulatorTab")).toBeVisible();
  });

  test("no sticky row leaves a gap a scrolled row shows through, on any page", async ({ page }) => {
    // a sticky row sticks to its scroll box's inner edge; a box with top padding showed rows above the stuck row
    await home(page); await seed(page);
    for (const p of ["/", "/forward", "/backtest", "/reviews", "/statistics", "/improve", "/chart", "/settings"]) {
      await page.goto(sysUrl(p) + `?asof=${ASOF}`);
      await page.waitForTimeout(1200);
      const bad = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll("body *")) {
          const c = getComputedStyle(el); if (c.position !== "sticky") continue;
          let sc = el.parentElement;
          while (sc && sc !== document.body && !["auto", "scroll", "hidden"].includes(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
          if (sc && sc !== document.body && parseFloat(getComputedStyle(sc).paddingTop) > 0 && parseFloat(c.top) >= 0) out.push(`${el.className} in ${sc.id || sc.className}`);
        }
        return [...new Set(out)];
      });
      expect(bad, p).toEqual([]);
    }
  });

  for (const w of [1440, 1024]) {
    test(`the pages and dialogs breathe at ${w}px: nothing closer than 6px, no text under 11px, nothing cut off`, async ({ page }) => {
      // the trader: "no truncated text, no text wrapped in a weird way, a beautiful layout ... in all dialogues, in all pages"
      test.setTimeout(120000);
      const found = {};
      const run = async (label, sel) => { const r = await page.evaluate(`(${spacingAudit.toString()})(${JSON.stringify(sel)}, 6, 11, ".sr, .cv-now-open")`); const all = [...r.near, ...r.small.map((x) => "small " + x), ...r.cut.map((x) => "cut " + x)]; if (all.length) found[label] = [...new Set(all)]; };
      await page.setViewportSize({ width: w, height: 900 });
      await home(page); await seed(page);
      await page.goto(`${SYS}/live?asof=${ASOF}`); await page.waitForTimeout(1500); await run("live", "#liveTab");
      await page.goto(`${SYS}/statistics?asof=${ASOF}`); await page.waitForTimeout(1500); await run("statistics", "#statisticsBody");
      // the Improve page in its fullest state, How it works' second tab and Today's log
      await page.route(/\/api\/setups\/records$/, (r) => r.fulfill({ json: IMPROVE_FULL }));
      await page.goto(`${SYS}/improve?asof=${ASOF}`); await page.waitForTimeout(1200); await run("improve", "#improveBody");
      await page.unroute(/\/api\/setups\/records$/);
      await page.goto(`${SYS}/live?asof=${ASOF}`); await page.waitForTimeout(1200);
      await page.goto(`/help/what-to-do?asof=${ASOF}`); await page.waitForTimeout(600); await run("help, what to do", "#helpPage");
      await page.goto(`${SYS}/live?asof=${ASOF}`); await page.waitForTimeout(1200);
      await page.locator("#dayLogBtn").click(); await page.waitForTimeout(800); await run("today's log", "#dayLog");
      await page.keyboard.press("Escape");
      await page.goto(`/settings?asof=${ASOF}`); await page.waitForTimeout(1200); await run("settings", "#settingsTab");
      await page.goto(`${SYS}/forward?asof=${ASOF}`); await page.waitForTimeout(2000); await run("forward list", ".review-side");
      await page.goto(`/chart?asof=${ASOF}`); await page.waitForTimeout(2000);
      await page.locator('#cvRail [data-panel="now"]').click(); await page.waitForTimeout(800); await run("chart, live trades", "#cvSide");
      await page.locator('#cvRail [data-panel="alerts"]').click(); await page.waitForTimeout(400); await run("chart, alerts", "#cvSide");
      await run("chart bar", ".cv-bar");
      await page.locator("#alertsBtn").click(); await page.waitForTimeout(400); await run("notifications", "#inboxDlg"); await page.keyboard.press("Escape");
      await page.locator("#cvAlert").click(); await page.waitForTimeout(400); await run("the alert dialog", "#alertsDlg"); await page.keyboard.press("Escape");
      expect(found).toEqual({});
    });
  }

  test("an info tip stays a second after the icon and while the pointer is on it; Live's records carry their own icons", async ({ page }) => {
    await home(page); await seed(page);
    await page.goto(`${SYS}/statistics?asof=${ASOF}`);
    await page.locator('.rp-src [data-src="backtest"]').click();
    const icon = page.locator(".rp-tile .info-i").first();
    await icon.hover();
    await expect(page.locator("#tipLayer")).toBeVisible();
    const tip = await page.locator("#tipLayer").boundingBox(), ib = await icon.boundingBox();
    // off the icon, across the gap, onto the tip: it stays
    await page.mouse.move(ib.x + ib.width / 2, ib.y + ib.height + 3);
    await page.waitForTimeout(500);
    await expect(page.locator("#tipLayer")).toBeVisible();
    await page.mouse.move(tip.x + tip.width / 2, tip.y + tip.height / 2, { steps: 4 });
    await page.waitForTimeout(1500);
    await expect(page.locator("#tipLayer")).toBeVisible(); // read in peace
    await page.mouse.move(5, 5);
    await expect(page.locator("#tipLayer")).toBeHidden();
    // Live: no info icon in a family row, Backtest and Forward with the rail's icons
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    const meta = page.locator("#dayTable tr.grp .grp-meta").first();
    await expect(meta.locator(".info-i")).toHaveCount(0);
    await expect(meta.locator('.day-rec use[href="#i-backtest"]')).toHaveCount(1);
    await expect(meta.locator('.day-rec use[href="#i-pulse"]')).toHaveCount(1);
  });

  test("every clickable thing on every page shows the hand: buttons, links, tabs, switches and their labels, folds, clickable rows", async ({ page }) => {
    // the trader, 2026-10-24: "Coins watched don't have cursors pointer, make sure we don't have any problems with any clickable
    // elements with the hover and click behaviours ... in the full application"
    await page.setViewportSize({ width: 1440, height: 900 });
    await home(page); await seed(page);
    const SEL = 'button:not([disabled]):not(.info-i), a[href], [role="button"], [role="tab"], [role="menuitem"], [role="option"], summary, select:not([disabled]), input[type="checkbox"]:not([disabled]), input[type="radio"]:not([disabled]), label:has(> input[type="checkbox"]), label:has(> input[type="radio"]), tr[data-href], tr[data-id], [data-backtest-id]';
    const bad = [];
    for (const p of ["/", "/forward", "/backtest", "/backtest/setups", "/reviews", "/chart", "/statistics", "/accounts", "/settings", "/improve"]) {
      await page.goto(`${sysUrl(p)}?asof=${ASOF}`); await page.waitForTimeout(900);
      bad.push(...(await page.evaluate((SEL) => [...document.querySelectorAll(SEL)].filter((el) => { const q = el.getBoundingClientRect(); return q.width > 0 && q.height > 0 && getComputedStyle(el).cursor !== "pointer"; }).map((el) => `${el.tagName} ${el.id || el.className} ${getComputedStyle(el).cursor}`), SEL)).map((x) => `${p}: ${x}`));
    }
    expect(bad).toEqual([]);
    // the coin chips: the hand anywhere on the chip, and a click there checks it
    await page.goto(`/settings?asof=${ASOF}`);
    const chip = page.locator("#stCoins .set-chip").first();
    await expect(chip).toBeVisible(); // drawn once Settings has its answers: later on a slow machine (CI, 10 December 2026)
    // the Alerts card grew (the near warning, the alert hours) and put the chips below the fold at 900 px:
    // elementFromPoint only sees the viewport, so the chip is brought into it first
    await chip.scrollIntoViewIfNeeded();
    const box = await chip.boundingBox();
    const hit = await page.evaluate(({ x, y }) => { const el = document.elementFromPoint(x, y), c = document.querySelector("#stCoins .set-chip"); return { inChip: !!el && c.contains(el), cursor: el ? getComputedStyle(el).cursor : null }; }, { x: box.x + box.width - 6, y: box.y + box.height / 2 });
    expect(hit).toEqual({ inChip: true, cursor: "pointer" });
    const input = chip.locator("input");
    const was = await input.isChecked();
    await page.mouse.click(box.x + box.width - 6, box.y + box.height / 2);
    await expect(input).toBeChecked({ checked: !was });
  });

  test("every line is single: no two borders on top of each other on any page, dialog or scrolled list, at three widths", async ({ page }) => {
    test.setTimeout(150000); // every page at three widths
    // the trader, 2026-10-19: "make sure there's no double border ... everything has one line of border, top, left, right,
    // bottom, everywhere" (the section rows and the family rows each drew a line on the same pixel)
    await home(page); await seed(page);
    const run = (sel) => page.evaluate(`(${lineAudit.toString()})(${JSON.stringify(sel)})`);
    const bad = {};
    for (const w of [1440, 1024, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      for (const [url, sel] of [["/", "#liveTab"], ["/forward", "#reviewsTab"], ["/backtest", "#reviewsTab"], ["/reviews", "#reviewsTab"], ["/statistics", "#statisticsTab"], ["/improve", "#improveTab"], ["/settings", "#settingsTab"], ["/settings/data", "#settingsTab"], ["/chart", "#chartTab"]]) {
        await page.goto(`${sysUrl(url)}?asof=${ASOF}`); await page.waitForTimeout(700);
        const got = await run(sel); if (got.length) bad[`${url} at ${w}`] = got;
        // scrolled: the sticky rows stacked on each other
        await page.evaluate(() => { for (const el of document.querySelectorAll("#liveTab .tbl-wrap, #reviewItems")) el.scrollTop = 400; });
        await page.waitForTimeout(150);
        const sc = await run(sel); if (sc.length) bad[`${url} scrolled at ${w}`] = sc;
      }
      await page.goto(`${SYS}/live?asof=${ASOF}`);
      for (const [open, sel] of [["#alertsBtn", "#inboxDlg"], ["#shortcutsBtn", "#shortcutsDialog"]]) {
        if (!(await page.locator(open).isVisible())) continue; // a phone has no keyboard shortcuts button
        await page.locator(open).click(); await page.waitForTimeout(300);
        const got = await run(sel); if (got.length) bad[`${sel} at ${w}`] = got;
        await page.keyboard.press("Escape");
      }
    }
    expect(bad).toEqual({});
  });

  test("no page scrolls behind its own scrolling area on a short window (a hidden label stretched Live's page)", async ({ page }) => {
    // the trader, 2026-10-24: "there's an extra scrolling behavior in the page for some reason"
    await home(page); await seed(page);
    for (const [w, h] of [[1280, 720], [1024, 768], [1366, 768], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      for (const p of ["/", "/forward", "/backtest", "/reviews", "/accounts"]) {
        await page.goto(`${sysUrl(p)}?asof=${ASOF}`); await page.waitForTimeout(800);
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), `${p} at ${w}x${h}`).toBeLessThanOrEqual(p === "/accounts" ? 99999 : 0);
      }
    }
  });

  for (const width of [1440, 390]) test(`every icon sits on the middle line of the text beside it, on every page and dialog, at ${width}px`, async ({ page }) => {
    // the trader, 2026-10-24: "make sure the icons are perfectly well aligned center with text next to it handle every icon separately"
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 900 });
    await home(page); await seed(page);
    const off = {};
    const run = async (label) => { await page.waitForTimeout(900); for (const x of await page.evaluate(`(${iconAudit.toString()})()`)) off[`${label}: ${x.where} ${x.icon}`] = `${x.off}px beside "${x.text}"`; };
    for (const p of ["/", "/forward", "/backtest", "/reviews", "/statistics", "/improve", "/accounts", "/settings", "/settings/data", "/chart", "/help", "/help/what-to-do"]) { await page.goto(`${sysUrl(p)}?asof=${ASOF}`); await run(p); }
    await page.goto(`${SYS}/live/trade/${encodeURIComponent(SEED.open.id)}?asof=${ASOF}`); await run("a live trade");
    await page.goto(`${SYS}/forward/trade/${encodeURIComponent(SEED.won.id)}?asof=${ASOF}`); await run("a closed trade");
    await page.goto(`${SYS}/live?asof=${ASOF}`); await page.waitForTimeout(800); await page.locator("#dayLogBtn").click(); await run("the log"); await page.keyboard.press("Escape");
    await page.locator("#alertsBtn").click(); await run("the bell"); await page.keyboard.press("Escape");
    if (width < 768) await page.locator("#railMore").click(); // 2026-11-08: on a phone Help is in the sheet More opens
    await page.locator("#helpBtn").click(); await run("help");
    expect(off).toEqual({});
  });

  for (const width of [390, 360]) test(`on a phone the rail's words never run into each other, at ${width}px`, async ({ page }) => {
    // the trader, 2026-10-24: "responsive layout is terrible and broken and sidebar is so terrible": Accounts ran into Forward
    await page.setViewportSize({ width, height: 844 });
    await home(page);
    const boxes = await page.evaluate(() => [...document.querySelectorAll("#rail .rail-btn")].filter((e) => e.getClientRects().length).map((e) => {
      const s = [...e.querySelectorAll("span")].find((x) => x.getClientRects().length && getComputedStyle(x).display !== "none");
      const range = document.createRange(); range.selectNodeContents(s); const r = range.getBoundingClientRect();
      return { w: s.textContent.trim(), l: r.left, r: r.right };
    }));
    boxes.sort((a, b) => a.l - b.l);
    // 2026-11-08, the trader: a bottom bar with the main areas and More, the other areas in the sheet More opens. 2026-11-21
    // (docs/simulator.md): on a system's page the Simulator, then the system's Live, Reviews and Backtest
    expect(boxes.map((b) => b.w)).toEqual(["Simulator", "Live", "Reviews", "Backtest", "More"]);
    const hits = boxes.slice(1).map((b, i) => (b.l < boxes[i].r + 2 ? `${boxes[i].w} runs into ${b.w}` : null)).filter(Boolean);
    expect(hits).toEqual([]);
    expect(boxes[boxes.length - 1].r).toBeLessThanOrEqual(width);
    for (const id of ["#railSimulator", "#railLive", "#railReviews", "#railBacktest", "#railMore"]) expect((await page.locator(id).boundingBox()).height, `${id} is a thumb target`).toBeGreaterThanOrEqual(44);
    await page.locator("#railMore").click();
    await expect(page.locator("#railMore")).toHaveAttribute("aria-expanded", "true");
    for (const id of ["#railChart", "#railForward", "#railAccounts", "#railStatistics", "#railImprove", "#helpBtn", "#settingsBtn"]) await expect(page.locator(id)).toBeVisible();
    // 2026-11-20, a fresh review: a seventh area pushed Settings into a row under the bar. Every area of the sheet sits above the bar.
    const barTop = (await page.locator("#railLive").boundingBox()).y;
    for (const id of ["#railChart", "#railForward", "#railAccounts", "#railStatistics", "#railImprove", "#helpBtn", "#settingsBtn"]) { const b = await page.locator(id).boundingBox(); expect(b.y + b.height, `${id} above the bar`).toBeLessThanOrEqual(barTop + 0.5); }
    expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.locator("#railStatistics").click();
    await expect.poll(() => path(page)).toBe("/statistics");
    await expect(page.locator("#railMore")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#railStatistics")).toBeHidden();
  });

  // 2026-11-18, the trader: "the side bar ... it's flaky the way it is, either have it always fully opened, or collapsed, and have it
  // collapsed by default it only shows icons". Two states only from 768px wide, his click switches them, no page or width does.
  // These tests replace the one of 2026-11-08 that held the rail folding by itself below 1280px and on the big chart pages.
  const railW = (page) => page.locator("#rail").evaluate((r) => Math.round(r.getBoundingClientRect().width));
  const railPages = ["/", "/chart", "/reviews", "/backtest", "/forward", "/statistics", "/accounts", "/improve"];
  const railWidths = [800, 1024, 1279, 1280, 1440, 1679, 1680, 1920];

  test("the rail is its icons only by default, each with its tip and its name, on every page", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 900 });
    for (const p of railPages) {
      await page.goto(`${sysUrl(p)}?asof=${ASOF}`);
      expect(await railW(page), p).toBeLessThan(80);
      await expect(page.locator("#railFold"), p).toBeVisible();
      await expect(page.locator("#railFold"), p).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#railFold"), p).toHaveAccessibleName("Show the names");
    }
    for (const [id, word] of [["railLive", "Live"], ["railChart", "Chart"], ["railReviews", "Reviews"], ["railBacktest", "Backtest"], ["railForward", "Forward"], ["railAccounts", "Accounts"], ["railStatistics", "Statistics"], ["railImprove", "Improve"], ["helpBtn", "Help"], ["settingsBtn", "Settings"]]) {
      await expect(page.locator("#" + id)).toHaveAttribute("data-tip", word);
      await expect(page.locator("#" + id)).toHaveAccessibleName(word);
      await expect(page.locator(`#${id} > span`).first()).toBeHidden(); // the icon only
    }
    const mid = (sel) => page.locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(); return Math.round(r.left + r.width / 2); });
    expect(Math.abs((await mid(".brand svg")) - (await mid("#railLive svg")))).toBeLessThanOrEqual(1); // the logo over the icons
  });

  test("the rail keeps its state at every desktop and tablet width, and no width folds or opens it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/chart?asof=${ASOF}`);
    for (const w of railWidths) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect(await railW(page), `collapsed at ${w}`).toBeLessThan(80);
      await expect(page.locator("#railFold"), `${w}`).toBeVisible(); // the fold button at every width
    }
    // a phone keeps its bar with its words in the default state too (the icons class is set, phones ignore it)
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(page.locator("#railSimulator > span")).toBeVisible(); // the Chart in a new tab: no system's rail, the Simulator always
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("#railFold").click();
    for (const w of railWidths) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect(await railW(page), `open at ${w}`).toBeGreaterThanOrEqual(200);
    }
    // a phone keeps its own bar at the bottom with its words, whatever the state
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(page.locator("#railSimulator")).toHaveText("Simulator");
    await expect(page.locator("#railSimulator > span")).toBeVisible(); // the Chart in a new tab: no system's rail, the Simulator always
    await expect(page.locator("#railLive")).not.toHaveAttribute("data-tip", /./);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(() => railW(page)).toBeGreaterThanOrEqual(200);
  });

  test("the rail opens with names in its groups on the trader's click, and stays open on every page and after a reload", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await home(page);
    await page.locator("#railFold").click();
    await expect(page.locator("#railFold")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#railFold")).toHaveAccessibleName("Show icons only");
    expect(await railW(page)).toBeGreaterThanOrEqual(200);
    await expect(page.locator("#rail .rail-h")).toHaveText(["Learn", "Trade", "Test", "Results"]); // on a system's page: the Simulator and the Chart, then the system's own
    const row = await page.locator("#railLive").evaluate((a) => { const i = a.querySelector("svg").getBoundingClientRect(), w = a.querySelector("span").getBoundingClientRect(); return { side: w.left > i.right, mid: Math.abs((i.top + i.bottom) / 2 - (w.top + w.bottom) / 2) }; });
    expect(row.side).toBe(true); // the word beside its icon, not under it
    expect(row.mid).toBeLessThanOrEqual(1.5);
    await expect(page.locator("#railLive")).not.toHaveAttribute("data-tip", /./);
    expect(await page.evaluate(() => localStorage.getItem("nexusRail"))).toBe("full");
    // the rail's own links and the addresses: open on every page
    for (const id of ["railReviews", "railBacktest", "railForward", "railStatistics", "railAccounts", "railImprove", "railLive", "railChart"]) { // the Chart last: it leaves the system
      await page.locator("#" + id).click();
      expect(await railW(page), id).toBeGreaterThanOrEqual(200);
    }
    for (const p of railPages) {
      await page.goto(`${sysUrl(p)}?asof=${ASOF}`);
      expect(await railW(page), p).toBeGreaterThanOrEqual(200);
      await expect(page.locator("#railFold"), p).toHaveAttribute("aria-pressed", "false");
    }
    // folded again: icons only, remembered across a reload and on every page
    await page.locator("#railFold").click();
    expect(await railW(page)).toBeLessThan(80);
    expect(await page.locator("#main").evaluate((m) => m.getBoundingClientRect().left)).toBeLessThan(80); // the page takes the room
    await page.reload();
    expect(await railW(page)).toBeLessThan(80);
    await page.goto(`/chart?asof=${ASOF}`);
    expect(await railW(page)).toBeLessThan(80);
    expect(await page.evaluate(() => localStorage.getItem("nexusRail"))).toBe("mini");
  });

  test("the rail: a choice stored before the two states keeps its meaning, any other value is the default", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => { if (!sessionStorage.getItem("railSeeded")) { sessionStorage.setItem("railSeeded", "1"); localStorage.setItem("nexusRail", "full"); } });
    await page.goto(`/chart?asof=${ASOF}`); // "full" was the trader asking for the names: the rail opens with them
    expect(await railW(page)).toBeGreaterThanOrEqual(200);
    await page.evaluate(() => localStorage.setItem("nexusRail", "mini"));
    await page.reload();
    expect(await railW(page)).toBeLessThan(80);
    await page.evaluate(() => localStorage.setItem("nexusRail", "something else"));
    await page.reload();
    expect(await railW(page)).toBeLessThan(80); // anything else is the default
  });
});

// device round 5: the dialogs and sheets, the top bar, Settings, the keyboard
test.describe("round 5: dialogs, the top bar and Settings on every device", () => {
  // what opens each dialog of the round, from Live. Nothing is saved
  const OPEN = [
    ["#inboxDlg", "/", (page) => page.locator("#alertsBtn").click()],
    ["#alertsDlg", "/", async (page) => { await page.locator("#alertsBtn").click(); await page.locator("#inboxAlerts").click(); }],
    ["#reviewConfirm", "/", (page) => page.evaluate(() => { NexusConfirm("Delete this trade?", "It leaves the list.", "Delete"); })],
    ["#shortcutsDialog", "/", (page) => page.evaluate(() => document.getElementById("shortcutsBtn").click())],
  ];
  // the controls a finger presses that are smaller than 44px (hidden ones and the file field left out)
  const small = (page, sel) => page.locator(sel).evaluate((d) => [...d.querySelectorAll("button, a[href], select, input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio])")]
    .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && !e.closest(".sr"))
    .map((e) => ({ e, r: e.getBoundingClientRect() })).filter(({ e, r }) => r.height < 43.5 || (e.matches(".icon-btn") && r.width < 43.5))
    .map(({ e, r }) => `${e.id || e.textContent.trim().slice(0, 16)} ${Math.round(r.width)}x${Math.round(r.height)}`));

  for (const [sel, url, open] of OPEN) test(`a phone: ${sel} is a sheet from the bottom edge, as wide as the screen, 44px controls, Escape closes it`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${sysUrl(url)}?asof=${ASOF}`);
    await expect(page.locator("h1")).toBeVisible();
    await open(page);
    const dlg = page.locator(sel);
    await expect(dlg).toBeVisible();
    await page.waitForTimeout(250); // the sheet's short slide in
    const r = await dlg.evaluate((d) => d.getBoundingClientRect().toJSON());
    expect(Math.round(r.left)).toBe(0);
    expect(Math.round(r.width)).toBe(390);
    expect(Math.round(r.bottom)).toBe(844);
    expect(r.top).toBeGreaterThanOrEqual(0);
    expect(await small(page, sel)).toEqual([]);
    // the buttons that end it are on screen without scrolling the sheet
    const ends = await dlg.evaluate((d) => [...d.querySelectorAll(".review-dlg-btns .btn, .dlg-foot .btn")].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect().bottom));
    for (const b of ends) expect(b).toBeLessThanOrEqual(844);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();
  });

  test("a phone: the notifications open with the title focused, no button shows a ring until Tab", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await home(page);
    await page.locator("#alertsBtn").click();
    await expect(page.locator("#inboxTitle")).toBeFocused();
    expect(await page.evaluate(() => document.querySelectorAll("#inboxDlg button:focus-visible").length)).toBe(0);
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement.id)).toBe("inboxMute");
    expect(await page.evaluate(() => document.activeElement.matches(":focus-visible") && getComputedStyle(document.activeElement).outlineStyle !== "none")).toBe(true);
    // Tab stays inside the sheet
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press(i % 3 ? "Tab" : "Shift+Tab");
      expect(await page.evaluate(() => !!document.activeElement.closest("#inboxDlg"))).toBe(true);
    }
  });

  for (const [w, h] of [[768, 1024], [1024, 768], [1440, 900]]) test(`at ${w}px a dialog stays centred and as wide as its content asks`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const [sel, url, open, max] of [[...OPEN[0], 480], [...OPEN[3], 560], [...OPEN[2], 440]]) {
      await page.goto(`${sysUrl(url)}?asof=${ASOF}`);
      await expect(page.locator("h1")).toBeVisible();
      await open(page);
      await expect(page.locator(sel)).toBeVisible();
      const r = await page.locator(sel).evaluate((d) => d.getBoundingClientRect().toJSON());
      expect(r.width, sel).toBeLessThanOrEqual(max);
      expect(Math.abs(r.left - (w - r.right)), sel).toBeLessThanOrEqual(1);
      expect(Math.abs(r.top - (h - r.bottom)), sel).toBeLessThanOrEqual(1);
      await page.keyboard.press("Escape");
      await expect(page.locator(sel)).toBeHidden();
    }
  });

  test("the top bar is one row at every width from 360 to 1920, nothing in it cut", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 900 });
    await home(page);
    const widths = [360, 375, 390, 414, 480, 600, 767, 768, 800, 900, 1000, 1023, 1024, 1100, 1180, 1279, 1280, 1366, 1440, 1600, 1920];
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 900 });
      const bar = await page.evaluate(() => {
        const kids = [...document.querySelectorAll(".topbar-in .brand, .top-right > *")].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== "none");
        const mids = kids.map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
        const vw = document.documentElement.clientWidth;
        return { h: document.querySelector(".topbar").getBoundingClientRect().height, spread: Math.max(...mids) - Math.min(...mids), out: kids.filter((e) => e.getBoundingClientRect().right > vw + 0.5).map((e) => e.className || e.id), page: document.documentElement.scrollWidth > vw };
      });
      expect(bar.h, `${w}px`).toBeLessThanOrEqual(56);
      expect(bar.spread, `${w}px`).toBeLessThanOrEqual(4);
      expect(bar.out, `${w}px`).toEqual([]);
      expect(bar.page, `${w}px`).toBe(false);
    }
  });

  test("Settings: on a phone the menu is one row that scrolls sideways and fades, on a tablet it sticks over the part, on a laptop it is a column", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/settings?asof=${ASOF}`);
    const nav = page.locator("#settingsBody .set-nav");
    await expect(nav.locator("a")).toHaveCount(5); // home: what every simulation shares (decision 57)
    let links = await nav.locator("a").evaluateAll((as) => as.map((a) => a.getBoundingClientRect().toJSON()));
    expect(new Set(links.map((r) => Math.round(r.top))).size).toBe(1);
    for (const r of links) expect(r.height).toBeGreaterThanOrEqual(44);
    expect(await nav.evaluate((n) => n.scrollWidth > n.clientWidth)).toBe(true);
    await expect(nav).toHaveClass(/fade-r/);
    await expect(nav).not.toHaveClass(/fade-l/);
    await nav.evaluate((n) => { n.scrollLeft = n.scrollWidth; });
    await expect(nav).toHaveClass(/fade-l/);
    await expect(nav).not.toHaveClass(/fade-r/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    // the last part, opened by its address, is brought into view in the row
    await page.goto(`/settings/about?asof=${ASOF}`);
    await expect(page.locator('#settingsBody .set-nav [aria-current="page"]')).toHaveText("About and credits");
    await expect.poll(() => page.locator('#settingsBody .set-nav [aria-current="page"]').evaluate((a) => { const r = a.getBoundingClientRect(), n = a.parentElement.getBoundingClientRect(); return r.left >= n.left - 1 && r.right <= n.right + 1; })).toBe(true);

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(`/settings?asof=${ASOF}`);
    await expect(nav.locator("a")).toHaveCount(5); // home: what every simulation shares (decision 57)
    links = await nav.locator("a").evaluateAll((as) => as.map((a) => a.getBoundingClientRect().toJSON()));
    expect(new Set(links.map((r) => Math.round(r.top))).size).toBe(1);
    expect(await nav.evaluate((n) => n.scrollWidth > n.clientWidth)).toBe(false); // every part in view on a tablet
    // the menu sticks over a part long enough to scroll: Your data, its table of where things are kept open, on a short window
    await page.setViewportSize({ width: 768, height: 500 });
    await page.goto(`/settings/data?asof=${ASOF}`);
    await page.locator("#settingsBody .set-where summary").click();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    const top = await nav.evaluate((n) => n.getBoundingClientRect().top - document.querySelector(".topbar").getBoundingClientRect().bottom);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThanOrEqual(16);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/settings?asof=${ASOF}`);
    await expect(nav.locator("a")).toHaveCount(5); // home: what every simulation shares (decision 57)
    links = await nav.locator("a").evaluateAll((as) => as.map((a) => a.getBoundingClientRect().toJSON()));
    expect(new Set(links.map((r) => Math.round(r.left))).size).toBe(1); // one under the other
  });

  test("the keyboard: Tab goes through the top bar, then the rail, each stop with a visible ring", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await home(page);
    await page.evaluate(() => { document.activeElement && document.activeElement.blur(); });
    const seen = [];
    for (let i = 0; i < 24; i++) {
      await page.keyboard.press("Tab");
      seen.push(await page.evaluate(() => {
        const e = document.activeElement, cs = getComputedStyle(e);
        const where = e.matches(".skip") ? "skip" : e.closest(".topbar") ? "top" : e.closest("#rail") ? "rail" : "page";
        return { where, id: e.id || e.className, ring: e.matches(":focus-visible") && ((cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none") };
      }));
    }
    const order = seen.map((s) => s.where).filter((w, i, a) => w !== a[i - 1]);
    expect(order.slice(0, 3), JSON.stringify(seen)).toEqual(["skip", "top", "rail"]);
    for (const s of seen.filter((x) => x.where !== "page")) expect(s.ring, JSON.stringify(s)).toBe(true);
  });

  test("a phone: Tab reaches the bottom bar's areas, each with a visible ring", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await home(page);
    const ids = [];
    for (let i = 0; i < 120 && !ids.includes("railMore"); i++) {
      await page.keyboard.press("Tab");
      const s = await page.evaluate(() => { const e = document.activeElement, cs = getComputedStyle(e); return { id: e.id, rail: !!e.closest("#rail"), ring: (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none" }; });
      if (s.rail) { ids.push(s.id); expect(s.ring, s.id).toBe(true); }
    }
    expect(ids).toEqual(expect.arrayContaining(["railSimulator", "railLive", "railReviews", "railBacktest", "railMore"]));
  });

  test("Statistics on a phone: the period line starts where the words above it start", async ({ page }) => {
    // the round's finding: at 390px "7.8 years: 15 Jan 2019 to 7 Nov 2026" sat 8px right of the line above it
    await page.setViewportSize({ width: 390, height: 844 });
    await home(page); await seed(page);
    await page.goto(`${SYS}/statistics?asof=${ASOF}`);
    await page.locator('.rp-src [data-src="system"]').click();
    await expect(page.locator("#rpSpan")).toBeVisible();
    await page.locator("#rpSpan").evaluate((s) => { s.textContent = "7.8 years: 15 Jan 2019 to 7 Nov 2026"; }); // the trader's period, as long as it gets
    const [says, span, wrapped] = await page.evaluate(() => {
      const p = document.getElementById("rpSays"), s = document.getElementById("rpSpan"), r = document.createRange();
      r.selectNodeContents(p.firstChild);
      return [r.getClientRects()[0].left, s.getBoundingClientRect().left, s.getBoundingClientRect().top > r.getClientRects()[0].top + 4];
    });
    expect(wrapped).toBe(true);
    expect(Math.abs(span - says)).toBeLessThanOrEqual(1);
  });
});

test.describe("round 6: what round 5 left", () => {
  test("the notifications on a tablet and a computer: the head's line runs from edge to edge of the dialog", async ({ page }) => {
    for (const [w, h] of [[768, 1024], [1280, 800]]) {
      await page.setViewportSize({ width: w, height: h });
      await home(page);
      await page.locator("#alertsBtn").click();
      await expect(page.locator("#inboxDlg")).toBeVisible();
      const [dlg, head] = await page.evaluate(() => [document.getElementById("inboxDlg"), document.querySelector("#inboxDlg .inbox-head")].map((e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right) }; }));
      expect(Math.abs(head.l - dlg.l), `${w}px`).toBeLessThanOrEqual(1); // the dialog's 1px border
      expect(Math.abs(dlg.r - head.r), `${w}px`).toBeLessThanOrEqual(1);
      await page.keyboard.press("Escape");
    }
  });

  test("Today's log on a phone: the filters are one row that scrolls sideways and fades, the one picked in view", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await home(page);
    await page.locator("#dayLogBtn").click();
    await expect(page.locator("#dayLog")).toBeVisible();
    const seg = page.locator("#dayLogKinds");
    await expect(seg.locator("button")).toHaveCount(7);
    expect(await seg.locator("button").evaluateAll((bs) => new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size)).toBe(1);
    expect(await seg.evaluate((s) => s.scrollWidth > s.clientWidth && s.classList.contains("x-fade") && s.classList.contains("fade-r"))).toBe(true);
    await seg.locator('[data-log-kind="check"]').click();
    await expect(seg.locator('[data-log-kind="check"]')).toHaveAttribute("aria-pressed", "true");
    expect(await seg.evaluate((s) => { const b = s.querySelector('[aria-pressed="true"]').getBoundingClientRect(), r = s.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; })).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
  });
});
