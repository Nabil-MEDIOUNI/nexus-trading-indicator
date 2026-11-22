// A blind day on its screen (docs/simulator-level1-plan.md step 3). A locked game's Continue deals a day and opens it: the
// Chart's chart, blind, its candles from the round's own route only (never /api/candles), no date anywhere on the page, the
// moment moved by one candle or to the next checkpoint, a reload back at the same moment. The round's route is answered here
// from the saved ALGO candles, cut at the moment the page asks for: the server's own cut is held by
// tests/test_simulator_blind.py. Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-round.spec.js
const { test, expect, ASOF, ALGO, seedReadable, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const controlAudit = require("./control-audit");

// a fresh Cockpit whose "today" puts 2026-09-18, the saved ALGO day, before the sealed months
test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01" } });

const TF_KEY = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" };
const TF_MS = { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000, "1w": 604800000 }; // 1w: the daily chart's context
const api = (page, method, path, body, headers = {}) => page.evaluate(async ([m, p, b, h]) => {
  const r = await fetch(p, { method: m, headers: { "Content-Type": "application/json", ...h }, body: b === undefined ? undefined : JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, path, body, headers]);

async function game(page) {
  const g = (await api(page, "POST", "/api/v1/games", { name: "Blind day", style: "day" }, { "Idempotency-Key": "round-game" })).body;
  let v = g.version;
  const put = async (part, value, key) => { const r = await api(page, "PUT", `/api/v1/games/${g.id}/config/${part}`, value, { "Idempotency-Key": key, "If-Match": `"${v}"` }); expect(r.status, `${part}: ${JSON.stringify(r.body)}`).toBe(200); v = r.body.version; return r.body; };
  const now = await put("markets", { learning: ["ALGO"], test: ["AAVE"] }, "rg-markets");
  await put("chart", { ...now.config.chart, timeframes: ["5m", "15m", "1h", "4h", "1d"] }, "rg-chart");
  const lk = await api(page, "POST", `/api/v1/games/${g.id}/lock`, {}, { "Idempotency-Key": "rg-lock", "If-Match": `"${v}"` });
  expect(lk.status).toBe(200);
  return g.id;
}

test("a blind day: Continue deals it, the chart reads only the round, no date, steps forward, a reload keeps the moment", async ({ page, app }) => {
  test.setTimeout(240000);
  seedReadable(app, { ALGO: ["2026-09-18"] });
  const asked = { round: [], other: [] }, errors = [];
  const day = 1789707600000; // 2026-09-18 07:00 Berlin (05:00 UTC)
  let moment = day; // the round's moment, as the server keeps it: the answers below are cut there, as the server cuts them
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/\/api\/v1\/games\/[^/]+\/rounds\/[^/]+\/candles/, async (r) => {
    const u = new URL(r.request().url()), tf = u.searchParams.get("tf"), from = +u.searchParams.get("from"), to = +u.searchParams.get("to");
    asked.round.push({ tf, to });
    const rows = (ALGO[TF_KEY[tf]] || []).filter((c) => c.time >= from && c.time <= to && c.time + TF_MS[tf] <= moment).map((c) => [c.time, c.open, c.high, c.low, c.close, c.volume]);
    await r.fulfill({ json: { round: "r", tf, moment: to, candles: rows, forming: null } });
  });
  page.on("request", (q) => { if (/\/api\/candles\?/.test(q.url()) && /\/rounds\//.test(page.url())) asked.other.push(q.url()); });
  await page.goto(`/simulator?asof=${ASOF}`);
  const gid = await game(page);
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  await page.locator('[data-sim="continue"]').click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${gid}/rounds/r\\d+`));
  await expect(page.locator("#simRoundTime")).toHaveText("07:00");
  await expect(page.locator("#simRoundChart canvas").first()).toBeVisible();
  await expect.poll(() => asked.round.length).toBeGreaterThan(0);
  // the chart reaches one candle past its end for the candle the moment is inside: the server cuts that answer at the moment
  expect(asked.round.every((x) => x.to <= moment + TF_MS[x.tf])).toBe(true);
  // no date on the page: no year, no month, no day of the month
  const text = await page.locator("#simulatorBody").innerText();
  expect(text).not.toMatch(/\b20\d\d\b|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b|\b18\b/);
  // the axis and the crosshair are drawn on a canvas, so their labels are read from the chart's own formatters: no year, no
  // month, no day of the month on any tick or on the crosshair (a fresh review, 2026-11-21: nothing tested them)
  const labels = await page.evaluate((t) => {
    const o = SimulatorRound.chart.chart.options(), sec = t / 1000;
    return [0, 1, 2, 3, 4].map((type) => o.timeScale.tickMarkFormatter(sec, type)).concat([o.localization.timeFormatter(sec)]);
  }, day);
  for (const l of labels) expect(l, `the label "${l}"`).not.toMatch(/\b20\d\d\b|'\d\d|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)|(^|\s)18(\s|$)/);
  expect(labels[5]).toBe("Fri 07:00"); // the crosshair: the weekday and the time
  // the next checkpoint: London, 08:00 Berlin
  await expect(page.locator("#simRoundNext")).toContainText("London, 08:00");
  moment = day + 60 * 60000;
  await page.locator("#simRoundNext").click();
  await expect(page.locator("#simRoundTime")).toHaveText("08:00");
  await page.reload();
  await expect(page.locator("#simRoundTime")).toHaveText("08:00"); // the moment is the server's
  await expect(page.locator('#simRoundChecks li[aria-current="step"]')).toHaveCount(1); // the next stop, marked
  moment = day + 75 * 60000;
  await page.locator("#simRoundStep").click(); // one 15 minute candle
  await expect(page.locator("#simRoundTime")).toHaveText("08:15");
  // what is on screen on 1H or lower is reported, never past the moment (a review, 2026-11-21: only the dealt date was seen)
  const view = page.waitForRequest((q) => /\/rounds\/[^/]+\/views$/.test(q.url()) && q.method() === "POST");
  await page.locator('#simulatorBody .review-seg button[data-tf="1h"]').click();
  await expect.poll(() => asked.round.some((x) => x.tf === "1h")).toBe(true);
  const stretch = (await view).postDataJSON();
  expect(stretch.tf).toBe("1h");
  expect(stretch.to).toBeLessThanOrEqual(moment);
  // on the daily chart one candle more stops at the next checkpoint, never runs the day out (a review, 2026-11-21)
  await page.locator('#simulatorBody .review-seg button[data-tf="1d"]').click();
  const next = await page.locator("#simRoundNextName").innerText();
  await page.locator("#simRoundStep").click();
  await expect(page.locator("#simRoundTime")).toHaveText(next.split(", ").pop());
  moment = day + 4 * 3600000; // After London, 11:00 Berlin, as the next stop said
  await page.locator('#simulatorBody .review-seg button[data-tf="1h"]').click();
  expect(asked.round.every((x) => x.to <= moment + TF_MS[x.tf])).toBe(true);
  expect(asked.other).toEqual([]); // never the market's own route while a round is on screen
  expect(errors).toEqual([]);
});

test("the day's screen on a phone and on the desk: nothing scrolls sideways, axe finds nothing, every control answers", async ({ page, app }) => {
  test.setTimeout(300000);
  seedReadable(app, { ALGO: ["2026-09-18"] });
  await page.route(/\/rounds\/[^/]+\/candles/, (r) => r.fulfill({ json: { candles: [], forming: null } }));
  await page.goto(`/simulator?asof=${ASOF}`);
  const gid = await game(page);
  const d = await api(page, "POST", `/api/v1/games/${gid}/rounds`, { kind: "blind" }, { "Idempotency-Key": "deal" });
  expect(d.status).toBe(201);
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/simulator/${gid}/rounds/${d.body.id}?asof=${ASOF}`);
    await expect(page.locator("#simRoundChart")).toBeVisible();
    expect(await hasHorizontalOverflow(page), `${w}px`).toBe(false);
    await expectNoViolations(page, `the day at ${w}px`);
  }
  expect(await controlAudit(page, ".sim-round-bar")).toEqual([]);
});

test("a day whose candles cannot be shown says so in words and deals another", async ({ page, app }) => {
  test.setTimeout(240000);
  seedReadable(app, { ALGO: ["2026-09-17", "2026-09-18"] });
  await page.route(/\/rounds\/[^/]+\/candles/, (r) => r.fulfill({ status: 409, json: { type: "/api/v1/problems/no-open-price", title: "This day has no price at 07:00", status: 409, detail: "Its history holds no candle in the day before 07:00, so its prices cannot be shown from the open. Deal another day." } }));
  await page.goto(`/simulator?asof=${ASOF}`);
  const gid = await game(page);
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  await page.locator('[data-sim="continue"]').click();
  await expect(page).toHaveURL(/\/rounds\/r\d+/);
  const first = page.url();
  await expect(page.locator("#simRoundNote")).toBeVisible();
  await expect(page.locator("#simRoundNote")).toContainText("no candle in the day before 07:00");
  await page.locator("#simRoundAnother").click();
  await expect.poll(() => page.url()).not.toBe(first); // this day ended, the next one dealt
  await expect(page).toHaveURL(/\/rounds\/r\d+/);
  const rounds = (await api(page, "GET", `/api/v1/games/${gid}/rounds`)).body.rounds;
  expect(rounds.length).toBe(2);
  expect(rounds[0].moment).toBe(rounds[0].end); // the first day ended at its 23:59
});

test("level 1 at a checkpoint: each tool's reading in words, a mark right, a mark wrong with his line, kept after a reload", async ({ page, app }) => {
  test.setTimeout(240000);
  seedReadable(app, { ALGO: ["2026-09-18"] });
  await page.route(/\/rounds\/[^/]+\/candles/, async (r) => {
    const u = new URL(r.request().url()), tf = u.searchParams.get("tf"), from = +u.searchParams.get("from"), to = +u.searchParams.get("to");
    const rows = (ALGO[TF_KEY[tf]] || []).filter((c) => c.time >= from && c.time + TF_MS[tf] <= to).map((c) => [c.time, c.open / 0.0905 * 100, c.high / 0.0905 * 100, c.low / 0.0905 * 100, c.close / 0.0905 * 100, c.volume]);
    await r.fulfill({ json: { candles: rows, forming: null } });
  });
  await page.goto(`/simulator?asof=${ASOF}`);
  const gid = await game(page);
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  await page.locator('[data-sim="continue"]').click();
  await expect(page.locator("#simTools")).toContainText("read at each checkpoint"); // 07:00: no checkpoint yet
  await page.locator("#simRoundNext").click(); // London, 08:00
  await expect(page.locator("#simToolsH")).toHaveText("The tools at 08:00, on 15m");
  const rows = page.locator("#simTools li[data-unit]");
  await expect(rows).toHaveCount(6);
  for (const t of await rows.allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]/);
  await expect(rows.first()).toContainText(/15m structure is (up|down|mixed)\./);
  await rows.nth(0).getByRole("button", { name: "Right" }).click();
  await expect(rows.nth(0)).toContainText("Marked.");
  await rows.nth(1).getByRole("button", { name: "Right" }).dblclick(); // a double click: one mark (a fresh review, 2026-11-21)
  await expect(rows.nth(1)).toContainText("Marked.");
  await rows.nth(2).getByRole("button", { name: "Wrong" }).click();
  await expect(rows.nth(2).getByRole("button", { name: "Wrong" })).toHaveAttribute("aria-expanded", "true");
  await rows.nth(2).getByRole("button", { name: "Save" }).click(); // an empty line is no wrong mark
  await expect(rows.nth(2).locator("input")).toHaveAttribute("aria-invalid", "true");
  await rows.nth(2).locator("input").fill("the channel is flat to me");
  await rows.nth(2).getByRole("button", { name: "Save" }).click();
  await expect(rows.nth(2)).toContainText("Marked.");
  await page.reload();
  await expect(page.locator("#simToolsH")).toHaveText("The tools at 08:00, on 15m");
  await expect(page.locator("#simTools .sim-tool-done")).toHaveCount(3); // the server kept the three marks
  const units = (await api(page, "GET", `/api/v1/games/${gid}/units`)).body.units;
  expect(units.find((u) => u.unit === "structure").right).toBe(1);
  expect(units.find((u) => u.unit === "choch_bos").readings).toBe(1); // the double click made one
  expect(units.find((u) => u.unit === "ema")).toMatchObject({ readings: 1, right: 0 });
});


// level 2 (docs/simulator-level2-plan.md step 1): a game reaches level 2 through the API (five exam days marked, then ended),
// and the next day waits at 07:00 and at each checkpoint for his read. The tools show only after it
test("level 2: the day waits for his read at 07:00 and at London, kept as given, the tools only after it", async ({ page, app }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const dates = ["2026-08-03", "2026-08-04", "2026-08-05", "2026-08-06", "2026-08-07"];
  seedReadable(app, { ALGO: dates });
  await page.route(/\/rounds\/[^/]+\/candles/, async (r) => {
    const u = new URL(r.request().url()), tf = u.searchParams.get("tf"), from = +u.searchParams.get("from"), to = +u.searchParams.get("to");
    const rows = (ALGO[TF_KEY[tf]] || []).filter((c) => c.time >= from && c.time + TF_MS[tf] <= to).map((c) => [c.time, c.open / 0.0905 * 100, c.high / 0.0905 * 100, c.low / 0.0905 * 100, c.close / 0.0905 * 100, c.volume]);
    await r.fulfill({ json: { candles: rows, forming: null } });
  });
  await page.goto(`/simulator?asof=${ASOF}`);
  const gid = await game(page);
  // the exam: five days, every tool marked right on four timeframes, each day then ended
  const marked = await page.evaluate(async ([g, units]) => {
    const post = (p, b, k) => fetch(p, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": k }, body: JSON.stringify(b) }).then((r) => r.json().then((j) => [r.status, j]));
    let n = 0;
    for (let d = 0; d < 5; d++) {
      const [st, r] = await post(`/api/v1/games/${g}/rounds`, { kind: "blind" }, `l2-deal-${d}`);
      if (st !== 201) return `deal ${st}`;
      for (const unit of units) for (const tf of ["5m", "15m", "1h", "4h"]) { n++; const [s] = await post(`/api/v1/games/${g}/rounds/${r.id}/reads`, { unit, tf, shown: "a reading", verdict: "right", at: r.moment }, `l2-mark-${n}`); if (s !== 201) return `mark ${s}`; }
      const [sm] = await post(`/api/v1/games/${g}/rounds/${r.id}/moves`, { to: r.end }, `l2-end-${d}`);
      if (sm !== 200) return `end ${sm}`;
    }
    return "ok";
  }, [gid, ["structure", "choch_bos", "ema", "fvg", "liquidity", "volume"]]);
  expect(marked).toBe("ok");
  expect((await api(page, "GET", `/api/v1/games/${gid}`)).body.level).toBe(2);
  seedReadable(app, { ALGO: [...dates, "2026-09-18"] });
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  await page.locator('[data-sim="continue"]').click();
  await expect(page.locator("#simReadH")).toHaveText("Your plan for the day");
  await expect(page.locator("#simRoundNext")).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator("#simRoundNextName")).toHaveText("Your read first");
  await page.locator("#simRoundNext").click({ force: true }); // a real click on the waiting button: nothing moves
  await expect(page.locator("#simRoundTime")).toHaveText("07:00");
  // nothing picked: the form says what is missing and goes to it
  await page.locator("#simReadGive").click();
  await expect(page.locator("#simReadErr")).toHaveText("Pick the side you lean to.");
  await expect(page.locator("#simReadSide")).toHaveAttribute("aria-invalid", "true");
  await page.locator('#simReadSide [data-side="up"]').click();
  await expect(page.locator("#simReadSide")).not.toHaveAttribute("aria-invalid", "true");
  await page.locator('#simReadSure [data-sure="2"]').click();
  await page.locator("#simReadGive").click();
  await expect(page.locator("#simReadErr")).toHaveText("Write the story and why you lean that way.");
  await expect(page.locator("#simReadWords")).toBeFocused();
  await expectNoViolations(page, "the read at 07:00");
  await page.locator("#simReadWords").fill("Weekly up, the daily pulled back into its gap. I lean up.");
  await page.locator("#simReadGive").click();
  await expect(page.locator("#simReadH")).toHaveText("Your reads today");
  await expect(page.locator(".sim-read-list li")).toHaveCount(1);
  await expect(page.locator(".sim-read-list li").first()).toContainText("07:00 Up, fairly sure");
  // the mirror's read, written before his and shown only now: its side, its share and what it went by
  await expect(page.locator(".sim-read-list li").first().locator(".sim-mirror")).toContainText(/^The mirror read (up|down|neither) before you, 33%\. (The same as yours|Not the same as yours)\. You had no reads yet, so every side was even\.$/);
  await expect(page.locator("#simRoundNextName")).toHaveText("To London, 08:00");
  await page.locator("#simRoundNext").click();
  await expect(page.locator("#simReadH")).toHaveText("Your read at 08:00");
  await expect(page.locator("#simReadH")).toBeFocused(); // the buttons wait now: the keyboard is taken to the read
  await expect(page.locator("#simTools")).toContainText("They show once your read is given.");
  // a reload keeps the given read and still waits for this one
  await page.reload();
  await expect(page.locator("#simReadH")).toHaveText("Your read at 08:00");
  await expect(page.locator("#simRoundNext")).toHaveAttribute("aria-disabled", "true");
  await page.locator('#simReadSide [data-side="down"]').click();
  await page.locator('#simReadSure [data-sure="3"]').click();
  await page.locator("#simReadGive").click(); // a checkpoint's words may be empty
  await expect(page.locator(".sim-read-list li")).toHaveCount(2);
  await expect(page.locator(".sim-read-list li").nth(1)).toContainText("08:00 Down, sure");
  await expect(page.locator(".sim-read-list li").nth(1).locator(".sim-mirror")).toContainText(/It went by the sides of your one read so far\.$/);
  await expect(page.locator("#simToolsH")).toHaveText("The tools at 08:00, on 15m");
  const r = (await api(page, "GET", `/api/v1/games/${gid}/rounds`)).body.rounds.pop();
  expect(r.leans.map((x) => [x.side, x.sure, x.words])).toEqual([["up", 2, "Weekly up, the daily pulled back into its gap. I lean up."], ["down", 3, ""]]);
  for (const t of await page.locator(".sim-read").allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]/);
  expect(await controlAudit(page, ".sim-read")).toEqual([]);
  // the path: level 2's one unit, reading, with its counts against the bar and what still misses (step 4)
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  const lvl2 = page.locator('.sim-level[data-state="current"]');
  await expect(lvl2).toContainText(/Reading: [0-2] of 100 checkpoints read, from [01] of 20 days\./);
  await expect(lvl2).toContainText("No day has come back yet.");
  await expect(lvl2).toContainText(/Still missing: \d+ more checkpoints read, \d+ more days played, 40 more checkpoints on days that come back, 8 more days that come back/);
  for (const t of await lvl2.allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]/);
  expect(errors).toEqual([]);
});

// level 3 (docs/simulator-level3-plan.md step 5): a game brought to level 3 by cockpit/e2e/level3-game.py (the days a player
// would have played, written as the server writes them). One real ALGO day: his plan, a position by the form at the
// price the panel shows, its lines on the chart, a reload, the day run to its end, its result in words
test("level 3: a position placed by the form, drawn on the chart, kept after a reload, its result once the day is over", async ({ page, app }) => {
  test.setTimeout(600000);
  const { execFileSync } = require("child_process");
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  seedReadable(app, { ALGO: ["2024-01-08"] });
  await page.goto(`/simulator?asof=${ASOF}`);
  const gid = await game(page);
  execFileSync("python", [require("path").join(__dirname, "level3-game.py"), app.dir, gid], { stdio: "pipe" });
  // the day's real candles in the test server's own store (the history read only): the entry, the result, the chart
  execFileSync("python", [require("path").join(__dirname, "seed-candles.py"), app.dir, "ALGO", "2024-01-08"], { stdio: "pipe" });
  expect((await api(page, "GET", `/api/v1/games/${gid}`)).body.level).toBe(3);
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  await page.locator('[data-sim="continue"]').click();
  await expect(page.locator("#simReadH")).toHaveText("Your plan for the day");
  await page.locator('#simReadSide [data-side="up"]').click();
  await page.locator('#simReadSure [data-sure="2"]').click();
  await page.locator("#simReadWords").fill("The daily leans up from its gap.");
  await page.locator("#simReadGive").click();
  // three candles on, away from 07:00, where the day's scale makes every price 100 and a wrong price could not be told
  const pos = page.locator("#simPos");
  for (const t of ["07:15", "07:30"]) {
    await page.locator("#simRoundStep").click();
    await expect(page.locator("#simRoundTime")).toHaveText(t);
  }
  // the last step with the round's candles held back: until 07:45's own price is in, the panel is busy, shows no price of
  // 07:30 and takes no Place (it once showed 07:30's price with Place live, and the stop landed above the 07:45 entry)
  await expect(pos).not.toHaveAttribute("aria-busy", "true");
  const old = await pos.getAttribute("data-price"); // 07:30's price, with a side picked: its Now line is on the chart
  await page.locator('#simPosSide [data-pos-side="long"]').click();
  expect(await page.evaluate(() => SimulatorRound.chart.state.levels.map((l) => l.kind))).toEqual(["entry"]);
  await page.route(/\/rounds\/[^/]+\/candles/, async (r) => { await new Promise((res) => setTimeout(res, 1500)); await r.continue(); });
  await page.locator("#simRoundStep").click();
  await expect(page.locator("#simRoundTime")).toHaveText("07:45");
  await expect(pos).toHaveAttribute("aria-busy", "true");
  expect(await pos.getAttribute("data-price")).toBeNull();
  await expect(page.locator("#simPosPlace")).toHaveAttribute("aria-disabled", "true");
  // nothing of 07:30 readable or usable: the price line names 07:45, no line on the chart, no key or click in the panel
  await expect(page.locator("#simPosPrice")).toHaveText("Reading the price at 07:45.");
  expect(await page.locator("#simPos").innerText()).not.toContain(`The price now: ${old}`);
  expect(await page.evaluate(() => SimulatorRound.chart.state.levels.length)).toBe(0);
  expect(await pos.evaluate((el) => el.inert)).toBe(true);
  await expect(pos).not.toHaveAttribute("aria-busy", "true");
  await page.unroute(/\/rounds\/[^/]+\/candles/);
  await expect(pos).toHaveAttribute("data-moment", String(Date.UTC(2024, 0, 8, 6, 45))); // 07:45 Berlin
  // the position's panel: a form at the price of the moment, the risk and the target said in R before Place
  await expect(page.locator("#simPosH")).toHaveText("Your position");
  await expect(pos).toHaveAttribute("data-price", /^\d+(\.\d+)?$/);
  const price = Number(await pos.getAttribute("data-price"));
  expect(price).not.toBe(100); // the 07:45 close, a price the entry must match to the cent
  await page.locator('#simPosSide [data-pos-side="long"]').click();
  // the prices as the chart shows them: a coin under one cent keeps its stop, never the 1e-7 form (a review, B3)
  expect(await page.evaluate(() => [SimulatorRound.priceText(101.378, true), SimulatorRound.priceText(0.0815, false), SimulatorRound.priceText(0.0000012345, false), SimulatorRound.priceText(64123.456, false)])).toEqual(["101.38", "0.0815", "0.0000012345", "64123.46"]);
  // with the keyboard or a phone: the same draft by the form, its lines on the chart and its plan in R
  await page.locator("#simPosStop").fill(String(Math.round(price * 0.99 * 100) / 100));
  await page.locator("#simPosTarget").fill(String(Math.round(price * 1.02 * 100) / 100));
  await expect(page.locator("#simPosPlan")).toContainText(/^Risk (0\.9\d|1\.0\d)% of the price\. Target 2\.0 R\.$/); // a 1% stop, rounded to the cent
  expect(await page.evaluate(() => SimulatorRound.chart.state.levels.map((l) => [l.kind, l.price]))).toEqual([["entry", price], ["stop", Math.round(price * 0.99 * 100) / 100], ["target", Math.round(price * 1.02 * 100) / 100]].map(([k, v], i) => [k, i ? v : expect.any(Number)]));
  await page.locator("#simPosStop").fill("");
  await page.locator("#simPosTarget").fill("");
  expect(await page.evaluate(() => SimulatorRound.chart.state.levels.map((l) => l.kind))).toEqual(["entry"]);
  // on the chart with the mouse: a click for the stop, one for the target, then the target's line dragged (a review, B1)
  await page.locator("#simRoundChart").scrollIntoViewIfNeeded(); // the steps scrolled the page down to their button
  const box = await page.locator("#simRoundChart").boundingBox();
  const yOf = (p) => page.evaluate((v) => SimulatorRound.chart.yOfPrice(v), p);
  const x = box.x + box.width * 0.4;
  // a drag still pans, a press on the price axis keeps its use: neither sets a value (a review, N1)
  await page.mouse.move(x, box.y + (await yOf(price * 0.995)));
  await page.mouse.down();
  await page.mouse.move(x + 120, box.y + (await yOf(price * 0.995)), { steps: 6 });
  await page.mouse.up();
  await page.mouse.click(box.x + box.width - 10, box.y + (await yOf(price * 0.995)));
  await expect(page.locator("#simPosStop")).toHaveValue("");
  await page.mouse.click(x, box.y + (await yOf(price * 0.995)));
  await expect(page.locator("#simPosStop")).toHaveValue(/^\d+(\.\d+)?$/);
  await page.mouse.click(x, box.y + (await yOf(price * 1.01)));
  await expect(page.locator("#simPosTarget")).toHaveValue(/^\d+(\.\d+)?$/);
  // each value is the price under the pointer, within two pixels (a header or a border inside the box would shift it)
  const px = await page.evaluate(() => Math.abs(SimulatorRound.chart.priceOf(100) - SimulatorRound.chart.priceOf(101)));
  expect(Math.abs(Number(await page.locator("#simPosStop").inputValue()) - price * 0.995)).toBeLessThanOrEqual(2 * px + 0.005);
  expect(Math.abs(Number(await page.locator("#simPosTarget").inputValue()) - price * 1.01)).toBeLessThanOrEqual(2 * px + 0.005);
  const before = Number(await page.locator("#simPosTarget").inputValue());
  await page.mouse.move(x, box.y + (await yOf(before)));
  await page.mouse.down();
  await page.mouse.move(x, box.y + (await yOf(price * 1.012)), { steps: 5 });
  await page.mouse.up();
  const after = Number(await page.locator("#simPosTarget").inputValue());
  expect(after).toBeGreaterThan(before); // the line moved up, and the form with it
  expect(await page.evaluate(() => SimulatorRound.chart.state.levels.map((l) => l.kind))).toEqual(["entry", "stop", "target"]);
  await expect(page.locator("#simPosPlan")).toContainText(/^Risk 0\.\d+% of the price\. Target \d\.\d R\.$/);
  await expectNoViolations(page, "the position's form");
  expect(await controlAudit(page, "#simPos")).toEqual([]);
  await page.locator("#simPosPlace").click();
  // the entry is the price the panel showed: the close of the last minute by the moment (a review, N8)
  await expect(page.locator("#simPosNow")).toContainText(new RegExp(`^Long from ${String(price).replace(".", "\\.")}, stop \\d+(\\.\\d+)?, target \\d+(\\.\\d+)? \\(\\d\\.\\d R\\)\\.`));
  await expect(page.locator("#simPosNow")).toContainText("The R is measured from the fill");
  expect(await page.evaluate(() => SimulatorRound.chart.state.levels.length)).toBe(3); // entry, stop, target
  await page.reload();
  await expect(page.locator("#simPosNow")).toContainText(/^Long from /);
  // the day to its end through the API, with his read at each stop, then the result on the page
  const r0 = (await api(page, "GET", `/api/v1/games/${gid}/rounds`)).body.rounds.pop();
  let n = 0;
  for (const at of r0.stops.filter((s) => s > r0.moment)) {
    expect((await api(page, "POST", `/api/v1/games/${gid}/rounds/${r0.id}/moves`, { to: at }, { "Idempotency-Key": `m${++n}` })).status).toBe(200);
    expect((await api(page, "POST", `/api/v1/games/${gid}/rounds/${r0.id}/leans`, { side: "neither", sure: 1, words: "", at }, { "Idempotency-Key": `l${n}` })).status).toBe(201);
  }
  expect((await api(page, "POST", `/api/v1/games/${gid}/rounds/${r0.id}/moves`, { to: r0.end }, { "Idempotency-Key": "end" })).status).toBe(200);
  await page.reload();
  await expect(page.locator(".sim-pos-done li").first()).toContainText(/^\d\d:\d\d Long: (Target, \d\.\d+ R|Stop, -\d\.\d+ R|No trade: .+|Still open after the weeks played)/);
  for (const t of await page.locator("#simPos").allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]/);
  // the path: level 3's unit, its days and trades against the bar
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  const lvl3 = page.locator('.sim-level[data-state="current"]');
  await expect(lvl3).toContainText(/Deciding: 1 of 40 days played, [01] of 30 trades with a result\./);
  await expect(lvl3).toContainText("Still missing: 39 more days played");
  for (const t of await lvl3.allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]/);
  expect(errors).toEqual([]);
});

// level 4 step 1b: on a level 4 day the position's form asks his why (the tools he used, his words, how sure), each part
// said on its own field when missing, kept with the position and shown back after a reload. At a phone's width
test("level 4: his why with the position, each part asked on its field, kept after a reload, at a phone's width", async ({ page, app }) => {
  test.setTimeout(600000);
  const { execFileSync } = require("child_process");
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  seedReadable(app, { ALGO: ["2024-01-08"] });
  await page.goto(`/simulator?asof=${ASOF}`);
  const gid = await game(page);
  execFileSync("python", [require("path").join(__dirname, "level3-game.py"), app.dir, gid, "4"], { stdio: "pipe" });
  execFileSync("python", [require("path").join(__dirname, "seed-candles.py"), app.dir, "ALGO", "2024-01-08"], { stdio: "pipe" });
  expect((await api(page, "GET", `/api/v1/games/${gid}`)).body.level).toBe(4);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  await page.locator('[data-sim="continue"]').click();
  await page.locator('#simReadSide [data-side="up"]').click();
  await page.locator('#simReadSure [data-sure="2"]').click();
  await page.locator("#simReadWords").fill("The daily leans up from its gap.");
  await page.locator("#simReadGive").click();
  const pos = page.locator("#simPos");
  await expect(pos).toHaveAttribute("data-price", /^\d+(\.\d+)?$/);
  await expect(page.locator("#simPosTools button")).toHaveCount(6);
  expect(await hasHorizontalOverflow(page)).toBe(false); // six tools wrap on a phone
  const price = Number(await pos.getAttribute("data-price"));
  await page.locator('#simPosSide [data-pos-side="long"]').click();
  await page.locator("#simPosStop").fill(String(Math.round(price * 0.99 * 100) / 100));
  await page.locator("#simPosTarget").fill(String(Math.round(price * 1.02 * 100) / 100));
  // each part missing in turn: said in words, on its field, the focus there
  await page.locator("#simPosPlace").click();
  await expect(page.locator("#simPosErr")).toHaveText("Pick the tools you used.");
  await expect(page.locator("#simPosTools")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#simPosTools button").first()).toBeFocused();
  await page.locator('#simPosTools [data-pos-tool="liquidity"]').click();
  await page.locator('#simPosTools [data-pos-tool="structure"]').click();
  await page.locator('#simPosTools [data-pos-tool="ema"]').click();
  await page.locator('#simPosTools [data-pos-tool="ema"]').click(); // on, then off again
  await expect(page.locator('#simPosTools [aria-pressed="true"]')).toHaveCount(2);
  await page.locator("#simPosPlace").click();
  await expect(page.locator("#simPosErr")).toHaveText("Say how sure you are.");
  await expect(page.locator("#simPosSure button").first()).toBeFocused();
  await page.locator('#simPosSure [data-pos-sure="2"]').click();
  await page.locator("#simPosPlace").click();
  await expect(page.locator("#simPosErr")).toHaveText("Write your why.");
  await expect(page.locator("#simPosWhy")).toBeFocused();
  const words = "The sweep of the Asia low, then a higher low on the 5m. My stop under the sweep.";
  await page.locator("#simPosWhy").fill(words);
  await expectNoViolations(page, "the why's form");
  expect(await controlAudit(page, "#simPos")).toEqual([]);
  await page.locator("#simPosPlace").click();
  // the questions about it (level 4 step 2): three, one on what would have made him skip, the day waiting for them
  await expect(page.locator("#simAskForm label")).toHaveCount(3);
  await expect(page.locator("#simAskForm")).toContainText("What would have made you skip this?");
  await expect(page.locator("#simRoundNextName")).toHaveText("Your answers first");
  await expect(page.locator("#simRoundNext")).toHaveAttribute("aria-disabled", "true");
  await page.locator("#simAsk0").fill("The sweep of the Asia low.");
  await page.reload(); // half written answers stay through a reload, in this tab (a review of step 2, N5)
  await expect(page.locator("#simAsk0")).toHaveValue("The sweep of the Asia low.");
  await page.locator("#simAsk2").fill("A close back under the low.");
  await page.locator("#simAskGive").click();
  await expect(page.locator("#simAskErr")).toHaveText("Answer each question, in a few words at least.");
  await expect(page.locator("#simAsk1")).toBeFocused();
  await page.locator("#simAsk1").fill("The 1H for the context, the 5m for the entry.");
  await expectNoViolations(page, "the questions");
  expect(await hasHorizontalOverflow(page)).toBe(false);
  await page.locator("#simAskGive").click();
  await expect(page.locator("#simPosNow")).toContainText(/^Long from /);
  await expect(page.locator("#simPosH")).toBeFocused();
  await expect(page.locator(".sim-answers dd")).toHaveText(["The sweep of the Asia low.", "The 1H for the context, the 5m for the entry.", "A close back under the low."]);
  await expect(page.locator("#simRoundNext")).not.toHaveAttribute("aria-disabled", "true");
  await expect(page.locator("#simPosWhyNow")).toHaveText(`Your why: ${words}`);
  const placed = JSON.parse(require("fs").readFileSync(require("path").join(app.dir, "simulator", gid, "events.jsonl"), "utf8").trim().split("\n").filter((l) => l.includes('"round.placed"')).pop());
  expect(placed.data.why).toEqual({ tools: ["liquidity", "structure"], words, sure: 2 });
  await page.reload();
  await expect(page.locator("#simPosWhyNow")).toHaveText(`Your why: ${words}`);
  await expect(page.locator(".sim-answers dd")).toHaveCount(3); // his answers stay, after a reload too
  expect(await hasHorizontalOverflow(page)).toBe(false);
  for (const t of await page.locator("#simPos").allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]/);
  expect(errors).toEqual([]);
});

// a review of 1b, B4: a skip on a level 4 day sends the same tools and sureness, its words as the why
test("level 4: a skip carries his why, each missing part said on its field", async ({ page, app }) => {
  test.setTimeout(600000);
  const { execFileSync } = require("child_process");
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  seedReadable(app, { ALGO: ["2024-01-08"] });
  await page.goto(`/simulator?asof=${ASOF}`);
  const gid = await game(page);
  execFileSync("python", [require("path").join(__dirname, "level3-game.py"), app.dir, gid, "4"], { stdio: "pipe" });
  execFileSync("python", [require("path").join(__dirname, "seed-candles.py"), app.dir, "ALGO", "2024-01-08"], { stdio: "pipe" });
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  await page.locator('[data-sim="continue"]').click();
  await page.locator('#simReadSide [data-side="neither"]').click();
  await page.locator('#simReadSure [data-sure="1"]').click();
  await page.locator("#simReadWords").fill("Nothing clear at the open.");
  await page.locator("#simReadGive").click();
  await expect(page.locator("#simSkipWords")).toBeVisible();
  await expect(page.locator('label[for="simSkipWords"]')).toContainText("kept as your why");
  const words = "No sweep of the Asia low yet, and the hour is flat.";
  await page.locator("#simSkipWords").fill(words);
  await page.locator("#simSkipGive").click();
  await expect(page.locator("#simPosErr")).toHaveText("Pick the tools you used.");
  await expect(page.locator("#simPosTools button").first()).toBeFocused();
  await page.locator('#simPosTools [data-pos-tool="liquidity"]').click();
  await page.locator("#simSkipGive").click();
  await expect(page.locator("#simPosErr")).toHaveText("Say how sure you are.");
  await page.locator('#simPosSure [data-pos-sure="3"]').click();
  await page.locator("#simSkipGive").click();
  // the skip's two questions before anything else
  await expect(page.locator("#simAskForm label")).toHaveCount(2);
  await page.locator("#simAsk0").fill("A sweep and a close back.");
  await page.locator("#simAsk1").fill("The 15m.");
  await page.locator("#simAskGive").click();
  await expect(page.locator("#simPosNote")).toHaveText("Skipped here. Move the day on to take a position.");
  const skipped = JSON.parse(require("fs").readFileSync(require("path").join(app.dir, "simulator", gid, "events.jsonl"), "utf8").trim().split("\n").filter((l) => l.includes('"round.skipped"')).pop());
  expect(skipped.data.why).toEqual({ tools: ["liquidity"], words, sure: 3 });
  expect(skipped.data.words).toBe(words);
  expect(errors).toEqual([]);
});

// level 4 step 3: the lesson talk under a decision whose result is shown, with Claude's stand-in (e2e/fake-claude.py)
test.describe("the lesson talk", () => {
  test.use({ serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: require("path").join(__dirname, "fake-claude.py") } });
  test("level 4: after the result he talks it through, Claude answers, a slow answer is stopped, a new version keeps the old", async ({ page, app }) => {
    test.setTimeout(600000);
    const { execFileSync } = require("child_process");
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    seedReadable(app, { ALGO: ["2024-01-08"] });
    await page.goto(`/simulator?asof=${ASOF}`);
    const gid = await game(page);
    execFileSync("python", [require("path").join(__dirname, "level3-game.py"), app.dir, gid, "4"], { stdio: "pipe" });
    execFileSync("python", [require("path").join(__dirname, "seed-candles.py"), app.dir, "ALGO", "2024-01-08"], { stdio: "pipe" });
    await page.goto(`/simulator/${gid}?asof=${ASOF}`);
    await page.locator('[data-sim="continue"]').click();
    await page.waitForURL(/rounds\/r\d+/); // the round opens after the click
    const rid = page.url().match(/rounds\/(r\d+)/)[1];
    await page.locator('#simReadSide [data-side="up"]').click();
    await page.locator('#simReadSure [data-sure="2"]').click();
    await page.locator("#simReadWords").fill("The daily leans up.");
    await page.locator("#simReadGive").click();
    const pos = page.locator("#simPos");
    await expect(pos).toHaveAttribute("data-price", /^\d+(\.\d+)?$/);
    const price = Number(await pos.getAttribute("data-price"));
    await page.locator('#simPosSide [data-pos-side="long"]').click();
    await page.locator("#simPosStop").fill(String(Math.round(price * 0.995 * 100) / 100));
    await page.locator("#simPosTarget").fill(String(Math.round(price * 1.01 * 100) / 100));
    await page.locator('#simPosTools [data-pos-tool="liquidity"]').click();
    await page.locator('#simPosSure [data-pos-sure="2"]').click();
    await page.locator("#simPosWhy").fill("The sweep of the Asia low.");
    await page.locator("#simPosPlace").click();
    for (let i = 0; i < 3; i++) await page.locator(`#simAsk${i}`).fill(`My answer ${i + 1}.`);
    await page.locator("#simAskGive").click();
    await expect(page.locator("#simPosNow")).toBeVisible();
    // the day run out, his read at each checkpoint
    let r = (await api(page, "GET", `/api/v1/games/${gid}/rounds/${rid}`)).body;
    for (const at of r.stops.filter((x) => x > r.moment)) {
      expect((await api(page, "POST", `/api/v1/games/${gid}/rounds/${rid}/moves`, { to: at }, { "Idempotency-Key": `m${at}` })).status).toBe(200);
      expect((await api(page, "POST", `/api/v1/games/${gid}/rounds/${rid}/leans`, { side: "neither", sure: 1, words: "", at }, { "Idempotency-Key": `l${at}` })).status).toBe(201);
    }
    expect((await api(page, "POST", `/api/v1/games/${gid}/rounds/${rid}/moves`, { to: r.end }, { "Idempotency-Key": "end" })).status).toBe(200);
    await page.reload();
    const talk = page.locator(".sim-talk").first();
    await expect(talk.locator("h4")).toHaveText("The lesson talk");
    const box = talk.locator("textarea");
    await box.fill("Why did my stop sit there?");
    await talk.locator('.sim-talk-form button[type="submit"]').click();
    await expect(talk.locator(".sim-talk-list li")).toHaveCount(2);
    await expect(talk.locator(".sim-talk-list li b")).toHaveText(["You", "Claude"]);
    await expect(talk.locator(".sim-talk-claude span")).toContainText("where the story is wrong");
    // a slow answer, stopped: his words kept, said in one line
    await page.locator(".sim-talk textarea").first().fill("Please wait long before you answer.");
    await page.locator(".sim-talk").first().locator('.sim-talk-form button[type="submit"]').click();
    await expect(page.locator(".sim-talk").first().locator("[data-talk-stop]")).toBeVisible();
    await expect(page.locator(".sim-talk").first().locator("[data-talk-status]")).toHaveText("Claude is answering.");
    await page.locator(".sim-talk").first().locator("[data-talk-stop]").click();
    await expect(page.locator(".sim-talk").first().locator("[data-talk-status]")).toHaveText("Stopped. Your words are kept, Claude's answer was not.");
    // a new version, the old one kept
    await page.locator(".sim-talk-new summary").first().click();
    await page.locator(".sim-talk-new input").first().fill("I read the sweep wrong the first time.");
    await page.locator(".sim-talk-new button").first().click();
    await expect(page.locator(".sim-talk-version").first()).toContainText("Version 2, replacing version 1: I read the sweep wrong the first time.");
    await expectNoViolations(page, "the lesson talk");
    expect(await hasHorizontalOverflow(page)).toBe(false);
    for (const t of await page.locator(".sim-talk").allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]/);
    expect(errors).toEqual([]);
  });
});

