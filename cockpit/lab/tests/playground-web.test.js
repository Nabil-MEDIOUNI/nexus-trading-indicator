// The playground's counting part on the page (cockpit/web/lab-playground.js, NexusPlayground), each answer written by hand
// first: the session clock against the lab's own (clocks.js), the touch read from 5m candles, the races at 15:30 and 23:59,
// the gates, the luck drawn by whole days, the cone's bands and a trade's counts.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const PG = require("../../../cockpit/web/lab-playground.js");
const { clocksOf } = require("../clocks.js");

const MIN = 60000, M5 = 5 * MIN;

test("the session clock in the browser is the lab's own, over the clock change weeks of eight years", () => {
  const dates = [];
  for (let y = 2017; y <= 2024; y++) for (const md of ["01-10", "03-05", "03-12", "03-20", "03-28", "04-02", "06-15", "10-25", "10-30", "11-03", "11-08", "12-31"]) dates.push(`${y}-${md}`);
  for (const d of dates) {
    const want = clocksOf(d), got = PG.clocksAt(want.asia.from);
    assert.deepEqual([got.asiaTo, got.londonFrom, got.londonTo, got.nyOpen], [want.asia.to, want.london.from, want.london.to, want.nyOpen], d);
  }
});

// a winter day: Asia 01:00 to 05:00 Berlin (00:00 to 04:00 UTC), London 08:00 to 11:00 Berlin, New York 15:30 Berlin
const C = PG.clocksAt(Date.UTC(2024, 0, 10, 1, 0)); // 20:00 New York on the 9th
const bar = (t, h, l, c) => ({ time: t, open: c, high: h, low: l, close: c });
function day(extra) {
  const bars = [];
  for (let t = C.asiaFrom; t < C.asiaTo; t += M5) bars.push(bar(t, 110, 100, 105)); // Asia 100 to 110
  for (let t = C.asiaTo; t < C.nyOpen + M5; t += M5) bars.push(bar(t, 108, 102, 104));
  for (const [t, h, l, c] of extra) { const i = bars.findIndex((b) => b.time === t); bars[i] = bar(t, h, l, c); }
  return bars;
}

test("clocksAt: 20:00 New York to 15:30 Berlin, in UTC", () => {
  assert.equal(C.asiaFrom, Date.UTC(2024, 0, 10, 1, 0));
  assert.equal(C.asiaTo, Date.UTC(2024, 0, 10, 5, 0));
  assert.equal(C.londonFrom, Date.UTC(2024, 0, 10, 7, 0));
  assert.equal(C.nyOpen, Date.UTC(2024, 0, 10, 14, 30));
});

test("the touch: known at its 5m candle's close, never before", () => {
  const t = C.londonFrom + 30 * MIN, bars = day([[t, 111, 104, 109]]);
  assert.equal(PG.touchAt(bars, C, t + M5 - 1).state, "waiting"); // the candle is still forming
  const k = PG.touchAt(bars, C, t + M5);
  assert.deepEqual([k.state, k.box, k.side, k.line, k.range, k.start, k.startPrice], ["touch", "london", "high", 110, 10, t + M5, 109]);
  assert.equal(PG.touchAt(bars, C, C.asiaTo - 1).state, "asia");
});

test("the touch: Early Sweep waits for 08:00 and starts there, one candle on both lines has no side, none by 15:30 is inside", () => {
  const e = C.asiaTo + 20 * MIN, early = day([[e, 104, 99, 101]]);
  const w = PG.touchAt(early, C, e + M5);
  assert.deepEqual([w.state, w.box, w.side], ["early wait", "early", "low"]);
  const s = PG.touchAt(early, C, C.londonFrom);
  assert.deepEqual([s.state, s.start, s.startPrice, s.line], ["touch", C.londonFrom, 104, 100]);
  const both = PG.touchAt(day([[C.londonTo + 10 * MIN, 111, 99, 105]]), C, C.nyOpen);
  assert.deepEqual([both.state, both.box], ["no side", "late"]);
  assert.equal(PG.touchAt(day([]), C, C.nyOpen + M5).state, "inside");
  assert.equal(PG.touchAt(day([[C.nyOpen, 120, 90, 100]]), C, C.nyOpen + 2 * M5).state, "inside"); // 15:30 on is no case
});

test("firstAt: a race decided in minute m is known from m + 1", () => {
  assert.equal(PG.firstAt(["on", 30], 30), "neither");
  assert.equal(PG.firstAt(["on", 30], 31), "on");
  assert.equal(PG.firstAt(["neither", null], 900), "neither");
  assert.equal(PG.firstAt(null, 10), null);
});

test("races: from the start each race reads to its own 15:30, from the line it starts at the touch (minutes from the start, before it)", () => {
  const c = { day: "a", touch: -20, ny: 100, end: 600, raceStart: ["back", 90], raceLine: ["on", 110], normal: [{ race: ["on", 50], ny: 40, end: 60 }], level: [{ at: 50, race: ["back", 40] }] };
  const s = PG.races([c], "start");
  assert.deepEqual([s.own[0].ny, s.own[0].end], ["back", "back"]);
  assert.deepEqual([s.base[0].ny, s.base[0].end], ["neither", "on"]);
  const l = PG.races([c], "line"); // the line's clock: 15:30 is 100 + 20 minutes after the touch
  assert.deepEqual([l.own[0].ny, l.own[0].end], ["on", "on"]);
  assert.deepEqual([l.base[0].ny, l.base[0].end], ["back", "back"]); // 15:30 is 50 minutes after the level's own start
});

test("the gate: 100 cases on 50 days", () => {
  const mk = (n, days) => Array.from({ length: n }, (_, i) => ({ day: `d${i % days}` }));
  assert.equal(PG.enough(mk(100, 50)), true);
  assert.equal(PG.enough(mk(99, 50)), false);
  assert.equal(PG.enough(mk(200, 49)), false);
});

test("luck is drawn by whole days: two cases of one day always move together", () => {
  const items = [];
  for (let d = 0; d < 60; d++) for (let k = 0; k < 2; k++) items.push({ day: `d${d}`, end: d % 2 ? "on" : "back" });
  const l = PG.shares(items, "end").luck;
  assert.equal(l.value, 0.5);
  assert.ok(l.low < 0.5 && l.high > 0.5 && l.low > 0.3 && l.high < 0.7, JSON.stringify(l));
  assert.equal(l.days, 60);
  assert.deepEqual(PG.shares(items, "end", 7).luck, PG.shares(items, "end", 7).luck); // seeded: the same twice
});

test("bands: the cone ends where fewer than 30 paths are left, in Asia ranges", () => {
  const paths = Array.from({ length: 40 }, (_, k) => (k < 30 ? [0, k, 2 * k] : [0, k]));
  const b = PG.bands(paths);
  assert.equal(b.length, 3);
  assert.equal(b[2].n, 30);
  assert.equal(b[1].p50, 0.195); // the middle of 0..39 hundredths
  assert.equal(PG.bands(paths.slice(0, 29)).length, 0);
});

test("cone from the start subtracts each case's own start, from the line it does not", () => {
  const cases = Array.from({ length: 30 }, (_, k) => ({ day: `d${k}`, path: [10, 20], ref: 10 }));
  assert.deepEqual(PG.cone(cases, "start").own.map((r) => r.p50), [0, 0.1]);
  assert.deepEqual(PG.cone(cases, "line").own.map((r) => r.p50), [0.1, 0.2]);
});

test("select: one split's group, and this market only", () => {
  const cases = [{ mine: true, facts: { bias: "with", h4: [1, 0, 0] } }, { mine: false, facts: { bias: "against", h4: [-1, 0, 0] } }, { mine: false, facts: { bias: "with", h4: [1, 0, 0] } }];
  assert.equal(PG.select(cases, { split: "bias", group: "with" }).length, 2);
  assert.equal(PG.select(cases, { scope: "mine", split: "bias", group: "with" }).length, 1);
  assert.equal(PG.select(cases, { split: "h4swing", group: -1 }).length, 1);
  assert.equal(PG.select(cases, { split: "nope", group: 1 }).length, 3);
});

test("trades: fills, ends, the middle and the best trade's share", () => {
  const p = (code, R) => ({ day: `d${Math.random()}`, plays: [[code, R, 5, 30, 0.4, 1.2]] });
  const cases = [p(1, 2), p(1, 2), p(2, -1), p(3, null), p(0, null), p(5, null), p(8, null)];
  const s = PG.trades(cases, 0);
  assert.deepEqual([s.cases, s.fills, s.ended, s.wins, s.open, s.noTrigger, s.noTrade, s.dropped], [7, 4, 3, 2, 1, 1, 1, 1]);
  assert.equal(s.median, 2);
  assert.equal(s.mean.value, 1);
  assert.equal(s.bestShare, 2 / 3);
  assert.equal(s.enough, false);
});

test("every split names groups its facts can hold", () => {
  const f = { bias: "with", d1: [1, 1, 0], h4: [-1, 1, 1], h1: [1, 1, -1], m15: [1, 1, 1], m5: [1, 1, 1], board: true, levels: { "15m": "at the line", "1h": "none", "4h": "none", prevDay: "far" }, atLondonOpen: "back inside" };
  for (const s of PG.SPLITS) assert.ok(s.groups.some(([g]) => g === s.of(f)), s.id);
});

test("stepOf: the last 5m candle closed by a moment, counted from the start", () => {
  const st = Date.UTC(2024, 0, 10, 9, 0);
  assert.equal(PG.stepOf(st, st + M5 - 1), -1); // none closed yet
  assert.equal(PG.stepOf(st, st + M5), 0);
  assert.equal(PG.stepOf(st, st + 3 * M5 + 4 * MIN), 2);
});

test("raceOn: a quarter range from step k, read on the closes after it", () => {
  assert.equal(PG.raceOn([0, 10, 20, 40], 1, 3), "on"); // 40 - 10 = 30
  assert.equal(PG.raceOn([0, 10, -10, 40], 1, 3), "on"); // -10 - 10 = -20 is not yet a quarter back, then 30 on
  assert.equal(PG.raceOn([0, 10, -16, 40], 1, 3), "back");
  assert.equal(PG.raceOn([0, 10, 20, 40], 1, 2), "neither");
  assert.equal(PG.raceOn([0, 10, null, 40], 1, 3), "unknown");
});

test("nowCone: cases like this stood within a quarter range at the same step, re-anchored there", () => {
  const cases = [];
  for (let d = 0; d < 60; d++) {
    // half the days stood at 50 at step 2 and went up 30, half at 0 and went down 30
    const hi = d % 2 === 0;
    cases.push({ day: `d${d}`, ny: 15, path: hi ? [0, 20, 50, 60, 80] : [0, -10, 0, -10, -30], events: { choch5: hi ? 5 : 20 } });
  }
  const nc = PG.nowCone(cases, 2, 45);
  assert.equal(nc.like.length, 30);
  assert.equal(nc.all.length, 60);
  assert.deepEqual(nc.own.map((r) => r.p50), [0, 0.1, 0.3]);
  assert.deepEqual(nc.likeRaces[0], { day: "d0", recent: undefined, ny: null, end: "on" }); // 15:30 is step 2: past it
  // the tool as he reads it: fired by 15 minutes (step 2) or not yet
  assert.equal(PG.nowCone(cases, 2, 20, { window: 100, tool: "choch5", fired: true }).like.length, 30);
  assert.equal(PG.nowCone(cases, 2, 20, { window: 100, tool: "choch5", fired: false }).like.length, 30);
  assert.equal(PG.nowCone(cases, 9, 0).like.length, 0); // past the path's end
});

test("nowCone stays fast: 2,400 cases of 190 steps in well under a replay step", () => {
  const r = PG.rng(3), cases = [];
  for (let i = 0; i < 2400; i++) { let v = 0; const path = []; for (let k = 0; k < 190; k++) { v += (r() - 0.5) * 20; path.push(Math.round(v)); } cases.push({ day: `d${i % 900}`, ny: 440, path, events: {} }); }
  const t0 = performance.now();
  for (let k = 30; k < 40; k++) PG.nowCone(cases, k, 0); // a new step each time: nothing kept from the step before
  const each = (performance.now() - t0) / 10;
  assert.ok(each < 60, `${each.toFixed(1)} ms a step`);
});

test("odd candles: none, unsorted, or with no price never make a line (2026-12-15, an adversarial test)", () => {
  assert.equal(PG.touchAt(undefined, C, C.nyOpen).state, "asia");
  const t = C.londonFrom + 30 * MIN, bars = day([[t, 111, 104, 109]]);
  const shuffled = [...bars].reverse();
  assert.deepEqual(PG.touchAt(shuffled, C, t + M5), PG.touchAt(bars, C, t + M5));
  const holed = bars.map((b, i) => (i === 3 ? { ...b, high: NaN, low: NaN } : b));
  assert.equal(PG.touchAt(holed, C, t + M5).state, "touch");
});

test("nowCone with no price now finds no case like it, and tools count the same firings they time", () => {
  const cases = Array.from({ length: 40 }, (_, d) => ({ day: `d${d}`, ny: 100, end: 900, path: [0, 0, 0, 0], events: { choch5: d < 20 ? 10 : 400 } }));
  assert.equal(PG.nowCone(cases, 1, null).like.length, 0);
  const t = PG.tools(cases).find((x) => x.key === "choch5");
  assert.equal(t.fired, 20);
  assert.equal(t.middle, 10); // never the firings after 15:30
});

test("the Nexus table of a case: coded by runs, read back step by step", () => {
  const G = require("../playground.js");
  assert.equal(G.rle(["w", "w", "a", "n", "x"]), "w2a1n1x1");
  assert.equal(G.rle([]), "");
  assert.deepEqual(Array.from(PG.unrle("w2a1n1x1")), [1, 1, -1, 0, 9]);
  assert.deepEqual(Array.from(PG.unrle("")), []);
  assert.deepEqual(Array.from(PG.unrle(undefined)), []);
  const c = { table: { "4h": "w3 a1w2 n3", "1h": "x3 x3 x3" } };
  const t = PG.tableOfCase(c);
  assert.deepEqual(Array.from(t["4h"].swing), [-1, 1, 1]);
  assert.equal(t["15m"].internal.length, 0, "a timeframe the case lacks reads as nothing");
  assert.equal(PG.tableOfCase(c), t, "decoded once a case");
  assert.equal(PG.tableOfCase({}), null);
});

test("a case is like today only when every picked cell read the same at the same step", () => {
  const c = { table: { "4h": "w3 a1w2 n3", "1h": "x3 x3 x3" } };
  assert.equal(PG.cellsOk(c, [], 0), true);
  assert.equal(PG.cellsOk(c, null, 0), true);
  assert.equal(PG.cellsOk(c, [{ tf: "4h", col: "swing", v: -1 }], 0), true);
  assert.equal(PG.cellsOk(c, [{ tf: "4h", col: "swing", v: -1 }], 1), false);
  assert.equal(PG.cellsOk(c, [{ tf: "4h", col: "swing", v: 1 }, { tf: "4h", col: "internal", v: 1 }], 2), true);
  assert.equal(PG.cellsOk(c, [{ tf: "4h", col: "swing", v: 1 }], 3), false, "a step past the case's day matches nothing");
  assert.equal(PG.cellsOk(c, [{ tf: "1h", col: "ema", v: 1 }], 0), false, "no candle yet is never a match");
  assert.equal(PG.cellsOk(c, [{ tf: "1d", col: "ema", v: 1 }], 0), false, "a timeframe the case lacks is never a match");
  assert.equal(PG.cellsOk({}, [{ tf: "4h", col: "swing", v: 1 }], 0), false, "a case built before the table matches no cell");
});

test("nowCone keeps only the cases whose table matches", () => {
  const path = Array(190).fill(10);
  let n = 0;
  const mk = (sw) => ({ path, end: 950, day: `d${n++}`, table: { "4h": `w190 ${sw}190 w190` } });
  const cases = [...Array(60)].map(() => mk("w")).concat([...Array(40)].map(() => mk("a")));
  assert.equal(PG.nowCone(cases, 5, 10, {}).like.length, 100);
  assert.equal(PG.nowCone(cases, 5, 10, { cells: [{ tf: "4h", col: "swing", v: -1 }] }).like.length, 40);
  assert.equal(PG.nowCone(cases, 5, 10, { cells: [{ tf: "4h", col: "swing", v: 1 }] }).like.length, 60);
});

test("today's table at a moment reads closed candles only, turned to the touch", () => {
  const H = 3600000, bars = [];
  for (let i = 0; i < 300; i++) { const p = 100 + Math.sin(i / 7) * 5 + i * 0.05; bars.push({ time: i * H, open: p, high: p + 1, low: p - 1, close: p + 0.2, volume: 1 }); }
  const E = require("../../../cockpit/engine/market.js"), { SETTINGS } = require("../../../cockpit/engine/nexus-overlay.js");
  const full = PG.seriesOf(E, SETTINGS, "1h", bars);
  const at = 200 * H; // candle 199 closed, candle 200 forming
  const up = PG.tableAt({ "1h": full }, at, 1)["1h"], down = PG.tableAt({ "1h": full }, at, -1)["1h"];
  const sg = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);
  assert.deepEqual(up, { internal: sg(full.internal[199].state), swing: sg(full.swing[199].bias), ema: sg(full.ema[199].state) });
  for (const k of ["internal", "swing", "ema"]) assert.equal(down[k], -up[k] || 0);
  // no lookahead: the same moment on a series cut at it reads the same
  const cut = PG.seriesOf(E, SETTINGS, "1h", bars.slice(0, 200));
  assert.deepEqual(PG.tableAt({ "1h": cut }, at, 1)["1h"], up);
  assert.equal(PG.tableAt({ "1h": full }, H - 1, 1)["1h"], null, "before the first close: no reading");
  assert.equal(PG.tableAt({}, at, 1)["1h"], null);
});

test("a mix of conditions has one name, whatever the order it was picked in", () => {
  const a = PG.mixOf({ cells: [{ tf: "4h", col: "swing" }, { tf: "1h", col: "internal" }], split: "bias", tool: "choch5:1" });
  const b = PG.mixOf({ cells: [{ tf: "1h", col: "internal" }, { tf: "4h", col: "swing" }], split: "bias", tool: "choch5:1" });
  assert.deepEqual(a, b);
  assert.deepEqual(a, ["cell:1h.internal", "cell:4h.swing", "split:bias", "tool:choch5:1"]);
  assert.deepEqual(PG.mixOf({ cells: [{ tf: "4h", col: "swing", v: -1 }, { tf: "1h", col: "ema", v: 0 }] }), ["cell:1h.ema=n", "cell:4h.swing=a"]);
  assert.deepEqual(PG.mixOf({}), []);
});

test("moves from here: the furthest each way from each case's own close at the step, to a step or its day's end", () => {
  // path in hundredths of a range: 0, 50, -30, 120, 10. From step 1 (50): up to 120 is 0.7, down to -30 is 0.8
  const c = { path: [0, 50, -30, 120, 10], end: 25 };
  let m = PG.moves([c], 1, Infinity);
  assert.equal(m.beyond.n, 1);
  assert.ok(Math.abs(m.beyond.mid - 0.7) < 1e-9 && Math.abs(m.back.mid - 0.8) < 1e-9);
  m = PG.moves([c], 1, 2); // to step 2 only
  assert.ok(Math.abs(m.beyond.mid - 0) < 1e-9 && Math.abs(m.back.mid - 0.8) < 1e-9);
  assert.equal(PG.moves([c], 4, Infinity).beyond.n, 0, "the day's last step has nothing after it");
  const short = { path: [0, 50, -30, 120, 10], end: 10 }; // its day ends after two steps
  assert.equal(PG.moves([short], 1, Infinity).beyond.n, 0);
});

test("a split in a try's name carries the group read, by its place", () => {
  assert.equal(PG.splitPart("bias", "against"), "bias=1");
  assert.equal(PG.splitPart("board", "false"), "board=1");
  assert.equal(PG.splitPart("h4swing", "-1"), "h4swing=1");
  assert.equal(PG.splitPart("prevDay", "none"), "prevDay=5");
  assert.equal(PG.splitPart("bias", "nothing"), "");
  assert.equal(PG.splitPart("zzz", "with"), "");
  assert.notDeepEqual(PG.mixOf({ cells: [{ tf: "4h", col: "swing" }], split: PG.splitPart("bias", "with") }), PG.mixOf({ cells: [{ tf: "4h", col: "swing" }], split: PG.splitPart("bias", "against") }));
});
