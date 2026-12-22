// What the Simulator's browser tests share (simulator.spec.js, simulator-day.spec.js): a request made by hand, one readable
// day with its real candles, a simulation made in one request with its first day, and the wait for a day's chart.
const path = require("path");
const { execFileSync } = require("child_process");
const { expect, ASOF, seedReadable, expectNoViolations } = require("./fixtures");
const { COINS } = require("../engine/markets.js");
const fs = require("fs");
const DH = require("../tools/data-home.js");

// The specs that read real ALGO days of 2024 (oneDay) read them from this computer's Kraken history and market map, read
// only: a test server never writes them (NEXUS_HISTORY=0) and never touches a backup set (desk_backup.KEEPER is None).
// Said here, never by default (2026-12-09: the fixtures point every test server at an empty history of its own). Where
// there is no history (CI), the spec is skipped and says why. Moving them to a made up history is simulator work.
const MACHINE_HISTORY = { NEXUS_KRAKEN_DB: DH.historyDb(), NEXUS_MAP_DB: path.join(DH.DATA_HOME, "market-map.sqlite") };
const NO_HISTORY = !fs.existsSync(MACHINE_HISTORY.NEXUS_KRAKEN_DB);
const NO_HISTORY_WHY = "needs this computer's Kraken history (real ALGO days of 2024): none here";

const api = (page, method, p, body, headers = {}) => page.evaluate(async ([m, u, b, h]) => {
  const r = await fetch(u, { method: m, headers: { "Content-Type": "application/json", ...h }, body: b === undefined ? undefined : JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, p, body, headers]);

// every market counted, one readable day: ALGO on the 8th of January 2024, its real candles in the test's own store. A course
// deals from all his markets, so that day is the one it can deal
function oneDay(app) {
  seedReadable(app, { ...Object.fromEntries(COINS.map((c) => [c, []])), ALGO: ["2024-01-08"] });
  execFileSync("python", [path.join(__dirname, "seed-candles.py"), app.dir, "ALGO", "2024-01-08"], { stdio: "pipe" });
}

// what the New simulation form says now, read at once: "refused" when it shows why, "" otherwise or once the form is gone
const refusedNow = (page) => page.evaluate(() => ((document.getElementById("simNewErr") || {}).textContent ? "refused" : "")).catch(() => "");
// a simulation made on the page: its name, then Next through windows, style and markets to the summary, then Create. Its
// page opens, and Trade day 1 deals its first day unless { trade: false }
async function createOnPage(page, name, { trade = true } = {}) {
  await page.locator("#simNewName").fill(name);
  const go = page.locator("#simNewGo");
  for (let i = 0; i < 5 && (await go.textContent()) !== "Create"; i++) {
    const was = await page.locator("#simStepH").textContent();
    await go.click();
    if ((await page.locator("#simNewErr").textContent()) !== "") return; // a step refused: the caller reads why
    await expect(page.locator("#simStepH")).not.toHaveText(was);
  }
  // fix-003: the create request's own time and answer, to tell a slow server from a slow page
  const t0 = Date.now();
  const answered = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/v1/courses" && r.request().method() === "POST", { timeout: 90000 })
    .then((r) => ({ status: r.status(), ms: Date.now() - t0 })).catch(() => ({ status: "none", ms: Date.now() - t0 }));
  await go.click();
  // its page opens, or the form says why it was refused
  // read at once, never waiting on the form: once the page opens the form is gone, and a wait on its line never ended
  // (CI, 10 December 2026: the simulation's page was open, the poll timed out)
  const where = () => (/\/simulator\/c_[a-z0-9]+$/.test(new URL(page.url()).pathname) ? "page" : refusedNow(page));
  // the server's answer under the load of three workers: as long as the other server-bound waits (openDay), never the
  // default 10 s, which failed now and then right after a heavy browser file (fix-003)
  try {
    await expect.poll(where, { timeout: 30000 }).not.toBe("");
  } catch (e) {
    // fix-003: a Create that led nowhere now and then. Say what the page held, so the cause names itself
    const state = await page.evaluate(() => ({
      url: location.pathname, step: (document.querySelector("#simStepH") || {}).textContent, go: (document.querySelector("#simNewGo") || {}).textContent,
      goState: document.querySelector("#simNewGo") && document.querySelector("#simNewGo").getAttribute("aria-disabled"), err: (document.querySelector("#simNewErr") || {}).textContent,
      name: (document.querySelector("#simNewName") || {}).value,
    })).catch((x) => ({ error: String(x) }));
    state.create = await answered;
    throw new Error(`${e.message}\ncreateOnPage(${name}) left the page as: ${JSON.stringify(state)}`);
  }
  if ((await where()) === "refused") return;
  if (trade) await page.locator("#simulatorBody .sim-head [data-deal]").click();
}

// a simulation made in one request, its first day dealt: { cid, rid, round }
async function newCourse(page, name = "Teaching") {
  const c = await api(page, "POST", "/api/v1/courses", { name, style: "day" }, { "Idempotency-Key": `${name}-new` });
  expect(c.status, JSON.stringify(c.body)).toBe(201);
  const r = await api(page, "POST", `/api/v1/courses/${c.body.id}/rounds`, { kind: "blind" }, { "Idempotency-Key": `${name}-day` });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return { cid: c.body.id, rid: r.body.id, round: r.body };
}

// a day open in the page: its panel painted and the shared chart's replay standing at the day's moment
async function openDay(page, cid, rid) {
  await page.goto(`/simulator/${cid}/days/${rid}?asof=${ASOF}`);
  await expect(page.locator("#sdWhen")).not.toHaveText(/^\s*$/);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.day && ChartView.chart.replay.state().on && ChartView.chart.state.bars.length > 0, null, { timeout: 30000 });
}

// a day with one trade, ended: a long placed at the price of the day's moment, the day moved to its last minute, the
// trade submitted and the day ended. Returns the day as the server says it then
async function endedDay(page, cid, rid, round) {
  const base = `/api/v1/courses/${cid}/rounds/${rid}`, k = (s) => ({ "Idempotency-Key": `${rid}-${s}` });
  const c = (await api(page, "GET", `${base}/candles?tf=15m&from=${round.moment - 7200000}&to=${round.moment}`)).body;
  const last = c.candles.length ? c.candles[c.candles.length - 1][4] : c.forming[4];
  const p = await api(page, "POST", `${base}/positions`, { side: "long", stop: last * 0.995, target: last * 1.01, at: round.moment }, k("p"));
  expect(p.status, JSON.stringify(p.body)).toBe(201);
  expect((await api(page, "POST", `${base}/moves`, { to: round.end }, k("end"))).status).toBe(200);
  expect((await api(page, "POST", `${base}/positions/${p.body.positions[0].id}/submit`, {}, k("s"))).status).toBe(200);
  const e = await api(page, "POST", `${base}/end`, {}, k("e"));
  expect(e.status, JSON.stringify(e.body)).toBe(200);
  return e.body;
}

const LONDON = "London took the Asia low and closed back above it, so I wanted the 15m gap.";
const TREND = "The 4H is up and the price came back to the daily level.";
// a run of trades on the one readable day: plans far from the price, each told, cancelled and submitted. Returns their ids
// With { cid, prefix } the trades go on that simulation's first day (or { rid }'s), their keys named by the prefix
async function scripted(page, sides, opts = {}) {
  let cid, rid, round;
  if (opts.cid) {
    cid = opts.cid;
    rid = opts.rid || (await api(page, "GET", `/api/v1/courses/${cid}/rounds`)).body.rounds[0].id;
    round = (await api(page, "GET", `/api/v1/courses/${cid}/rounds/${rid}`)).body;
  } else ({ cid, rid, round } = await newCourse(page, "Teaching"));
  const base = `/api/v1/courses/${cid}/rounds/${rid}`;
  const c = (await api(page, "GET", `${base}/candles?tf=15m&from=${round.moment - 7200000}&to=${round.moment}`)).body;
  const last = c.candles.length ? c.candles[c.candles.length - 1][4] : c.forming[4];
  const ids = [];
  for (const [i, [side, story]] of sides.entries()) {
    const f = side === "long" ? 1 : -1, k = (s) => ({ "Idempotency-Key": `${opts.prefix || "t"}${i}-${s}` });
    const p = await api(page, "POST", `${base}/positions`, { side, entry: last * (1 - 0.2 * f), stop: last * (1 - 0.3 * f), target: last * (1 + 0.2 * f), at: round.moment }, k("p"));
    expect(p.status, JSON.stringify(p.body)).toBe(201);
    const pid = p.body.positions[p.body.positions.length - 1].id;
    expect((await api(page, "POST", `${base}/talk`, { id: pid, words: story }, k("t"))).status).toBe(201);
    expect((await api(page, "POST", `${base}/positions/${pid}/cancel`, { why: "Not this time.", at: round.moment }, k("x"))).status).toBe(200);
    expect((await api(page, "POST", `${base}/positions/${pid}/submit`, {}, k("s"))).status).toBe(200);
    ids.push(pid);
  }
  return { cid, rid, ids, base };
}
const readTrades = (page, base, ids) => Promise.all(ids.map((pid, i) => api(page, "POST", `${base}/positions/${pid}/read`, {}, { "Idempotency-Key": `rd-${pid}` })));

const KEEP = ["You trade when London", "Your stop", "Your entry", "Your target", "You call it off"];
const post = (page, p, body, key) => api(page, "POST", p, body, { "Idempotency-Key": key });

// a setup taught on a simulation's first day (e2e/simulator-check.spec.js, simulator-scout.spec.js), its conditions kept, settled and locked: its id
async function lockedSetup(page) {
  const { cid, rid, ids, base } = await scripted(page, [["long", LONDON], ["long", LONDON], ["long", LONDON], ["long", TREND]]);
  await readTrades(page, base, ids);
  const c = `/api/v1/courses/${cid}`;
  let how = (await post(page, `${c}/how/read`, {}, "rd1")).body;
  for (const [i, start] of KEEP.entries()) {
    const lid = how.lines.find((x) => x.words.startsWith(start)).id;
    expect((await post(page, `${c}/lines/${lid}/keep`, {}, `k${i}`)).status).toBe(200);
    expect((await post(page, `${c}/lines/${lid}/condition`, {}, `c${i}`)).status).toBe(200);
    expect((await post(page, `${c}/lines/${lid}/condition/keep`, {}, `ck${i}`)).status).toBe(200);
  }
  const sid = how.setups.find((s) => s.status === "proposed" && s.side === "long").id;
  expect((await post(page, `${c}/setups/${sid}/name`, {}, "n0")).status).toBe(422); // a name is his: never empty
  expect((await post(page, `${c}/setups/${sid}/name`, { name: "London sweep long" }, "n1")).status).toBe(200);
  const later = await scripted(page, [["long", LONDON], ["long", LONDON]], { cid, prefix: "later" });
  await readTrades(page, base, later.ids);
  for (const [i, pid] of later.ids.entries()) expect((await post(page, `${base}/positions/${pid}/point`, { to: sid }, `pt${i}`)).status).toBe(200);
  expect((await post(page, `${c}/how/read`, {}, "rd2")).status).toBe(200);
  expect((await post(page, `${c}/setups/${sid}/settle`, {}, "st")).status).toBe(200);
  const lock = await post(page, `${c}/setups/${sid}/lock`, {}, "lk");
  expect(lock.status, JSON.stringify(lock.body)).toBe(200);
  const r = (await api(page, "GET", base)).body;
  expect((await post(page, `${base}/moves`, { to: r.end }, "m-end")).status).toBe(200);
  expect((await post(page, `${base}/end`, {}, "e1")).status).toBe(200);
  return { cid, rid, sid };
}

const day = async (page, cid, rid) => (await api(page, "GET", `/api/v1/courses/${cid}/rounds/${rid}`)).body;

// an idea's events written into its simulation's log as the server writes them: a card read into a condition, and three
// examples (the search's own tests find them, tests/idea-examples.test.js)
// counted: the windows a session serves from, [[coin, t]], written as the count writes them (PLAN.md Chapter 4)
function writeIdea(app, cid, { confirmed = false, condition, counted } = {}) {
  const fs = require("fs"), path = require("path");
  const file = path.join(app.dir, "simulator", cid, "events.jsonl");
  let n = fs.readFileSync(file, "utf8").trim().split("\n").length;
  const ev = (type, data) => JSON.stringify({ n: ++n, id: `x${n}`, type, v: 1, at: Date.now(), berlin: "2027-12-01 10:00", key: `hand-${n}`, data }) + "\n";
  const card = { name: "London takes Asia", condition: [{ part: "context", words: "London takes the Asia low" }], why: "", expect: "", drop_if: "", window: { opens: "", expires: "" }, questions: [] };
  const cond = condition || { steps: [{ checks: [{ ref: { fact: "session" }, is: "London" }] }] };
  const t = Date.UTC(2024, 0, 9, 8, 5);
  const cases = [
    { coin: "ALGO", t, kind: "clear", date: "2024-01-09" },
    { coin: "BTC", t: t + 86400000, kind: "near", failed: 0, step: 0, check: 0, date: "2024-01-10" },
    { coin: "ETH", t: t + 2 * 86400000, kind: "edge", date: "2024-01-11" },
  ];
  const verdicts = cases.map((x) => ({ coin: x.coin, t: x.t, kind: x.kind, yes: x.kind !== "near", why: "as the system says", agree: true }));
  fs.appendFileSync(file, ev("idea.said", { idea: "i1", window: "london", words: "London takes the Asia low" })
    + ev("idea.carded", { idea: "i1", card })
    + ev("idea.conditioned", { idea: "i1", card: 1, parts: [{ part: "context", words: "x", condition: cond, said: "x", gap: null }], setup: { bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5, 6, 7] }, steps: cond.steps }, problems: [], words: "First, the window is London.", broken: [] })
    + ev("idea.examples", { idea: "i1", condition: 1, reading: 1, cases: [
      { coin: "ALGO", t, kind: "clear", date: "2024-01-09" },
      { coin: "BTC", t: t + 86400000, kind: "near", failed: 0, step: 0, check: 0, date: "2024-01-10" },
      { coin: "ETH", t: t + 2 * 86400000, kind: "edge", date: "2024-01-11" },
    ] })
    + (confirmed ? ev("idea.judged", { idea: "i1", condition: 1, reading: 1, verdicts, agreed: 8, of: 8, confirmed: true }) : "")
    + (counted ? ev("idea.counted", { idea: "i1", condition: 1, enough: {}, parts: {
      study: { windows: counted.length, days: counted.length, weeks: 1, a_week: counted.length, by_year: {}, by_market: {}, by_weekday: {}, a_day: 1, moments: counted },
      check: { windows: 0, days: 0, weeks: 0, a_week: null }, exam: { windows: 0, days: 0, weeks: 0, a_week: null } } }) : ""));
}

// what the system says of each example shown now, read from the simulation's log: the page keeps it hidden until he
// judged them, so a test that answers as he would after looking reads it here
function exampleKinds(app, cid, idea = "i1") {
  const fs = require("fs"), path = require("path");
  const lines = fs.readFileSync(path.join(app.dir, "simulator", cid, "events.jsonl"), "utf8").trim().split(/\r?\n/).map((l) => JSON.parse(l));
  const last = lines.filter((e) => e.type === "idea.examples" && e.data.idea === idea).pop();
  return last ? last.data.cases.map((x) => x.kind) : [];
}

// axe on a Simulator page as the trader reaches its last controls: scrolled to its end. The status line (master's block H)
// stays at the window's foot over a page that scrolls, so mid page it lies over the controls under it, and axe counts a
// control it covers as too small. At the end the line sits under the page and covers nothing. The scroll is put back.
async function axeAtEnd(page, label) {
  const y = await page.evaluate(() => { const y = scrollY; window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }); return y; });
  // the top bar stays over a scrolled page the same way, and half covers whatever lies there (a button of the chart's rail): it
  // scrolls along while axe looks, in the same place of the page
  const stay = await page.addStyleTag({ content: ".topbar { position: relative !important; }" });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await expectNoViolations(page, label);
  await stay.evaluate((e) => e.remove());
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), y);
}

module.exports = { MACHINE_HISTORY, NO_HISTORY, NO_HISTORY_WHY, axeAtEnd, api, post, oneDay, newCourse, openDay, day, endedDay, scripted, readTrades, lockedSetup, LONDON, TREND, createOnPage, refusedNow, writeIdea, exampleKinds };
