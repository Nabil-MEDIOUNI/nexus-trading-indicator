// The page reads the server's clock in the test world (PLAN.md Chapter 15, part 2: one clock for the server, the engine
// and the page). The server's mock clock rides on every answer as a cookie, web/fake-clock.js reads it, and a jump of
// the server's clock reaches an open page. A server that is not the test world has no clock to move.
const { test, expect } = require("./fixtures");

const START = 1772323200000; // 2026-03-01 00:00 UTC
const DAY = 86400000;

test.describe("in the test world", () => {
  // a stopped mock clock: "<mock ms>,<real ms when set>,<speed>"
  test.use({ serverEnv: { NEXUS_TEST_WORLD: "1", NEXUS_CLOCK: `${START},0,0` }, system: false });

  test("the page reads the server's clock and follows a jump while it is open", async ({ page, app, request }) => {
    const clock = await (await request.get(`${app.url}/api/clock`)).json();
    expect(clock).toMatchObject({ now: START, mock: true, speed: 0 });
    await page.goto(`${app.url}/`);
    expect(await page.evaluate(() => [Date.now(), new Date().getTime(), window.__mockClock])).toEqual([START, START, true]);

    const moved = await request.post(`${app.url}/api/test-world/clock`, { data: { at: START + DAY } });
    expect(moved.status()).toBe(200);
    // the page asks the clock every 2 seconds: within 5 it reads the new time, without a reload
    await expect.poll(() => page.evaluate(() => Date.now()), { timeout: 5000 }).toBe(START + DAY);

    await request.post(`${app.url}/api/test-world/clock`, { data: { at: START - DAY } });
    await expect.poll(() => page.evaluate(() => Date.now()), { timeout: 5000 }).toBe(START - DAY);
  });
});

test.describe("on any other server", () => {
  test.use({ system: false });

  test("there is no clock to move and the page reads the system's clock", async ({ page, app, request }) => {
    const moved = await request.post(`${app.url}/api/test-world/clock`, { data: { at: START } });
    expect(moved.status()).not.toBe(200);
    const clock = await (await request.get(`${app.url}/api/clock`)).json();
    expect(clock.mock).toBe(false);
    await page.goto(`${app.url}/`);
    const [now, mock] = await page.evaluate(() => [Date.now(), window.__mockClock || false]);
    expect(mock).toBe(false);
    expect(Math.abs(now - Date.now())).toBeLessThan(60000);
    const cookies = await page.context().cookies();
    expect(cookies.some((c) => c.name === "nexus_clock")).toBe(false);
  });
});
