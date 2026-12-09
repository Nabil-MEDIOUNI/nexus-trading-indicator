// Reviews: what comes out of the talk. Claude fills the review, the story, the versions
// kept in the history, System fixes (Claude's flags), lock and the result.
const { test, expect, ASOF } = require("./fixtures");
const { AT, setup, seed, idOf, ready, trades, talk, finished, openReviews } = require("./reviews-helpers");
const spacingAudit = require("./spacing-audit"); // the Review's spacing, as the eye sees it
const fs = require("fs");
const path = require("path");

test.use({ serverEnv: { NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });
// Claude's answer waits on the trade's read: a few seconds alone, more with three workers
test.describe.configure({ timeout: 120000 });

test.describe("Reviews", () => {
  test("Claude redoes the whole review; it is used whole or in parts; each review is kept in the history; start over", async ({ page, app }) => {
    // 2026-10-08: "with one click it shall use all its capabilities to make the review so perfect and well aligned and it
    // shall propose the new review fully before i submit it again and we shall have history at older review, and a feature like
    // to start the review all over again"
    seed(app, 1);
    await finished(page, idOf(1)); // the talk first; this test starts after it
    await openReviews(page);
    await page.getByRole("button", { name: "Redo the review with Claude" }).click();
    await expect(page.locator("#reviewConfirmTitle")).toHaveText("Redo the review with Claude?"); await page.locator("#reviewConfirmYes").click();
    const nw = page.locator("#reviewRedoNew");
    await expect(nw).toBeVisible({ timeout: 40000 });
    await expect(nw.locator(".review-redo-part h5")).toHaveText(["What happened", "What the system missed"]);
    await expect(nw.locator(".review-redo-lines").first().locator("li")).toHaveText(["05:00London took the Asia low and closed back above it", "05:30The 15m turned up and the rules bought"]);
    await expect(nw).toContainText("The line missed that the sweep candle closed back above the Asia low");
    let t = (await trades(page)).find((x) => x.id === idOf(1));
    expect([t.name, (t.story || []).length]).toEqual(["", 0]); // nothing of the trader's is touched
    // used whole: what happened is Claude's now; the proposal is gone, the review before it is one version
    await nw.locator('[data-redo-use="all"]').click(); await page.locator("#reviewConfirmYes").click();
    await expect(page.locator("#reviewRedoNew")).toHaveCount(0);
    await expect(page.locator("#reviewStory .review-told .what")).toHaveText(["London took the Asia low and closed back above it", "The 15m turned up and the rules bought"]);
    t = (await trades(page)).find((x) => x.id === idOf(1));
    expect(t.versions.length).toBe(1);
    // submitted: a version; the history lists them newest first, each opens read only
    await page.locator("#reviewSubmit").click();
    await expect(page.locator(".review-ver .n")).toHaveText(["Version 2", "Version 1"]);
    await expect(page.locator(".review-ver .k").first()).toContainText("submitted");
    // a version reads as a card: its time beside the version, the name, why it was kept below
    await expect(page.locator(".review-ver .t").first()).toHaveText(/^[A-Z][a-z]{2}\s\d{1,2}\s[A-Z][a-z]{2},\s\d{2}:\d{2}$/);
    await expect(page.locator('.review-ver[data-version="2"] .nm')).toHaveCount(0); // the trade has no name yet
    const card = await page.locator(".review-ver").first().evaluate((el) => { const r = (s) => el.querySelector(s).getBoundingClientRect(); return { sameLine: Math.abs(r(".n").top - r(".t").top) < 4, badgeBelow: r(".g").top > r(".n").bottom - 1, whyLast: r(".k").top >= r(".g").bottom - 1, timeRight: r(".t").right <= el.getBoundingClientRect().right }; });
    expect(card).toEqual({ sameLine: true, badgeBelow: true, whyLast: true, timeRight: true });
    await page.locator('.review-ver[data-version="2"]').click();
    await expect(page.locator("#reviewVersion")).toBeVisible();
    await expect(page.locator("#reviewVersionBody")).toContainText("London took the Asia low and closed back above it");
    await page.locator("#reviewVersionClose").click();
    await expect(page.locator("#reviewVersion")).toBeHidden();
    // start over: asked first; the review becomes version 3 and starts empty, the position stays
    await page.locator("#reviewRestart").click();
    await expect(page.locator("#reviewConfirmText")).toContainText("version 3");
    await page.locator("#reviewConfirmYes").click();
    await expect(page.locator(".review-ver .n")).toHaveText(["Version 3", "Version 2", "Version 1"]);
    t = (await trades(page)).find((x) => x.id === idOf(1));
    expect([t.name, (t.story || []).length, t.dialog.length, t.submitted]).toEqual(["", 0, 0, false]);
    expect(t.entry).toBeTruthy();
    // (the trader, 2026-10-11: "why can't i delete history?"): a version leaves the history, asked first
    await page.getByRole("button", { name: "Delete version 2" }).click();
    await expect(page.locator("#reviewConfirmTitle")).toHaveText("Delete version 2?");
    await page.locator("#reviewConfirmNo").click();
    await expect(page.locator(".review-ver .n")).toHaveText(["Version 3", "Version 2", "Version 1"]);
    await page.getByRole("button", { name: "Delete version 2" }).click();
    await page.locator("#reviewConfirmYes").click();
    await expect(page.locator(".review-ver .n")).toHaveText(["Version 3", "Version 1"]);
    await expect.poll(async () => ((await trades(page)).find((x) => x.id === idOf(1)).versions || []).map((v) => v.n)).toEqual([1, 3]);
  });

  test("a review scores nothing against rules: no list of checks, no grade, no verdict, no script, the path is Talk, Story", async ({ page, app }) => {
    // the trader, 2026-11-17: "i should have no rules and nothing regarding ideas or concepts left in the main folder". The
    // read of a trade holds the line of moments and the fill, and no check of the trade against a rule
    seed(app, 1);
    const read = page.waitForResponse((r) => r.url().includes("/api/reviews/trades/read") && r.status() === 200);
    await openReviews(page);
    expect(Object.keys(await (await read).json())).not.toContain("checks");
    await page.evaluate((id) => fetch("/api/reviews/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, changes: { dialog: [{ from: "trader", text: "the sweep" }, { from: "claude", text: "Done.", done: "I have what I need.", wrapped: true }] } }) }).then((r) => r.json()), idOf(1));
    await openReviews(page);
    await expect(page.locator('[data-part="name"]')).toBeVisible();
    await expect(page.locator('[data-part="verdict"], [data-part="script"], [data-grade]')).toHaveCount(0);
    await expect(page.locator(".review-path button .nm")).toHaveText(["Talk", "Story"]);
    await expect(page.locator('#reviewDetail [data-part="checklist"], #reviewDetail .review-entry-check')).toHaveCount(0);
    await expect(page.locator("#reviewDetail")).not.toContainText(/checklist|trading rules/i);
    // no talk found a fault of the system here, so that part does not show
    await expect(page.locator("#reviewMissed")).toBeHidden();
  });

  test("after the talk Claude fills the review by itself while the page waits, and the trader checks it", async ({ page, app }) => {
    // the trader, 2026-10-11: "when claude is filling, shouldn't everything be disabled to wait for claude? ... it has to fill
    // directly the best don't have to wait for me to add, so it's supposed to happen after the talk and i would just review"
    seed(app, 1);
    await openReviews(page, "/" + encodeURIComponent(idOf(1)));
    await talk(page);
    await page.locator("#reviewAsk").fill("that is all, slow story"); await page.locator("#reviewSend").click();
    await page.locator("#reviewWrap").click({ timeout: 30000 });
    // the page waits: the bar says the step, the review is held, the talk takes no message
    await expect(page.locator("#reviewTalk")).toBeHidden();
    await expect(page.locator(".review-fillbar")).toContainText("What happened, step 1 of 1");
    await expect(page.locator("#reviewParts")).toHaveAttribute("inert", ""); // what happened, the name, the history
    await expect(page.locator("#reviewPath")).toHaveAttribute("inert", "");
    await talk(page);
    await expect(page.locator("#reviewSend")).toBeDisabled();
    await page.keyboard.press("Escape");
    // stopped: nothing is held, Fill is there again; filled now without a slow story, every part is in, nothing to pick
    await page.locator(".review-fillbar .review-stop").click();
    await expect(page.locator("#reviewParts")).not.toHaveAttribute("inert", "");
    await page.evaluate((id) => fetch("/api/reviews/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, changes: { dialog: [{ from: "trader", text: "that is all" }, { from: "claude", text: "Done.", done: "I have what I need.", wrapped: true, settled: [{ kind: "must", text: "The level is taken in London" }, { kind: "invalid", text: "Price trades beyond the sweep before the fill" }] }] } }) }), idOf(1));
    await openReviews(page, "/" + encodeURIComponent(idOf(1)));
    await page.locator('[data-part="talk"] #reviewFill').click();
    await expect(page.locator("#reviewHint")).toContainText("Claude filled the review", { timeout: 30000 });
    const t = (await trades(page)).find((x) => x.id === idOf(1));
    expect([t.name, (t.story || []).length > 0, !!t.filledAt]).toEqual(["", true, true]); // what happened only, the name stays the trader's
    await expect(page.locator(".review-fillbar")).toHaveCount(0);
    await expect(page.locator("#reviewStory .review-told .what")).not.toHaveCount(0);
  });

  test("the review is a story: what happened as moments that move the chart, the talk with Claude, and the name last", async ({ page, app }) => {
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
    await page.route("**/api/reviews/trades/read", async (route) => { const res = await route.fetch(), body = await res.json(); await route.fulfill({ response: res, json: Object.assign(body, { moments: line }) }); });
    await openReviews(page);
    // (2026-10-08: "the what happened section should be filled after i do the talk with claude instead"): before the
    // talk there is no story, only what the system saw, open; and Write it now for a trade not worth a talk
    await expect(page.locator("#reviewStory .review-told-foot .k")).toHaveText("Claude writes what happened when your talk is done, from your words and everything the system saw.", { timeout: 30000 }); // the trade's read comes first
    await expect(page.locator("#reviewStory .review-told")).toHaveCount(0);
    // one What happened (2026-10-10: "why do we have 2 what happened sections? i just want one"): the system's own line
    // of moments is Claude's input, never a second telling on the page
    await expect(page.locator("#reviewStory .review-facts, #reviewStory .review-moment, #reviewStory .review-context")).toHaveCount(0);
    // the talk leads: before it is done the page shows the talk; what happened waits below, hidden
    await expect(page.locator('[data-part="talk"]')).toBeVisible();
    await expect(page.locator(".review-after")).toHaveText("After the talk: what happened and what the talk found the system missed.");
    for (const sel of ["#reviewStory", "#reviewMissed"]) await expect(page.locator(sel)).toBeHidden();
    await page.waitForTimeout(800);
    expect(((await trades(page)).find((t) => t.id === idOf(1)).story || []).length).toBe(0); // nothing was asked of Claude on opening
    await expect(page.locator(".review-path button .nm")).toHaveText(["Talk", "Story"]); // the talk first
    await expect(page.locator('.review-path [data-go="story"] .st')).toHaveText("later"); // nothing of it before the talk
    // the talk can start with Claude: one click, no words needed first
    await talk(page);
    await page.locator("#reviewStart").click();
    await expect(page.locator(".review-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 30000 });
    await expect(page.locator(".review-msg.trader .who").first()).toHaveText("You");
    await expect(page.locator("#reviewStart")).toHaveCount(0);
    // the talk is done: Claude writes what happened (2026-10-08: "the story has to align ... so we have all the rest almost
    // prefilled")
    await page.locator("#reviewAsk").fill("that is all, flag it");
    await page.locator("#reviewSend").click();
    // Claude proposes to wrap up, nothing more shows until the trader does
    await expect(page.locator(".review-ready")).toContainText("Claude has what it needs", { timeout: 30000 });
    // the flag stands in Claude's message, where the trader reads it
    await expect(page.locator(".review-msg.claude .review-flags li").last()).toContainText("The line read the 5m swing");
    // nothing is asked of Claude by itself before the trader wraps the talk up ("the system should not do anything yet
    // without me knowing about it"): no story
    await page.waitForTimeout(1500);
    let saved = (await trades(page)).find((t) => t.id === idOf(1));
    expect((saved.story || []).length).toBe(0);
    await page.locator("#reviewWrap").click(); // the wrap up is the word, Claude fills the review from it at once
    await expect(page.locator("#reviewStory .review-told .what")).toHaveText(["The Asia low was taken and price turned up", "The rules bought after the 15m turned"], { timeout: 20000 });
    // the talk is done: the rest of the review shows, and what the talk found the system missed stands in its own part
    for (const sel of ["#reviewStory", "#reviewMissed"]) await expect(page.locator(sel)).toBeVisible();
    await expect(page.locator("#reviewMissed .review-fold")).toHaveText("What the talk found the system missed (1)");
    await expect(page.locator("#reviewMissed .review-found .review-moment .what")).toHaveText(["The line read the 5m swing where this setup trades the 5m internal"]);
    await expect(page.locator("#reviewMissed .review-found .review-moment .clock")).toHaveText(["05:00"]);
    await expect(page.locator(".review-after")).toHaveCount(0);
    await expect(page.locator("#reviewStory .review-told-foot .k")).toHaveText("Told by Claude after your talk. See a line otherwise? Discuss it.");
    await expect(page.locator('.review-path [data-go="story"] .st')).toHaveText("2 lines");
    // still one What happened: the story's lines are the only moments in it
    await expect(page.locator("#reviewStory .review-facts")).toHaveCount(0);
    await expect(page.locator("#reviewStory .review-moment")).toHaveCount(2);
    // one click on a line of the story goes to its moment, and the line is marked
    await page.locator("#reviewStory .review-told .review-moment").first().click();
    await expect(page.locator("#reviewStory .review-told .review-moment").first()).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#reviewHint")).toHaveText("The replay is at 05:00.");
    // the order of the page: the talk, what happened, then the setup's name
    const order = await page.evaluate(() => { const at = (sel) => document.querySelector(sel).getBoundingClientRect().top + document.querySelector("#reviewDetail").scrollTop; return ['[data-part="talk"]', "#reviewStory", "#reviewName"].map(at); });
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    await expect.poll(async () => !!(await trades(page)).find((x) => x.id === idOf(1)).filledAt, { timeout: 30000 }).toBe(true); // filled
    // a line seen otherwise: Discuss opens the talk with that line quoted
    await page.locator("#reviewStory .review-told-row").first().hover();
    await page.locator("#reviewStory .review-discuss").first().click();
    await expect(page.locator("#reviewTalk")).toBeVisible();
    await expect(page.locator("#reviewAsk")).toHaveValue('About 05:00 ("The Asia low was taken and price turned up"): ');
    await expect(page.locator("#reviewAsk")).toBeFocused();
    // the talk goes on: the story says it is out of date and is written again at the trader's word, after the whole talk
    await page.locator("#reviewAsk").pressSequentially("it was the London low");
    await page.locator("#reviewSend").click();
    await expect(page.locator(".review-msg.claude:not(.thinking)")).toHaveCount(3, { timeout: 30000 });
    await page.keyboard.press("Escape");
    await expect(page.locator("#reviewStory .review-told-foot .k")).toHaveText("The talk changed after Claude wrote this.");
    await page.locator("#reviewStoryAsk").click(); await page.locator("#reviewConfirmYes").click();
    await expect.poll(async () => { const t = (await trades(page)).find((x) => x.id === idOf(1)); return t.storyTalk === t.dialog.length; }, { timeout: 20000 }).toBe(true);
    await expect(page.locator("#reviewStory .review-told-foot .k")).toHaveText("Told by Claude after your talk. See a line otherwise? Discuss it.");
    // a message with no answer yet after the story: it says it is out of date, and can be written again
    const t1 = (await trades(page)).find((x) => x.id === idOf(1));
    await page.evaluate(async ([id, dialog]) => { await fetch("/api/reviews/trades/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, changes: { dialog } }) }); }, [t1.id, t1.dialog.concat([{ id: "late", from: "trader", text: "and the stop?" }])]);
    await page.reload(); await ready(page);
    await expect(page.locator("#reviewStory .review-told-foot .k")).toHaveText("The talk changed after Claude wrote this.");
    await expect(page.locator('.review-path [data-go="story"] .st')).toHaveText("old");
    await page.unrouteAll({ behavior: "ignoreErrors" }); // a read still in flight when the test ends is no error
  });

  test("System fixes: Claude's flags by check, each with its trade and status; Check again asks Claude; Not a bug needs a why; the talk shows each flag's state", async ({ page, app }) => {
    // the trader, 2026-10-13, on the flag loop: the fixes listed, proved by a test, the trade read again, Claude confirms, the talk marked
    const at = AT - 8 * 3600000, sweep = "The sweep check misses the Asia low taken at 05:00", trig = "The trigger check misses the 15m CHoCH up at 05:30";
    const mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [{ id: "a", from: "trader", text: "the sweep" }, { id: "c1", from: "claude", text: "I see the sweep.", system: [{ clock: "05:00", text: sweep }, { clock: "05:30", text: trig }] }], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([mine]));
    fs.writeFileSync(path.join(app.dir, "reviews", "system-notes.json"), JSON.stringify([
      { at: "2026-10-13T08:00:00", trade: mine.id, t: at, clock: "05:00", text: sweep, status: "fixed", fix: "the sweep reads the touch, test_reviews_eyes" },
      { at: "2026-10-13T08:00:00", trade: mine.id, t: at, clock: "05:30", text: trig, status: "open", msg: "c1" },
    ]));
    await openReviews(page);
    await expect(page.locator("#reviewFlagsLink")).toHaveText("System fixes (1 open)"); // the fixed one waits for its check
    await talk(page);
    await expect(page.locator('.review-flags [data-flag-status="fixed"]')).toHaveText("fixed, not checked yet"); // each flag's state in the talk
    await expect(page.locator('.review-flags [data-flag-status="open"]')).toHaveText("open");
    await page.keyboard.press("Escape");
    await page.locator("#reviewFlagsLink").click();
    const dlg = page.locator("#reviewFlags");
    expect(await page.locator("#reviewFlagsBody").evaluate((el) => el.scrollTop)).toBe(0); // it opens at its top
    await expect(dlg.locator("li")).toHaveCount(1); // the open ones first
    await dlg.getByRole("button", { name: /^All/ }).click();
    await expect(dlg.locator("li .review-flag-group")).toHaveText(["Trigger", "Sweep"]); // each says the check it names, the open one first
    await expect(dlg).toContainText("Fix: the sweep reads the touch");
    // Check again: Claude reads the trade as the code reads it now and says the flag is gone
    await dlg.locator("li", { hasText: "sweep check" }).getByRole("button", { name: "Check again" }).click();
    await expect(dlg.locator("li", { hasText: "sweep check" }).locator("[data-flag-status]")).toHaveText("fixed, Claude confirmed", { timeout: 20000 });
    await expect(dlg).toContainText("Claude: the sweep check now reads the Asia low taken at 05:00.");
    // Not a bug asks why first; Keep it open keeps it
    const trigLi = dlg.locator("li", { hasText: "trigger check" });
    await trigLi.getByRole("button", { name: "Not a bug" }).click();
    await trigLi.getByRole("button", { name: "Keep it open" }).click();
    await expect(trigLi.locator(".review-flag-why")).toHaveCount(0);
    await trigLi.getByRole("button", { name: "Not a bug" }).click();
    await trigLi.locator(".review-flag-why").getByRole("button", { name: "Not a bug" }).click(); // no why: nothing saved
    await expect(page.locator("#reviewHint")).toContainText("Say why it is not a bug.");
    await page.locator("#reviewFlagWhy").fill("The 15m CHoCH came after the entry");
    await trigLi.locator(".review-flag-why").getByRole("button", { name: "Not a bug" }).click();
    await expect(dlg.locator("li", { hasText: "trigger check" }).locator("[data-flag-status]")).toHaveText("not a bug");
    await expect(page.locator("#reviewFlagsLink")).toHaveText("System fixes");
    const notes = JSON.parse(fs.readFileSync(path.join(app.dir, "reviews", "system-notes.json"), "utf8"));
    expect(notes.map((n) => n.status)).toEqual(["confirmed", "not a bug"]);
    expect(notes[1].reason).toBe("The 15m CHoCH came after the entry");
    const r = await page.evaluate(`(${spacingAudit.toString()})("#reviewFlags")`); // the dialog's spacing as the eye sees it
    expect([...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut off " + x), ...r.room.map((x) => "room " + x)]).toEqual([]);
    // the trade's link opens it
    await dlg.locator("[data-flag-trade]").first().click();
    await expect(dlg).toBeHidden();
    await talk(page);
    await expect(page.locator('.review-flags [data-flag-status="confirmed"]')).toHaveText("fixed, Claude confirmed");
  });

  test("System fixes is a full dialog: its header counts and filters, the list in pages, the footer pages through, the header and footer stay", async ({ page, app }) => {
    // the trader, 2026-10-13: "there should be a pagination and filtering and footer and header, make it an advanced dialog"
    const at = AT - 8 * 3600000, mine = (id, coin) => ({ id, source: "mine", name: "", coin, tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null });
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([mine("mine|1|1", "ALGO"), mine("mine|2|2", "SOL")]));
    const words = ["The trigger check misses", "The stop check measures", "The target check names", "The entry zone check reads"];
    const notes = Array.from({ length: 20 }, (_, k) => ({ at: `2026-10-13T08:${String(10 + k).padStart(2, "0")}:00`, trade: k % 2 ? "mine|2|2" : "mine|1|1", t: at, clock: "05:00", text: `${words[k % 4]} number ${k}`, status: k < 14 ? "open" : k < 17 ? "fixed" : "confirmed" }));
    fs.writeFileSync(path.join(app.dir, "reviews", "system-notes.json"), JSON.stringify(notes));
    await openReviews(page);
    await page.locator("#reviewFlagsLink").click();
    const dlg = page.locator("#reviewFlags"), items = dlg.locator("#reviewFlagsBody li");
    await expect(page.locator("#reviewFlagsSum")).toHaveText("14 open, 3 to check, 3 done");
    // the same look as the Review's own controls (the trader: "continue using same style ... buttons text inputs tabs and all
    // elements"): the search, a dropdown, the switch and a button each match their twin in the list beside it
    const look = (sel) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [Math.round(el.getBoundingClientRect().height), c.fontSize, c.fontWeight, c.borderTopWidth, c.borderTopColor, c.borderRadius, c.backgroundImage === "none" ? "none" : "image", c.color]; });
    for (const [mine, twin] of [["#reviewFlagsSearch", "#reviewSearch"], ["#reviewFlagsGroup", "#reviewKz"], ["#reviewFlagsState [aria-pressed=\"true\"]", ".review-state-seg [aria-pressed=\"true\"]"], ["#reviewFlagsState [aria-pressed=\"false\"]", ".review-state-seg [aria-pressed=\"false\"]"], ["#reviewFlagsClose", "#reviewNewBtn"]]) expect(await look(mine), mine).toEqual(await look(twin));
    await expect(dlg.locator("#reviewFlagsState button")).toHaveText(["Open 14", "To check 3", "Done 3", "All 20"]);
    await expect(dlg.locator('#reviewFlagsState [aria-pressed="true"]')).toHaveText("Open 14");
    // the list in pages of 8, newest first; the footer says where it is
    await expect(items).toHaveCount(8);
    await expect(page.locator("#reviewFlagsShown")).toHaveText("1 to 8 of 14");
    await expect(items.first()).toContainText("number 13");
    await expect(dlg.getByRole("button", { name: "Previous page" })).toBeDisabled();
    await dlg.getByRole("button", { name: "Next page" }).click();
    await expect(page.locator("#reviewFlagsShown")).toHaveText("9 to 14 of 14");
    await expect(items).toHaveCount(6);
    await expect(dlg.getByRole("button", { name: "Next page" })).toBeDisabled();
    await expect(dlg.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    await dlg.getByRole("button", { name: "Page 1" }).click();
    await expect(items.first()).toContainText("number 13");
    // the filters: a check, a coin, words; each takes the list back to its first page
    await dlg.getByRole("button", { name: "Page 2" }).click();
    await page.locator("#reviewFlagsGroup").selectOption("stop");
    await expect(page.locator("#reviewFlagsShown")).toHaveText("1 to 4 of 4"); // 1, 5, 9, 13
    await expect(dlg.locator("#reviewFlagsPages button")).toHaveCount(0); // one page: no pages to walk
    await page.locator("#reviewFlagsCoin").selectOption("SOL");
    await expect(items).toHaveCount(4); // every stop flag is on SOL (odd numbers)
    await page.locator("#reviewFlagsCoin").selectOption("ALGO");
    await expect(dlg.locator(".empty-state-title")).toHaveText("No flag matches these filters");
    await page.locator("#reviewFlagsCoin").selectOption("");
    await page.locator("#reviewFlagsGroup").selectOption("");
    await page.locator("#reviewFlagsSearch").fill("number 1");
    await expect(page.locator("#reviewFlagsShown")).toHaveText("1 to 5 of 5"); // 1, 10, 11, 12, 13 among the open
    await page.locator("#reviewFlagsSearch").fill("");
    await dlg.getByRole("button", { name: /^To check/ }).click();
    await expect(items).toHaveCount(3);
    await expect(items.locator("[data-flag-status]").first()).toHaveText("fixed, not checked yet");
    await dlg.getByRole("button", { name: /^All/ }).click();
    await expect(page.locator("#reviewFlagsShown")).toHaveText("1 to 8 of 20");
    // the header and the footer stay where they are while the list scrolls; the dialog itself never scrolls
    await page.setViewportSize({ width: 1280, height: 640 });
    const box = () => page.evaluate(() => ["reviewFlagsTitle", "reviewFlagsClose"].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().top)));
    const before = await box();
    await page.locator("#reviewFlagsBody").evaluate((el) => { el.scrollTop = el.scrollHeight; });
    expect(await page.locator("#reviewFlagsBody").evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await box()).toEqual(before);
    expect(await dlg.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    const r = await page.evaluate(`(${spacingAudit.toString()})("#reviewFlags")`);
    expect([...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut off " + x), ...r.room.map((x) => "room " + x)]).toEqual([]);
    await page.locator("#reviewFlagsClose").click();
    await expect(dlg).toBeHidden();
  });

  test("the trader's own trade has no lessons (its position is the trade)", async ({ page, app }) => {
    // 2026-10-05: "if it's a manual trade why do i need lesson section?"
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [{ id: "a", from: "trader", text: "the sweep" }, { id: "b", from: "claude", text: "Done.", done: "I have what I need.", wrapped: true }], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([mine]));
    await openReviews(page);
    await expect(page.locator("#reviewLessons")).toHaveCount(0);
    // a second long drawn on it is not kept: the trade has its position
    await page.locator('#dtBar [data-tool="long"]').click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 8], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.low) }; });
    await page.mouse.click(p.x, p.y);
    await expect(page.locator("#reviewHint")).toContainText("already has its position");
    expect(await page.evaluate(() => ChartView.tools.list.filter((x) => x.tool === "long" || x.tool === "short").length)).toBe(1);
    await page.waitForTimeout(800); // the drawings would be saved by now
    expect((await trades(page))[0].drawings).toEqual([]);
  });

  test("the read, names from Claude, lock and the result, delete forever", async ({ page, app }) => {
    seed(app, 1);
    await finished(page, idOf(1)); // the talk first; this test starts after it
    await openReviews(page);
    const id = idOf(1), saved = async () => (await trades(page)).find((t) => t.id === id);
    // the read: what the entry, the stop and the target sit at (once the chart at the entry is stored)
    // the panel carries no lines of the system's read (the trader, 2026-10-05: "i don't actually need them right now, there's
    // so much details i will mention and talk in the review anyway with claude about"); Claude still gets the story
    await expect(page.locator("#reviewDetail .review-nums")).toBeVisible();
    await expect(page.locator("#reviewRead, .review-facts, .review-read")).toHaveCount(0);
    await expect(page.locator("#reviewDetail")).not.toContainText("I see it differently");
    await expect(page.locator("#reviewRest")).not.toHaveClass(/review-pending/); // nothing is held back for a read any more
    // names: Claude suggests, one click uses one
    await page.getByRole("button", { name: "Suggest names" }).click();
    await page.getByRole("button", { name: "1H FVG reclaim" }).click();
    await expect.poll(async () => (await saved()).name).toBe("1H FVG reclaim");
    await expect(page.locator("#reviewItems button[aria-current='true'] .nm")).toHaveText("1H FVG reclaim");
    // a trade of the trader's own: lock it, it is fixed and shows how it did; unlock frees it
    await page.getByRole("button", { name: "New trade" }).click();
    await page.locator('[data-pick-coin="ALGO"]').click(); await page.locator('[data-pick-tf="15m"]').click();
    const local = await page.evaluate((t) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t)).replace(" ", "T"), AT - 8 * 3600000);
    await page.locator("#reviewNewAt").fill(local);
    await page.getByRole("button", { name: "Open the chart" }).click();
    await ready(page);
    await page.getByRole("button", { name: "Draw a long" }).click();
    const pt = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 3], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.close) }; });
    await page.mouse.click(pt.x, pt.y);
    await page.locator("#reviewGo").click({ timeout: 10000 }); // Go first, then the lock
    await expect(page.getByRole("button", { name: "Lock the position" })).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: "Lock the position" }).click();
    await expect(page.locator(".review-outcome .review-res")).toBeVisible({ timeout: 30000 });
    const mine = (await trades(page)).find((t) => t.source === "mine" && t.id !== id);
    expect(mine.locked).toBe(true);
    expect(mine.result && mine.result.exit).toBeTruthy();
    expect(await page.evaluate(() => ChartView.tools.list.find((d) => d.id === "trade-position").locked)).toBe(true); // fixed on the chart
    await page.getByRole("button", { name: "Unlock to move it" }).click();
    await expect(page.getByRole("button", { name: "Lock the position" })).toBeVisible();
    // delete, then delete forever from the deleted trades
    await page.locator("#reviewDelete").click(); await page.locator("#reviewConfirmYes").click();
    await page.locator("#reviewBinLink").click();
    await page.locator("#reviewItems button[data-trade]").first().click();
    await page.getByRole("button", { name: "Delete forever" }).click();
    await page.locator("#reviewConfirmYes").click();
    await expect.poll(async () => (await trades(page)).some((t) => t.id === mine.id)).toBe(false);
  });
});
