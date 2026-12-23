// The look of every page, empty and filled, measured at every width (the trader, 23 Dec 2026: "platform should look great
// empty and filled, so stress test fully the platform empty and filled with mocked data, see how elements align and no bugs
// with ui and text overlapping or page scrolling for no reason and spacings"). platform-layout.spec.js holds the pages with
// no data to the layout rules. This one fills the desk first (filled-helpers.js) and adds the rules of look-rules.js: no text
// over text, nothing cut, no box that scrolls by a few pixels, rows of one height. One report lists every slip by page and
// width. NEXUS_SHOTS=<folder> keeps a picture of each. LOOK_ONLY=<part of a page's name> runs those pages alone.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/look-sweep.spec.js
const fs = require("fs");
const path = require("path");
const { test, expect, ASOF, SYS, expectNoViolations } = require("./fixtures");
const { fillDesk } = require("./filled-helpers");
const { layoutProblems } = require("./layout-rules");
const { lookProblems } = require("./look-rules");

const SIZES = [[1440, 900], [1024, 768], [768, 1024], [390, 844], [1440, 600]];
const at = (u) => `${u}${u.includes("?") ? "&" : "?"}asof=${ASOF}`;

const SETTINGS = ["trading", "data", "privacy", "terms", "about"].map((p) => [`settings ${p}`, `/settings/${p}`]);
const HELP = ["", "chart", "words"].map((p) => [`help ${p || "first"}`, `/help${p ? `/${p}` : ""}`]);
const SYSTEM = ["live", "reviews", "backtest", "forward", "accounts", "statistics", "improve"].map((p) => [p, `${SYS}/${p}`]);

// answers a test desk gives on purpose: no saved candles but ALGO's, a trial that is not there
const EXPECTED = /\/api\/(candles\?|trials\/nothing-here)/;
// the steps of a setup are bars beside their words, a column of pictures
const SKIP = ["#liveTab table col", "#liveTab .day-steps", "table.keys", ".review-sec-h", ".review-path", ".review-pager"];
// axe once a page, at the desktop's and the phone's width
const AXE = ["1440x900", "390x844"];
async function axe(page, label, got) { try { await expectNoViolations(page, label); } catch (e) { got.push(`axe: ${e.message.replace(/\s+/g, " ").slice(0, 600)}`); } }
async function settled(page) {
  await page.waitForFunction(() => !document.documentElement.classList.contains("booting") && !document.querySelector("main [aria-busy=true]"), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
}
// every page at every width: its slips and its picture
async function sweep(page, kind, pages, report, { open = null, root = "body" } = {}) {
  const errors = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !/fonts\.|ERR_FAILED|WebSocket/.test(m.text()) && !EXPECTED.test(m.location().url)) errors.push(m.text()); });
  for (const [label, url] of pages.filter(([l]) => !process.env.LOOK_ONLY || l.includes(process.env.LOOK_ONLY))) {
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      if (url) await page.goto(at(url));
      await settled(page);
      if (open) await open(page, label);
      const got = [...await lookProblems(page, root), ...await layoutProblems(page, root, { noUpper: false, skip: SKIP })];
      if (AXE.includes(`${w}x${h}`) && !/^chart/.test(label)) await axe(page, label, got);
      if (errors.length) got.push(...errors.splice(0).map((e) => `an error on the page: ${e}`));
      if (got.length) report.push({ page: `${kind} ${label}`, size: `${w}x${h}`, problems: got });
      if (process.env.NEXUS_SHOTS) await page.screenshot({ path: path.join(process.env.NEXUS_SHOTS, `${kind}-${label}-${w}x${h}.png`.replace(/[^\w.-]+/g, "-")), fullPage: !/live|reviews|backtest|forward|chart/.test(label) });
    }
  }
}
function done(report, name) {
  const file = path.join(process.env.NEXUS_SHOTS || test.info().outputDir, `${name}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(report, null, 1));
  expect(report, `the slips, also in ${file}`).toEqual([]);
}

test("every page with nothing in it, every width", async ({ page }) => {
  test.setTimeout(900000);
  const report = [];
  await sweep(page, "empty", [...SYSTEM, ["trials", "/trials"], ["trial not there", "/trials/nothing-here"], ...SETTINGS, ...HELP, ["chart", "/chart"]], report);
  done(report, "look-empty");
});

test("every page of a full desk, every width", async ({ page, app }) => {
  test.setTimeout(1500000);
  await fillDesk(app, page);
  const report = [];
  await sweep(page, "full", [...SYSTEM, ["trials", "/trials"], ["trial fresh", "/trials/fresh"], ["trial long", "/trials/long-card"], ["trial full", "/trials/full"], ...SETTINGS, ["help first", "/help"], ["chart", "/chart/ALGO/15m"]], report);
  done(report, "look-full");
});

// every dialog, menu, window and trade page of a full desk: opened as he opens it, measured inside its own panel
const click = (sel) => async (page) => { await page.locator(sel).first().click(); };
const LAYERS = [
  ["notifications", `${SYS}/live`, "#inboxDlg", click("#alertsBtn")],
  ["price alerts", `${SYS}/live`, "#alertsDlg", (page) => page.evaluate(() => NexusAlerts.openDialog({}))],
  ["shortcuts", `${SYS}/live`, "#shortcutsDialog", (page) => page.evaluate(() => document.getElementById("shortcutsBtn").click())],
  ["status panel", `${SYS}/live`, "#statusPanel", click(".desk-status-btn")],
  ["choices", `${SYS}/live`, "#dayChoices", click("#dayChoicesBtn")],
  ["choices one", `${SYS}/live`, "#dayChoices", async (page) => { await page.locator("#dayChoicesBtn").click(); await page.locator("#dayChoices [data-choose]").first().click(); }],
  ["log", `${SYS}/live`, "#dayLog", (page) => page.getByRole("button", { name: /log/ }).first().click()],
  ["filters", `${SYS}/reviews`, ".review-filters", click(".review-head details > summary")],
  ["system fixes", `${SYS}/reviews`, "#reviewFlags", click("#reviewFlagsLink")],
  ["deleted trades", `${SYS}/reviews`, "main", click(".review-sidelinks button:nth-child(2)")],
  ["trade of his", `${SYS}/reviews`, ".review-panel", click("#reviewItems button[data-trade]")],
  ["talk", `${SYS}/reviews`, "#reviewTalk", async (page) => { await page.locator("#reviewItems button[data-trade]").first().click(); await page.locator("#reviewTalkOpen").click(); }],
  ["new trade", `${SYS}/reviews`, ".review-panel", click("#reviewNewBtn")],
  ["backtest trade", `${SYS}/backtest`, ".review-panel", click("#reviewItems button[data-backtest-id]")],
  ["forward trade", `${SYS}/forward`, ".review-panel", click("#reviewItems button[data-backtest-id]")],
  ["live trade", `${SYS}/live`, ".review-panel", async (page) => { const r = page.locator("#dayTable tbody tr[data-id]"); if (!(await r.count())) await page.locator("#dayTable .grp-toggle").first().click(); await r.first().click(); }],
];
async function layers(page, kind, list, report) {
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  for (const [label, url, root, open] of list.filter(([l]) => !process.env.LOOK_ONLY || l.includes(process.env.LOOK_ONLY))) for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(at(url)); await settled(page);
    const got = [];
    try {
      await open(page);
      await expect(page.locator(root).first()).toBeVisible();
      await settled(page);
      got.push(...await lookProblems(page, root), ...await layoutProblems(page, root, { noUpper: false, skip: SKIP }));
      // a window stays inside the screen on every side
      const box = await page.locator(root).first().evaluate((e) => (e.matches("dialog, [role=dialog]") ? e.getBoundingClientRect().toJSON() : null));
      if (box && (box.left < -1 || box.right > w + 1 || box.top < -1 || box.bottom > h + 1)) got.push(`leaves the window: ${JSON.stringify(box)}`);
    } catch (e) { got.push(`could not open: ${e.message.split("\n")[0]}`); }
    if (errors.length) got.push(...errors.splice(0).map((e) => `an error on the page: ${e}`));
    if (got.length) report.push({ page: `${kind} ${label}`, size: `${w}x${h}`, problems: got });
    if (process.env.NEXUS_SHOTS) await page.screenshot({ path: path.join(process.env.NEXUS_SHOTS, `${kind}-${label}-${w}x${h}.png`.replace(/[^\w.-]+/g, "-")) });
  }
}
test("every dialog, window and trade page of a full desk, every width", async ({ page, app }) => {
  test.setTimeout(1500000);
  await fillDesk(app, page);
  const report = [];
  await layers(page, "full", LAYERS, report);
  done(report, "look-layers");
});
test("the dialogs of a desk with nothing in it, every width", async ({ page }) => {
  test.setTimeout(900000);
  const report = [], open = ["notifications", "price alerts", "status panel", "choices", "log", "filters", "system fixes", "deleted trades", "new trade"];
  await layers(page, "empty", LAYERS.filter(([l]) => open.includes(l)), report);
  done(report, "look-layers-empty");
});

// the extremes: one of each, then thousands of rows
for (const [kind, opts] of [["one", { one: true }], ["thousands", { trades: 5000 }]]) test(`a desk with ${kind === "one" ? "one item of each" : "thousands of trades"}, every width`, async ({ page, app }) => {
  test.setTimeout(1200000);
  await fillDesk(app, page, opts);
  const report = [];
  await sweep(page, kind, [...SYSTEM, ["trials", "/trials"]], report);
  done(report, `look-${kind}`);
});
test("the Simulator, Search and the day playground, every width", async ({ page }) => {
  test.setTimeout(900000);
  const report = [];
  await sweep(page, "sim", [["simulator", "/"], ["simulator new", "/simulator/new"], ["search", "/search"], ["play", "/play"]], report);
  done(report, "look-sim");
});
test.describe("with the Simulator hidden", () => {
  test.use({ system: false, serverEnv: { NEXUS_SIMULATOR: "0" } });
  test("every page of the desk's own empty system, every width", async ({ page }) => {
    test.setTimeout(900000);
    const report = [];
    await sweep(page, "desk", [...SYSTEM.map(([l]) => [l, `/systems/c_nexusdesk/${l}`]), ["trials", "/trials"], ["help", "/help"], ["settings trading", "/settings/trading"]], report);
    done(report, "look-desk");
  });
});
// the server's answers held back, then refused: the page moves nothing when they come, and says in words what did not load
const DATA = /\/api\/(live|reviews|backtest|forward|accounts|statistics|setups|improve|trials)/;
test("a page whose answers are slow keeps its place, and one whose answers fail says so", async ({ page, app }) => {
  test.setTimeout(900000);
  await fillDesk(app, page);
  const report = [], pages = [...SYSTEM, ["trials", "/trials"]].filter(([l]) => !process.env.LOOK_ONLY || l.includes(process.env.LOOK_ONLY));
  await page.addInitScript(() => { window.__cls = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__cls.push({ v: e.value, at: (e.sources || []).slice(0, 3).map((s) => s.node && (s.node.id || s.node.className || s.node.nodeName)) }); }).observe({ type: "layout-shift", buffered: true }); });
  for (const mode of ["slow", "failed"]) {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route((u) => DATA.test(u.pathname), async (r) => { if (mode === "failed") return r.fulfill({ status: 500, contentType: "application/json", body: '{"error":"The desk could not read its file."}' }); await new Promise((ok) => setTimeout(ok, 1500)); await r.continue().catch(() => {}); });
    for (const [label, url] of pages) for (const [w, h] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(at(url), { waitUntil: "commit" });
      await page.waitForTimeout(1200);
      const shot = async (at2) => { if (process.env.NEXUS_SHOTS) await page.screenshot({ path: path.join(process.env.NEXUS_SHOTS, `${mode}-${label}-${w}x${h}-${at2}.png`.replace(/[^\w.-]+/g, "-")) }); };
      await shot("waiting");
      await page.waitForTimeout(mode === "slow" ? 4500 : 800);
      await shot("after");
      const got = [], moved = await page.evaluate(() => window.__cls || []), sum = moved.reduce((a, b) => a + b.v, 0);
      // Live keeps room for one open trade and one next. This desk holds five, so the detections under them step down once
      if (sum >= (label === "live" && w > 767 ? 0.02 : 0.001)) got.push(`moved while loading: ${sum.toFixed(4)} ${JSON.stringify(moved.filter((m) => m.v > 0.0005).slice(0, 4))}`);
      if (mode === "failed") {
        const text = await page.locator("main").innerText();
        if (!/could not|did not|does not answer|cannot|no answer|not load|try again/i.test(text)) got.push(`says nothing of the failure: ${text.replace(/\s+/g, " ").slice(0, 160)}`);
        if (/undefined|NaN|\[object|Error:/.test(text)) got.push(`raw words of the code: ${text.match(/.{0,40}(undefined|NaN|\[object|Error:).{0,40}/)[0]}`);
      }
      got.push(...await lookProblems(page, "body"));
      if (got.length) report.push({ page: `${mode} ${label}`, size: `${w}x${h}`, problems: got });
    }
  }
  done(report, "look-loading");
});
// the rules see each fault the first pictures showed, put back one by one (a check that never fails proves nothing)
test("each fault put back is found by its rule", async ({ page, app }) => {
  test.setTimeout(240000);
  await fillDesk(app, page);
  const FAULTS = [
    ["accounts", 390, "#main { width: 420px; }", /page scrolls sideways/],
    ["statistics", 390, "#main .rp-records-t th[scope=row] { white-space: nowrap; overflow: visible; }", /text over text|sideways/],
    ["forward trade", 1440, ".review-nums { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); } .review-nums > div { min-width: 0; }", /text over text/],
    ["backtest trade", 1440, ".review-detail { overflow-wrap: normal; }", /words cut at their panel|sideways/],
    ["trade of his", 1440, ".review-top .review-top-acts { gap: 4px; }", /controls 4px apart/],
    ["trade of his", 1024, ".review-chart { height: calc(100vh - var(--topbar-h, 49px) - 32px) !important; }", /page scrolls 2px/],
    ["choices one", 390, ".day-choices-open, .day-choices-form { grid-template-columns: auto; } .day-choices-form .dash-kv dd { overflow-wrap: normal; }", /leaves its panel|sideways|text cut/],
    ["log", 390, ".day-log-dlg .review-link { white-space: nowrap; }", /scrolls \d+px sideways/],
    ["statistics", 1440, "#main .rp-table td.num { text-align: left; }", /not at its column's right/],
  ];
  for (const [label, w, css, says] of FAULTS) {
    await page.setViewportSize({ width: w, height: w === 1024 ? 768 : 900 });
    const lay = LAYERS.find(([l]) => l === label), root = lay && /^#day/.test(lay[2]) ? lay[2] : "body";
    await page.goto(at(lay ? lay[1] : `${SYS}/${label}`)); await settled(page);
    if (lay) { await lay[3](page); await settled(page); }
    expect(await lookProblems(page, root), `${label} at ${w} before the fault`).toEqual([]);
    await page.addStyleTag({ content: css }); await page.waitForTimeout(150);
    expect((await lookProblems(page, root)).join("\n"), `${label} at ${w}: ${css}`).toMatch(says);
  }
});
test("a list that was not read never says 0 trades, its Try again looks like a button and reads it again", async ({ page, app }) => {
  await fillDesk(app, page);
  await page.route(/\/api\/reviews\/trades$/, (r) => r.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  for (const w of [1440, 390]) {
    await page.setViewportSize({ width: w, height: 844 });
    await page.goto(at(`${SYS}/reviews`));
    const again = page.locator("[data-review-reload]:visible");
    await expect(again).toHaveCount(1);
    await expect(page.locator("#reviewCount")).toHaveText("Not loaded");
    const look = await again.evaluate((e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return { edge: parseFloat(s.borderLeftWidth), wide: r.width < 200, tall: r.height >= 24 }; });
    expect(look).toEqual({ edge: 1, wide: true, tall: true });
  }
  await page.unrouteAll();
  await page.locator("[data-review-reload]:visible").click();
  await expect(page.locator("#reviewCount")).toContainText("24 trades");
});
// the gate, on a probe desk whose first load is under way (status-helpers.js, as gate.spec.js walks it)
test("the gate and its status panel while the desk is still loading, every width", async ({ page }) => {
  test.setTimeout(240000);
  const S = require("./status-helpers"), AT = Date.UTC(2026, 11, 13, 20, 10), w = S.makeWorld(), report = [];
  S.writeSettings(w, { paused: false }); S.writeHistory(w, S.everyCoin(AT - S.MIN));
  const release = await S.holdLoadLock(w);
  S.writeJob(w, { step: "map", done: 24, share: 0.31, current: "FARTCOIN", eta: AT + 112 * S.MIN, pace: { perHour: 12, over: "the whole step" } });
  const probe = await S.startProbe(w, AT);
  try {
    for (const [wide, high] of SIZES) for (const panel of [false, true]) {
      await page.setViewportSize({ width: wide, height: high });
      await page.goto(`${probe.url}/chart/BTC/1h`); await expect(page.locator("#gateTab")).toBeVisible(); await settled(page);
      if (panel) { await page.locator(".desk-status-btn").first().click(); await expect(page.locator("#statusPanel")).toBeVisible(); await settled(page); }
      const root = panel ? "#statusPanel" : "body", got = [...await lookProblems(page, root), ...await layoutProblems(page, root, { noUpper: false, skip: SKIP })];
      if (got.length) report.push({ page: panel ? "gate status" : "gate", size: `${wide}x${high}`, problems: got });
      if (process.env.NEXUS_SHOTS) await page.screenshot({ path: path.join(process.env.NEXUS_SHOTS, `gate${panel ? "-status" : ""}-${wide}x${high}.png`) });
    }
  } finally { await release(); await probe.stop(); S.removeWorld(w); }
  done(report, "look-gate");
});
test("the rail shows every item in a short window, folded and open", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 600 });
  for (const open of [false, true]) {
    await page.goto(at(`${SYS}/live`));
    await page.evaluate((o) => localStorage.setItem("nexusRail", o ? "full" : "icons"), open);
    await page.reload(); await settled(page);
    const rail = await page.locator("#rail").evaluate((e) => ({ hidden: e.scrollHeight - e.clientHeight, foot: document.getElementById("railFold").getBoundingClientRect().bottom <= innerHeight }));
    expect(rail, open ? "open" : "folded").toEqual({ hidden: 0, foot: true });
    if (process.env.NEXUS_SHOTS) await page.screenshot({ path: path.join(process.env.NEXUS_SHOTS, `rail-${open}.png`) });
  }
});
