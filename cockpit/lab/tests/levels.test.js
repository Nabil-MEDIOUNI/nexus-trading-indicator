// lab/levels.js and its judge: over a slice of real years, and on made up candles for what the years hardly hold.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs");
const L = require("../levels.js"), K = require("../levels-check.js"), Y = require("../levels-years.js"), { HISTORY } = require("../../tools/history-candles.js");
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;

// minutes from a list of [from, to, high, low], and every timeframe put together from them
const build = (parts) => parts.flatMap(([a, b, h, l]) => { const out = []; for (let t = a; t < b; t += MIN) out.push([t, (h + l) / 2, h, l, (h + l) / 2]); return out; });
const barsOf = (m) => Object.fromEntries(Object.entries(L.TF).map(([k, span]) => [k, K.group(m, span, K.RULE.start).map((b) => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: 1 }))]));
const both = (m, tf, moment, clock) => { const a = Y.script(barsOf(m), tf, moment); assert.equal(Y.said(a), Y.said(K.reader(m, clock)(tf, moment))); return a; };
// Wednesday 11 January 2023, winter: Asia 01:00 to 05:00 UTC, London 07:00 to 10:00
const D = Date.UTC(2023, 0, 11), at = (h, m = 0) => D + h * HOUR + m * MIN, quiet = [at(-48), at(1), 105, 102], asia = [[at(1), at(2), 106, 101], [at(2), at(2, 5), 110, 104], [at(2, 5), at(3), 106, 101], [at(3), at(3, 5), 104, 100], [at(3, 5), at(5), 106, 101]];
const names = (l) => l.map((x) => x.name);

test("the years: the script says what the raw minutes say, and each broken rule is noticed", { skip: !fs.existsSync(HISTORY) && "no history on this computer" }, () => {
  const r = Y.run(3, 7);
  assert.deepEqual(r.bad, []); assert.ok(r.closes > 1500, `${r.closes} closes`);
  for (const [k, n] of Object.entries(r.noticed)) assert.ok(n > 0, `not noticed: ${k}`);
});

test("a session's line ends at a touch, runs on one tick short of it, and a day's level stays through both", () => {
  for (const [high, how] of [[110, "touched"], [110.5, "wick"], [109.99, null]]) {
    const r = both(build([quiet, ...asia, [at(5), at(8), 105, 102], [at(8), at(8, 1), high, 102], [at(8, 1), at(8, 5), 105, 102]]), "5m", at(8, 5));
    const line = r.all.find((x) => x.name === "Asia high");
    assert.equal(line.stands, how === null); assert.deepEqual(r.taken, how ? [{ name: "Asia high", p: 110, how }] : []);
    assert.ok(r.all.some((x) => x.name === "PDH" && x.p === 105 && x.stands));
  }
});

test("a session's level counts until his midnight: after it the line is old, still drawn, never the nearest, and met it is no news", () => {
  // Berlin's midnight is 23:00 UTC here. London 101 to 107 and Asia 100 to 108 are touched by nothing after them
  const day = [quiet, [at(1), at(5), 108, 100], [at(5), at(7), 105, 103], [at(7), at(10), 107, 101], [at(10), at(23), 105, 103]], next = (h) => both(build([...day, [at(23), at(23, 15), h, 103]]), "15m", at(23, 15));
  const drawn = (r) => names(r.all.filter((x) => /London|Asia/.test(x.name) && x.stands)).sort(), today = (r) => names(r.all.filter((x) => /London|Asia/.test(x.name) && !x.old));
  const late = both(build(day.slice(0, -1).concat([[at(10), at(22, 45), 105, 103]])), "15m", at(22, 45)); assert.equal(today(late).length, 4); assert.equal(drawn(late).length, 4);
  assert.equal(today(both(build(day), "15m", at(23))).length, 0); // midnight's own close belongs to the new day
  const r = next(105); assert.equal(today(r).length, 0); assert.equal(drawn(r).length, 4);
  for (const x of [r.over, r.under]) assert.ok(!x || x.names.every((n) => /^P/.test(n)));
  assert.deepEqual(next(107.5).taken, []); assert.equal(drawn(next(107.5)).includes("London high"), false);
});

test("no session crosses his midnight, whatever clocks have changed, and the day's end is found on the change days too", () => {
  for (let d = Date.UTC(2023, 0, 1); d < Date.UTC(2025, 0, 1); d += DAY) {
    const end = L.nextDay(d + 12 * HOUR), m = K.byDate(end), was = K.byDate(end - MIN); assert.equal(L.dayOf(end), L.dayOf(end - MIN) + 1, new Date(end).toISOString()); assert.equal(K.RULE.day(end), L.dayOf(end)); assert.equal(K.RULE.day(end - MIN), L.dayOf(end - MIN));
    assert.ok(!K.SESSIONS.some(([, a, b]) => m >= a && m < b && was >= a && was < b), new Date(end).toISOString());
  }
});

test("the first candle after a session can take its line, and one candle can take both sides", () => {
  const r = both(build([quiet, ...asia, [at(5), at(5, 5), 111, 99]]), "5m", at(5, 5));
  assert.deepEqual(names(r.taken).sort(), ["Asia high", "Asia low"]); assert.equal(r.session, null);
});

test("while a session runs its high moves and nothing is taken, its last candle counts, and of two equal highs the first holds", () => {
  const twice = build([quiet, [at(1), at(1, 5), 110, 101], [at(1, 5), at(2), 105, 102], [at(2), at(2, 5), 110, 102]]), r = both(twice, "5m", at(2, 5));
  assert.equal(r.session, "Asia"); assert.deepEqual(r.taken, []); assert.equal(r.all.find((x) => x.name === "Asia high").from, at(1));
  const last = both(build([quiet, ...asia.slice(0, 1), [at(2), at(4, 55), 105, 102], [at(4, 55), at(5), 120, 102], [at(5), at(5, 5), 105, 102]]), "5m", at(5, 5));
  assert.equal(last.all.find((x) => x.name === "Asia high").p, 120);
});

test("the last day is the last one that traded, and it stays until the first candle of the new day", () => {
  const m = build([[at(-96), at(-72), 120, 90], [at(-24 * 1), at(-1), 105, 102]]); // a whole day without a candle between them
  assert.deepEqual(both(m, "15m", at(-2)).all.filter((x) => x.name === "PDH").map((x) => x.p), [120]);
  assert.deepEqual(both(m, "15m", at(0, 30)).all.filter((x) => x.name === "PDH").map((x) => x.p), [120], "midnight passed, no candle yet");
  assert.deepEqual(both(m.concat(build([[at(1), at(1, 15), 104, 103]])), "15m", at(1, 15)).all.filter((x) => x.name === "PDH").map((x) => x.p), [105]);
});

test("nothing traded between two Asias: one box for both, as Nexus has it", () => {
  const r = both(build([quiet, [at(1), at(5), 110, 101], [at(25), at(27), 107, 95]]), "5m", at(27));
  assert.equal(r.session, "Asia"); assert.equal(r.all.find((x) => x.name === "Asia high").p, 110); assert.equal(r.all.find((x) => x.name === "Asia low").p, 95);
});

test("two levels at one price are one level with both names, and the 1H chart has no sessions", () => {
  const r = both(build([quiet, ...asia, [at(5), at(8, 5), 105, 102]]), "5m", at(8, 5));
  assert.deepEqual(r.under && r.under.names, ["PDL"]); assert.deepEqual(r.over.names, ["PDH"].concat(r.all.some((x) => x.name === "P4HH" && x.p === 105) ? ["P4HH"] : []).sort());
  assert.ok(names(both(build([quiet, ...asia, [at(5), at(9), 105, 102]]), "1h", at(9)).all).every((n) => /^P(D|4H)/.test(n)));
});

test("a blind day stands in an old year and keeps today's clock rule: the judge written apart says the same as the engine", () => {
  const E = require("../../engine/market.js"), of = (t) => { const d = new Date(t - E.nyOffsetHours(t) * HOUR); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  let other = 0;
  for (let t = Date.UTC(1996, 0, 1); t < Date.UTC(2027, 0, 1); t += HOUR) { assert.equal(K.byRule(t), of(t), new Date(t).toISOString()); if (t < Date.UTC(2006, 0, 1) && K.byDate(t) !== of(t)) other++; if (t > Date.UTC(2013, 0, 1)) assert.equal(K.byDate(t), of(t)); }
  assert.ok(other > 5000, "in those years the real clocks were others, so the time zone database cannot judge a blind day");
});
