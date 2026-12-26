// lab/sweeps.js and its judge: over a slice of real years, and on made up candles for each word of the plan (references/plans/liquidity.md).
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs");
const S = require("../sweeps.js"), J = require("../sweeps-check.js"), K = require("../levels-check.js"), Y = require("../sweeps-years.js"), N = require("../turns.js"), T = require("../turns-check.js"), { HISTORY } = require("../../tools/history-candles.js");
const MIN = 60000, HOUR = 60 * MIN, D = Date.UTC(2023, 0, 11), at = (h, m = 0) => D + h * HOUR + m * MIN; // a Wednesday in winter
// one candle of five minutes: [from, high, low, close]. Quiet ones between them hold the price at 100
const five = (t, h, l, c) => [0, 1, 2, 3, 4].map((k) => (k === 4 ? [t + k * MIN, c, c, c, c] : [t + k * MIN, 100, k === 1 ? h : Math.min(100, h), k === 2 ? l : Math.max(l, Math.min(100, h)), k === 3 ? c : 100].map((x, i, r) => (i === 2 ? Math.max(x, r[1], r[4]) : i === 3 ? Math.min(x, r[1], r[4]) : x))));
const quiet = (a, b) => { const out = []; for (let t = a; t < b; t += 5 * MIN) out.push(...five(t, 100.5, 99.5, 100)); return out; };
// yesterday's high is 110 and its low 90, both made at noon. The 4H candles after it lie inside
const DAYS = [...quiet(at(-48), at(-12)), ...five(at(-12), 110, 90, 100), ...quiet(at(-12, 5), at(5))];
const barsOf = (m) => Object.fromEntries(Object.entries(K.TF).map(([k, span]) => [k, K.group(m, span, K.RULE.start).map((b) => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: 1 }))]));
function both(m, tf = "5m") {
  const bars = barsOf(m), last = bars[tf].at(-1), a = Y.script({ tf, moment: last.time + K.TF[tf], bars }, last), b = J.walk(m, tf).at(-1);
  assert.equal(Y.said(a), Y.said(b)); return a;
}
const how = (r, name) => (r.met.find((x) => x.name === name) || {}).how;

test("the years: the script says what the raw minutes say, and each broken rule is noticed", { skip: !fs.existsSync(HISTORY) && "no history on this computer" }, () => {
  const r = Y.run(1, 5);
  assert.deepEqual(r.bad, []); assert.ok(r.closes > 1200, `${r.closes} closes`);
  for (const [k, n] of Object.entries(r.noticed)) assert.ok(n > 0, `not noticed: ${k}`);
});

test("a wick past the level is a sweep, to the tick a touch, one tick short nothing, a close past it no sweep yet", () => {
  for (const [high, close, word] of [[110.01, 100, "swept"], [110, 100, "touched"], [109.99, 100, undefined], [111, 110.5, "past"], [111, 110, "swept"]]) assert.equal(how(both([...DAYS, ...five(at(5), high, 99.5, close)]), "PDH"), word, `${high} ${close}`);
  for (const [low, close, word] of [[89.99, 100, "swept"], [90, 100, "touched"], [90.01, 100, undefined], [89, 89.5, "past"], [89, 90, "swept"]]) assert.equal(how(both([...DAYS, ...five(at(5), 100.5, low, close)]), "PDL"), word, `${low} ${close}`);
});

test("a close past the level that comes back is swept late, told at the candle that closed back and never before", () => {
  const past = [...DAYS, ...five(at(5), 111, 99.5, 110.5)], more = [...past, ...five(at(5, 5), 112, 110.2, 111)], back = [...more, ...five(at(5, 10), 111, 99.5, 100)];
  assert.ok(![...both(more).back, ...both(more).met].some((x) => x.name === "PDH"));
  assert.deepEqual(both(back).back.filter((x) => x.name === "PDH"), [{ name: "PDH", side: "high", p: 110, candles: 2 }]);
  // while price is past it the level is told as open, for the next candle to close back over. A sweep in one candle leaves nothing open
  const open = (m) => both(m).open.filter((x) => x.name === "PDH");
  assert.deepEqual([past, more].map(open), [[{ name: "PDH", side: "high", p: 110 }], [{ name: "PDH", side: "high", p: 110 }]]);
  assert.deepEqual([back, [...DAYS, ...five(at(5), 111, 99.5, 100)]].map(open), [[], []]);
});

test("a level is met once: the second wick past it is no sweep, though the chart still draws it", () => {
  const r = both([...DAYS, ...five(at(5), 110.5, 99.5, 100), ...five(at(5, 5), 112, 99.5, 100)]);
  assert.deepEqual(r.met, []); assert.ok(!r.rest.some((x) => x.name === "PDH")); assert.ok(r.all.some((x) => x.name === "PDH" && x.state === "swept"));
});

test("one candle can sweep a level on each side", () => {
  const r = both([...DAYS, ...five(at(5), 111, 89, 100)]);
  assert.equal(how(r, "PDH"), "swept"); assert.equal(how(r, "PDL"), "swept");
});

test("equal highs hold the stops past the higher one, are known three candles later, and a pair already passed holds nothing", () => {
  const dip = (m) => [...five(at(5, m), 100.4, 99, 100), ...quiet(at(5, m + 5), at(5, m + 20))], top = (m, p) => five(at(5, m), p, 99.5, 100);
  const twice = (a, b) => [...DAYS, ...dip(0), ...top(20, a), ...quiet(at(5, 25), at(5, 40)), ...dip(40), ...top(60, b)];
  const known = [...twice(104, 104.05), ...quiet(at(6, 5), at(6, 20))];
  assert.ok(!both([...twice(104, 104.05), ...quiet(at(6, 5), at(6, 15))]).rest.some((x) => x.name === "EQH"), "two candles after it: not yet");
  assert.deepEqual(both(known).rest.find((x) => x.name === "EQH"), { name: "EQH", side: "high", p: 104.05 });
  assert.equal(how(both([...known, ...five(at(6, 20), 104.03, 99.5, 100)]), "EQH"), undefined, "past the lower one alone");
  assert.equal(how(both([...known, ...five(at(6, 20), 104.2, 99.5, 100)]), "EQH"), "swept");
  assert.equal(how(both([...[...twice(104.05, 104), ...quiet(at(6, 5), at(6, 20))], ...five(at(6, 20), 104.03, 99.5, 100)]), "EQH"), undefined, "the first one is the higher");
});

test("nothing after the moment is read", () => {
  const m = [...DAYS, ...five(at(5), 110.5, 99.5, 100)], bars = barsOf([...m, ...five(at(5, 5), 130, 70, 100)]), moment = at(5, 5);
  assert.equal(Y.said(Y.script({ tf: "5m", moment, bars }, { time: at(5) })), Y.said(both(m)));
});

test("a new day brings its level at the close before it, and a close back after midnight still sweeps the old one late", () => {
  const eve = [...DAYS, ...quiet(at(5), at(23, 55))], past = [...eve, ...five(at(23, 55), 111, 99.5, 110.5)], r = both(past);
  assert.deepEqual(r.rest.filter((x) => x.name === "PDH"), [{ name: "PDH", side: "high", p: 111 }], "the day that just closed is the last day");
  assert.equal(how(r, "PDH"), "past");
  assert.deepEqual(both([...past, ...five(at(24), 110.6, 99.5, 100)]).back.filter((x) => x.name === "PDH"), [{ name: "PDH", side: "high", p: 110, candles: 1 }]);
});

test("a session's levels are there at its last close, and the next candle can sweep them", () => {
  const asia = [...quiet(at(-48), at(-12)), ...five(at(-12), 110, 90, 100), ...quiet(at(-12, 5), at(2)), ...five(at(2), 104, 99.5, 100), ...quiet(at(2, 5), at(5))];
  assert.ok(both(asia).rest.some((x) => x.name === "Asia high" && x.p === 104)); assert.ok(!both(asia.slice(0, -5)).rest.some((x) => x.name === "Asia high"));
  assert.equal(how(both([...asia, ...five(at(5), 104.5, 99.5, 100)]), "Asia high"), "swept");
});

test("one candle past several levels names the furthest first", () => {
  const m = [...quiet(at(-48), at(-12)), ...five(at(-12), 110, 90, 100), ...quiet(at(-12, 5), at(2)), ...five(at(2), 104, 99.5, 100), ...quiet(at(2, 5), at(5)), ...five(at(5), 112, 99.5, 100)];
  const p = both(m).met.filter((x) => x.side === "high").map((x) => x.p); assert.ok(p.length >= 2 && p[0] === 110); assert.deepEqual(p, [...p].sort((a, b) => b - a));
});

test("no new candle, nothing new to tell, and a day that is missing stops the reading", () => {
  const m = [...DAYS, ...five(at(5), 110.5, 99.5, 100)], bars = barsOf(m);
  assert.equal(how(S.read({ tf: "5m", moment: at(5, 5), bars }), "PDH"), "swept"); assert.deepEqual(S.read({ tf: "5m", moment: at(5, 10), bars }).met, []);
  assert.throws(() => S.read({ tf: "5m", moment: at(5, 5), bars: { ...bars, "1d": bars["1d"].filter((c) => c.time !== at(-24)) } }), /is missing/);
});

// a leg down to a low and a CHoCH up: [close, low, high] a candle, from 07:00 on, after a CHoCH down that starts it
function leg(steps, from = at(5)) {
  const rows = [...DAYS]; let t = from; for (const [c, l = c, h = c] of steps) { rows.push(...[[h, l], [h, l], [h, l], [h, l], [Math.max(c, h), Math.min(c, l)]].map(([a, b], k) => [t + k * MIN, k ? c : rows.at(-1)[4], Math.max(a, rows.at(-1)[4] === undefined ? a : k ? a : rows.at(-1)[4]), Math.min(b, k ? b : rows.at(-1)[4]), c])); t += 5 * MIN; }
  const bars = barsOf(rows), moment = bars["5m"].at(-1).time + K.TF["5m"], mine = N.read({ tf: "5m", moment, bars }), his = T.turns(rows, "5m").get(moment);
  assert.equal(Y.turn(mine), Y.turn(his)); return { mine, bars, rows, moment };
}
const down = [[101], [102], [101], [100.5], [103], [99]]; // a CHoCH down: a close under the last small low, from the top at 103

test("a V counts only with a level swept, and both readers measure the same arms", () => {
  const sweep = leg([...down, [97], [96.5], [97.5], [94], [91], [92, 88], [94], [96], [98]]).mine;
  assert.equal(sweep.dir, 1); assert.deepEqual(sweep.swept.map((x) => [x.name, x.how]).filter(([n]) => n === "PDL"), [["PDL", "swept"]]); assert.equal(sweep.point.p, 88); assert.equal(sweep.v, "yes");
  const none = leg([...down, [97], [96.5], [97.5], [95], [93], [92.5, 91.5], [94], [96], [98]]).mine;
  assert.equal(none.shape.word, "V"); assert.equal(none.v, none.swept.length ? "yes" : "no level"); assert.ok(!none.swept.some((x) => x.name === "PDL"), "above yesterday's low");
  const slow = leg([...down, [97], [96.5], [97.5], [94], [91], [92, 88], [92.4], [92.8], [93.2], [93.6], [94], [94.4], [94.8], [95.2], [95.6], [96], [96.4], [96.8], [98]]).mine;
  assert.equal(slow.v, "no"); assert.equal(slow.shape.word, "slow back");
});

test("a turn told is never changed: price past its point later is a failure told apart", () => {
  const { mine, rows, moment } = leg([...down, [97], [96.5], [97.5], [94], [91], [92, 88], [94], [96], [98]]), more = [...rows, ...five(moment, 98, 87, 90)], bars = barsOf(more);
  assert.deepEqual(N.read({ tf: "5m", moment, bars }), mine);
  assert.equal(N.failed(mine, bars["5m"], moment).time, moment); assert.equal(N.failed(mine, barsOf(rows)["5m"], moment), null);
});

test("a level taken and closed past later the same day is told once: the sweep did not hold (the critic, 26 December 2026)", () => {
  const swept = [...DAYS, ...five(at(5), 111, 99.5, 100)], calm = [...swept, ...five(at(5, 5), 110.5, 99.5, 110)], gone = [...calm, ...five(at(5, 10), 112, 99.5, 111)], on = [...gone, ...five(at(5, 15), 113, 110.5, 112)];
  const undone = (m) => both(m).undone.map((x) => `${x.name} ${x.was}`).filter((x) => x.startsWith("PD")); // the older pairs of these flat days are met too
  assert.deepEqual([undone(swept), undone(calm), undone(gone), undone(on)], [[], [], ["PDH swept"], []]);
  assert.deepEqual(undone([...DAYS, ...five(at(5), 110, 99.5, 100), ...five(at(5, 5), 112, 99.5, 111)]), ["PDH touched"]);
  const stood = (n) => undone([...DAYS, ...Array.from({ length: n }, (_, i) => five(at(5, 5 * i), 112, 99.5, 111)).flat(), ...five(at(5, 5 * n), 111, 99.5, 100), ...five(at(5, 5 * n + 5), 112, 99.5, 111)]);
  assert.deepEqual([stood(4), stood(5)], [["PDH swept"], ["PDH stood"]], "five candles past it were no sweep, so nothing failed to hold (chart 28)");
});

test("a level price once stood past is no sweep at the turn either, whatever its last stretch says (the critic, 26 December 2026)", () => {
  const named = (n) => leg([...down, [97], [96.5], [97.5], ...Array(n).fill([88, 86]), [91], [89.5], [89.6], [92]]).mine.swept.some((x) => x.name === "PDL");
  assert.deepEqual([named(4), named(5)], [true, false]);
});
test("the limits of a V stand as numbers, not only as agreement of script and judge (the critic, 26 December 2026)", () => {
  const V = require("../v-shape.js"), word = (closes, at, atr) => { const c = closes.map((p, i) => ({ time: i * MIN, open: p, high: p, low: p, close: p })); return V.shape(c, at, c.length - 1, 100, 1, atr, MIN).word; };
  assert.deepEqual([word([100, 98, 96, 97.2, 97.9, 98.6, 99.3, 100], 2, 1), word([100, 98, 96, 97.2, 97.7, 98.2, 98.7, 99.3, 100], 2, 1)], ["V", "slow back"]);
  assert.deepEqual([word([100, 98, 96.9, 96, 96.9, 96.9, 96.9, 98, 100], 3, 1), word([100, 98, 96.9, 96, 96.9, 96.9, 98, 100], 3, 1)], ["U", "V"]);
  const two = leg([...down, [97], [96.5], [97.5], [94], [91], [92, 88], [92, 88], [94], [96], [98]]); assert.equal(two.mine.point.t, two.moment - 4 * 5 * MIN, "of two equal lows the last");
  const own = leg([...down, [97], [96.5], [97.5], [94], [92], [98, 88]]).mine; assert.ok(own.swept.some((x) => x.name === "PDL"), "taken by the very candle of the CHoCH");
});
