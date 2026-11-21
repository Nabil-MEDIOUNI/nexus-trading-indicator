// The deciding test of level 1 (the goal sheet of the until-done task simulator-level1): the hardest real use. A locked game
// deals a blind day, he plays it from 07:00 to London through the page, reloads in the middle, switches the timeframe, reads
// all six tools and corrects one, then sits the exam over four more dealt days until level 2 opens on his path. No date is
// ever dealt twice. The round's candles are answered here from the saved ALGO day (the server's own cut past the moment is
// held by tests/test_simulator_blind.py, which fails on a deliberate break). The four other days are marked through the API:
// their candles are not in the saved data. Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-level1.spec.js
const { test, expect, ASOF, ALGO, seedReadable } = require("./fixtures");

test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01" } });

const UNITS = ["structure", "choch_bos", "ema", "fvg", "liquidity", "volume"];
const TF_KEY = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" };
const TF_MS = { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 };
const api = (page, method, path, body, headers = {}) => page.evaluate(async ([m, p, b, h]) => {
  const r = await fetch(p, { method: m, headers: { "Content-Type": "application/json", ...h }, body: b === undefined ? undefined : JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, path, body, headers]);

test("level 1 from the first blind day to level 2 open on the path", async ({ page, app }) => {
  test.setTimeout(600000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // five weekdays: Friday 18 September is the saved ALGO day, played through the page, dealt first
  seedReadable(app, { ALGO: ["2026-09-18"] });
  await page.route(/\/rounds\/[^/]+\/candles/, async (r) => {
    const u = new URL(r.request().url()), tf = u.searchParams.get("tf"), from = +u.searchParams.get("from"), to = +u.searchParams.get("to");
    const rows = (ALGO[TF_KEY[tf]] || []).filter((c) => c.time >= from && c.time + TF_MS[tf] <= to).map((c) => [c.time, c.open / 0.0905 * 100, c.high / 0.0905 * 100, c.low / 0.0905 * 100, c.close / 0.0905 * 100, c.volume]);
    await r.fulfill({ json: { candles: rows, forming: null } });
  });
  await page.goto(`/simulator?asof=${ASOF}`);
  const g = (await api(page, "POST", "/api/v1/games", { name: "Level one", style: "day" }, { "Idempotency-Key": "l1-game" })).body;
  let v = g.version;
  const put = async (part, value) => { const r = await api(page, "PUT", `/api/v1/games/${g.id}/config/${part}`, value, { "Idempotency-Key": `l1-${part}`, "If-Match": `"${v}"` }); expect(r.status).toBe(200); v = r.body.version; return r.body; };
  const now = await put("markets", { learning: ["ALGO"], test: ["AAVE"] });
  await put("chart", { ...now.config.chart, timeframes: ["5m", "15m", "1h", "4h", "1d"] });
  expect((await api(page, "POST", `/api/v1/games/${g.id}/lock`, {}, { "Idempotency-Key": "l1-lock", "If-Match": `"${v}"` })).status).toBe(200);

  // ---- day 1 through the page: Continue, to London, a reload, a timeframe switch, the six tools read, one corrected
  await page.goto(`/simulator/${g.id}?asof=${ASOF}`);
  await expect(page.locator('.sim-level[data-state="current"]')).toContainText("Market structure: 0 marks from 0 of 5 days, 0 right. It passes with 20 marks from 5 days, every one right");
  await page.locator('[data-sim="continue"]').click();
  await expect(page.locator("#simRoundTime")).toHaveText("07:00");
  await page.locator("#simRoundNext").click();
  await expect(page.locator("#simRoundTime")).toHaveText("08:00");
  await page.reload();
  await expect(page.locator("#simToolsH")).toHaveText("The tools at 08:00, on 15m");
  await page.locator('#simulatorBody .review-seg button[data-tf="1h"]').click();
  await expect(page.locator("#simToolsH")).toHaveText("The tools at 08:00, on 1H");
  const rows = page.locator("#simTools li[data-unit]");
  await expect(rows).toHaveCount(6);
  for (let i = 0; i < 6; i++) {
    if (i === 3) { // the gaps: he reads them otherwise
      await rows.nth(i).getByRole("button", { name: "Wrong" }).click();
      await rows.nth(i).locator("input").fill("the gap below was already filled");
      await rows.nth(i).locator("input").press("Enter");
    } else await rows.nth(i).getByRole("button", { name: "Right" }).click();
    await expect(rows.nth(i)).toContainText("Marked.");
  }
  await page.reload();
  await expect(page.locator("#simTools .sim-tool-done")).toHaveCount(6); // every mark kept

  // ---- four more blind days, the exam: each dealt day a date never dealt before, every unit marked on four timeframes
  // dates far from day 1: the days before it were on his 15m and 1H chart, so they are seen and never dealt blind (the design)
  const dates = ["2026-08-03", "2026-08-04", "2026-08-05", "2026-08-06", "2026-08-07"];
  seedReadable(app, { ALGO: ["2026-09-18", ...dates] });
  const first = (await api(page, "GET", `/api/v1/games/${g.id}/rounds`)).body.rounds[0];
  await api(page, "POST", `/api/v1/games/${g.id}/rounds/${first.id}/moves`, { to: first.end }, { "Idempotency-Key": "l1-end-1" }); // day 1 played to its end
  let n = 0;
  for (let d = 0; d < 4; d++) {
    const r = await api(page, "POST", `/api/v1/games/${g.id}/rounds`, { kind: "blind" }, { "Idempotency-Key": `l1-deal-${d}` });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    for (const unit of UNITS) for (const tf of ["5m", "15m", "1h", "4h", "1d"]) { // 4 days, 5 timeframes: 20 marks a unit, with day 1's 21
      n++;
      const m = await api(page, "POST", `/api/v1/games/${g.id}/rounds/${r.body.id}/reads`, { unit, tf, shown: `${tf} ${unit} reading`, verdict: "right", at: r.body.moment }, { "Idempotency-Key": `l1-mark-${n}` });
      expect(m.status, JSON.stringify(m.body)).toBe(201);
    }
    await api(page, "POST", `/api/v1/games/${g.id}/rounds/${r.body.id}/moves`, { to: r.body.end }, { "Idempotency-Key": `l1-end-${d + 2}` });
  }
  // the gaps were marked wrong on day 1, which is still one of their last 5 days: they do not hold yet. A sixth day passes them
  const gaps = (await api(page, "GET", `/api/v1/games/${g.id}/units`)).body.units.find((u) => u.unit === "fvg");
  expect([gaps.passed, gaps.days, gaps.readings, gaps.right]).toEqual([false, 5, 21, 20]);
  await page.goto(`/simulator/${g.id}?asof=${ASOF}`);
  await expect(page.locator('.sim-level[data-state="current"]')).toContainText("Fair value gaps: 21 marks from 5 of 5 days, 20 right. It passes with 20 marks from 5 days, every one right");
  const sixth = await api(page, "POST", `/api/v1/games/${g.id}/rounds`, { kind: "blind" }, { "Idempotency-Key": "l1-deal-6" });
  expect(sixth.status).toBe(201);
  expect((await api(page, "POST", `/api/v1/games/${g.id}/rounds/${sixth.body.id}/reads`, { unit: "fvg", tf: "5m", shown: "5m gaps reading", verdict: "right", at: sixth.body.moment }, { "Idempotency-Key": "l1-mark-gaps" })).status).toBe(201);
  const all = (await api(page, "GET", `/api/v1/games/${g.id}/rounds`)).body.rounds;
  expect(all.length).toBe(6);
  expect((await api(page, "POST", `/api/v1/games/${g.id}/rounds`, { kind: "blind" }, { "Idempotency-Key": "l1-deal-more" })).status).toBe(409); // six dates, six days: none dealt twice

  // ---- the path: level 1 mastered, level 2 open, Continue there
  await page.goto(`/simulator/${g.id}?asof=${ASOF}`);
  await expect(page.locator(".sim-path > .sim-level").first()).toContainText("Mastered");
  await expect(page.locator('.sim-level[data-state="current"]')).toHaveCount(1);
  await expect(page.locator('.sim-level[data-state="current"] h3')).toContainText("Reading");
  const units = (await api(page, "GET", `/api/v1/games/${g.id}/units`)).body;
  expect(units.level).toBe(2);
  expect(units.units.every((u) => u.passed)).toBe(true);

  // ---- after level 2: a unit whose marks miss comes back, named under level 1 on the path (a review, 2026-11-21)
  seedReadable(app, { ALGO: ["2026-09-18", ...dates, "2026-08-10"] });
  const seventh = await api(page, "POST", `/api/v1/games/${g.id}/rounds`, { kind: "blind" }, { "Idempotency-Key": "l1-deal-7" });
  expect(seventh.status).toBe(201);
  // a day dealt on level 2 asks for his plan before any mark (docs/simulator-level2-plan.md step 1)
  expect((await api(page, "POST", `/api/v1/games/${g.id}/rounds/${seventh.body.id}/leans`, { side: "up", sure: 2, words: "The weekly leans up.", at: seventh.body.moment }, { "Idempotency-Key": "l1-plan-7" })).status).toBe(201);
  expect((await api(page, "POST", `/api/v1/games/${g.id}/rounds/${seventh.body.id}/reads`, { unit: "structure", tf: "1h", shown: "1h structure is up.", verdict: "wrong", note: "it broke down at the open", at: seventh.body.moment }, { "Idempotency-Key": "l1-mark-back" })).status).toBe(201);
  await page.goto(`/simulator/${g.id}?asof=${ASOF}`);
  await expect(page.locator(".sim-path > .sim-level").first()).toContainText("Market structure comes back");
  await expect(page.locator(".sim-path > .sim-level").first()).toContainText("missed most on 1h");
  expect((await api(page, "GET", `/api/v1/games/${g.id}`)).body.level).toBe(2); // level 2 stays open
  expect(errors).toEqual([]);
});
