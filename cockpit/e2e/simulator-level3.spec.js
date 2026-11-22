// The deciding test of level 3 (docs/simulator-level3-plan.md step 6): the hardest real use. A game on level 3 plays a real
// ALGO day through the page at a phone's width: his plan at 07:00 and a skip there, his read at the next checkpoint, a
// position typed in the form, refused once because the day moved on in another tab, then placed, never moved after, kept
// through a reload, and its result once the day passed its exit. Then a made-up player plays through the API until level 4
// opens: at each checkpoint he leans with the 1H EMA the mirror read, and at the first he trades it (a 0.4% stop, a 1.5 R
// target) or skips when it reads neither. Every round answer the page or the API gets is kept: a result in one whose moment
// has not passed its exit minute fails the test. The candles are the real ones, copied from the Kraken history (opened read
// only) into the test server's own store.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-level3.spec.js
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { test, expect, ASOF, seedReadable } = require("./fixtures");

// a repeat waits 30 days after his last read of the day, on the real clock of the events: the server's today is 40 days on
const LATER = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
test.use({ system: false, serverEnv: { NEXUS_TODAY: LATER } });

const M = 60000;
// the weekdays of January to May 2024: ALGO's history holds them, and their candles are copied with 8 days after the last
const DATES = [];
for (let t = Date.UTC(2024, 0, 8); t < Date.UTC(2024, 5, 1); t += 86400000) { const d = new Date(t).getUTCDay(); if (d && d < 6) DATES.push(new Date(t).toISOString().slice(0, 10)); }

async function call(page, method, url, body, key, match) {
  const headers = { "Content-Type": "application/json" };
  if (key) headers["Idempotency-Key"] = key;
  if (match) headers["If-Match"] = match;
  const r = await page.request.fetch(url, { method, headers, data: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status(), body: await r.json().catch(() => null) };
}
const events = (app, gid) => fs.readFileSync(path.join(app.dir, "simulator", gid, "events.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));

async function game(page) {
  const g = (await call(page, "POST", "/api/v1/games", { name: "Deciding", style: "day" }, "deciding-new")).body;
  let v = g.version;
  const put = async (part, value) => { const r = await call(page, "PUT", `/api/v1/games/${g.id}/config/${part}`, value, `deciding-${part}`, `"${v}"`); expect(r.status, JSON.stringify(r.body)).toBe(200); v = r.body.version; return r.body; };
  const now = await put("markets", { learning: ["ALGO"], test: ["AAVE"] });
  await put("blindness", { ...now.config.blindness, repeat_pct: 30 });
  expect((await call(page, "POST", `/api/v1/games/${g.id}/lock`, {}, "deciding-lock", `"${v}"`)).status).toBe(200);
  return g.id;
}

// a result never reaches anyone before the day has passed its exit: its minute closed by the answer's moment, or the day over
function resultsInTime(seen) {
  const bad = [];
  for (const body of seen) {
    for (const v of [body, ...((body && body.rounds) || [])]) {
      if (!v || !Array.isArray(v.positions) || typeof v.moment !== "number") continue;
      for (const p of v.positions) if (p.result && !(p.result.closed_at + M <= v.moment || v.moment >= v.end)) bad.push(`${v.id} at ${v.moment}: ${JSON.stringify(p.result)}`);
    }
  }
  return bad;
}

test("level 3 from a day on a phone to level 4 open, no result before its exit, no position moved", async ({ page, app }) => {
  test.setTimeout(2400000);
  const errors = [], seen = [], bodies = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (res) => {
    if (!/\/api\/v1\/games\/[^/]+\/rounds/.test(res.url()) || /\/candles/.test(res.url())) return;
    bodies.push(res.json().then((j) => seen.push(j), () => null));
  });
  seedReadable(app, { ALGO: DATES });
  execFileSync("python", [path.join(__dirname, "seed-candles.py"), app.dir, "ALGO", DATES[0], "2024-06-08"], { stdio: "pipe" });
  await page.goto(`/simulator?asof=${ASOF}`);
  const gid = await game(page);
  execFileSync("python", [path.join(__dirname, "level3-game.py"), app.dir, gid], { stdio: "pipe" });
  expect((await call(page, "GET", `/api/v1/games/${gid}`)).body.level).toBe(3);

  // ---- a day through the page, at a phone's width: the form is the way in
  await page.setViewportSize({ width: 390, height: 844 });
  const dealt = await call(page, "POST", `/api/v1/games/${gid}/rounds`, { kind: "blind" }, "a-page-day");
  expect(dealt.status, JSON.stringify(dealt.body)).toBe(201);
  const rid = dealt.body.id, stops = dealt.body.stops;
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  await page.locator('[data-sim="continue"]').click();
  await expect(page.locator("#simReadH")).toHaveText("Your plan for the day");
  await page.locator('#simReadSide [data-side="up"]').click();
  await page.locator('#simReadSure [data-sure="2"]').click();
  await page.locator("#simReadWords").fill("The daily leans up. Nothing to take at the open.");
  await page.locator("#simReadGive").click();
  // a skip at 07:00 with his words: said in place of the form, the focus on the panel
  const pos = page.locator("#simPos");
  await expect(pos).not.toHaveAttribute("aria-busy", "true");
  await page.locator("#simSkipWords").fill("No level under the price yet.");
  await page.locator("#simSkipGive").click();
  await expect(page.locator("#simPosNote")).toHaveText("Skipped here. Move the day on to take a position.");
  await expect(page.locator("#simPosH")).toBeFocused();
  await expect(page.locator("#simPosForm")).toHaveCount(0);
  await page.reload(); // the skip is the round's own: a reload says it, never a form that could only be refused
  await expect(page.locator("#simPosNote")).toHaveText("Skipped here. Move the day on to take a position.");
  await expect(page.locator("#simPosForm")).toHaveCount(0);
  // the next checkpoint: his read first, then the form
  await page.locator("#simRoundNext").click();
  await expect(page.locator("#simReadH")).toHaveText(/^Your read at \d\d:\d\d$/);
  await page.locator('#simReadSide [data-side="up"]').click();
  await page.locator('#simReadSure [data-sure="2"]').click();
  await page.locator("#simReadGive").click();
  await expect(pos).toHaveAttribute("data-moment", String(stops[1]));
  await expect(pos).not.toHaveAttribute("aria-busy", "true");
  // a day stopped by its loss, as the round's own answer says it on a reload: its reason, never a form that could only be
  // refused (the review of the whole level 3, N2). The answer is rewritten here: three losses through the page are slow
  const one = new RegExp(`/api/v1/games/${gid}/rounds/${rid}$`);
  await page.route(one, async (q) => { const res = await q.fetch(); await q.fulfill({ response: res, json: { ...(await res.json()), day_stopped: true } }); });
  await page.reload();
  await expect(page.locator("#simPosNote")).toHaveText("This day lost the account's daily limit, so the account ended. No new position today.");
  await expect(page.locator("#simPosForm")).toHaveCount(0);
  await page.unroute(one);
  await page.reload();
  await expect(pos).toHaveAttribute("data-moment", String(stops[1]));
  await expect(page.locator("#simPosForm")).toHaveCount(1);
  const fill = async () => {
    await expect(pos).toHaveAttribute("data-price", /^\d+(\.\d+)?$/); // the form's own price, not the read's wait before it
    const p = Number(await pos.getAttribute("data-price"));
    await page.locator('#simPosSide [data-pos-side="long"]').click();
    await page.locator("#simPosStop").fill(String(Math.round(p * 0.996 * 100) / 100));
    await page.locator("#simPosTarget").fill(String(Math.round(p * 1.006 * 100) / 100));
    await expect(page.locator("#simPosPlan")).toContainText(/^Risk 0\.\d+% of the price\. Target 1\.\d R\.$/);
    return p;
  };
  await fill();
  // the day moved on in another tab: Place is refused, the panel drawn again at the new moment, said why, the focus kept
  const later = stops[1] + 15 * M;
  expect((await call(page, "POST", `/api/v1/games/${gid}/rounds/${rid}/moves`, { to: later }, "other-tab")).status).toBe(200);
  await page.locator("#simPosPlace").click();
  await expect(pos).toHaveAttribute("data-moment", String(later));
  await expect(page.locator("#simPosErr")).not.toBeEmpty();
  await expect(page.locator("#simPosH")).toBeFocused();
  expect(events(app, gid).filter((e) => e.type === "round.placed" && e.data.round === rid)).toHaveLength(0);
  // placed at the new moment, at the price the panel showed
  await expect(pos).not.toHaveAttribute("aria-busy", "true");
  const price = await fill();
  await page.locator("#simPosPlace").click();
  await expect(page.locator("#simPosNow")).toContainText(new RegExp(`^Long from ${String(price).replace(".", "\\.")}, `));
  await expect(page.locator("#simPosH")).toBeFocused();
  const placed = events(app, gid).filter((e) => e.type === "round.placed" && e.data.round === rid);
  expect(placed).toHaveLength(1);
  // never moved after: a second placement at the moment is refused, and no other verb reaches a position
  const again = await call(page, "POST", `/api/v1/games/${gid}/rounds/${rid}/positions`, { side: "long", stop: price * 0.99, target: price * 1.03, at: later }, "move-it");
  expect(again.status, JSON.stringify(again.body)).toBe(409);
  expect(again.body.type).toMatch(/position-open$/);
  for (const m of ["PUT", "PATCH", "DELETE"]) expect([404, 405], m).toContain((await call(page, m, `/api/v1/games/${gid}/rounds/${rid}/positions`, { stop: price * 0.99 }, `move-${m}`)).status);
  expect(events(app, gid).filter((e) => e.type === "round.placed" && e.data.round === rid)).toEqual(placed);
  // a reload while it is open: the same words, its three lines on the chart, no result
  await page.reload();
  await expect(page.locator("#simPosNow")).toContainText(new RegExp(`^Long from ${String(price).replace(".", "\\.")}, `));
  await expect.poll(() => page.evaluate(() => SimulatorRound.chart.state.levels.map((l) => l.kind))).toEqual(["entry", "stop", "target"]);
  await expect(page.locator(".sim-pos-done li")).toHaveCount(1); // the 07:00 skip only
  // the exit minute, played here from the day's own minutes as play_strict plays them (first touch of the stop or the
  // target from the placement's minute on). At that minute it has not closed: no result. One minute on: the result, with
  // that minute as its close. The one case the server's guard is for (a run against the guard removed passed without this)
  const pl = placed[0].data, k = pl.side === "long" ? 1 : -1;
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(path.join(app.dir, "candles.sqlite"));
  const mins = db.prepare("SELECT t, h, l FROM candles WHERE pair = 'ALGO' AND tf = '1m' AND t >= ? AND t < ? ORDER BY t").all(pl.at, dealt.body.end);
  db.close();
  const hit = mins.find((m) => (k === 1 ? m.l <= pl.stop || m.h >= pl.target : m.h >= pl.stop || m.l <= pl.target));
  expect(hit, "the page day's position ends inside its day (a 0.4% stop on ALGO)").toBeTruthy();
  let now = later;
  for (const at of stops.filter((x) => x > now && x <= hit.t)) {
    expect((await call(page, "POST", `/api/v1/games/${gid}/rounds/${rid}/moves`, { to: at }, `page-to-${at}`)).status).toBe(200);
    expect((await call(page, "POST", `/api/v1/games/${gid}/rounds/${rid}/leans`, { side: "neither", sure: 1, words: "", at }, `page-lean-${at}`)).status).toBe(201);
    now = at;
  }
  if (hit.t > now) {
    const at = await call(page, "POST", `/api/v1/games/${gid}/rounds/${rid}/moves`, { to: hit.t }, "page-to-exit");
    expect(at.status, JSON.stringify(at.body)).toBe(200);
    expect(at.body.positions[0].result, "a result while its exit minute is still forming").toBeNull();
    now = hit.t;
  }
  const after = await call(page, "POST", `/api/v1/games/${gid}/rounds/${rid}/moves`, { to: now + M }, "page-past-exit");
  expect(after.status, JSON.stringify(after.body)).toBe(200);
  now += M;
  expect(after.body.positions[0].result, "the result once its exit minute has closed").not.toBeNull();
  expect(after.body.positions[0].result.closed_at).toBe(hit.t);
  // the day run out: the result in words, the one the log holds
  // the day read through its other checkpoints (it waits for his read at each), then run out
  for (const at of stops.filter((x) => x > now)) {
    expect((await call(page, "POST", `/api/v1/games/${gid}/rounds/${rid}/moves`, { to: at }, `page-to-${at}`)).status).toBe(200);
    expect((await call(page, "POST", `/api/v1/games/${gid}/rounds/${rid}/leans`, { side: "neither", sure: 1, words: "", at }, `page-lean-${at}`)).status).toBe(201);
  }
  const ran = await call(page, "POST", `/api/v1/games/${gid}/rounds/${rid}/moves`, { to: dealt.body.end }, "page-day-end");
  expect(ran.status, JSON.stringify(ran.body)).toBe(200);
  await page.reload();
  const closed = events(app, gid).find((e) => e.type === "round.closed" && e.data.round === rid);
  expect(closed, "the page day's position has a result once the day is over").toBeTruthy();
  const words = closed.data.exit === "target" ? /Long: Target, \d\.\d R/ : closed.data.exit === "stop" ? /Long: Stop, -\d\.\d R/ : closed.data.exit === "no trade" ? /Long: No trade: / : /Long: Still open after the weeks played/;
  await expect(page.locator(".sim-pos-done")).toContainText(words);
  if (closed.data.R != null) await expect(page.locator(".sim-pos-done")).toContainText(`${(Math.round(closed.data.R * 10) / 10 || 0).toFixed(1)} R`);
  for (const t of await page.locator("#simulatorBody").allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]/);
  await page.setViewportSize({ width: 1280, height: 800 });

  // ---- the player, through the API, until level 4 opens
  const keep = (b) => { if (b) seen.push(b); return b; };
  async function priceAt(r, at) {
    const c = await call(page, "GET", `/api/v1/games/${gid}/rounds/${r.id}/candles?tf=5m&from=${at - 3 * 3600000}&to=${at}`);
    const rows = (c.body && c.body.candles) || [];
    return c.body && c.body.forming ? c.body.forming[4] : rows.length ? rows[rows.length - 1][4] : null;
  }
  let trades = 0, skips = 0, refusals = 0;
  async function playOut(r, tag) {
    for (let i = 0; i < r.stops.length; i++) {
      const at = r.stops[i];
      if (r.moment < at) { const m = await call(page, "POST", `/api/v1/games/${gid}/rounds/${r.id}/moves`, { to: at }, `${tag}-m${i}`); expect(m.status, JSON.stringify(m.body)).toBe(200); keep(m.body); r.moment = at; }
      const pred = events(app, gid).find((e) => e.type === "round.predicted" && e.data.round === r.id && e.data.at === at);
      const e = pred && pred.data.facts && pred.data.facts["1h ema"], side = e === "up" ? "up" : e === "down" ? "down" : "neither";
      const l = await call(page, "POST", `/api/v1/games/${gid}/rounds/${r.id}/leans`, { side, sure: 2, words: i ? "" : "The story from the weekly down.", at }, `${tag}-l${i}`);
      expect(l.status, JSON.stringify(l.body)).toBe(201);
      if (i) continue;
      if (side === "neither") { expect((await call(page, "POST", `/api/v1/games/${gid}/rounds/${r.id}/skips`, { words: "The hour reads neither way.", at }, `${tag}-s`)).status).toBe(201); skips++; continue; }
      const p = await priceAt(r, at);
      if (!p) continue;
      const k = side === "up" ? 1 : -1;
      const placed = await call(page, "POST", `/api/v1/games/${gid}/rounds/${r.id}/positions`, { side: side === "up" ? "long" : "short", stop: p * (1 - k * 0.004), target: p * (1 + k * 0.006), at }, `${tag}-p`);
      if (placed.status === 201) { trades++; keep(placed.body); } else { refusals++; expect([409, 422], JSON.stringify(placed.body)).toContain(placed.status); }
    }
    const end = await call(page, "POST", `/api/v1/games/${gid}/rounds/${r.id}/moves`, { to: r.end }, `${tag}-end`);
    expect(end.status, JSON.stringify(end.body)).toBe(200);
    keep(end.body);
  }
  let days = 0;
  while ((await call(page, "GET", `/api/v1/games/${gid}`)).body.level === 3 && days < 90) {
    const r = await call(page, "POST", `/api/v1/games/${gid}/rounds`, { kind: "blind" }, `p-deal-${days}`);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    keep(r.body);
    expect(r.body.positions).toEqual([]);
    await playOut(r.body, `p${days}`);
    days++;
  }
  const deciding = (await call(page, "GET", `/api/v1/games/${gid}/deciding`)).body;
  expect((await call(page, "GET", `/api/v1/games/${gid}`)).body.level, JSON.stringify(deciding)).toBe(4);
  expect(deciding.opens).toBe(true);
  // every round as it finally stands, from the rounds list (the game's own answer holds only their count: a review, N1)
  const all = (await call(page, "GET", `/api/v1/games/${gid}/rounds`)).body;
  expect(all.rounds.length, "every dealt round in the list").toBe(events(app, gid).filter((e) => e.type === "round.dealt").length);
  expect(all.rounds.filter((r) => r.positions.some((p) => p.result)).length, "rounds with a result, swept").toBeGreaterThanOrEqual(30);
  keep(all);
  await Promise.all(bodies);
  expect(resultsInTime(seen), "a result reached an answer before its exit").toEqual([]);
  const said = `${days} days, ${trades} placed, ${skips} skipped, ${refusals} refused, ${deciding.trades} trades with a result, ${deciding.total_r} R, random ${deciding.random && deciding.random.total_r} R`;
  test.info().annotations.push({ type: "measures", description: said });
  console.log(`MEASURES ${said}`);

  // ---- the path: level 3 mastered, level 4 open
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  await expect(page.locator(".sim-path > .sim-level").nth(2)).toHaveAttribute("data-state", "done");
  await expect(page.locator(".sim-path > .sim-level").nth(3)).toHaveAttribute("data-state", "current");
  for (const t of await page.locator("#simulatorBody").allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]/);
  expect(errors).toEqual([]);
});
