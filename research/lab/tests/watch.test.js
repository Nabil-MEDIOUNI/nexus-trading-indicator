// The watch on live candles (research/lab/watch.js, LAB.md board line 3.5), on a made up clock and a made up feed: each
// test is one thing a laptop does in a morning. The feed shows a minute's candle `lag` seconds after it closes, as the
// history keeper stores it. The desk says "current" unless a test says otherwise.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const W = require("../watch.js");
const { day, at, DATE, C, FIRST, MIN } = require("../hand-cases.js");

const S = 1000;
// a feed of one market: the candles closed `lag` seconds or more before now, and BTC and ETH trading every minute
function feed(bars, { lag = 20, silent = null, coins = ["AAA"] } = {}) {
  const visible = (b, now) => b.time + MIN + lag * S <= now;
  let now = 0;
  const read = {
    markets: coins,
    bars: (coin, from, to) => bars.filter((b) => b.time >= from && b.time < to && visible(b, now)),
    first: () => FIRST,
    tick: () => 0.1,
    silences: () => (silent ? [silent] : []),
  };
  return { read, at: (t) => { now = t; return read; } };
}
const CURRENT = { history: { state: "current", until: Infinity } };
// the watch ticking every 5 seconds from `from` to `to`, the desk's answer from `desk(t)`
function play(state, f, from, to, desk = () => CURRENT, step = W.TICK_MS) {
  for (let t = from; t <= to; t += step) W.tickCore(state, t, desk(t), f.at(t));
  return state;
}
const countOf = (bars, f, date = DATE) => { f.at(Infinity); return W.countDay(date, { ...f.read, bars: (coin, a, b) => bars.filter((x) => x.time >= a && x.time < b) }); };
const morning = (o) => ({ from: C.asia.to - 10 * MIN, to: C.nyOpen + 15 * MIN, ...o });

test("open all morning: a London touch seen 20 s after its candle closes is the same, on time", () => {
  const bars = day({ "08:31": { high: 110.1 } }), f = feed(bars, { lag: 20 }), m = morning();
  const s = play(W.fresh(m.from), f, m.from, m.to);
  const seen = s.cases[DATE].AAA;
  assert.strictEqual(seen.box, "london");
  assert.strictEqual(seen.at, at("08:31"));
  assert.ok(seen.seenAt >= at("08:35") && seen.seenAt <= at("08:35") + 25 * S, "known at the 5m close, seen 20 s on");
  const d = W.compareDay(s, DATE, countOf(bars, f), m.to);
  assert.deepStrictEqual([d.events, d.same, d.late, d.missing, d.extra, d.notWatched], [1, 1, 0, 0, 0, 0]);
});

test("a feed slower than the alert: the 5m candle's last minute 90 s late is late, with its delay", () => {
  const bars = day({ "09:04": { low: 99.9 } }), f = feed(bars, { lag: 90 }), m = morning();
  const s = play(W.fresh(m.from), f, m.from, m.to);
  const d = W.compareDay(s, DATE, countOf(bars, f), m.to);
  assert.deepStrictEqual([d.same, d.late], [0, 1]);
  assert.ok(d.rows[0].delayS >= 90 && d.rows[0].delayS <= 95, `delay ${d.rows[0].delayS}`);
});

test("the laptop asleep from 08:00 to 09:30: a touch at 08:31 is not watched, never missing nor late", () => {
  const bars = day({ "08:31": { high: 110.1 } }), f = feed(bars), m = morning();
  const s = W.fresh(m.from);
  play(s, f, m.from, at("08:00"));
  play(s, f, at("09:30"), m.to); // no tick between: the lid was closed
  assert.ok(s.cases[DATE].AAA.seenAt >= at("09:30"), "seen when it woke, from the candles caught up");
  assert.ok(s.away.some(([a, b, why]) => a <= at("08:00") && b >= at("09:30") && /away/.test(why)));
  const d = W.compareDay(s, DATE, countOf(bars, f), m.to);
  assert.deepStrictEqual([d.events, d.notWatched], [0, 1]);
});

test("asleep before, awake for the touch: counted", () => {
  const bars = day({ "10:12": { low: 99.9 } }), f = feed(bars), m = morning();
  const s = W.fresh(m.from);
  play(s, f, m.from, at("07:00"));
  play(s, f, at("09:00"), m.to);
  const d = W.compareDay(s, DATE, countOf(bars, f), m.to);
  assert.deepStrictEqual([d.events, d.same, d.notWatched], [1, 1, 0]);
});

test("a touch early in its 5m candle 90 s late is still on time: the alert waits for the 5m close anyway", () => {
  const bars = day({ "09:02": { low: 99.9 } }), f = feed(bars, { lag: 90 }), m = morning();
  const s = play(W.fresh(m.from), f, m.from, m.to);
  const d = W.compareDay(s, DATE, countOf(bars, f), m.to);
  assert.deepStrictEqual([d.same, d.late], [1, 0]);
});

test("a watch started after the morning's window begins with the next day", () => {
  assert.strictEqual(W.fresh(C.nyOpen + MIN).firstDate, "2026-01-15");
  assert.strictEqual(W.fresh(C.asia.from).firstDate, DATE);
});

test("the history catching up after a wake: the minutes it is behind are not watched", () => {
  const bars = day({ "09:02": { low: 99.9 } }), f = feed(bars), m = morning();
  const behind = (t) => (t >= at("08:50") && t < at("09:20") ? { history: { state: "behind", until: 0 } } : CURRENT);
  const s = play(W.fresh(m.from), f, m.from, m.to, behind);
  assert.ok(s.away.some(([a, b, why]) => a <= at("08:50") + 5 * S && b >= at("09:20") - 5 * S && why === "the history was behind"));
  const d = W.compareDay(s, DATE, countOf(bars, f), m.to);
  assert.deepStrictEqual([d.events, d.notWatched], [0, 1]);
});

test("the desk not answering for a while is not watched, and says why", () => {
  const bars = day({ "09:02": { low: 99.9 } }), f = feed(bars), m = morning();
  const s = play(W.fresh(m.from), f, m.from, m.to, (t) => (t >= at("09:00") && t < at("09:10") ? null : CURRENT));
  assert.ok(s.away.some(([, , why]) => why === "the desk did not answer"));
  assert.strictEqual(W.compareDay(s, DATE, countOf(bars, f), m.to).notWatched, 1);
});

test("a candle that changed after the watch saw it: extra, and the count's own touch missing", () => {
  const liveBars = day({ "08:31": { high: 110.1 } }), stored = day({ "09:40": { high: 110.2 } }), f = feed(liveBars), m = morning();
  const s = play(W.fresh(m.from), f, m.from, m.to);
  const d = W.compareDay(s, DATE, countOf(stored, feed(stored)), m.to);
  assert.deepStrictEqual([d.extra, d.missing, d.same], [1, 1, 0]);
});

test("a touch the count has and the watch never saw while watching: missing", () => {
  const bars = day({ "09:12": { high: 110.1 } }), m = morning();
  const s = play(W.fresh(m.from), feed(day()), m.from, m.to); // the feed never showed the touch
  const d = W.compareDay(s, DATE, countOf(bars, feed(bars)), m.to);
  assert.deepStrictEqual([d.missing, d.events], [1, 1]);
});

test("the exchange silent before the touch: unknown both ways, no case and nothing wrong", () => {
  const hole = [at("06:30"), at("06:50")];
  const bars = day({ "08:20": { low: 99.9 } }, { drop: [hole] }), f = feed(bars, { silent: hole }), m = morning();
  const s = play(W.fresh(m.from), f, m.from, m.to);
  assert.deepStrictEqual(s.cases[DATE], {});
  const d = W.compareDay(s, DATE, countOf(bars, f), m.to);
  assert.deepStrictEqual([d.events, d.notWatched], [0, 0]);
});

test("an inside morning and a touch after 15:30: no case either way", () => {
  const bars = day({ "15:30": { high: 112 } }), f = feed(bars), m = morning();
  const s = play(W.fresh(m.from), f, m.from, m.to);
  assert.deepStrictEqual(s.cases[DATE], {});
  assert.strictEqual(W.compareDay(s, DATE, countOf(bars, f), m.to).events, 0);
});

test("a case is kept at its first sighting: later ticks never move it", () => {
  const bars = day({ "08:31": { high: 110.1 }, "09:00": { low: 99.9 } }), f = feed(bars), m = morning();
  const s = play(W.fresh(m.from), f, m.from, m.to);
  assert.strictEqual(s.cases[DATE].AAA.at, at("08:31"));
  assert.strictEqual(s.cases[DATE].AAA.side, "high");
});

test("a touch in the forming 5m candle waits for its close: never seen before it is known", () => {
  const bars = day({ "08:31": { high: 110.1 } }), f = feed(bars, { lag: 1 }), m = morning();
  const s = play(W.fresh(m.from), f, m.from, m.to);
  assert.ok(s.cases[DATE].AAA.seenAt >= at("08:35"));
});

test("a whole day off: compared at the next start, every case not watched", () => {
  const bars = day({ "08:31": { high: 110.1 } }), f = feed(bars), s = W.fresh(C.asia.from - 3 * 60 * MIN);
  W.tickCore(s, C.asia.from - 3 * 60 * MIN, CURRENT, f.at(C.asia.from - 3 * 60 * MIN));
  const next = C.dayEnd + 10 * 60 * MIN; // the laptop was off all day
  W.tickCore(s, next, CURRENT, f.at(next));
  assert.deepStrictEqual(W.daysDue(s, next, { history: { state: "current", until: next } }), [DATE]);
  const d = W.compareDay(s, DATE, countOf(bars, f), next);
  assert.deepStrictEqual([d.events, d.notWatched, d.watchedMinutes], [0, 1, 0]);
});

test("a day is compared only once the history reaches past its end, and only once", () => {
  const s = W.fresh(C.asia.from);
  assert.deepStrictEqual(W.daysDue(s, C.dayEnd + 60 * MIN, { history: { state: "current", until: C.dayEnd + 10 * MIN } }), []);
  assert.deepStrictEqual(W.daysDue(s, C.dayEnd + 60 * MIN, { history: { state: "behind", until: C.dayEnd + 60 * MIN } }), []);
  assert.deepStrictEqual(W.daysDue(s, C.dayEnd + 60 * MIN, { history: { state: "current", until: C.dayEnd + 40 * MIN } }), [DATE]);
  s.compared[DATE] = { date: DATE };
  assert.deepStrictEqual(W.daysDue(s, C.dayEnd + 60 * MIN, { history: { state: "current", until: C.dayEnd + 40 * MIN } }), []);
});

test("a restart: the state is read back and the minutes the watch was down are not watched", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "watch-")), file = path.join(dir, "state.json");
  const bars = day({ "09:12": { high: 110.1 } }), f = feed(bars), m = morning();
  const s = play(W.fresh(m.from), f, m.from, at("09:00"));
  W.writeWhole(file, s);
  const back = W.loadState(file, at("09:30"));
  play(back, f, at("09:30"), m.to);
  assert.ok(back.away.some(([a, b]) => a <= at("09:00") && b >= at("09:30")));
  assert.strictEqual(W.compareDay(back, DATE, countOf(bars, f), m.to).notWatched, 1, "the touch fell while the watch was down");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("a stop in the middle of a save: the file before stays whole, and a broken one starts afresh", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "watch-")), file = path.join(dir, "state.json");
  const s = W.fresh(1000);
  s.watched = [[1, 2]];
  W.writeWhole(file, s);
  fs.writeFileSync(`${file}.999.tmp`, '{"v":1,"watch'); // a save cut off before its swap
  assert.deepStrictEqual(W.loadState(file, 5).watched, [[1, 2]]);
  fs.writeFileSync(file, '{"v":1,"wat'); // and a file itself broken
  assert.deepStrictEqual(W.loadState(file, 5).watched, []);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("one runner at a time: a live runner's lock is refused, a dead or silent one is taken over", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "watch-")), lock = path.join(dir, "runner.lock");
  fs.writeFileSync(lock, JSON.stringify({ pid: process.ppid, beat: Date.now() }));
  assert.strictEqual(W.takeLock(lock, Date.now()), false, "the parent process is alive and beat just now");
  fs.writeFileSync(lock, JSON.stringify({ pid: process.ppid, beat: Date.now() - 120000 }));
  assert.strictEqual(W.takeLock(lock, Date.now()), false, "two minutes: a laptop just awake beats again within seconds");
  fs.writeFileSync(lock, JSON.stringify({ pid: process.ppid, beat: Date.now() - 200000 }));
  assert.strictEqual(W.takeLock(lock, Date.now()), true, "silent past three minutes");
  fs.writeFileSync(lock, JSON.stringify({ pid: 2 ** 30, beat: Date.now() }));
  assert.strictEqual(W.takeLock(lock, Date.now()), true, "no such process");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("the watch down 20 s (the desk restarted, the watch killed): not watched, so a sighting it delays is never late", () => {
  const bars = day({ "09:04": { low: 99.9 } }), f = feed(bars, { lag: 5 }), m = morning();
  const s = W.fresh(m.from);
  play(s, f, m.from, at("09:05"));
  play(s, f, at("09:05") + 20 * S, m.to); // the 5m close and the alert fell in the 20 s it was down
  const d = W.compareDay(s, DATE, countOf(bars, f), m.to);
  assert.deepStrictEqual([d.late, d.same, d.notWatched], [0, 0, 1]);
  const t = W.fresh(m.from); // and the ticks of a busy desk, 9.5 s apart, are watched
  play(t, f, m.from, m.to, () => CURRENT, 9500);
  assert.strictEqual(W.compareDay(t, DATE, countOf(bars, f), m.to).notWatched, 0);
});

test("the clock set back is not watched either", () => {
  const s = W.fresh(at("09:00")), f = feed(day());
  W.tickCore(s, at("09:00"), CURRENT, f.at(at("09:00")));
  W.tickCore(s, at("08:59"), CURRENT, f.at(at("08:59")));
  assert.deepStrictEqual(s.watched, []);
  assert.strictEqual(s.away.length, 1);
});

test("the sheet: the totals, and the bound none wrong gives", () => {
  const s = W.fresh(0);
  s.compared = { a: { date: "a", events: 300, same: 300, late: 0, missing: 0, extra: 0, notWatched: 4 } };
  const sh = W.sheetOf(s, 0);
  assert.strictEqual(sh.totals.wrong, 0);
  assert.ok(sh.bound.upTo > 0.0098 && sh.bound.upTo < 0.01, `${sh.bound.upTo}`);
});

test("one line a day: a day watched, a day off, and the total", () => {
  const s = W.fresh(0);
  s.compared = {
    "2026-12-15": { date: "2026-12-15", events: 64, same: 64, late: 0, missing: 0, extra: 0, notWatched: 2, watchedMinutes: 500, windowMinutes: 570 },
    "2026-12-14": { date: "2026-12-14", events: 0, same: 0, late: 0, missing: 0, extra: 0, notWatched: 70, watchedMinutes: 0, windowMinutes: 570 },
  };
  const lines = W.daysText(s).trim().split("\n");
  assert.match(lines[0], /^2026-12-14: not watched/);
  assert.match(lines[1], /^2026-12-15: 64 events, 64 the same, 0 missing, 0 extra, 0 late, 2 not watched\. Watched 500 of 570/);
  assert.match(lines[2], /^In all: 64 of 300 events checked, 0 wrong\. A day is checked the night after it\./);
  assert.ok(!/;|\u2013|\u2014/.test(W.daysText(s)), "no semicolon and no dash");
});

test("the status in plain words: running, today's minutes and cases, the day to come", () => {
  const bars = day({ "08:31": { high: 110.1 } }), f = feed(bars), m = morning();
  const s = play(W.fresh(m.from), f, m.from, at("09:00"));
  const text = W.statusText(s, { pid: 1, beat: at("09:00") - 3000 }, at("09:00"));
  assert.match(text, /^Running: last seen 3 s ago\./);
  assert.match(text, /Today, 2026-01-14: 18\d of 18\d minutes of the window watched so far, 1 case seen\./);
  assert.match(text, /AAA: London Sweep, the high side, touched 08:31, seen 0 s after its 5m close\./);
  // a candle that took both lines has no side (family-map.js): said so, never "the unknown side" (2026-12-15, COPPER)
  const both = W.statusText({ ...s, cases: { "2026-01-14": { BBB: { ...s.cases["2026-01-14"].AAA, side: null } } } }, { pid: 1, beat: at("09:00") - 3000 }, at("09:00"));
  assert.match(both, /BBB: London Sweep, both lines in one minute, no side, touched 08:31/);
  assert.match(text, /The first day is compared at 2026-01-15 00:30/);
  assert.match(W.statusText(s, { pid: 1, beat: at("08:00") }, at("09:00")), /^Not running now: last seen 2026-01-14 08:00/);
  assert.match(W.statusText(null, null, 0), /has not started yet/);
  assert.match(W.statusText(W.fresh(C.nyOpen + MIN), null, C.nyOpen + 2 * MIN), /Today, 2026-01-14: before its first morning, so nothing to watch yet\./);
  assert.ok(!/;|\u2013|\u2014/.test(text), "no semicolon and no dash");
});

test("the gap after the history caught up keeps the reason of the tick before it, never the word current", () => {
  const s = W.fresh(at("09:00")), f = feed(day());
  W.tickCore(s, at("09:00"), { history: { state: "behind" } }, f.at(at("09:00")));
  W.tickCore(s, at("09:00") + 5 * S, CURRENT, f.at(at("09:00") + 5 * S));
  assert.deepStrictEqual(s.away.map((a) => a[2]), ["the history was behind"]);
});

test("the status lists every gap of a minute or more in the last day", () => {
  const s = W.fresh(at("06:00"));
  s.away = [[at("06:10"), at("06:20"), "a"], [at("07:00"), at("07:00") + 20 * S, "b"], [at("07:10"), at("07:20"), "c"], [at("07:30"), at("07:40"), "d"], [at("07:50"), at("08:00"), "e"]];
  const text = W.statusText(s, null, at("09:00"));
  assert.strictEqual((text.match(/^Not watched/gm) || []).length, 4);
});

test("the spans merge, and a span is covered only whole", () => {
  let sp = [];
  sp = W.addSpan(sp, 10, 20);
  sp = W.addSpan(sp, 20, 30);
  sp = W.addSpan(sp, 40, 50);
  assert.deepStrictEqual(sp, [[10, 30], [40, 50]]);
  assert.ok(W.covered(sp, 12, 30));
  assert.ok(!W.covered(sp, 25, 45));
});
