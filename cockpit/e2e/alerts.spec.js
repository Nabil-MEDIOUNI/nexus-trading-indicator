// Price alerts and Add to Review (D143, Part 2 of the edge program): an alert set from the chart's right click at the price under
// the pointer, drawn as a price line, fired by the live price with a toast, listed and editable from every page; a position
// drawn on the chart becomes a trade of the trader's in the Review, waiting for Go.
const { test, expect, openApp } = require("./fixtures");

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { if (!localStorage.getItem("nexusChartView")) localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "15m" })); } catch (e) { /* storage blocked */ } });
});
async function openChart(page) {
  await openApp(page, { hash: "#tab=chart" });
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.bars.length > 50 && ChartView.chart.state.ready === "ALGO|15m" && window.NexusAlerts && NexusAlerts.loaded);
}
const at = (page, t, p) => page.evaluate(([t, p]) => { const c = ChartView.chart, r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(t), y: r.top + c.series.priceToCoordinate(p) }; }, [t, p]);
const bar = (page, i) => page.evaluate((i) => { const b = ChartView.chart.bars; return b[i < 0 ? b.length + i : i]; }, i);
const look = (page, sel) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [c.height, c.fontSize, c.borderRadius, c.fontFamily]; });

test("price alerts: set at the price under the right click, drawn as a line, fired by the live price with a toast, kept and listed on every page", async ({ page, socket }) => {
  await openChart(page);
  const last = await bar(page, -1), P = +(last.close * 1.01).toPrecision(6);
  const pos = await at(page, last.time, P);
  await page.mouse.click(pos.x - 120, pos.y, { button: "right" });
  const item = page.locator('#cvCtx button[data-ctx="alert"]');
  await expect(item).toContainText("Add alert on ALGO at"); // the menu names the coin, like TradingView (2026-11-12)
  await item.click();
  await expect(page.locator("#alertsDlg")).toBeVisible();
  // the price under the pointer is prefilled, within half a percent of the price the click was placed at
  const pre = +(await page.inputValue("#alertPrice"));
  expect(Math.abs(pre - P) / P).toBeLessThan(0.005);
  await page.fill("#alertPrice", String(P));
  await page.fill("#alertName", "the Asia high");
  // one look for every control (D129): the dialog's button is the page's primary button
  expect(await look(page, "#alertSave")).toEqual(await page.evaluate(() => { const b = document.createElement("button"); b.className = "btn primary"; document.body.appendChild(b); const c = getComputedStyle(b), r = [c.height, c.fontSize, c.borderRadius, c.fontFamily]; b.remove(); return r; }));
  await page.locator("#alertSave").click();
  await expect(page.locator("#alertList .alert-row")).toHaveCount(1);
  await expect(page.locator("#alertList .alert-row .pill")).toHaveText("Armed");
  await expect(page.locator("#alertList .alert-row .nm")).toHaveText("the Asia high");
  await page.locator("#alertClose").click();
  // the chart draws it; the bell counts what is new (D150), nothing yet
  await expect(page.locator("#alertsBtn .badge")).toHaveText("");
  await expect.poll(() => page.evaluate(() => (ChartView.chart.state.alerts || []).map((a) => a.price))).toEqual([P]);
  // the live price crosses it from below: a toast, the alert fired and kept, the badge empty, the line gone
  await expect.poll(() => socket.subscriptions.filter((s) => s.channel === "ticker" && s.symbol[0] === "ALGO/USD").length).toBeGreaterThan(0);
  socket.emit({ channel: "ticker", type: "update", data: [{ symbol: "ALGO/USD", last: P * 0.995, change_pct: 0, volume: 1, vwap: P }] });
  await page.waitForTimeout(200);
  socket.emit({ channel: "ticker", type: "update", data: [{ symbol: "ALGO/USD", last: P * 1.002, change_pct: 0, volume: 1, vwap: P }] });
  await expect(page.getByText(/Alert: ALGO reached/).locator("visible=true").first()).toBeVisible(); // the toast, not its hidden status region
  // the notification centre (D150): the bell counts it, opening the list shows it with its link and marks it seen
  await expect(page.locator("#alertsBtn .badge")).toHaveText("1");
  await page.locator("#alertsBtn").click();
  await expect(page.locator("#inboxList li").first()).toContainText("ALGO reached");
  await expect(page.locator("#inboxList li a").first()).toHaveAttribute("href", "/chart#coin=ALGO");
  await page.locator("#inboxClose").click();
  await expect(page.locator("#alertsBtn .badge")).toHaveText("");
  await expect.poll(() => page.evaluate(() => (ChartView.chart.state.alerts || []).length)).toBe(0);
  const stored = await page.evaluate(() => fetch("/api/alerts").then((r) => r.json()));
  expect(stored.alerts.length).toBe(1);
  expect(stored.alerts[0].firedAt).toBeTruthy();
  // from another page: the bell and the list, with the fired one, and an edit and a delete
  await page.goto("/journal");
  await page.waitForFunction(() => window.NexusAlerts && NexusAlerts.loaded);
  await page.locator("#alertsBtn").click();
  await page.locator("#inboxAlerts").click(); // D150: the price alerts are one click inside the bell's list
  await expect(page.locator("#alertList .alert-row.fired")).toHaveCount(1);
  await page.locator("#alertList [data-alert-edit]").click();
  await expect(page.locator("#alertSave")).toHaveText("Save");
  await page.fill("#alertName", "PDH");
  await page.locator("#alertSave").click();
  await expect(page.locator("#alertList .alert-row .nm")).toHaveText("PDH");
  await page.locator("#alertList [data-alert-del]").click();
  await expect(page.locator("#alertList .alert-row")).toHaveCount(0);
});

test("Add to Review: a long position drawn on the chart becomes a trade of the trader's in the Review, waiting for Go", async ({ page }) => {
  await openChart(page);
  const b1 = await bar(page, -35), B = await at(page, b1.time, b1.low);
  await page.locator('#dtBar [data-tool="long"]').click();
  await page.mouse.click(B.x, B.y);
  await page.waitForFunction(() => ChartView.tools.list.length === 1 && ChartView.tools.list[0].tool === "long");
  const d = await page.evaluate(() => ChartView.tools.list[0]);
  const q = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(); return d.points.map((p) => ({ x: r.left + c.xOf(p.t), y: r.top + c.series.priceToCoordinate(p.p) })); });
  const body = { x: q[0].x + 25, y: (q[0].y + q[2].y) / 2 };
  await page.mouse.move(body.x, body.y);
  await page.waitForFunction(() => ChartView.tools.hovered && ChartView.tools.hovered.tool === "long");
  await page.mouse.click(body.x, body.y, { button: "right" });
  const item = page.locator('#cvCtx button[data-ctx="review"]');
  await expect(item).toHaveText("Add this long to Review");
  await item.click();
  await page.waitForURL(/\/trade\//);
  const trades = await page.evaluate(() => fetch("/api/lab/trades").then((r) => r.json()).then((j) => j.trades));
  const t = trades[trades.length - 1];
  expect([t.coin, t.tf, t.side, t.entry, t.stop, t.target, t.entryTime, t.ready]).toEqual(["ALGO", "15m", 1, d.points[0].p, d.points[1].p, d.points[2].p, d.points[0].t, false]);
  await expect(page.locator("#labGo")).toBeVisible(); // nothing is read before Go (D87)
});
