"use strict";
// The flashlight's reading of the chart (web/chart-light.js `find` and `place`): the names and numbers come from what the chart drew, and a thing
// the chart does not show is said to be missing, never lit. How it looks on a real chart is held by e2e/chart-light.spec.js.
const { test } = require("node:test"), assert = require("node:assert"), { find, place } = require("../web/chart-light.js");
const MIN = 60000, TF = 15 * MIN, T0 = Date.parse("1996-01-02T08:00Z");
const bar = (i, open, high, low, close, volume = 10) => ({ time: T0 + i * TF, open, high, low, close, volume });
const ALL = { volume: true, ema: true, breaks: true, swings: true, levels: true, equal: true, sessions: true };
// 0 up, 1 down, 2 flat with both wicks, 3 up with no wick at all, 4 down and still open
function chart(more = {}) {
  const bars = [bar(0, 100, 103, 99, 102), bar(1, 102, 102.5, 97, 98, 30), bar(2, 98, 99, 96, 98), bar(3, 98, 101, 98, 101), bar(4, 101, 101, 99.5, 100)], t = (i) => bars[i].time;
  const overlay = {
    ema: bars.map((b, i) => ({ t: b.time, fast: 100 + i, slow: 101 })), breaks: [{ t1: t(0), t2: t(1), y: 99, dir: -1, isChoch: true }, { t1: t(1), t2: t(3), y: 100.5, dir: 1, isChoch: false }],
    swings: { labels: [{ t: t(0), y: 103, text: "High", isHigh: true }, { t: t(2), y: 96, text: "Low", isHigh: false }], live: { t1: t(2), y1: 96, t2: t(3), y2: 101, text: "LH", isHigh: true } },
    levels: [{ text: "PDH", y: 102.2, t1: t(0), t2: t(4) }], equal: [{ t1: t(0), t2: t(3), y1: 101, y2: 101.004, text: "EQH" }], sessions: { boxes: [{ key: "London", name: "London", t1: t(0), t2: t(1), top: 103, bottom: 97 }], lines: [{ key: "London", kind: "high", t1: t(1), t2: t(3), y: 103 }] },
  };
  return { bars, tf: "15m", state: { overlay, ...more.state }, tfMs: () => TF, shown: () => ({ ...ALL, ...more.shown }), barAt: (x) => [...bars].reverse().find((b) => b.time <= x) || null, ...more.chart };
}
const c = chart(), t = (i) => c.bars[i].time;

test("equal lows inside the time of equal highs: the pair asked by name is lit, never the other one", () => {
  // 26 Dec 2026, chart 90 of the training: the words said EQL 99.92 while the equal highs of 100.40 stood in the light
  const two = chart(); two.state.overlay.equal.push({ t1: t(1), t2: t(2), y1: 97, y2: 97.004, text: "EQL" });
  assert.equal(find(two, { on: "equal", t: t(2), name: "EQL" }).name, "Equal lows 97.00"); assert.equal(find(two, { on: "equal", t: t(2), name: "eqh" }).name, "Equal highs 101.00");
  assert.equal(find(two, { on: "equal", name: "EQH" }).name, "Equal highs 101.00"); assert.ok(find(chart(), { on: "equal", name: "EQL" }).missing);
  assert.equal(find(two, { on: "equal", t: t(2) }).name, "Equal lows 97.00"); // no name: the pair that ends there
});
test("a candle is named by its own numbers, up, down, flat, and still open", () => {
  const f = find(c, { on: "candle", t: t(1) }, { moment: t(4) + 5 * MIN });
  assert.equal(f.name, "Closed down, 102.00 to 98.00"); assert.deepEqual([f.facts.high, f.facts.low, f.facts.volume, f.facts.forming], [102.5, 97, 30, false]);
  assert.match(find(c, { on: "candle", t: t(0) }).name, /^Closed up/); assert.match(find(c, { on: "candle", t: t(2) }).name, /^Closed flat/);
  const open = find(c, { on: "candle" }, { moment: t(4) + 5 * MIN }); assert.equal(open.name, "Still open"); assert.equal(open.facts.forming, true);
  assert.match(find(c, { on: "candle" }, { moment: t(4) + TF }).name, /^Closed down/); // the moment on its close: it is closed
});
test("a run of candles is their highest and lowest, in either order, and counts back from the newest", () => {
  for (const g of [{ t: t(0), to: t(2) }, { t: t(2), to: t(0) }]) { const f = find(c, { on: "candle", ...g }); assert.deepEqual([f.facts.candles, f.facts.high, f.facts.low, f.name], [3, 103, 96, "3 candles"]); }
  assert.equal(find(c, { on: "candle", back: 3 }).facts.t, t(1)); assert.ok(find(c, { on: "candle", back: 9 }).missing);
});
test("a time without a candle is missing: before the first, after the last, in a hole", () => {
  assert.ok(find(c, { on: "candle", t: T0 - 1 }).missing); assert.ok(find(c, { on: "candle", t: t(4) + TF }).missing);
  const hole = chart(); hole.bars.splice(2, 1); assert.ok(find(hole, { on: "candle", t: T0 + 2 * TF }).missing); assert.ok(find(hole, { on: "volume", t: T0 + 2 * TF }).missing);
});
test("a part of a candle, and a wick that is not there", () => {
  const p = (i, part) => find(c, { on: "candle", t: t(i), part });
  assert.deepEqual([p(1, "body").hi, p(1, "body").lo], [102, 98]); assert.deepEqual([p(1, "lower wick").hi, p(1, "lower wick").lo], [98, 97]); assert.equal(p(1, "low").name, "Low 97.00");
  assert.match(p(3, "upper wick").missing, /no upper wick/); assert.match(p(3, "lower wick").missing, /no lower wick/); assert.ok(p(1, "tail").missing); assert.ok(find(c, { on: "candle", t: t(0), to: t(1), part: "body" }).missing);
});
test("each Nexus part says what the chart drew, the newest one without a time", () => {
  const says = (g) => find(c, g).name;
  assert.equal(says({ on: "break" }), "BOS up 100.50"); assert.equal(says({ on: "break", t: t(1) }), "CHoCH down 99.00"); assert.equal(says({ on: "swing" }), "LH 101.00"); assert.equal(says({ on: "swing", text: "Low" }), "Low 96.00");
  assert.equal(says({ on: "leg" }), "Low to LH"); assert.equal(says({ on: "level", name: "pdh" }), "PDH 102.20"); assert.equal(says({ on: "equal" }), "Equal highs 101.00"); assert.equal(says({ on: "session", name: "London" }), "London 97.00 to 103.00");
  assert.equal(says({ on: "ema" }), "Fast EMA over slow"); assert.equal(says({ on: "ema", which: "slow" }), "Slow EMA 101.00"); assert.equal(find(c, { on: "ema", to: t(1) }).facts.state, "crossing");
});
test("a thing the chart does not show is never lit: switched off, not there, not drawn yet, no candles", () => {
  for (const [part, g] of [["volume", { on: "volume" }], ["ema", { on: "ema" }], ["breaks", { on: "break" }], ["swings", { on: "swing" }], ["swings", { on: "leg" }], ["levels", { on: "level", name: "PDH" }], ["equal", { on: "equal" }], ["sessions", { on: "session" }]]) assert.ok(find(chart({ shown: { [part]: false } }), g).missing, part);
  for (const g of [{ on: "level", name: "PWH" }, { on: "session", name: "Asia" }, { on: "break", t: t(2) }, { on: "swing", text: "HH" }, { on: "leg", text: "High" }, { on: "drawing", id: "x" }, { on: "table", tf: "4H" }, { on: "moon" }, { on: "price" }, { on: "box", t: 1, to: 2, hi: 1, lo: 2 }, { on: "path", points: [] }]) assert.ok(find(c, g).missing, JSON.stringify(g));
  assert.ok(find(chart({ state: { overlay: null } }), { on: "break" }).missing); assert.ok(find({ ...c, bars: [] }, { on: "candle" }).missing);
});
test("the dashed swings, the chart's own under 1H, are lit at their turns, by Nexus's own word (the trader: 'you call them low/high and it is wrong')", () => {
  const o = chart(), d = chart({ state: { overlay: { ...o.state.overlay, overlay: [{ t1: t(0), y1: 103, t2: t(2), y2: 96, text: "HL" }, { t1: t(2), y1: 96, t2: t(3), y2: 101, live: true, text: "LH" }] } } }), a = find(d, { on: "inner" }), b = find(d, { on: "inner", t: t(2) });
  assert.equal(a.name, "15m LH 101.00"); assert.equal(a.facts.forming, true); assert.equal(b.name, "15m HL 96.00"); assert.deepEqual([b.t, b.p, b.bare, b.facts.forming], [t(2), 96, false, false]); // the solid Low stands there: its name goes inside the ring
  const alone = chart({ state: { overlay: { ...o.state.overlay, overlay: [{ t1: t(0), y1: 103, t2: t(1), y2: 97, text: "HL" }] } } }); assert.equal(find(alone, { on: "inner" }).bare, true);
  assert.ok(find(d, { on: "inner", t: t(1) }).missing); assert.ok(find(o, { on: "inner" }).missing); assert.ok(find({ ...d, shown: () => ({ ...ALL, swings: false }) }, { on: "inner" }).missing);
});
test("a sweep goes past the level and closes or opened back on this side of it", () => {
  const f = find(c, { on: "sweep", name: "PDH", t: t(0) }); assert.equal(f.name, "0.80 past PDH"); assert.equal(f.facts.side, "over"); assert.deepEqual([f.hi, f.lo], [103, 102.2]);
  assert.equal(find(c, { on: "sweep", p: 97.5, t: t(1) }).facts.side, "under"); assert.ok(find(c, { on: "sweep", p: 103, t: t(0) }).missing); // equal is not past
  assert.ok(find(c, { on: "sweep", name: "PDL", t: t(0) }).missing); assert.match(find(c, { on: "sweep", p: 102.998, t: t(0) }).name, /^Less than 0\.01/);
});
test("a drawing is a line or a box, and a hidden one is missing", () => {
  const d = (o) => ({ id: "a", points: [{ t: t(0), p: 5 }, { t: t(2), p: 3 }], style: { text: "4H demand" }, ...o }), see = (o) => find(c, { on: "drawing", id: "a" }, { drawings: [d(o)] });
  assert.equal(see({ tool: "rect" }).kind, "box"); assert.equal(see({ tool: "path" }).kind, "line"); assert.equal(see({ tool: "horzray", points: [{ t: t(0), p: 5 }] }).kind, "line"); assert.equal(see({ tool: "rect" }).name, "4H demand");
  assert.ok(see({ tool: "rect", hidden: true }).missing); assert.ok(see({ tool: "rect", vis: { "15m": false } }).missing);
});
test("a break and a swing turn show the candles that made them", () => {
  // "learn what makes a bos and choch, learning the candles" (the trader, 24 Dec 2026)
  const f = find(c, { on: "break", how: true }).how; assert.deepEqual([f.l.map((x) => x.time), f.on.map((x) => x.time), f.p], [[t(0), t(1), t(2), t(3)], [t(1), t(3)], 100.5]);
  assert.equal(find(c, { on: "break" }).how, null);
  const many = Array.from({ length: 40 }, (_, i) => bar(i, 100, 101 + (i === 3 ? 9 : 0), 99 - (i === 30 ? 5 : 0), 100)), at = (i) => many[i].time, more = (ov) => ({ ...c, bars: many, barAt: (x) => [...many].reverse().find((b) => b.time <= x) || null, state: { overlay: { ...c.state.overlay, ...ov } } });
  // a break far from its turn: the candles between are left out, and the gap is said
  const far = find(more({ breaks: [{ t1: at(3), t2: at(30), y: 99, dir: -1, isChoch: false }] }), { on: "break", how: true }).how; assert.deepEqual(far.l.map((x) => x && x.time), [at(2), at(3), at(4), null, at(28), at(29), at(30)]);
  // a swing high stands since a candle's low is the lowest of ten: the line is the lowest of the nine before it
  const sw = find(more({ swings: { labels: [{ t: at(3), y: 110, text: "High", isHigh: true, made: at(30) }] } }), { on: "swing", how: true }).how;
  assert.deepEqual([sw.on.map((x) => x.time), sw.p, sw.l.length, sw.l[1]], [[at(3), at(30)], 99, 12, null]);
});
test("a tag never lies on a lit thing or outside, takes the place with the fewest candles, and is left out without room", () => {
  const pane = { x1: 0, y1: 0, x2: 800, y2: 400 }, hits = (a, b) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
  for (const at of [{ x1: 390, x2: 410, y1: 190, y2: 210 }, { x1: 0, x2: 10, y1: 0, y2: 10 }, { x1: 790, x2: 800, y1: 390, y2: 400 }]) { const b = place(at, 120, 26, pane, [at], []); assert.ok(b && !hits(b, at)); assert.ok(b.x1 >= 0 && b.x2 <= 800 && b.y1 >= 0 && b.y2 <= 400); }
  const at = { x1: 390, x2: 410, y1: 190, y2: 210 }, above = { x1: 300, x2: 500, y1: 0, y2: 185 }; assert.ok(place(at, 120, 26, pane, [at], [above]).y1 > 185);
  assert.equal(place(at, 120, 26, pane, [pane], []), null);
  // a name of Nexus weighs more than any candle: the tag goes over candles before it goes over P4HL (24 Dec 2026)
  // the pointer runs through no name: a word close above the thing, a candle on each side: the free place above the word is not taken (24 Dec 2026)
  const word = { x1: 385, x2: 415, y1: 160, y2: 172 }, wall = [{ x1: 470, x2: 480, y1: 0, y2: 400 }, { x1: 320, x2: 330, y1: 0, y2: 400 }, { x1: 390, x2: 410, y1: 212, y2: 400 }], p = place(at, 120, 26, pane, [at], wall, [word]), mid = Math.max(p.x1 + 8, Math.min(p.x2 - 8, 400));
  assert.ok(p.y2 > 172 || mid < word.x1 || mid > word.x2, JSON.stringify(p));
  // PDL starts at its low, the words stand right under it, another tag on its left: the name still stands close, its pointer over no candle (24 Dec 2026)
  const low = { x1: 385, x2: 415, y1: 190, y2: 220 }, busy = Array.from({ length: 80 }, (_, i) => ({ x1: i * 10, x2: i * 10 + 6, y1: 90, y2: 186 })), foot = [low, { x1: 100, x2: 700, y1: 256, y2: 300 }, { x1: 290, x2: 372, y1: 195, y2: 230 }];
  const near = place(low, 80, 26, pane, foot, busy, [{ x1: 400, x2: 800, y1: 198, y2: 200 }], () => low); assert.ok(near.x1 - low.x2 < 30 && near.x1 > low.x2 && near.y1 > 200, JSON.stringify(near));
  // four scenes of the training the placing got wrong (24 Dec 2026). Each ends with where the box or the tag has to be
  const reach = { x1: 385, x2: 415, y1: 185, y2: 215 }, bars = (l) => l.map(([x1, x2, y1, y2]) => ({ x1, x2, y1, y2 })), big = (c, n) => place(at, 160, 160, pane, [at], bars(c), n, () => reach);
  // a name right over the thing: the box stands beside, its pointer does not cut the name
  const cut = big([[468, 476, 214, 246], [493, 503, 171, 201], [342, 352, 178, 247]], bars([[384, 416, 176, 188]])); assert.ok(cut.x1 >= 416 || cut.x2 <= 384 || cut.y1 >= 215, `the pointer runs through the name: ${JSON.stringify(cut)}`);
  // candles on the left: the box goes to the right, its pointer runs through none
  const clear = big([[453, 462, 189, 274], [470, 476, 150, 194], [361, 368, 177, 262], [400, 408, 279, 307], [319, 325, 110, 134]], bars([[406, 760, 271, 273]])); assert.ok(clear.x1 > 415, `the pointer runs through a candle: ${JSON.stringify(clear)}`);
  // the frame of the candle beside it touches its own: the tag never points through that one
  const beside = { x1: 413, x2: 437, y1: 170, y2: 230 }, shut = bars([[300, 500, 0, 150], [300, 500, 250, 400]]), tag = place(at, 120, 26, pane, [at, beside, ...shut], bars([[340, 346, 195, 205]]), [], () => reach); assert.ok(tag.x2 < 385, `the pointer runs through the other frame: ${JSON.stringify(tag)}`);
  // a tag never lies on the pointer of an earlier one
  const free = place(at, 120, 26, pane, [at], [], [], () => reach, null, [[{ x: 400, y: 100 }, { x: 400, y: 185 }]]); assert.ok(free.y1 >= 185 || free.x1 >= 400 || free.x2 <= 400, `on another pointer: ${JSON.stringify(free)}`);
  // a tall candle, its middle and its corners taken: the tag stands at its top edge, not across the chart
  const tall = { x1: 390, x2: 410, y1: 150, y2: 230 }, tight = place(tall, 120, 26, pane, [tall], [], [], () => tall), taken = bars([[300, 384, 0, 400], [416, 600, 0, 143], [416, 600, 183, 400], [300, 600, 236, 400], [300, 600, 0, 143]]);
  assert.ok(tight); const edge = place(tall, 120, 26, pane, [tall, ...taken], [], [], () => tall); assert.ok(edge && edge.x1 - tall.x2 < 30, `far from its candle: ${JSON.stringify(edge)}`);
  // a box stays where it stood a step before, unless a candle is under it now or the thing is far away
  const was = { x1: 180, x2: 340, y1: 120, y2: 280 }, stays = (c, a = at) => { const p = place(a, 160, 160, pane, [a], c, [], () => a, was); return p.x1 === 180 && p.y1 === 120; };
  assert.ok(stays([])); assert.ok(!stays([{ x1: 200, x2: 206, y1: 0, y2: 400 }])); assert.ok(!stays([], { x1: 690, x2: 710, y1: 190, y2: 210 }));
  const name = { x1: 300, x2: 500, y1: 150, y2: 190 }, all = [{ x1: 0, x2: 800, y1: 195, y2: 400 }], b2 = place(at, 120, 26, pane, [at], all, [name]); assert.ok(b2.x2 <= name.x1 || b2.x1 >= name.x2 || b2.y2 <= name.y1 || b2.y1 >= name.y2);
});

test("one line of a session: from the candle that made it to where it ends, and none for a side the chart does not draw", () => {
  const got = find(c, { on: "session", name: "London", side: "high" });
  assert.deepEqual(got.pts, [{ t: t(1), p: 103 }, { t: t(3), p: 103 }]); assert.equal(got.name, "London high 103.00"); assert.equal(got.facts.end, t(3));
  assert.ok(find(c, { on: "session", name: "London", side: "low" }).missing);
});

test("a pointer keeps off a name of Nexus, sooner on candles than through it", () => {
  const pane = { x1: 0, y1: 0, x2: 800, y2: 400 }, box = (x1, x2, y1, y2) => ({ x1, x2, y1, y2 }), at = box(390, 410, 190, 210), hits = (a, b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;
  const word = box(385, 415, 160, 172), busy = [box(0, 338, 0, 400), box(462, 800, 0, 400), box(338, 462, 212, 400)], t = place(at, 120, 26, pane, [at], busy, [word]);
  assert.ok(!hits(t, word) && !(t.y2 <= word.y1 && t.x1 < 400 && t.x2 > 400), JSON.stringify(t));
});
