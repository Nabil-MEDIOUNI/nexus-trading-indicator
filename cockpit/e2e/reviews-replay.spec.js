// Reviews: the replay of a trade. The bar under the chart, stepping back and forward, the moments menu, Entry and the
// order's moment, the zoom and the Nexus table at the replay's minute.
const { test, expect, ASOF } = require("./fixtures");
const { goReviews, AT, setup, seed, idOf, ready, trades, talk, openReviews } = require("./reviews-helpers");
const { barFaults } = require("./chart-helpers");
const spacingAudit = require("./spacing-audit"); // the Review's spacing, as the eye sees it
const fs = require("fs");
const path = require("path");

test.use({ serverEnv: { NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

test.describe("Reviews", () => {
  test("the replay bar has its own strip under the chart: it covers no candle and no RSI", async ({ page, app }) => {
    // 2026-10-05: "the replay is hiding rsi, we should find a place for it outside of chart layout"
    seed(app, 1);
    await openReviews(page);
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
    await openReviews(page);
    await expect(page.locator("#rpEntry")).toBeVisible();
    await expect(page.locator("#rpResult")).toBeVisible();
    const out = await page.evaluate(() => {
      const bar = document.querySelector("#cvReplayBar"), r = bar.getBoundingClientRect();
      return [...bar.children].filter((k) => !k.hidden && k.getBoundingClientRect().width > 0 && !k.classList.contains("sr")).filter((k) => { const b = k.getBoundingClientRect(); return b.left < r.left - 1 || b.right > r.right + 1; }).map((k) => k.id || k.tagName);
    });
    expect(out).toEqual([]);
    // the buttons keep their full size and their words; the status is not cut either ("At the en" at 1280px); the
    // two worded buttons say it shorter instead (Entry, Real time), their full words in their names
    for (const id of ["#rpBack", "#rpPlay", "#rpStep"]) expect(await page.locator(id).evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(30);
    for (const id of ["#rpEntry", "#rpResult", "#rpTime", "#rpSpeed"]) expect(await page.locator(id).evaluate((el) => el.scrollWidth <= el.clientWidth + 1), id).toBe(true);
    await expect(page.locator("#rpEntry")).toHaveAccessibleName("Back to the entry");
  });

  // 22 Dec 2026, the black box: no clock and no speed at 390, 480 and 1024 px, a cut clock at 768 and 1100
  test("the replay bar of a review holds its clock and its speed whole at every width", async ({ page, app }) => {
    seed(app, 1);
    await openReviews(page);
    for (const w of [1440, 1200, 1100, 1024, 900, 768, 640, 480, 390]) {
      await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(350);
      expect(await barFaults(page), `${w} px`).toEqual([]);
      const gaps = await page.evaluate(() => { const B = document.getElementById("cvReplayBar"), l = [...B.children].filter((e) => !e.matches(".sr") && e.getClientRects().length).map((e) => [e.id, e.getBoundingClientRect(), e.scrollWidth - e.clientWidth]), bad = []; for (const [id, r, cut] of l) { if (cut > 1) bad.push(`${id} is cut`); for (const [k, q] of l) if (r.left < q.left && q.top < r.bottom && r.top < q.bottom && q.left - r.right < 3) bad.push(`${id} touches ${k}`); } const c = document.querySelector("#cvChart").getBoundingClientRect(), W = document.querySelector("#cvWrap").getBoundingClientRect(); if (Math.abs(B.getBoundingClientRect().top - c.bottom) > 2) bad.push(`a gap of ${B.getBoundingClientRect().top - c.bottom} under the chart`); if (B.getBoundingClientRect().bottom > W.bottom + 1) bad.push("under the frame"); return bad; });
      expect(gaps, `${w} px`).toEqual([]);
      for (const words of ["Entry price not reached", "Target hit +12.5R", "1m candles missing"]) { // every result it can say
        await page.evaluate((x) => { document.getElementById("rpResult").textContent = x; }, words); await page.waitForTimeout(30);
        expect(await barFaults(page), `${w} px, ${words}`).toEqual([]); const cut = await page.locator("#rpResult").evaluate((e) => [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight]); expect(Math.max(...cut), `${w} px, ${words}`).toBeLessThanOrEqual(1);
      }
      await page.evaluate(() => { document.getElementById("rpResult").textContent = "At the entry"; });
      if (process.env.NEXUS_SHOTS) await page.screenshot({ path: `${process.env.NEXUS_SHOTS}/review-${w}.png` });
    }
  });

  test("the bar of a selected drawing lies beside the tools and under the coin's name on a review, at every width", async ({ page, app }) => {
    seed(app, 1);
    await openReviews(page);
    for (const w of [1440, 1200, 1024, 768, 480, 390]) {
      await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(350);
      for (const [x, y] of [[0.5, 0.45], [0.2, 0.1], [0.75, 0.8]]) {
        await page.evaluate(([x, y]) => { const c = ChartView.chart, T = ChartView.tools, e = document.getElementById("cvChart"), t = c.timeOf(c.chart.timeScale().width() * x), p = c.series.coordinateToPrice(e.clientHeight * y * 0.7); T.place("horzray", { t, p }); }, [x, y]);
        await expect(page.locator("#dtMenu")).toBeVisible(); await page.waitForTimeout(60);
        const bad = await page.evaluate(() => { const r = (e) => e.getBoundingClientRect(), m = r(document.getElementById("dtMenu")), W = r(document.getElementById("cvWrap")), over = (q) => q.width && m.left < q.right && q.left < m.right && m.top < q.bottom && q.top < m.bottom, out = []; for (const b of document.querySelectorAll("#dtBar button")) if (b.checkVisibility() && over(r(b))) out.push(b.getAttribute("aria-label")); if (over(r(document.querySelector("#cvLegend .lg-sym")))) out.push("the coin's name"); if (m.left < W.left || m.right > W.right + 0.5 || m.top < W.top) out.push(`outside: ${m.left} to ${m.right} of ${W.left} to ${W.right}`); const s = document.getElementById("cvReplayBar"); if (over(r(s))) out.push("the replay bar"); return out; });
        expect(bad, `${w} px at ${x}, ${y}`).toEqual([]);
        if (process.env.NEXUS_SHOTS && x === 0.5) await page.screenshot({ path: `${process.env.NEXUS_SHOTS}/review-drawing-${w}.png` });
        await page.evaluate(() => ChartView.tools.undo());
      }
    }
  });

  test("at a wide window the replay bar says its words in full, the time plain, the short words hidden", async ({ page, app }) => {
    // 2026-10-10: the Analytics gauge was also called rp-bar; its blue fill and block spans leaked into the replay bar
    seed(app, 1);
    await page.setViewportSize({ width: 1768, height: 900 }); // a wide window: 1536 right of the 232px rail (2026-11-08)
    await openReviews(page);
    await expect(page.locator("#rpEntry")).toBeVisible();
    await expect(page.locator("#rpEntry .lg")).toBeVisible();
    await expect(page.locator("#rpEntry .sh")).toBeHidden();
    expect(await page.locator("#rpTime").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
    expect(await page.locator("#cvReplayBar").evaluate((el) => getComputedStyle(el).marginTop)).toBe("0px");
  });

  test("the replay steps back one candle as it steps forward, by its button and by Shift+Left", async ({ page, app }) => {
    // 2026-10-06: "i need a way to go back in time for the replay like the way i move forward with the button i want back button"
    seed(app, 1);
    await openReviews(page);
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

  test("the chart at the entry keeps the Nexus table of the entry's minute, not the table painted before it", async ({ page, app }) => {
    // Claude's flag on the BTC buy of 6 Oct: "the line of moments and the facts read the 4H and 1H internal as up, but every
    // timeframe at the entry has them down". Go put the replay at the entry and took the chart two frames later, with the table
    // painted for the moment the trader was on before (the table's own paint waits for its candles and for the replay's pace)
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, ready: false, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([mine]));
    await openReviews(page);
    const tableAt = (m) => page.evaluate(async (m) => {
      const name = { "1w": "Weekly", "1d": "Daily", "4h": "4H", "1h": "1H", "15m": "15m", "5m": "5m", "1m": "1m" }, dir = (v) => (v === 1 ? "up" : v === -1 ? "down" : v === 0 ? "flat" : null);
      const rows = [];
      for (const tf of ["1w", "1d", "4h", "1h", "15m", "5m", "1m"]) {
        let x = {}; // as chart-view.js liveRow: a timeframe that does not load is an empty row
        try { const { bars } = await CandleClient.at("ALGO", tf, m); if (bars.length >= 3) x = NexusMapEvents.mapAt(NexusMapEvents.events(bars, tf, ["swing", "internal"]), NexusMapEvents.series(bars, tf), Infinity); } catch (e) { x = {}; }
        rows.push({ tf: name[tf], internal: dir(x.internal), swing: dir(x.swingBias), ema: dir(x.ema) });
      }
      return rows;
    }, m);
    // the trader plays the replay on, 6 hours past the entry; the table there reads differently from the entry's
    const later = at + 24 * 900000, atEntry = await tableAt(at), there = await tableAt(later);
    expect(atEntry).not.toEqual(there); // the test can tell the two moments apart
    await page.evaluate((m) => ChartView.gotoMoment(m), later);
    await expect.poll(() => page.evaluate(() => { const c = ChartView.context(); return c && c.nexusTable && c.nexusTable.rows; }), { timeout: 20000 }).toEqual(there);
    await page.locator("#reviewGo").click();
    await expect.poll(async () => { const t = (await trades(page))[0]; return t.entryChart && t.entryChart.nexusTable && t.entryChart.nexusTable.rows; }, { timeout: 20000 }).toEqual(atEntry);
    expect((await trades(page))[0].entryChart.moment).toBe(new Date(at).toISOString().slice(0, 16) + "Z");
  });

  test("the replay's moments menu holds two chart events before the order: the last sweep and the last structure break that closed", async ({ page, app }) => {
    // read from the line of moments (server/reviews_moments.py marks them), with no checklist: plain chart events
    seed(app, 1);
    const entry = AT - 900000, M = 60000;
    const line = [
      { t: entry - 50 * M, clock: "07:25", part: "before", kind: "level", text: "Price took the Asia low", event: "sweep" },
      { t: entry - 40 * M, clock: "07:35", part: "before", kind: "structure", text: "15m break of structure down", event: "break" },
      { t: entry - 20 * M, clock: "07:55", part: "before", kind: "level", text: "Price took the Asia high", event: "sweep" },
      { t: entry - 15 * M, clock: "08:00", part: "before", kind: "structure", text: "15m change of character up", event: "break" },
      { t: entry - 10 * M, clock: "08:05", part: "before", kind: "structure", text: "1H break of structure up" }, // another timeframe: no event
      { t: entry, clock: "08:15", part: "entry", kind: "trade", text: "The rules bought" },
      { t: entry + 20 * M, clock: "08:35", part: "during", kind: "level", text: "Price took the London high", event: "sweep" }, // after the order: not offered
    ];
    await page.route("**/api/reviews/trades/read", async (route) => { const res = await route.fetch(), body = await res.json(); await route.fulfill({ response: res, json: Object.assign(body, { moments: line }) }); });
    await page.setViewportSize({ width: 1664, height: 900 });
    await openReviews(page);
    const moment = () => page.evaluate(() => ChartView.chart.replay.state().moment);
    const menu = page.locator("#rpMomentsMenu");
    // the menu is written when it opens: opened again until the trade's read has come
    await expect(async () => { if (await menu.isVisible()) await page.keyboard.press("Escape"); await page.locator("#rpMoments").click(); await expect(menu.locator(".menu-item", { hasText: "Sweep" })).toHaveCount(1, { timeout: 1000 }); }).toPass({ timeout: 15000 });
    await expect(menu.locator(".menu-item span:first-child")).toHaveText(["Sweep", "Structure break closed", "Order set, at the start", "Set the order here"]); // in the order of the clock, then the order
    await expect(menu.locator(".menu-item", { hasText: "Sweep" })).toHaveAttribute("data-tip", "Price took the Asia high"); // the last one before the order
    await expect(menu.locator(".menu-item", { hasText: "Structure break closed" })).toHaveAttribute("data-tip", "15m change of character up");
    await menu.locator(".menu-item", { hasText: "Sweep" }).click();
    await expect.poll(moment).toBe(entry - 20 * M);
    await page.locator("#rpMoments").click();
    await menu.locator(".menu-item", { hasText: "Structure break closed" }).click();
    await expect.poll(moment).toBe(entry - 15 * M);
  });

  test("Entry goes to where the position starts now, or to when the order was set; the trade's moments beside it; the order set there and by Claude's offer", async ({ page, app }) => {
    // the trader, 2026-10-13: "back to entry is should be adjustable cause right now it goes back to where i opened the chart
    // initialy but that's not accurate ... make the system/claude smart and aware and i can adjust it"
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0958, target: 0.0983, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, ready: false, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([mine]));
    await page.setViewportSize({ width: 1664, height: 900 }); // 1600 right of the rail
    await openReviews(page);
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
    await expect(page.locator("#reviewHint")).toContainText("The order is set at");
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
    await page.evaluate((d) => fetch("/api/reviews/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "mine|1|1", changes: { ready: true, dialog: [{ id: "a", from: "trader", text: "the fib" }, d] } }) }), offer);
    await openReviews(page);
    await talk(page);
    const act = page.locator(".review-chart-act", { hasText: "Set the order at" });
    await expect(act).toBeVisible();
    await act.click();
    await expect.poll(async () => (await saved()).orderAt).toBe(at + 900000);
    await expect(page.locator(".review-chart-act", { hasText: "The order is at" })).toBeVisible(); // said as done
    await expect.poll(async () => { const t = await saved(); return t.entryChart && t.entryChart.moment; }).toBe(new Date(at + 900000).toISOString().slice(0, 16) + "Z"); // the chart at the entry taken at the order
    // the menu, its place and its look: the shared menu, inside the window, over the replay bar
    await page.keyboard.press("Escape");
    await page.locator("#rpMoments").click();
    const box = await menu.boundingBox(), bar = await page.locator("#cvReplayBar").boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1600);
    const look = (sel) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [c.fontSize, c.borderRadius, c.paddingLeft]; });
    expect(await look("#rpMomentsMenu .menu-item")).toEqual(await page.evaluate(() => { const b = document.createElement("button"); b.className = "menu-item"; (() => { const m = document.createElement("div"); m.className = "row-menu"; document.body.appendChild(m); return m; })().appendChild(b); const c = getComputedStyle(b), r = [c.fontSize, c.borderRadius, c.paddingLeft]; b.remove(); return r; }));
    // every line whole: its words and its clock inside the menu (a long bold label once pushed the clock past its edge)
    expect(await menu.evaluate((m) => [...m.querySelectorAll(".menu-item")].filter((b) => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > m.getBoundingClientRect().right).map((b) => b.textContent))).toEqual([]);
    const r = await page.evaluate(`(${spacingAudit.toString()})("#rpMomentsMenu")`);
    expect([...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut off " + x)]).toEqual([]);
  });

  test("a refused order says why", async ({ page, app }) => {
    // the server refuses an order outside a day of the position, and the page keeps the trade as it was
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0958, target: 0.0983, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, ready: false, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([mine]));
    await openReviews(page, "/" + encodeURIComponent("mine|1|1"));
    await page.evaluate((m) => ChartView.chart.replay.startAt(m), at - 30 * 3600000).catch(() => {});
    const res = await page.evaluate((m) => fetch("/api/reviews/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "mine|1|1", changes: { orderAt: m } }) }).then((r) => r.status), at - 30 * 3600000);
    expect(res).toBe(400);
    expect("orderAt" in (await trades(page))[0]).toBe(false);
  });

  test("the replay goes past the last closed candle a minute at a time to the present, and back again", async ({ page }) => {
    // the trader: "it didn't show the stop loss hit and the play is stopping, I cannot play it anymore ... go back in time"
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

  test("the replay plays at 10 candles a second by default", async ({ page, app }) => {
    // the trader: "Replay should use 10 candles/s by default instead"
    seed(app, 1);
    await openReviews(page);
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
    await openReviews(page);
    await page.evaluate(() => {
      window.__blank = 0;
      const tick = () => { if (getComputedStyle(document.getElementById("cvChart")).opacity === "0") window.__blank++; requestAnimationFrame(tick); };
      tick();
    });
    for (const k of [1, 2, 0]) { await page.locator("#reviewItems button[data-trade]").nth(k).click(); await ready(page); }
    for (const tf of ["1h", "4h", "5m", "15m"]) { await page.locator(`#cvTfs [data-tf="${tf}"]`).click(); await page.waitForTimeout(60); }
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__blank)).toBe(0); // no frame without the chart
    const s = await page.evaluate(() => ChartView.chart.replay.state());
    expect(s.on).toBe(true);
    expect(s.moment).toBe(await page.evaluate(() => ChartView.review.t.entryTime));
  });

  test("a trade opens at the same zoom wherever the trader came from, and a timeframe switch keeps the zoom they chose", async ({ page, app }) => {
    // 2026-10-05: "changing page tabs make the chart look weird": a trade opened with the candle width left over from the chart
    // shown before (the Chart tab's, wider), so the same trade looked different after every change of tab
    seed(app, 2);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await openReviews(page);
    const spacing = () => page.evaluate(() => { const c = ChartView.chart, b = c.bars; return Math.round((c.xOf(b[b.length - 1].time) - c.xOf(b[b.length - 11].time)) * 10) / 100; });
    const settled = async () => { await ready(page); await page.waitForTimeout(250); return spacing(); };
    const first = await settled();
    expect(Math.abs(first - 6)).toBeLessThan(0.3); // the chart's own candle width
    // the entry in the middle of the chart, clear of the Nexus table in the corner (2026-10-05: "the table hides the position
    // ... positioning the position in the middle by default for the review charts")
    const entryAt = () => page.evaluate(() => { const c = ChartView.chart, host = document.getElementById("cvChart"), table = document.querySelector(".nx-table").getBoundingClientRect(), x = c.xOf(ChartView.review.t.entryTime); return { off: Math.round(Math.abs(x - (host.clientWidth - 60) / 2)), clear: host.getBoundingClientRect().left + x + 12 * 6 < table.left }; });
    expect((await entryAt()).off).toBeLessThan(30);
    await expect.poll(async () => (await entryAt()).clear).toBe(true); // and its 12 candles of position end before the table (which is painted a moment after the candles)
    await page.locator("#railChart").click();
    await page.waitForFunction(() => !ChartView.review && ChartView.chart.state.ready === "ALGO|5m");
    await page.waitForTimeout(250);
    await goReviews(page);
    expect(Math.abs((await settled()) - first)).toBeLessThan(0.2);
    await page.locator("#reviewItems button[data-trade]").nth(1).click(); // another trade: the same zoom again
    await page.waitForFunction((id) => ChartView.review && ChartView.review.t.id === id, idOf(2));
    expect(Math.abs((await settled()) - first)).toBeLessThan(0.2);
    // a chart opens as if Reset chart view had been clicked (2026-10-05): the price scale the trader dragged on one trade is
    // not carried to the next, which fits its own candles again
    const axis = await page.evaluate(() => { const r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.right - 25, y: r.top + 200 }; });
    await page.mouse.move(axis.x, axis.y); await page.mouse.down(); await page.mouse.move(axis.x, axis.y + 90, { steps: 5 }); await page.mouse.up();
    expect(await page.evaluate(() => ChartView.chart.priceAuto())).toBe(false);
    await page.locator("#reviewItems button[data-trade]").nth(0).click();
    await page.waitForFunction((id) => ChartView.review && ChartView.review.t.id === id, idOf(1));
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
});
