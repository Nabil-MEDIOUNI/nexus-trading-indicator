// The Cockpit as an installed app (round 6, 2026-11-09): the manifest, the icons, the service worker and its offline page, and
// the browser's title on every page. Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/app.spec.js
const { test, expect, ASOF, SYS, sysUrl } = require("./fixtures");

const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000);
const APP = "Nexus Cockpit";
const day = (t) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short" }).format(new Date(t));
const post = (page, url, body) => page.evaluate(([u, b]) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [url, body]);

test.describe("the installed app", () => {
  test("the manifest names the app, its colours, its SVG icons and four shortcuts, and the page links it", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    const head = await page.evaluate(() => {
      const m = (n) => { const e = document.querySelector(`meta[name="${n}"]`); return e && e.content; };
      const l = (r) => { const e = document.querySelector(`link[rel="${r}"]`); return e && e.getAttribute("href"); };
      return { lang: document.documentElement.lang, viewport: m("viewport"), theme: m("theme-color"), description: !!m("description"), capable: m("mobile-web-app-capable"), apple: m("apple-mobile-web-app-capable"), appleTitle: m("apple-mobile-web-app-title"), manifest: l("manifest"), icon: l("icon"), touch: l("apple-touch-icon") };
    });
    expect(head).toEqual({ lang: "en", viewport: expect.stringContaining("viewport-fit=cover"), theme: "#ffffff", description: true, capable: "yes", apple: "yes", appleTitle: "Nexus", manifest: "/manifest.json", icon: "/icon.svg", touch: "/icon-maskable.svg" });
    const res = await page.request.get("/manifest.json");
    expect(res.ok()).toBe(true);
    const m = await res.json();
    expect(m).toMatchObject({ name: APP, short_name: "Nexus", start_url: "/", scope: "/", display: "standalone", theme_color: "#ffffff", background_color: "#f6f7f9" });
    expect(m.shortcuts.map((s) => [s.name, s.url])).toEqual([["Simulator", "/simulator"], ["Chart", "/chart"], ["Help", "/help"], ["Settings", "/settings"]]);
    expect(m.icons.map((i) => i.purpose)).toEqual(["any", "maskable"]);
    for (const i of m.icons) {
      const r = await page.request.get(i.src);
      expect(r.headers()["content-type"], i.src).toBe("image/svg+xml");
      expect(await r.text(), i.src).toContain("<svg");
    }
    // the words of the manifest follow the app's rules: no dash as punctuation, no semicolon
    expect(JSON.stringify(m)).not.toMatch(/[‒-―;]| - /);
    // Chrome reads the manifest without an error and finds nothing that stops an install (a test's browser is a private
    // window, which Chrome names as the only reason: "in-incognito")
    const cdp = await page.context().newCDPSession(page);
    expect((await cdp.send("Page.getAppManifest")).errors).toEqual([]);
    await expect.poll(async () => (await cdp.send("Page.getInstallabilityErrors")).installabilityErrors.map((e) => e.errorId).filter((id) => id !== "in-incognito"), { timeout: 15000 }).toEqual([]);
  });

  test("the service worker keeps only the offline page and what it needs, never an answer of the server, and shows that page when the server is gone", async ({ page, app }) => {
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 });
    const kept = () => page.evaluate(async () => { const out = {}; for (const k of await caches.keys()) out[k] = (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname).sort(); return out; });
    await expect.poll(kept).toEqual({ "nexus-offline-v1": ["/fonts/geist-latin.woff2", "/icon.svg", "/offline.html", "/style.css"] });
    // the page's code and the server's answers come from the server, as without a worker
    const seen = [];
    page.on("response", (r) => seen.push([new URL(r.url()).pathname, r.fromServiceWorker()]));
    await page.goto(`/chart?asof=${ASOF}`);
    await expect(page.locator("#chartTab")).toBeVisible();
    await page.evaluate(() => fetch("/api/version").then((r) => r.json()));
    expect(seen.filter(([p, sw]) => sw && (p.endsWith(".js") || p.startsWith("/api/")))).toEqual([]);
    expect(Object.values(await kept()).flat().filter((p) => p.startsWith("/api/") || p === "/" || p.endsWith(".js"))).toEqual([]);
    // the server stops: a page of the Cockpit shows the offline page, in the app's own look
    await app.stop();
    await page.goto(`${SYS}/reviews`);
    await expect(page.locator("h1")).toHaveText("Nexus Cockpit is offline");
    await expect(page).toHaveTitle(`Offline | ${APP}`);
    await expect(page.locator("#offRetry")).toHaveClass(/btn primary/);
    expect(await page.locator("#offRetry").evaluate((b) => getComputedStyle(b).backgroundColor)).toBe("rgb(11, 92, 173)"); // the stylesheet's accent: the copy was kept
    expect(await page.locator("body").evaluate((b) => b.innerText)).not.toMatch(/[‒-―;]| - /);
    await page.locator("#offRetry").click();
    await expect(page.locator("#offNote")).toContainText("Still offline");
  });

  test("installed on an iPhone: the top bar, the bottom bar and the rail keep clear of the notch and the home bar", async ({ page }) => {
    // viewport-fit=cover lets the page draw under the notch: the safe areas are emulated as an iPhone's (CDP)
    const cdp = await page.context().newCDPSession(page);
    const box = (sel) => page.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
    await page.setViewportSize({ width: 390, height: 844 });
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 47, bottom: 34, left: 0, right: 0 } });
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    expect((await box(".brand")).t).toBeGreaterThanOrEqual(47);
    expect((await box("#railLive")).b).toBeLessThanOrEqual(844 - 34);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    await page.setViewportSize({ width: 844, height: 390 });
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 0, bottom: 21, left: 47, right: 47 } });
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    expect((await box(".brand")).l).toBeGreaterThanOrEqual(47);
    expect((await box("#railLive")).l).toBeGreaterThanOrEqual(47);
    const main = await box("#main"), rail = await box("#rail");
    expect(main.l).toBeGreaterThanOrEqual(rail.r - 1); // nothing under the rail
    expect(main.r).toBeLessThanOrEqual(844 - 47);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
  });
});

test.describe("the browser's title", () => {
  test("every page and sub page names itself: the part, the page, then Nexus Cockpit", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    // a trade of the trader's own, a backtest trade and a forward trade, each with its own page
    const mine = (await post(page, "/api/reviews/trades", { coin: "ALGO", tf: "5m", side: 1, entryTime: AT, entry: 0.0968, stop: 0.0955, target: 0.099 })).trade;
    const back = { id: `found|ALGO|${AT - 2 * 86400000}|bt0`, coin: "ALGO", tf: "5m", side: 1, kz: "London", setup: "London: Asia high or low break, 5m entry, stop past the swing, 1.5R", orderAt: AT - 2 * 86400000, touchAt: AT - 2 * 86400000, entry: 0.095, stop: 0.094, target: 0.0965, result: { exit: "target", R: 1.5, at: AT - 2 * 86400000 + 3600000 }, facts: [] };
    const fwd = { id: "live|ALGO|c|3|-1", coin: "ALGO", tf: "5m", side: -1, kz: "Out1", setup: "After London: London high or low reversal, 5m entry, stop past the sweep, 1.5R", orderAt: AT - 86400000, touchAt: AT - 86400000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: AT - 80000000 }, facts: [], live: { state: "closed", since: AT - 86400000 } };
    await post(page, "/api/backtest/trades/import", { trades: [back], source: "backtest" });
    await post(page, "/api/backtest/trades/import", { trades: [fwd], source: "live" });
    const pages = [
      ["/", `Simulator | ${APP}`],
      [`${SYS}/live`, `Live | ${APP}`],
      ["/chart/ALGO/1h", `ALGOUSD 1H | Chart | ${APP}`],
      [SYS + "/reviews", `Reviews | ${APP}`],
      [SYS + "/trade/" + encodeURIComponent(mine.id), `ALGO buy, ${day(AT)} | Reviews | ${APP}`],
      [SYS + "/backtest", `Backtest | ${APP}`],
      [SYS + "/backtest/trade/" + encodeURIComponent(back.id), `ALGO buy, ${day(back.orderAt)} | Backtest | ${APP}`],
      [SYS + "/backtest/setups", `Backtest | ${APP}`], // the old families address opens the trade list
      [SYS + "/forward", `Forward | ${APP}`],
      [SYS + "/forward/trade/" + encodeURIComponent(fwd.id), `ALGO sell, ${day(fwd.orderAt)} | Forward | ${APP}`],
      [SYS + "/accounts", `Accounts | ${APP}`],
      [SYS + "/statistics", `Statistics | ${APP}`],
      [SYS + "/improve", `Improve | ${APP}`],
      ["/help", `The Simulator | Help | ${APP}`],
      ["/help/cycle", `The cycle | Help | ${APP}`],
      ["/help/simulator", `The Simulator | Help | ${APP}`], // the address of before, forwarded to /help
      ["/help/what-to-do", `What to do | Help | ${APP}`],
      ["/help/scout-and-bodyguard", `Scout and bodyguard | Help | ${APP}`],
      ["/settings", `Trading | Settings | ${APP}`],
      ["/settings/privacy", `Privacy | Settings | ${APP}`],
      ["/settings/simulator", `Simulator | Settings | ${APP}`],
    ];
    for (const [url, title] of pages) {
      await page.goto(`${url}?asof=${ASOF}`);
      await expect(page, url).toHaveTitle(title);
    }
    // the title follows the page without a reload: the rail, a timeframe, the browser's back
    await page.goto(`/chart/ALGO/1h?asof=${ASOF}`);
    await page.locator('#cvTfs [data-tf="4h"]').click();
    await expect(page).toHaveTitle(`ALGOUSD 4H | Chart | ${APP}`);
    await page.locator("#railAccounts").click();
    await expect(page).toHaveTitle(`Accounts | ${APP}`);
    await page.locator("#railStatistics").click();
    await expect(page).toHaveTitle(`Statistics | ${APP}`);
    await page.goBack();
    await expect(page).toHaveTitle(`Accounts | ${APP}`);
    await page.locator("#settingsBtn").click();
    await expect(page).toHaveTitle(`Trading | Settings | ${APP}`);
    // the open trade in a list: picked from the Backtest list, then back to the list
    await page.locator("#railBacktest").click();
    await expect(page).toHaveTitle(`Backtest | ${APP}`);
    await page.locator(`#reviewItems button[data-backtest-id="${back.id}"]`).click();
    await expect(page).toHaveTitle(`ALGO buy, ${day(back.orderAt)} | Backtest | ${APP}`);
  });
});
