// The desk's one status (PLATFORM-READY.md block H), on a probe server of the test's own with its clock stopped at Sunday
// 13 December 2026, 21:10 in Berlin (status-helpers.js, nothing reaches Kraken). Every headline in the footer with its
// shape, its word and its minute, the tab's title, the status panel with its rows, a test alert and the log, the
// welcome-back strip after a break, the line when the server does not answer, a page that comes back asks at once, the
// bell while the sound waits for a click, and a status line that is read out politely and never takes the focus.
const { test, expect } = require("./fixtures");
const S = require("./status-helpers");

const AT = Date.UTC(2026, 11, 13, 20, 10); // Sunday 21:10 in Berlin
const FRI = Date.UTC(2026, 11, 11, 17, 2); // Friday 18:02 in Berlin
const T1405 = Date.UTC(2026, 11, 13, 13, 5); // 14:05 in Berlin
const N = S.COINS.length;
const NO_ANSWER = "The server does not answer. This page asks again every 30 seconds. Start it from the icon beside the clock.";

async function sees(page, locator, text) {
  await expect.poll(async () => { await page.evaluate(() => DeskStatus.ask()); return ((await page.locator(locator).textContent()) || "").replace(/\u00a0/g, " "); }, { timeout: 20000 }).toBe(text);
}

// a world whose history is current, its desk resumed once
async function currentDesk(alive) {
  const w = S.makeWorld();
  S.writeHistory(w, S.everyCoin(AT - S.MIN));
  S.writeSettings(w, { paused: false });
  S.writeFacts(w, {});
  if (alive) S.writeAlive(w, alive);
  return { w, probe: await S.startProbe(w, AT) };
}

test("every headline in the top bar's status, with its shape and its word, and the tab's title when it is not current", async ({ page }) => {
  test.setTimeout(120000);
  const { w, probe } = await currentDesk();
  try {
    await page.goto(probe.url + "/");
    const walk = [
      [{ detector: { lastCheck: T1405 } }, "current", "Current", "check", `Current. ${N} markets. Last check 14:05.`],
      [{ history: { state: "loading", done: 31, total: 73 } }, "working", "Working", "clock", "Loading the history for the first time: 31 of 73 markets."],
      [{ history: { state: "behind", behind: 12 } }, "working", "Working", "clock", `Catching up after a break: 12 of ${N} markets are behind.`],
      [{ line: "offline", lineSince: T1405 }, "working", "Working", "clock", "This laptop has no internet since 14:05. Nothing is lost."],
      [{ line: "kraken", lineSince: FRI }, "working", "Working", "clock", "Kraken does not answer since Fri 18:02. Nothing is lost."],
      [{ map: { building: true, done: 40, total: 73 } }, "working", "Working", "clock", "The history is current. The market map is building: 40 of 73 markets."],
      [{ detector: { lastFailed: true, lastCheck: T1405, nextCheck: T1405 + 5 * S.MIN } }, "working", "Working", "clock", "The last check failed at 14:05. The next one is at 14:10."],
      [{ detector: { paused: true, pausedSince: FRI, everResumed: true } }, "paused", "Paused", "pause", "Paused by you since Fri 18:02. The candles stay current. No alert is sent."],
      [{ detector: { paused: true, everResumed: false } }, "paused", "Paused", "pause", "Not started yet. Read the settings, then resume."],
      [{ stopped: "the disk is full", stoppedSince: T1405 }, "stopped", "Stopped", "alert", "Stopped: the disk is full."],
    ];
    for (const [facts, level, word, shape, headline] of walk) {
      S.writeFacts(w, facts);
      await sees(page, "#deskStatusText", headline);
      await expect(page.locator("#deskStatusBtn")).toHaveAttribute("data-level", level);
      await expect(page.locator("#deskStatusWord")).toHaveText(word); // a word and a shape, never colour alone
      await expect(page.locator("#deskStatusBtn use")).toHaveAttribute("href", `#i-${shape}`);
      // one clock on the page, the top bar's: the status carries no time of its own and the footer is gone (2026-12-09)
      await expect(page.locator("#deskStatusAt")).toHaveCount(0);
      await expect(page.locator("footer.foot")).toBeHidden();
      await expect(page.locator("#deskStatusBtn")).toHaveClass(level === "current" ? /\bquiet\b/ : /^(?!.*\bquiet\b)/); // all current: the check alone
      await expect(page.locator("#deskStatusBtn")).toBeVisible();
      const title = await page.title();
      if (level === "working" || level === "stopped") expect(title.startsWith(`${word} | `), title).toBe(true);
      else expect(title.startsWith("Working") || title.startsWith("Stopped"), title).toBe(false);
      // the icon's short form of the same headline fits its tooltip
      const s = await S.status(probe.url);
      expect(s.headline).toBe(headline);
      expect(s.short.length).toBeLessThanOrEqual(48);
    }
    // the unseen alerts lead the title
    await page.evaluate(() => NexusAlerts.pushInbox("alert", "BTC crossed 100000", ""));
    await expect.poll(() => page.title()).toMatch(/^\(1\) Stopped \| /);
  } finally {
    await probe.stop();
    S.removeWorld(w);
  }
});

test("the status panel: every row with its time, a test alert and the log", async ({ page }) => {
  const { w, probe } = await currentDesk();
  try {
    await page.goto(probe.url + "/");
    await sees(page, "#deskStatusText", `Current. ${N} markets.`);
    await page.locator("#deskStatusBtn").click();
    const d = page.locator("#statusPanel");
    await expect(d).toBeVisible();
    await expect(d.locator(".status-row")).toHaveCount(10);
    await expect(d.locator(".status-row-name")).toHaveText(["Server", "Power", "Line to Kraken", "History", "Market map", "Detector", "Alerts", "Backup", "Tools", "Last break"]);
    await expect(d.locator('.status-row[data-key="backup"] .status-row-text')).toHaveText("None here. Only the desk that keeps the history makes backups.");
    await expect(d.locator('.status-row[data-key="power"] .status-row-text')).toHaveText("Plugged in.");
    await expect(d.locator('.status-row[data-key="alerts"] .status-row-text')).toHaveText("Off on this server (NEXUS_NOTIFY=0).");
    await expect(d.locator('.status-row[data-key="history"] .status-row-text')).toHaveText("Current: every market has its candles to 21:09.");
    // the time each row was read is its tooltip, never a column of the same minute; a current row is a check, in green
    for (const t of await d.locator(".status-row").evaluateAll((els) => els.map((e) => e.title))) expect(t).toMatch(/^Read at \d\d:\d\d$/);
    await expect(d.locator(".status-row-at")).toHaveCount(0);
    await expect(d.locator('.status-row[data-key="history"] use')).toHaveAttribute("href", "#i-check");
    expect(await d.locator('.status-row[data-key="history"] .ic').evaluate((e) => getComputedStyle(e).color)).not.toBe(await d.locator('.status-row[data-key="history"] .status-row-name').evaluate((e) => getComputedStyle(e).color));
    await d.locator("#statusTestBtn").click();
    await expect(d.locator("#statusTest")).toContainText("This computer: off.");
    await expect(d.locator("#statusTest")).toContainText("The phone: off.");
    await d.locator("#statusLogBtn").click();
    await expect(d.locator("#statusLog")).toBeVisible();
    await expect(d.locator("#statusLog")).not.toHaveText("");
    // each action a button with its icon and its own words, the close an icon in the title's line (2026-12-09)
    await expect(d.locator("#statusLogBtn use")).toHaveAttribute("href", "#i-list");
    await expect(d.locator("#statusTestBtn use")).toHaveAttribute("href", "#i-bell");
    await expect(d.locator("#statusClose")).toHaveAttribute("aria-label", "Close");
    // a tooltip over a dialog is painted above its backdrop, never under it (2026-12-09, the trader). A modal dialog makes
    // the page outside it inert, so the check reads the screen's own pixels: inside the tip's padding, the tip's dark ink
    await d.locator("#statusClose").hover();
    const tip = page.locator("#tipLayer");
    await expect(tip).toHaveText("Close (Esc)");
    const r = await tip.boundingBox();
    const shot = await page.screenshot({ clip: { x: Math.round(r.x) + 2, y: Math.round(r.y + r.height / 2), width: 1, height: 1 } });
    const px = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      const c = document.createElement("canvas"); c.width = c.height = 1; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3));
    }, shot.toString("base64"));
    const ink = await tip.evaluate((el) => getComputedStyle(el).backgroundColor.match(/\d+/g).slice(0, 3).map(Number));
    for (let k = 0; k < 3; k++) expect(Math.abs(px[k] - ink[k]), `${px} against the tip's ${ink}`).toBeLessThanOrEqual(6);
    // a click inside keeps it open, a click on the backdrop closes it, as every dialog
    await d.locator("#statusHeadline").click();
    await expect(d).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(d).toBeHidden();
    await page.locator("#deskStatusBtn").click();
    await expect(d).toBeVisible();
    await expect(d.locator("#statusPanelTitle")).toBeFocused(); // the title, never a ring around the close icon
    await d.locator("#statusClose").click();
    await expect(d).toBeHidden();
  } finally {
    await probe.stop();
    S.removeWorld(w);
  }
});

test("one button pauses the first load, and the same button lets it go on", async ({ page }) => {
  test.setTimeout(120000);
  const fs = require("fs"), path = require("path");
  const w = S.makeWorld();
  S.writeSettings(w, { paused: false });
  S.writeFacts(w, {});
  S.writeJob(w, { state: "running", step: "trades", done: 12, current: "ETH", updatedAt: AT });
  const release = await S.holdLoadLock(w); // the job runs
  const probe = await S.startProbe(w, AT);
  const pauseFile = path.join(w.jobs, "first-load.pause");
  try {
    await page.goto(probe.url + "/");
    await page.locator("#deskStatusBtn").click();
    const d = page.locator("#statusPanel"), btn = d.locator("#statusLoadBtn");
    await expect(btn).toBeVisible();
    await expect(btn).toHaveText("Pause the first load");
    await btn.click();
    await expect(btn).toHaveText("Pausing the first load");
    await expect.poll(() => fs.existsSync(pauseFile)).toBe(true);
    // the job reads the pause, ends at its next call to Kraken and says paused
    await release();
    S.writeJob(w, { state: "paused", step: "trades", done: 12, updatedAt: AT });
    await expect(btn).toHaveText("Resume the first load", { timeout: 20000 });
    await expect(d.locator('.status-row[data-key="job:first-load"] .status-row-text')).toHaveText("The first load is paused.");
    await btn.click();
    await expect.poll(() => fs.existsSync(pauseFile)).toBe(false);
    await expect(btn).toHaveText("Pause the first load", { timeout: 20000 });
  } finally {
    await probe.stop();
    S.removeWorld(w);
  }
});

test("after a break of 15 minutes or more: one strip at the top, never a window, closing by itself when all is current", async ({ page }) => {
  const w = S.makeWorld();
  S.writeHistory(w, S.everyCoin(AT - S.MIN, { ALGO: FRI }));
  S.writeSettings(w, { paused: false });
  S.writeFacts(w, {});
  S.writeAlive(w, FRI + 8 * S.MIN); // alive last at 18:10 on Friday
  const probe = await S.startProbe(w, AT);
  try {
    await page.goto(probe.url + "/");
    const strip = page.locator("#deskStrip");
    await expect(strip).toBeVisible();
    await expect(page.locator("#deskStripText")).toHaveText(`You were away 2 days and 3 hours, from Fri 18:10 to 21:10. ${N - 1} of ${N} markets are current. Alerts are back for those. Nothing is sent late.`);
    expect(await strip.evaluate((el) => el.closest("dialog"))).toBeNull(); // a strip in the page, not a window over it
    expect(await page.locator("dialog[open]").count()).toBe(0);
    S.writeHistory(w, S.everyCoin(AT - S.MIN));
    await expect.poll(async () => { await page.evaluate(() => DeskStatus.ask()); return strip.isHidden(); }, { timeout: 20000 }).toBe(true);
    // one line stays in the panel: the break, and when the desk was current again
    await page.locator("#deskStatusBtn").click();
    await expect(page.locator('#statusRows li[data-key="break"] .status-row-text')).toHaveText("Away 2 days and 3 hours, from Fri 18:10 to 21:10. Current again at 21:10.");
  } finally {
    await probe.stop();
    S.removeWorld(w);
  }
});

test("when the server does not answer: the one sentence, what is on screen stays, marked with its minute", async ({ page }) => {
  const { w, probe } = await currentDesk();
  let stopped = false;
  try {
    await page.goto(probe.url + "/");
    await sees(page, "#deskStatusText", `Current. ${N} markets.`);
    const clock = await page.locator("#berlinClock").textContent();
    await probe.stop(); stopped = true;
    await page.evaluate(() => DeskStatus.ask());
    await expect(page.locator("#deskStatusText")).toHaveText(NO_ANSWER);
    await expect(page.locator("#deskStatusWord")).toHaveText("No answer");
    await expect(page.locator("#deskStripText")).toHaveText(`${NO_ANSWER} What you see is from 21:10.`);
    await expect.poll(() => page.title()).toMatch(/^No answer \| /);
    expect(await page.locator("#berlinClock").textContent()).toBe(clock); // nothing is blanked
    await expect(page.locator("h1")).toBeVisible();
  } finally {
    if (!stopped) await probe.stop();
    S.removeWorld(w);
  }
});

test("a page that comes back asks at once, also when the wall clock stood still or went back", async ({ page }) => {
  // Windows can set its clock back when the laptop wakes, and the Simulator's test world stops the page's clock: the
  // one-second guard counts the time that passed, never the time of day (2026-12-09)
  const { w, probe } = await currentDesk();
  try {
    let asked = 0;
    page.on("request", (r) => { if (new URL(r.url()).pathname === "/api/status") asked++; });
    await page.clock.setFixedTime(new Date(AT));
    await page.goto(probe.url + "/");
    await sees(page, "#deskStatusText", `Current. ${N} markets.`);
    await page.waitForTimeout(1200);
    let before = asked;
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect.poll(() => asked).toBeGreaterThan(before);
    await page.clock.setFixedTime(new Date(AT - 3600000)); // an hour back
    await page.waitForTimeout(1200);
    before = asked;
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect.poll(() => asked).toBeGreaterThan(before);
  } finally {
    await probe.stop();
    S.removeWorld(w);
  }
});

test("a page that comes back asks at once: visibilitychange, pageshow and online", async ({ page }) => {
  const { w, probe } = await currentDesk();
  try {
    let asked = 0;
    page.on("request", (r) => { if (new URL(r.url()).pathname === "/api/status") asked++; });
    await page.goto(probe.url + "/");
    await sees(page, "#deskStatusText", `Current. ${N} markets.`);
    for (const fire of [
      () => window.dispatchEvent(new Event("online")),
      () => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })),
    ]) {
      await page.waitForTimeout(1200); // the page asks again no sooner than a second after an answer
      const before = asked;
      await page.evaluate(fire);
      await expect.poll(() => asked).toBeGreaterThan(before);
    }
    await page.waitForTimeout(1200);
    const before = asked;
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect.poll(() => asked).toBeGreaterThan(before);
  } finally {
    await probe.stop();
    S.removeWorld(w);
  }
});

test("the bell says the sound waits for a click, and the status line is polite and never takes the focus", async ({ page }) => {
  const { w, probe } = await currentDesk();
  try {
    // Chrome under test counts a page as clicked as soon as it loads (navigator.userActivation.hasBeenActive is true at
    // once), so the browser of a real first visit is stood in for: not clicked until the first pointerdown or key
    await page.addInitScript(() => {
      const ua = { hasBeenActive: false, isActive: false };
      Object.defineProperty(Navigator.prototype, "userActivation", { get: () => ua, configurable: true });
      for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, () => { ua.hasBeenActive = true; }, { capture: true });
    });
    await page.goto(probe.url + "/");
    const bell = page.locator("#alertsBtn");
    await expect(bell).toHaveClass(/sound-locked/);
    await expect(bell).toHaveAttribute("aria-label", /Sound plays after one click on this page/);
    await page.locator("#berlinClock").click();
    await expect(bell).not.toHaveClass(/sound-locked/);
    await expect(bell).not.toHaveAttribute("aria-label", /Sound plays after/);
    await expect(page.locator("#deskStatus")).toHaveAttribute("aria-live", "polite");
    const focus = await page.evaluate(() => document.activeElement && document.activeElement.id);
    S.writeFacts(w, { line: "offline", lineSince: T1405 });
    await sees(page, "#deskStatusText", "This laptop has no internet since 14:05. Nothing is lost.");
    expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe(focus);
    expect(await page.evaluate(() => !!document.activeElement.closest("#deskStatus, #deskStrip"))).toBe(false);
  } finally {
    await probe.stop();
    S.removeWorld(w);
  }
});
