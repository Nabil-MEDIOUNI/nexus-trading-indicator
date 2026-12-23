// A filled desk for the look's tests (look-sweep.spec.js): every list and every figure of the platform has something to show.
// Made up trades of many markets, sides, lengths and results, written into the test server's own folder, never the
// trader's. The same numbers every run (a seeded draw), so a fault found once is found again.
const fs = require("fs");
const path = require("path");
const { ASOF, SYS, seedReviewTrades } = require("./fixtures");
const { spawnSync } = require("child_process");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const COINS = ["ALGO", "BTC", "ETH", "SOL", "XRP", "ADA", "DOGE", "AVAX", "LINK", "PEPE"];
const PRICE = { ALGO: 0.0968, BTC: 118432.5, ETH: 4321.55, SOL: 212.34, XRP: 2.7431, ADA: 0.8123, DOGE: 0.2412, AVAX: 31.07, LINK: 22.481, PEPE: 0.00001042 };
const ZONES = ["London", "NYAM", "NYPM", "Out1", "Out2"];
// a word with no space and a very long name: the two shapes that break a column
const LONG_WORD = "Londonsweepandreclaimwithoutasinglespaceinthewholename";
const FAMILIES = [
  "London: Asia high or low break",
  "After London: London high or low reversal",
  "NY AM: London low break",
  "NY PM: AM high reversal with a very long name that says every step the setup waits for before it enters",
  LONG_WORD,
];
// a small seeded draw (mulberry32): the same trades every run
function draw(seed) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// one closed trade k steps back from `end`
function closed(source, k, rnd, end) {
  const coin = COINS[Math.floor(rnd() * COINS.length)], side = rnd() < 0.5 ? 1 : -1, p = PRICE[coin] * (0.9 + rnd() * 0.2);
  const at = end - Math.floor((k + rnd()) * (source === "live" ? 14 : 9) * HOUR), at15 = at - (at % (15 * MIN));
  const mins = [12, 45, 90, 400, 1500, 4300][Math.floor(rnd() * 6)], won = rnd() < 0.48, target = 1 + Math.round(rnd() * 30) / 10;
  const R = k % 37 === 0 ? 0 : won ? target : -1;
  const px = (x) => Number(x.toPrecision(6));
  return { id: `${source}|${coin}|${at15}|k${k}`, coin, tf: rnd() < 0.7 ? "5m" : "15m", side, kz: ZONES[Math.floor(rnd() * ZONES.length)], setup: `${FAMILIES[Math.floor(rnd() * FAMILIES.length)]}, 5m entry, stop past the sweep, 1.5R`,
    orderAt: at15, touchAt: at15 - 10 * MIN, entry: px(p), stop: px(p * (1 - side * 0.01)), target: px(p * (1 + side * 0.01 * target)), result: { exit: R === 0 ? "time" : won ? "target" : "stop", R, at: at15 + mins * MIN },
    facts: [{ t: at15 - 10 * MIN, text: "The window took the Asia low" }, { t: at15, text: "Price closed back above it" }], ...(source === "live" ? { live: { state: "closed", since: at15 } } : {}) };
}
// Live's rows at the moment the page shows: a trade in each state, one of them with the longest name
function liveNow() {
  const row = (o) => ({ tf: "5m", side: 1, kz: "London", touchAt: ASOF - 30 * MIN, orderAt: ASOF - 30 * MIN, facts: [{ t: ASOF - 30 * MIN, text: "The window took the Asia low" }], entry: null, stop: null, target: null, ...o });
  const plan = (p) => ({ level: p, entry: p * 1.002, stop: p * 0.99, target: p * 1.02, expected: true });
  return [
    row({ id: "live|ALGO|now|open", coin: "ALGO", setup: `${FAMILIES[0]}, 5m entry`, orderAt: ASOF - 2 * HOUR, entry: 0.0968, stop: 0.0958, target: 0.0995, live: { state: "active", since: ASOF - 2 * HOUR } }),
    row({ id: "live|BTC|now|open", coin: "BTC", side: -1, setup: `${FAMILIES[3]}, 5m entry`, orderAt: ASOF - HOUR, entry: 118432.5, stop: 119000.1, target: 116200.7, live: { state: "active", since: ASOF - HOUR } }),
    row({ id: "live|ETH|now|wait", coin: "ETH", setup: `${FAMILIES[1]}, 5m entry`, entry: 4321.55, stop: 4290.05, target: 4401.25, live: { state: "entry", since: ASOF - 10 * MIN } }),
    row({ id: "live|SOL|now|form", coin: "SOL", setup: `${FAMILIES[2]} (forming)`, orderAt: ASOF + 5 * MIN, plan: plan(212.34), live: { state: "forming", since: ASOF - 5 * MIN } }),
    row({ id: "live|PEPE|now|form", coin: "PEPE", side: -1, setup: `${LONG_WORD} (forming)`, orderAt: ASOF + 10 * MIN, plan: plan(0.00001042), live: { state: "forming", since: ASOF - 5 * MIN } }),
    row({ id: "live|XRP|now|near", coin: "XRP", setup: `${FAMILIES[0]} (forming)`, orderAt: ASOF + 5 * MIN, plan: plan(2.7431), live: { state: "near", since: ASOF - 2 * MIN } }),
    row({ id: "live|ADA|now|gone", coin: "ADA", setup: `${FAMILIES[0]} (forming)`, orderAt: ASOF - 20 * MIN, live: { state: "expired", since: ASOF - 40 * MIN, expiredAt: ASOF - 15 * MIN, why: "The window ended before price closed back above the level it took" } }),
  ];
}
const LONG_TEXT = "The sweep took the Asia low early in the window, then the candle closed back above it. ".repeat(6).trim();
// his own trades in Reviews: a win, a loss, one still open, one locked, one flagged, long names and a long talk
function reviews(n = 24) {
  const rnd = draw(7), AT = ASOF - 4 * HOUR - ((ASOF - 4 * HOUR) % (15 * MIN));
  return Array.from({ length: n }, (_, k) => {
    const side = k % 3 === 0 ? -1 : 1, at = AT - k * 45 * MIN, res = k % 4 === 3 ? undefined : { exit: k % 2 ? "stop" : "target", R: k % 2 ? -1 : 1 + Math.round(rnd() * 20) / 10, at: at + 62 * MIN, mins: 62 };
    return { id: `mine|${at}|f${k}`, coin: "ALGO", tf: "15m", side, entryTime: at, entry: 0.0968, stop: side === 1 ? 0.0955 : 0.0981, target: side === 1 ? 0.099 : 0.0946,
      name: k === 1 ? "A very long name of a trade that says the whole story of the day before it even opens" : k === 2 ? LONG_WORD : k % 5 === 0 ? "London sweep" : "", grade: ["A", "B", "C", null][k % 4], tags: k % 6 === 0 ? ["sweep", "news", LONG_WORD] : [],
      ...(res ? { result: res, locked: true } : {}), ...(k % 4 === 1 ? { submitted: true, submittedAt: at + 2 * HOUR } : {}),
      dialog: k === 0 ? [{ id: "a", from: "trader", text: "the sweep", at }, { id: "c1", from: "claude", text: LONG_TEXT, at, system: [{ clock: "05:00", text: "The sweep check misses the Asia low taken at 05:00" }, { clock: "05:30", text: "The trigger check misses the 15m CHoCH up at 05:30" }] }, { id: "b", from: "trader", text: LONG_WORD.repeat(3), at }, { id: "d", from: "claude", text: "Done.", done: "I have what I need.", wrapped: true, at }] : [] };
  });
}
function write(app, name, body) { const p = path.join(app.dir, "reviews", name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof body === "string" ? body : JSON.stringify(body)); }

// a trial at every step, made by the runner itself, its result files written as the runner writes them
function trials(app) {
  const TOOL = path.join(__dirname, "..", "tools", "trial.js"), home = path.join(app.dir, "trials"), tmp = path.join(app.dir, "trial-in"), T = Date.UTC(2026, 8, 19, 6, 20);
  fs.mkdirSync(tmp, { recursive: true });
  const card = (name, said) => ({ name, said, why: "The stops under the Asia low are taken by London, and price comes back for the buyers who sold there.", setup: { side: "long", bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5] }, steps: [{ checks: [{ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, exists: true }] }], entry: { at: "close" }, stop: { ref: { fact: "price" }, pct: -0.3 }, target: { r: 2 }, cancel: [] } });
  fs.writeFileSync(path.join(tmp, "bar.json"), JSON.stringify({ rules: { oneAtATime: true, dayStopR: 1, maxDay: 5, maxSide: 3, hours: { from: "08:00", to: "22:00" } } }));
  const run = (...a) => { const r = spawnSync(process.execPath, ["--no-warnings", TOOL, ...a], { env: { ...process.env, NEXUS_TRIALS_DIR: home }, encoding: "utf8", windowsHide: true }); if (r.status !== 0) throw new Error(r.stderr); };
  const make = (id, c, bar) => { fs.writeFileSync(path.join(tmp, "card.json"), JSON.stringify(c)); run("new", id, path.join(tmp, "card.json")); if (bar) run("bar", id, path.join(tmp, "bar.json")); return (name, body) => fs.writeFileSync(path.join(home, id, name), JSON.stringify(body)); };
  const rnd = draw(3), list = (n, from) => Array.from({ length: n }, (_, i) => { const R = rnd() < 0.5 ? 2 : -1; return { coin: COINS[i % COINS.length], side: "long", formed: from + i * DAY, filled: from + i * DAY, entry: 100, stop: 99.7, target: 100.6, exit: R > 0 ? "target" : "stop", R, at: from + i * DAY + 40 * MIN, mins: 40 }; });
  const numbers = (l) => ({ passed: true, trades: l.length, days: l.length, won: l.filter((t) => t.R > 0).length, winRate: 0.5, R: 0.5, random: { R: 0.02, beat: 99, sets: 100, diff: 0.48, tDays: 3.1 }, range: { of: 90, low: 0.1, high: 0.9 }, deflatedSharpe: { value: 0.97, tries: 1 }, apart: { thin: 1, open: 0, openValuedR: 0, purged: 2, notFilled: 0, under1R: 0 }, reasons: [], list: l });
  make("fresh", card("Only a card yet", "Buy the low."), false);
  make("long-card", card(`A very long name ${LONG_WORD}`, LONG_TEXT), true);
  const put = make("full", card("The London sweep", "Buy when London takes the Asia low early and closes back above it."), true);
  put("examples.json", { list: Array.from({ length: 10 }, (_, i) => ({ n: i + 1, coin: COINS[i], t: T + i * DAY, kind: i % 2 ? "hard" : "clear" })) });
  put("answers.json", { 1: { answer: "yes", why: LONG_TEXT, at: T }, 2: { answer: "no", why: "No close back above it", at: T } });
  put("count.json", { passed: true, windows: 12400, marketDays: 3300, reasons: [], young: {} });
  put("study.json", numbers(list(120, T))); put("check.json", numbers(list(40, T + 200 * DAY)));
  const acct = { start: T, end: null, trades: list(30, T).map((t, i) => ({ exitAt: t.at, pnlPct: i % 3 ? 0.6 : -1 })) };
  put("accounts.json", { passed: true, reasons: [], real: { trades: 40, taken: 30, passed: 1, failed: 0, unfinished: 1, payouts: 0, accounts: [acct] }, shuffled: { runs: 20, passed: 12, failed: 3, unfinished: 5, payouts: 4, daysToPass: { p10: 9, p50: 15, p90: 31 }, worstPct: -4.2 }, proof: { refused: { hours: 3, open: 2, maxDay: 1, maxSide: 0, dayStop: 1 }, dayStops: 1, drawn: [{ id: "03|XRP", coin: "XRP", side: 1, orderAt: T, entry: 100, stop: 99.7, target: 100.6, R: -1, at: T + HOUR }] } });
}

// The filled desk: hundreds of trades, several accounts in every state, reviews, alerts, trials, a day's log, long settings.
// `trades` is how many backtest trades (thousands for the stress), `one` a desk with one item of each only.
async function fillDesk(app, page, { trades = 400, one = false } = {}) {
  const post = async (url, body) => { const r = await fetch(app.url + url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${url}: ${r.status} ${await r.text()}`); return r.json(); };
  const rnd = draw(1), end = ASOF - 6 * HOUR, start = ASOF - 170 * DAY;
  const back = Array.from({ length: one ? 1 : trades }, (_, k) => closed("found", k + 1, rnd, end)), fwd = Array.from({ length: one ? 1 : 160 }, (_, k) => closed("live", k + 1, rnd, end));
  // his word that he took the forward trades: only those play in his accounts (server/live_choices.py, live_shown.py)
  await post("/api/settings", { riskPct: 1, account: { count: one ? 1 : 3, startAt: start } });
  const live = one ? fwd.concat(liveNow().slice(0, 1)) : fwd.concat(liveNow());
  write(app, "live-shown.json", Object.fromEntries(live.map((t) => [t.id, t.touchAt])));
  write(app, "live-choices.json", fwd.concat(one ? [] : liveNow().slice(0, 1)).map((t, i) => ({ id: t.id, choice: "take", reason: "Clean setup", note: i % 9 ? "" : LONG_TEXT.slice(0, 180), at: t.touchAt, late: false, account: null, facts: {}, record: null })));
  await post("/api/backtest/trades/import", { trades: back, source: "backtest" });
  await post("/api/backtest/trades/import", { trades: live, source: "live" });
  seedReviewTrades(app, reviews(one ? 1 : 24));
  const rv = reviews(1)[0];
  write(app, "system-notes.json", [
    { at: "2026-09-18T08:00:00", trade: rv.id, t: rv.entryTime, clock: "05:00", text: "The sweep check misses the Asia low taken at 05:00", status: "fixed", fix: "the sweep reads the touch" },
    { at: "2026-09-18T08:00:00", trade: rv.id, t: rv.entryTime, clock: "05:30", text: "The trigger check misses the 15m CHoCH up at 05:30", status: "open", msg: "c1" }]);
  const now = Date.now(), alerts = (one ? ["ALGO"] : COINS).map((coin, i) => ({ id: `alert|${i}`, coin, price: PRICE[coin] * 1.01, name: i === 1 ? "The high of last week, where the sellers came in twice" : i === 2 ? LONG_WORD : "", createdAt: now - i * HOUR, firedAt: i % 3 === 2 ? now - i * MIN : null, firedPrice: i % 3 === 2 ? PRICE[coin] * 1.01 : null }));
  fs.writeFileSync(path.join(app.dir, "alerts.json"), JSON.stringify(alerts));
  write(app, "live-moments.jsonl", Array.from({ length: one ? 1 : 40 }, (_, i) => JSON.stringify({ t: ASOF - i * 7 * MIN, id: `m${i}`, coin: COINS[i % 10], side: i % 2 ? 1 : -1, family: FAMILIES[i % 5], kind: i % 3 ? "forming" : "ended", text: i % 3 ? "Started forming" : "Ended without a trade: the window closed" })).join("\n") + "\n");
  if (!one) trials(app);
  // the notifications live in the browser
  const inbox = (one ? [0] : Array.from({ length: 30 }, (_, i) => i)).map((i) => ({ id: `n${i}`, kind: ["forming", "entry", "won", "lost", "alert", "expired"][i % 6], text: i === 1 ? LONG_WORD : `${COINS[i % 10]} ${["sets up", "waits for its entry", "won 1.5R", "lost 1R", "reached 0.0982", "ended without a trade"][i % 6]}`, detail: i % 4 ? FAMILIES[i % 5] : "", href: "/live", at: ASOF - i * 3 * HOUR, seen: i > 2, read: i > 5 }));
  await page.addInitScript((v) => { try { localStorage.setItem("nexusInbox", v); } catch (e) { /* storage blocked */ } }, JSON.stringify(inbox));
  return { back, fwd, live };
}

module.exports = { fillDesk, reviews, closed, draw, liveNow, FAMILIES, LONG_WORD, LONG_TEXT, COINS, SYS };
