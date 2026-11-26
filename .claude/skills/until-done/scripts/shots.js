#!/usr/bin/env node
// Screenshots of one page at phone, laptop and wide widths (390, 1280, 1920), full page, with the project's own Playwright.
// The url is a server of the project's own probe rule (another port, a copy of the data), never the owner's running app.
// Usage: node shots.js <url> <out folder> [name] [project folder]. Chrome is used when PW_CHANNEL=chrome is set.
"use strict";
const path = require("path"), fs = require("fs");
const [url, out, name = "page", rootArg] = process.argv.slice(2);
const root = path.resolve(rootArg || process.cwd());
if (!url || !out) { console.error("usage: shots <url> <out folder> [name] [project folder]"); process.exit(1); }
let pw;
try { pw = require(require.resolve("playwright", { paths: [root] })); } catch { try { pw = require(require.resolve("@playwright/test", { paths: [root] })); } catch { console.error("no Playwright in the project: skipped"); process.exit(0); } }
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await pw.chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  try {
    for (const w of [390, 1280, 1920]) {
      const page = await browser.newPage({ viewport: { width: w, height: w < 600 ? 844 : 900 } });
      await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch(() => page.goto(url, { timeout: 60000 }));
      const file = path.join(out, `${name}-${w}.png`);
      await page.screenshot({ path: file, fullPage: true });
      console.log(file);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
