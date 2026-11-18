// Reviews: the review as a conversation with Claude. The talk's window, its messages and offers, grades, quick answers,
// a name and a why, what Claude draws, Stop, and the dialogs on a phone.
const { test, expect } = require("./fixtures");
const { AT, setup, seed, idOf, ready, trades, propose, talk, finished, openReviews } = require("./reviews-helpers");
const fs = require("fs");
const path = require("path");

test.use({ serverEnv: { NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

test.describe("Reviews", () => {
  test("the review: grade (click again to clear), quick answers, a name, the conversation with Claude, edit, delete and undo, submit", async ({ page, app }) => {
    seed(app);
    await openReviews(page);
    const id = idOf(1), saved = async () => (await trades(page)).find((t) => t.id === id);
    await expect(page.locator("#reviewSubmit")).toBeDisabled(); // a grade first
    await expect(page.locator('[data-part="verdict"]')).toBeHidden(); // the talk first
    // the first message is the why; Claude answers with the chart and the entry read
    await talk(page);
    await page.locator("#reviewAsk").fill("OLD WORDS the sweep took the Asia low");
    await page.getByRole("button", { name: "Send to Claude" }).click();
    await expect(page.locator("#reviewConv")).toContainText("model claude-opus-5-5, effort high", { timeout: 20000 });
    await expect(page.locator("#reviewConv")).toContainText("first answer");
    await expect(page.locator("#reviewConv")).toContainText("chart seen");
    // edit the first message: Claude reads the conversation as it is now
    await page.locator(".review-msg.trader").first().hover();
    await page.locator(".review-msg.trader").first().getByRole("button", { name: "Edit" }).click();
    await page.locator("#reviewEditBox").fill("the sweep took the Asia low");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.locator(".review-msg.trader").first()).toContainText("edited");
    await page.locator("#reviewAsk").fill("and the 1H?");
    await page.locator("#reviewAsk").press("Control+Enter");
    await expect(page.locator(".review-msg.claude").last()).toContainText("a follow-up", { timeout: 20000 });
    await expect(page.locator(".review-msg.claude").last()).toContainText("old words gone");
    // delete a message, then undo
    const n = (await saved()).dialog.length;
    await page.locator(".review-msg.claude").first().hover();
    await page.locator(".review-msg.claude").first().getByRole("button", { name: "Delete" }).click(); await page.locator("#reviewConfirmYes").click();
    await expect.poll(async () => (await saved()).dialog.length).toBe(n - 1);
    await page.locator("#reviewUndoMsg").click();
    await expect.poll(async () => (await saved()).dialog.length).toBe(n);
    // the talk finished: the verdict shows; the grade, the quick answers and the name
    await page.locator("#reviewFinish").click();
    await expect(page.locator(".review-done")).toBeVisible({ timeout: 15000 });
    // the talk finished, Claude fills the review by itself: the grade, its why, the name and the quick answers
    await expect(page.locator("#reviewHint")).toContainText("Claude filled the review", { timeout: 30000 });
    let filledIn = await saved();
    expect([filledIn.grade, filledIn.name, filledIn.tags.includes("Real liquidity taken")]).toEqual(["A", "London Asia low sweep", true]);
    // the trader checks and sets it as they see it: here from a clean verdict
    await page.evaluate((id) => fetch("/api/reviews/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, changes: { tags: [], grade: null, gradeWhy: "", name: "", filledAt: null } }) }), filledIn.id); // as if never filled: the trader picks
    await openReviews(page, "/" + encodeURIComponent(filledIn.id));
    await expect(page.locator('[data-part="verdict"]')).toBeVisible();
    await expect(page.locator(".review-chips .sugg", { hasText: "clean sweep" })).toBeVisible(); // Claude's quick answers from the talk, to pick
    await page.locator('[data-grade="A+"]').click();
    await expect(page.locator('[data-grade="A+"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator('[data-grade="A+"]').click();
    await expect(page.locator('[data-grade="A+"]')).toHaveAttribute("aria-pressed", "false");
    await page.locator('[data-grade="A"]').click();
    await propose(page);
    await page.locator("summary.review-quick-h").click(); // this setup won: what to do better is folded away
    await page.getByRole("button", { name: "Sweep too small" }).click();
    await page.locator("#reviewName").fill("Asia low sweep");
    await expect.poll(async () => (await saved()).name).toBe("Asia low sweep");
    // submit; a change after it makes it a draft again
    await page.keyboard.press("Escape"); // the talk's window closes
    await page.locator("#reviewSubmit").click();
    await expect(page.locator("#reviewSubmit")).toBeDisabled();
    const t = await saved();
    expect([t.submitted, t.grade, t.tags]).toEqual([true, "A", ["Sweep too small"]]);
    expect(t.entryChart && t.entryChart.nexusTable).toBeTruthy(); // the chart at the entry, kept with the trade
    await page.getByRole("button", { name: "Not real liquidity" }).click();
    await expect(page.locator("#reviewSubmit")).toBeEnabled();
    await expect(page.locator("#reviewCount")).toContainText("0 submitted");
  });

  test("Claude answers in a few words with things to click: show, go to, try, use, remember, a one-click reply, the rules checked", async ({ page, app }) => {
    // 2026-10-05, the trader on Claude's review of the SOL sell: "it couldn't really see the chart ... less text, more tools,
    // drawing, faster call to action, interactivity ... i'm trying to teach it so we can come up with a common ground"
    seed(app, 1);
    await finished(page, idOf(1)); // the talk first; this test starts after it
    await openReviews(page);
    const id = idOf(1), saved = async () => (await trades(page)).find((t) => t.id === id);
    await page.locator('[data-grade="A"]').click();
    await page.locator("#reviewName").fill("Asia low sweep"); await page.locator("#reviewName").blur();
    await talk(page);
    await page.locator("#reviewAsk").fill("the sweep took the Asia low");
    await page.locator("#reviewSend").click();
    const claude = page.locator(".review-msg.claude").last();
    await expect(claude).toContainText("picture seen", { timeout: 15000 }); // the chart went with the message as a picture
    await expect(claude.locator(".txt")).not.toContainText("DO:");
    await expect(claude.locator(".txt")).not.toContainText("CHECK:");
    await expect(claude.locator(".txt")).not.toContainText("REPLY:");
    // the setup's rules, checked on this trade
    await expect(page.locator(".review-checks li")).toHaveText(["KeptEntry after the turn", "BrokenStop beyond the sweep"]);
    // show: the level is marked on the chart, in Claude's colour, and kept with the trade
    await claude.getByRole("button", { name: "Show the level, the entry" }).click();
    await expect.poll(async () => (await saved()).drawings.filter((d) => d.by === "claude").map((d) => [d.tool, d.style.text, d.points[0].p])).toEqual([["horzray", "the entry", 0.0968]]);
    // go to: the replay moves to that moment
    await claude.getByRole("button", { name: /^Go to 05:00/ }).click();
    await page.waitForFunction(() => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date(ChartView.chart.replay.state().moment)) === "05:00");
    // try: that position beside the setup's own, as a lesson, with how it did
    await claude.getByRole("button", { name: "Try this position, a wider stop" }).click();
    await expect(page.locator("#reviewLessons li")).toHaveCount(1);
    await expect(page.locator("#reviewLessons li")).toContainText("stop 0.0950");
    // use as the why
    await claude.getByRole("button", { name: "Use as the why" }).click();
    await expect.poll(async () => (await saved()).gradeWhy).toBe("The sweep took the low and the 15m turned");
    // remember: kept for every trade, listed, and it can be taken out again
    await claude.getByRole("button", { name: "Remember this" }).click();
    await expect(claude.getByRole("button", { name: "Remembered" })).toBeDisabled();
    await page.locator(".review-ground summary").click();
    await expect(page.locator(".review-ground li .txt")).toHaveText(["A tap of a session low to the tick counts as a sweep"]);
    expect(await page.evaluate(() => fetch("/api/reviews/ground").then((r) => r.json()).then((d) => d.ground.length))).toBe(1);
    await page.locator(".review-ground li").getByRole("button", { name: "Remove" }).click(); await page.locator("#reviewConfirmYes").click();
    await expect(page.locator(".review-ground li")).toHaveCount(0);
    // a reply in one click: Claude's question answered without typing
    await claude.getByRole("button", { name: "A tap is enough" }).click();
    await expect.poll(async () => (await saved()).dialog.map((m) => m.from)).toEqual(["trader", "claude", "trader", "claude", "trader", "claude"]); // the seeded talk first
    expect((await saved()).dialog[4].text).toBe("A tap is enough");
    await expect(page.locator(".review-msg.claude").first().locator(".review-replies")).toHaveCount(0); // only the newest answer offers replies
  });

  test("Help me phrase it works on the message, and keeping or using it is the trader's choice", async ({ page, app }) => {
    seed(app);
    await openReviews(page);
    await talk(page);
    await page.locator("#reviewAsk").fill("sweep small no story");
    await page.getByRole("button", { name: "Phrase it with Claude" }).click();
    await expect(page.locator(".review-sugg")).toContainText("Phrased: sweep small no story", { timeout: 20000 });
    await page.getByRole("button", { name: "Keep mine" }).click();
    await expect(page.locator("#reviewAsk")).toHaveValue("sweep small no story");
    await page.getByRole("button", { name: "Phrase it with Claude" }).click();
    await page.getByRole("button", { name: "Use this" }).click({ timeout: 20000 });
    await expect(page.locator("#reviewAsk")).toHaveValue(/^Phrased: /);
    // the box grows with its text
    const h0 = await page.locator("#reviewAsk").evaluate((e) => e.offsetHeight);
    await page.locator("#reviewAsk").fill("1\n2\n3\n4\n5\n6\n7");
    const h1 = await page.locator("#reviewAsk").evaluate((e) => ({ h: e.offsetHeight, fits: e.scrollHeight <= e.clientHeight + 1 }));
    expect(h1.h).toBeGreaterThan(h0);
    expect(h1.fits).toBe(true);
  });

  test("the review follows what is there now: lock, talk, delete both messages, unlock, move, Go again, talk; start the talk over; clean the review", async ({ page, app }) => {
    // 2026-10-11: "i deleted claude's message and mine and i changed the position place and then locked it again. it
    // seems like the system and claude are not smart to random changes like i did ... also i want the option to wipe the
    // entire conversation with one click ... or clean the review of a trade fully, unlike delete, keep the trade"
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null, ready: true };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([mine]));
    await openReviews(page);
    const saved = async () => (await trades(page))[0];
    const post = (url, body) => page.evaluate(([u, b]) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [url, body]);
    await page.locator("#reviewLock").click();
    await expect.poll(async () => (await saved()).locked).toBe(true);
    // the talk, then both messages deleted
    await talk(page);
    await page.locator("#reviewAsk").fill("the sweep took the Asia low, flag it"); await page.locator("#reviewSend").click();
    await expect(page.locator(".review-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
    await expect(page.locator("#reviewTalkRestart")).toBeVisible();
    for (let k = 2; k > 0; k--) { await page.locator(".review-msg").first().hover(); await page.locator(".review-msg").first().getByRole("button", { name: "Delete" }).click(); await page.locator("#reviewConfirmYes").click(); await expect.poll(async () => (await saved()).dialog.length).toBe(k - 1); }
    await expect(page.locator("#reviewTalkRestart")).toBeHidden(); // nothing left to start over
    await page.keyboard.press("Escape");
    // unlocked and moved: Go again, no lock until then; the page says so after a reload too (the server holds it)
    await page.locator("#reviewUnlock").click();
    await expect.poll(async () => (await saved()).locked).toBe(false);
    await post("/api/reviews/trades/update", { id: mine.id, changes: { entry: 0.0970, stop: 0.0957, target: 0.0992 } });
    await page.reload(); await ready(page);
    await expect(page.locator(".review-go.again")).toBeVisible();
    await expect(page.locator("#reviewLock")).toHaveCount(0);
    expect((await saved()).entryChart).toBeNull();
    await page.locator("#reviewGo").click();
    await expect(page.locator("#reviewLock")).toBeVisible({ timeout: 15000 });
    await expect(page.locator(".review-go")).toHaveCount(0);
    // the talk again: Claude reads that the position moved, and nothing of the deleted messages
    await talk(page);
    await page.locator("#reviewAsk").fill("a new look"); await page.locator("#reviewSend").click();
    await expect(page.locator(".review-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
    await expect(page.locator(".review-msg.claude .txt")).toContainText("moved seen");
    await expect(page.locator(".review-msg.claude .txt")).toContainText("old talk gone");
    // start the talk over: one click, asked first, kept in the history
    await page.locator("#reviewTalkRestart").click();
    await expect(page.locator("#reviewConfirmText")).toContainText("Start the talk over".length ? "The talk and what Claude wrote from it" : "");
    await page.locator("#reviewConfirmYes").click();
    await expect.poll(async () => (await saved()).dialog.length).toBe(0);
    await page.keyboard.press("Escape");
    // clean the review: the trade and its position stay, everything else as if just opened
    await post("/api/reviews/trades/update", { id: mine.id, changes: { name: "London sweep", grade: "A" } });
    await page.reload(); await ready(page);
    // Redo with Claude and Clean stand on the title's line, also in the narrowest panel (1280px)
    await page.setViewportSize({ width: 1280, height: 800 });
    const line = await page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); return [r(".review-id").top, r("#reviewRedo").top, r("#reviewClean").top].map((x) => Math.round(x)); });
    expect(Math.abs(line[1] - line[0])).toBeLessThanOrEqual(6);
    expect(line[2]).toBe(line[1]);
    await page.locator("#reviewClean").click();
    await expect(page.locator("#reviewConfirmText")).toContainText("as if you just opened the trade");
    await page.locator("#reviewConfirmYes").click();
    await expect.poll(async () => { const t = await saved(); return [t.name, t.grade, t.locked, t.ready, t.dialog.length, t.entry]; }).toEqual(["", null, false, false, 0, 0.0970]);
    await expect(page.locator(".review-go")).toBeVisible();
    await expect(page.locator("#reviewClean")).toHaveCount(0); // nothing left to clean
    await expect(page.locator(".review-ver .k").first()).toHaveText("Kept before you cleaned the review");
    expect(errors).toEqual([]);
  });

  test("Stop ends Claude's work at once: the talk keeps the message unanswered", async ({ page, app }) => {
    seed(app, 1);
    await finished(page, idOf(1));
    await openReviews(page, "/" + encodeURIComponent(idOf(1)));
    await talk(page);
    await page.locator("#reviewAsk").fill("wait long, I want to see the stop");
    await page.locator("#reviewSend").click();
    await expect(page.locator("#reviewStop")).toBeVisible();
    const t0 = Date.now();
    await page.locator("#reviewStop").click();
    await expect(page.locator(".review-msg.thinking")).toHaveCount(0, { timeout: 5000 });
    expect(Date.now() - t0).toBeLessThan(5000); // not the 30 seconds the slow answer takes
    await expect(page.locator("#reviewTalkHint")).toContainText("Stopped. Your message is kept");
    await expect(page.locator(".review-msg.trader").last()).toContainText("wait long, I want to see the stop");
    await expect(page.locator("#reviewRetry")).toBeVisible();
    await expect(page.locator(".review-msg.claude:not(.thinking)")).toHaveCount(1); // the one before, nothing new
    await expect(page.locator("#reviewSend")).toBeEnabled();
  });

  test("a message reads line by line: labels in bold on their own line, the question apart, lists, no dash or semicolon; the offers in labelled groups", async ({ page, app }) => {
    // 2026-10-11: "make sure conversation text is formatted correctly for all cases ... obviously the text has to return to line
    // when needed like 'Against it:' ... never have dashes or ; in any of the application text ever"
    seed(app, 1);
    await finished(page, idOf(1));
    const text = "The chart shows: London took the Asia high to the tick, the 5m change of character closed at 09:20, and the entry sits at the 0.5 of the leg. Against it: Daily, 4H and 15m up \u2014 and the 1m internal turned up at 09:25; the stop sits above the PDH. Unlike Sun 4 Oct, the stop sits above the previous day's high. I assume you wanted it beyond that liquidity, right?";
    const msgs = [
      { id: "a", from: "trader", text: "the sweep; then the CHoCH - see\nsecond line" },
      { id: "b", from: "claude", text: "Two things:\n- the sweep\n- the CHoCH" },
      { id: "c", from: "trader", text: "ok" },
      { id: "d", from: "claude", text, replies: ["Yes; above the PDH", "No"], actions: [{ do: "show", label: "London high, the sweep's extreme", price: 0.0972, time: AT - 3600000 }, { do: "goto", label: "The sweep's high", time: AT - 3600000 }, { do: "try", label: "Sun 4 Oct stop and target", stop: 0.0950, target: null }, { do: "remember", text: "A touch to the tick counts; the high is the high" }] },
    ];
    await page.evaluate(([id, dialog]) => fetch("/api/reviews/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, changes: { dialog } }) }).then((r) => r.json()), [idOf(1), msgs]);
    await openReviews(page, "/" + encodeURIComponent(idOf(1)));
    await talk(page);
    const last = page.locator(".review-msg.claude").last();
    await expect(last.locator(".txt > p")).toHaveText([
      "The chart shows: London took the Asia high to the tick, the 5m change of character closed at 09:20, and the entry sits at the 0.5 of the leg.",
      "Against it: Daily, 4H and 15m up, and the 1m internal turned up at 09:25. The stop sits above the PDH.",
      "Unlike Sun 4 Oct, the stop sits above the previous day's high.",
      "I assume you wanted it beyond that liquidity, right?",
    ]);
    await expect(last.locator(".txt > p > b")).toHaveText(["The chart shows:", "Against it:"]);
    await expect(last.locator(".txt > p.q")).toHaveCount(1);
    await expect(page.locator(".review-msg.claude").first().locator(".txt li")).toHaveText(["the sweep", "the CHoCH"]);
    await expect(page.locator(".review-msg.trader").first().locator(".txt")).toHaveText("the sweep. Then the CHoCH, see\nsecond line".replace("\n", ""), { useInnerText: false });
    // the offers: one-click answers, then what can be done on the chart, then what can be kept, each group named
    await expect(last.locator(".review-offer-h")).toHaveText(["Answer in one click", "On the chart", "Keep from this answer"]);
    await expect(last.locator(".review-chart-act .review-act-v")).toHaveText(["Show the level", /^Go to \d\d:\d\d$/, "Try this position"]);
    await expect(last.locator(".review-chart-act .review-act-l")).toHaveText(["London high, the sweep's extreme", "The sweep's high", "Sun 4 Oct stop and target"]);
    // the verb in the page's own type, never another rule's (a ".v" class once set it in the numbers' monospace)
    expect(await last.locator(".review-chart-act .review-act-v").first().evaluate((el) => getComputedStyle(el).fontFamily === getComputedStyle(el.closest(".review-msg")).fontFamily)).toBe(true);
    // a name Claude offers: one click names the setup, the button says so and the window's head shows it (2026-10-11: "use as
    // the name click is not doing anything": it saved, nothing showed it)
    await page.evaluate(([id, dialog]) => fetch("/api/reviews/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, changes: { dialog } }) }).then((r) => r.json()), [idOf(1), msgs.concat([{ id: "e", from: "trader", text: "and?" }, { id: "f", from: "claude", text: "A name for it.", actions: [{ do: "name", text: "London Asia low sweep" }, { do: "why", text: "The sweep and the turn" }] }])]);
    await openReviews(page, "/" + encodeURIComponent(idOf(1)));
    await talk(page);
    await page.getByRole("button", { name: "Use as the name" }).click();
    await expect(page.getByRole("button", { name: "Named" })).toBeDisabled();
    await expect(page.locator("#reviewTalkSub")).toContainText("London Asia low sweep");
    await expect(page.locator("#reviewTalkHint")).toContainText('The setup is named "London Asia low sweep"');
    await page.getByRole("button", { name: "Use as the why" }).click();
    await expect(page.getByRole("button", { name: "Used as the why" })).toBeDisabled();
    // no dash and no semicolon anywhere in the talk window
    expect(await page.locator("#reviewTalk").evaluate((el) => (el.innerText.match(/[\u2012-\u2015;]|\s-\s/g) || []).length)).toBe(0);
    // nothing runs out of the bubble
    expect(await last.evaluate((el) => [...el.querySelectorAll("*")].every((x) => x.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1))).toBe(true);
  });

  test("the talk's bubbles are on one grid: Claude's from the left edge, the trader's to the right edge, buttons never over the text", async ({ page, app }) => {
    // 2026-10-11: "make sure conversation with claude is good looking, test well aligned"
    seed(app, 1);
    await openReviews(page);
    await talk(page);
    await page.locator("#reviewAsk").fill("London took the Asia low and closed back above it, then the 15m turned up and I bought the retrace into the 0.5 of the leg with the stop under the sweep");
    await page.locator("#reviewSend").click();
    await expect(page.locator(".review-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
    const g = await page.evaluate(() => {
      const conv = document.getElementById("reviewConv"), c = conv.getBoundingClientRect(), cs = getComputedStyle(conv);
      const left = c.left + parseFloat(cs.paddingLeft), right = c.left + conv.clientWidth - parseFloat(cs.paddingRight);
      const box = (sel) => document.querySelector(sel).getBoundingClientRect();
      const you = box(".review-msg.trader"), cl = box(".review-msg.claude");
      const m = document.querySelector(".review-msg.claude"); m.classList.add("probe-hover");
      const acts = m.querySelector(".review-msg-acts").getBoundingClientRect(), who = m.querySelector(".who").getBoundingClientRect(), txt = m.querySelector(".txt").getBoundingClientRect();
      return { claudeLeft: Math.round(cl.left - left), youRight: Math.round(right - you.right), sameCap: Math.abs(you.width - cl.width) <= 2 || you.width < cl.width || cl.width < you.width, actsAboveText: acts.bottom <= txt.top + 1, actsInHead: acts.top >= who.top - 4 };
    });
    expect(Math.abs(g.claudeLeft)).toBeLessThanOrEqual(1);
    expect(Math.abs(g.youRight)).toBeLessThanOrEqual(1);
    expect([g.actsAboveText, g.actsInHead]).toEqual([true, true]);
  });

  test("before the talk the page shows the talk only, and what was kept on another trade says where it came from", async ({ page, app }) => {
    // 2026-10-11, the trader on a new SOL trade: "What you two agreed 3 ... i didn't agree to that, i don't know from it came
    // from we didn't even talk yet". The three lines were kept with Remember
    // this in the talk of another trade, unnamed then, so they were stored for every trade and shown with no source; the path
    // at the top gave away what waited for the talk.
    seed(app, 2);
    fs.writeFileSync(path.join(app.dir, "reviews", "common-ground.json"), JSON.stringify([{ id: "g1", text: "A touch of a session high or low to the tick counts as a sweep", setup: "", trade: idOf(2), at: AT, kind: "step", must: true, on: "" }]));
    await openReviews(page, "/" + encodeURIComponent(idOf(1)));
    await expect(page.locator('[data-part="talk"]')).toBeVisible();
    // the path: only the talk can be walked to; the rest says it comes after the talk and gives away nothing of it
    await expect(page.locator('.review-path [data-go="talk"]')).toBeEnabled();
    for (const part of ["story", "verdict", "script"]) {
      await expect(page.locator(`.review-path [data-go="${part}"]`)).toBeDisabled();
      await expect(page.locator(`.review-path [data-go="${part}"] .st`)).toHaveText("later");
    }
    // the kept line says it was agreed on another trade, and which
    await talk(page);
    await expect(page.locator(".review-ground summary")).toHaveAttribute("aria-label", /^Agreed on your other trades, 1$/); // a small button in the talk's head
    await expect(page.locator(".review-ground summary")).toHaveText("Agreed1");
    await page.locator(".review-ground summary").click();
    await expect(page.locator(".review-ground .review-ground-src")).toHaveText(/^From your ALGO (buy|sell) of /);
    // one card: the heading of its trade once, each line with its remove button on the right, nothing out of line
    const look = await page.locator(".review-ground").evaluate((el) => { const card = el.querySelector(".review-ground-body").getBoundingClientRect(), li = el.querySelector("li").getBoundingClientRect(), txt = el.querySelector("li .txt").getBoundingClientRect(), del = el.querySelector("li .review-icon").getBoundingClientRect(), src = el.querySelector(".review-ground-src"); return { inCard: li.left > card.left && li.right < card.right, delRight: Math.abs(li.right - del.right) <= 6 && del.left >= txt.right, dot: getComputedStyle(src, "::before").content }; });
    expect(look).toEqual({ inCard: true, delRight: true, dot: "none" });
    await page.keyboard.press("Escape");
    // the talk done: the path opens up
    await finished(page, idOf(1));
    await openReviews(page, "/" + encodeURIComponent(idOf(1)));
    await expect(page.locator('.review-path [data-go="verdict"]')).toBeEnabled();
    await expect(page.locator('.review-path [data-go="verdict"] .st')).not.toHaveText("later");
  });

  test("Claude draws a zone and a leg on the chart, the trader moves the zone, and Claude is told it is its own drawing", async ({ page, app }) => {
    // 2026-10-06: "chart has to be smart so claude can draw with me so i can correct it and therefore we correct the system"
    seed(app, 1);
    await openReviews(page);
    await talk(page);
    await page.locator("#reviewAsk").fill("draw it"); await page.locator("#reviewSend").click();
    await expect(page.locator(".review-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
    await page.getByRole("button", { name: "Draw the zone, the 0.5 zone" }).click();
    await page.getByRole("button", { name: "Draw the leg, the leg" }).click();
    // (2026-10-12: "claude should use the Fib tool we have"): a fib is drawn with the trader's own Fib tool and levels
    await page.getByRole("button", { name: "Draw the fib, the fib of the leg" }).click();
    const mine = () => page.evaluate(() => ChartView.tools.list.filter((d) => d.by === "claude").map((d) => ({ tool: d.tool, text: d.style.text, prices: d.points.map((q) => q.p) })).sort((x, y) => (x.tool < y.tool ? 1 : -1)));
    await expect.poll(mine).toEqual([{ tool: "rect", text: "the 0.5 zone", prices: [0.097, 0.0966] }, { tool: "path", text: "the leg", prices: [0.0975, 0.096] }, { tool: "fib", text: "the fib of the leg", prices: [0.0975, 0.096] }]);
    expect(await page.evaluate(() => ChartView.tools.list.find((d) => d.by === "claude" && d.tool === "fib").style.levels.map((l) => l.coeff))).toEqual([0, 0.5, 1, -0.236, -0.618]); // the trader's levels
    // a leg of minutes inside one candle of the open timeframe keeps its own minutes (the JTO review of 7 Oct: the leg of
    // 08:18 to 08:28 was stored at one time, drawn upright, on every timeframe)
    const kept = await page.evaluate(() => { const ms = ChartView.chart.tfMs(), t = ChartView.review.t.entryTime - 2 * ms + 60000; ChartView.mark({ do: "fib", label: "inside one candle", time: t, until: t + 3 * 60000, price: 0.0975, price2: 0.096 }); const d = ChartView.tools.list.find((x) => x.by === "claude" && x.style.text === "inside one candle"); return [d.points[1].t - d.points[0].t, 3 * 60000]; });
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
    await page.locator("#reviewAsk").fill("i moved it"); await page.locator("#reviewSend").click();
    await expect(page.locator(".review-msg.claude:not(.thinking)")).toHaveCount(2, { timeout: 15000 });
    await expect(page.locator(".review-msg.claude .txt").last()).toContainText("my zone seen");
  });

  test("the talk is a window of its own: the chart stays, the messages scroll inside it, the box to write in stays in place, and the trader can finish it", async ({ page, app }) => {
    // 2026-10-06: "i need the talk to become in a modal conversation instead, i can't have a never ending scrollable
    // sidebar" and "seems like the talk is not finished, we need a way to finish it and not leave open questions"
    seed(app, 1);
    await openReviews(page);
    // a long talk, the trader's message last and unanswered (as the SOL review stood)
    const long = []; for (let k = 0; k < 14; k++) long.push({ id: `c${k}`, from: "claude", text: `Agreed on point ${k}. And point ${k + 1}, does it hold on every coin and in every session?`, at: k * 2 + 1 }, { id: `t${k}`, from: "trader", text: `Yes, point ${k + 1} holds.`, at: k * 2 + 2 });
    await page.evaluate(async ([id, dialog]) => { await fetch("/api/reviews/trades/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, changes: { dialog } }) }); }, [idOf(1), long]);
    await page.reload(); await ready(page);
    // the trade's page holds no conversation: where the talk stands, Claude's last words, and the way in
    await expect(page.locator("#reviewDetail .review-msg")).toHaveCount(0);
    await expect(page.locator('.review-path button[data-go="talk"] .st')).toHaveText("started"); // the count is in the talk's card
    await expect(page.locator(".review-talk-stand")).toHaveText("28 messages, your last one has no answer yet");
    await expect(page.locator("#reviewTalk")).toBeHidden();
    const panel = await page.evaluate(() => document.querySelector("#reviewDetail").scrollHeight);
    expect(panel).toBeLessThan(2200); // not a never-ending column
    await page.locator("#reviewTalkOpen").click();
    await expect(page.locator("#reviewTalk")).toBeVisible();
    const box = (sel) => page.locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
    const win = await box("#reviewTalk"), chart = await box("#reviewChart"), ask = await box("#reviewAsk"), conv = await box("#reviewConv");
    expect(win.right).toBeLessThanOrEqual(chart.left + 1); // the chart stays whole beside it
    const review = await box(".review");
    expect([Math.round(win.left - review.left), Math.round(win.top - review.top), Math.round(review.bottom - win.bottom)].every((gap) => gap >= 12 && gap <= 24)).toBe(true); // it floats: the same margin around it
    expect(Math.round(chart.left - win.right)).toBeGreaterThanOrEqual(12);
    expect(ask.bottom).toBeLessThanOrEqual(win.bottom); expect(ask.top).toBeGreaterThan(conv.bottom - 1); // the box to write in: inside the window, under the messages
    expect(win.bottom).toBeLessThanOrEqual(900); // all of it on the screen
    const scroll = await page.locator("#reviewConv").evaluate((el) => ({ inside: el.scrollHeight > el.clientHeight + 20, atEnd: el.scrollHeight - el.scrollTop - el.clientHeight < 4 }));
    expect(scroll).toEqual({ inside: true, atEnd: true }); // the messages scroll inside the window, the newest in view
    await expect(page.locator("#reviewAsk")).toBeFocused();
    // the chart works while the talk is open: the replay steps
    const before = await page.evaluate(() => ChartView.chart.replay.state().moment);
    await page.locator("#rpStep").click();
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().moment)).toBeGreaterThan(before);
    // the trader's last message was never answered: one click asks Claude again, nothing is typed twice
    await page.locator("#reviewRetry").click();
    await expect(page.locator(".review-msg.claude:not(.thinking)")).toHaveCount(15, { timeout: 15000 });
    await expect(page.locator(".review-msg.trader")).toHaveCount(14);
    await expect(page.locator(".review-open-tag, .review-open li").first()).toHaveText("The target");
    // the trader finishes the talk: Claude asks nothing more and says it is done
    await page.locator("#reviewFinish").click();
    await expect(page.locator(".review-done")).toContainText("I have what the script needs.", { timeout: 15000 });
    await expect(page.locator("#reviewFinish")).toHaveCount(0);
    await expect(page.locator(".review-open")).toHaveCount(0);
    // Escape closes the window and gives the place back; the trade's page says the talk is done
    await page.keyboard.press("Escape");
    await expect(page.locator("#reviewTalk")).toBeHidden();
    await expect(page.locator("#reviewTalkOpen")).toBeFocused();
    await expect(page.locator('[data-part="talk"] .review-done')).toContainText("I have what the script needs.");
    await expect(page.locator('.review-path button[data-go="talk"]')).toHaveAttribute("data-done", "true");
    // the path opens it too, its own button closes it
    await page.locator('.review-path button[data-go="talk"]').click();
    await expect(page.locator("#reviewTalk")).toBeVisible();
    await page.locator("#reviewTalkClose").click();
    await expect(page.locator("#reviewTalk")).toBeHidden();
  });

  test("the name and the why grow with what is written, Claude's suggestions can be dismissed, a name in use is one click away", async ({ page, app }) => {
    // 2026-10-05: "Name and why setups inputs should be bigger inputs that adjust their height to the content so it's fully
    // visible. also the claude suggestions should be dismissable so i don't have them forever there"
    seed(app, 2);
    await finished(page, idOf(2)); // the talk first
    await finished(page, idOf(1)); // the talk first; this test starts after it
    await page.setViewportSize({ width: 1600, height: 900 });
    await openReviews(page);
    const id = idOf(1), saved = async (k = id) => (await trades(page)).find((t) => t.id === k);
    await page.locator('[data-grade="A"]').click();
    const size = (sel) => page.locator(sel).evaluate((el) => ({ tag: el.tagName, h: Math.round(el.getBoundingClientRect().height), whole: el.scrollHeight <= el.clientHeight + 1, lines: el.value.split("\n").length }));
    await expect.poll(() => size("#reviewName")).toEqual({ tag: "TEXTAREA", h: 32, whole: true, lines: 1 }); // one line while it is short (once the grade showed it)
    const long = "London previous 4H high rejection, then a 5m change of character through the 15m support, short into the Asia range";
    await page.locator("#reviewName").fill(long);
    const name = await size("#reviewName");
    expect(name.h).toBeGreaterThan(50); // it grew to hold the words
    expect(name.whole).toBe(true); // all of them visible, nothing scrolled away
    await page.locator("#reviewName").press("Enter"); // Enter leaves the field: a name is one line of words
    await expect(page.locator("#reviewName")).not.toBeFocused();
    await expect.poll(async () => (await saved()).name).toBe(long);
    await page.locator("#reviewWhy").fill("The 4H high held to the tick, the 5m turned with a full body candle, the stop sits just above the wick and the target is the first level below");
    const why = await size("#reviewWhy");
    expect([why.tag, why.h > 50, why.whole, why.lines]).toEqual(["TEXTAREA", true, true, 1]);
    await page.reload(); await ready(page);
    await expect.poll(async () => { const x = await size("#reviewName"); return [x.whole, x.h]; }).toEqual([true, name.h]); // and after a reload, once it grew
    // Claude's suggestions: there until one is used or they are dismissed
    await page.getByRole("button", { name: "Suggest names" }).click();
    await expect(page.locator("[data-use-name]")).toHaveCount(3);
    await page.getByRole("button", { name: "Dismiss the suggested names" }).click(); await page.locator("#reviewConfirmYes").click();
    await expect(page.locator("[data-use-name]")).toHaveCount(0);
    expect((await saved()).name).toBe(long); // nothing changed
    await page.getByRole("button", { name: "Suggest a why" }).click();
    await expect(page.locator("[data-use-why]")).toHaveCount(3);
    await page.getByRole("button", { name: "Dismiss the suggested whys" }).click(); await page.locator("#reviewConfirmYes").click();
    await expect(page.locator("[data-use-why]")).toHaveCount(0);
    // on another trade: a name already in use is offered while typing, one click uses it
    await page.locator("#reviewItems button[data-trade]").nth(1).click();
    await page.waitForFunction((x) => ChartView.review && ChartView.review.t.id === x, idOf(2));
    await page.locator("#reviewName").click();
    await page.locator("#reviewName").pressSequentially("london prev");
    await page.locator("#reviewNameMatches [data-use-name]").first().click();
    await expect.poll(async () => (await saved(idOf(2))).name).toBe(long);
  });
});

// Round 6 (2026-11-09): the Reviews dialogs on a phone. System fixes had the dialog's padding around its own 20px edges (36px in
// all) and a 32px search box, the talk's buttons were 24 to 36px tall.
test("a phone: the talk with Claude, a version and System fixes fill the screen's width, every button 44px", async ({ page, app }) => {
  seed(app, 2);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openReviews(page, "/" + encodeURIComponent(idOf(1)));
  await talk(page);
  await page.locator("#reviewAsk").fill("London took the Asia low and closed back above it, flag it"); await page.locator("#reviewSend").click();
  await expect(page.locator(".review-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
  await page.locator("#reviewAsk").fill("that is all"); await page.locator("#reviewSend").click();
  await page.locator("#reviewWrap").click({ timeout: 15000 });
  await expect(page.locator("#reviewToScript")).toBeVisible({ timeout: 30000 });
  await page.keyboard.press("Escape");
  await expect(page.locator("#reviewHint")).toContainText("Claude filled the review", { timeout: 30000 });
  await page.locator("#reviewSubmit").click();
  await expect(page.locator(".review-ver")).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await openReviews(page, "/" + encodeURIComponent(idOf(1)));
  const fit = (sel) => page.evaluate((s) => {
    const d = document.querySelector(s), r = d.getBoundingClientRect(), vw = document.documentElement.clientWidth;
    const small = [...d.querySelectorAll("button, a[href], select, input:not([type=checkbox]), textarea")].filter((e) => e.getClientRects().length && !e.closest("[hidden], details:not([open]) > :not(summary)")).filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.id || e.className || e.textContent.trim().slice(0, 20));
    return { left: Math.round(r.left), right: Math.round(vw - r.right), sideways: d.scrollWidth > d.clientWidth, small };
  }, sel);
  await talk(page);
  expect(await fit("#reviewTalk")).toEqual({ left: 0, right: 0, sideways: false, small: [] });
  await page.keyboard.press("Escape");
  await page.locator(".review-ver").first().click();
  await expect(page.locator("#reviewVersion")).toBeVisible();
  expect(await fit("#reviewVersion")).toEqual({ left: 0, right: 0, sideways: false, small: [] });
  await page.locator("#reviewVersionClose").click();
  await page.evaluate(() => document.getElementById("reviewFlagsLink").click());
  await expect(page.locator("#reviewFlags")).toBeVisible();
  expect(await fit("#reviewFlags")).toEqual({ left: 0, right: 0, sideways: false, small: [] });
  // the head's words start at the phone's 16px edge, as in every other sheet
  expect(await page.locator("#reviewFlagsTitle").evaluate((h) => Math.round(h.getBoundingClientRect().left))).toBe(16);
  await page.locator("#reviewFlagsClose").click();
});
