// Several accounts at once (his rule 13 and rule 38, part 2: the page). With two accounts each proposal on Live names its
// account, a take and a cancel send it, a take on the wrong account shows the server's refusal in words, a cancel needs the
// platform's warning, and the Accounts page shows one card a slot, the parked trades and every account by its slot. A day
// that fails one account leaves the other as it was. Every control stays inside its panel at 1440, 1024 and 390 px.
const { test, expect, ASOF, SYS } = require("./fixtures");
const { AT, OPEN_AT, live, home, setAcct } = require("./desk-helpers");

const plan = (p) => ({ level: p, entry: p * 1.002, stop: p * 0.99, target: p * 1.02, expected: true });
const A = live({ id: "live|ALGO|m|1|1", coin: "ALGO", side: 1, kz: "London", setup: "London: Asia high or low break (forming)", orderAt: OPEN_AT, touchAt: OPEN_AT, entry: null, stop: null, target: null, plan: plan(0.095), live: { state: "forming", since: OPEN_AT } });
const B = live({ id: "live|ADA|m|2|1", coin: "ADA", side: 1, kz: "London", setup: "London: Asia high or low break (forming)", orderAt: OPEN_AT + 300000, touchAt: OPEN_AT + 300000, entry: null, stop: null, target: null, plan: plan(0.35), live: { state: "forming", since: OPEN_AT + 300000 } });
const imp = (page, trades) => page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades, source: "live" });
const post = (page, url, body) => page.evaluate(([u, b]) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => [r.status, (await r.json()).code]), [url, body]);

// each control and each pill inside its own panel and inside the window: one line a fault
const outside = (page, root, panel) => page.evaluate(([sel, box]) => {
  const vw = document.documentElement.clientWidth, out = [];
  for (const el of document.querySelectorAll(`${sel} :is(button, input, select, a, .pill)`)) {
    const r = el.getBoundingClientRect(); if (!r.width || el.closest("[hidden]")) continue;
    const p = (el.closest(box) || document.querySelector(sel)).getBoundingClientRect();
    if (r.left < Math.max(0, p.left) - 1 || r.right > Math.min(vw, p.right) + 1) out.push(`${el.tagName}.${el.className} "${el.textContent.trim().slice(0, 24)}"`);
  }
  return out;
}, [root, panel]);

test("two accounts: proposals name their account, a wrong account is refused, a cancel needs the warning, a failed day leaves the other account as it was", async ({ page }) => {
  await home(page);
  expect(await setAcct(page, { account: { count: 2, dayLossPct: 1, startAt: new Date(AT - 86400000).toISOString().slice(0, 10) } })).toBe(200);
  expect(await imp(page, [A, B])).toBe(200);
  await home(page);
  // two alerts go to accounts 1.1 and 2.1, in the order they formed
  const mine = page.locator("#dayMine");
  await expect(mine.locator(`tr[data-id="${A.id}"] .mine-acct`)).toHaveText("Account 1.1");
  await expect(mine.locator(`tr[data-id="${B.id}"] .mine-acct`)).toHaveText("Account 2.1");
  await expect(page.locator("#dayAcct .acct-main .acct-top .l")).toContainText("Account 1.1");
  for (const w of [1440, 1024, 390]) {
    await page.setViewportSize({ width: w, height: 900 });
    expect(await outside(page, "#dayMine", "td"), `Live at ${w}px`).toEqual([]);
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  // he takes A on the account it was proposed to: the take sends it
  const cell = page.locator("#dayAcct .acct-choices"), dlg = page.locator("#dayChoices");
  await cell.locator("#dayChoicesBtn").click();
  await expect(dlg.locator(`[data-choose="${A.id}"] .day-choices-acct`)).toHaveText("Account 1.1");
  await expect(dlg.locator(`[data-choose="${B.id}"] .day-choices-acct`)).toHaveText("Account 2.1");
  await dlg.locator(`[data-choose="${A.id}"]`).click();
  await expect(dlg.locator(".day-choices-form dl div").last()).toHaveText(/Account\s*1\.1/);
  await dlg.locator('[data-choice="take"]').click();
  await dlg.locator('[data-reason="Level holds"]').click();
  const sent = page.waitForRequest((r) => r.url().endsWith("/api/live/choices") && r.method() === "POST");
  await dlg.locator("#dayChoicesSave").click();
  expect((await sent).postDataJSON()).toMatchObject({ id: A.id, choice: "take", account: "1.1" });
  await expect(dlg.locator(".day-choices-past li")).toHaveCount(1);

  // a take on the wrong account (the page's word out of date): the server's refusal in plain words, nothing kept
  await page.route(/\/api\/live\/choices$/, (r) => (r.request().method() === "POST" ? r.continue({ postData: JSON.stringify({ ...r.request().postDataJSON(), account: "1.1" }) }) : r.continue()));
  await dlg.locator(`[data-choose="${B.id}"]`).click();
  await dlg.locator('[data-choice="take"]').click();
  await dlg.locator('[data-reason="Level holds"]').click();
  await dlg.locator("#dayChoicesSave").click();
  await expect(page.locator("#toast")).toHaveText("Not saved: The bodyguard proposed this trade to account 2.1, not 1.1.");
  await expect(dlg.locator(".day-choices-past li")).toHaveCount(1);
  await page.unroute(/\/api\/live\/choices$/);
  await dlg.locator("#dayChoicesSave").click();
  await expect(dlg.locator(".day-choices-past li")).toHaveCount(2);
  const calls = await page.evaluate(() => fetch("/api/live/choices").then((r) => r.json()));
  expect(calls.calls.map((c) => [c.id, c.account]).sort()).toEqual([[B.id, "2.1"], [A.id, "1.1"]].sort());
  await page.keyboard.press("Escape");

  // a cancel needs the platform's warning: while B is valid the server refuses it
  expect(await post(page, "/api/live/choices/cancel", { id: B.id, account: "2.1" })).toEqual([409, "still_valid"]);
  expect(await imp(page, [A, { ...B, live: { state: "expired", since: B.orderAt, why: "The window ended" } }])).toBe(200);
  await home(page);
  await expect(cell.locator(".k .down")).toHaveText("1 order to cancel");
  await cell.locator("#dayChoicesBtn").click();
  await expect(dlg.locator(`[data-cancel="${B.id}"] .day-choices-acct`)).toHaveText("Account 2.1");
  await expect(dlg.locator("#dayChoicesCancelled")).toHaveCount(0);
  await dlg.locator(`[data-cancel="${B.id}"]`).click();
  for (const w of [1440, 1024, 390]) {
    await page.setViewportSize({ width: w, height: 900 });
    expect(await outside(page, "#dayChoices", "#dayChoices"), `the dialog at ${w}px`).toEqual([]);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const cancel = page.waitForRequest((r) => r.url().endsWith("/api/live/choices/cancel"));
  await dlg.locator("#dayChoicesCancelled").click();
  expect((await cancel).postDataJSON()).toEqual({ id: B.id, account: "2.1" });
  await expect(dlg.locator("[data-cancel]")).toHaveCount(0);
  await page.keyboard.press("Escape");

  // A fills and loses 1.5R before noon: its day passes the daily loss limit of 1% and ends account 1.1. Account 2.1 plays on
  const filled = OPEN_AT + 600000;
  const lost = { ...A, entry: 0.0952, stop: 0.0941, target: 0.0969, orderAt: OPEN_AT, result: { exit: "stop", R: -1.5, at: filled + 1200000 }, live: { state: "closed", since: filled } };
  expect(await imp(page, [lost, { ...B, live: { state: "expired", since: B.orderAt, why: "The window ended" } }])).toBe(200);
  const acc = await page.evaluate(() => fetch("/api/accounts").then((r) => r.json()));
  const byId = Object.fromEntries(acc.accounts.map((a) => [a.id, a]));
  expect([byId["1.1"].endedBy, byId["1.1"].equityPct]).toEqual(["dayLoss", -1.5]);
  expect([byId["2.1"].end, byId["2.1"].equityPct, byId["2.1"].result]).toEqual([null, 0, null]);
  expect(acc.state.lanes.map((l) => [l.slot, l.accountId, l.phase, l.equityPct])).toEqual([[1, "1.2", "evaluation", 0], [2, "2.1", "evaluation", 0]]);

  // the Accounts page: one card a slot, every account by its slot
  await page.goto(`${SYS}/accounts?asof=${ASOF}`);
  const lanes = page.locator("#acLanes .ac-lane");
  await expect(lanes).toHaveCount(2);
  await expect(lanes.locator(".rp-k")).toHaveText([/Account 1\.2\s*Evaluation/, /Account 2\.1\s*Evaluation/]);
  await expect(lanes.nth(1).locator(".rp-v")).toHaveText("0%");
  await expect(lanes.first().locator("dt")).toHaveText(["Today", "Risk a trade", "Open trade", "Since"]);
  await expect(page.locator("#accountsBody tr.ac-slot th")).toHaveText([/^Slot 1\s*2 accounts$/, /^Slot 2\s*1 account$/]);
  await expect(page.locator("#accountsBody tr.ac-row .ac-name")).toHaveText(["Account 1.2", "Account 1.1", "Account 2.1"]);
  await expect(page.locator('#accountsBody tr.ac-row[data-acc="1.1"] .pill')).toHaveText("Daily loss limit");
  await expect(page.locator('#accountsBody tr.ac-row[data-acc="2.1"] .pill')).toHaveText("Running");
  await expect(page.locator("#acParked")).toHaveCount(0); // nothing parked: the section shows only when one is
  // each card's account starts the day its own row does: 1.2 the day 1.1 failed
  for (const id of ["1.2", "2.1"]) {
    const since = await lanes.filter({ hasText: `Account ${id}` }).locator("dd").last().textContent();
    await expect(page.locator(`#accountsBody tr.ac-row[data-acc="${id}"] td[data-l="Started"]`)).toHaveText(since);
  }
  for (const w of [1440, 1024, 390]) {
    await page.setViewportSize({ width: w, height: 900 });
    expect(await outside(page, "#accountsBody", ".rp-card, .rp-tile"), `Accounts at ${w}px`).toEqual([]);
    expect(await page.evaluate(() => [...document.querySelectorAll("#accountsBody *")].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => `${e.tagName}.${e.className}`).slice(0, 4)), `${w}px`).toEqual([]);
  }
});

const H = 3600000;
// a made up answer that could be real: each card's account starts when its row in Every account does, a pass holds the
// trades that made its +10.2%
const lane = (slot, id, eq, start, open) => ({ slot, account: +id.split(".")[1], accountId: id, phase: slot === 2 ? "funded" : "evaluation", start, equityPct: eq, riskPct: 1, today: { resultPct: 0, lostPct: 0 }, open: open.length, openIds: open, taken: 2 });
const tr = (id, coin, R, at = ASOF - 3 * H) => ({ id, coin, tf: "5m", side: 1, family: "London", orderAt: at, exitAt: R == null ? null : at + 2 * H, R, pnlPct: R });
const S1 = ASOF - 5 * 24 * H, S21 = ASOF - 9 * 24 * H, S22 = ASOF - 2 * 24 * H;
const ANSWER = {
  state: { slots: 2, targetPct: 10, floorPct: -6, dayLossPct: 3, today: { dayStart: ASOF - 5 * H }, lanes: [lane(1, "1.1", 1.5, S1, ["o1"]), lane(2, "2.2", 0, S22, ["o2"])], parked: [{ id: "p1", why: "open", orderAt: ASOF - H, coin: "SOL", side: -1, tf: "5m", family: "London", whyText: "Every account had a trade open." }] },
  accounts: [
    { id: "2.2", slot: 2, n: 2, phase: "funded", start: S22, end: null, result: null, equityPct: 0, peakPct: 0, lowPct: 0, trades: [tr("o2", "ETH", null)] },
    { id: "1.1", slot: 1, n: 1, phase: "evaluation", start: S1, end: null, result: null, equityPct: 1.5, peakPct: 1.5, lowPct: 0, trades: [tr("c1", "BTC", 1.5), tr("o1", "XRP", null)] },
    { id: "2.1", slot: 2, n: 1, phase: "evaluation", start: S21, end: S22, result: "passed", equityPct: 10.2, peakPct: 10.2, lowPct: -1, trades: [tr("w1", "BTC", -1, S21 + 24 * H), tr("w2", "ETH", 4.5, S21 + 48 * H), tr("w3", "SOL", 6.7, S22 - 4 * H)] },
  ],
};
// the top bar's account as the server would give it for this answer: account 1.1, the first slot's
async function routeAnswer(page) {
  await page.route(/\/api\/accounts$/, (r) => r.fulfill({ json: ANSWER }));
  await page.route(/\/api\/live\/status$/, async (r) => { const res = await r.fetch(), j = await res.json(); await r.fulfill({ json: { ...j, account: { n: 1, id: "1.1", slots: 2, equityPct: 1.5, targetPct: 10, floorPct: -6, dayLossPct: 3, todayPct: 0, open: 2 } } }); });
}

test("the Accounts page lists a parked trade with its market and its reason, inside its card at every width", async ({ page }) => {
  // the answer made up in the browser (nothing is written): two accounts busy and one trade parked
  await routeAnswer(page);
  await page.goto(`${SYS}/accounts?asof=${ASOF}`);
  const lanes = page.locator("#acLanes .ac-lane");
  await expect(lanes.locator(".rp-k")).toHaveText([/Account 1\.1\s*Evaluation/, /Account 2\.2\s*Funded/]);
  await expect(lanes.locator("dd").nth(2)).toHaveText("XRP long");
  await expect(page.locator("#acParked tbody tr td")).toHaveText(["SOL5m", "Short", /\S/, "Every account had a trade open."]);
  await expect(page.locator("#accountsBody tr.ac-row .ac-name")).toHaveText(["Account 1.1", "Account 2.2", "Account 2.1"]);
  // each fact once and in agreement: a card's account starts the day its row does (the lead read 14 Sept on the card of an
  // account that started 17 Sept), a pass counts the trades that made it
  for (const id of ["1.1", "2.2"]) {
    const since = await lanes.filter({ hasText: `Account ${id}` }).locator("dd").last().textContent();
    await expect(page.locator(`#accountsBody tr.ac-row[data-acc="${id}"] td[data-l="Started"]`)).toHaveText(since);
  }
  const passed = page.locator('#accountsBody tr.ac-row[data-acc="2.1"]');
  await expect(passed.locator('td[data-l="Trades"]')).toHaveText("3");
  await expect(passed.locator('td[data-l="Won"]')).toHaveText("67%");
  // the top bar names the account it shows, and its balance is that card's
  const top = page.locator("#topAcct");
  await expect(top.locator(".l").first()).toHaveText("Account 1.1");
  await expect(top.locator("#topAcctEq")).toHaveText("+1.50%");
  await expect(lanes.first().locator(".rp-v")).toHaveText("+1.5%");
  // a parked trade's time in the same face as every other date of the page
  const face = (q) => page.locator(q).first().evaluate((e) => getComputedStyle(e).fontFamily);
  expect(await face("#acParked tbody td:nth-child(3)")).toBe(await face('#accountsBody tr.ac-row td[data-l="Started"]'));
  for (const w of [1440, 1024, 390]) {
    await page.setViewportSize({ width: w, height: 900 });
    expect(await outside(page, "#accountsBody", ".rp-card, .rp-tile"), `Accounts at ${w}px`).toEqual([]);
    expect(await page.evaluate(() => [...document.querySelectorAll("#accountsBody *")].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => `${e.tagName}.${e.className}`).slice(0, 4)), `${w}px`).toEqual([]);
  }
  // on a phone the page scrolls past the bar at the bottom: the last card ends above it
  await page.setViewportSize({ width: 390, height: 844 });
  await page.mouse.wheel(0, 20000);
  await page.waitForTimeout(300);
  const [cardEnd, barTop] = await page.evaluate(() => {
    const cards = document.querySelectorAll("#accountsBody > .rp-card"), bar = document.querySelector("#rail").getBoundingClientRect();
    return [cards[cards.length - 1].getBoundingClientRect().bottom, bar.top];
  });
  expect(cardEnd).toBeLessThanOrEqual(barTop);
});

test("Settings: how many accounts at once, 1 to 20, in the shared number field, saved by itself", async ({ page }) => {
  await page.goto(`${SYS}/live?asof=${ASOF}`);
  await page.goto(`/settings/trading?asof=${ASOF}`);
  const f = page.locator("#stCount");
  await expect(f).toHaveValue("1");
  await expect(page.locator('label[for="stCount"]')).toHaveText("Accounts at once");
  expect(await f.evaluate((e) => [e.min, e.max, e.step, e.closest(".field").classList.contains("set-num")])).toEqual(["1", "20", "1", true]);
  // the shared look: the same field as the risk's
  const look = (q) => page.locator(q).evaluate((e) => { const s = getComputedStyle(e); return [s.height, s.fontSize, s.borderRadius, s.borderTopColor]; });
  expect(await look("#stCount")).toEqual(await look("#stRisk"));
  await f.fill("3");
  await f.dispatchEvent("change");
  await expect(page.locator("#stNote")).toHaveText("Saved.");
  await expect.poll(() => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.account.count))).toBe(3);
  // a number the server refuses says why in words
  await f.fill("21");
  await f.dispatchEvent("change");
  await expect(page.locator("#stNote")).toContainText("Accounts at once: a whole number from 1 to 20.");
  for (const w of [1440, 1024, 390]) {
    await page.setViewportSize({ width: w, height: 900 });
    expect(await outside(page, "#setTrading .set-grid", ".set-card"), `Settings at ${w}px`).toEqual([]);
  }
});

