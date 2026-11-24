// The check (docs/simulator-design.md, The measures, 1. Agreement. docs/simulator-plan.md, phase 7). The deciding test:
// the seal is written before the day's chart is served, and the agreement shows the trades found, the passes left alone
// and the forming, sealed apart from the run again, each with its range. Two real ALGO days: the first trains and locks a
// setup, the second is dealt and sealed. Claude is the stand-in of e2e/fake-claude.py.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-check.spec.js
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const { test, expect, ASOF, seedReadable, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const { COINS } = require("../engine/markets.js");
const { api, openDay, scripted, readTrades, LONDON, TREND } = require("./simulator-helpers");
const { check: labelsOf } = require("./words-helpers");
const NAMES = ["Teaching", "London sweep long"]; // his own names: values, not labels

test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

const DAYS = ["2024-01-08", "2024-01-09"];
const KEEP = ["You trade when London", "Your stop", "Your entry", "Your target", "You call it off"];
const post = (page, p, body, key) => api(page, "POST", p, body, { "Idempotency-Key": key });

// a setup taught on the first day, its conditions kept, settled and locked: its id
async function lockedSetup(page) {
  const { cid, rid, ids, base } = await scripted(page, [["long", LONDON], ["long", LONDON], ["long", LONDON], ["long", TREND]]);
  await readTrades(page, base, ids);
  const c = `/api/v1/courses/${cid}`;
  let how = (await post(page, `${c}/how/read`, {}, "rd1")).body;
  for (const [i, start] of KEEP.entries()) {
    const lid = how.lines.find((x) => x.words.startsWith(start)).id;
    expect((await post(page, `${c}/lines/${lid}/keep`, {}, `k${i}`)).status).toBe(200);
    expect((await post(page, `${c}/lines/${lid}/condition`, {}, `c${i}`)).status).toBe(200);
    expect((await post(page, `${c}/lines/${lid}/condition/keep`, {}, `ck${i}`)).status).toBe(200);
  }
  const sid = how.setups.find((s) => s.status === "proposed" && s.side === "long").id;
  expect((await post(page, `${c}/setups/${sid}/name`, {}, "n0")).status).toBe(422); // a name is his: never empty
  expect((await post(page, `${c}/setups/${sid}/name`, { name: "London sweep long" }, "n1")).status).toBe(200);
  const later = await scripted(page, [["long", LONDON], ["long", LONDON]], { cid, prefix: "later" });
  await readTrades(page, base, later.ids);
  for (const [i, pid] of later.ids.entries()) expect((await post(page, `${base}/positions/${pid}/point`, { to: sid }, `pt${i}`)).status).toBe(200);
  expect((await post(page, `${c}/how/read`, {}, "rd2")).status).toBe(200);
  expect((await post(page, `${c}/setups/${sid}/settle`, {}, "st")).status).toBe(200);
  const lock = await post(page, `${c}/setups/${sid}/lock`, {}, "lk");
  expect(lock.status, JSON.stringify(lock.body)).toBe(200);
  const r = (await api(page, "GET", base)).body;
  expect((await post(page, `${base}/moves`, { to: r.end }, "m-end")).status).toBe(200);
  expect((await post(page, `${base}/end`, {}, "e1")).status).toBe(200);
  return { cid, rid, sid };
}

test("a new day is sealed before its chart, and the agreement shows each row with its range, sealed apart from the run again", async ({ page, app }) => {
  test.setTimeout(300000);
  seedReadable(app, { ...Object.fromEntries(COINS.map((c) => [c, []])), ALGO: DAYS });
  for (const d of DAYS) execFileSync("python", [path.join(__dirname, "seed-candles.py"), app.dir, "ALGO", d], { stdio: "pipe" });
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, sid } = await lockedSetup(page);
  // the second day: its seal is the very next event after it is dealt, before any chart of it is served
  const dealt = await post(page, `/api/v1/courses/${cid}/rounds`, { kind: "blind" }, "deal2");
  expect(dealt.status, JSON.stringify(dealt.body)).toBe(201);
  const rid = dealt.body.id;
  const events = fs.readFileSync(path.join(app.dir, "simulator", cid, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const at = events.findIndex((e) => e.type === "round.dealt" && `r${e.n}` === rid);
  expect(events[at + 1].type).toBe("round.sealed");
  expect(events[at + 1].data.calls.map((x) => [x.setup, x.version])).toEqual([[sid, 1]]);
  // the day is played: one trade of the setup, where the real day holds no call of it. Its calls are never shown before
  // the day is done
  await openDay(page, cid, rid);
  await expect(page.locator("#simDetail")).not.toContainText("Checked against your days");
  const day2 = await scripted(page, [["long", LONDON]], { cid, prefix: "d2", rid });
  expect((await post(page, `${day2.base}/positions/${day2.ids[0]}/point`, { to: sid }, "d2pt")).status).toBe(200);
  const base = `/api/v1/courses/${cid}/rounds/${rid}`, r = (await api(page, "GET", base)).body;
  expect((await post(page, `${base}/moves`, { to: r.end }, "m2")).status).toBe(200);
  expect((await post(page, `${base}/end`, {}, "e2")).status).toBe(200);
  // the simulation's page: the bar first, then the sealed rows with their ranges
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  const setup = page.locator(".sim-how-setup", { has: page.locator("h4", { hasText: "London sweep long" }) });
  const check = setup.locator(".sim-check").last();
  await expect(setup.locator("h5", { hasText: "Checked against your days" })).toBeVisible();
  await expect(check).not.toContainText("Days you passed");
  await labelsOf(page, "#simulatorBody", "the check, its bar asked first", NAMES);
  await check.getByLabel("Of your trades it finds").fill("70");
  await check.getByLabel("Of your passes it leaves alone").fill("70");
  await check.getByRole("button", { name: "Save" }).first().click();
  await expect(check).toContainText(/Trades you took: 0 of 1 found, \d+ to \d+ percent\./);
  await expect(check).toContainText("Days you passed: none yet.");
  await expect(check).toContainText("The forming: no trade of yours it found yet.");
  await expect(check.locator(".pill", { hasText: "Sealed" })).toBeVisible();
  await labelsOf(page, "#simulatorBody", "the check, its sealed rows", NAMES);
  // the run again: shown apart, the sealed rows kept as they were
  await check.getByRole("button", { name: "Run again" }).click();
  await expect(check.locator(".sim-h", { hasText: "Run again" })).toBeVisible({ timeout: 120000 });
  await expect(check).toContainText("never mixed with the sealed numbers");
  await expect(check.locator(".pill", { hasText: "Sealed" })).toBeVisible();
  await labelsOf(page, "#simulatorBody", "the check, run again", NAMES);
  await expectNoViolations(page);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await hasHorizontalOverflow(page), `nothing overflows at ${width}`).toBe(false);
  }
  // the finished day: its sealed call, and his word that the system is right
  await page.setViewportSize({ width: 1280, height: 900 });
  await openDay(page, cid, rid);
  const done = page.locator("#sdDone");
  await expect(done).toContainText("Checked against your days");
  await expect(done).toContainText("London sweep long");
  await labelsOf(page, "#simDetail", "a finished day, its sealed call", NAMES);
  await done.getByRole("button", { name: "The system is right" }).click();
  await expect(done).toContainText("You said the system is right on this day.");
});
