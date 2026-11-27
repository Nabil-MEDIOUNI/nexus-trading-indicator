// Save one paused local replay as an offline report figure. Use a new directory per figure.
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");

async function capture(page, address, destination) {
  const url = new URL(address);
  const route = /^\/chart\/([A-Za-z0-9]+)\/(\d+[A-Za-z])\/?$/.exec(url.pathname);
  const at = Date.parse(url.searchParams.get("at"));
  if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || !route || !Number.isFinite(at)) {
    throw new Error("Supply a local /chart/MARKET/TIMEFRAME replay URL with an at timestamp.");
  }
  url.searchParams.set("cut", "1");
  await page.goto(url.href);
  const expected = { coin: route[1].toUpperCase(), tf: route[2], at };
  await page.waitForFunction(({ coin, tf, at }) => {
    if (typeof ChartView === "undefined") return false;
    const c = ChartView.chart;
    return c && c.state.ready === coin + "|" + tf && c.replay.on && !c.replay.state().playing &&
      c.state.bars.length && c.state.bars.at(-1).time + c.tfMs() === at;
  }, expected, { timeout: 30000 });
  const chart = page.locator("#cvChart");
  await chart.waitFor({ state: "visible" });
  const png = await chart.screenshot({ animations: "disabled" });
  const cursor = new Date(at).toISOString();
  const report = ["# Replay figure", "", expected.coin + " · " + expected.tf + " · last closed candle at " + cursor,
    "", "![Replay chart](chart.png)", "", "[Open this local replay](" + url.href + ")",
    "", "Captured from the playground chart. Review the visible layers and record their values in the study before using the figure as evidence.", ""].join("\n");
  const dir = path.resolve(destination);
  await fs.mkdir(path.dirname(dir), { recursive: true });
  const temp = await fs.mkdtemp(path.join(path.dirname(dir), ".figure-"));
  try {
    await fs.writeFile(path.join(temp, "chart.png"), png);
    await fs.writeFile(path.join(temp, "figure.md"), report);
    await fs.mkdir(dir); // Reserve a fresh destination. Never overwrite an earlier figure.
    await fs.rename(path.join(temp, "chart.png"), path.join(dir, "chart.png"));
    await fs.rename(path.join(temp, "figure.md"), path.join(dir, "figure.md"));
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
}
module.exports = { capture };
if (require.main === module) {
  (async () => {
    const [address, destination] = process.argv.slice(2);
    if (!address || !destination) throw new Error("Usage: node cockpit/tools/replay-figure.js REPLAY_URL NEW_FIGURE_DIRECTORY");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1500, height: 920 }, timezoneId: "Europe/Berlin" });
      await capture(page, address, destination);
    } finally { await browser.close(); }
  })().catch(error => { console.error(error.message); process.exitCode = 1; });
}
