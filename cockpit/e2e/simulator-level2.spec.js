// The deciding test of level 2 (the goal sheet of the until-done task simulator-level2): the hardest real use. A game that
// passed level 1 plays a blind day through the page: his plan at 07:00, his read at London, a reload while a prediction
// waits. Every round answer the page gets is kept: a prediction in one that does not also hold his read at that stop fails
// the test. Then a made-up player plays through the API until level 3 opens: at each stop he leans with the 1H EMA the chart
// shows him, 15 percent of the time any side. The facts are the server's own, read from the real history by the real tool
// (nothing is replaced): the player reads them from the game's log, where the prediction keeps them, as a trader reads his
// chart. Days come back unannounced: each dealt day must look like the first blind day, while the log shows 8 or more
// repeats. A second game that can never deal a repeat says on its path that level 2 cannot end there.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-level2.spec.js
const fs = require("fs");
const path = require("path");
const { test, expect, ASOF } = require("./fixtures");
const { seedReadable } = require("./fixtures");

// a repeat waits 30 days after his last read of the day, on the real clock of the events: the server's today is 40 days on
const LATER = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
test.use({ system: false, serverEnv: { NEXUS_TODAY: LATER } });

const UNITS = ["structure", "choch_bos", "ema", "fvg", "liquidity", "volume"];
// the weekdays of January to May 2024: ALGO's history holds them (500 to 900 minutes a day, read 2026-11-21)
const DATES = [];
for (let t = Date.UTC(2024, 0, 2); t < Date.UTC(2024, 5, 1); t += 86400000) { const d = new Date(t).getUTCDay(); if (d && d < 6) DATES.push(new Date(t).toISOString().slice(0, 10)); }

// a seeded random: the same player every run
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

async function call(page, method, url, body, key, match) {
  const headers = { "Content-Type": "application/json" };
  if (key) headers["Idempotency-Key"] = key;
  if (match) headers["If-Match"] = match;
  const r = await page.request.fetch(url, { method, headers, data: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status(), body: await r.json().catch(() => null) };
}
const events = (app, gid) => fs.readFileSync(path.join(app.dir, "simulator", gid, "events.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));

async function game(page, name, blindness) {
  const g = (await call(page, "POST", "/api/v1/games", { name, style: "day" }, `${name}-new`)).body;
  let v = g.version;
  const put = async (part, value) => { const r = await call(page, "PUT", `/api/v1/games/${g.id}/config/${part}`, value, `${name}-${part}`, `"${v}"`); expect(r.status, JSON.stringify(r.body)).toBe(200); v = r.body.version; return r.body; };
  const now = await put("markets", { learning: ["ALGO"], test: ["AAVE"] });
  await put("blindness", { ...now.config.blindness, ...blindness });
  expect((await call(page, "POST", `/api/v1/games/${g.id}/lock`, {}, `${name}-lock`, `"${v}"`)).status).toBe(200);
  return g.id;
}

// level 1 passed through the API: five days, every tool marked right on four timeframes, each day ended
async function passLevel1(page, gid, tag) {
  let n = 0;
  for (let d = 0; d < 5; d++) {
    const r = await call(page, "POST", `/api/v1/games/${gid}/rounds`, { kind: "blind" }, `${tag}-exam-${d}`);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    for (const unit of UNITS) for (const tf of ["5m", "15m", "1h", "4h"]) expect((await call(page, "POST", `/api/v1/games/${gid}/rounds/${r.body.id}/reads`, { unit, tf, shown: "a reading", verdict: "right", at: r.body.moment }, `${tag}-mark-${++n}`)).status).toBe(201);
    expect((await call(page, "POST", `/api/v1/games/${gid}/rounds/${r.body.id}/moves`, { to: r.body.end }, `${tag}-end-${d}`)).status).toBe(200);
  }
  expect((await call(page, "GET", `/api/v1/games/${gid}`)).body.level).toBe(2);
}

test("level 2 from the first read to level 3 open, and a game that can never end it says so", async ({ page, app }) => {
  test.setTimeout(1800000);
  const errors = [], seen = [], bodies = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // every round answer the page gets: a prediction is never in one before his read at that stop
  page.on("response", (res) => {
    if (!/\/api\/v1\/games\/[^/]+\/rounds/.test(res.url()) || res.request().method() === "OPTIONS") return;
    bodies.push(res.json().then((j) => seen.push(j), () => null)); // every body read before the check (a review, N9)
  });
  await page.route(/\/rounds\/[^/]+\/candles/, (r) => r.fulfill({ json: { candles: [], forming: null } })); // the chart is level 1's test
  seedReadable(app, { ALGO: DATES });
  await page.goto(`/simulator?asof=${ASOF}`);
  const gid = await game(page, "Reading", { repeat_pct: 30 });
  await passLevel1(page, gid, "a");

  // ---- a level 2 day through the page. It is dealt with a fixed key first, and Continue opens it: the page deals with a
  // fresh key at every click, and one random date would change every day dealt after it, so no two runs would match
  expect((await call(page, "POST", `/api/v1/games/${gid}/rounds`, { kind: "blind" }, "a-page-day")).status).toBe(201);
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  await page.locator('[data-sim="continue"]').click();
  await expect(page.locator("#simReadH")).toHaveText("Your plan for the day");
  const rid = page.url().match(/rounds\/(r\d+)/)[1];
  const predicted = (at) => events(app, gid).some((e) => e.type === "round.predicted" && e.data.round === rid && (at == null || e.data.at === at));
  expect(predicted()).toBe(true); // written at the deal, before his read
  await expect(page.locator(".sim-mirror")).toHaveCount(0);
  await page.locator('#simReadSide [data-side="up"]').click();
  await page.locator('#simReadSure [data-sure="2"]').click();
  await page.locator("#simReadWords").fill("The weekly leans up, the daily sits under its EMA. I wait for London.");
  await page.locator("#simReadGive").click();
  await expect(page.locator(".sim-read-list .sim-mirror")).toHaveCount(1);
  await page.locator("#simRoundNext").click();
  await expect(page.locator("#simReadH")).toHaveText(/^Your read at \d\d:\d\d$/);
  await page.reload(); // the prediction of London waits, written, never sent
  await expect(page.locator("#simReadH")).toHaveText(/^Your read at \d\d:\d\d$/);
  await expect(page.locator(".sim-read-list .sim-mirror")).toHaveCount(0);
  await page.locator('#simReadSide [data-side="neither"]').click();
  await page.locator('#simReadSure [data-sure="1"]').click();
  await page.locator("#simReadGive").click();
  await expect(page.locator(".sim-read-list .sim-mirror")).toHaveCount(2);
  await Promise.all(bodies);
  for (const body of seen) {
    for (const v of [body, ...((body && body.rounds) || [])]) {
      if (!v || !Array.isArray(v.predictions)) continue;
      for (const p of v.predictions) expect((v.leans || []).some((x) => x.at === p.at), `a prediction at ${p.at} reached the page before the read`).toBe(true);
    }
  }

  // ---- the player, through the API, until level 3 opens
  const draw = rng(20261121);
  const lean = (facts) => { if (draw() < 0.15) return ["up", "down", "neither"][Math.floor(draw() * 3)]; const e = facts && facts["1h ema"]; return e === "up" ? "up" : e === "down" ? "down" : "neither"; };
  async function playOut(r, from) {
    for (let i = from; i < r.stops.length; i++) {
      const at = r.stops[i];
      if (r.moment < at) { const m = await call(page, "POST", `/api/v1/games/${gid}/rounds/${r.id}/moves`, { to: at }, `p-${r.id}-m${i}`); expect(m.status, JSON.stringify(m.body)).toBe(200); r.moment = at; }
      const pred = events(app, gid).find((e) => e.type === "round.predicted" && e.data.round === r.id && e.data.at === at);
      expect(pred, `the prediction at ${at} of ${r.id} is written before his read`).toBeTruthy();
      const l = await call(page, "POST", `/api/v1/games/${gid}/rounds/${r.id}/leans`, { side: lean(pred.data.facts), sure: 1 + Math.floor(draw() * 3), words: i ? "" : "The story from the weekly down.", at }, `p-${r.id}-l${i}`);
      expect(l.status, JSON.stringify(l.body)).toBe(201);
    }
    expect((await call(page, "POST", `/api/v1/games/${gid}/rounds/${r.id}/moves`, { to: r.end }, `p-${r.id}-end`)).status).toBe(200);
  }
  const first = (await call(page, "GET", `/api/v1/games/${gid}/rounds/${rid}`)).body;
  await playOut(first, 2); // the page's day, to its end
  const shape = Object.keys(first).sort();
  let days = 1;
  while ((await call(page, "GET", `/api/v1/games/${gid}`)).body.level === 2 && days < 90) {
    const r = await call(page, "POST", `/api/v1/games/${gid}/rounds`, { kind: "blind" }, `p-deal-${days}`);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.kind).toBe("blind"); // a repeat is never told apart: the same kind, the same fields
    expect(Object.keys(r.body).sort()).toEqual(shape);
    expect(r.body.leans).toEqual([]);
    expect(r.body.predictions).toEqual([]);
    await playOut(r.body, 0);
    days++;
  }
  const kinds = events(app, gid).filter((e) => e.type === "round.dealt").map((e) => e.data.kind);
  // a repeat's predictions move as a blind day's: the count rises one a stop, and it never names its first play (a review
  // of all of level 2, B1: they stayed flat and named the first play at the same clock, which told the day came back)
  const dealt = events(app, gid).filter((e) => e.type === "round.dealt");
  let lastReads = null; // across days too: a day starts one above the last day's last count (the recheck, B2)
  for (const e of dealt.slice(-30)) {
    const r = (await call(page, "GET", `/api/v1/games/${gid}/rounds/r${e.n}`)).body;
    const ps = [...r.predictions].sort((a, z) => a.at - z.at);
    const facts = ps.every((p) => p.basis !== "no facts");
    if (lastReads != null && facts) expect(ps[0].reads, `the first count of r${e.n}, a ${e.data.kind} day`).toBe(lastReads + 1);
    lastReads = facts && ps.length ? ps[ps.length - 1].reads : null;
    expect(ps.slice(1).map((p, i) => p.reads - ps[i].reads), `the count of r${e.n}, a ${e.data.kind} day`).toEqual(ps.slice(1).map(() => 1));
    if (e.data.kind === "repeat") for (const p of ps) expect(p.near.map((x) => x[0])).not.toContain(e.data.of);
  }
  const repeats = kinds.filter((k) => k === "repeat").length;
  expect(repeats, "days that came back").toBeGreaterThanOrEqual(8);
  const reading = (await call(page, "GET", `/api/v1/games/${gid}/reading`)).body;
  expect((await call(page, "GET", `/api/v1/games/${gid}`)).body.level, JSON.stringify(reading)).toBe(3);
  expect(reading.opens).toBe(true);
  const said = `${days} days, ${repeats} repeats, ${reading.reads} reads, mirror ${reading.mirror}, himself ${reading.self}, top side ${reading.base}, kappa ${reading.kappa_mirror} and ${reading.kappa_self}`;
  test.info().annotations.push({ type: "measures", description: said });
  console.log(`MEASURES ${said}`);

  // ---- the path: level 2 mastered, level 3 open, his consistency filled
  await page.goto(`/simulator/${gid}?asof=${ASOF}`);
  await expect(page.locator(".sim-path > .sim-level").nth(1)).toHaveAttribute("data-state", "done");
  await expect(page.locator(".sim-path > .sim-level").nth(2)).toHaveAttribute("data-state", "current");
  const consistency = page.locator(".sim-measures li").nth(1);
  await expect(consistency).toContainText(/% of \d+ checkpoints on days that came back/);

  // ---- a game that can never deal a repeat: its path says level 2 cannot end there, and why
  const no = await game(page, "No repeats", { repeat_pct: 0 });
  await passLevel1(page, no, "b");
  await page.goto(`/simulator/${no}?asof=${ASOF}`);
  const lvl2 = page.locator('.sim-level[data-state="current"]');
  await expect(lvl2).toContainText("This game never deals a day that comes back");
  await expect(lvl2).toContainText("level 2 cannot end in this game");
  await expect(lvl2).not.toContainText("more days that come back");
  for (const t of await page.locator("#simulatorBody").allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]/);
  expect(errors).toEqual([]);
});
