const { test, expect, ASOF } = require("./fixtures");
const { capture } = require("../tools/replay-figure");
const fs = require("node:fs/promises");
const path = require("node:path");

test("a saved report opens beside its paused replay image", async ({ page, app }, info) => {
  const at = new Date(Math.floor(ASOF / 900000) * 900000 - 3600000).toISOString();
  const destination = process.env.NEXUS_FIXTURE_FIGURE || info.outputPath("figure");
  await capture(page, app.url + "/chart/ALGO/15m?at=" + at, destination);
  const png = await fs.readFile(path.join(destination, "chart.png"));
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect(png.readUInt32BE(16)).toBeGreaterThan(400);
  expect(await fs.readFile(path.join(destination, "figure.md"), "utf8")).toContain(at);
});
