const { chromium } = require("@playwright/test");
(async () => {
  const b = await chromium.launch({ channel: "msedge" }); const p = await b.newPage({ viewport: { width: 1400, height: 820 }, deviceScaleFactor: 1.25 });
  p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await p.addInitScript(() => { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "JTO", tf: "15m" })); });
  await p.goto("http://127.0.0.1:8142/#tab=chart");
  await p.waitForFunction(() => ChartView.chart && ChartView.chart.state.ready === "JTO|15m", null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  const r = await p.locator("#cvChart").boundingBox();
  await p.screenshot({ path: process.env.TEMP + "/thin.png", clip: { x: r.x + r.width - 620, y: r.y + 120, width: 560, height: 330 } });
  await b.close();
})();
