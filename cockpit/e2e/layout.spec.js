// The layout of every page the trader sees outside a system (the trader, 2026-11-22: "make sure styles and spacings and
// content of pages and everything stress tested and consider edge cases"). Each page at a phone's, a tablet's and a desk's
// width, with a path whose name is one long word, and with none: nothing wider than the window, no two pieces of text or
// controls on top of each other, no axe violation.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/layout.spec.js
const { test, expect, ASOF, SYS, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");

test.use({ system: false });

const api = (page, method, path, body, headers = {}) => page.evaluate(async ([m, p, b, h]) => {
  const r = await fetch(p, { method: m, headers: { "Content-Type": "application/json", ...h }, body: b === undefined ? undefined : JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, path, body, headers]);

// visible text and controls of the page's own content that lie on each other, one never inside the other: [a, b] pairs
const OVERLAPS = () => {
  const sel = "h1,h2,h3,h4,p,li,button,label,a,input,select,textarea,.pill,legend,th,td,code";
  const seen = (el) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== "hidden" && el.closest("[hidden]") == null && el.offsetParent !== null; };
  const els = [...document.querySelectorAll(`#main :is(${sel})`)].filter(seen);
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : ""} "${(el.textContent || el.value || "").trim().slice(0, 30)}"`;
  const out = [];
  for (let i = 0; i < els.length; i++) {
    const a = els[i];
    for (let j = i + 1; j < els.length; j++) {
      const b = els[j];
      if (a.contains(b) || b.contains(a)) continue;
      // each line box on its own: an inline piece of text that wraps has one box a line, and the box around them all
      // would cover its neighbours on both lines (a path in Settings' table, a false alarm, 2026-11-22)
      const hit = [...a.getClientRects()].some((p) => [...b.getClientRects()].some((q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2));
      if (hit) out.push(`${name(a)} on ${name(b)}`);
      if (out.length >= 5) return out;
    }
  }
  return out;
};

async function check(page, label) {
  expect(await hasHorizontalOverflow(page), `${label}: wider than the window`).toBe(false);
  expect(await page.evaluate(OVERLAPS), `${label}: on each other`).toEqual([]);
}

const WIDTHS = [[390, 844], [768, 1024], [1280, 900]];

test.describe("a system's own parts of Help and Settings", () => {
  test.use({ system: true });
  test("opened from inside the system, at three widths", async ({ page }) => {
    test.setTimeout(300000);
    const parts = [["/help/cycle", '[data-help-pane="cycle"]'], ["/help/what-to-do", '[data-help-pane="do"]'], ["/help/scout-and-bodyguard", '[data-help-pane="parts"]'], ["/settings/trading", "#setTrading"]];
    for (const [w, h] of WIDTHS) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${SYS}/live?asof=${ASOF}`); // Help and Settings opened from inside it (decision 57)
      for (const [addr, sel] of parts) {
        await page.goto(`${addr}?asof=${ASOF}`);
        await expect(page.locator(sel).first(), `${addr} at ${w}px`).toBeVisible();
        await check(page, `${addr} at ${w}px`);
      }
    }
  });
});

test("Help and Settings, every part, at three widths", async ({ page }) => {
  test.setTimeout(600000);
  const parts = [
    ["/help", '[data-help-pane="simulator"]'], ["/help/chart", '[data-help-pane="chart"]'],

    ["/settings", "#settingsBody .set-body"], ["/settings/simulator", "#setSim"], ["/settings/data", "#settingsBody .set-body"], ["/settings/privacy", "#settingsBody .set-body"], ["/settings/terms", "#settingsBody .set-body"], ["/settings/about", "#settingsBody .set-body"],
  ];
  for (const [w, h] of WIDTHS) {
    await page.setViewportSize({ width: w, height: h });
    for (const [addr, sel] of parts) {
      await page.goto(`${addr}?asof=${ASOF}`);
      await expect(page.locator(sel).first(), `${addr} at ${w}px`).toBeVisible();
      if (addr === "/settings/simulator") await expect(page.locator("#setSim")).not.toHaveAttribute("aria-busy", "true"); // the path read
      await check(page, `${addr} at ${w}px`);
    }
  }
  // an address that is no part opens the Simulator's, never a broken page (a review, N8: /help/toString threw)
  for (const odd of ["/help/toString", "/help/constructor", "/help/__proto__", "/help/nothing-here"]) {
    await page.goto(`${odd}?asof=${ASOF}`);
    await expect(page.locator('[data-help-pane="simulator"]')).toBeVisible();
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const [addr] of parts.slice(0, 5)) { await page.goto(`${addr}?asof=${ASOF}`); await expectNoViolations(page, addr); }
});

test("the Simulator's screens with no path, then a path named one long word, at three widths", async ({ page }) => {
  test.setTimeout(600000);
  for (const [w, h] of WIDTHS) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/simulator?asof=${ASOF}`);
    await expect(page.locator("#simulatorBody")).toBeVisible();
    await page.waitForTimeout(150);
    await check(page, `the onboarding at ${w}px`);
  }
  const c = (await api(page, "POST", "/api/v1/courses", { name: "Londonsweepfourhourreversals", style: "day" }, { "Idempotency-Key": "layout-long" })).body;
  expect(c.id).toBeTruthy();
  const screens = ["/simulator", "/simulator/new", "/settings/simulator"]; // the path, starting over, its part of Settings
  for (const [w, h] of WIDTHS) {
    await page.setViewportSize({ width: w, height: h });
    for (const addr of screens) {
      await page.goto(`${addr}?asof=${ASOF}`);
      await expect(page.locator("#main")).toBeVisible();
      await page.waitForTimeout(200);
      await check(page, `${addr} at ${w}px`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const addr of screens.slice(0, 3)) { await page.goto(`${addr}?asof=${ASOF}`); await page.waitForTimeout(200); await expectNoViolations(page, `${addr} on a phone`); }
});

// the trader, 2026-11-22: the Simulator's icon on the rail opened "Page not found" from Help (the page routed from /help)
test("the Simulator's icon opens its home from every page", async ({ page }) => {
  for (const from of ["/help", "/settings", "/chart", "/help/cycle"]) {
    await page.goto(`${from}?asof=${ASOF}`);
    await page.locator("#railSimulator").click();
    await expect(page).toHaveURL(/\/simulator(\?|$)/);
    await expect(page.locator("#simulatorBody")).not.toContainText("Page not found");
    await expect(page.locator("#simulatorBody")).toBeVisible();
  }
});

