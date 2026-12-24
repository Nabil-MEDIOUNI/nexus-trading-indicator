// The chart in words for Claude (tools/read-chart.js): short, by days from the day's start, no market, no date, no candle of later.
const test = require("node:test"), assert = require("node:assert/strict"), path = require("node:path");
const { read } = require("../tools/read-chart.js");
const MIN = 60000, DAY = 1440 * MIN, MS = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": DAY, "1w": 7 * DAY };
const START = Date.parse("2001-03-05T23:00Z"), NOW = START + 9 * 60 * MIN; // a Tuesday 00:00 and 09:00 in Berlin
const price = (t) => 100 + 6 * Math.sin(t / (3.1 * DAY)) + 2 * Math.sin(t / (0.37 * DAY)) + 0.6 * Math.sin(t / (41 * MIN));
function bars(until = NOW) {
  const out = {};
  for (const [tf, ms] of Object.entries(MS)) {
    const off = tf === "1w" ? 4 * DAY : 0, first = Math.floor((until - 1 - off) / ms) * ms + off, l = [];
    for (let i = 299; i >= 0; i--) {
      const t = first - i * ms, end = Math.min(t + ms, until), p = Array.from({ length: 13 }, (_, k) => price(t + ((end - t) * k) / 12));
      l.push([t, p[0], Math.max(...p), Math.min(...p), p[12], 1]);
    }
    out[tf] = l;
  }
  return out;
}

test("every timeframe in words, by days from the start, with no date and in few characters", () => {
  const said = read({ moment: NOW, start: START, bars: bars() });
  assert.match(said, /^Now d\+0 Tue 09:00, price \d+\.\d\d, session /);
  for (const n of ["WEEKLY", "DAILY", "4H", "1H", "15M", "5M"]) assert.match(said, new RegExp(`^${n}: swing (bullish|bearish|mixed), internal (bullish|bearish|mixed)`, "m"));
  assert.doesNotMatch(said, /undefined|NaN|null|Infinity|20\d\d|19\d\d|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/);
  assert.ok(said.length < 5000, `${said.length} characters`);
  for (const m of said.matchAll(/d([+-]\d+) (Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\d\d):(\d\d)/g)) { // each time is true, and none is later than the moment
    const day = new Date(START + 12 * 60 * MIN + Number(m[1]) * DAY).toLocaleDateString("en-GB", { weekday: "short", timeZone: "Europe/Berlin" });
    assert.equal(m[2], day, m[0]); assert.ok(Number(m[1]) < 0 || (Number(m[1]) === 0 && Number(m[3]) * 60 + Number(m[4]) <= 540), m[0]);
  }
});

test("a break its open candle makes is never called closed", () => {
  const said = (now) => read({ moment: now, start: START, bars: bars(now), show: ["15m", "1h"] });
  let open = 0;
  for (let k = 0; k < 288; k++) {
    const now = NOW + k * 5 * MIN;
    for (const [head, ms] of [["15M", MS["15m"]], ["1H", MS["1h"]]]) {
      const l = said(now).split("\n"), i = l.findIndex((x) => x.startsWith(`${head}:`)), b = i < 0 ? "" : l.slice(i + 1).find((x, j, a) => x.startsWith("  breaks") && !a.slice(0, j).some((y) => /^\S/.test(y))) || "";
      if (now % ms) { assert.doesNotMatch(b, new RegExp(`closed d\\+\\d+ \\w+ ${new Date(now).toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" })}`)); if (/still open/.test(b)) open++; } else assert.doesNotMatch(b, /still open/);
    }
  }
  assert.ok(open > 0, "no break by an open candle was met");
});

test("the wall: a time and a price are said of the last two days only, of older ones the side and the distance", () => {
  const b = bars(), said = read({ moment: NOW, start: START, bars: b });
  for (const m of said.matchAll(/d([+-]\d+) \w{3} (\d\d):(\d\d)/g)) assert.ok(Number(m[1]) * 1440 + Number(m[2]) * 60 + Number(m[3]) >= 540 - 2880, m[0]);
  for (const n of ["WEEKLY", "DAILY", "4H"]) assert.match(said, new RegExp(`^${n}: [^\\d]*$`, "m")); // no old range in numbers
  assert.doesNotMatch(said, /undefined|NaN/);
});

test("one timeframe asked, one timeframe said, the same words as in the full reading", () => {
  const all = read({ moment: NOW, start: START, bars: bars() }).split("\n"), one = read({ moment: NOW, start: START, bars: bars(), show: ["1h"] }).split("\n");
  assert.equal(one.filter((l) => /^\S/.test(l)).length, 2); for (const l of one) assert.ok(all.includes(l), l);
});

test("no candle, or a few, is said and never an error", () => {
  assert.equal(read({ moment: NOW, start: START, bars: {} }), "No candles at this moment.");
  assert.equal(read({ moment: NOW, start: START, bars: { "5m": [] } }), "No candles at this moment.");
  const few = Object.fromEntries(Object.entries(bars()).map(([k, l]) => [k, l.slice(-4)])); assert.doesNotMatch(read({ moment: NOW, start: START, bars: few }), /NaN|undefined/);
});

test("the command line answers the same words", () => {
  const input = JSON.stringify({ moment: NOW, start: START, bars: bars(), show: ["4h"] });
  const r = require("node:child_process").spawnSync(process.execPath, [path.join(__dirname, "..", "tools", "read-chart.js")], { input, encoding: "utf8", windowsHide: true });
  assert.equal(r.stdout.trimEnd(), read(JSON.parse(input))); assert.equal(r.status, 0);
});

test("every swing is told by Nexus's own word: the one still forming, and under 1H the dashed ones beside the 1H's (the trader, 24 Dec 2026)", () => {
  const said = read({ moment: NOW, start: START, bars: bars() }), of = (n) => said.split(/\n(?=\S)/).find((x) => x.startsWith(`${n}:`)) || "", word = "(HH|LH|HL|LL|High|Low) \\d";
  for (const n of ["15M", "5M"]) { assert.match(of(n), new RegExp(`1H swings, the solid line: ${word}`)); assert.match(of(n), new RegExp(`own ${n.toLowerCase()} swings, the dashed line: ${word}`)); }
  assert.match(of("1H"), new RegExp(`  swings: ${word}`)); assert.doesNotMatch(of("1H"), /dashed/); assert.match(said, /still forming/);
});
