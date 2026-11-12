// The Lab (web/lab-view.js, docs/cockpit.md D45): every trade the trader reviews, with its own address, the chart borrowed from the
// Chart tab and replayed from the entry, the review as a conversation with Claude, grades, quick answers, the trader's own trades
// drawn on the chart, deleting only after a yes and the bin.
const { test, expect, ASOF } = require("./fixtures");
const spacingAudit = require("./spacing-audit"); // D106: the Review's spacing, as the eye sees it
const fs = require("fs");
const path = require("path");
// D146: the Review is the Reviews view of the Journal tab (your trades) and the Found and Live now views of the Setups tab
async function goFound(page) { await page.evaluate(() => { history.pushState({ nx: 1 }, "", "/backtest/found" + location.search); readHash(); }); } // D148: Found is the Backtest's list
async function goReviews(page) { await page.locator("#railReviews").click(); await page.evaluate(() => { history.pushState({ nx: 1 }, "", "/review" + location.search); readHash(); }); } // D148: your trades' pages, the newest first

const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000);
const setup = (k, side = 1) => ({ id: `sweep|ALGO|15m|${AT - k * 900000}`, set: "sweep", setTitle: "Sweep then CHoCH", coin: "ALGO", kz: "London", trigTf: "15m", t: AT - k * 900000, side, entry: 0.0968, stop: side === 1 ? 0.0955 : 0.0981, target: side === 1 ? 0.099 : 0.0946, targetName: "PDH", plannedR: 1.7, outcome: { R: k % 2 ? 1.6 : -1.05, exit: k % 2 ? "target" : "stop", mins: 60 }, level: "Asia low", levelKind: "Asia" });
function seed(app, n = 3, labels) {
  fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
  fs.writeFileSync(path.join(app.dir, "lab", "review-sample.json"), JSON.stringify({ madeAt: "test", setups: Array.from({ length: n }, (_, k) => setup(k + 1)) }));
  if (labels) fs.writeFileSync(path.join(app.dir, "lab", "labels.json"), JSON.stringify(labels));
}
const idOf = (k) => `rules|sweep|ALGO|15m|${AT - k * 900000}`;
const chartReady = () => typeof ChartView !== "undefined" && ChartView.lab && ChartView.chart && ChartView.chart.replay.on && ChartView.chart.state.ready;
// D165, the trader: "I cannot have an empty chart": a list opens with nothing picked, so a test picks its first trade, as the trader does
const ready = async (page) => {
  await page.waitForFunction(() => !!document.querySelector("#labItems button[data-trade]") || (typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready));
  if (await page.locator(".lab.lab-nochart").count()) await page.locator("#labItems button[data-trade]").first().click();
  await page.waitForFunction(chartReady);
};
const trades = (page) => page.evaluate(() => fetch("/api/lab/trades").then((r) => r.json()).then((d) => d.trades));
// the verdict's quick answers are Claude's proposal (D76): ask for it, unless it is there
const propose = async (page) => { if (!(await page.locator(".lab-quick-group").count())) await page.locator("#labPropose").click(); await expect(page.locator(".lab-quick-group").first()).toBeVisible({ timeout: 15000 }); };
// the talk with Claude is a window of its own (D73): open it, unless it is open
const talk = async (page) => { if (!(await page.locator("#labTalk").isVisible())) await page.locator("#labTalkOpen").click(); await expect(page.locator("#labTalk")).toBeVisible(); };
// D100: the verdict and the script show once the talk is done; a test that starts there seeds a finished talk first (the trader's word and Claude's done)
const finished = async (page, id) => { await page.goto("/review?asof=" + ASOF); await ready(page); await page.evaluate((id) => fetch("/api/lab/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, changes: { dialog: [{ from: "trader", text: "the sweep took the level" }, { from: "claude", text: "Done.", done: "I have what the script needs.", wrapped: true }] } }) }).then((r) => r.json()), id); };
const openLab = async (page, rest = "") => { await page.goto(`/review${rest}?asof=${ASOF}`); await ready(page); };

test.use({ serverEnv: { NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

// D168, the trader: "if they are going to use Claude, so be it. But it has to be clear that it's going to be using Claude": every
// button of a review that asks Claude names Claude on its face, through the steps of a review
test("every button that asks Claude says Claude on its face", async ({ page, app }) => {
  const CLAUDE = ["#labSend", "#labStart", "#labPropose", "#labStoryAsk", "#labRedo", "#labFill", "#labFinish", "#labCheck", "#labRetry", "[data-phrase]"];
  seed(app, 1);
  await finished(page, idOf(1)); // a review whose talk is done: the story, the verdict and the redo ask Claude
  await openLab(page);
  const seen = new Set();
  const look = async () => {
    for (const sel of CLAUDE) {
      for (const b of await page.locator(sel).all()) {
        if (!(await b.isVisible())) continue;
        const words = ((await b.innerText()) + " " + ((await b.getAttribute("aria-label")) || "")).trim();
        expect(words, sel).toMatch(/Claude/);
        seen.add(sel);
      }
    }
  };
  await look();
  await talk(page);
  await look();
  expect(seen.size, [...seen].join(" ")).toBeGreaterThanOrEqual(3);
});

// D143, 10.10d: one trade, two records linked: a review logs the ledger's trade, and Similar trades shows the setup's record
test.describe("the review and the journal", () => {
  test("Similar trades under the position; a review carries no journal link", async ({ page, app }) => {
    const mk = (t, name) => page.evaluate(async ([t, name]) => {
      const r = await fetch("/api/lab/trades", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ coin: "ALGO", tf: "5m", side: 1, entryTime: t, entry: 0.0968, stop: 0.0955, target: 0.099 }) }).then((x) => x.json());
      await fetch("/api/lab/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: r.trade.id, changes: { name } }) });
      return r.trade.id;
    }, [t, name]);
    await page.goto(`/journal?asof=${ASOF}`); // any page: the trades are made through the API
    const other = await mk(AT - 3 * 3600000, "London Asia Sweep, 5m CHoCH 0.5");
    const id = await mk(AT, "London Asia Sweep, 5m CHoCH 0.5");
    await openLab(page, "/" + encodeURIComponent(id));
    const sim = page.locator(".lab-similar");
    await expect(sim).toContainText("Your other trades of this setup: 1");
    await expect(sim.locator(`a[href="/trade/${encodeURIComponent(other)}"]`)).toHaveCount(1);
    await expect(sim).toContainText("Not in Found under this name");
    await expect(page.locator("#labToJournal, .lab-journal-row")).toHaveCount(0); // D154: the journal is the forward test, no ledger link
  });
});

test.describe("the Lab", () => {
  test("its own addresses: /review opens the newest trade at its entry, each trade has its address, Back and Forward walk them", async ({ page, app }) => {
    seed(app);
    await openLab(page);
    await expect(page).toHaveURL(new RegExp(`/trade/${encodeURIComponent(idOf(1)).replace(/[|]/g, "\\|")}`));
    expect(await page.evaluate(() => ChartView.chart.replay.state().moment)).toBe(AT - 900000); // blind at the entry
    await page.locator("#labItems button[data-trade]").nth(1).click();
    await ready(page);
    await expect(page).toHaveURL(new RegExp(encodeURIComponent(idOf(2)).replace(/[|]/g, "\\|")));
    await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, AT - 2 * 900000);
    await page.goBack();
    await page.waitForFunction((id) => ChartView.lab && ChartView.lab.t.id === id, idOf(1));
    // a trade's address opens that trade directly
    await openLab(page, "/" + encodeURIComponent(idOf(3)));
    expect(await page.evaluate(() => ChartView.lab.t.id)).toBe(idOf(3));
    // the addresses it had before forward here (the tab is called Review, D55, and so is its address, D59): the first review
    // page, the Lab's and the Playbook's, each with its trade
    await page.goto(`/review.html`);
    await expect(page).toHaveURL(/\/(review|trade)(\/|\?|$)/); // then the newest trade's own address
    await page.goto(`/lab/${encodeURIComponent(idOf(2))}?asof=${ASOF}`);
    await expect(page).toHaveURL(/\/trade\/rules/);
    await page.goto(`/playbook/${encodeURIComponent(idOf(3))}?asof=${ASOF}`);
    await expect(page).toHaveURL(new RegExp(`/trade/${encodeURIComponent(idOf(3)).replace(/[|]/g, "\\|")}\\?asof=${ASOF}`));
    await ready(page);
    expect(await page.evaluate(() => ChartView.lab.t.id)).toBe(idOf(3));
    await page.goto(`/playbook`); // the Backtest now (D93, D148); /playbook/<trade> forwards, as above
    await expect(page.locator("#railBacktest")).toHaveAttribute("aria-current", "page");
    await expect(page).toHaveURL(/\/backtest$/);
  });

  test("the chart goes back to the Chart tab as the trader left it, and the Lab gets it again", async ({ page, app }) => {
    seed(app);
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await openLab(page);
    await page.locator("#railChart").click();
    await page.waitForFunction(() => document.getElementById("chartTab").contains(document.getElementById("cvRoot")) && !ChartView.lab && ChartView.chart.state.ready === "ALGO|5m");
    expect(await page.evaluate(() => ({ replay: ChartView.chart.replay.on, lab: document.body.classList.contains("lab-mode") }))).toEqual({ replay: false, lab: false });
    await expect(page).toHaveURL(/\/chart(\?[^#]*)?(#.*)?$/); // the Chart's own address (D91, D148)
    await goReviews(page);
    await ready(page);
    expect(await page.evaluate(() => document.getElementById("labChart").contains(document.getElementById("cvRoot")))).toBe(true);
  });

  test("the review: grade (click again to clear), quick answers, a name, the conversation with Claude, edit, delete and undo, submit", async ({ page, app }) => {
    seed(app);
    await openLab(page);
    const id = idOf(1), saved = async () => (await trades(page)).find((t) => t.id === id);
    await expect(page.locator("#labSubmit")).toBeDisabled(); // a grade first
    await expect(page.locator('[data-part="verdict"]')).toBeHidden(); // the talk first (D100)
    // the first message is the why; Claude answers with the chart and the entry read
    await talk(page);
    await page.locator("#labAsk").fill("OLD WORDS the sweep took the Asia low");
    await page.getByRole("button", { name: "Send to Claude" }).click();
    await expect(page.locator("#labConv")).toContainText("model claude-opus-5-5, effort high", { timeout: 20000 });
    await expect(page.locator("#labConv")).toContainText("first answer");
    await expect(page.locator("#labConv")).toContainText("chart seen");
    // edit the first message: Claude reads the conversation as it is now
    await page.locator(".lab-msg.trader").first().hover();
    await page.locator(".lab-msg.trader").first().getByRole("button", { name: "Edit" }).click();
    await page.locator("#labEditBox").fill("the sweep took the Asia low");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.locator(".lab-msg.trader").first()).toContainText("edited");
    await page.locator("#labAsk").fill("and the 1H?");
    await page.locator("#labAsk").press("Control+Enter");
    await expect(page.locator(".lab-msg.claude").last()).toContainText("a follow-up", { timeout: 20000 });
    await expect(page.locator(".lab-msg.claude").last()).toContainText("old words gone");
    // delete a message, then undo
    const n = (await saved()).dialog.length;
    await page.locator(".lab-msg.claude").first().hover();
    await page.locator(".lab-msg.claude").first().getByRole("button", { name: "Delete" }).click(); await page.locator("#labConfirmYes").click();
    await expect.poll(async () => (await saved()).dialog.length).toBe(n - 1);
    await page.locator("#labUndoMsg").click();
    await expect.poll(async () => (await saved()).dialog.length).toBe(n);
    // the talk finished: the verdict shows (D100); the grade, the quick answers and the name
    await page.locator("#labFinish").click();
    await expect(page.locator(".lab-done")).toBeVisible({ timeout: 15000 });
    // D115: the talk finished, Claude fills the review by itself: the grade, its why, the name and the quick answers
    await expect(page.locator("#labHint")).toContainText("Claude filled the review", { timeout: 30000 });
    let filledIn = await saved();
    expect([filledIn.grade, filledIn.name, filledIn.tags.includes("Real liquidity taken")]).toEqual(["A", "London Asia low sweep", true]);
    // the trader checks and sets it as they see it: here from a clean verdict
    await page.evaluate((id) => fetch("/api/lab/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, changes: { tags: [], grade: null, gradeWhy: "", name: "", filledAt: null } }) }), filledIn.id); // as if never filled: the trader picks
    await openLab(page, "/" + encodeURIComponent(filledIn.id));
    await expect(page.locator('[data-part="verdict"]')).toBeVisible();
    await expect(page.locator(".lab-chips .sugg", { hasText: "clean sweep" })).toBeVisible(); // Claude's quick answers from the talk, to pick
    await page.locator('[data-grade="A+"]').click();
    await expect(page.locator('[data-grade="A+"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator('[data-grade="A+"]').click();
    await expect(page.locator('[data-grade="A+"]')).toHaveAttribute("aria-pressed", "false");
    await page.locator('[data-grade="A"]').click();
    await propose(page);
    await page.locator("summary.lab-quick-h").click(); // this setup won: what to do better is folded away (D68)
    await page.getByRole("button", { name: "Sweep too small" }).click();
    await page.locator("#labName").fill("Asia low sweep");
    await expect.poll(async () => (await saved()).name).toBe("Asia low sweep");
    // submit; a change after it makes it a draft again
    await page.keyboard.press("Escape"); // the talk's window closes
    await page.locator("#labSubmit").click();
    await expect(page.locator("#labSubmit")).toBeDisabled();
    const t = await saved();
    expect([t.submitted, t.grade, t.tags]).toEqual([true, "A", ["Sweep too small"]]);
    expect(t.entryChart && t.entryChart.nexusTable).toBeTruthy(); // the chart at the entry, kept with the trade
    await page.getByRole("button", { name: "Not real liquidity" }).click();
    await expect(page.locator("#labSubmit")).toBeEnabled();
    await expect(page.locator("#labCount")).toContainText("0 submitted");
  });

  test("Claude answers in a few words with things to click: show, go to, try, use, remember, a one-click reply, the rules checked", async ({ page, app }) => {
    // 2026-10-05, the trader on Claude's review of the SOL sell: "it couldn't really see the chart ... less text, more tools,
    // drawing, faster call to action, interactivity ... i'm trying to teach it so we can come up with a common ground"
    seed(app, 1);
    await finished(page, idOf(1)); // D100: the talk first; this test starts after it
    await openLab(page);
    const id = idOf(1), saved = async () => (await trades(page)).find((t) => t.id === id);
    await page.locator('[data-grade="A"]').click();
    await page.locator("#labName").fill("Asia low sweep"); await page.locator("#labName").blur();
    await talk(page);
    await page.locator("#labAsk").fill("the sweep took the Asia low");
    await page.locator("#labSend").click();
    const claude = page.locator(".lab-msg.claude").last();
    await expect(claude).toContainText("picture seen", { timeout: 15000 }); // the chart went with the message as a picture
    await expect(claude.locator(".txt")).not.toContainText("DO:");
    await expect(claude.locator(".txt")).not.toContainText("CHECK:");
    await expect(claude.locator(".txt")).not.toContainText("REPLY:");
    // the setup's rules, checked on this trade
    await expect(page.locator(".lab-checks li")).toHaveText(["KeptEntry after the turn", "BrokenStop beyond the sweep"]);
    // show: the level is marked on the chart, in Claude's colour, and kept with the trade
    await claude.getByRole("button", { name: "Show the level, the entry" }).click();
    await expect.poll(async () => (await saved()).drawings.filter((d) => d.by === "claude").map((d) => [d.tool, d.style.text, d.points[0].p])).toEqual([["horzray", "the entry", 0.0968]]);
    // go to: the replay moves to that moment
    await claude.getByRole("button", { name: /^Go to 05:00/ }).click();
    await page.waitForFunction(() => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date(ChartView.chart.replay.state().moment)) === "05:00");
    // try: that position beside the setup's own, as a lesson, with how it did
    await claude.getByRole("button", { name: "Try this position, a wider stop" }).click();
    await expect(page.locator("#labLessons li")).toHaveCount(1);
    await expect(page.locator("#labLessons li")).toContainText("stop 0.0950");
    // use as the why
    await claude.getByRole("button", { name: "Use as the why" }).click();
    await expect.poll(async () => (await saved()).gradeWhy).toBe("The sweep took the low and the 15m turned");
    // remember: kept for every trade, listed, and it can be taken out again
    await claude.getByRole("button", { name: "Remember this" }).click();
    await expect(claude.getByRole("button", { name: "Remembered" })).toBeDisabled();
    await page.locator(".lab-ground summary").click();
    await expect(page.locator(".lab-ground li .txt")).toHaveText(["A tap of a session low to the tick counts as a sweep"]);
    expect(await page.evaluate(() => fetch("/api/lab/ground").then((r) => r.json()).then((d) => d.ground.length))).toBe(1);
    await page.locator(".lab-ground li").getByRole("button", { name: "Remove" }).click(); await page.locator("#labConfirmYes").click();
    await expect(page.locator(".lab-ground li")).toHaveCount(0);
    // a reply in one click: Claude's question answered without typing
    await claude.getByRole("button", { name: "A tap is enough" }).click();
    await expect.poll(async () => (await saved()).dialog.map((m) => m.from)).toEqual(["trader", "claude", "trader", "claude", "trader", "claude"]); // the seeded talk first
    expect((await saved()).dialog[4].text).toBe("A tap is enough");
    await expect(page.locator(".lab-msg.claude").first().locator(".lab-replies")).toHaveCount(0); // only the newest answer offers replies
  });

  test("Help me phrase it works on the message, and keeping or using it is the trader's choice", async ({ page, app }) => {
    seed(app);
    await openLab(page);
    await talk(page);
    await page.locator("#labAsk").fill("sweep small no story");
    await page.getByRole("button", { name: "Phrase it with Claude" }).click();
    await expect(page.locator(".lab-sugg")).toContainText("Phrased: sweep small no story", { timeout: 20000 });
    await page.getByRole("button", { name: "Keep mine" }).click();
    await expect(page.locator("#labAsk")).toHaveValue("sweep small no story");
    await page.getByRole("button", { name: "Phrase it with Claude" }).click();
    await page.getByRole("button", { name: "Use this" }).click({ timeout: 20000 });
    await expect(page.locator("#labAsk")).toHaveValue(/^Phrased: /);
    // the box grows with its text
    const h0 = await page.locator("#labAsk").evaluate((e) => e.offsetHeight);
    await page.locator("#labAsk").fill("1\n2\n3\n4\n5\n6\n7");
    const h1 = await page.locator("#labAsk").evaluate((e) => ({ h: e.offsetHeight, fits: e.scrollHeight <= e.clientHeight + 1 }));
    expect(h1.h).toBeGreaterThan(h0);
    expect(h1.fits).toBe(true);
  });

  test("a new trade's coin is the chart's coin: candles that do not come never leave the last trade's chart under its name", async ({ page, app }) => {
    // the trader, 2026-10-13: "when i'm trying to create a new trade, i set the coin and then open it, the coin isn't reflecting
    // on the chart, i asked for ETH but i'm getting JTO" (the candles failed to load and the last chart stayed, named ETHUSD)
    seed(app, 1);
    await openLab(page, "/" + encodeURIComponent(idOf(1))); // an ALGO trade on the chart first
    await expect.poll(() => page.evaluate(() => ChartView.chart.onChart.coin)).toBe("ALGO");
    // ETH's candles do not come (here the test server has none: the same as the trader's server not answering)
    await page.getByRole("button", { name: "New trade" }).click();
    await page.locator('[data-pick-coin="ETH"]').click();
    await page.locator('[data-pick-tf="5m"]').click();
    await page.locator('[data-pick-at]').first().click();
    await page.getByRole("button", { name: "Open the chart" }).click();
    await expect(page.locator("#cvStatus")).toContainText("Did not load", { timeout: 10000 });
    await expect(page.locator("#cvStatus")).toHaveAttribute("title", /^ETH 5m: /);
    await expect(page.locator("#cvStatus")).toHaveClass(/err/);
    expect(await page.evaluate(() => ({ bars: ChartView.chart.bars.length, coin: ChartView.chart.onChart.coin }))).toEqual({ bars: 0, coin: "ETH" }); // nothing of ALGO left
    await expect(page.locator(".cv-legend")).not.toContainText("ALGO");
    await expect(page.getByRole("button", { name: "Draw a long" })).toBeDisabled(); // no position on another coin's prices
    await expect(page.getByRole("button", { name: "Draw a short" })).toBeDisabled();
    // candles that fail once and then come: one click loads them, and the position can be drawn
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.route(/\/api\/candles\?coin=ALGO&tf=5m/, (r) => r.abort());
    await page.getByRole("button", { name: "New trade" }).click();
    await page.locator('[data-pick-coin="ALGO"]').click();
    await page.locator('[data-pick-tf="5m"]').click();
    const local = await page.evaluate((t) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t)).replace(" ", "T"), AT - 8 * 3600000);
    await page.locator("#labNewAt").fill(local);
    await page.getByRole("button", { name: "Open the chart" }).click();
    await expect(page.locator("#cvStatus")).toContainText("Did not load", { timeout: 10000 });
    await expect(page.locator("#cvStatus")).toHaveAttribute("title", /^ALGO 5m: /);
    await expect(page.getByRole("button", { name: "Draw a long" })).toBeDisabled();
    await page.unroute(/\/api\/candles\?coin=ALGO&tf=5m/);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect.poll(() => page.evaluate(() => ({ bars: ChartView.chart.bars.length > 0, coin: ChartView.chart.onChart.coin, tf: ChartView.chart.onChart.tf })), { timeout: 15000 }).toEqual({ bars: true, coin: "ALGO", tf: "5m" });
    await expect(page.locator(".cv-legend")).toContainText("ALGO / U.S. Dollar · 5 ·");
    await expect(page.locator("#cvStatus")).not.toHaveClass(/err/);
    await expect(page.locator("#cvStatus")).not.toHaveClass(/err/);
    await expect(page.getByRole("button", { name: "Draw a long" })).toBeEnabled();
  });

  test("a new trade under stress: a coin changed before opening, a second trade before the first loads, a timeframe switch, no candles, the address alone", async ({ page, app }) => {
    seed(app, 1);
    const at = (t) => page.evaluate((t) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t)).replace(" ", "T"), t);
    const chartIs = () => page.evaluate(() => ({ coin: ChartView.chart.onChart.coin, tf: ChartView.chart.onChart.tf, bars: ChartView.chart.bars.length > 0 }));
    const open = async (coin, tf, moment) => {
      await page.getByRole("button", { name: "New trade" }).click();
      await page.locator(`[data-pick-coin="${coin}"]`).click();
      await page.locator(`[data-pick-tf="${tf}"]`).click();
      await page.locator("#labNewAt").fill(await at(moment));
      await page.getByRole("button", { name: "Open the chart" }).click();
    };
    await openLab(page, "/" + encodeURIComponent(idOf(1)));
    // a coin changed in the picker before opening: the last pick is the chart's
    await page.getByRole("button", { name: "New trade" }).click();
    await page.locator('[data-pick-coin="ETH"]').click();
    await page.locator('[data-pick-coin="ALGO"]').click();
    await expect(page.locator('[data-pick-coin="ALGO"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-pick-coin="ETH"]')).toHaveAttribute("aria-pressed", "false");
    await page.locator('[data-pick-tf="5m"]').click();
    await page.locator("#labNewAt").fill(await at(AT - 8 * 3600000));
    await page.getByRole("button", { name: "Open the chart" }).click();
    await expect.poll(chartIs, { timeout: 15000 }).toEqual({ coin: "ALGO", tf: "5m", bars: true });
    await expect(page.locator("#labDetail .lab-sub")).toContainText("ALGO, 5m");
    // a second new trade before the first one's candles are in: only the last one is on the chart
    await page.getByRole("button", { name: "Cancel" }).click();
    await open("ETH", "15m", AT - 8 * 3600000);
    await page.getByRole("button", { name: "Cancel" }).click();
    await open("ALGO", "15m", AT - 6 * 3600000);
    await expect.poll(chartIs, { timeout: 15000 }).toEqual({ coin: "ALGO", tf: "15m", bars: true });
    await expect(page.locator("#cvStatus")).not.toHaveClass(/err/);
    await expect(page.locator("#labDetail .lab-sub")).toContainText("ALGO, 15m");
    // a timeframe switched while placing it: the position is still drawn on the coin's candles, and the trade is the coin's
    await page.locator('.chart-bar .tf[data-tf="5m"]:visible').click();
    await expect.poll(chartIs, { timeout: 15000 }).toEqual({ coin: "ALGO", tf: "5m", bars: true });
    await expect(page.getByRole("button", { name: "Draw a long" })).toBeEnabled();
    await page.getByRole("button", { name: "Draw a long" }).click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 3], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.close) }; });
    await page.mouse.click(p.x, p.y);
    await expect(page).toHaveURL(/\/trade\/mine/, { timeout: 10000 });
    const mine = (await trades(page)).find((t) => t.source === "mine");
    expect(mine.coin).toBe("ALGO");
    const bar = await page.evaluate(() => ChartView.chart.bars.length);
    expect(bar).toBeGreaterThan(0);
    // a moment with no candles: said, and nothing to draw on
    await open("ALGO", "5m", Date.UTC(2012, 0, 2, 9, 0));
    await expect(page.locator("#cvStatus")).toContainText(/No 5m candles for ALGO|Did not load/, { timeout: 15000 });
    await expect(page.getByRole("button", { name: "Draw a long" })).toBeDisabled();
    // the address alone opens the picker, not a chart of nothing
    await page.goto("/review/new?asof=" + ASOF);
    await expect(page.locator('[data-pick-coin="ALGO"]')).toBeVisible({ timeout: 15000 });
  });

  test("a new trade: pick the moment, draw a long, the panel fills; moving it updates it; deleting asks, Keep it keeps it, Delete bins it, Restore brings it back", async ({ page, app }) => {
    seed(app, 1);
    await openLab(page);
    await page.getByRole("button", { name: "New trade" }).click();
    await page.locator('[data-pick-coin="ALGO"]').click();
    await page.locator('[data-pick-tf="15m"]').click();
    const local = await page.evaluate((t) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t)).replace(" ", "T"), AT - 8 * 3600000);
    await page.locator("#labNewAt").fill(local);
    await page.getByRole("button", { name: "Open the chart" }).click();
    await expect(page).toHaveURL(/\/trade\/new/);
    await ready(page);
    expect(await page.evaluate(() => ChartView.chart.replay.state().moment)).toBe(AT - 8 * 3600000);
    await page.getByRole("button", { name: "Draw a long" }).click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 3], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.close) }; });
    await page.mouse.click(p.x, p.y);
    await expect(page.locator("#labDetail .lab-sub")).toContainText("your trade", { timeout: 10000 });
    await expect(page).toHaveURL(/\/trade\/mine/);
    let mine = (await trades(page)).find((t) => t.source === "mine");
    expect(mine.side).toBe(1);
    // D87 (2026-10-08: "i'm just playing around the chart i need the system to wait for my confirmation go"): saved, not read
    expect([mine.ready, mine.entryChart]).toEqual([false, null]);
    await expect(page.locator("#labGo")).toBeVisible();
    for (const sel of ["#labEntry", '[data-part="talk"]', "#labStory", "#labLock", "#labPath"]) await expect(page.locator(sel)).toHaveCount(0);
    // the replay bar's status keeps its words while the bar has room (2026-10-08: "Entry price not r..." with room to spare)
    await expect(page.locator("#rpResult")).toHaveText("Entry price not reached");
    expect(await page.locator("#rpResult").evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    // the drawing's settings bar never lies on the drawing it belongs to (2026-10-05: the position opens in the middle of the
    // chart, where the bar used to sit: the target could not be grabbed)
    const clear = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(), m = document.getElementById("dtMenu").getBoundingClientRect();
      const pts = [0, 1, 2].map((i) => ({ x: r.left + c.xOf(d.points[0].t), y: r.top + c.series.priceToCoordinate(d.points[i].p) }));
      return { shown: !document.getElementById("dtMenu").hidden && m.width > 0, covered: pts.filter((q) => q.x >= m.left - 4 && q.x <= m.right + 4 && q.y >= m.top - 4 && q.y <= m.bottom + 4).length }; });
    expect(clear.covered).toBe(0);
    // the position just drawn is on the chart whole: its stop and its target inside the price scale (2026-10-05: with the entry
    // in the middle fewer candles set the scale, and the target of a new trade lay above the chart, out of reach)
    const inView = () => page.evaluate(() => { const c = ChartView.chart, h = document.getElementById("cvChart").clientHeight; return ChartView.tools.list.filter((x) => x.tool === "long" || x.tool === "short").flatMap((d) => d.points.slice(0, 3).map((q) => c.series.priceToCoordinate(q.p))).every((y) => y > 20 && y < h - 40); });
    await expect.poll(inView).toBe(true);
    // move the target up: the trade follows
    const g = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[2].t), y: r.top + c.series.priceToCoordinate(d.points[2].p) }; });
    await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x, g.y - 40, { steps: 6 }); await page.mouse.up();
    await expect.poll(async () => (await trades(page)).find((t) => t.id === mine.id).target).toBeGreaterThan(mine.target);
    await expect(page.locator("#labEntry")).toHaveCount(0); // moved before Go: still nothing read
    // Go: the snapshot at the entry, ready, the read; then the review and the lock are there
    await page.locator("#labGo").click();
    await expect.poll(async () => { const t = (await trades(page)).find((x) => x.id === mine.id); return [t.ready, !!t.entryChart]; }).toEqual([true, true]);
    await expect(page.locator('[data-part="talk"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator("#labLock")).toBeVisible();
    await expect(page.locator("#labGo")).toHaveCount(0);
    // moved after Go: the page says so and offers Go again, nothing is read behind the trader's back
    const g2 = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[2].t), y: r.top + c.series.priceToCoordinate(d.points[2].p) }; });
    await page.mouse.move(g2.x, g2.y); await page.mouse.down(); await page.mouse.move(g2.x, g2.y - 20, { steps: 4 }); await page.mouse.up();
    await expect(page.locator(".lab-go.again")).toBeVisible();
    await page.getByRole("button", { name: "Go again" }).click();
    await expect(page.locator(".lab-go.again")).toHaveCount(0);
    // removing the position asks; Keep it keeps everything
    await page.evaluate(() => { const tl = ChartView.tools; tl.setList(tl.list); }); // nothing selected
    await page.locator("#labDelete").click();
    await expect(page.locator("#labConfirm")).toBeVisible();
    await page.getByRole("button", { name: "Keep it" }).click();
    expect((await trades(page)).find((t) => t.id === mine.id).deletedAt).toBeNull();
    // The Delete key on the selected position removes the POSITION, never the trade (2026-10-06: "the position can be deleted
    // if isn't locked yet and not cause the full trade to get deleted by it ... handle all possible scenarios")
    const mid = () => page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + (c.xOf(d.points[0].t) + c.xOf(d.points[3].t)) / 2, y: r.top + c.series.priceToCoordinate((d.points[0].p + d.points[2].p) / 2) }; });
    const onChart = () => page.evaluate(() => ChartView.tools.list.some((d) => d.id === "trade-position"));
    const kept = async () => (await trades(page)).find((t) => t.id === mine.id);
    await talk(page); await page.locator("#labAsk").fill("that is all"); await page.locator("#labSend").click(); await page.locator("#labWrap").click({ timeout: 15000 }); await expect(page.locator("#labHint")).toContainText("Claude filled the review", { timeout: 30000 }); // D115: filled by itself, then the trader works on // D100: the fields show once the talk is done
    await page.locator("#labName").fill("My setup"); // a review in progress
    await expect.poll(async () => (await kept()).name).toBe("My setup");
    let m = await mid();
    await page.mouse.click(m.x, m.y); // the middle of its profit zone selects it
    await expect(page.locator("#dtMenu")).toBeVisible();
    await page.keyboard.press("Delete");
    await expect(page.locator("#labConfirmTitle")).toHaveText("Delete the position?"); await page.locator("#labConfirmYes").click();
    await expect.poll(onChart).toBe(false);
    await expect(page.locator("#labConfirm")).toBeHidden(); // nothing is asked: nothing is lost
    await expect.poll(async () => { const t = await kept(); return [t.positionOff, t.deletedAt, t.name, t.side, t.grade, t.dialog.length]; }).toEqual([true, null, "My setup", null, null, 0]); // 2026-11-07: the review goes with the position, the name stays
    await expect(page.locator(".lab-nopos")).toContainText("no position");
    await expect(page.locator(".lab-msg")).toHaveCount(0);
    await expect(page.locator("#labSubmit")).toBeDisabled();
    await expect(page.locator("#labLock")).toHaveCount(0);
    // it is still there after a reload, without a position on the chart
    await page.reload(); await ready(page);
    expect(await onChart()).toBe(false);
    await expect(page.locator(".lab-nopos")).toBeVisible();
    // a short drawn now is the trade's new position (the other side, too)
    await page.locator('.lab-nopos [data-tool="short"]').click();
    const p2 = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 4], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.close) }; });
    await page.mouse.click(p2.x, p2.y);
    await expect.poll(async () => { const t = await kept(); return [t.positionOff, t.side]; }).toEqual([false, -1]);
    await expect.poll(onChart).toBe(true);
    await expect(page.locator(".lab-nopos")).toHaveCount(0);
    expect((await trades(page)).filter((t) => t.source === "mine").length).toBe(1); // still one trade, not two
    // a new position is read with Go before it is locked (D104)
    await expect(page.locator(".lab-go")).toBeVisible();
    await page.locator("#labGo").click();
    // locked: the position stays, and the page says why
    await page.locator("#labLock").click();
    await expect.poll(async () => (await kept()).locked).toBe(true);
    m = await mid(); await page.mouse.click(m.x, m.y); await page.keyboard.press("Delete");
    await expect(page.locator("#labHint")).toContainText("locked");
    expect(await onChart()).toBe(true);
    await page.locator("#labUnlock").click();
    await expect.poll(async () => (await kept()).locked).toBe(false);
    // submitted: the position stays too. The fill went with the old position, so the talk and the fill run again (D115)
    await talk(page); await page.locator("#labAsk").fill("that is all"); await page.locator("#labSend").click(); await page.locator("#labWrap").click({ timeout: 15000 }); await expect(page.locator("#labHint")).toContainText("Claude filled the review", { timeout: 30000 });
    await expect(page.locator('[data-grade="A"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator("#labSubmit").click();
    await expect.poll(async () => (await kept()).submitted).toBe(true);
    m = await mid(); await page.mouse.click(m.x, m.y); await page.keyboard.press("Delete");
    await expect(page.locator("#labHint")).toContainText("submitted");
    expect(await onChart()).toBe(true);
    expect((await kept()).positionOff).toBeFalsy();
    // the whole trade goes only by Delete this trade, after a yes
    await page.locator("#labDelete").click();
    await page.locator("#labConfirmYes").click();
    await expect.poll(async () => (await kept()).deletedAt).not.toBeNull();
    // the bin, and back
    await page.locator("#labBinLink").click();
    await page.locator("#labItems button[data-trade]").first().click();
    await page.getByRole("button", { name: "Restore this trade" }).click();
    await expect.poll(async () => (await trades(page)).find((t) => t.id === mine.id).deletedAt).toBeNull();
  });

  test("on a setup, the trader's positions are lessons: dragging the rules' position keeps it and adds your version, a drawn long is another, deleting asks, nothing overrides", async ({ page, app }) => {
    // 2026-10-04: "I couldn't move the position, adding a new position overrides the old and I couldn't delete the new and go
    // back to the old; the position I drew shouldn't override, it shall be a lesson to that review"
    seed(app, 2);
    await openLab(page);
    const id = idOf(1), saved = async () => (await trades(page)).find((t) => t.id === id);
    const posXY = (which, k) => page.evaluate(([which, k]) => { const c = ChartView.chart, d = which === "rules" ? ChartView.tools.list.find((x) => x.id === "trade-position") : ChartView.tools.list.filter((x) => x.id !== "trade-position" && (x.tool === "long" || x.tool === "short"))[which], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + (c.xOf(d.points[0].t) + c.xOf(d.points[3].t)) / 2, y: r.top + c.series.priceToCoordinate((d.points[0].p + d.points[k].p) / 2), entry: d.points[0].p }; }, [which, k]);
    // drag the rules' position up: it springs back, your version stays where you dropped it
    const a = await posXY("rules", 2);
    await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x, a.y - 50, { steps: 6 }); await page.mouse.up();
    await expect.poll(async () => (await saved()).drawings.filter((d) => d.tool === "long").length).toBe(1);
    const rules = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").points[0].p);
    expect(rules).toBeCloseTo(0.0968, 10); // the rules' entry, where it was
    const lesson = (await saved()).drawings[0];
    expect(lesson.points[0].p).toBeGreaterThan(0.0968);
    await expect(page.locator("#labLessons li")).toHaveCount(1);
    // a long drawn: a second lesson on the same setup, no new trade
    await page.locator('#dtBar [data-tool="long"]').click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 8], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.low) }; });
    await page.mouse.click(p.x, p.y);
    await expect(page.locator("#labLessons li")).toHaveCount(2);
    expect((await trades(page)).filter((t) => t.source === "mine")).toHaveLength(0);
    expect(await page.evaluate(() => ChartView.lab.t.id)).toBe(id); // still the same setup
    // deleting a lesson asks: Keep it keeps it, Delete removes it
    await page.locator("#labLessons [data-lesson-del]").first().click();
    await expect(page.locator("#labConfirm")).toBeVisible();
    await page.getByRole("button", { name: "Keep it" }).click();
    await expect(page.locator("#labLessons li")).toHaveCount(2);
    const b = await posXY(1, 2);
    await page.mouse.click(b.x, b.y); await expect(page.locator("#dtMenu")).toBeVisible();
    await page.keyboard.press("Delete");
    await expect(page.locator("#labConfirm")).toBeVisible();
    await page.getByRole("button", { name: "Delete lesson" }).click();
    await expect(page.locator("#labLessons li")).toHaveCount(1);
    await expect.poll(async () => (await saved()).drawings.filter((d) => d.tool === "long").length).toBe(1);
    // the rules' position cannot be deleted from the chart
    const c = await page.evaluate(() => { const ch = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + (ch.xOf(d.points[0].t) + ch.xOf(d.points[3].t)) / 2, y: r.top + ch.series.priceToCoordinate(d.points[1].p) - 3 }; }); // the bottom of its stop zone, clear of the lesson
    await page.mouse.click(c.x, c.y); await expect(page.locator("#dtMenu")).toBeVisible();
    await page.keyboard.press("Delete");
    await expect(page.locator("#labConfirmTitle")).toHaveText("Delete the position?"); await page.locator("#labConfirmYes").click();
    expect(await page.evaluate(() => ChartView.tools.list.some((x) => x.id === "trade-position"))).toBe(true);
    // the lessons stay with the setup after leaving it and coming back
    await page.locator("#labItems button[data-trade]").nth(1).click(); await ready(page);
    await page.locator("#labItems button[data-trade]").nth(0).click(); await ready(page);
    await expect(page.locator("#labLessons li")).toHaveCount(1);
    expect(await page.evaluate(() => ChartView.tools.list.filter((x) => x.tool === "long").length)).toBe(2);
  });

  test("the setup's position reaches to where it hit the stop or the target", async ({ page, app }) => {
    // 2026-10-04: "the position of the review should get its width wider to the level where it hit the SL/TP"
    seed(app, 1); // the setup's outcome: 60 minutes after its entry
    await openLab(page);
    const end = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return d.points[3].t - d.points[0].t; });
    expect(end).toBe(60 * 60000);
  });

  test("the review follows what is there now: lock, talk, delete both messages, unlock, move, Go again, talk; start the talk over; clean the review", async ({ page, app }) => {
    // 2026-10-11 (D104): "i deleted claude's message and mine and i changed the position place and then locked it again. it
    // seems like the system and claude are not smart to random changes like i did ... also i want the option to wipe the
    // entire conversation with one click ... or clean the review of a trade fully, unlike delete, keep the trade"
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null, ready: true };
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine]));
    await openLab(page);
    const saved = async () => (await trades(page))[0];
    const post = (url, body) => page.evaluate(([u, b]) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [url, body]);
    await page.locator("#labLock").click();
    await expect.poll(async () => (await saved()).locked).toBe(true);
    // the talk, then both messages deleted
    await talk(page);
    await page.locator("#labAsk").fill("the sweep took the Asia low, flag it"); await page.locator("#labSend").click();
    await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
    await expect(page.locator("#labTalkRestart")).toBeVisible();
    for (let k = 2; k > 0; k--) { await page.locator(".lab-msg").first().hover(); await page.locator(".lab-msg").first().getByRole("button", { name: "Delete" }).click(); await page.locator("#labConfirmYes").click(); await expect.poll(async () => (await saved()).dialog.length).toBe(k - 1); }
    await expect(page.locator("#labTalkRestart")).toBeHidden(); // nothing left to start over
    await page.keyboard.press("Escape");
    // unlocked and moved: Go again, no lock until then; the page says so after a reload too (the server holds it)
    await page.locator("#labUnlock").click();
    await expect.poll(async () => (await saved()).locked).toBe(false);
    await post("/api/lab/trades/update", { id: mine.id, changes: { entry: 0.0970, stop: 0.0957, target: 0.0992 } });
    await page.reload(); await ready(page);
    await expect(page.locator(".lab-go.again")).toBeVisible();
    await expect(page.locator("#labLock")).toHaveCount(0);
    expect((await saved()).entryChart).toBeNull();
    await page.locator("#labGo").click();
    await expect(page.locator("#labLock")).toBeVisible({ timeout: 15000 });
    await expect(page.locator(".lab-go")).toHaveCount(0);
    // the talk again: Claude reads that the position moved, and nothing of the deleted messages
    await talk(page);
    await page.locator("#labAsk").fill("a new look"); await page.locator("#labSend").click();
    await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
    await expect(page.locator(".lab-msg.claude .txt")).toContainText("moved seen");
    await expect(page.locator(".lab-msg.claude .txt")).toContainText("old talk gone");
    // start the talk over: one click, asked first, kept in the history
    await page.locator("#labTalkRestart").click();
    await expect(page.locator("#labConfirmText")).toContainText("Start the talk over".length ? "The talk and what Claude wrote from it" : "");
    await page.locator("#labConfirmYes").click();
    await expect.poll(async () => (await saved()).dialog.length).toBe(0);
    await page.keyboard.press("Escape");
    // clean the review: the trade and its position stay, everything else as if just opened
    await post("/api/lab/trades/update", { id: mine.id, changes: { name: "London sweep", grade: "A" } });
    await page.reload(); await ready(page);
    // Redo with Claude and Clean stand on the title's line, also in the narrowest panel (1280px)
    await page.setViewportSize({ width: 1280, height: 800 });
    const line = await page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); return [r(".lab-id").top, r("#labRedo").top, r("#labClean").top].map((x) => Math.round(x)); });
    expect(Math.abs(line[1] - line[0])).toBeLessThanOrEqual(6);
    expect(line[2]).toBe(line[1]);
    await page.locator("#labClean").click();
    await expect(page.locator("#labConfirmText")).toContainText("as if you just opened the trade");
    await page.locator("#labConfirmYes").click();
    await expect.poll(async () => { const t = await saved(); return [t.name, t.grade, t.locked, t.ready, t.dialog.length, t.entry]; }).toEqual(["", null, false, false, 0, 0.0970]);
    await expect(page.locator(".lab-go")).toBeVisible();
    await expect(page.locator("#labClean")).toHaveCount(0); // nothing left to clean
    await expect(page.locator(".lab-ver .k").first()).toHaveText("Kept before you cleaned the review");
    expect(errors).toEqual([]);
  });

  test("a locked trade of the trader's own opens without an error and shows its result in R, no fees, reaching to its exit", async ({ page, app }) => {
    // 2026-10-05: "there's inconsistancy in the take profit": the panel said +0.7R (after fees), the replay +1.5R, and the
    // hint "Cannot read properties of null (reading 'outcome')"
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null, locked: true, result: { exit: "target", R: 1.617, at: at + 62 * 60000, mins: 62 } }; // R as it was stored, after fees
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine]));
    await openLab(page);
    await expect(page.locator(".lab-outcome .lab-res")).toHaveText("Target hit, +1.7R"); // 0.0022 / 0.0013, as the replay counts it
    await expect(page.locator("#labHint")).not.toContainText("Cannot read");
    const end = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return d.points[3].t - d.points[0].t; });
    expect(end).toBe(62 * 60000);
    expect(errors).toEqual([]);
  });

  test("a rules setup is in at its entry moment, and its result is the one under the trader's rule", async ({ page, app }) => {
    // 2026-10-05: the replay waited for the entry price on a rules setup too (a market entry at the trigger's close): when
    // price left at once it "entered" hours or days later, another trade. And 4 setups the study closed at the day's end
    // showed that result where the trader's rule lets the trade run to its stop or target.
    const at = AT - 8 * 3600000, far = { id: "rules|far", source: "rules", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.09, stop: 0.089, target: 0.0915, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [],
      rules: { set: "sweep", kz: "London", level: "Asia low", targetName: "PDH", plannedR: 1.5, outcome: { R: 0.49, exit: "time", mins: 755, noFees: true } }, result: { exit: "target", R: 1.5, at: at + 975 * 60000, mins: 975, noFees: true }, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([far]));
    await openLab(page);
    // the panel and the list: the result under the trader's rule, and what the study did, said once
    await expect(page.locator(".lab-outcome .lab-res")).toHaveText("Target hit, +1.5R");
    await expect(page.locator(".lab-outcome")).toContainText("The study closed it at the day's end at +0.5R");
    await expect(page.locator("#labItems button[aria-current='true'] .res")).toHaveText("+1.5R");
    // the position reaches to that exit, and its trade starts at the entry moment although the price (0.09) is far from the candles
    const pos = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return { width: d.points[3].t - d.points[0].t, market: d.market }; });
    expect(pos).toEqual({ width: 975 * 60000, market: true });
    await page.evaluate(() => ChartView.chart.replay.step(4));
    await expect.poll(() => page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"), tr = ChartView.tools.tradeOf(d); return tr.entered === ChartView.chart.barAt(ChartView.lab.t.entryTime).time; })).toBe(true);
    // a position the trader draws on it (a lesson) waits for its price, as before
    const moved = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + (c.xOf(d.points[0].t) + c.xOf(d.points[3].t)) / 2, y: r.top + c.series.priceToCoordinate(0.0902) }; });
    await page.mouse.move(moved.x, moved.y); await page.mouse.down(); await page.mouse.move(moved.x, moved.y - 30, { steps: 5 }); await page.mouse.up();
    await expect.poll(() => page.evaluate(() => ChartView.tools.list.filter((x) => x.id !== "trade-position" && x.tool === "long").map((x) => !!x.market))).toEqual([false]);
  });

  test("a position that runs long stays clear of the Nexus table", async ({ page, app }) => {
    // 2026-10-05, the walk through all 42 trades: 3 positions that ran for hours reached under the table in the corner. The
    // price scale then leaves the table's height free at the top, so the position's top edge sits below it.
    const at = AT - 20 * 3600000, long = { id: "rules|long", source: "rules", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [],
      rules: { set: "sweep", kz: "London", level: "Asia low", targetName: "PDH", plannedR: 1.7, outcome: { R: 1.69, exit: "target", mins: 900, noFees: true } }, result: { exit: "target", R: 1.69, at: at + 900 * 60000, mins: 900, noFees: true }, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([long]));
    await page.setViewportSize({ width: 1600, height: 900 });
    await openLab(page);
    const where = () => page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(), t = document.querySelector(".nx-table").getBoundingClientRect();
      const top = r.top + Math.min(...d.points.slice(0, 3).map((q) => c.series.priceToCoordinate(q.p))), x1 = r.left + c.xOf(d.points[0].t), x2 = r.left + c.xOf(d.points[3].t);
      return { reachesUnder: t.width > 0 && x2 >= t.left && x1 <= t.right, clear: top >= t.bottom }; });
    await expect.poll(where).toEqual({ reachesUnder: true, clear: true });
  });

  test("the position is drawn above every other drawing, its left dot moves the entry between the stop and the target, its right dot sets its width", async ({ page, app }) => {
    // 2026-10-05: "make sure the position drawing is always top layered above everything tools and indicators. and the left
    // side of the position circle should also be able to adjust the height of the position vertically like in tradingview
    // and the right dot to adjust the width, i'm talking about the dots on the entry level"
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0958, target: 0.0983, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine]));
    await page.setViewportSize({ width: 1664, height: 900 }); // 1600 right of the rail (D148)
    await openLab(page);
    const saved = async () => (await trades(page))[0];
    // a line drawn after the position is still painted under it, and a click where both lie takes the position
    expect(await page.evaluate(() => ChartView.mark({ label: "a level", price: 0.0968 }))).toBe(true);
    expect(await page.evaluate(() => ChartView.tools.paintOrder())).toEqual(["horzray", "long"]);
    const dot = (i) => page.evaluate((i) => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[i === 3 ? 3 : 0].t), y: r.top + c.series.priceToCoordinate(d.points[0].p) }; }, i);
    // the left dot on the entry line is the position's anchor, as in TradingView (2026-10-13: "why the position draw dot that
    // exist on the entry line on the left doesn't allow the position drawing to adjust width/height as it does in tradingview"):
    // it moves the entry up and down and the start left and right; the stop and the target keep their prices, the right edge
    // stays, so the zones change their height and the position its width (2026-10-05: never the whole position)
    const right0 = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").points[3].t);
    const left = await dot(0);
    await page.mouse.move(left.x, left.y);
    expect(await page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("move");
    await page.mouse.down(); await page.mouse.move(left.x + 60, left.y - 40, { steps: 6 }); await page.mouse.up();
    await expect.poll(async () => (await saved()).entry).toBeGreaterThan(0.0968);
    let t = await saved();
    expect(t.entryTime).toBeGreaterThan(at); // the start moved right with the dot
    expect([t.stop, t.target]).toEqual([0.0958, 0.0983]); // where they were
    expect(t.target - t.entry).toBeLessThan(0.0015); // the target zone is lower now, the stop zone higher
    let pos = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").points);
    expect(pos[3].t).toBe(right0); // the right edge stays: the position is narrower
    expect(new Set(pos.slice(0, 3).map((q) => q.t)).size).toBe(1); // the stop and the target dots stand at the new start
    // dragged left, the position grows wider from the left
    const back = await dot(0);
    await page.mouse.move(back.x, back.y); await page.mouse.down(); await page.mouse.move(back.x - 150, back.y, { steps: 8 }); await page.mouse.up();
    await expect.poll(async () => (await saved()).entryTime).toBeLessThan(t.entryTime);
    t = await saved();
    pos = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").points);
    expect(pos[3].t).toBe(right0);
    t = await saved();
    // and it never crosses the target: dragged far above, the entry stops short of it
    const again = await dot(0);
    await page.mouse.move(again.x, again.y); await page.mouse.down(); await page.mouse.move(again.x, again.y - 400, { steps: 8 }); await page.mouse.up();
    await expect.poll(async () => (await saved()).entry).toBeGreaterThan(t.entry);
    t = await saved();
    expect(t.entry).toBeLessThan(0.0983);
    expect([t.stop, t.target]).toEqual([0.0958, 0.0983]);
    // the right dot on the entry line: the width, nothing else
    const width0 = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return d.points[3].t - d.points[0].t; });
    const right = await dot(3);
    await page.mouse.move(right.x, right.y);
    expect(await page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("ew-resize");
    await page.mouse.down(); await page.mouse.move(right.x + 90, right.y - 25, { steps: 6 }); await page.mouse.up();
    expect(await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return d.points[3].t - d.points[0].t; })).toBeGreaterThan(width0);
    const after = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return d.points.slice(0, 3).map((q) => q.p); });
    expect(after[0]).toBeCloseTo(t.entry, 9);
    expect(after[1]).toBeCloseTo(t.stop, 9);
    expect(after[2]).toBeCloseTo(t.target, 9);
    // the start never passes the right edge: dragged far right it stops a candle short of it
    const far = await dot(0);
    await page.mouse.move(far.x, far.y); await page.mouse.down(); await page.mouse.move(far.x + 2000, far.y, { steps: 10 }); await page.mouse.up();
    const pos2 = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").points);
    expect(pos2[0].t).toBeLessThan(pos2[3].t);
    
  });

  test("the crosshair stays while a position is dragged, pinned to the point in hand", async ({ page, app }) => {
    // 2026-10-10: "when i drag the position vertically or horizontally it has to still appear ... stuck to the point where i'm
    // dragging, like in tradingview". The layer captures the pointer for a drag, so the chart got no mouse move and dropped
    // its crosshair; now the layer tells the chart where the crosshair stands: on the dragged point (a line's price, snapped
    // when the magnet took it), or on the pointer when the whole drawing moves.
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0958, target: 0.0983, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine]));
    await page.setViewportSize({ width: 1832, height: 900 }); // 1600 right of the rail (D148), the rail 232px wide since 2026-11-08
    await openLab(page);
    const where = (i, mid) => page.evaluate(([i, mid]) => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); const x = mid ? r.left + (c.xOf(d.points[0].t) + c.xOf(d.points[3].t)) / 2 : r.left + c.xOf(d.points[0].t); return { x, y: r.top + c.series.priceToCoordinate(d.points[i].p) }; }, [i, mid]);
    // the crosshair on the chart's top canvas, by its own grey (#9C9C9C): the share of the column near x (the vertical line sits on a candle) and of the row at y painted in that grey
    const lines = (x, y) => page.evaluate(([x, y]) => { const top = [...document.querySelectorAll("#cvChart canvas")][1]; const r = top.getBoundingClientRect(), k = top.width / r.width, ctx = top.getContext("2d"); const cx = Math.round((x - r.left) * k), cy = Math.round((y - r.top) * k), half = Math.ceil((ChartView.chart.chart.timeScale().options().barSpacing / 2 + 2) * k); const d = ctx.getImageData(0, 0, top.width, top.height).data; const grey = (i) => d[i + 3] > 200 && Math.abs(d[i] - 156) <= 3 && Math.abs(d[i + 1] - 156) <= 3 && Math.abs(d[i + 2] - 156) <= 3; let col = 0, row = 0; for (let x2 = Math.max(0, cx - half); x2 <= Math.min(top.width - 1, cx + half); x2++) { let n = 0; for (let y2 = 0; y2 < top.height; y2++) if (grey((y2 * top.width + x2) * 4)) n++; col = Math.max(col, n); } for (let y2 = Math.max(0, cy - 3); y2 <= Math.min(top.height - 1, cy + 3); y2++) { let n = 0; for (let x2 = 0; x2 < top.width; x2++) if (grey((y2 * top.width + x2) * 4)) n++; row = Math.max(row, n); } return { col: col / top.height, row: row / top.width }; }, [x, y]);
    // the whole position dragged: the crosshair follows the pointer
    const body = await where(0, true);
    await page.mouse.move(body.x, body.y + 4); await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("pointer"); // a drawing under the pointer
    await page.mouse.down(); await page.mouse.move(body.x - 70, body.y + 40, { steps: 6 }); await page.waitForTimeout(200);
    expect(await page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("grabbing"); // held and dragged // into the candles: the replay stands at the entry, the right is empty
    const moving = await lines(body.x - 70, body.y + 40);
    await page.mouse.up();
    // the dashed lines run half the way in open space (about 0.5); through the position's own box less of the grey shows
    expect(moving.col, JSON.stringify(moving)).toBeGreaterThan(0.2);
    expect(moving.row, JSON.stringify(moving)).toBeGreaterThan(0.2);
    // the stop's dot dragged, the mouse wandering to the right: the crosshair stays on the dot, its candle and its price
    const stop = await where(1, false);
    await page.mouse.move(stop.x, stop.y); await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("ns-resize");
    await page.mouse.down(); await page.mouse.move(stop.x + 45, stop.y + 30, { steps: 6 }); await page.waitForTimeout(200);
    const stopY = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return r.top + c.series.priceToCoordinate(d.points[1].p); });
    const spacing = await page.evaluate(() => ChartView.chart.chart.timeScale().options().barSpacing);
    const pinned = await lines(stop.x, stopY), atMouse = await lines(stop.x + 45, stopY);
    await page.mouse.up();
    expect(pinned.row, JSON.stringify(pinned)).toBeGreaterThan(0.2);
    expect(pinned.col, JSON.stringify(pinned)).toBeGreaterThan(0.2); // on the dot's candle
    if (spacing * 1.5 < 45) expect(atMouse.col, JSON.stringify(atMouse)).toBeLessThan(0.1); // not on the mouse's candle (when the mouse is on another one)
  });

  test("a position says nothing on its entry line; once a candle is in, the trade is one solid block with its state beside the line", async ({ page, app }) => {
    // 2026-10-05: "i don't like how the dialog hiding the entry line of the not triggered in the position drawing ... better
    // none ... once it touches a candle the position starts to draw. also the background should not just fill with the
    // candles but the full background of red/green to be filled like in tradingview"
    seed(app, 1);
    await openLab(page);
    const look = () => page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), L = ChartView.tools.lookOf(d), ye = c.series.priceToCoordinate(d.points[0].p); return { fill: L.fill, labels: L.labels.map((x) => ({ text: x.text, kind: x.kind, y: x.y, off: Math.round(Math.abs(x.y - ye)) })), ye, entryBar: c.barAt(d.points[0].t).time, prices: d.points.slice(0, 3).map((q) => q.p) }; });
    // at the entry moment no candle is in yet: the two zones, no block, and nothing written on the entry line. Only the ratio
    // beside it (2026-10-31, the trader: "i just need the risk to reward", as TradingView's middle label)
    let L = await look();
    expect(L.fill).toBeNull();
    expect(L.labels.map((x) => x.kind)).toEqual(["target", "stop", "rr"]);
    expect(L.labels.find((x) => x.kind === "rr").text).toBe(`Risk/reward ratio: ${(Math.abs(L.prices[2] - L.prices[0]) / Math.abs(L.prices[1] - L.prices[0])).toFixed(2)}`);
    expect(L.labels.every((x) => x.off >= 12)).toBe(true);
    // the replay goes on: the trade is ONE block from the entry candle and price to where the price stands
    await page.evaluate(() => ChartView.chart.replay.step(3));
    await expect.poll(async () => (await look()).fill !== null).toBe(true);
    L = await look();
    expect(L.fill.t1).toBe(L.entryBar);
    expect(L.fill.t2).toBeGreaterThan(L.fill.t1);
    expect(L.fill.p1).toBe(L.prices[0]);
    const state = L.labels.find((x) => x.kind === "state");
    expect(state.text).toMatch(/^(Open|Closed) [+-]\d+\.\d\dR$/);
    expect(state.off).toBeGreaterThanOrEqual(12); // beside the entry line, never on it
    expect(L.labels.filter((x) => x.kind === "rr").length).toBe(1); // the ratio stays once the trade is in
    const rrBox = L.labels.find((x) => x.kind === "rr");
    if (Math.sign(state.y - L.ye) === Math.sign(rrBox.y - L.ye)) expect(Math.abs(state.y - rrBox.y)).toBeGreaterThanOrEqual(24); // never over the ratio
    if (/^Closed/.test(state.text)) expect([L.prices[1], L.prices[2]]).toContain(L.fill.p2); // ended: the block reaches the stop or the target exactly
    // A trade has no time exit: it runs until its stop or its target, however narrow the position was drawn, and the drawing
    // says what the result badge says ("has to be smarter and accurate": a narrow position said Open +0.36R under Stop hit -1R)
    await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); d.points[3].t = d.points[0].t + 900000; });
    await page.evaluate(() => ChartView.chart.replay.step(5));
    const both = () => page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"), L = ChartView.tools.lookOf(d), st = L.labels.find((x) => x.kind === "state"); return { drawn: st ? st.text.split(" ")[0] : "none", badge: /hit/.test(document.getElementById("rpResult").textContent) ? "Closed" : "Open", t2: L.fill && L.fill.t2, end: L.end, width: d.points[3].t, p2: L.fill && L.fill.p2 }; });
    await expect.poll(async () => { const b = await both(); return b.drawn === b.badge && b.t2 > b.width; }).toBe(true);
    const B = await both();
    expect(B.end).toBeGreaterThanOrEqual(B.t2); // the zones reach as far as the trade went
    if (B.drawn === "Closed") expect([L.prices[1], L.prices[2]]).toContain(B.p2);
  });

  test("minutes the history does not hold yet are never read as a quiet market: the block comes once they are in", async ({ page, app }) => {
    // 2026-10-31, the trader: "the position tool did not draw green background ... and the review doesn't show it won". The
    // drawing read the minutes while the history was catching up, took the missing ones for no trade, and kept that answer.
    seed(app, 1);
    let cut = true, served = 0;
    // the drawing's own reads (draw-tools.js minutesFor: from one candle before the entry to 1, 4 or 16 days after it), on 1m
    // and on the 5m it falls back to: none of those candles is stored yet, the whole read is a hole
    const TF = { "1m": 60000, "5m": 300000 };
    await page.route(/\/api\/candles\?coin=ALGO&tf=(1m|5m)&/, async (route) => {
      const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), from = +u.searchParams.get("from"), to = +u.searchParams.get("to"), ms = TF[tf];
      if (!cut || (to - from - ms) % 86400000 !== 0) return route.fallback(); // to the saved candles (fixtures.js)
      await route.fulfill({ json: { coin: "ALGO", tf, candles: [], forming: null, holes: [[from, to - (to % ms)]], complete: false, gone: false, missing: false, closedOnly: true } });
      served++;
    });
    await openLab(page);
    await page.evaluate(() => ChartView.chart.replay.step(3));
    const look = () => page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"), L = d && ChartView.tools.lookOf(d); return L ? { fill: !!L.fill, color: L.fill && L.fill.color, state: (L.labels.find((x) => x.kind === "state") || {}).text || null } : null; });
    // the drawing has its answer with the holes (on 1m, then the 5m it falls back to): no block, no state, nothing is known past
    // the hole (before the answer the chart's own candles stand in as a first guess, as always)
    await expect.poll(() => served, { timeout: 15000 }).toBeGreaterThanOrEqual(2);
    await expect.poll(look, { timeout: 10000 }).toEqual({ fill: false, color: null, state: null });
    await page.waitForTimeout(1500);
    expect(await look()).toEqual({ fill: false, color: null, state: null });
    cut = false; // the history has caught up: the drawing asks again by itself, no reload
    await expect.poll(async () => (await look()).fill, { timeout: 40000 }).toBe(true);
    const L = await look();
    expect(L.state).toMatch(/^(Open|Closed) [+-]\d+\.\d\dR$/);
    const zone = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").style), a = (c) => +/,\s*([\d.]+)\)$/.exec(c)[1];
    expect(+(1 - Math.pow(1 - a(/Closed -|Open -/.test(L.state) ? zone.stop : zone.profit), 3)).toFixed(3)).toBe(a(L.color)); // TradingView's block: the zone's colour, its transparency cubed
  });

  test("the replay bar has its own strip under the chart: it covers no candle and no RSI", async ({ page, app }) => {
    // 2026-10-05: "the replay is hiding rsi, we should find a place for it outside of chart layout"
    seed(app, 1);
    await openLab(page);
    const boxes = () => page.evaluate(() => { const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }; }; return { chart: r("cvChart"), bar: r("cvReplayBar"), wrap: r("cvWrap") }; });
    await expect.poll(async () => { const b = await boxes(); return b.bar.top >= b.chart.bottom; }).toBe(true);
    const b = await boxes();
    expect(b.bar.bottom).toBeLessThanOrEqual(b.wrap.bottom); // inside the chart frame, under the chart
    expect(b.bar.left).toBeGreaterThanOrEqual(b.wrap.left);
    expect(b.bar.right).toBeLessThanOrEqual(b.wrap.right);
    // the chart itself was made smaller for it (its canvas ends where the chart ends), so nothing is cut off
    const canvas = await page.evaluate(() => Math.round(Math.max(...[...document.querySelectorAll("#cvChart canvas")].map((c) => c.getBoundingClientRect().bottom))));
    expect(canvas).toBeLessThanOrEqual(b.chart.bottom + 1);
  });

  test("at a 1280px window with the list open, the replay bar is not cut: the long button words shorten, nothing is clipped", async ({ page, app }) => {
    // 2026-10-07, found on the trader's trade at 1280px: the list (280) and the page at its smallest (340) left the chart
    // 640px, and the bar, centred and unable to shrink, ran out on both sides ("Back to the ent", the Back button gone)
    seed(app, 1);
    await page.setViewportSize({ width: 1280, height: 800 });
    await openLab(page);
    await expect(page.locator("#rpEntry")).toBeVisible();
    await expect(page.locator("#rpResult")).toBeVisible();
    const out = await page.evaluate(() => {
      const bar = document.querySelector("#cvReplayBar"), r = bar.getBoundingClientRect();
      return [...bar.children].filter((k) => !k.hidden && k.getBoundingClientRect().width > 0 && !k.classList.contains("sr")).filter((k) => { const b = k.getBoundingClientRect(); return b.left < r.left - 1 || b.right > r.right + 1; }).map((k) => k.id || k.tagName);
    });
    expect(out).toEqual([]);
    // the buttons keep their full size and their words; the status is not cut either (D93: "At the en" at 1280px); the
    // two worded buttons say it shorter instead (Entry, Real time), their full words in their names
    for (const id of ["#rpBack", "#rpPlay", "#rpStep"]) expect(await page.locator(id).evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(30);
    for (const id of ["#rpEntry", "#rpResult", "#rpTime", "#rpSpeed"]) expect(await page.locator(id).evaluate((el) => el.scrollWidth <= el.clientWidth + 1), id).toBe(true);
    await expect(page.locator("#rpEntry")).toHaveAccessibleName("Back to the entry");
  });

  test("at a wide window the replay bar says its words in full, the time plain, the short words hidden", async ({ page, app }) => {
    // 2026-10-10: the Analytics gauge was also called rp-bar; its blue fill and block spans leaked into the replay bar
    seed(app, 1);
    await page.setViewportSize({ width: 1768, height: 900 }); // a wide window: 1536 right of the 232px rail (2026-11-08)
    await openLab(page);
    await expect(page.locator("#rpEntry")).toBeVisible();
    await expect(page.locator("#rpEntry .lg")).toBeVisible();
    await expect(page.locator("#rpEntry .sh")).toBeHidden();
    expect(await page.locator("#rpTime").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
    expect(await page.locator("#cvReplayBar").evaluate((el) => getComputedStyle(el).marginTop)).toBe("0px");
  });

  test("Claude redoes the whole review; it is used whole or in parts; each review is kept in the history; start over", async ({ page, app }) => {
    // 2026-10-08 (D88): "with one click it shall use all its capabilities to make the review so perfect and well aligned and it
    // shall propose the new review fully before i submit it again and we shall have history at older review, and a feature like
    // to start the review all over again"
    seed(app, 1);
    await finished(page, idOf(1)); // D100: the talk first; this test starts after it
    await openLab(page);
    await page.getByRole("button", { name: "Redo the review with Claude" }).click();
    await expect(page.locator("#labConfirmTitle")).toHaveText("Redo the review with Claude?"); await page.locator("#labConfirmYes").click();
    const nw = page.locator("#labRedoNew");
    await expect(nw).toBeVisible({ timeout: 20000 });
    await expect(nw.locator(".lab-redo-part h5")).toHaveText(["What happened", "Verdict", "Script of London Asia low sweep", "What the system missed"]);
    await expect(nw.locator(".lab-redo-lines").first().locator("li")).toHaveText(["05:00London took the Asia low and closed back above it", "05:30The 15m turned up and the rules bought"]);
    await expect(nw.locator(".lab-redo-grade")).toContainText("A+");
    await expect(nw).toContainText("The line missed that the sweep candle closed back above the Asia low");
    let t = (await trades(page)).find((x) => x.id === idOf(1));
    expect([t.grade, t.name, (t.story || []).length]).toEqual([null, "", 0]); // nothing of the trader's is touched
    // the verdict only: grade, why, quick answers and the name are filled; the rest waits, marked
    await nw.locator('[data-redo-use="verdict"]').click(); await page.locator("#labConfirmYes").click();
    await expect.poll(async () => { const x = (await trades(page)).find((y) => y.id === idOf(1)); return [x.grade, x.name, (x.versions || []).length]; }).toEqual(["A+", "London Asia low sweep", 1]);
    await expect(nw.locator(".lab-redo-part").nth(1).locator(".lab-redo-h .k")).toHaveText("Used");
    await expect(page.locator('.lab-verdict [data-grade="A+"]')).toHaveAttribute("aria-pressed", "true");
    // then the rest: what happened and the script's lines; the proposal is gone, no second version
    await nw.locator('[data-redo-use="all"]').click(); await page.locator("#labConfirmYes").click();
    await expect(page.locator("#labRedoNew")).toHaveCount(0);
    await expect(page.locator("#labStory .lab-told .what")).toHaveText(["London took the Asia low and closed back above it", "The 15m turned up and the rules bought"]);
    t = (await trades(page)).find((x) => x.id === idOf(1));
    expect(t.versions.length).toBe(1);
    // submitted: a version; the history lists them newest first, each opens read only
    await page.locator("#labSubmit").click();
    await expect(page.locator(".lab-ver .n")).toHaveText(["Version 2", "Version 1"]);
    await expect(page.locator(".lab-ver .k").first()).toContainText("submitted");
    // a version reads as a card: its time beside the version, the grade as a badge with the name, why it was kept below
    await expect(page.locator(".lab-ver .t").first()).toHaveText(/^[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}, \d{2}:\d{2}$/);
    await expect(page.locator('.lab-ver[data-version="2"] .lab-grade')).toHaveText("A+");
    await expect(page.locator('.lab-ver[data-version="2"] .nm')).toHaveText("London Asia low sweep");
    await expect(page.locator('.lab-ver[data-version="1"] .nm')).toHaveText("Not graded"); // kept before the redo's verdict was used
    const card = await page.locator(".lab-ver").first().evaluate((el) => { const r = (s) => el.querySelector(s).getBoundingClientRect(); return { sameLine: Math.abs(r(".n").top - r(".t").top) < 4, badgeBelow: r(".g").top > r(".n").bottom - 1, whyLast: r(".k").top >= r(".g").bottom - 1, timeRight: r(".t").right <= el.getBoundingClientRect().right }; });
    expect(card).toEqual({ sameLine: true, badgeBelow: true, whyLast: true, timeRight: true });
    await page.locator('.lab-ver[data-version="2"]').click();
    await expect(page.locator("#labVersion")).toBeVisible();
    await expect(page.locator("#labVersionBody")).toContainText("London took the Asia low and closed back above it");
    await expect(page.locator("#labVersionBody")).toContainText("A+");
    await page.locator("#labVersionClose").click();
    await expect(page.locator("#labVersion")).toBeHidden();
    // start over: asked first; the review becomes version 3 and starts empty, the position stays
    await page.locator("#labRestart").click();
    await expect(page.locator("#labConfirmText")).toContainText("version 3");
    await page.locator("#labConfirmYes").click();
    await expect(page.locator(".lab-ver .n")).toHaveText(["Version 3", "Version 2", "Version 1"]);
    t = (await trades(page)).find((x) => x.id === idOf(1));
    expect([t.grade, t.name, (t.story || []).length, t.dialog.length, t.submitted]).toEqual([null, "", 0, 0, false]);
    expect(t.entry).toBeTruthy();
    // D109 (the trader, 2026-10-11: "why can't i delete history?"): a version leaves the history, asked first
    await page.getByRole("button", { name: "Delete version 2" }).click();
    await expect(page.locator("#labConfirmTitle")).toHaveText("Delete version 2?");
    await page.locator("#labConfirmNo").click();
    await expect(page.locator(".lab-ver .n")).toHaveText(["Version 3", "Version 2", "Version 1"]);
    await page.getByRole("button", { name: "Delete version 2" }).click();
    await page.locator("#labConfirmYes").click();
    await expect(page.locator(".lab-ver .n")).toHaveText(["Version 3", "Version 1"]);
    await expect.poll(async () => ((await trades(page)).find((x) => x.id === idOf(1)).versions || []).map((v) => v.n)).toEqual([1, 3]);
  });

  test("Stop ends Claude's work at once: the talk keeps the message unanswered (D107)", async ({ page, app }) => {
    seed(app, 1);
    await finished(page, idOf(1));
    await openLab(page, "/" + encodeURIComponent(idOf(1)));
    await talk(page);
    await page.locator("#labAsk").fill("wait long, I want to see the stop");
    await page.locator("#labSend").click();
    await expect(page.locator("#labStop")).toBeVisible();
    const t0 = Date.now();
    await page.locator("#labStop").click();
    await expect(page.locator(".lab-msg.thinking")).toHaveCount(0, { timeout: 5000 });
    expect(Date.now() - t0).toBeLessThan(5000); // not the 30 seconds the slow answer takes
    await expect(page.locator("#labTalkHint")).toContainText("Stopped. Your message is kept");
    await expect(page.locator(".lab-msg.trader").last()).toContainText("wait long, I want to see the stop");
    await expect(page.locator("#labRetry")).toBeVisible();
    await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(1); // the one before, nothing new
    await expect(page.locator("#labSend")).toBeEnabled();
  });

  test("the entry checklist stands first: each check a fact at its minute, with, against or not read", async ({ page, app }) => {
    // 2026-10-07 (D83): "make the system think like a human professional trader where we clearly mark a checklist of what
    // happened to be convinced to enter a trade"
    seed(app, 1);
    const entry = AT - 900000;
    const checks = [
      { key: "direction", title: "Direction", ok: false, fact: "Daily up, 4H up, 1H down: 1 of 3 with the sell", t: entry, rule: "Daily, 4H and 1H swing: 2 or 3 with the trade" },
      { key: "sweep", title: "Sweep", ok: true, fact: "Price took the Asia high (also previous 4H high and 15m liquidity) at 09:06, the second time (the first at 08:53), and the 5m candle of 09:10 closed back under it", t: entry - 1200000, rule: "A named level taken or touched, then closed back" },
      { key: "zone", title: "Entry zone", ok: null, fact: "Not read: no sweep, so no leg", t: entry, rule: "Past the 0.5 of the leg" },
    ];
    await page.route("**/api/lab/trades/read", async (route) => { const res = await route.fetch(), body = await res.json(); await route.fulfill({ response: res, json: Object.assign(body, { checks, moments: [{ t: entry, clock: "08:15", part: "entry", kind: "trade", text: "The rules bought" }] }) }); });
    await page.setViewportSize({ width: 1280, height: 800 }); // the page at its narrowest (340px): the facts wrap, nothing is cut
    await openLab(page);
    // D100: the checklist shows once the talk is done (the talk leads); before that the page holds the talk only
    await expect(page.locator('[data-part="talk"]')).toBeVisible();
    await expect(page.locator("#labEntry")).toBeHidden();
    await expect(page.locator("#labEntry .lab-entry-check")).toHaveCount(3); // read at Go all the same: Claude has it in the talk
    await page.evaluate((id) => fetch("/api/lab/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, changes: { dialog: [{ from: "trader", text: "the sweep" }, { from: "claude", text: "Done.", done: "I have what the script needs.", wrapped: true }] } }) }).then((r) => r.json()), idOf(1));
    await openLab(page);
    await expect(page.locator("#labEntry")).toBeVisible();
    await expect(page.locator("#labEntry .lab-entry-check .nm")).toHaveText(["Direction", "Sweep", "Entry zone"]);
    await expect(page.locator("#labEntry .lab-entry-check .what")).toHaveText(checks.map((c) => c.fact));
    await expect(page.locator("#labEntry .lab-entry-check")).toHaveClass([/against/, /with/, /unread/]);
    await expect(page.locator("#labEntry .lab-entry-check .sr")).toHaveText(["Against the rule:", "With the rule:", "Not read:"]);
    await expect(page.locator("#labEntry .lab-story-note")).toContainText("1 of 3 with the trading rules");
    await expect(page.locator('#labPath [data-go="checklist"] .st')).toHaveText("1 of 3");
    // after the talk and what happened (D100), before the verdict
    const tops = await page.evaluate(() => ['[data-part="talk"]', "#labEntry", '[data-part="verdict"]'].map((sel) => document.querySelector(sel).getBoundingClientRect().top));
    expect(tops[0]).toBeLessThan(tops[1]);
    expect(tops[1]).toBeLessThan(tops[2]);
    // nothing runs out of its row at the narrowest page
    expect(await page.evaluate(() => [...document.querySelectorAll("#labEntry .lab-entry-check")].every((b) => b.scrollWidth <= b.clientWidth + 1))).toBe(true);
    // a check clicked: the replay goes to its minute, and the check is marked
    await page.locator("#labEntry .lab-entry-check").nth(1).click();
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().moment)).toBe(entry - 1200000);
    await expect(page.locator("#labEntry .lab-entry-check").nth(1)).toHaveAttribute("aria-current", "true");
    // the script checks Claude makes in the talk keep their own look (the two once shared a name, a class and an id)
    expect(await page.evaluate(() => document.querySelectorAll("#labEntry").length)).toBe(1);
    // and it folds like every part of the page
    await page.locator('#labEntry .lab-fold').click();
    await expect(page.locator("#labEntry .lab-entry-check").first()).toBeHidden();
  });

  test("after the talk Claude fills the review by itself while the page waits, and the trader checks it (D115)", async ({ page, app }) => {
    // the trader, 2026-10-11: "when claude is filling, shouldn't everything be disabled to wait for claude? ... it has to fill
    // directly the best don't have to wait for me to add, so it's supposed to happen after the talk and i would just review"
    seed(app, 1);
    await openLab(page, "/" + encodeURIComponent(idOf(1)));
    await talk(page);
    await page.locator("#labAsk").fill("that is all, slow story"); await page.locator("#labSend").click();
    await page.locator("#labWrap").click({ timeout: 15000 });
    // the page waits: the bar says the step, the review is held, the talk takes no message
    await expect(page.locator("#labTalk")).toBeHidden();
    await expect(page.locator(".lab-fillbar")).toContainText("What happened, step 1 of 3");
    await expect(page.locator("#labParts")).toHaveAttribute("inert", ""); // what happened, the checklist, the verdict, the script, the history
    await expect(page.locator("#labPath")).toHaveAttribute("inert", "");
    await talk(page);
    await expect(page.locator("#labSend")).toBeDisabled();
    await page.keyboard.press("Escape");
    // stopped: nothing is held, Fill is there again; filled now without a slow story, every part is in, nothing to pick
    await page.locator(".lab-fillbar .lab-stop").click();
    await expect(page.locator("#labParts")).not.toHaveAttribute("inert", "");
    await page.evaluate((id) => fetch("/api/lab/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, changes: { dialog: [{ from: "trader", text: "that is all" }, { from: "claude", text: "Done.", done: "I have what the script needs.", wrapped: true, settled: [{ kind: "must", text: "The level is taken in London" }, { kind: "invalid", text: "Price trades beyond the sweep before the fill" }] }] } }) }), idOf(1));
    await openLab(page, "/" + encodeURIComponent(idOf(1)));
    await page.locator('[data-part="talk"] #labFill').click();
    await expect(page.locator("#labHint")).toContainText("Claude filled the review", { timeout: 30000 });
    const t = (await trades(page)).find((x) => x.id === idOf(1));
    expect([t.grade, t.gradeWhy, t.name, t.tags.length > 0, (t.story || []).length > 0]).toEqual(["A", "A clean turn after a small sweep", "London Asia low sweep", true, true]);
    await expect(page.locator('.lab-verdict [data-grade="A"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".lab-step")).not.toHaveCount(0); // the script's lines are in, not waiting to be taken
    await expect(page.locator(".lab-draft li")).toHaveCount(0);
    // D118 (2026-10-12: "i just want the review to be clean, not to have extra verdicts laying around"): only what is in it
    await expect(page.locator(".lab-draft-ask")).toHaveCount(0);
    await expect(page.locator('.lab-verdict-sec .lab-quick-group button[aria-pressed="false"]')).toHaveCount(0);
    await expect(page.locator(".lab-own .sugg")).toHaveCount(0);
    await expect(page.locator(".lab-grade-say")).toHaveCount(0);
    await expect(page.locator("#labPropose")).toHaveCount(0);
    await expect(page.locator(".lab-fillbar")).toHaveCount(0);
    // what the talk settled is in the script too (2026-10-12: "why even tho claude filled the review i still get From your talk
    // with Claude ... Take the lines that are right into the script")
    await expect(page.locator(".lab-step", { hasText: "The level is taken in London" })).toBeVisible();
    await expect(page.locator(".lab-settled")).toHaveCount(0);
    // the trader adds an answer of their own to what is there, one of their usual words offered as they type
    await page.locator("#labTagNew").fill("Clean CHoCH"); await page.locator("#labTagNew").press("Enter");
    await expect.poll(async () => (await trades(page)).find((x) => x.id === idOf(1)).tags.includes("Clean CHoCH")).toBe(true);
  });

  test("the waits and the questions breathe too: Claude filling the review with its Stop, and the confirm dialog", async ({ page, app }) => {
    // the trader, 2026-10-11, on the talk card while Claude filled the review: "look on how text is broken ... no spacing being
    // applied at the bottom, no breathing space" (the wait line ran out of its card, the Stop sat on 28px of empty room)
    seed(app, 1);
    const audit = async (sel, label) => { const r = await page.evaluate(`(${spacingAudit.toString()})(${JSON.stringify(sel)})`); expect([...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut off " + x), ...r.room.map((x) => "room " + x)], label).toEqual([]); };
    await openLab(page, "/" + encodeURIComponent(idOf(1)));
    await talk(page);
    await page.locator("#labAsk").fill("that is all, slow story"); await page.locator("#labSend").click(); // the story takes its time: the wait shows
    await page.locator("#labWrap").click({ timeout: 15000 }); // D115: the fill starts by itself
    await expect(page.locator(".lab-fillbar .lab-stop")).toBeVisible({ timeout: 5000 });
    for (const [w, h] of [[1280, 800], [1440, 900], [1100, 760]]) {
      await page.setViewportSize({ width: w, height: h });
      await audit(".lab-fillbar", `the fill's bar at ${w}`);
      await audit('[data-part="talk"]', `the talk's card while Claude fills the review, at ${w}`);
    }
    await page.locator(".lab-fillbar .lab-stop").click();
    await expect(page.locator('[data-part="talk"] #labFill')).toBeVisible(); // stopped: the trader can fill it again
    for (const [w, h] of [[1280, 800], [1440, 900], [1100, 760]]) {
      await page.setViewportSize({ width: w, height: h });
      await audit('[data-part="talk"]', `the talk's card, done, at ${w}`);
    }
    // the confirm dialog
    await page.locator("#labDelete").click();
    await expect(page.locator("#labConfirm")).toBeVisible();
    await audit("#labConfirm", "the confirm dialog");
    await page.locator("#labConfirmNo").click();
  });

  test("the Review breathes in every state: no two things closer than 6px, no text under 11px, nothing cut off", async ({ page, app }) => {
    // 2026-10-11, the trader: "all elements and text in review page has to have good spacing between other elements and good
    // font size, don't let buttons or text etc. be touching or almost touching ... make sure the full experience in reviewing
    // has a solid good ui" (D106). The audit (e2e/spacing-audit.js) measures what the eye sees: a painted box by its box, any
    // other element by its text.
    seed(app, 2);
    const audit = async (sel, label) => {
      const all = [];
      const n = await page.evaluate((s) => { const el = document.querySelector(s); return el ? Math.max(1, Math.ceil(el.scrollHeight / Math.max(1, el.clientHeight))) : 0; }, sel);
      for (let k = 0; k < n; k++) {
        await page.evaluate(([s, k]) => { const el = document.querySelector(s); if (el) el.scrollTop = k * el.clientHeight * 0.8; }, [sel, k]);
        const r = await page.evaluate(`(${spacingAudit.toString()})(${JSON.stringify(sel)})`);
        all.push(...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut off " + x), ...r.room.map((x) => "room " + x));
      }
      expect([...new Set(all)], `${label}: ${sel}`).toEqual([]);
    };
    for (const [w, h] of [[1280, 800], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      // a whole review: the talk done, filled from it, a name, the script drafted and taken, a version in the history
      await openLab(page, "/" + encodeURIComponent(idOf(1)));
      if (w === 1280) {
        await talk(page);
        await page.locator("#labAsk").fill("London took the Asia low and closed back above it, flag it"); await page.locator("#labSend").click();
        await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
        await page.locator("#labAsk").fill("that is all"); await page.locator("#labSend").click();
        await page.locator("#labWrap").click({ timeout: 15000 }); // D115: the fill starts by itself
        await expect(page.locator("#labToScript")).toBeVisible({ timeout: 30000 });
        await page.keyboard.press("Escape");
        await expect(page.locator("#labHint")).toContainText("Claude filled the review", { timeout: 30000 }); // D115: named, graded and scripted by Claude
        await expect.poll(async () => (await trades(page)).find((x) => x.id === idOf(1)).name).toBe("London Asia low sweep");
        await expect(page.locator(".lab-step").first()).toBeVisible();
        await page.locator("#labSubmit").click();
        await expect(page.locator(".lab-ver")).toHaveCount(1);
        await openLab(page, "/" + encodeURIComponent(idOf(1)));
      }
      await page.evaluate(() => document.querySelectorAll(".lab details:not(.lab-more)").forEach((d) => (d.open = true)));
      await audit("#labDetail", `the review at ${w}`);
      await audit(".lab-side", `the list at ${w}`);
      // D156: the filters drop down over the list: the panel is audited on its own
      await page.evaluate(() => { document.querySelector(".lab-more").open = true; });
      await audit(".lab-tools .lab-filters", `the filters at ${w}`);
      await page.evaluate(() => { document.querySelector(".lab-more").open = false; });
      await audit("#labBar", `the bar at ${w}`);
      // the path: five columns on one row, nothing of a step spills into the next
      const path = await page.evaluate(() => { const bs = [...document.querySelectorAll(".lab-path button")]; const tops = new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))); const spill = bs.filter((b) => [...b.querySelectorAll(".nm, .st")].some((x) => x.scrollWidth > x.clientWidth + 1 || x.getBoundingClientRect().right > b.getBoundingClientRect().right + 1)).map((b) => b.dataset.go); return { rows: tops.size, spill }; });
      expect(path, `the path at ${w}`).toEqual({ rows: 1, spill: [] });
      // the talk window with its answers and offers
      await talk(page);
      await audit("#labConv", `the talk at ${w}`);
      await audit(".lab-talk-head", `the talk's head at ${w}`);
      await audit(".lab-compose", `the box to write in at ${w}`);
      await audit("#labTalkBody", `the whole talk window at ${w}`); // the open points, the conversation's end and the box together
      await page.keyboard.press("Escape");
      // a version opened from the history
      await page.locator(".lab-ver").first().click();
      await audit("#labVersion", `a version at ${w}`);
      await page.locator("#labVersionClose").click();
      // Claude's new review beside the trader's
      if (w === 1280) { await page.locator("#labRedo").click(); await page.locator("#labConfirmYes").click(); await expect(page.locator("#labRedoNew")).toBeVisible({ timeout: 30000 }); }
      await audit("#labRedoNew", `Claude's new review at ${w}`);
      // a trade that waits for Go
      await openLab(page, "/" + encodeURIComponent(idOf(2)));
      await audit("#labDetail", `another trade at ${w}`);
    }
  });

  test("a message reads line by line: labels in bold on their own line, the question apart, lists, no dash or semicolon; the offers in labelled groups", async ({ page, app }) => {
    // 2026-10-11: "make sure conversation text is formatted correctly for all cases ... obviously the text has to return to line
    // when needed like 'Against it:' ... never have dashes or ; in any of the application text ever" (D105)
    seed(app, 1);
    await finished(page, idOf(1));
    const text = "The checklist backs it: London took the Asia high to the tick, the 5m change of character closed at 09:20, and the entry sits at the 0.5 of the leg. Against it: Daily, 4H and 15m up \u2014 and the 1m internal turned up at 09:25; the stop sits above the PDH. Unlike Sun 4 Oct, the stop sits above the previous day's high. I assume you wanted it beyond that liquidity, right?";
    const msgs = [
      { id: "a", from: "trader", text: "the sweep; then the CHoCH - see\nsecond line" },
      { id: "b", from: "claude", text: "Two things:\n- the sweep\n- the CHoCH" },
      { id: "c", from: "trader", text: "ok" },
      { id: "d", from: "claude", text, replies: ["Yes; above the PDH", "No"], actions: [{ do: "show", label: "London high, the sweep's extreme", price: 0.0972, time: AT - 3600000 }, { do: "goto", label: "The sweep's high", time: AT - 3600000 }, { do: "try", label: "Sun 4 Oct stop and target", stop: 0.0950, target: null }, { do: "remember", text: "A touch to the tick counts; the high is the high" }] },
    ];
    await page.evaluate(([id, dialog]) => fetch("/api/lab/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, changes: { dialog } }) }).then((r) => r.json()), [idOf(1), msgs]);
    await openLab(page, "/" + encodeURIComponent(idOf(1)));
    await talk(page);
    const last = page.locator(".lab-msg.claude").last();
    await expect(last.locator(".txt > p")).toHaveText([
      "The checklist backs it: London took the Asia high to the tick, the 5m change of character closed at 09:20, and the entry sits at the 0.5 of the leg.",
      "Against it: Daily, 4H and 15m up, and the 1m internal turned up at 09:25. The stop sits above the PDH.",
      "Unlike Sun 4 Oct, the stop sits above the previous day's high.",
      "I assume you wanted it beyond that liquidity, right?",
    ]);
    await expect(last.locator(".txt > p > b")).toHaveText(["The checklist backs it:", "Against it:"]);
    await expect(last.locator(".txt > p.q")).toHaveCount(1);
    await expect(page.locator(".lab-msg.claude").first().locator(".txt li")).toHaveText(["the sweep", "the CHoCH"]);
    await expect(page.locator(".lab-msg.trader").first().locator(".txt")).toHaveText("the sweep. Then the CHoCH, see\nsecond line".replace("\n", ""), { useInnerText: false });
    // the offers: one-click answers, then what can be done on the chart, then what can be kept, each group named
    await expect(last.locator(".lab-offer-h")).toHaveText(["Answer in one click", "On the chart", "Keep from this answer"]);
    await expect(last.locator(".lab-chart-act .lab-act-v")).toHaveText(["Show the level", /^Go to \d\d:\d\d$/, "Try this position"]);
    await expect(last.locator(".lab-chart-act .lab-act-l")).toHaveText(["London high, the sweep's extreme", "The sweep's high", "Sun 4 Oct stop and target"]);
    // the verb in the page's own type, never another rule's (a ".v" class once set it in the numbers' monospace)
    expect(await last.locator(".lab-chart-act .lab-act-v").first().evaluate((el) => getComputedStyle(el).fontFamily === getComputedStyle(el.closest(".lab-msg")).fontFamily)).toBe(true);
    // a name Claude offers: one click names the setup, the button says so and the window's head shows it (2026-10-11: "use as
    // the name click is not doing anything": it saved, nothing showed it)
    await page.evaluate(([id, dialog]) => fetch("/api/lab/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, changes: { dialog } }) }).then((r) => r.json()), [idOf(1), msgs.concat([{ id: "e", from: "trader", text: "and?" }, { id: "f", from: "claude", text: "A name for it.", actions: [{ do: "name", text: "London Asia low sweep" }, { do: "why", text: "The sweep and the turn" }] }])]);
    await openLab(page, "/" + encodeURIComponent(idOf(1)));
    await talk(page);
    await page.getByRole("button", { name: "Use as the name" }).click();
    await expect(page.getByRole("button", { name: "Named" })).toBeDisabled();
    await expect(page.locator("#labTalkSub")).toContainText("London Asia low sweep");
    await expect(page.locator("#labTalkHint")).toContainText('The setup is named "London Asia low sweep"');
    await page.getByRole("button", { name: "Use as the why" }).click();
    await expect(page.getByRole("button", { name: "Used as the why" })).toBeDisabled();
    // no dash and no semicolon anywhere in the talk window
    expect(await page.locator("#labTalk").evaluate((el) => (el.innerText.match(/[\u2012-\u2015;]|\s-\s/g) || []).length)).toBe(0);
    // nothing runs out of the bubble
    expect(await last.evaluate((el) => [...el.querySelectorAll("*")].every((x) => x.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1))).toBe(true);
  });

  test("the talk's bubbles are on one grid: Claude's from the left edge, the trader's to the right edge, buttons never over the text", async ({ page, app }) => {
    // 2026-10-11: "make sure conversation with claude is good looking, test well aligned"
    seed(app, 1);
    await openLab(page);
    await talk(page);
    await page.locator("#labAsk").fill("London took the Asia low and closed back above it, then the 15m turned up and I bought the retrace into the 0.5 of the leg with the stop under the sweep");
    await page.locator("#labSend").click();
    await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
    const g = await page.evaluate(() => {
      const conv = document.getElementById("labConv"), c = conv.getBoundingClientRect(), cs = getComputedStyle(conv);
      const left = c.left + parseFloat(cs.paddingLeft), right = c.left + conv.clientWidth - parseFloat(cs.paddingRight);
      const box = (sel) => document.querySelector(sel).getBoundingClientRect();
      const you = box(".lab-msg.trader"), cl = box(".lab-msg.claude");
      const m = document.querySelector(".lab-msg.claude"); m.classList.add("probe-hover");
      const acts = m.querySelector(".lab-msg-acts").getBoundingClientRect(), who = m.querySelector(".who").getBoundingClientRect(), txt = m.querySelector(".txt").getBoundingClientRect();
      return { claudeLeft: Math.round(cl.left - left), youRight: Math.round(right - you.right), sameCap: Math.abs(you.width - cl.width) <= 2 || you.width < cl.width || cl.width < you.width, actsAboveText: acts.bottom <= txt.top + 1, actsInHead: acts.top >= who.top - 4 };
    });
    expect(Math.abs(g.claudeLeft)).toBeLessThanOrEqual(1);
    expect(Math.abs(g.youRight)).toBeLessThanOrEqual(1);
    expect([g.actsAboveText, g.actsInHead]).toEqual([true, true]);
  });

  test("before the talk the page shows the talk only, and what was kept on another trade says where it came from", async ({ page, app }) => {
    // 2026-10-11, the trader on a new SOL trade: "What you two agreed 3 ... i didn't agree to that, i don't know from it came
    // from we didn't even talk yet. Checklist 9 of 12 and i didn't even talk yet". The three lines were kept with Remember
    // this in the talk of another trade, unnamed then, so they were stored for every trade and shown with no source; the path
    // at the top still read the checklist while its section waited for the talk.
    seed(app, 2);
    fs.writeFileSync(path.join(app.dir, "lab", "common-ground.json"), JSON.stringify([{ id: "g1", text: "A touch of a session high or low to the tick counts as a sweep", setup: "", trade: idOf(2), at: AT, kind: "step", must: true, on: "" }]));
    await openLab(page, "/" + encodeURIComponent(idOf(1)));
    await expect(page.locator('[data-part="talk"]')).toBeVisible();
    // the path: only the talk can be walked to; the rest says it comes after the talk and gives away nothing of it
    await expect(page.locator('.lab-path [data-go="talk"]')).toBeEnabled();
    for (const part of ["story", "checklist", "verdict", "script"]) {
      await expect(page.locator(`.lab-path [data-go="${part}"]`)).toBeDisabled();
      await expect(page.locator(`.lab-path [data-go="${part}"] .st`)).toHaveText("later");
    }
    // the kept line says it was agreed on another trade, and which
    await talk(page);
    await expect(page.locator(".lab-ground summary")).toHaveAttribute("aria-label", /^Agreed on your other trades, 1$/); // a small button in the talk's head
    await expect(page.locator(".lab-ground summary")).toHaveText("Agreed1");
    await page.locator(".lab-ground summary").click();
    await expect(page.locator(".lab-ground .lab-ground-src")).toHaveText(/^From your ALGO (buy|sell) of /);
    // one card: the heading of its trade once, each line with its remove button on the right, nothing out of line
    const look = await page.locator(".lab-ground").evaluate((el) => { const card = el.querySelector(".lab-ground-body").getBoundingClientRect(), li = el.querySelector("li").getBoundingClientRect(), txt = el.querySelector("li .txt").getBoundingClientRect(), del = el.querySelector("li .lab-icon").getBoundingClientRect(), src = el.querySelector(".lab-ground-src"); return { inCard: li.left > card.left && li.right < card.right, delRight: Math.abs(li.right - del.right) <= 6 && del.left >= txt.right, dot: getComputedStyle(src, "::before").content }; });
    expect(look).toEqual({ inCard: true, delRight: true, dot: "none" });
    await page.keyboard.press("Escape");
    // the talk done: the path opens up
    await finished(page, idOf(1));
    await openLab(page, "/" + encodeURIComponent(idOf(1)));
    await expect(page.locator('.lab-path [data-go="checklist"]')).toBeEnabled();
    await expect(page.locator('.lab-path [data-go="checklist"] .st')).not.toHaveText("later");
  });

  test("the review is a story: what happened as moments that move the chart, the talk with Claude, and the verdict last", async ({ page, app }) => {
    // 2026-10-05: "the review has to have a story ... we answer why A/A+ and give a name before even doing the review with
    // claude makes no sense and the quick actions are not relevant most of the time like how can i say what went wrong in a
    // winning trade? ... story telling review line ... interactive with the chart"
    seed(app, 1);
    const entry = AT - 900000;
    const line = [
      { t: entry, clock: "08:15", part: "context", kind: "ema", text: "EMA channel: 1H up, 15m up" },
      { t: entry - 900000, clock: "08:00", part: "before", kind: "level", text: "Price touched the Asia low to the tick and turned up" },
      { t: entry, clock: "08:15", part: "entry", kind: "trade", text: "The rules bought" },
      { t: entry + 1800000, clock: "08:45", part: "exit", kind: "trade", text: "Target hit, +1.7R" },
    ];
    await page.route("**/api/lab/trades/read", async (route) => { const res = await route.fetch(), body = await res.json(); await route.fulfill({ response: res, json: Object.assign(body, { moments: line }) }); });
    await openLab(page);
    // D84 (2026-10-08: "the what happened section should be filled after i do the talk with claude instead"): before the
    // talk there is no story, only what the system saw, open; and Write it now for a trade not worth a talk
    await expect(page.locator("#labStory .lab-told-foot .k")).toHaveText("Claude writes what happened when your talk is done, from your words and everything the system saw.");
    await expect(page.locator("#labStory .lab-told")).toHaveCount(0);
    // one What happened (D99; 2026-10-10: "why do we have 2 what happened sections? i just want one"): the system's own line
    // of moments is Claude's input, never a second telling on the page
    await expect(page.locator("#labStory .lab-facts, #labStory .lab-moment, #labStory .lab-context")).toHaveCount(0);
    // the talk leads (D100): before it is done the page shows the talk; what happened, the checklist, the verdict and the
    // script wait below, hidden
    await expect(page.locator('[data-part="talk"]')).toBeVisible();
    await expect(page.locator(".lab-after")).toHaveText("After the talk: what happened, the checklist with what the talk found, your verdict and the script.");
    for (const sel of ["#labStory", "#labEntry", '[data-part="verdict"]', "#labScript"]) await expect(page.locator(sel)).toBeHidden();
    await page.waitForTimeout(800);
    expect(((await trades(page)).find((t) => t.id === idOf(1)).story || []).length).toBe(0); // nothing was asked of Claude on opening
    await expect(page.locator(".lab-path button .nm")).toHaveText(["Talk", "Story", "Checklist", "Verdict", "Script"]); // the talk first (D100)
    await expect(page.locator('.lab-path [data-go="story"] .st')).toHaveText("later"); // D102: nothing of it before the talk
    // the talk can start with Claude: one click, no words needed first
    await talk(page);
    await page.locator("#labStart").click();
    await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
    await expect(page.locator(".lab-msg.trader .who").first()).toHaveText("You");
    await expect(page.locator("#labStart")).toHaveCount(0);
    // the talk is done: Claude writes what happened, then proposes the verdict with the setup's name (2026-10-08: "the verdict
    // and eventually the setup, the story has to align ... so we have all the rest almost prefilled")
    await page.locator("#labAsk").fill("that is all, flag it");
    await page.locator("#labSend").click();
    // D108: Claude proposes to wrap up, nothing more shows until the trader does
    await expect(page.locator(".lab-ready")).toContainText("Claude has what the script needs", { timeout: 15000 });
    await expect(page.locator('[data-part="verdict"]')).toBeHidden();
    // the flag stands in Claude's message, where the trader reads it (D102)
    await expect(page.locator(".lab-msg.claude .lab-flags li").last()).toContainText("The checklist read the 5m swing");
    // nothing is asked of Claude by itself before the trader wraps the talk up (D102: "the system should not do anything yet
    // without me knowing about it"): no story, no verdict
    await page.waitForTimeout(1500);
    let saved = (await trades(page)).find((t) => t.id === idOf(1));
    expect([(saved.story || []).length, !!saved.proposal]).toEqual([0, false]);
    await page.locator("#labWrap").click(); // D115: the wrap up is the word, Claude fills the review from it at once
    await expect(page.locator("#labStory .lab-told .what")).toHaveText(["The Asia low was taken and price turned up", "The rules bought after the 15m turned"], { timeout: 20000 });
    // the talk is done: the rest of the review shows, and what the talk found the system missed stands under the checklist
    for (const sel of ["#labStory", "#labEntry", '[data-part="verdict"]', "#labScript"]) await expect(page.locator(sel)).toBeVisible();
    await expect(page.locator("#labEntry .lab-found .lab-moment .what")).toHaveText(["The checklist read the 5m swing where this setup trades the 5m internal"]);
    await expect(page.locator("#labEntry .lab-found .lab-moment .clock")).toHaveText(["05:00"]);
    await expect(page.locator(".lab-after")).toHaveCount(0);
    await expect(page.locator(".lab-quick-group").first()).toBeVisible({ timeout: 20000 });
    await expect(page.locator("#labStory .lab-told-foot .k")).toHaveText("Told by Claude after your talk. See a line otherwise? Discuss it.");
    await expect(page.locator('.lab-path [data-go="story"] .st')).toHaveText("2 lines");
    // still one What happened: the story's lines are the only moments in it (D99)
    await expect(page.locator("#labStory .lab-facts")).toHaveCount(0);
    await expect(page.locator("#labStory .lab-moment")).toHaveCount(2);
    // one click on a line of the story goes to its moment, and the line is marked
    await page.locator("#labStory .lab-told .lab-moment").first().click();
    await expect(page.locator("#labStory .lab-told .lab-moment").first()).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#labHint")).toHaveText("The replay is at 05:00.");
    // the order of the page: the talk, what happened, then the verdict (quick answers, grade, name)
    const order = await page.evaluate(() => { const at = (sel) => document.querySelector(sel).getBoundingClientRect().top + document.querySelector("#labDetail").scrollTop; return ['[data-part="talk"]', "#labStory", ".lab-quick-group", ".lab-verdict", "#labName"].map(at); });
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // this setup won: the quick answers ask what made it work and what you would still do better; Claude picked its own (D115)
    await expect.poll(async () => !!(await trades(page)).find((x) => x.id === idOf(1)).filledAt, { timeout: 30000 }).toBe(true); // filled
    await expect(page.locator(".lab-quick-h")).toHaveText(["What made it work", "Anything you would still do better"]);
    await expect(page.getByRole("button", { name: "Chasing, no retracement", exact: true })).toHaveAttribute("aria-pressed", "true");
    // the name Claude proposed is the setup's name now, and its script's lines are in
    await expect.poll(async () => (await trades(page)).find((t) => t.id === idOf(1)).name).toBe("London Asia low sweep");
    await expect(page.locator(".lab-step", { hasText: "The level is taken in the killzone" })).toBeVisible();
    await expect(page.locator(".lab-draft li")).toHaveCount(0);
    // a line seen otherwise: Discuss opens the talk with that line quoted
    await page.locator("#labStory .lab-told-row").first().hover();
    await page.locator("#labStory .lab-discuss").first().click();
    await expect(page.locator("#labTalk")).toBeVisible();
    await expect(page.locator("#labAsk")).toHaveValue('About 05:00 ("The Asia low was taken and price turned up"): ');
    await expect(page.locator("#labAsk")).toBeFocused();
    // the talk goes on: the story says it is out of date and is written again at the trader's word, after the whole talk (D102)
    await page.locator("#labAsk").pressSequentially("it was the London low");
    await page.locator("#labSend").click();
    await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(3, { timeout: 15000 });
    await page.keyboard.press("Escape");
    await expect(page.locator("#labStory .lab-told-foot .k")).toHaveText("The talk changed after Claude wrote this.");
    await page.locator("#labStoryAsk").click(); await page.locator("#labConfirmYes").click();
    await expect.poll(async () => { const t = (await trades(page)).find((x) => x.id === idOf(1)); return t.storyTalk === t.dialog.length; }, { timeout: 20000 }).toBe(true);
    await expect(page.locator("#labStory .lab-told-foot .k")).toHaveText("Told by Claude after your talk. See a line otherwise? Discuss it.");
    // a message with no answer yet after the story: it says it is out of date, and can be written again
    const t1 = (await trades(page)).find((x) => x.id === idOf(1));
    await page.evaluate(async ([id, dialog]) => { await fetch("/api/lab/trades/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, changes: { dialog } }) }); }, [t1.id, t1.dialog.concat([{ id: "late", from: "trader", text: "and the stop?" }])]);
    await page.reload(); await ready(page);
    await expect(page.locator("#labStory .lab-told-foot .k")).toHaveText("The talk changed after Claude wrote this.");
    await expect(page.locator('.lab-path [data-go="story"] .st')).toHaveText("old");
    await page.unrouteAll({ behavior: "ignoreErrors" }); // a read still in flight when the test ends is no error
  });

  test("a losing trade asks what went wrong first and what was still right", async ({ page, app }) => {
    seed(app, 2);
    await finished(page, idOf(2)); // D100: the talk first
    await openLab(page, "/" + encodeURIComponent(idOf(2)));
    await propose(page);
    await expect(page.locator(".lab-quick-h")).toHaveText(["What went wrong", "What was still right"]);
  });

  test("the story ends in the setup's script: steps in order, must or nice to have, when it still counts and when not, drafted by Claude and checked on the trade", async ({ page, app }) => {
    // 2026-10-05: "i want the review filling to feel like a story that leads to have a defined system with rules that helps
    // the system reproduce the trade ... how can the setup have different bias but still valid and when it isn't valid ...
    // how important each one has over the script of the setup" (D69)
    seed(app, 1);
    await finished(page, idOf(1)); // D100: the talk first; this test starts after it
    await openLab(page);
    const script = () => page.evaluate(() => fetch("/api/lab/ground").then((r) => r.json()).then((d) => d.ground.map((g) => `${g.kind}|${g.must ? "must" : "nice"}|${g.text}`)));
    // no name yet: the script waits for it
    await expect(page.locator("#labScript")).toContainText("Name the setup");
    await page.locator("#labName").fill("London Asia sweep");
    await expect(page.locator("#labScript h4")).toHaveText("The script of London Asia sweep");
    await expect.poll(async () => (await trades(page))[0].name).toBe("London Asia sweep");
    // a step in the trader's words, Enter adds it; a second one; the order is theirs
    await page.locator("#labStepNew").fill("Entry after the turn"); await page.locator("#labStepNew").press("Enter");
    await expect(page.locator(".lab-step .lab-rule-text")).toHaveText(["Entry after the turn"]);
    await expect(page.locator("#labStepNew")).toBeFocused(); // the next step can be typed at once
    await page.locator("#labStepNew").fill("London takes the Asia low"); await page.locator("#labStepNew").press("Enter");
    await expect(page.locator(".lab-step .lab-rule-text")).toHaveText(["Entry after the turn", "London takes the Asia low"]);
    await page.locator(".lab-step").nth(1).getByRole("button", { name: "Move up" }).click();
    await expect(page.locator(".lab-step .lab-rule-text")).toHaveText(["London takes the Asia low", "Entry after the turn"]);
    await expect(page.locator(".lab-step .num")).toHaveText(["1", "2"]);
    // how important a step is: a must, or a nice to have
    const must = page.locator(".lab-step").nth(1).locator("[data-rule-must]");
    await expect(must).toHaveText("Must");
    await must.click();
    await expect(page.locator(".lab-step").nth(1).locator("[data-rule-must]")).toHaveText("Nice to have");
    // its words changed in place
    await page.locator(".lab-step .lab-rule-text").first().click();
    await page.locator("#labRuleEdit").fill("London takes the Asia low and closes back"); await page.locator("#labRuleEdit").press("Enter");
    await expect(page.locator(".lab-step .lab-rule-text").first()).toHaveText("London takes the Asia low and closes back");
    // when it still counts, and when it does not
    await page.locator("#labValidNew").fill("Against the Daily when the 4H has turned"); await page.locator("#labValidNew").press("Enter");
    await page.locator("#labInvalidNew").fill("No killzone"); await page.locator("#labInvalidNew").press("Enter");
    await expect.poll(script).toEqual(["step|must|London takes the Asia low and closes back", "step|nice|Entry after the turn", "valid|must|Against the Daily when the 4H has turned", "invalid|must|No killzone"]);
    await expect(page.locator(".lab-valid li .lab-rule-text")).toHaveText(["Against the Daily when the 4H has turned"]);
    await expect(page.locator(".lab-invalid li .lab-rule-text")).toHaveText(["No killzone"]);
    // Claude drafts the rest from the review: nothing is kept until the trader takes a line
    await page.locator("#labDraft").click();
    await expect(page.locator(".lab-draft li .txt")).toHaveText(["The level is taken in the killzone", "The 1H is with the trade", "Against the 4H when the 1H has turned", "The sweep closes beyond the level"], { timeout: 15000 });
    await expect(page.locator(".lab-draft li .kind")).toHaveText(["Step, must", "Step, nice to have", "Still counts when", "Does not count when"]);
    await expect(page.locator(".lab-draft-ask")).toContainText("Does the entry wait for the retrace?");
    expect((await script()).length).toBe(4);
    await page.locator(".lab-draft li").first().getByRole("button", { name: "Add" }).click();
    await expect(page.locator(".lab-step .lab-rule-text")).toHaveCount(3);
    await expect(page.locator(".lab-step").nth(2).locator(".on")).toHaveText("session level"); // what the step rests on
    await page.locator("#labDraftAll").click();
    await expect.poll(async () => (await script()).length).toBe(8); // 4 steps, 2 still counts, 2 does not count
    await expect(page.locator(".lab-draft li")).toHaveCount(0); // all taken: only the question of Claude is left, until dismissed
    await expect(page.locator(".lab-draft-ask")).toBeVisible();
    await page.locator("#labDraftDrop").click(); await page.locator("#labConfirmYes").click();
    await expect(page.locator(".lab-draft")).toHaveCount(0);
    // a line removed
    await page.locator(".lab-invalid li").first().getByRole("button", { name: "Remove" }).click(); await page.locator("#labConfirmYes").click();
    await expect.poll(async () => (await script()).length).toBe(7);
    // Claude checks this trade against the script: the step it found kept says so, and its moment is one click away
    await page.locator("#labCheck").click();
    await expect(page.locator("#labTalk")).toBeHidden(); // the answer shows on the steps: the talk's window stays closed
    const kept = page.locator(".lab-step", { hasText: "Entry after the turn" }).locator(".lab-step-check");
    await expect(kept).toHaveText(/Kept/);
    await kept.click();
    await expect(page.locator("#labHint")).toHaveText("The replay is at 05:00.");
    // another trade with the same name carries the same script; one with another name does not
    await expect(page.locator("#labScript .lab-script-count")).toHaveCount(0); // one trade: nothing to count
  });

  test("what the talk settled goes into the script with one click, Claude says what is still open and when it is done", async ({ page, app }) => {
    // 2026-10-06: "let the system know when it shall stop asking questions ... no repetition in things we say and show". The
    // trader's SOL review ran to 37 messages: Claude offered the same script line in five wordings, one per answer, and never
    // said it was done (D72)
    seed(app, 1);
    await finished(page, idOf(1)); // D100: the talk first; this test starts after it
    await openLab(page);
    await page.locator("#labName").fill("London Asia sweep");
    await expect.poll(async () => (await trades(page))[0].name).toBe("London Asia sweep");
    await talk(page);
    await page.locator("#labAsk").fill("London took the Asia low"); await page.locator("#labSend").click();
    await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
    // what is still open, under the talk; what is settled, once, in the script's section
    await expect(page.locator(".lab-open-tag, .lab-open li").first()).toHaveText("The target");
    await expect(page.locator(".lab-settled li .txt")).toHaveText(["The level is taken in London", "Price trades beyond the sweep before the fill"]);
    await expect(page.locator(".lab-settled li .kind")).toHaveText(["Step, must", "Does not count when"]);
    const script = () => page.evaluate(() => fetch("/api/lab/ground").then((r) => r.json()).then((d) => d.ground.map((g) => `${g.kind}|${g.text}`)));
    expect(await script()).toEqual([]); // nothing is kept until the trader takes it
    await page.keyboard.press("Escape"); // the talk's window closes: the script is on the trade's page
    await page.locator("#labSettledAll").click();
    await expect.poll(script).toEqual(["step|The level is taken in London", "invalid|Price trades beyond the sweep before the fill"]);
    await expect(page.locator(".lab-settled")).toHaveCount(0); // all taken: nothing is said twice
    // a step that says the same in other punctuation is the same step (the SOL review: Claude checked "...the other way" against
    // the step "...the other way." and the step showed no mark); what Claude checked that is no step shows above the talk
    await page.locator("#labStepNew").fill("Stop beyond the sweep."); await page.locator("#labStepNew").press("Enter");
    await expect(page.locator(".lab-step", { hasText: "Stop beyond the sweep." }).locator(".lab-step-check")).toHaveText("Broken");
    await talk(page);
    await expect(page.locator(".lab-checks li")).toHaveText(["KeptEntry after the turn"]);
    // Claude is done: it says so, asks nothing more, and the next thing to do is one click away
    await page.locator("#labAsk").fill("that is all"); await page.locator("#labSend").click();
    await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(2, { timeout: 15000 });
    await expect(page.locator(".lab-ready")).toContainText("Claude has what the script needs");
    await expect(page.locator("#labAsk")).toBeEditable(); // the trader may talk on (D108)
    await page.locator("#labWrap").click();
    await expect(page.locator(".lab-done")).toContainText("I have what the script needs.");
    await expect(page.locator(".lab-open")).toHaveCount(0);
    // D115: wrapped up, Claude fills the review by itself; then the script is one click away
    await page.locator("#labToScript").click({ timeout: 20000 });
    await expect.poll(() => page.evaluate(() => { const s = document.querySelector("#labScript").getBoundingClientRect(), d = document.querySelector("#labDetail").getBoundingClientRect(); return s.top >= d.top - 2 && s.top < d.bottom; })).toBe(true); // the script is in view
  });

  test("Claude draws a zone and a leg on the chart, the trader moves the zone, and Claude is told it is its own drawing", async ({ page, app }) => {
    // 2026-10-06: "chart has to be smart so claude can draw with me so i can correct it and therefore we correct the system"
    seed(app, 1);
    await openLab(page);
    await talk(page);
    await page.locator("#labAsk").fill("draw it"); await page.locator("#labSend").click();
    await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
    await page.getByRole("button", { name: "Draw the zone, the 0.5 zone" }).click();
    await page.getByRole("button", { name: "Draw the leg, the leg" }).click();
    // D116 (2026-10-12: "claude should use the Fib tool we have"): a fib is drawn with the trader's own Fib tool and levels
    await page.getByRole("button", { name: "Draw the fib, the fib of the leg" }).click();
    const mine = () => page.evaluate(() => ChartView.tools.list.filter((d) => d.by === "claude").map((d) => ({ tool: d.tool, text: d.style.text, prices: d.points.map((q) => q.p) })).sort((x, y) => (x.tool < y.tool ? 1 : -1)));
    await expect.poll(mine).toEqual([{ tool: "rect", text: "the 0.5 zone", prices: [0.097, 0.0966] }, { tool: "path", text: "the leg", prices: [0.0975, 0.096] }, { tool: "fib", text: "the fib of the leg", prices: [0.0975, 0.096] }]);
    expect(await page.evaluate(() => ChartView.tools.list.find((d) => d.by === "claude" && d.tool === "fib").style.levels.map((l) => l.coeff))).toEqual([0, 0.5, 1, -0.236, -0.618]); // the trader's levels
    // a leg of minutes inside one candle of the open timeframe keeps its own minutes (the JTO review of 7 Oct: the leg of
    // 08:18 to 08:28 was stored at one time, drawn upright, on every timeframe)
    const kept = await page.evaluate(() => { const ms = ChartView.chart.tfMs(), t = ChartView.lab.t.entryTime - 2 * ms + 60000; ChartView.mark({ do: "fib", label: "inside one candle", time: t, until: t + 3 * 60000, price: 0.0975, price2: 0.096 }); const d = ChartView.tools.list.find((x) => x.by === "claude" && x.style.text === "inside one candle"); return [d.points[1].t - d.points[0].t, 3 * 60000]; });
    expect(kept[0]).toBe(kept[1]);
    await expect.poll(async () => (await trades(page))[0].drawings.filter((d) => d.by === "claude").length).toBe(4); // kept with the trade
    // the same thing offered again is one drawing, not two
    await page.getByRole("button", { name: "Draw the zone, the 0.5 zone" }).click();
    expect((await mine()).length).toBe(4);
    // the trader corrects the zone by dragging it; the next message tells Claude where its zone stands now
    const at = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.by === "claude" && x.tool === "rect"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + (c.xOf(d.points[0].t) + c.xOf(d.points[1].t)) / 2, y: r.top + (c.series.priceToCoordinate(d.points[0].p) + c.series.priceToCoordinate(d.points[1].p)) / 2 }; });
    await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.mouse.move(at.x, at.y - 40, { steps: 6 }); await page.mouse.up();
    const zone = () => page.evaluate(() => ChartView.context().drawings.filter((d) => d.by === "claude" && d.tool === "rect").map((d) => d.points[0].price));
    await expect.poll(async () => (await zone())[0] > 0.097).toBe(true); // it stands higher now, and it is still Claude's drawing
    expect((await zone()).length).toBe(1);
    await page.locator("#labAsk").fill("i moved it"); await page.locator("#labSend").click();
    await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(2, { timeout: 15000 });
    await expect(page.locator(".lab-msg.claude .txt").last()).toContainText("my zone seen");
  });

  test("the trade's page folds: each part closes and opens, the path at the top shows where the review stands, and the list of trades hides", async ({ page, app }) => {
    // 2026-10-06: "make sure collapsible and sidebar closable, improve the ux of the application, things has to be fun and
    // easy to use"
    seed(app, 2);
    await finished(page, idOf(2)); // D100: the talk first
    await finished(page, idOf(1)); // D100: the talk first; this test starts after it
    await openLab(page);
    // the path: the four parts of a review in their order, each one click away, each saying where it stands
    await expect(page.locator(".lab-path button .nm")).toHaveText(["Talk", "Story", "Checklist", "Verdict", "Script"]); // the talk first (D100), the story before the checklist
    // 9.60: the path is one row of five steps, and Redo with Claude stands in the title row, not as a block above it
    const tops = await page.locator(".lab-path button").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    const head = await page.locator(".lab-top").boundingBox(), redo = await page.locator("#labRedo").boundingBox();
    expect(redo.y).toBeGreaterThanOrEqual(head.y - 1);
    expect(redo.y + redo.height).toBeLessThanOrEqual(head.y + head.height + 1);
    expect(await page.evaluate(() => [...document.querySelectorAll(".lab-path *")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))).toEqual([]); // no word of it is cut off
    await expect(page.locator('.lab-path button[data-done="true"]')).toHaveCount(1); // the talk (seeded done, D100)
    await page.locator('[data-grade="A"]').click();
    await page.locator("#labName").fill("London Asia sweep");
    await expect(page.locator('.lab-path button[data-go="verdict"]')).toHaveAttribute("data-done", "true"); // graded and named
    // a part folds from its heading and stays folded, on this trade and the next, after a reload too
    const part = page.locator('.lab-sec[data-part="verdict"]');
    await part.locator(".lab-fold").click();
    await expect(page.locator("#labName")).toBeHidden();
    await expect(part.locator(".lab-fold")).toHaveAttribute("aria-expanded", "false");
    await page.locator("#labItems button[data-trade]").nth(1).click();
    await expect(page.locator("#labName")).toBeHidden();
    await page.reload(); await ready(page);
    await expect(page.locator("#labName")).toBeHidden();
    // the path opens a folded part and brings it into view
    await page.locator('.lab-path button[data-go="verdict"]').click();
    await expect(page.locator("#labName")).toBeVisible();
    // the list of trades hides: the chart gets its room; Previous and Next still walk the trades
    const width = () => page.evaluate(() => Math.round(document.querySelector("#labChart").getBoundingClientRect().width));
    const before = await width();
    await page.locator("#labListToggle").click();
    await expect(page.locator(".lab-side")).toBeHidden();
    expect(await width()).toBeGreaterThan(before + 200);
    await expect(page.locator("#labListToggle")).toHaveAttribute("aria-expanded", "false");
    await page.reload(); await ready(page);
    await expect(page.locator(".lab-side")).toBeHidden(); // kept
    await page.locator("#labNext").click();
    await page.waitForFunction((id) => ChartView.lab && ChartView.lab.t.id === id, idOf(2));
    await page.locator("#labListToggle").click();
    await expect(page.locator(".lab-side")).toBeVisible();
  });

  test("the page says when the server runs older code than the files, and says nothing when it does not", async ({ page, app }) => {
    // 2026-10-06: a fix was in the files but the trader's server had not been restarted, so the page showed the old line
    seed(app, 1);
    await openLab(page);
    await expect(page.locator("#staleNote")).toBeHidden();
    await page.route("**/api/version", (route) => route.fulfill({ json: { started: 1, changed: 2, stale: true } }));
    await page.reload(); await ready(page);
    // 2026-11-12: the server starts itself again within seconds of a change, so the note waits: nothing at first, the
    // note only when the code is still old 20 seconds later
    await expect(page.locator("#staleNote")).toBeHidden();
    await expect(page.locator("#staleNote")).toBeVisible({ timeout: 30000 });
    await expect(page.locator("#staleNote")).toContainText("It restarts itself in a few seconds");
    // a server from before this notice has no such address: that is older code too
    await page.unroute("**/api/version");
    await page.route("**/api/version", (route) => route.fulfill({ status: 404, json: { error: "not_found" } }));
    await page.reload(); await ready(page);
    await expect(page.locator("#staleNote")).toBeVisible({ timeout: 30000 });
  });

  test("the talk is a window of its own: the chart stays, the messages scroll inside it, the box to write in stays in place, and the trader can finish it", async ({ page, app }) => {
    // 2026-10-06: "i need the talk to become in a modal conversation instead, i can't have a never ending scrollable
    // sidebar" and "seems like the talk is not finished, we need a way to finish it and not leave open questions" (D73)
    seed(app, 1);
    await openLab(page);
    // a long talk, the trader's message last and unanswered (as the SOL review stood)
    const long = []; for (let k = 0; k < 14; k++) long.push({ id: `c${k}`, from: "claude", text: `Agreed on point ${k}. And point ${k + 1}, does it hold on every coin and in every session?`, at: k * 2 + 1 }, { id: `t${k}`, from: "trader", text: `Yes, point ${k + 1} holds.`, at: k * 2 + 2 });
    await page.evaluate(async ([id, dialog]) => { await fetch("/api/lab/trades/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, changes: { dialog } }) }); }, [idOf(1), long]);
    await page.reload(); await ready(page);
    // the trade's page holds no conversation: where the talk stands, Claude's last words, and the way in
    await expect(page.locator("#labDetail .lab-msg")).toHaveCount(0);
    await expect(page.locator('.lab-path button[data-go="talk"] .st')).toHaveText("started"); // the count is in the talk's card
    await expect(page.locator(".lab-talk-stand")).toHaveText("28 messages, your last one has no answer yet");
    await expect(page.locator("#labTalk")).toBeHidden();
    const panel = await page.evaluate(() => document.querySelector("#labDetail").scrollHeight);
    expect(panel).toBeLessThan(2200); // not a never-ending column
    await page.locator("#labTalkOpen").click();
    await expect(page.locator("#labTalk")).toBeVisible();
    const box = (sel) => page.locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
    const win = await box("#labTalk"), chart = await box("#labChart"), ask = await box("#labAsk"), conv = await box("#labConv");
    expect(win.right).toBeLessThanOrEqual(chart.left + 1); // the chart stays whole beside it
    const lab = await box(".lab");
    expect([Math.round(win.left - lab.left), Math.round(win.top - lab.top), Math.round(lab.bottom - win.bottom)].every((gap) => gap >= 12 && gap <= 24)).toBe(true); // it floats: the same margin around it
    expect(Math.round(chart.left - win.right)).toBeGreaterThanOrEqual(12);
    expect(ask.bottom).toBeLessThanOrEqual(win.bottom); expect(ask.top).toBeGreaterThan(conv.bottom - 1); // the box to write in: inside the window, under the messages
    expect(win.bottom).toBeLessThanOrEqual(900); // all of it on the screen
    const scroll = await page.locator("#labConv").evaluate((el) => ({ inside: el.scrollHeight > el.clientHeight + 20, atEnd: el.scrollHeight - el.scrollTop - el.clientHeight < 4 }));
    expect(scroll).toEqual({ inside: true, atEnd: true }); // the messages scroll inside the window, the newest in view
    await expect(page.locator("#labAsk")).toBeFocused();
    // the chart works while the talk is open: the replay steps
    const before = await page.evaluate(() => ChartView.chart.replay.state().moment);
    await page.locator("#rpStep").click();
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().moment)).toBeGreaterThan(before);
    // the trader's last message was never answered: one click asks Claude again, nothing is typed twice
    await page.locator("#labRetry").click();
    await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(15, { timeout: 15000 });
    await expect(page.locator(".lab-msg.trader")).toHaveCount(14);
    await expect(page.locator(".lab-open-tag, .lab-open li").first()).toHaveText("The target");
    // the trader finishes the talk: Claude asks nothing more and says it is done
    await page.locator("#labFinish").click();
    await expect(page.locator(".lab-done")).toContainText("I have what the script needs.", { timeout: 15000 });
    await expect(page.locator("#labFinish")).toHaveCount(0);
    await expect(page.locator(".lab-open")).toHaveCount(0);
    // Escape closes the window and gives the place back; the trade's page says the talk is done
    await page.keyboard.press("Escape");
    await expect(page.locator("#labTalk")).toBeHidden();
    await expect(page.locator("#labTalkOpen")).toBeFocused();
    await expect(page.locator('[data-part="talk"] .lab-done')).toContainText("I have what the script needs.");
    await expect(page.locator('.lab-path button[data-go="talk"]')).toHaveAttribute("data-done", "true");
    // the path opens it too, its own button closes it
    await page.locator('.lab-path button[data-go="talk"]').click();
    await expect(page.locator("#labTalk")).toBeVisible();
    await page.locator("#labTalkClose").click();
    await expect(page.locator("#labTalk")).toBeHidden();
  });

  test("the trade's page is as wide as the trader drags it, and the chart always keeps its room", async ({ page, app }) => {
    // 2026-10-06: "sidebar shall be adjustable in width where i can drag but chart should have a min width of course so
    // it's visible in a nice way"
    seed(app, 1);
    await page.setViewportSize({ width: 1832, height: 900 }); // 1600 of room right of the rail (D148), the rail 232px wide since 2026-11-08
    await openLab(page);
    const w = (sel) => page.locator(sel).evaluate((el) => Math.round(el.getBoundingClientRect().width));
    const grip = async () => { const r = await page.locator("#labResize").boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
    const drag = async (dx) => { const g = await grip(); await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x + dx / 2, g.y, { steps: 4 }); await page.mouse.move(g.x + dx, g.y, { steps: 4 }); await page.mouse.up(); };
    const panel0 = await w(".lab-panel"), chart0 = await w("#labChart");
    expect(panel0).toBe(400);
    // the grip sits on the line between the trade's page and the chart
    const edge = await page.locator(".lab-panel").evaluate((el) => el.getBoundingClientRect().right);
    expect(Math.abs((await grip()).x - edge)).toBeLessThanOrEqual(4);
    await drag(150);
    expect(await w(".lab-panel")).toBe(550);
    expect(await w("#labChart")).toBe(chart0 - 150);
    await expect(page.locator("#labResize")).toHaveAttribute("aria-valuenow", "550");
    // the chart was drawn again in its new room: its canvas fills it, nothing is cut
    await expect.poll(() => page.evaluate(() => { const c = document.querySelector("#cvChart"), k = c.querySelector("canvas"); return Math.abs(c.getBoundingClientRect().right - Math.max(...[...c.querySelectorAll("canvas")].map((x) => x.getBoundingClientRect().right))) < 3 && !!k; })).toBe(true);
    // kept: after a reload it is as the trader left it
    await page.reload(); await ready(page);
    expect(await w(".lab-panel")).toBe(550);
    // dragged as far as it goes, the chart keeps at least 720px (its replay bar and the Nexus table fit); dragged the other way, the page keeps its smallest width
    await drag(900);
    expect(await w("#labChart")).toBe(720);
    expect(await page.evaluate(() => { const bar = document.querySelector("#cvReplayBar"), kids = [...bar.children].filter((k) => !k.hidden && k.getBoundingClientRect().width > 0), r = bar.getBoundingClientRect(); return kids.every((k) => k.getBoundingClientRect().left >= r.left - 1 && k.getBoundingClientRect().right <= r.right + 1); })).toBe(true); // nothing of the replay bar is cut off
    await drag(-1400);
    expect(await w(".lab-panel")).toBe(340);
    // the talk's window follows the width
    await drag(160);
    await page.locator("#labTalkOpen").click();
    const win = await page.locator("#labTalk").evaluate((el) => el.getBoundingClientRect()), chart = await page.locator("#labChart").evaluate((el) => el.getBoundingClientRect());
    expect(Math.round(chart.left - win.right)).toBe(16);
    await page.keyboard.press("Escape");
    // by the keys too, and a double click puts it back
    await page.locator("#labResize").focus();
    await page.keyboard.press("ArrowRight");
    expect(await w(".lab-panel")).toBe(516);
    await page.locator("#labResize").dblclick();
    expect(await w(".lab-panel")).toBe(400);
    // a smaller window: the page gives way to the chart, down to its own smallest width
    await drag(300);
    await page.setViewportSize({ width: 1344, height: 800 }); // below 1680 the rail keeps its icons on this page: 1276 of room
    await expect.poll(() => w(".lab-panel")).toBe(340);
    await page.setViewportSize({ width: 1832, height: 900 });
    await expect.poll(() => w("#labChart")).toBe(720); // the room is back: the page takes the width the trader chose, as far as the chart allows
    expect(await w(".lab-panel")).toBeGreaterThan(500);
  });

  test("the verdict is Claude's proposal from the whole review: no fixed answers, the trader picks, and the grade is offered with its reason", async ({ page, app }) => {
    // 2026-10-06: "the verdict section has to be claude generated and i choose them, i don't want static ones, and since claude
    // has an global overview it will be better, cause will help us with the review of the current setup and future ones"
    seed(app, 2);
    await finished(page, idOf(1)); // D100: the talk first; this test starts after it
    // another trade already carries an answer of the trader's: it is offered here too, so one label means one thing everywhere
    await page.goto("/review?asof=" + ASOF); await ready(page);
    await page.evaluate(async (id) => { await fetch("/api/lab/trades/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, changes: { tags: ["Stop beyond the swing"] } }) }); }, idOf(2));
    await openLab(page, "/" + encodeURIComponent(idOf(1)));
    // nothing fixed: before Claude is asked, only what the trader used on other trades, and the way to ask
    await expect(page.locator(".lab-quick-h")).toHaveCount(0);
    await expect(page.locator('[data-part="verdict"] [data-tag]')).toHaveText(["Stop beyond the swing"]);
    await page.locator("#labPropose").click();
    await expect(page.locator('[data-part="verdict"]')).toContainText("Claude is weighing this trade");
    // the proposal: what made it work, and what to do better folded away (this setup won)
    await expect(page.locator(".lab-quick-h")).toHaveText(["What made it work", "Anything you would still do better"], { timeout: 15000 });
    await expect(page.locator(".lab-quick-h").first().locator("xpath=..").locator("[data-tag]")).toHaveText(["Real liquidity taken", "Clean CHoCH"]);
    await expect.poll(async () => (await trades(page)).find((t) => t.id === idOf(1)).tags).toEqual([]); // nothing is chosen for the trader
    await page.getByRole("button", { name: "Clean CHoCH", exact: true }).click();
    await expect.poll(async () => (await trades(page)).find((t) => t.id === idOf(1)).tags).toEqual(["Clean CHoCH"]);
    // the grade Claude would give, with its reason: one click takes both
    await expect(page.locator(".lab-grade-say")).toContainText("Claude would grade it A: A clean turn after a small sweep");
    await page.locator("#labGradeUse").click();
    await expect.poll(async () => { const t = (await trades(page)).find((x) => x.id === idOf(1)); return [t.grade, t.gradeWhy]; }).toEqual(["A", "A clean turn after a small sweep"]);
    await expect(page.locator(".lab-grade-say")).toHaveCount(0); // taken: not said twice
    // kept with the trade: after a reload the proposal is there, the pick too, and Claude can be asked again
    await page.reload(); await ready(page);
    await expect(page.getByRole("button", { name: "Real liquidity taken", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Clean CHoCH", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#labPropose")).toHaveText("Ask Claude again");
  });

  test("the replay steps back one candle as it steps forward, by its button and by Shift+Left", async ({ page, app }) => {
    // 2026-10-06: "i need a way to go back in time for the replay like the way i move forward with the button i want back button"
    seed(app, 1);
    await openLab(page);
    const entry = AT - 900000, m15 = 900000;
    const now = () => page.evaluate(() => { const c = ChartView.chart; return { moment: c.replay.state().moment, last: c.bars[c.bars.length - 1].time }; });
    expect((await now()).moment).toBe(entry);
    await page.locator("#rpStep").click(); await page.locator("#rpStep").click();
    await expect.poll(async () => (await now()).moment).toBe(entry + 2 * m15);
    // back: one candle less on the chart, the moment one candle earlier
    await page.locator("#rpBack").click();
    await expect.poll(now).toEqual({ moment: entry + m15, last: entry });
    // and on before the entry, as far as the trader likes: what led in
    await page.locator("#rpBack").click(); await page.locator("#rpBack").click();
    await expect.poll(now).toEqual({ moment: entry - m15, last: entry - 2 * m15 });
    await expect(page.locator("#rpTime")).toContainText("2026");
    // by the keys: Shift+Left back, Shift+Right forward
    await page.locator("#cvChart").hover();
    await page.keyboard.press("Shift+ArrowLeft");
    await expect.poll(async () => (await now()).moment).toBe(entry - 2 * m15);
    await page.keyboard.press("Shift+ArrowRight");
    await expect.poll(async () => (await now()).moment).toBe(entry - m15);
    // while playing, back stops the play first
    await page.locator("#rpPlay").click();
    await page.locator("#rpBack").click();
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().playing)).toBe(false);
    await expect(page.locator("#rpBack")).toHaveAttribute("aria-label", "Back one candle (Shift+Left)");
  });

  test("on a locked trade a new long or short is drawn beside the trade's position, kept with the trade, never the trade nor a lesson", async ({ page, app }) => {
    // the trader, 2026-10-13: "there's a bug where i can't draw new positions when there's a locked position in the trade review"
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, locked: true, ready: true, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine]));
    await openLab(page);
    await page.locator('#dtBar [data-tool="short"]').click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 6], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.close) }; });
    await page.mouse.click(p.x, p.y);
    await expect.poll(() => page.evaluate(() => ChartView.tools.list.filter((d) => d.tool === "short").length)).toBe(1); // drawn and staying
    await expect.poll(async () => ((await trades(page))[0].drawings || []).filter((d) => d.tool === "short").length).toBe(1); // kept with the trade
    const t = (await trades(page))[0];
    expect([t.side, t.entry, t.stop, t.target, t.entryTime]).toEqual([1, 0.0968, 0.0955, 0.099, at]); // the trade is untouched
    await expect(page.locator("#labLessons")).toHaveCount(0); // no lessons on the trader's own trade
    // it is a drawing like any: Delete asks, and it goes
    await page.mouse.click(p.x + 8, p.y + 3);
    await page.keyboard.press("Delete");
    await expect(page.locator("#labConfirmTitle")).toHaveText("Delete this drawing?"); await page.locator("#labConfirmYes").click();
    await expect.poll(() => page.evaluate(() => ChartView.tools.list.filter((d) => d.tool === "short").length)).toBe(0);
    expect(await page.evaluate(() => ChartView.tools.list.some((d) => d.id === "trade-position"))).toBe(true); // the trade's own stays
  });

  test("the chart at the entry keeps the Nexus table of the entry's minute, not the table painted before it", async ({ page, app }) => {
    // D125, Claude's flag on the BTC buy of 6 Oct: "the line of moments and the facts read the 4H and 1H internal as up, but every
    // timeframe at the entry has them down". Go put the replay at the entry and took the chart two frames later, with the table
    // painted for the moment the trader was on before (the table's own paint waits for its candles and for the replay's pace)
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, ready: false, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine]));
    await openLab(page);
    const tableAt = (m) => page.evaluate(async (m) => {
      const name = { "1w": "Weekly", "1d": "Daily", "4h": "4H", "1h": "1H", "15m": "15m", "5m": "5m", "1m": "1m" }, dir = (v) => (v === 1 ? "up" : v === -1 ? "down" : v === 0 ? "flat" : null);
      const rows = [];
      for (const tf of ["1w", "1d", "4h", "1h", "15m", "5m", "1m"]) {
        let x = {}; // as chart-view.js liveRow: a timeframe that does not load is an empty row
        try { const { bars } = await CandleClient.at("ALGO", tf, m); if (bars.length >= 3) x = NexusConcepts.mapAt(NexusConcepts.events(bars, tf, ["swing", "internal"]), NexusConcepts.series(bars, tf), Infinity); } catch (e) { x = {}; }
        rows.push({ tf: name[tf], internal: dir(x.internal), swing: dir(x.swingBias), ema: dir(x.ema) });
      }
      return rows;
    }, m);
    // the trader plays the replay on, 6 hours past the entry; the table there reads differently from the entry's
    const later = at + 24 * 900000, atEntry = await tableAt(at), there = await tableAt(later);
    expect(atEntry).not.toEqual(there); // the test can tell the two moments apart
    await page.evaluate((m) => ChartView.gotoMoment(m), later);
    await expect.poll(() => page.evaluate(() => { const c = ChartView.context(); return c && c.nexusTable && c.nexusTable.rows; }), { timeout: 20000 }).toEqual(there);
    await page.locator("#labGo").click();
    await expect.poll(async () => { const t = (await trades(page))[0]; return t.entryChart && t.entryChart.nexusTable && t.entryChart.nexusTable.rows; }, { timeout: 20000 }).toEqual(atEntry);
    expect((await trades(page))[0].entryChart.moment).toBe(new Date(at).toISOString().slice(0, 16) + "Z");
  });

  test("Entry goes to where the position starts now, or to when the order was set; the trade's moments beside it; the order set there and by Claude's offer", async ({ page, app }) => {
    // the trader, 2026-10-13: "back to entry is should be adjustable cause right now it goes back to where i opened the chart
    // initialy but that's not accurate ... make the system/claude smart and aware and i can adjust it" (D130)
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0958, target: 0.0983, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, ready: false, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine]));
    await page.setViewportSize({ width: 1664, height: 900 }); // 1600 right of the rail (D148)
    await openLab(page);
    const saved = async () => (await trades(page))[0], moment = () => page.evaluate(() => ChartView.chart.replay.state().moment);
    // the left dot moved two candles on: Entry goes to the new start (it went back to the start the trade opened with)
    const dot = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[0].t), y: r.top + c.series.priceToCoordinate(d.points[0].p), w: c.xOf(d.points[0].t + 900000) - c.xOf(d.points[0].t) }; });
    await page.mouse.move(dot.x, dot.y); await page.mouse.down(); await page.mouse.move(dot.x + 2 * dot.w, dot.y, { steps: 6 }); await page.mouse.up();
    await expect.poll(async () => (await saved()).entryTime).toBe(at + 2 * 900000);
    await page.evaluate(() => ChartView.chart.replay.step(5));
    await page.locator("#rpEntry").click();
    await expect.poll(moment).toBe(at + 2 * 900000);
    // the moments beside it: the order at the position's start, nothing set yet
    await page.locator("#rpMoments").click();
    const menu = page.locator("#rpMomentsMenu");
    await expect(menu).toBeVisible();
    await expect(menu.locator(".menu-item").first()).toContainText("Order set, at the start");
    await expect(menu.locator("[data-order-reset]")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    // set the order a candle before the start, at the replay's moment: saved, and Entry goes there
    await page.evaluate((m) => ChartView.chart.replay.startAt(m), at + 900000);
    await page.locator("#rpMoments").click();
    await menu.locator("[data-order-here]").click();
    await expect.poll(async () => (await saved()).orderAt).toBe(at + 900000);
    await expect(page.locator("#labHint")).toContainText("The order is set at");
    await page.evaluate(() => ChartView.chart.replay.step(4));
    await page.locator("#rpEntry").click();
    await expect.poll(moment).toBe(at + 900000);
    await page.locator("#rpMoments").click();
    await expect(menu.locator(".menu-item").first()).toContainText("Order set, by you");
    await expect(menu).toContainText("The position's start");
    // each moment goes there
    await menu.locator("[data-moment]", { hasText: "The position's start" }).click();
    await expect.poll(moment).toBe(at + 2 * 900000);
    // back to the position's start
    await page.locator("#rpMoments").click();
    await menu.locator("[data-order-reset]").click();
    await expect.poll(async () => "orderAt" in (await saved())).toBe(false);
    // Claude's offer of the order: one click sets it (the minute the trader's words point at)
    const offer = { id: "c9", from: "claude", text: "Your fib runs to a later low.", actions: [{ do: "order", label: "after the later low", time: at + 900000 }] };
    await page.evaluate((d) => fetch("/api/lab/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "mine|1|1", changes: { ready: true, dialog: [{ id: "a", from: "trader", text: "the fib" }, d] } }) }), offer);
    await openLab(page);
    await talk(page);
    const act = page.locator(".lab-chart-act", { hasText: "Set the order at" });
    await expect(act).toBeVisible();
    await act.click();
    await expect.poll(async () => (await saved()).orderAt).toBe(at + 900000);
    await expect(page.locator(".lab-chart-act", { hasText: "The order is at" })).toBeVisible(); // said as done
    await expect.poll(async () => { const t = await saved(); return t.entryChart && t.entryChart.moment; }).toBe(new Date(at + 900000).toISOString().slice(0, 16) + "Z"); // the chart at the entry taken at the order
    // the menu, its place and its look: the shared menu, inside the window, over the replay bar
    await page.keyboard.press("Escape");
    await page.locator("#rpMoments").click();
    const box = await menu.boundingBox(), bar = await page.locator("#cvReplayBar").boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1600);
    const look = (sel) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [c.fontSize, c.borderRadius, c.paddingLeft]; });
    expect(await look("#rpMomentsMenu .menu-item")).toEqual(await page.evaluate(() => { const b = document.createElement("button"); b.className = "menu-item"; document.getElementById("rowMenu").appendChild(b); const c = getComputedStyle(b), r = [c.fontSize, c.borderRadius, c.paddingLeft]; b.remove(); return r; }));
    // every line whole: its words and its clock inside the menu (a long bold label once pushed the clock past its edge)
    expect(await menu.evaluate((m) => [...m.querySelectorAll(".menu-item")].filter((b) => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > m.getBoundingClientRect().right).map((b) => b.textContent))).toEqual([]);
    const r = await page.evaluate(`(${spacingAudit.toString()})("#rpMomentsMenu")`);
    expect([...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut off " + x)]).toEqual([]);
  });

  test("a rules setup shows its moments but no order to set, and a refused order says why", async ({ page, app }) => {
    seed(app, 1);
    await openLab(page);
    await page.locator("#rpMoments").click();
    const menu = page.locator("#rpMomentsMenu");
    await expect(menu.locator(".menu-item").first()).toContainText("The entry");
    await expect(menu.locator("[data-order-here]")).toHaveCount(0);
    await page.keyboard.press("Escape");
    // the server refuses an order outside a day of the position, and the page keeps the trade as it was
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0958, target: 0.0983, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, ready: false, createdAt: at, updatedAt: at, deletedAt: null };
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine]));
    await openLab(page, "/" + encodeURIComponent("mine|1|1"));
    await page.evaluate((m) => ChartView.chart.replay.startAt(m), at - 30 * 3600000).catch(() => {});
    const res = await page.evaluate((m) => fetch("/api/lab/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "mine|1|1", changes: { orderAt: m } }) }).then((r) => r.status), at - 30 * 3600000);
    expect(res).toBe(400);
    expect("orderAt" in (await trades(page))[0]).toBe(false);
  });

  test("Backtest: a trade opens on the chart at its close with its position, what the system saw, and goes to review by its button", async ({ page, app }) => {
    // D157: the system's trades go to review with Add to review (no Take, no Not my setup); the review waits for Go
    const at = AT - 8 * 3600000, mk = (k, side) => ({ id: `found|ALGO|${at + k * 900000}|${side}`, coin: "ALGO", tf: "15m", side, kz: "London", setup: `London: Asia high reversal, ${k ? "sell" : "buy"}, 5m entry, stop past the sweep, 1.5R`, orderAt: at + k * 900000, touchAt: at + k * 900000 - 600000, entry: 0.0968, stop: side === 1 ? 0.0958 : 0.0978, target: side === 1 ? 0.0983 : 0.0953, facts: [{ t: at + k * 900000 - 600000, text: "Price touched the Asia high (0.0975)" }, { t: at + k * 900000, text: "5m change of character down closed" }], result: k ? { exit: "stop", R: -1, at: at + k * 900000 + 3600000 } : { exit: "target", R: 1.5, at: at + 3600000 } });
    await page.goto(`/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible(); // any page: the findings go in through the API
    await page.evaluate((list) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ findings: list, source: "autopsy" }) }), [mk(0, 1), mk(1, -1)]);
    const before = (await trades(page)).length;
    await page.goto(`/backtest?asof=${ASOF}`);
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(2);
    await expect(page.locator("#labFoundRow")).toBeHidden();
    await expect(page.locator("#labStateRow")).toBeHidden();
    await expect(page.locator("#labCount")).toHaveText("2 trades");
    await expect(page.locator("#labCountSum")).toHaveText("50% won · +0.25R a trade · +1R");
    await expect(page.locator("#labItems .res.win")).toHaveText(["+1.5R"]);
    await expect(page.locator("#labItems .res.loss")).toHaveText(["-1.0R"]);
    await page.locator("#labItems button[data-found-id]", { hasText: "-1.0R" }).click();
    await page.waitForFunction(() => ChartView.lab && String(ChartView.lab.t.id).startsWith("found|") && ChartView.chart.state.ready);
    await expect(page.locator("#labDetail")).toContainText("What happened");
    await expect(page.locator("#labDetail .lab-outcome .lab-res")).toHaveText(/Stop hit, -1\.0R/);
    await expect(page.locator("#labDetail")).toContainText("Price touched the Asia high");
    await expect(page.locator("#labTalkOpen")).toHaveCount(0);
    await expect(page.locator("#labFoundNot")).toHaveCount(0);
    expect(await page.evaluate(() => ChartView.tools.list.filter((d) => d.id === "trade-position").length)).toBe(1);
    // D155: a closed trade opens at its entry (only a trade still open opens at the present)
    expect(await page.evaluate(() => ChartView.chart.moment())).toBe(at + 900000);
    const look = (sel) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [c.height, c.fontSize, c.borderRadius, c.fontWeight]; });
    expect(await look("#labFoundTake")).toEqual(await page.evaluate(() => { const b = document.createElement("button"); b.className = "btn sm"; document.querySelector("#labDetail .lab-id").appendChild(b); const c = getComputedStyle(b), r = [c.height, c.fontSize, c.borderRadius, c.fontWeight]; b.remove(); return r; }));
    await page.locator("#labFoundTake").click(); // D157: added, the trade stays; its review one click away
    await page.locator("#labFoundOpen").click();
    await expect(page).toHaveURL(/\/trade\/mine/);
    await expect(page.locator("#railReviews")).toHaveAttribute("aria-current", "page");
    const all = await trades(page);
    expect(all.length).toBe(before + 1);
    const mine = all.find((t) => t.name && t.name.startsWith("London: Asia high reversal"));
    expect(mine && [mine.source, mine.entry, mine.side]).toEqual(["mine", 0.0968, -1]);
    // the trader, 2026-10-19: "the trades that come from the system come by themselves: I should not press Go, the position is
    // locked": its review is read and locked by itself, no Go
    await expect.poll(async () => { const t = (await trades(page)).find((x) => x.id === mine.id); return [t.ready, t.locked]; }, { timeout: 20000 }).toEqual([true, true]);
    await expect(page.locator("#labGo")).toHaveCount(0);
  });

  test("Backtest holds thousands: the list in pages of 100, the setup filter and the others in the shared look, its numbers short", async ({ page, app }) => {
    // D137: the program puts thousands in the Backtest; D154: the program's trades only, each list with its own filters
    const at = AT - 8 * 3600000, mk = (k, setup) => ({ id: `found|ALGO|${at - k * 60000}|1|se${setup}`, coin: "ALGO", tf: "5m", side: 1, kz: "NYAM", setup: `Setup ${setup}`, orderAt: at - k * 60000, touchAt: at - k * 60000 - 600000, entry: 0.0968, stop: 0.0958, target: 0.0983, facts: [{ t: at - k * 60000, text: "Price reached the low (0.096)" }], result: { exit: "target", R: 1.5, at: at - k * 60000 + 3600000 } });
    const list = Array.from({ length: 450 }, (_, k) => mk(k, k % 3 ? "A" : "B"));
    await page.goto(`/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible(); // any page: the findings go in through the API
    const post = (body) => page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), body);
    expect(await post({ findings: list, source: "autopsy" })).toBe(200);
    expect(await post({ findings: [{ ...mk(999, "C"), id: "found|ALGO|1|1" }] })).toBe(200); // the older Found list stays out
    await page.goto(`/backtest?asof=${ASOF}`);
    await expect(page.locator("#labCount")).toHaveText("450 trades");
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(100);
    await expect(page.locator(".lab-pager span")).toHaveText("Page 1 of 5");
    await expect(page.locator('.lab-pager [data-page="-1"]')).toBeDisabled();
    await page.locator('.lab-pager [data-page="1"]').click();
    await expect(page.locator(".lab-pager span")).toHaveText("Page 2 of 5");
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(100);
    await page.locator(".lab-more summary").click();
    await page.selectOption("#labSetup", "Setup B");
    await expect(page.locator("#labCount")).toHaveText("150 trades");
    await expect(page.locator(".lab-pager span")).toHaveText("Page 1 of 2"); // a filter starts at the first page
    await expect(page.locator("#labFiltersOn")).toHaveText("1");
    const look = (sel) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [c.height, c.fontSize, c.borderRadius, c.fontFamily, c.borderTopColor]; });
    expect(await look("#labSetup")).toEqual(await look("#labKz"));
    await page.selectOption("#labSetup", "");
    expect(await look('.lab-pager [data-page="1"]')).toEqual(await page.evaluate(() => { const b = document.createElement("button"); b.className = "btn sm"; document.getElementById("labItems").appendChild(b); const c = getComputedStyle(b), r = [c.height, c.fontSize, c.borderRadius, c.fontFamily, c.borderTopColor]; b.remove(); return r; }));
    await page.selectOption("#labCoin", "ALGO");
    await page.selectOption("#labSide", "-1");
    await expect(page.locator("#labCount")).toHaveText("0 trades");
    await page.selectOption("#labSide", "1");
    await page.selectOption("#labResult", "lost");
    await expect(page.locator("#labCount")).toHaveText("0 of 450 trades");
    await page.selectOption("#labResult", "");
    await expect(page.locator("#labCountSum")).toHaveText("100% won · +1.50R a trade · +675R");
    for (const id of ["#labResult", "#labCoin", "#labSide", "#labDays"]) expect(await look(id)).toEqual(await look("#labKz"));
    expect((await look("#labWhen")).slice(0, 3)).toEqual((await look("#labSearch")).slice(0, 3)); // the date menu is the search box's twin (D129)
    // a window outside the killzones and a trade closed after 36 hours, as the list and the page say them
    expect(await post({ findings: [{ ...mk(1000, "D"), id: "found|ALGO|7|1|e2s1", kz: "Out2", result: { exit: "time", R: 0.42, at: at + 36 * 3600000 } }], source: "autopsy" })).toBe(200);
    await page.goto(`/backtest?asof=${ASOF}`);
    await page.locator(".lab-more summary").click();
    await page.selectOption("#labKz", "none");
    await page.keyboard.press("Escape"); // the panel closes, the list is free to click
    await expect(page.locator("#labCount")).toHaveText("1 trade");
    await expect(page.locator("#labItems .lab-src")).toHaveCount(0); // D158: the window's name left the row (the trader: "I don't need the blue text")
    await expect(page.locator("#labItems .res.win")).toHaveText(["+0.4R"]);
    await page.locator("#labItems button[data-found-id]").first().click();
    await expect(page.locator("#labDetail .lab-sub")).toContainText("Between New York AM and PM"); // it is on the trade's page
    await expect(page.locator("#labDetail .lab-outcome .lab-res")).toHaveText("Closed after 36 hours, +0.4R");
    // the trader's own reviews have none of these filters
    await goReviews(page);
    for (const id of ["#labSetup", "#labResult", "#labYear", "#labCoin", "#labSide", "#labDays", "#labCountSum"]) await expect(page.locator(id)).toBeHidden();
  });

  test("the pager stays on top of the list: no day row scrolls over it", async ({ page }) => {
    // 2026-11-12, the trader: "make sure Page 1 of 60 is top layered ... other content overflow over it": the sticky day rows
    // (one a day) painted over the pager as they scrolled past it, the pager had no layer of its own
    const at = AT - 8 * 3600000, mk = (k) => ({ id: `idea-01|K1|learning|ALGO|${at - k * 86400000}`, coin: "ALGO", tf: "15m", side: 1, kz: "London", setup: "Idea 1, K1", orderAt: at - k * 86400000, touchAt: at - k * 86400000 - 600000, entry: 0.0968, stop: 0.0958, target: 0.0978, facts: [], result: { exit: "target", R: 1, at: at - k * 86400000 + 3600000 } });
    await page.goto(`/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible();
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: Array.from({ length: 150 }, (_, k) => mk(k)), source: "autopsy" })).toBe(200);
    await page.goto(`/backtest?asof=${ASOF}`);
    await expect(page.locator(".lab-pager span")).toHaveText("Page 1 of 2");
    await expect(page.locator("#labItems .lab-day-row")).not.toHaveCount(0);
    // every scroll step: whatever sits at the pager's words and buttons is the pager
    const covered = await page.evaluate(async () => {
      const list = document.querySelector("#labItems"), scroller = (() => { for (let el = list; el; el = el.parentElement) { const o = getComputedStyle(el).overflowY; if ((o === "auto" || o === "scroll") && el.scrollHeight > el.clientHeight) return el; } return document.scrollingElement; })();
      let bad = 0;
      for (let y = 0; y <= scroller.scrollHeight; y += 23) {
        scroller.scrollTop = y; await new Promise((r) => requestAnimationFrame(r));
        for (const el of document.querySelectorAll(".lab-pager span, .lab-pager .btn")) { const b = el.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); if (hit && !hit.closest(".lab-pager")) bad++; }
      }
      return bad;
    });
    expect(covered).toBe(0);
  });

  test("Backtest filters by idea: idea 1, a playground, every idea, named from the trade's id", async ({ page }) => {
    // 2026-11-11, the trader: "we need a new filter with ideas btw in that page, so i can filter idea 1, idea 2, this idea"
    const at = AT - 8 * 3600000, mk = (id, k) => ({ id: `${id}|ALGO|${at - k * 60000}`, coin: "ALGO", tf: "15m", side: 1, kz: "London", setup: `A setup of ${id}`, orderAt: at - k * 60000, touchAt: at - k * 60000 - 600000, entry: 0.0968, stop: 0.0958, target: 0.0978, facts: [], result: { exit: "target", R: 1, at: at - k * 60000 + 3600000 } });
    await page.goto(`/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible();
    const list = [mk("idea-01|K1|learning", 1), mk("idea-01|K2|learning", 2), mk("play-wickless|W|learning", 3), mk("play-wickless|W|learning", 4), mk("play-wickless|W|unseen", 5)];
    // two categories of idea 1 that took the same entry are one trade, as the list and Statistics count it (2026-11-11, the
    // trader: "why in the filter idea 1 shows 1629 and in sidebar shows only 1567 trades?")
    list[0].setup = "Idea 1, K1"; list.push({ ...list[0], id: list[0].id.replace("|K1|", "|R5|"), setup: "Idea 1, R5" });
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: list, source: "autopsy" })).toBe(200);
    await page.goto(`/backtest?asof=${ASOF}`);
    await expect(page.locator("#labCount")).toHaveText("5 trades");
    await page.locator(".lab-more summary").click();
    await expect(page.locator("#labIdea")).toBeVisible();
    expect(await page.locator("#labIdea option").allTextContents()).toEqual(["Every idea", "Idea 1, Session (2)", "Wickless playground, Session (3)"]); // each idea named with its style (docs/styles/design.md)
    await page.selectOption("#labIdea", "idea-01");
    await expect(page.locator("#labCount")).toHaveText("2 trades");
    await expect(page.locator("#labFiltersOn")).toHaveText("1");
    await page.selectOption("#labIdea", "play-wickless");
    await expect(page.locator("#labCount")).toHaveText("3 trades");
    const look = (sel) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [c.height, c.fontSize, c.borderRadius, c.fontFamily, c.borderTopColor]; });
    expect(await look("#labIdea")).toEqual(await look("#labKz")); // the shared look of every filter
    await page.locator("#labClear").click();
    await expect(page.locator("#labCount")).toHaveText("5 trades");
    await goReviews(page);
    await expect(page.locator("#labIdea")).toBeHidden(); // the trader's own reviews have no idea filter
  });

  test("a Backtest trade's chart shows only the indicators its rules used, fixed, and the trader's own come back after", async ({ page }) => {
    // 2026-11-12, the trader: "the chart only shows what indicator it actually used ... hide the triggers so i won't be able to
    // add or remove ... only apply the indicators used in that specific trade"
    const at = AT - 8 * 3600000, mk = (id, k, extra) => ({ id: `${id}|ALGO|${at - k * 60000}`, coin: "ALGO", tf: "15m", side: 1, kz: "London", setup: `A setup of ${id}`, orderAt: at - k * 60000, touchAt: at - k * 60000 - 600000, entry: 0.0968, stop: 0.0958, target: 0.0978, facts: [], result: { exit: k === 1 ? "target" : "stop", R: k === 1 ? 1 : -1, at: at - k * 60000 + 3600000 }, ...extra });
    await page.goto(`/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible();
    const list = [mk("idea-01|K1|learning", 1, { uses: ["sessions", "breaks"] }), mk("found|plain", 2)];
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: list, source: "autopsy" })).toBe(200);
    await page.goto(`/backtest?asof=${ASOF}`);
    await page.locator("#labItems button[data-found-id]", { hasText: "+1.0R" }).click();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|15m");
    const shown = () => page.evaluate(() => { const s = ChartView.chart.shown(); return { sessions: s.sessions, breaks: s.breaks, swings: s.swings, fvg: s.fvg, table: s.table, rsi: s.rsi, volume: s.volume }; });
    // the trader, 2026-11-12: "nexus table should be drawn when using market structure": CHoCH / BOS brings the table
    expect(await shown()).toEqual({ sessions: true, breaks: true, swings: false, fvg: false, table: true, rsi: false, volume: false });
    await expect(page.locator("#cvLegend .lg-fixed")).toHaveText("This trade's indicators: Sessions, CHoCH / BOS, Market direction table");
    await expect(page.locator("#cvTable")).not.toBeEmpty();
    await expect(page.locator("#cvLegend button[data-lg-act]")).toHaveCount(0); // no eye, settings or remove
    await expect(page.locator("#cvLayersBtn")).toBeHidden();
    await page.locator("#cvWrap").click({ button: "right", position: { x: 200, y: 200 } });
    await expect(page.locator("#cvCtx")).toBeVisible();
    await expect(page.locator('#cvCtx [data-ctx="indicators"]')).toHaveCount(0); // no "Hide all indicators"
    await page.keyboard.press("Escape");
    // a trade that names no indicators shows the trader's own, with their buttons
    await page.locator("#labItems button[data-found-id]", { hasText: "-1.0R" }).click();
    await expect(page.locator("#cvLegend .lg-fixed")).toHaveCount(0);
    await expect(page.locator('#cvLegend .lg-row[data-lg="nexus"] button[data-lg-act]')).toHaveCount(3); // eye, settings, remove (they show on hover)
    expect((await shown()).swings).toBe(true);
    // leaving a fixed trade for the Chart tab gives the trader's own indicators back
    await page.locator("#labItems button[data-found-id]", { hasText: "+1.0R" }).click();
    await expect(page.locator("#cvLegend .lg-fixed")).toBeVisible();
    await page.locator('nav a[href="/chart"]').first().click();
    await expect.poll(() => page.evaluate(() => ChartView.chart.fixedLayers())).toBe(null);
    expect(await page.evaluate(() => document.body.classList.contains("lab-fixed-ind"))).toBe(false);
    expect((await shown()).swings).toBe(true);
  });

  test("Backtest filters by trading style: Sprint, Session, Swing, a trade with no style a Session one", async ({ page }) => {
    // 2026-11-12, the trader: "each styling has its own rules ... each style has its backtests" (docs/styles/design.md)
    const at = AT - 8 * 3600000, mk = (k, style) => ({ id: `idea-0${k}|K|learning|ALGO|${at - k * 60000}`, coin: "ALGO", tf: "15m", side: 1, kz: "London", setup: `Setup ${k}`, orderAt: at - k * 60000, touchAt: at - k * 60000 - 600000, entry: 0.0968, stop: 0.0958, target: 0.0978, facts: [], result: { exit: "target", R: 1, at: at - k * 60000 + 3600000 }, ...(style ? { style } : {}) });
    await page.goto(`/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible();
    const list = [mk(1), mk(2, "session"), mk(3, "sprint"), mk(4, "sprint"), mk(5, "sprint"), mk(6, "swing"), mk(7, "made up")];
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: list, source: "autopsy" })).toBe(200);
    await page.goto(`/backtest?asof=${ASOF}`);
    await expect(page.locator("#labCount")).toHaveText("7 trades");
    // step 3 of the design: the top bar's switch is the page's style filter (the menu #labStyle of step 2 is gone, one state)
    await expect(page.locator("#labStyle")).toHaveCount(0);
    await expect(page.locator("#styleSeg button")).toHaveText(["All", "Sprint", "Session", "Swing"]);
    await page.locator('#styleSeg button[data-style="sprint"]').click();
    await expect(page.locator("#labCount")).toHaveText("3 trades");
    await page.locator('#styleSeg button[data-style="session"]').click();
    await expect(page.locator("#labCount")).toHaveText("3 trades"); // the one with no style and the one with an unknown style too
    const look = (sel) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [c.fontSize, c.borderRadius, c.fontFamily, c.color]; });
    expect(await look('#styleSeg button[aria-pressed="false"]')).toEqual(await look('#labTab .lab-seg button[aria-pressed="false"]')); // the shared look of every segment
    await page.locator('#styleSeg button[data-style=""]').click();
    await expect(page.locator("#labCount")).toHaveText("7 trades");
    await page.locator('#styleSeg button[data-style="swing"]').click();
    await expect(page.locator("#labCount")).toHaveText("1 trade");
    await goReviews(page);
    await expect(page.locator("#labItems .lab-empty-state [data-lab-all-styles]")).toHaveCount(0); // the trader's own reviews are not filtered by style
  });

  test("the replay goes past the last closed candle a minute at a time to the present, and back again", async ({ page }) => {
    // D157, the trader: "it didn't show the stop loss hit and the play is stopping, I cannot play it anymore ... go back in time"
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "4h" })); } catch (e) { /* storage blocked */ } });
    await page.goto(`/chart?asof=${ASOF + 5 * 60000}`); // 08:36: the 4h candle of 08:00 is forming (built from its closed 5m candles: the saved candles have no 1m)
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|4h");
    await page.evaluate((t) => ChartView.chart.replay.start(t), AT - 86400000);
    for (let k = 0; k < 40; k++) { await page.evaluate(() => ChartView.chart.replay.step(1)); await page.waitForTimeout(120); }
    const s = await page.evaluate(() => { const c = ChartView.chart, st = c.replay.state(), b = c.state.bars[c.state.bars.length - 1]; return { moment: st.moment, last: b.time, now: Date.now() }; });
    const lastClose = Math.floor(s.now / 14400000) * 14400000; // the close of the last closed 4h candle, by the page's clock
    expect(s.moment).toBeGreaterThan(lastClose); // into the candle forming at the present
    expect(s.now - s.moment).toBeLessThan(120000); // up to the present minute
    expect(s.last).toBe(lastClose); // the forming candle is on the chart
    await page.locator("#rpBack").click();
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().moment)).toBeLessThan(s.moment);
  });

  test("a dozen trades forming in one check: only the ones your book takes speak, in one toast with one sound; the bell mutes", async ({ page }) => {
    // D157, the trader: "dozens of setups occur, the beeping is annoying". D177: "to have 30 notifications in a minute, there
    // has to be some kind of filtering": only a trade to take alerts (it forms and fits today's budget), the rest is on Live
    const at = AT - 2 * 3600000;
    await page.goto(`/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible();
    const post = (body) => page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), body);
    expect(await page.evaluate(() => fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ riskPct: 0.5, account: { dayBudgetPct: 2, maxOpen: 10 } }) }).then((r) => r.status))).toBe(200);
    const coins = ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "BNB", "DOT", "LINK", "ATOM"];
    const mk = (c, k) => ({ id: `live|${c}|autopsy-forming|${k}|1|London: Asia low break`, coin: c, tf: "5m", side: 1, kz: "London", setup: "London: Asia low break (forming)", orderAt: at + k, touchAt: at + k, entry: null, stop: null, target: null, facts: [], plan: { level: 1, need5: 1.01, entry: 1.01, stop: 0.99, target: 1.04, expected: true, key: "L1" }, live: { state: "forming", since: at + k } });
    await page.evaluate(() => NexusAlerts.pollLive()); // the first check is what was there already
    const before = await page.evaluate(() => NexusAlerts.sounded);
    expect(await post({ findings: coins.map((c, k) => mk(c, k)), source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive());
    const said = await page.evaluate(() => NexusAlerts.inbox.filter((x) => /: take it if it enters$/.test(x.text)).map((x) => x.text));
    expect(said.length, "room for four at 0.5 percent in a 2 percent day").toBe(4);
    expect(await page.evaluate(() => NexusAlerts.inbox.filter((x) => / long forming$/.test(x.text)).length)).toBe(0); // the others are silent
    expect(await page.evaluate(() => NexusAlerts.sounded)).toBe(before + 1);
    await expect(page.locator("#toast")).toHaveText(/^4 trades to take: /);
    // the next check: a new forming trade with no room left says nothing
    expect(await post({ findings: [...coins.map((c, k) => mk(c, k)), mk("JUP", 20)], source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive());
    expect(await page.evaluate(() => NexusAlerts.inbox.filter((x) => /JUP/.test(x.text)).length)).toBe(0);
    expect(await page.evaluate(() => NexusAlerts.sounded)).toBe(before + 1);
    // the bell's mute is the Settings' Sounds switch, saved
    await page.locator("#alertsBtn").click();
    await expect(page.locator("#inboxMute")).toHaveAttribute("aria-pressed", "false");
    await page.locator("#inboxMute").click();
    await expect(page.locator("#inboxMute")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.sounds))).toBe(false);
    await page.locator("#inboxMute").click();
    await expect.poll(() => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.sounds))).toBe(true);
  });

  test("Live: a forming trade without a position waits for its turn, one waiting for entry has its position, only a trade to take alerts, once, with a link to it", async ({ page, app }) => {
    // D143, D154: the detector's steps; the page polls the live findings and says a new step out loud, in the notification centre too
    const at = AT - 2 * 3600000;
    await page.goto(`/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible(); // any page: the findings go in through the API
    const post = (body) => page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), body);
    const forming = { id: "live|ALGO|f|1|-1", coin: "ALGO", tf: "5m", side: -1, kz: "London", setup: "London: Asia high reversal (forming)", orderAt: at, touchAt: at, entry: null, stop: null, target: null, facts: [{ t: at, text: "Price reached the high (0.0975) of Asia: 1 variant of this setup wait for the 5m or 15m turn" }], live: { state: "forming", since: at } };
    expect(await post({ findings: [forming], source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive()); // what is there when the page opens is not news
    await page.goto(`/live/trade/${encodeURIComponent(forming.id)}?asof=${ASOF}`);
    await expect(page.locator("#railToday")).toHaveAttribute("aria-current", "page");
    await expect(page.locator(`#labItems button[data-found-id="${forming.id}"]`)).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#labDetail .lab-ticket-h")).toHaveText("Waiting for a 15m swing point to close past"); // D173: the ticket
    await expect(page.locator("#labDetail .lab-ticket")).toContainText("No position yet.");
    await expect(page.locator("#labFoundTake")).toHaveCount(0); // nothing to review before the confirmation
    await page.evaluate(() => NexusAlerts.pollLive());
    // the detector's next run: the confirmation closed, the order stands; the poll says it once and the notification links to it
    const entry = { ...forming, id: "live|ALGO|e|2|-1", setup: "London: Asia high reversal, sell, 5m entry, stop past the sweep, 1.5R", orderAt: at + 600000, entry: 0.0968, stop: 0.0978, target: 0.0953, live: { state: "entry", since: at + 600000 } };
    expect(await post({ findings: [entry], source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive());
    await page.evaluate(() => NexusAlerts.pollLive());
    // D156, the trader: only a trade forming alerts; its entry, fill, win or loss close quietly
    expect(await page.evaluate(() => NexusAlerts.inbox.filter((x) => /waiting for entry|in trade|won|lost/.test(x.text)).length)).toBe(0);
    const other = { ...forming, id: "live|ALGO|f2|3|1", side: 1, setup: "London: Asia low break (forming)", orderAt: at + 900000, touchAt: at + 900000, plan: { level: 0.0962, need5: 0.0965, entry: 0.0965, stop: 0.0955, target: 0.098, expected: true, key: "L1" }, live: { state: "forming", since: at + 900000 } }; // D177: a trade to take: it forms with its position
    expect(await post({ findings: [forming, entry, other], source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive());
    await expect(page.getByText(/ALGO long: take it if it enters: (When a (5m|15m) candle closes (above|below) [0-9.]+. )?London: Asia low break/).locator("visible=true").first()).toBeVisible();
    await page.evaluate(() => NexusAlerts.pollLive()); // once
    expect(await page.evaluate(() => NexusAlerts.inbox.filter((x) => x.text === "ALGO long: take it if it enters").map((x) => x.href))).toEqual(["/live/trade/" + encodeURIComponent(other.id)]);
    await page.goto(`/live/trade/${encodeURIComponent(entry.id)}?asof=${ASOF}`);
    await expect(page.locator("#labDetail .lab-ticket-h")).toHaveText("Limit sell at 0.09680");
    await expect(page.locator("#labFoundTake")).toBeVisible();
  });

  test("System fixes: Claude's flags by check, each with its trade and status; Check again asks Claude; Not a bug needs a why; the talk shows each flag's state", async ({ page, app }) => {
    // the trader, 2026-10-13, on the flag loop (D123): the fixes listed, proved by a test, the trade read again, Claude confirms, the talk marked
    const at = AT - 8 * 3600000, sweep = "The sweep check misses the Asia low taken at 05:00", trig = "The trigger check misses the 15m CHoCH up at 05:30";
    const mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [{ id: "a", from: "trader", text: "the sweep" }, { id: "c1", from: "claude", text: "I see the sweep.", system: [{ clock: "05:00", text: sweep }, { clock: "05:30", text: trig }] }], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine]));
    fs.writeFileSync(path.join(app.dir, "lab", "system-notes.json"), JSON.stringify([
      { at: "2026-10-13T08:00:00", trade: mine.id, t: at, clock: "05:00", text: sweep, status: "fixed", fix: "D124: the sweep reads the touch, test_lab_checks" },
      { at: "2026-10-13T08:00:00", trade: mine.id, t: at, clock: "05:30", text: trig, status: "open", msg: "c1" },
    ]));
    await openLab(page);
    await expect(page.locator("#labFlagsLink")).toHaveText("System fixes (1 open)"); // the fixed one waits for its check
    await talk(page);
    await expect(page.locator('.lab-flags [data-flag-status="fixed"]')).toHaveText("fixed, not checked yet"); // each flag's state in the talk
    await expect(page.locator('.lab-flags [data-flag-status="open"]')).toHaveText("open");
    await page.keyboard.press("Escape");
    await page.locator("#labFlagsLink").click();
    const dlg = page.locator("#labFlags");
    expect(await page.locator("#labFlagsBody").evaluate((el) => el.scrollTop)).toBe(0); // it opens at its top
    await expect(dlg.locator("li")).toHaveCount(1); // the open ones first (D129)
    await dlg.getByRole("button", { name: /^All/ }).click();
    await expect(dlg.locator("li .lab-flag-group")).toHaveText(["Trigger", "Sweep"]); // each says the check it names, the open one first
    await expect(dlg).toContainText("Fix: D124: the sweep reads the touch");
    // Check again: Claude reads the trade as the code reads it now and says the flag is gone
    await dlg.locator("li", { hasText: "sweep check" }).getByRole("button", { name: "Check again" }).click();
    await expect(dlg.locator("li", { hasText: "sweep check" }).locator("[data-flag-status]")).toHaveText("fixed, Claude confirmed", { timeout: 20000 });
    await expect(dlg).toContainText("Claude: the sweep check now reads the Asia low taken at 05:00.");
    // Not a bug asks why first; Keep it open keeps it
    const trigLi = dlg.locator("li", { hasText: "trigger check" });
    await trigLi.getByRole("button", { name: "Not a bug" }).click();
    await trigLi.getByRole("button", { name: "Keep it open" }).click();
    await expect(trigLi.locator(".lab-flag-why")).toHaveCount(0);
    await trigLi.getByRole("button", { name: "Not a bug" }).click();
    await trigLi.locator(".lab-flag-why").getByRole("button", { name: "Not a bug" }).click(); // no why: nothing saved
    await expect(page.locator("#labHint")).toContainText("Say why it is not a bug.");
    await page.locator("#labFlagWhy").fill("The 15m CHoCH came after the entry");
    await trigLi.locator(".lab-flag-why").getByRole("button", { name: "Not a bug" }).click();
    await expect(dlg.locator("li", { hasText: "trigger check" }).locator("[data-flag-status]")).toHaveText("not a bug");
    await expect(page.locator("#labFlagsLink")).toHaveText("System fixes");
    const notes = JSON.parse(fs.readFileSync(path.join(app.dir, "lab", "system-notes.json"), "utf8"));
    expect(notes.map((n) => n.status)).toEqual(["confirmed", "not a bug"]);
    expect(notes[1].reason).toBe("The 15m CHoCH came after the entry");
    const r = await page.evaluate(`(${spacingAudit.toString()})("#labFlags")`); // D113: the dialog's spacing as the eye sees it
    expect([...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut off " + x), ...r.room.map((x) => "room " + x)]).toEqual([]);
    // the trade's link opens it
    await dlg.locator("[data-flag-trade]").first().click();
    await expect(dlg).toBeHidden();
    await talk(page);
    await expect(page.locator('.lab-flags [data-flag-status="confirmed"]')).toHaveText("fixed, Claude confirmed");
  });

  test("System fixes is a full dialog: its header counts and filters, the list in pages, the footer pages through, the header and footer stay", async ({ page, app }) => {
    // the trader, 2026-10-13: "there should be a pagination and filtering and footer and header, make it an advanced dialog"
    const at = AT - 8 * 3600000, mine = (id, coin) => ({ id, source: "mine", name: "", coin, tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null });
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine("mine|1|1", "ALGO"), mine("mine|2|2", "SOL")]));
    const words = ["The trigger check misses", "The stop check measures", "The target check names", "The entry zone check reads"];
    const notes = Array.from({ length: 20 }, (_, k) => ({ at: `2026-10-13T08:${String(10 + k).padStart(2, "0")}:00`, trade: k % 2 ? "mine|2|2" : "mine|1|1", t: at, clock: "05:00", text: `${words[k % 4]} number ${k}`, status: k < 14 ? "open" : k < 17 ? "fixed" : "confirmed" }));
    fs.writeFileSync(path.join(app.dir, "lab", "system-notes.json"), JSON.stringify(notes));
    await openLab(page);
    await page.locator("#labFlagsLink").click();
    const dlg = page.locator("#labFlags"), items = dlg.locator("#labFlagsBody li");
    await expect(page.locator("#labFlagsSum")).toHaveText("14 open, 3 to check, 3 done");
    // the same look as the Review's own controls (the trader: "continue using same style ... buttons text inputs tabs and all
    // elements"): the search, a dropdown, the switch and a button each match their twin in the list beside it
    const look = (sel) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [Math.round(el.getBoundingClientRect().height), c.fontSize, c.fontWeight, c.borderTopWidth, c.borderTopColor, c.borderRadius, c.backgroundImage === "none" ? "none" : "image", c.color]; });
    for (const [mine, twin] of [["#labFlagsSearch", "#labSearch"], ["#labFlagsGroup", "#labKz"], ["#labFlagsState [aria-pressed=\"true\"]", ".lab-state-seg [aria-pressed=\"true\"]"], ["#labFlagsState [aria-pressed=\"false\"]", ".lab-state-seg [aria-pressed=\"false\"]"], ["#labFlagsClose", "#labNewBtn"]]) expect(await look(mine), mine).toEqual(await look(twin));
    await expect(dlg.locator("#labFlagsState button")).toHaveText(["Open 14", "To check 3", "Done 3", "All 20"]);
    await expect(dlg.locator('#labFlagsState [aria-pressed="true"]')).toHaveText("Open 14");
    // the list in pages of 8, newest first; the footer says where it is
    await expect(items).toHaveCount(8);
    await expect(page.locator("#labFlagsShown")).toHaveText("1 to 8 of 14");
    await expect(items.first()).toContainText("number 13");
    await expect(dlg.getByRole("button", { name: "Previous page" })).toBeDisabled();
    await dlg.getByRole("button", { name: "Next page" }).click();
    await expect(page.locator("#labFlagsShown")).toHaveText("9 to 14 of 14");
    await expect(items).toHaveCount(6);
    await expect(dlg.getByRole("button", { name: "Next page" })).toBeDisabled();
    await expect(dlg.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    await dlg.getByRole("button", { name: "Page 1" }).click();
    await expect(items.first()).toContainText("number 13");
    // the filters: a check, a coin, words; each takes the list back to its first page
    await dlg.getByRole("button", { name: "Page 2" }).click();
    await page.locator("#labFlagsGroup").selectOption("stop");
    await expect(page.locator("#labFlagsShown")).toHaveText("1 to 4 of 4"); // 1, 5, 9, 13
    await expect(dlg.locator("#labFlagsPages button")).toHaveCount(0); // one page: no pages to walk
    await page.locator("#labFlagsCoin").selectOption("SOL");
    await expect(items).toHaveCount(4); // every stop flag is on SOL (odd numbers)
    await page.locator("#labFlagsCoin").selectOption("ALGO");
    await expect(dlg.locator(".lab-flags-none")).toHaveText("No flag matches these filters.");
    await page.locator("#labFlagsCoin").selectOption("");
    await page.locator("#labFlagsGroup").selectOption("");
    await page.locator("#labFlagsSearch").fill("number 1");
    await expect(page.locator("#labFlagsShown")).toHaveText("1 to 5 of 5"); // 1, 10, 11, 12, 13 among the open
    await page.locator("#labFlagsSearch").fill("");
    await dlg.getByRole("button", { name: /^To check/ }).click();
    await expect(items).toHaveCount(3);
    await expect(items.locator("[data-flag-status]").first()).toHaveText("fixed, not checked yet");
    await dlg.getByRole("button", { name: /^All/ }).click();
    await expect(page.locator("#labFlagsShown")).toHaveText("1 to 8 of 20");
    // the header and the footer stay where they are while the list scrolls; the dialog itself never scrolls
    await page.setViewportSize({ width: 1280, height: 640 });
    const box = () => page.evaluate(() => ["labFlagsTitle", "labFlagsClose"].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().top)));
    const before = await box();
    await page.locator("#labFlagsBody").evaluate((el) => { el.scrollTop = el.scrollHeight; });
    expect(await page.locator("#labFlagsBody").evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await box()).toEqual(before);
    expect(await dlg.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    const r = await page.evaluate(`(${spacingAudit.toString()})("#labFlags")`);
    expect([...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut off " + x), ...r.room.map((x) => "room " + x)]).toEqual([]);
    await page.locator("#labFlagsClose").click();
    await expect(dlg).toBeHidden();
  });

  test("the trader's own trade has no lessons (its position is the trade), and the quick answers have what was right and what was wrong", async ({ page, app }) => {
    // 2026-10-05: "why the Quick answers are all related to losses? and if it's a manual trade why do i need lesson section?"
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [{ id: "a", from: "trader", text: "the sweep" }, { id: "b", from: "claude", text: "Done.", done: "I have what the script needs.", wrapped: true }], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine]));
    await openLab(page);
    await propose(page);
    await expect(page.locator(".lab-quick-h")).toHaveText(["What is right", "What is wrong"]); // no result yet: neither a win nor a loss
    await page.getByRole("button", { name: "Clean CHoCH", exact: true }).click(); // a reason for the trade
    await expect.poll(async () => (await trades(page))[0].tags).toEqual(["Clean CHoCH"]);
    await expect(page.locator("#labLessons")).toHaveCount(0);
    // a second long drawn on it is not kept: the trade has its position
    await page.locator('#dtBar [data-tool="long"]').click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 8], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.low) }; });
    await page.mouse.click(p.x, p.y);
    await expect(page.locator("#labHint")).toContainText("already has its position");
    expect(await page.evaluate(() => ChartView.tools.list.filter((x) => x.tool === "long" || x.tool === "short").length)).toBe(1);
    await page.waitForTimeout(800); // the drawings would be saved by now
    expect((await trades(page))[0].drawings).toEqual([]);
  });

  test("the replay plays at 10 candles a second by default", async ({ page, app }) => {
    // D179, the trader: "Replay should use 10 candles/s by default instead"
    seed(app, 1);
    await openLab(page);
    await expect(page.locator("#rpSpeed")).toHaveValue("10");
    const m0 = await page.evaluate(() => ChartView.chart.replay.state().moment);
    await page.locator("#rpPlay").click();
    await page.waitForTimeout(1000);
    const s = await page.evaluate(() => ChartView.chart.replay.state());
    if (s.playing) await page.locator("#rpPlay").click();
    const steps = (s.moment - m0) / 900000;
    // about 10 in a second, or the present reached sooner (the replay then follows the live price by itself)
    expect(steps >= 6 || s.atEnd).toBe(true);
    expect(steps).toBeLessThanOrEqual(14);
  });

  test("switching trades and timeframes never shows a blank chart, and fast switches keep the replay at the moment", async ({ page, app }) => {
    // 2026-10-04: "the chart sometimes appears blank when changing timeframe or coin or trade setup": every switch faded the chart
    // to nothing for two frames; and a switch during a load forgot the replay (the chart showed what came after the entry)
    seed(app, 3);
    await openLab(page);
    await page.evaluate(() => {
      window.__blank = 0;
      const tick = () => { if (getComputedStyle(document.getElementById("cvChart")).opacity === "0") window.__blank++; requestAnimationFrame(tick); };
      tick();
    });
    for (const k of [1, 2, 0]) { await page.locator("#labItems button[data-trade]").nth(k).click(); await ready(page); }
    for (const tf of ["1h", "4h", "5m", "15m"]) { await page.locator(`#cvTfs [data-tf="${tf}"]`).click(); await page.waitForTimeout(60); }
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__blank)).toBe(0); // no frame without the chart
    const s = await page.evaluate(() => ChartView.chart.replay.state());
    expect(s.on).toBe(true);
    expect(s.moment).toBe(await page.evaluate(() => ChartView.lab.t.entryTime));
  });

  test("the read, names from Claude, why the grade, lock and the result, delete forever", async ({ page, app }) => {
    seed(app, 1);
    await finished(page, idOf(1)); // D100: the talk first; this test starts after it
    await openLab(page);
    const id = idOf(1), saved = async () => (await trades(page)).find((t) => t.id === id);
    // the read: what the entry, the stop and the target sit at (once the chart at the entry is stored)
    // the panel carries no lines of the system's read (the trader, 2026-10-05: "i don't actually need them right now, there's
    // so much details i will mention and talk in the review anyway with claude about"); Claude still gets the story
    await expect(page.locator("#labDetail .lab-nums")).toBeVisible();
    await expect(page.locator("#labRead, .lab-facts, .lab-read")).toHaveCount(0);
    await expect(page.locator("#labDetail")).not.toContainText("I see it differently");
    await expect(page.locator("#labRest")).not.toHaveClass(/lab-pending/); // nothing is held back for a read any more
    // names: Claude suggests, one click uses one
    await page.getByRole("button", { name: "Suggest names" }).click();
    await page.getByRole("button", { name: "1H FVG reclaim" }).click();
    await expect.poll(async () => (await saved()).name).toBe("1H FVG reclaim");
    await expect(page.locator("#labItems button[aria-current='true'] .nm")).toHaveText("1H FVG reclaim");
    // why the grade, one line
    await page.locator('[data-grade="A"]').click();
    await page.locator("#labWhy").fill("clean Asia sweep with the 4H");
    await expect.poll(async () => (await saved()).gradeWhy).toBe("clean Asia sweep with the 4H");
    // Claude suggests the why too, from what the price did before the entry (the story), one click uses one
    await page.getByRole("button", { name: "Suggest a why" }).click();
    const why = page.locator("[data-use-why]").first();
    await expect(why).toContainText("Swept the Asia low"); // the story itself: tests/test_lab_trades.py Story (a test server has no candles)
    await why.click();
    await expect.poll(async () => (await saved()).gradeWhy).toContain("Swept the Asia low and closed back");
    await expect(page.locator("#labWhy")).toHaveValue(/Swept the Asia low/);
    // a trade of the trader's own: lock it, it is fixed and shows how it did; unlock frees it
    await page.getByRole("button", { name: "New trade" }).click();
    await page.locator('[data-pick-coin="ALGO"]').click(); await page.locator('[data-pick-tf="15m"]').click();
    const local = await page.evaluate((t) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t)).replace(" ", "T"), AT - 8 * 3600000);
    await page.locator("#labNewAt").fill(local);
    await page.getByRole("button", { name: "Open the chart" }).click();
    await ready(page);
    await page.getByRole("button", { name: "Draw a long" }).click();
    const pt = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 3], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.close) }; });
    await page.mouse.click(pt.x, pt.y);
    await page.locator("#labGo").click({ timeout: 10000 }); // D87: Go first, then the lock
    await expect(page.getByRole("button", { name: "Lock the position" })).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: "Lock the position" }).click();
    await expect(page.locator(".lab-outcome .lab-res")).toBeVisible({ timeout: 15000 });
    const mine = (await trades(page)).find((t) => t.source === "mine");
    expect(mine.locked).toBe(true);
    expect(mine.result && mine.result.exit).toBeTruthy();
    expect(await page.evaluate(() => ChartView.tools.list.find((d) => d.id === "trade-position").locked)).toBe(true); // fixed on the chart
    await page.getByRole("button", { name: "Unlock to move it" }).click();
    await expect(page.getByRole("button", { name: "Lock the position" })).toBeVisible();
    // delete, then delete forever from the deleted trades
    await page.locator("#labDelete").click(); await page.locator("#labConfirmYes").click();
    await page.locator("#labBinLink").click();
    await page.locator("#labItems button[data-trade]").first().click();
    await page.getByRole("button", { name: "Delete forever" }).click();
    await page.locator("#labConfirmYes").click();
    await expect.poll(async () => (await trades(page)).some((t) => t.id === mine.id)).toBe(false);
  });

  test("the review by keyboard: grade, next and previous, play, back to the entry, the fields; never while typing", async ({ page, app }) => {
    // 2026-10-05: "an easier approach": 1 2 3 grade, j k walk the trades, Space plays, e goes back to the entry, n w m the fields
    seed(app, 3);
    await finished(page, idOf(1)); // D100: the talk first; this test starts after it
    await openLab(page);
    const id = idOf(1), saved = async (k = id) => (await trades(page)).find((t) => t.id === k);
    await page.locator("#labDetail h3").click(); // the page has the focus, no field
    await page.keyboard.press("2");
    await expect.poll(async () => (await saved()).grade).toBe("A");
    await page.keyboard.press("1");
    await expect.poll(async () => (await saved()).grade).toBe("A+");
    await page.keyboard.press("j");
    await page.waitForFunction((x) => ChartView.lab && ChartView.lab.t.id === x, idOf(2));
    await page.keyboard.press("3");
    await expect.poll(async () => (await saved(idOf(2))).grade).toBe("Skip");
    await page.keyboard.press("k");
    await page.waitForFunction((x) => ChartView.lab && ChartView.lab.t.id === x, id);
    await ready(page);
    // Space plays and pauses; e goes back to the entry
    const at = await page.evaluate(() => ChartView.chart.replay.state().moment);
    await page.keyboard.press("Space");
    await page.waitForFunction((m) => ChartView.chart.replay.state().moment > m, at);
    await page.keyboard.press("Space");
    expect(await page.evaluate(() => ChartView.chart.replay.state().playing)).toBe(false);
    await page.keyboard.press("e");
    await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, at);
    // n: the name (and the page stays on Review: n was the Journal's Add trade); typing there grades nothing
    await page.keyboard.press("n");
    await expect(page.locator("#labName")).toBeFocused();
    await expect(page.locator("#labTab")).toBeVisible();
    await page.keyboard.type("3 taps of the 1H low");
    await expect.poll(async () => (await saved()).name).toBe("3 taps of the 1H low");
    expect((await saved()).grade).toBe("A+");
    await page.keyboard.press("Escape"); // out of the field
    await expect(page.locator("#labName")).not.toBeFocused();
    await page.keyboard.press("w");
    await expect(page.locator("#labWhy")).toBeFocused();
    await page.keyboard.press("Escape");
    await page.keyboard.press("m");
    await talk(page);
    await expect(page.locator("#labAsk")).toBeFocused();
    // the list of shortcuts names them
    await page.keyboard.press("Escape");
    await page.keyboard.press("?");
    await expect(page.locator("#shortcutsDialog")).toContainText("Grade A+, A or Skip");
  });

  test("Measure: a ruler between two points reads the move in price, percent, candles, time and R of the trade", async ({ page, app }) => {
    // 2026-10-05: "advanced drawing and tooling": how deep was the sweep, how far the leg, in R of this trade
    seed(app, 1);
    await openLab(page);
    await page.locator('#dtBar [data-tool="measure"]').click();
    const pts = await page.evaluate(() => { const c = ChartView.chart, b = c.bars, r = document.getElementById("cvChart").getBoundingClientRect(), a = b[b.length - 20], z = b[b.length - 8];
      return { a: { x: r.left + c.xOf(a.time), y: r.top + c.series.priceToCoordinate(a.low), t: a.time, p: a.low }, z: { x: r.left + c.xOf(z.time), y: r.top + c.series.priceToCoordinate(z.high), t: z.time, p: z.high } }; });
    await page.mouse.click(pts.a.x, pts.a.y);
    await page.mouse.click(pts.z.x, pts.z.y);
    const got = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.tool === "measure"); return d && Object.assign({ points: d.points.length }, ChartView.tools.measureOf(d)); });
    expect(got.points).toBe(2);
    expect(got.bars).toBe(12);
    expect(got.mins).toBe(12 * 15);
    expect(got.price).toBeGreaterThan(0);
    expect(got.R).toBeCloseTo(got.price / 0.0013, 1); // the setup risks 0.0968 - 0.0955
    expect(got.lines[0]).toMatch(/^\+0\.\d+ \(\+\d+\.\d\d%\)$/);
    expect(got.lines[1]).toBe("12 candles, 3 h");
    expect(got.lines[2]).toMatch(/^\d+\.\d\dR of the trade's risk$/);
    // it is kept with the trade, as a drawing of it (not a lesson)
    await expect.poll(async () => (await trades(page))[0].drawings.map((d) => d.tool)).toEqual(["measure"]);
    await expect(page.locator("#labLessons li")).toHaveCount(0);
  });

  test("the name and the why grow with what is written, Claude's suggestions can be dismissed, a name in use is one click away", async ({ page, app }) => {
    // 2026-10-05: "Name and why setups inputs should be bigger inputs that adjust their height to the content so it's fully
    // visible. also the claude suggestions should be dismissable so i don't have them forever there"
    seed(app, 2);
    await finished(page, idOf(2)); // D100: the talk first
    await finished(page, idOf(1)); // D100: the talk first; this test starts after it
    await page.setViewportSize({ width: 1600, height: 900 });
    await openLab(page);
    const id = idOf(1), saved = async (k = id) => (await trades(page)).find((t) => t.id === k);
    await page.locator('[data-grade="A"]').click();
    const size = (sel) => page.locator(sel).evaluate((el) => ({ tag: el.tagName, h: Math.round(el.getBoundingClientRect().height), whole: el.scrollHeight <= el.clientHeight + 1, lines: el.value.split("\n").length }));
    await expect.poll(() => size("#labName")).toEqual({ tag: "TEXTAREA", h: 32, whole: true, lines: 1 }); // one line while it is short (once the grade showed it)
    const long = "London previous 4H high rejection, then a 5m change of character through the 15m support, short into the Asia range";
    await page.locator("#labName").fill(long);
    const name = await size("#labName");
    expect(name.h).toBeGreaterThan(50); // it grew to hold the words
    expect(name.whole).toBe(true); // all of them visible, nothing scrolled away
    await page.locator("#labName").press("Enter"); // Enter leaves the field: a name is one line of words
    await expect(page.locator("#labName")).not.toBeFocused();
    await expect.poll(async () => (await saved()).name).toBe(long);
    await page.locator("#labWhy").fill("The 4H high held to the tick, the 5m turned with a full body candle, the stop sits just above the wick and the target is the first level below");
    const why = await size("#labWhy");
    expect([why.tag, why.h > 50, why.whole, why.lines]).toEqual(["TEXTAREA", true, true, 1]);
    await page.reload(); await ready(page);
    await expect.poll(async () => { const x = await size("#labName"); return [x.whole, x.h]; }).toEqual([true, name.h]); // and after a reload, once it grew
    // Claude's suggestions: there until one is used or they are dismissed
    await page.getByRole("button", { name: "Suggest names" }).click();
    await expect(page.locator("[data-use-name]")).toHaveCount(3);
    await page.getByRole("button", { name: "Dismiss the suggested names" }).click(); await page.locator("#labConfirmYes").click();
    await expect(page.locator("[data-use-name]")).toHaveCount(0);
    expect((await saved()).name).toBe(long); // nothing changed
    await page.getByRole("button", { name: "Suggest a why" }).click();
    await expect(page.locator("[data-use-why]")).toHaveCount(3);
    await page.getByRole("button", { name: "Dismiss the suggested whys" }).click(); await page.locator("#labConfirmYes").click();
    await expect(page.locator("[data-use-why]")).toHaveCount(0);
    // on another trade: a name already in use is offered while typing, one click uses it
    await page.locator("#labItems button[data-trade]").nth(1).click();
    await page.waitForFunction((x) => ChartView.lab && ChartView.lab.t.id === x, idOf(2));
    await page.locator("#labName").click();
    await page.locator("#labName").pressSequentially("london prev");
    await page.locator("#labNameMatches [data-use-name]").first().click();
    await expect.poll(async () => (await saved(idOf(2))).name).toBe(long);
  });

  test("a trade opens at the same zoom wherever the trader came from, and a timeframe switch keeps the zoom they chose", async ({ page, app }) => {
    // 2026-10-05: "changing page tabs make the chart look weird": a trade opened with the candle width left over from the chart
    // shown before (the Chart tab's, wider), so the same trade looked different after every change of tab
    seed(app, 2);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await openLab(page);
    const spacing = () => page.evaluate(() => { const c = ChartView.chart, b = c.bars; return Math.round((c.xOf(b[b.length - 1].time) - c.xOf(b[b.length - 11].time)) * 10) / 100; });
    const settled = async () => { await ready(page); await page.waitForTimeout(250); return spacing(); };
    const first = await settled();
    expect(Math.abs(first - 6)).toBeLessThan(0.3); // the chart's own candle width
    // the entry in the middle of the chart, clear of the Nexus table in the corner (2026-10-05: "the table hides the position
    // ... positioning the position in the middle by default for the review charts")
    const entryAt = () => page.evaluate(() => { const c = ChartView.chart, host = document.getElementById("cvChart"), table = document.querySelector(".nx-table").getBoundingClientRect(), x = c.xOf(ChartView.lab.t.entryTime); return { off: Math.round(Math.abs(x - (host.clientWidth - 60) / 2)), clear: host.getBoundingClientRect().left + x + 12 * 6 < table.left }; });
    expect((await entryAt()).off).toBeLessThan(30);
    await expect.poll(async () => (await entryAt()).clear).toBe(true); // and its 12 candles of position end before the table (which is painted a moment after the candles)
    await page.locator("#railChart").click();
    await page.waitForFunction(() => !ChartView.lab && ChartView.chart.state.ready === "ALGO|5m");
    await page.waitForTimeout(250);
    await goReviews(page);
    expect(Math.abs((await settled()) - first)).toBeLessThan(0.2);
    await page.locator("#labItems button[data-trade]").nth(1).click(); // another trade: the same zoom again
    await page.waitForFunction((id) => ChartView.lab && ChartView.lab.t.id === id, idOf(2));
    expect(Math.abs((await settled()) - first)).toBeLessThan(0.2);
    // a chart opens as if Reset chart view had been clicked (2026-10-05): the price scale the trader dragged on one trade is
    // not carried to the next, which fits its own candles again
    const axis = await page.evaluate(() => { const r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.right - 25, y: r.top + 200 }; });
    await page.mouse.move(axis.x, axis.y); await page.mouse.down(); await page.mouse.move(axis.x, axis.y + 90, { steps: 5 }); await page.mouse.up();
    expect(await page.evaluate(() => ChartView.chart.priceAuto())).toBe(false);
    await page.locator("#labItems button[data-trade]").nth(0).click();
    await page.waitForFunction((id) => ChartView.lab && ChartView.lab.t.id === id, idOf(1));
    expect(await settled()).toBeLessThan(first + 0.2);
    expect(await page.evaluate(() => ChartView.chart.priceAuto())).toBe(true);
    expect((await entryAt()).off).toBeLessThan(30);
    // the pointer over the chart is the crosshair TradingView uses; the scales keep their own
    const cursorAt = async (x, y) => { await page.mouse.move(x, y); return page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [x, y]); };
    const cursors = { price: await cursorAt(axis.x, axis.y), pane: await cursorAt(axis.x - 500, axis.y + 120) };
    expect(cursors.pane).toBe("crosshair"); // TradingView's own
    expect(cursors.price).toBe("ns-resize");
    // the trader zooms in, then looks at another timeframe: the zoom stays theirs
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3);
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -240);
    await page.waitForTimeout(250);
    const zoomed = await spacing();
    expect(zoomed).toBeGreaterThan(first * 1.3);
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.tf === "5m" && ChartView.chart.state.ready && ChartView.chart.replay.on);
    await page.waitForTimeout(250);
    expect(Math.abs((await spacing()) - zoomed)).toBeLessThan(zoomed * 0.15);
    expect((await entryAt()).off).toBeLessThan(30); // still in the middle on the other timeframe
  });

  test("a change of tab never shows one chart dressed as the other, and the review is where the trader left it", async ({ page, app }) => {
    // 2026-10-05: "changing tabs from chart to review is making the charts look weird the first second": for about 300 ms the
    // Chart tab's candles stood in the review with the trade's lines and name on them (the price scale stretched to fit both)
    seed(app, 2);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await openLab(page);
    // every frame from the click on: the chart is covered, or it is wholly the chart of the tab shown
    const watch = (want) => page.evaluate((want) => { window.__bad = []; window.__seen = 0; const t0 = performance.now(); const tick = () => {
      const c = ChartView.chart, lab = !!ChartView.lab, covered = !!document.querySelector("#cvChart .cv-cover, #cvChart .cv-freeze");
      const whole = want === "lab" ? lab && c.state.ready === `ALGO|${c.tf}` && c.replay.on : !lab && c.state.ready === "ALGO|5m" && !c.replay.on;
      if (document.documentElement.dataset.tab === want) { window.__seen++; if (!covered && !whole) window.__bad.push(Math.round(performance.now() - t0)); }
      if (performance.now() - t0 < 1500) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }, want);
    const result = async () => { await page.waitForTimeout(1600); return page.evaluate(() => ({ bad: window.__bad, seen: window.__seen > 10 })); };
    await watch("chart"); await page.locator("#railChart").click();
    expect(await result()).toEqual({ bad: [], seen: true });
    await watch("lab"); await goReviews(page);
    expect(await result()).toEqual({ bad: [], seen: true });
    // the trader looks at 5m, three candles on, then visits the Chart tab: back in Review, the same timeframe and moment
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.tf === "5m" && ChartView.chart.state.ready && ChartView.chart.replay.on);
    await page.evaluate(() => ChartView.chart.replay.step(3));
    const left = await page.evaluate(() => ({ tf: ChartView.chart.tf, moment: ChartView.chart.replay.state().moment }));
    expect(left.moment).toBe(AT - 900000 + 3 * 300000);
    await page.locator("#railChart").click();
    await page.waitForFunction(() => !ChartView.lab && ChartView.chart.state.ready === "ALGO|5m");
    await watch("lab"); await goReviews(page);
    expect(await result()).toEqual({ bad: [], seen: true });
    expect(await page.evaluate(() => ({ tf: ChartView.chart.tf, moment: ChartView.chart.replay.state().moment }))).toEqual(left);
    // another trade opens at its own entry and timeframe, as always; and from one setup to the next the chart is never the
    // old candles with the new trade's lines ("changing from setups to setups makes the chart looks weird in the review")
    await watch("lab");
    await page.locator("#labItems button[data-trade]").nth(1).click();
    expect(await result()).toEqual({ bad: [], seen: true });
    await page.waitForFunction((id) => ChartView.lab && ChartView.lab.t.id === id && ChartView.chart.state.ready && ChartView.chart.replay.on, idOf(2));
    expect(await page.evaluate(() => ({ tf: ChartView.chart.tf, moment: ChartView.chart.replay.state().moment }))).toEqual({ tf: "15m", moment: AT - 2 * 900000 });
  });

  test("the Nexus table's timeframes have the columns' font size and colour, on the Review as on the Chart", async ({ page, app }) => {
    // the trader, 2026-10-11: "make the nexus table timeframes use the same font size as the columns and the same color"
    seed(app, 1);
    await finished(page, idOf(1));
    await openLab(page, "/" + encodeURIComponent(idOf(1)));
    await expect(page.locator("#cvTable td.tf").first()).toBeVisible({ timeout: 15000 });
    const look = () => page.evaluate(() => { const st = (el) => { const s = getComputedStyle(el); return [s.fontSize, s.color, s.fontWeight]; }; return { th: st(document.querySelector("#cvTable th")), tf: [...document.querySelectorAll("#cvTable td.tf")].map(st) }; });
    const r = await look();
    for (const x of r.tf) expect(x).toEqual(r.th);
  });

  test("the top bar is the same on every tab, and the Chart tab fills the window like Review", async ({ page, app }) => {
    // 2026-10-05: "changing page tabs make the chart look weird ... no weird layouts": the top bar was 52px and full width on
    // Review, 64px and centred on the others; the Chart tab kept its chart in a narrow column on a page that scrolled
    seed(app, 1);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await openLab(page);
    const bar = () => page.evaluate(() => ["brand", "top-right"].map((c) => { const r = document.querySelector(".topbar ." + c).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right)]; }).concat([Math.round(document.querySelector(".topbar").getBoundingClientRect().height)]));
    const review = await bar();
    const frame = await page.evaluate(() => { const r = document.querySelector(".lab").getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom) }; });
    await page.locator("#railChart").click();
    await page.waitForFunction(() => !ChartView.lab && ChartView.chart.state.ready === "ALGO|5m");
    expect(await bar()).toEqual(review);
    // D149: under the chart the bottom bar of ranges and the clock, then the card's border
    const chart = await page.evaluate(() => { const r = document.querySelector(".cv-wrap").getBoundingClientRect(), f = document.querySelector(".cv-foot").getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(f.bottom) }; });
    // the same frame as Review's, edge to edge and down to the bottom: the chart and, on its right, the watchlist (D91)
    const side = await page.evaluate(() => { const r = document.querySelector("#cvSide").getBoundingClientRect(); return { right: Math.round(r.right), bottom: Math.round(r.bottom) }; });
    // since D95 the Chart tab is a card like Review's (9.69): card for card, the same edges; inside it the chart and the
    // watchlist fill it to its border (an early rule left a 12px empty strip under the time axis, inside the border)
    const card = await page.evaluate(() => { const r = document.querySelector("#chartTab").getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom) }; });
    expect(card).toEqual(frame);
    expect(Math.abs(chart.left - card.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(chart.bottom - card.bottom)).toBeLessThanOrEqual(1);
    const rail = await page.evaluate(() => { const r = document.querySelector("#cvRail").getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom) }; });
    expect(Math.abs(side.right - rail.left)).toBeLessThanOrEqual(1); // D149: the panel rail on the far right
    expect(Math.abs(rail.right - card.right)).toBeLessThanOrEqual(1);
    expect(Math.abs(side.bottom - card.bottom)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)).toBe(false);
    await page.locator("#railToday").click();
    expect(await bar()).toEqual(review);
  });

  test("one layout: the top bar lines up with the content, every control has one height, name and why are matching rows", async ({ page, app }) => {
    // 2026-10-05: "i want a better layout, the content of the sidebar, the way inputs should match and buttons, and toolbar is
    // adjusted with the content of the page and have better name than playbook"
    seed(app, 2);
    await finished(page, idOf(1)); // D100: the talk first; this test starts after it
    await page.setViewportSize({ width: 1600, height: 900 });
    await openLab(page);
    await expect(page.locator("#labTab")).toBeVisible();
    await page.locator('[data-grade="A"]').click();
    await expect(page.locator("#labWhy")).toBeVisible();
    const box = (sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), r: Math.round(r.right), h: Math.round(r.height), w: Math.round(r.width) }; });
    // the top bar: the brand over the sidebar's content, the right end over the chart's right edge
    const brand = await box(".topbar .brand"), search = await box("#labSearch"), right = await box(".topbar .top-right"), lab = await box(".lab");
    const railR = await box("#rail");
    const railIcon = await box("#railToday svg"); // 2026-11-08: the rail shows its names beside the icons, the logo sits over the icons
    expect(Math.abs(brand.x + 12 - (railIcon.x + railIcon.w / 2))).toBeLessThanOrEqual(1); // D154: the 24px logo over the rail's icons
    expect(search.x).toBeGreaterThan(railR.r); // the sidebar's content right of the rail
    expect(Math.abs(right.r - lab.r)).toBeLessThanOrEqual(12);
    // one height for every control of the sidebar and the panel
    const heights = {};
    for (const sel of ["#labSearch", "#labNewBtn", ".lab-state-seg", "#labName", "#labWhy", ".lab-verdict", "#labPrev", "#labNext", "#labSubmit"]) heights[sel] = (await box(sel)).h;
    expect([...new Set(Object.values(heights))], JSON.stringify(heights)).toEqual([32]);
    await page.locator(".lab-more summary").click();
    expect((await box("#labGrade")).h).toBe(32);
    // no word of a switch or a dropdown is cut off
    const cut = await page.evaluate(() => [...document.querySelectorAll(".lab-seg button")].filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent));
    expect(cut).toEqual([]);
    // no text of the sidebar or the panel is cut off, a long name and a long why included (2026-10-05: "don't like text
    // truncating like that Sun, 4 Oct 2026, 09:35, London, your trade etc.")
    await page.locator("#labName").fill("London previous 4H high sweep short after the Asia range");
    await page.locator("#labName").blur();
    await expect(page.locator("#labItems button[aria-current='true'] .nm")).toContainText("Asia range");
    const clipped = await page.evaluate(() => [...document.querySelectorAll(".lab-side *, .lab-panel *")].filter((el) => !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.classList.contains("sr") && el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible").map((el) => `${el.className}: ${el.textContent.trim().slice(0, 50)}`));
    expect(clipped).toEqual([]);
    await talk(page);
    await expect(page.locator(".lab-compose")).not.toContainText("Ctrl+Enter"); // "i don't need Ctrl+Enter"
    await page.keyboard.press("Escape");
    await expect(page.locator("#labTalk")).toBeHidden(); //
    // name and why: the same row, label, input, button, edges in line
    const name = await box("#labName"), why = await box("#labWhy"), sn = await box("#labSuggest"), sw = await box("#labSuggestWhy");
    expect([name.x, name.r]).toEqual([why.x, why.r]);
    // the full width of its section (the trader's edit of 2026-10-10: the sections sit inside the panel's padding, no longer
    // bleeding to its edges): a paragraph is not a narrow column
    const detail = await page.locator('[data-part="verdict"]').evaluate((el) => { const r = el.getBoundingClientRect(), c = getComputedStyle(el); return { x: Math.round(r.left + parseFloat(c.paddingLeft)), w: Math.round(el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight)) }; });
    expect([name.x, name.w]).toEqual([detail.x, detail.w]);
    expect([sn.x, sn.r]).toEqual([sw.x, sw.r]);
  });

  test("the page never scrolls as a whole, at the trader's zoom too", async ({ page, app }) => {
    const long = "The 15m drew a CHoCH and most of the bias agreed, but the 1H and 4H had just made a low. ".repeat(6);
    seed(app, 30, { [setup(1).id]: { decision: "skip", notes: long, dialog: [1, 2, 3, 4].map((k) => ({ from: k % 2 ? "trader" : "claude", text: long, at: k })) } });
    for (const [w, h] of [[1600, 745], [1280, 650]]) {
      await page.setViewportSize({ width: w, height: h });
      await openLab(page, "/" + encodeURIComponent(idOf(1)));
      await talk(page);
      await expect(page.locator(".lab-msg").first()).toBeVisible();
      const m = await page.evaluate(() => ({ doc: document.scrollingElement.scrollHeight, inner: innerHeight, wide: document.scrollingElement.scrollWidth > innerWidth }));
      expect(m.doc, `${w}x${h}`).toBeLessThanOrEqual(m.inner);
      expect(m.wide).toBe(false);
    }
  });
});

test("the Review row: To review splits into To draw (not locked) and Ready (locked) on the Lock row, Submitted and All", async ({ page, app }) => {
  // 2026-11-07, the trader: "to review shows new 2 tabs below it to filter the locked and not locked yet ... all shows all".
  // A trade with no position at all, one drawn and loose, one locked, one submitted.
  const at = AT - 8 * 3600000, base = { source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null, ready: true };
  const list = [
    { ...base, id: "mine|bare", entryTime: at, side: null, entry: null, stop: null, target: null, positionOff: true },
    { ...base, id: "mine|drawn", entryTime: at - 3600000 },
    { ...base, id: "mine|locked", entryTime: at - 2 * 3600000, locked: true },
    { ...base, id: "mine|sent", entryTime: at - 3 * 3600000, locked: true, submitted: true, submittedAt: at },
  ];
  fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
  fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify(list));
  await openLab(page);
  const shown = () => page.locator("#labItems [data-trade]").evaluateAll((b) => b.map((x) => x.dataset.trade).sort());
  await expect(page.locator("#labLockRow")).toBeHidden(); // the Lock row belongs to To review
  await page.locator('.lab-state-seg [data-state="todo"]').click();
  await expect(page.locator("#labLockRow")).toBeVisible();
  await expect(page.locator('.lab-lock-seg [data-lock="open"]')).toHaveAttribute("aria-pressed", "true"); // To draw first: that is where the work waits
  await expect.poll(shown).toEqual(["mine|bare", "mine|drawn"]);
  await expect(page.locator("#labCount")).toContainText("2 of 4 trades");
  await page.locator('.lab-lock-seg [data-lock="locked"]').click();
  await expect.poll(shown).toEqual(["mine|locked"]);
  await page.locator('.lab-lock-seg [data-lock=""]').click();
  await expect.poll(shown).toEqual(["mine|bare", "mine|drawn", "mine|locked"]);
  await page.locator('.lab-state-seg [data-state="done"]').click();
  await expect(page.locator("#labLockRow")).toBeHidden();
  await expect.poll(shown).toEqual(["mine|sent"]);
  await page.locator('.lab-state-seg [data-state=""]').click();
  await expect.poll(shown).toEqual(["mine|bare", "mine|drawn", "mine|locked", "mine|sent"]);
  await expect(page.locator("#labCount")).toContainText("4 trades");
});

// Round 6 (2026-11-09): the Reviews dialogs on a phone. System fixes had the dialog's padding around its own 20px edges (36px in
// all) and a 32px search box, the talk's buttons were 24 to 36px tall.
test("a phone: the talk with Claude, a version and System fixes fill the screen's width, every button 44px", async ({ page, app }) => {
  seed(app, 2);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openLab(page, "/" + encodeURIComponent(idOf(1)));
  await talk(page);
  await page.locator("#labAsk").fill("London took the Asia low and closed back above it, flag it"); await page.locator("#labSend").click();
  await expect(page.locator(".lab-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
  await page.locator("#labAsk").fill("that is all"); await page.locator("#labSend").click();
  await page.locator("#labWrap").click({ timeout: 15000 });
  await expect(page.locator("#labToScript")).toBeVisible({ timeout: 30000 });
  await page.keyboard.press("Escape");
  await expect(page.locator("#labHint")).toContainText("Claude filled the review", { timeout: 30000 });
  await page.locator("#labSubmit").click();
  await expect(page.locator(".lab-ver")).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await openLab(page, "/" + encodeURIComponent(idOf(1)));
  const fit = (sel) => page.evaluate((s) => {
    const d = document.querySelector(s), r = d.getBoundingClientRect(), vw = document.documentElement.clientWidth;
    const small = [...d.querySelectorAll("button, a[href], select, input:not([type=checkbox]), textarea")].filter((e) => e.getClientRects().length && !e.closest("[hidden], details:not([open]) > :not(summary)")).filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.id || e.className || e.textContent.trim().slice(0, 20));
    return { left: Math.round(r.left), right: Math.round(vw - r.right), sideways: d.scrollWidth > d.clientWidth, small };
  }, sel);
  await talk(page);
  expect(await fit("#labTalk")).toEqual({ left: 0, right: 0, sideways: false, small: [] });
  await page.keyboard.press("Escape");
  await page.locator(".lab-ver").first().click();
  await expect(page.locator("#labVersion")).toBeVisible();
  expect(await fit("#labVersion")).toEqual({ left: 0, right: 0, sideways: false, small: [] });
  await page.locator("#labVersionClose").click();
  await page.evaluate(() => document.getElementById("labFlagsLink").click());
  await expect(page.locator("#labFlags")).toBeVisible();
  expect(await fit("#labFlags")).toEqual({ left: 0, right: 0, sideways: false, small: [] });
  // the head's words start at the phone's 16px edge, as in every other sheet
  expect(await page.locator("#labFlagsTitle").evaluate((h) => Math.round(h.getBoundingClientRect().left))).toBe(16);
  await page.locator("#labFlagsClose").click();
});
