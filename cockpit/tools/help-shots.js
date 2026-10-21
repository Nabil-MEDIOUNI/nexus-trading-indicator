// D171, the trader (2026-10-21): "I expected diagrams or images, like real images ... not a lot of text": the pictures of How it
// works' What to do, taken from the running Cockpit. Each is a part of a real page with the button to press ringed. It reads
// only: it opens pages and clicks tabs and list rows, never a button that changes data.
//   node cockpit/tools/help-shots.js [http://localhost:8000]      writes cockpit/web/img/help/<name>.png
// Run it again after a page changes its look.
"use strict";
const fs = require("fs");
const path = require("path");
const { chromium } = require(path.join(__dirname, "..", "..", "node_modules", "@playwright", "test"));

const BASE = process.argv[2] || "http://localhost:8000";
const OUT = path.join(__dirname, "..", "web", "img", "help");
const RING = "outline: 3px solid #e8590c !important; outline-offset: 3px !important; border-radius: 6px;";

// name, the page, what to do before the shot, the part of the page (a selector, padded), the element ringed
const SHOTS = [
  { name: "live", url: "/", clip: "#dayTab", height: 300, ring: "#liveChip", withTop: true, vw: 860 },
  { name: "log", url: "/", clip: "#dayFoot", pad: 0, ring: "#dayLogBtn", vw: 860 },
  { name: "forward", url: "/forward", clip: ".lab-side", height: 420, ring: "#railForward", withRail: true },
  // a closed forward trade not in Reviews yet, opened at its own address
  { name: "review", url: "/forward", before: async (p) => { const xs = (await (await fetch(BASE + "/api/lab/findings")).json()).findings.filter((x) => x.source === "live" && x.result && x.result.R != null && !x.taken); if (xs.length) { await p.goto(BASE + "/forward/trade/" + encodeURIComponent(xs[xs.length - 1].id), { waitUntil: "load" }); await p.waitForTimeout(3500); } }, clip: ".lab-top-found", pad: 12, height: 150, ring: "#labFoundTake" },
  { name: "backtest", url: "/improve", clip: ".im-card", pad: 8, ring: '[data-im-run="backtest"]', vw: 1100 },
  { name: "use", url: "/improve", clip: "#imPane", ring: "#imPane > .im-act, #imPane > .im-no, #imPane > .im-ok", vw: 860 },
  { name: "losses", url: "/improve", before: async (p) => { await p.locator('[data-im-tab="losses"]').click(); }, clip: "#imPane", height: 300, ring: "#imPane .im-setup", vw: 860 },
  { name: "check", url: "/improve", before: async (p) => { await p.locator('[data-im-tab="check"]').click(); }, clip: "#imPane", ring: "#imPane > .im-ok, #imPane > .im-no", vw: 860 },
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ channel: "chrome" });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  for (const s of SHOTS) {
    await p.setViewportSize({ width: s.vw || 1440, height: 900 });
    await p.goto(BASE + s.url, { waitUntil: "load" });
    await p.waitForTimeout(3000);
    if (s.before) await s.before(p);
    await p.waitForTimeout(600);
    const ring = await p.locator(s.ring).first();
    if (await ring.count()) await ring.evaluate((el, css) => { el.style.cssText += css; el.scrollIntoView({ block: "center" }); }, RING);
    await p.waitForTimeout(300);
    const box = (await p.locator(s.clip).count()) ? await p.locator(s.clip).first().boundingBox() : null;
    if (!box) { console.log(s.name, "not found"); continue; }
    const pad = s.pad || 0;
    let x = box.x - pad, y = box.y - pad, w = s.wide || box.width + 2 * pad, h = (s.height || box.height) + 2 * pad;
    if (s.wide) x = Math.max(0, box.x + box.width / 2 - s.wide / 2);
    if (s.withTop) { h += y; y = 0; }
    if (s.withRail) { w += x; x = 0; }
    const vp = p.viewportSize();
    w = Math.min(w, vp.width - x); h = Math.min(h, vp.height - y);
    const file = path.join(OUT, s.name + ".png");
    await p.screenshot({ path: file, clip: { x, y, width: w, height: h } });
    console.log(s.name, Math.round(w), "x", Math.round(h), Math.round(fs.statSync(file).size / 1024), "KB");
  }
  await b.close();
})();
