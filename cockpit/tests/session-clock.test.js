// The sessions and killzones are anchored on the New York clock, as the Nexus indicator anchors them, and every clock time
// the platform shows is Berlin time. So the Berlin hours of a session move by one hour in the weeks when the US and Europe
// change their clocks on different dates. Each of the four regimes of a year is held here, in the engine and on the page,
// and the engine's offset is held to the time zone database for every hour of twenty years.
const test = require("node:test");
const assert = require("node:assert");
const M = require("../engine/market.js");
const KZ = require("../engine/killzone-setups.js");
const OV = require("../engine/nexus-overlay.js");

const MIN = 60000, HOUR = 60 * MIN;
const berlinHM = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const hm = (ms) => berlinHM.format(new Date(ms));
// the page's killzone cards (web/killzones.js), loaded as the page loads it: after the engine
globalThis.NexusMarket = M;
require("../web/killzones.js");
const PAGE = globalThis.NexusKillzones;

// the four regimes of 2026: [the date, what it is, New York's hours behind UTC, Berlin's hours ahead, the sessions in Berlin time]
const USUAL = { Asia: "02:00 to 06:00", London: "08:00 to 11:00", NYAM: "15:30 to 17:00", NYPM: "19:30 to 22:00" };
const EARLY = { Asia: "01:00 to 05:00", London: "07:00 to 10:00", NYAM: "14:30 to 16:00", NYPM: "18:30 to 21:00" };
const REGIMES = [
  ["2026-01-14", "both on winter time", 5, 1, USUAL],
  ["2026-03-18", "the US on summer time, Europe still on winter time", 4, 1, EARLY],
  ["2026-07-15", "both on summer time", 4, 2, USUAL],
  ["2026-10-28", "Europe back on winter time, the US still on summer time", 4, 1, EARLY],
];
const noon = (day) => Date.parse(day + "T12:00:00Z");
// 5m candles of the whole Berlin day and the evening before it
const candles = (day) => { const t0 = Date.parse(day + "T00:00:00Z") - 12 * HOUR, out = []; for (let t = t0; t < t0 + 48 * HOUR; t += 5 * MIN) out.push({ time: t, open: 1, high: 1.01, low: 0.99, close: 1, volume: 1 }); return out; };

for (const [day, what, ny, berlin, want] of REGIMES) {
  test(`${day}, ${what}: the engine's sessions sit on the New York clock`, () => {
    assert.strictEqual(M.nyOffsetHours(noon(day)), ny);
    // London is 02:00 to 05:00 New York: its first and last minute as UTC
    const start = Date.parse(day + "T02:00:00Z") + ny * HOUR;
    assert.strictEqual(M.sessionOf(start - MIN), null);
    assert.strictEqual(M.sessionOf(start), "London");
    assert.strictEqual(M.sessionOf(start + 3 * HOUR - MIN), "London");
    assert.strictEqual(M.sessionOf(start + 3 * HOUR), null);
    assert.strictEqual(`${hm(start)} to ${hm(start + 3 * HOUR)}`, want.London);
    assert.strictEqual(M.sessionOf(Date.parse(day + "T09:30:00Z") + ny * HOUR), "NYAM");
    assert.strictEqual(M.sessionOf(Date.parse(day + "T13:30:00Z") + ny * HOUR), "NYPM");
  });

  test(`${day}, ${what}: the session boxes of the detector and of the chart start at the same Berlin hours`, () => {
    const b5 = candles(day), boxes = KZ.sessionBoxes(b5);
    const said = (key) => boxes.filter((b) => b.key === key && new Date(b.end + berlin * HOUR).toISOString().slice(0, 10) === day).map((b) => `${hm(b.start)} to ${hm(b.end)}`);
    for (const key of ["Asia", "London", "NYAM", "NYPM"]) assert.deepStrictEqual(said(key), [want[key]], key);
    // the chart's own session boxes (what the Nexus overlay draws) open on the same candles
    const london = OV.SETTINGS.sessions.find((s) => s.key === "London"), first = b5.filter((b) => OV.inSession(b.time, london) && new Date(b.time + berlin * HOUR).toISOString().slice(0, 10) === day);
    assert.strictEqual(`${hm(first[0].time)} to ${hm(first[first.length - 1].time + 5 * MIN)}`, want.London);
  });

  test(`${day}, ${what}: the killzone cards of the page say the Berlin hours of that day`, () => {
    const board = PAGE.board(noon(day)), said = Object.fromEntries(board.map((k) => [k.sess, `${k.startText} to ${k.endText}`]));
    assert.deepStrictEqual(said, want);
    // the windows between the killzones follow: After London starts when London ends
    const dayRows = PAGE.day(noon(day)), after = dayRows.find((w) => w.sess === "Out1");
    assert.strictEqual(after.startText, want.London.slice(-5));
    // the card and the engine agree on every minute of the day
    for (const k of board) { assert.strictEqual(M.sessionOf(k.start), k.sess); assert.strictEqual(M.sessionOf(k.start - MIN) === k.sess, false); assert.strictEqual(M.sessionOf(k.end - MIN), k.sess); }
  });
}

test("New York's offset is the time zone database's for every hour from 2013 to 2032: never a fixed offset", () => {
  const ny = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", hourCycle: "h23" });
  let changes = 0, last = null;
  for (let t = Date.UTC(2013, 0, 1); t < Date.UTC(2033, 0, 1); t += HOUR) {
    const off = M.nyOffsetHours(t);
    if (last !== null && off !== last) changes++;
    last = off;
    const want = (new Date(t).getUTCHours() - Number(ny.format(new Date(t))) + 24) % 24;
    if (off !== want) assert.fail(`${new Date(t).toISOString()}: the engine says ${off}, the database ${want}`);
  }
  assert.strictEqual(changes, 40); // two clock changes a year
});

test("the weeks the Berlin hours move: from the US change to Europe's in March, from Europe's to the US change in autumn", () => {
  const london = (day) => { const k = PAGE.board(noon(day)).find((x) => x.sess === "London"); return k.startText; };
  // 2026: the US changes on 8 March and 1 November, Europe on 29 March and 25 October
  assert.deepStrictEqual(["2026-03-07", "2026-03-09", "2026-03-28", "2026-03-30"].map(london), ["08:00", "07:00", "07:00", "08:00"]);
  assert.deepStrictEqual(["2026-10-24", "2026-10-26", "2026-10-31", "2026-11-02"].map(london), ["08:00", "07:00", "07:00", "08:00"]);
});
