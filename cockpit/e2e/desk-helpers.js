// What the desk's browser tests share (the desk-*.spec.js files): the seeded Live and Backtest trades, the way home, the
// address and the rail's current item, an Improve page with everything on it and the account's settings.
const { expect, ASOF, SYS } = require("./fixtures");

const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000);
// a card counts a trade whose order lies inside its window today (the today cohort): the open trade is London's, two hours ago
const OPEN_AT = ASOF - 2 * 3600000 - ((ASOF - 2 * 3600000) % 900000);
const FAM = "After London: London high or low reversal";
const live = (o) => ({ coin: "ALGO", tf: "5m", side: -1, kz: "Out1", touchAt: AT, facts: [{ t: AT, text: "The window took the London high" }], ...o });
const SEED = {
  open: live({ id: "live|ALGO|a|1|-1", kz: "London", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: OPEN_AT, touchAt: OPEN_AT - 900000, entry: 0.0968, stop: 0.0978, target: 0.0953, live: { state: "active", since: OPEN_AT } }),
  forming: live({ id: "live|ALGO|b|2|1", side: 1, kz: "London", setup: "London: Asia high or low break (forming)", orderAt: OPEN_AT + 900000, touchAt: OPEN_AT + 900000, entry: null, stop: null, target: null, live: { state: "forming", since: OPEN_AT + 900000 } }),
  won: live({ id: "live|ALGO|c|3|-1", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: AT - 86400000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: AT - 80000000 }, live: { state: "closed", since: AT - 86400000 } }),
  // a forming row of a family without any record: Live shows only the setups it knows
  unknown: live({ id: "live|ALGO|u|5|1", side: 1, kz: "NYAM", setup: "Some new setup (forming)", orderAt: AT + 600000, entry: null, stop: null, target: null, live: { state: "forming", since: AT + 600000 } }),
  // the same trade seen by another variant of the family: one row
  twin: live({ id: "live|ALGO|d|3|-1", setup: `${FAM}, 15m entry, stop past the sweep, 1.5R`, orderAt: AT - 86400000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: AT - 80000000 }, live: { state: "closed", since: AT - 86400000 } }),
};
const BACK = [0, 1].map((i) => ({ id: `found|ALGO|${AT - (i + 2) * 86400000}|bt${i}`, coin: "ALGO", tf: "5m", side: 1, kz: "London", setup: "London: Asia high or low break, 5m entry, stop past the swing, 1.5R", orderAt: AT - (i + 2) * 86400000, touchAt: AT - (i + 2) * 86400000, entry: 0.095, stop: 0.094, target: 0.0965, result: { exit: i ? "stop" : "target", R: i ? -1 : 1.5, at: AT - (i + 2) * 86400000 + 3600000 }, facts: [] }));

async function seed(page) {
  const post = (body) => page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), body);
  expect(await post({ trades: Object.values(SEED), source: "live" })).toBe(200);
  expect(await post({ trades: BACK, source: "backtest" })).toBe(200);
}
// Live shows a trade as a proposal before it enters, so he can confirm it after (server/live_shown.py). The live list
// `rows` is put in with the trades `ids` setting up first, read once as Live reads it, then put back as it is
async function shownFirst(page, rows, ids) {
  const post = (trades) => page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades, source: "live" });
  const setUp = (f) => ({ ...f, entry: null, stop: null, target: null, result: null, plan: { level: f.entry, entry: f.entry, stop: f.stop, target: f.target, expected: true }, live: { state: "forming", since: f.orderAt - 600000 } });
  expect(await post(rows.map((f) => (ids.includes(f.id) ? setUp(f) : f)))).toBe(200);
  expect(await page.evaluate(() => fetch("/api/backtest/trades?live=1&brief=1").then((r) => r.status))).toBe(200);
  expect(await post(rows)).toBe(200);
}
async function home(page) { await page.goto(`${SYS}/live?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible(); }
const path = (page) => page.evaluate(() => decodeURIComponent(SystemPath.path())); // the address as the page's code knows it (system-path.js)
const current = (page) => page.locator('#rail [aria-current="page"]');

// the Improve page with three setups' records
const IMPROVE_FULL = {
  families: [
    { family: "London: Asia high reversal", rank: 1, backtest: { n: 412, won: 251, R: 120.5 }, forward: { n: 34, won: 12, R: -4 } },
    { family: "NY AM: London low break", rank: 2, backtest: { n: 230, won: 131, R: 66 }, forward: { n: 31, won: 18, R: 9 } },
    { family: "NY PM: AM high reversal", rank: 3, backtest: { n: 120, won: 66, R: 30 }, forward: { n: 4, won: 2, R: 1 } },
  ],
  setups: [],
};

// the account's settings, saved through the server
const setAcct = (page, b) => page.evaluate((x) => fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);

module.exports = { AT, OPEN_AT, FAM, live, SEED, BACK, seed, shownFirst, home, path, current, IMPROVE_FULL, setAcct };
