// No loader flicker (the trader, 2026-11-22: "on not to have flakiness where it shows content and then loader and then
// empty/filled pages"). A watcher, injected before each page loads, records the state of every region of the page on each
// frame and each change: loading (a visible skeleton, loader or aria-busy inside it), empty (a visible empty state), content
// (visible text) or blank. A region is the closest element with an id around a loader or an empty state: the parts that
// load by themselves. Each region's states, repeats dropped and a blank start left out, must go forward only: never loading
// after content or empty, never empty after content or content after empty, never back to blank, never left loading.
// Every page of the rail, of a system and the Simulator's screens, with a fast network and a slow one (every API answer
// held 200 to 900 ms, seeded), loaded and reached through the rail.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/loaders.spec.js
const { test, expect, ASOF, sysUrl } = require("./fixtures");
const { seed, home } = require("./desk-helpers");

const WATCH = () => {
  const LOAD = '[aria-busy="true"], .skel-bar, .skel, .sim-loading';
  const EMPTY = ".empty-state, .empty-line";
  const seen = (el) => { if (!el.isConnected || el.closest("[hidden]")) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
  const log = (window.__flick = { regions: {}, history: {}, last: performance.now() });
  const sample = () => {
    const main = document.getElementById("main"); if (!main) return;
    const state = {};
    const mark = (sel, kind) => {
      for (const m of main.querySelectorAll(sel)) {
        if (!seen(m)) continue;
        const reg = m.id && m !== main ? m : m.parentElement && m.parentElement.closest("[id]");
        if (!reg || reg === main || !main.contains(reg)) continue;
        log.regions[reg.id] = true;
        if (kind === "loading" || !state[reg.id]) state[reg.id] = kind; // loading wins in a region
      }
    };
    mark(LOAD, "loading");
    mark(EMPTY, "empty");
    for (const id of Object.keys(log.regions)) {
      const el = document.getElementById(id);
      let s = state[id];
      if (!s) { if (!el || !seen(el)) continue; s = (el.textContent || "").trim() ? "content" : "blank"; }
      const h = (log.history[id] = log.history[id] || []);
      if (h[h.length - 1] !== s) { h.push(s); log.last = performance.now(); }
    }
  };
  const tick = () => { sample(); requestAnimationFrame(tick); };
  document.addEventListener("DOMContentLoaded", () => { new MutationObserver(sample).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }); tick(); });
};

// each region's states: what went backwards, if anything
function backwards(history) {
  const bad = [];
  for (const [id, raw] of Object.entries(history)) {
    const h = raw.slice(raw[0] === "blank" ? 1 : 0);
    for (let i = 1; i < h.length; i++) {
      const a = h[i - 1], b = h[i];
      if ((b === "loading" && (a === "content" || a === "empty")) || (a === "empty" && b === "content") || (a === "content" && b === "empty") || b === "blank") { bad.push(`${id}: ${h.join(" > ")}`); break; }
    }
    if (h[h.length - 1] === "loading") bad.push(`${id}: left loading (${h.join(" > ")})`);
  }
  return bad;
}

// waits until the page has settled: nothing changed for 1.2 s and no region still loading. A region still loading after
// 30 s is reported as left loading. A slow answer is not a flicker (the Nexus table waits on Kraken: the first run took a
// table still on its way for one left loading)
async function settled(page) {
  await page.waitForFunction(() => {
    const f = window.__flick; if (!f) return false;
    const loading = Object.values(f.history).some((h) => h[h.length - 1] === "loading");
    return performance.now() - f.last > 1200 && !loading;
  }, null, { timeout: 30000, polling: 200 }).catch(() => null); // still loading at 30 s: backwards() names it
  return page.evaluate(() => window.__flick.history);
}

function slow(page, seedNo) {
  let s = seedNo >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return page.route((u) => u.pathname.startsWith("/api/"), async (r) => { await new Promise((res) => setTimeout(res, 200 + Math.floor(rnd() * 700))); await r.continue(); });
}

const PAGES = ["/simulator", "/simulator/start", "/chart", "/help", "/help/cycle", "/settings", "/settings/simulator", "/settings/data",
  "/live", "/forward", "/backtest", "/reviews", "/statistics", "/improve", "/accounts"];

for (const net of ["fast", "slow"]) {
  test(`every page loads forward only, never a loader after content, on a ${net} network`, async ({ page }) => {
    test.setTimeout(600000);
    await page.addInitScript(WATCH);
    await home(page); await seed(page);
    const c = await page.evaluate(async () => (await (await fetch("/api/v1/courses", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "loaders-course" }, body: JSON.stringify({ name: "Loaders", style: "day" }) })).json()));
    if (net === "slow") await slow(page, 20261122);
    const bad = {};
    for (const p of [...PAGES, `/simulator/${c.id}`, `/simulator/${c.id}/setup/markets`]) {
      await page.goto(`${sysUrl(p)}?asof=${ASOF}`);
      const b = backwards(await settled(page));
      if (b.length) bad[p] = b;
    }
    expect(bad).toEqual({});
  });
}

test("moving between pages by the rail, on a slow network: each page forward only", async ({ page }) => {
  test.setTimeout(600000);
  await page.addInitScript(WATCH);
  await home(page); await seed(page);
  await slow(page, 7);
  await page.goto(`/simulator?asof=${ASOF}`);
  await settled(page);
  const bad = {};
  for (const [name, go] of [["Chart", () => page.locator("#railChart").click()], ["Help", () => page.locator("#helpBtn").click()], ["Settings", () => page.locator("#settingsBtn").click()], ["Simulator", () => page.locator("#railSimulator").click()], ["Help again", () => page.locator("#helpBtn").click()]]) {
    await page.evaluate(() => { window.__flick.history = {}; window.__flick.last = performance.now(); }); // this page's states only
    await go();
    const b = backwards(await settled(page));
    if (b.length) bad[name] = b;
  }
  expect(bad).toEqual({});
});
