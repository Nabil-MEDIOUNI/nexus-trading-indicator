// The optional AI opinion in the browser: off by default (nothing changes), and when on, the badge goes from Pending to the
// decision while the setup stays visible whatever Claude says. The AI take alert needs Nexus and a confident take.
// Claude is the fake one in tests/fixtures/fake-claude, driven by FAKE_CLAUDE_* settings.
const path = require("path");
const { test, expect, openApp, COCKPIT } = require("./fixtures");

const FAKE = path.join(COCKPIT, "tests", "fixtures", "fake-claude", process.platform === "win32" ? "fake_claude.cmd" : "fake_claude");
const on = (extra) => ({ NEXUS_AI_REVIEW: "1", CLAUDE_BIN: FAKE, NEXUS_AI_TIMEOUT: "20", ...extra });

async function stubAlerts(page) {
  await page.addInitScript(() => {
    window.__notes = [];
    window.Notification = class { constructor(title, o) { window.__notes.push(title + " | " + ((o && o.body) || "")); } static requestPermission() { return Promise.resolve("granted"); } };
    window.Notification.permission = "granted";
    try { if (localStorage.getItem("nexusAlerted") === null) localStorage.setItem("nexusAlerted", '{"_init":1}'); } catch (e) { /* storage blocked */ }
  });
}
const notes = (page) => page.evaluate(() => window.__notes);
const badge = (page) => page.locator("#enterTable tbody tr[data-k] .ai-badge").first();
const enterRows = (page) => page.locator("#enterTable tbody tr[data-k]");

test.describe("off by default", () => {
  test("no AI column, no AI requests, and the setup and its alert are exactly as before", async ({ page }) => {
    const asked = [];
    page.on("request", (r) => { if (r.url().includes("/api/ai/review")) asked.push(r.url()); });
    await stubAlerts(page);
    await openApp(page, { start: true });
    await expect(enterRows(page)).toHaveCount(1);
    await expect(page.locator("#enterTable thead th")).not.toContainText(["AI"]);
    await expect(page.locator("#enterTable .ai-badge")).toHaveCount(0);
    await expect.poll(() => notes(page)).toHaveLength(1);
    expect((await notes(page))[0]).toMatch(/^ENTER NOW #1/);
    expect(asked).toEqual([]);
  });
});

test.describe("on, Claude says take", () => {
  test.use({ serverEnv: on({ FAKE_CLAUDE_MODE: "take", FAKE_CLAUDE_DELAY: "3" }) });
  test("the setup shows at once as Pending, then Take with its reason, and the AI take alert needs the live rules to allow the setup", async ({ page }) => {
    await stubAlerts(page);
    await openApp(page, { start: true });
    await expect(enterRows(page)).toHaveCount(1);
    await expect(page.locator("#enterTable thead th").filter({ hasText: /^AI$/ })).toHaveCount(1);
    await expect(badge(page)).toHaveText("AI: Pending");
    await expect(page.locator("#enterTable tbody tr[data-k] .evidence").first()).toBeVisible(); // the Nexus evidence stays, separate
    await expect(badge(page)).toHaveText("AI: Take 82%", { timeout: 30000 });
    await expect(badge(page)).toHaveAttribute("title", /Fake take answer\. Risks: test risk/);
    // An AI take alert needs Nexus to allow the setup under the live rules (the killzone system). This London sweep is not live
    // any more, so the Nexus alert fires and the AI take alert fails closed: never one without the other's conditions.
    await expect.poll(() => notes(page), { timeout: 90000 }).toHaveLength(1);
    const n = await notes(page);
    expect(n[0]).toMatch(/^ENTER NOW #1/);
    await page.reload();
    await expect(badge(page)).toHaveText("AI: Take 82%", { timeout: 30000 });
    await page.waitForTimeout(1500);
    expect(await notes(page)).toEqual([]); // never a second AI alert for the same setup
  });
});

test.describe("on, Claude says skip", () => {
  test.use({ serverEnv: on({ FAKE_CLAUDE_MODE: "skip" }) });
  test("the setup stays in Enter now with its Nexus alert, the badge says Skip and no AI alert fires", async ({ page }) => {
    await stubAlerts(page);
    await openApp(page, { start: true });
    await expect(badge(page)).toHaveText(/AI: Skip/, { timeout: 30000 });
    await expect(enterRows(page)).toHaveCount(1);
    await expect(enterRows(page).first()).toContainText("ALGO");
    await page.waitForTimeout(3000);
    const n = await notes(page);
    expect(n).toHaveLength(1);
    expect(n[0]).toMatch(/^ENTER NOW #1/);
  });
});

test.describe("on, Claude is missing", () => {
  test.use({ serverEnv: on({ CLAUDE_BIN: "no-such-claude-executable" }) });
  test("the badge says Unavailable, the setup stays, and no AI alert fires", async ({ page }) => {
    await stubAlerts(page);
    await openApp(page, { start: true });
    await expect(badge(page)).toHaveText("AI: Unavailable", { timeout: 30000 });
    await expect(badge(page)).toHaveAttribute("title", /not found/);
    await expect(enterRows(page)).toHaveCount(1);
    await page.waitForTimeout(2000);
    expect((await notes(page)).filter((x) => x.startsWith("AI TAKE"))).toEqual([]);
  });
});

test.describe("on, Claude answers nonsense", () => {
  test.use({ serverEnv: on({ FAKE_CLAUDE_MODE: "garbage" }) });
  test("malformed output is Unavailable, never an approval", async ({ page }) => {
    await stubAlerts(page);
    await openApp(page, { start: true });
    await expect(badge(page)).toHaveText("AI: Unavailable", { timeout: 30000 });
    await expect(enterRows(page)).toHaveCount(1);
    await page.waitForTimeout(2000);
    expect((await notes(page)).filter((x) => x.startsWith("AI TAKE"))).toEqual([]);
  });
});

test.describe("on, a take below the threshold", () => {
  test.use({ serverEnv: on({ FAKE_CLAUDE_MODE: "take", FAKE_CLAUDE_CONFIDENCE: "0.5", NEXUS_AI_THRESHOLD: "0.7" }) });
  test("shows Take with its confidence but raises no AI alert", async ({ page }) => {
    await stubAlerts(page);
    await openApp(page, { start: true });
    await expect(badge(page)).toHaveText("AI: Take 50%", { timeout: 30000 });
    await page.waitForTimeout(3000);
    expect((await notes(page)).filter((x) => x.startsWith("AI TAKE"))).toEqual([]);
  });
});
