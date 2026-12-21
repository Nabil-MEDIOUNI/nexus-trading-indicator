// The reader of a setup's conditions (docs/simulator-design.md, From a line to a condition. the old plan (git 118643b9^),
// phase 6), on the made up history of tests/fixtures/known-history.js. The deciding test: the reader finds every planted
// setup with its forming, its entry and its cancel, and a run cut at any moment equals the whole run up to that moment.
// What the reader should find is worked out here from the answer key and the minutes, never from the reader.
// Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const H = require("./fixtures/known-history.js");
const T = require("../tools/history-candles.js");
const K = require("../tools/rule-kit.js");
const R = require("../tools/condition-reader.js");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-reader-"));
const built = H.build(dir), db = new DatabaseSync(built.file, { readOnly: true });
test.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const MIN = H.MIN, M5 = 5 * MIN;
const ask = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t"); // prepared once: asked at every close a plan stands
const minutes = (coin, a, z) => ask.all(coin, a, z);
// the candles of a market as they stood at a moment: only candles and minutes closed by then
function candles(coin, to) {
  const closed = (tf, back) => T.load(db, coin, tf, to - back, to).filter((b) => b.time + H.TF[tf] <= to);
  return {
    b5: closed("5m", 50 * H.DAY), b15: closed("15m", 70 * H.DAY), b1h: closed("1h", 140 * H.DAY),
    htf: { "4h": closed("4h", 430 * H.DAY), "1d": closed("1d", 610 * H.DAY), "1w": closed("1w", 690 * H.DAY) },
    minutes: (a, z) => minutes(coin, a, Math.min(z, to)),
  };
}
const whole = Object.fromEntries(built.markets.map((coin) => [coin, candles(coin, built.to)]));
const FROM = built.from, TO = built.to;

// the planted setup: in London the Asia low is taken, then the Asia high is taken too. A buy waits 0.25 percent above the
// low that was taken, under the price by then, its stop 0.1 percent under that low, its target 2R
const SWEPT = { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } };
const TOP = { tf: "5m", fact: "taken", where: { key: "Asia", side: "high" } };
const sweep = (cancel, entry = 0.25, stop = -0.1) => ({
  side: "long",
  bind: { windows: ["London", "Out1"], weekdays: [1, 2, 3, 4, 5] },
  steps: [
    { checks: [{ ref: { fact: "session" }, is: "London" }, { ref: SWEPT, exists: true }], keep: { swept: SWEPT } },
    { checks: [{ ref: TOP, exists: true }], wait: 60 },
  ],
  entry: { ref: { kept: "swept", field: "price" }, pct: entry },
  stop: { ref: { kept: "swept", field: "price" }, pct: stop },
  target: { r: 2 },
  cancel,
});
const NY_OPENS = [{ ref: { fact: "session" }, is: "NYAM" }]; // called off when New York opens

// what the key and the minutes say a taken day does with that setup
function expected(d, { cancelAtNy }) {
  const over = minutes(d.coin, d.backAt, d.start + H.DAY).find((m) => m.h > d.asiaHigh); // the first minute over the Asia high
  const formedAt = Math.ceil((over.t + MIN) / M5) * M5; // the close of the 5m candle that took it
  const entry = d.asiaLow * 1.0025, stop = d.asiaLow * 0.999, target = entry + 2 * (entry - stop);
  assert.ok(minutes(d.coin, formedAt - MIN, formedAt)[0].c > entry, "the price is above the entry when it forms");
  const nyOpen = d.start + 875 * MIN; // NY AM opens at 15:30 Berlin in January: its first close is 15:35
  const fill = minutes(d.coin, formedAt, d.start + H.DAY).find((m) => m.l < entry);
  if (cancelAtNy && (!fill || fill.t + MIN > nyOpen)) return { formedAt, entry, stop, target, cancelAt: nyOpen };
  return { formedAt, entry, stop, target, fill: { t: fill.t, price: Math.min(fill.o, entry) } };
}
const near = (a, b) => Math.abs(a - b) < 1e-9;

test("the format is checked, and every fact it names is one the kit gives", () => {
  assert.deepStrictEqual(R.problems(sweep(NY_OPENS)), []);
  const bad = sweep([{ ref: { tf: "5m", fact: "news" }, exists: true }]);
  assert.match(R.problems(bad).join(" "), /news/);
  assert.match(R.problems({ ...sweep([]), steps: [] }).join(" "), /step/);
  assert.match(R.problems({ ...sweep([]), target: { ref: { fact: "price" }, pct: 1, r: 2 } }).join(" "), /one/);
  assert.match(R.problems(sweep([{ ref: { tf: "2h", fact: "swingBias" }, is: 1 }])).join(" "), /2h/);
});

test("the reader finds every planted setup: its forming, then its entry or its cancel, and nothing else", () => {
  for (const coin of built.markets) {
    const taken = built.days.filter((d) => d.coin === coin && d.kind === "taken");
    assert.ok(taken.length >= 6, "the history plants at least six a market");
    for (const [name, cancel] of [["fills", []], ["cancels when New York opens", NY_OPENS]]) {
      const got = R.run(K.handle(whole[coin], TO), sweep(cancel), { from: FROM, to: TO });
      const want = [];
      for (const d of taken) {
        const x = expected(d, { cancelAtNy: cancel.length > 0 });
        want.push({ kind: "forming", t: x.formedAt, entry: x.entry, stop: x.stop, target: x.target });
        if (x.fill) want.push({ kind: "entry", t: x.fill.t, price: x.fill.price });
        else want.push({ kind: "cancel", t: x.cancelAt });
      }
      const seen = got.events.map((e) => ({ kind: e.kind, t: e.t, ...(e.kind === "forming" ? { entry: e.entry, stop: e.stop, target: e.target } : {}), ...(e.kind === "entry" ? { price: e.price } : {}) }));
      assert.strictEqual(seen.length, want.length, `${coin}, ${name}: ${JSON.stringify(seen.map((e) => [e.kind, new Date(e.t).toISOString()]))}`);
      for (let i = 0; i < want.length; i++) {
        assert.strictEqual(seen[i].kind, want[i].kind, `${coin}, ${name}, event ${i}`);
        assert.strictEqual(seen[i].t, want[i].t, `${coin}, ${name}, event ${i}: ${new Date(seen[i].t).toISOString()} against ${new Date(want[i].t).toISOString()}`);
        for (const k of ["entry", "stop", "target", "price"]) if (k in want[i]) assert.ok(near(seen[i][k], want[i][k]), `${coin}, ${name}, event ${i}: ${k} ${seen[i][k]} against ${want[i][k]}`);
      }
      // each forming and its end name one plan, and a plan ends once
      for (let i = 0; i < got.events.length; i += 2) assert.strictEqual(got.events[i].plan, got.events[i + 1].plan);
    }
  }
});

test("a run cut at any moment equals the whole run up to that moment, its memory too", () => {
  const coin = "BTC", setup = sweep([], -3, -4); // an entry never reached: the plan stands over midnight too
  const full = R.run(K.handle(whole[coin], TO), sweep([]), { from: FROM, to: TO });
  const standing = R.run(K.handle(whole[coin], TO), setup, { from: FROM, to: TO });
  const d = built.days.find((x) => x.coin === coin && x.kind === "taken");
  const cuts = [d.takenAt + 2 * M5, d.backAt - M5, d.backAt + 2 * M5, d.start + 12 * H.HOUR, d.start + 23 * H.HOUR, d.start + H.DAY + 9 * H.HOUR, TO - 7 * H.DAY];
  for (const cut of cuts.map((t) => Math.floor(t / M5) * M5)) {
    for (const [name, s, all] of [["fills", sweep([]), full], ["stands", setup, standing]]) {
      const part = R.run(K.handle(candles(coin, cut), cut), s, { from: FROM, to: cut });
      const upTo = R.run(K.handle(whole[coin], TO), s, { from: FROM, to: cut });
      const at = new Date(cut).toISOString();
      assert.deepStrictEqual(part.events, all.events.filter((e) => e.known <= cut), `${name}, cut at ${at}: the events`);
      assert.deepStrictEqual(part.state, upTo.state, `${name}, cut at ${at}: what the reader remembers`);
    }
  }
});

test("a condition asked about a time after its close is refused", () => {
  const cut = FROM + 3 * H.DAY;
  assert.throws(() => R.run(K.handle(whole.BTC, cut), sweep([]), { from: FROM, to: cut + H.DAY }), /after/);
});

test("the windows and the weekdays bind the reader: nothing forms outside them", () => {
  const s = { ...sweep([]), bind: { windows: ["NYAM"], weekdays: [1, 2, 3, 4, 5] } };
  assert.deepStrictEqual(R.run(K.handle(whole.BTC, TO), s, { from: FROM, to: TO }).events, [], "the sweep is in London, never in NY AM");
  const early = { ...sweep([]), bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5] } };
  assert.deepStrictEqual(R.run(K.handle(whole.BTC, TO), early, { from: FROM, to: TO }).events, [], "the Asia high is taken after London: its step never passes in it");
  const weekend = { ...sweep([]), bind: { windows: ["London"], weekdays: [6, 7] } };
  assert.deepStrictEqual(R.run(K.handle(whole.BTC, TO), weekend, { from: FROM, to: TO }).events, []);
});

test("a plan still standing at the next day's first close forms there as a new plan, the old one called off", () => {
  const got = R.run(K.handle(whole.BTC, TO), sweep([], -3, -4), { from: FROM, to: TO }).events;
  const first = got.findIndex((e) => e.kind === "forming");
  const [a, b, c] = got.slice(first, first + 3);
  assert.deepStrictEqual([a.kind, b.kind, c.kind], ["forming", "cancel", "forming"]);
  assert.strictEqual(b.why, "day");
  assert.strictEqual(b.t, c.t, "the old one ends where the new one forms");
  assert.notStrictEqual(a.plan, c.plan);
  assert.ok(near(a.entry, c.entry), "its levels stand on what it kept");
  const berlinDay = (t) => new Date(t + H.HOUR).toISOString().slice(0, 10);
  assert.notStrictEqual(berlinDay(a.t), berlinDay(c.t), "the next Berlin day");
  assert.strictEqual(K.kzOf(c.t), "London", "its first close inside the windows");
  assert.ok(!["London", "Out1"].includes(K.kzOf(c.t - M5)), "the close before it is outside them");
});

test("a cancel at a 5m close against a fill on a 1m candle: the earlier minute wins", () => {
  // the taken day's evening opens 0.2 under the last close at 22:00. A cancel that is true at every close from 22:00 on
  // meets a fill in the minute that starts at 22:00, inside the candle that closes at 22:05: the fill is earlier
  const evening = [{ ref: { fact: "session" }, is: "Out3" }];
  const s = { ...sweep(evening), entry: { ref: { kept: "swept", field: "price" }, pct: 0.25 } };
  const got = R.run(K.handle(whole.BTC, TO), s, { from: FROM, to: TO }).events;
  const d = built.days.find((x) => x.coin === "BTC" && x.kind === "taken"), x = expected(d, { cancelAtNy: false });
  const end = got.find((e) => e.plan === got.find((f) => f.kind === "forming").plan && e.kind !== "forming");
  assert.strictEqual(K.kzOf(x.fill.t + 5 * MIN), "Out3", "the fill's candle closes in the window the cancel waits for");
  assert.deepStrictEqual([end.kind, end.t], ["entry", x.fill.t]);
});

test("the reader is the same twice: one answer for one history", () => {
  const a = R.run(K.handle(whole.ETH, TO), sweep(NY_OPENS), { from: FROM, to: TO });
  const b = R.run(K.handle(whole.ETH, TO), sweep(NY_OPENS), { from: FROM, to: TO });
  assert.deepStrictEqual(a, b);
  assert.ok(a.events.length > 0);
});

test("a line's part is checked on its own, and names kept by the other lines may be used", () => {
  const ctx = { steps: sweep([]).steps.slice(0, 1) };
  assert.deepStrictEqual(R.partProblems("context", ctx), []);
  assert.deepStrictEqual(R.partProblems("entry", { level: { ref: { kept: "swept", field: "price" }, pct: 0.25 } }, ["swept"]), []);
  assert.match(R.partProblems("entry", { level: { ref: { kept: "swept", field: "price" }, pct: 0.25 } }).join(" "), /swept/);
  assert.match(R.partProblems("target", { level: { r: 2, pct: 1 } }).join(" "), /one number/);
  assert.match(R.partProblems("invalidation", { checks: [] }).join(" "), /one check/);
  assert.match(R.partProblems("the mood", {}).join(" "), /not a part/);
  assert.deepStrictEqual(R.keeps(ctx), ["swept"]);
});

test("a setup assembled from its lines finds what the same setup written whole finds", () => {
  const s = sweep(NY_OPENS);
  const lines = [
    { part: "point of interest", condition: { steps: s.steps.slice(1) } },
    { part: "context", condition: { steps: s.steps.slice(0, 1) } },
    { part: "entry", condition: { level: s.entry } },
    { part: "stop", condition: { level: s.stop } },
    { part: "target", condition: { level: s.target } },
    { part: "invalidation", condition: { checks: s.cancel } },
    { part: "context", condition: null }, // a line the system cannot check yet adds nothing
  ];
  const built_ = R.assemble({ side: "long", bind: s.bind, lines });
  assert.deepStrictEqual(R.problems(built_), []);
  assert.deepStrictEqual(R.run(K.handle(whole.ETH, TO), built_, { from: FROM, to: TO }), R.run(K.handle(whole.ETH, TO), s, { from: FROM, to: TO }));
});

test("the words said back are the same each time, plain, with no dash and no semicolon", () => {
  const a = R.say(sweep(NY_OPENS)), b = R.say(JSON.parse(JSON.stringify(sweep(NY_OPENS))));
  assert.strictEqual(a, b);
  assert.match(a, /^First, the window is London, and the 5m Asia low was taken\. That level is kept as swept\. Then, within 60 closes, the 5m Asia high was taken\./);
  assert.match(a, /The target is 2R from the entry\. It is called off when the window is NY AM\.$/);
  assert.doesNotMatch(a, /[;\u2013\u2014]/);
});

test("the count says where a setup would have appeared on the history, a market, with no outcome read", () => {
  const { spawnSync } = require("child_process");
  const q = { do: "count", setup: sweep([]), markets: ["BTC", "ETH"], from: FROM, to: TO };
  const r = spawnSync(process.execPath, [path.join(__dirname, "..", "tools", "condition-cli.js")], { input: JSON.stringify(q), env: { ...process.env, NEXUS_KRAKEN_DB: built.file }, encoding: "utf8" });
  assert.strictEqual(r.status, 0, r.stderr);
  const got = JSON.parse(r.stdout);
  for (const coin of ["BTC", "ETH"]) {
    assert.strictEqual(got.markets[coin].formings, built.days.filter((d) => d.coin === coin && d.kind === "taken").length, coin);
    assert.strictEqual(got.markets[coin].days, 22, `${coin}: the span runs 01:00 Berlin on the 8th to 01:00 on the 29th, 22 Berlin days`);
  }
  assert.deepStrictEqual(Object.keys(got.versions).sort(), ["facts", "reader"]);
});

test("the day's and the week's facts are read by their field: a stop on the previous day's low, a check of the weekly structure", () => {
  const t = FROM + 9 * H.DAY + 10 * H.HOUR, at = K.at(whole.BTC, t);
  assert.ok(at.day && at.weekly, "the made up history gives both");
  const s = {
    side: "long", bind: { windows: ["London", "Out1", "NYAM", "Out2", "NYPM", "Out3", "Asia"], weekdays: [1, 2, 3, 4, 5, 6, 7] },
    steps: [{ checks: [{ ref: { fact: "day", field: "high" }, op: ">", than: 0 }, { ref: { fact: "weekly", field: "swingBias" }, is: at.weekly.swingBias }] }],
    entry: { at: "close" }, stop: { ref: { fact: "day", field: "prevLow" }, pct: -1 }, target: { r: 2 }, cancel: [],
  };
  assert.deepStrictEqual(R.problems(s), []);
  const got = R.run(K.handle(whole.BTC, TO), s, { from: t - M5, to: t }).events;
  assert.strictEqual(got[0].kind, "forming", JSON.stringify(got));
  assert.ok(near(got[0].stop, at.day.prevLow * 0.99), `${got[0].stop} against ${at.day.prevLow * 0.99}`);
});

// ---- the grammar his words needed (the old plan (git 118643b9^), phase 13a, 2026-11-24): a value a side, either one, a trigger
const runOf = (s) => R.run(K.handle(whole[built.markets[0]], TO), s, { from: FROM, to: TO }).events;
test("a value a side reads as the setup's own: the sweep by side finds what the sweep finds", () => {
  const plain = sweep([]);
  const BY = { tf: "5m", fact: "taken", where: { key: "Asia", side: { long: "low", short: "high" } } };
  const bySide = { ...plain, steps: [{ ...plain.steps[0], checks: [plain.steps[0].checks[0], { ref: BY, exists: true }], keep: { swept: BY } }, plain.steps[1]] };
  assert.deepStrictEqual(R.problems(bySide), []);
  assert.deepStrictEqual(runOf(bySide), runOf(plain));
  assert.ok(R.problems({ ...bySide, steps: [{ checks: [{ ref: { ...BY, where: { key: "Asia", side: { long: "low", short: "middle" } } }, exists: true }] }] }).includes('step 1: "middle" is not a side of taken'));
});
test("either one holds when one of its checks holds, never when none does", () => {
  const plain = sweep([]);
  // a check that never holds beside step 1's "the session is London" (a session the system has no name for is refused, c16-s12)
  const never = { ref: { fact: "session" }, is: "Asia" };
  const either = { ...plain, steps: [{ ...plain.steps[0], checks: [plain.steps[0].checks[0], { any: [never, plain.steps[0].checks[1]] }] }, plain.steps[1]] };
  assert.deepStrictEqual(R.problems(either), []);
  assert.deepStrictEqual(runOf(either), runOf(plain));
  const none = { ...plain, steps: [{ ...plain.steps[0], checks: [{ any: [never, never] }] }, plain.steps[1]] };
  assert.deepStrictEqual(runOf(none), []);
  assert.ok(R.problems({ ...plain, steps: [{ checks: [{ any: [never] }] }] }).includes('step 1: "either one" is two checks or more'));
});
test("an entry line's trigger steps come last, after the context's and the point of interest's", () => {
  const trigger = { checks: [{ ref: { tf: "5m", fact: "lastBreak", field: "dir" }, is: { long: 1, short: -1 } }] };
  const lines = [
    { part: "context", condition: { steps: [{ checks: [{ ref: { fact: "session" }, is: "London" }] }] } },
    { part: "entry", condition: { steps: [trigger], level: { at: "close" } } },
    { part: "stop", condition: { level: { ref: { tf: "15m", fact: "leg", field: { long: "low", short: "high" } } } } },
    { part: "target", condition: { level: { r: 2 } } },
  ];
  assert.deepStrictEqual(R.partProblems("entry", lines[1].condition), []);
  const s = R.assemble({ side: "long", bind: { windows: ["London"], weekdays: [1] }, lines });
  assert.strictEqual(s.steps.length, 2);
  assert.deepStrictEqual(s.steps[1], trigger);
  assert.deepStrictEqual(s.entry, { at: "close" });
});
test("each new form is said back in plain words", () => {
  assert.strictEqual(R.say({ level: { ref: { tf: "15m", fact: "leg", field: { long: "low", short: "high" } } }, name: "stop" }), "The stop is the 15m last leg, its low on a buy and its high on a sell.");
  assert.match(R.say({ steps: [{ checks: [{ ref: { tf: "5m", fact: "lastBreak", field: "dir" }, is: { long: 1, short: -1 } }] }] }), /is the trade's direction\.$/);
  assert.match(R.say({ steps: [{ checks: [{ any: [{ ref: { fact: "session" }, is: "London" }, { ref: { fact: "session" }, is: "NYAM" }] }] }] }), /^First, either the window is London, or the window is NY AM\.$/);
});
test("an either one of three checks says each one, with or before each after the first", () => {
  const three = { any: ["London", "NYAM", "NYPM"].map((w) => ({ ref: { fact: "session" }, is: w })) };
  assert.strictEqual(R.say({ steps: [{ checks: [three] }] }), "First, either the window is London, or the window is NY AM, or the window is NY PM.");
  const nested = { any: [three.any[0], { any: three.any.slice(1) }] };
  assert.strictEqual(R.say({ steps: [{ checks: [nested] }] }), "First, either the window is London, or the window is NY AM, or the window is NY PM.");
});
test("a value with the same thing on both sides is said once", () => {
  const step = (c) => R.say({ steps: [{ checks: [c] }] });
  assert.strictEqual(step({ ref: { tf: "1H", fact: "swingBias" }, is: { long: 1, short: 1 } }), "First, the 1H swing direction is up.");
  assert.strictEqual(step({ ref: { tf: "1H", fact: "swingBias" }, isnt: { long: -1, short: -1 } }), "First, the 1H swing direction is not down.");
  assert.strictEqual(step({ ref: { fact: "session" }, is: { long: "London", short: "London" } }), "First, the window is London.");
  assert.strictEqual(R.say({ level: { ref: { tf: "15m", fact: "leg", field: { long: "low", short: "low" } } }, name: "stop" }), "The stop is the 15m last leg, its low.");
  assert.strictEqual(step({ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: { long: "low", short: "low" } } }, exists: true }), "First, the 5m Asia low was taken.");
  assert.strictEqual(step({ ref: { kept: "leg", field: { long: "low", short: "low" } }, op: ">", than: 5 }), "First, the low of leg is above 5.");
  assert.strictEqual(step({ ref: { fact: "price" }, op: ">", than: { tf: "15m", fact: "leg", field: { long: "high", short: "high" } } }), "First, the price is above the 15m last leg, its high.");
  assert.strictEqual(step({ ref: { tf: "5m", fact: "open", where: { key: "Asia", side: { long: "high", short: "high" } } }, exists: true }), "First, the 5m Asia high is not taken yet.");
  // two different sides are still said for each side
  assert.strictEqual(step({ ref: { tf: "1H", fact: "swingBias" }, is: { long: 1, short: 0 } }), "First, the 1H swing direction is up on a buy and neither on a sell.");
});

test("two different sides are said apart, never as [object Object] (IDEAS.md of 2026-11-25, kept on archive/notes-2026-12)", () => {
  const step = (c) => R.say({ steps: [{ checks: [c] }] });
  assert.strictEqual(step({ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: { long: "low", short: "high" } } }, exists: true }), "First, the 5m Asia low was taken on a buy and the 5m Asia high was taken on a sell.");
  assert.strictEqual(step({ ref: { kept: "leg", field: { long: "low", short: "high" } }, op: ">", than: 5 }), "First, the low of leg on a buy and the high of leg on a sell is above 5.");
  assert.strictEqual(step({ ref: { fact: "price" }, op: ">", than: { long: { tf: "15m", fact: "leg", field: "high" }, short: { tf: "15m", fact: "leg", field: "low" } } }), "First, the price is above the 15m last leg, its high on a buy and the 15m last leg, its low on a sell.");
  assert.strictEqual(step({ ref: { fact: "price" }, op: "<", than: { long: 3, short: 4 } }), "First, the price is below 3 on a buy and 4 on a sell.");
  for (const s of ["5m Asia [object", "undefined"]) assert.ok(!step({ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: { long: "low", short: "high" } } }, exists: true }).includes(s));
});
test("a compared value a side is checked and read for the setup's own side, as the header says", () => {
  const t = FROM + 9 * H.DAY + 10 * H.HOUR;
  const s = (than) => ({
    side: "long", bind: { windows: ["London", "Out1", "NYAM", "Out2", "NYPM", "Out3", "Asia"], weekdays: [1, 2, 3, 4, 5, 6, 7] },
    steps: [{ checks: [{ ref: { fact: "day", field: "high" }, op: ">", than }] }],
    entry: { at: "close" }, stop: { ref: { fact: "day", field: "prevLow" }, pct: -1 }, target: { r: 2 }, cancel: [],
  });
  assert.deepStrictEqual(R.problems(s({ long: 0, short: { tf: "15m", fact: "leg", field: "low" } })), []);
  assert.match(R.problems(s({ long: 0, short: { fact: "nothing" } })).join(), /"nothing" is not a fact/);
  const run = (than) => R.run(K.handle(whole.BTC, TO), s(than), { from: t - M5, to: t }).events.map((e) => e.kind);
  assert.deepStrictEqual(run({ long: 0, short: 1e15 }), run(0), "a buy reads its own side: the same as the plain value");
  assert.deepStrictEqual(run({ long: 1e15, short: 0 }), [], "a buy never reads the sell's value");
});

// ---------------------------------------------------------------- an idea's windows (PLAN.md Chapter 3)
// the planted sweep as an idea: its steps only, no side, no entry, stop or target
const IDEA = { bind: { windows: ["London", "Out1"], weekdays: [1, 2, 3, 4, 5] }, steps: sweep([]).steps };

test("an idea needs no side and no levels, a setup still does", () => {
  assert.deepStrictEqual(R.problems(IDEA, [], { windowsOnly: true }), []);
  assert.match(R.problems(IDEA).join(" "), /buys or sells/);
  assert.match(R.problems({ ...IDEA, steps: [] }, [], { windowsOnly: true }).join(" "), /step/);
});

test("an idea's windows: one a taken day, at the close its last step holds, with what its steps kept", () => {
  for (const coin of built.markets) {
    const taken = built.days.filter((d) => d.coin === coin && d.kind === "taken");
    const got = R.run(K.handle(whole[coin], TO), IDEA, { from: FROM, to: TO, windowsOnly: true }).events;
    assert.deepStrictEqual(got.map((e) => e.kind), taken.map(() => "window"), `${coin}: one window a taken day, nothing else`);
    got.forEach((e, i) => {
      assert.strictEqual(e.t, expected(taken[i], { cancelAtNy: false }).formedAt, `${coin}, window ${i}: opened at the close that took the Asia high`);
      assert.ok(near(e.kept.swept.price, taken[i].asiaLow), `${coin}, window ${i}: the low it took is kept`);
    });
  }
});

test("an idea's windows are the same when the data is cut off at each window's open (c3-002)", () => {
  for (const coin of built.markets) {
    const full = R.run(K.handle(whole[coin], TO), IDEA, { from: FROM, to: TO, windowsOnly: true }).events;
    for (const w of full) {
      const cut = R.run(K.handle(candles(coin, w.t), w.t), IDEA, { from: FROM, to: w.t, windowsOnly: true }).events;
      assert.deepStrictEqual(cut.map((e) => e.t), full.filter((e) => e.t <= w.t).map((e) => e.t), `${coin}: cut at ${new Date(w.t).toISOString()}`);
    }
  }
});

test("an idea that holds at every close of a session opens one window a Berlin day, at its first close", () => {
  const always = { bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5] }, steps: [{ checks: [{ ref: { fact: "session" }, is: "London" }] }] };
  const coin = built.markets[0];
  const got = R.run(K.handle(whole[coin], TO), always, { from: FROM, to: TO, windowsOnly: true }).events;
  const days = got.map((e) => R.berlin(e.t).day);
  assert.ok(got.length > 5, "a window on each weekday of the history");
  assert.strictEqual(new Set(days).size, got.length, "one a day");
  // a close is bound by its own time (kzOf(t)), as the reader binds it: the day's first close inside London
  for (const e of got) assert.deepStrictEqual([K.kzOf(e.t), K.kzOf(e.t - M5)].map((w) => w === "London"), [true, false], "its first London close");
});

test("once a value: a value known before the reading began opens no window in it (the review of Chapter 3, H3)", () => {
  const coin = built.markets[0];
  // the moment the daily swing direction last changed: before the span, and the same all through it
  const SINCE = { tf: "1d", fact: "biasSince" };
  const daily = { bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5] }, steps: [{ checks: [{ ref: { fact: "session" }, is: "London" }] }] };
  const h = () => K.handle(whole[coin], TO);
  assert.ok(R.run(h(), daily, { from: FROM, to: TO, windowsOnly: true }).events.length > 5, "without once: a window each London day");
  const at = R.value(SINCE, K.at(h(), FROM + 9 * H.HOUR), {}, "long");
  assert.ok(typeof at === "number" && at < FROM, "known before the span");
  assert.deepStrictEqual(R.run(h(), { ...daily, once: SINCE }, { from: FROM, to: TO, windowsOnly: true }).events, [], "once that value: no window in the span");
});

test("an idea inside a condition goes in a check only: in a keep or in once it is refused (review L1)", () => {
  const inner = { bind: { windows: ["London"], weekdays: [1] }, steps: [{ checks: [{ ref: { fact: "session" }, is: "London" }] }] };
  const base = { bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5] } };
  assert.deepStrictEqual(R.problems({ ...base, steps: [{ checks: [{ ref: { idea: inner, field: "at" }, within: 86400000 }] }] }, [], { windowsOnly: true }), []);
  assert.match(R.problems({ ...base, steps: [{ checks: [{ ref: { fact: "session" }, is: "London" }], keep: { x: { idea: inner, field: "at" } } }] }, [], { windowsOnly: true }).join(" "), /goes in a check/);
  assert.match(R.problems({ ...base, steps: [{ checks: [{ ref: { fact: "session" }, is: "London" }] }], once: { idea: inner, field: "at" } }, [], { windowsOnly: true }).join(" "), /goes in a check/);
});

// ---------------------------------------------------------------- near and the market plan (autolab/questioner/forming.md, changes 1 and 2)
const planOf = (events, id) => events.filter((e) => e.plan === id);
const nearOf = (events) => events.filter((e) => e.kind === "near");

test("near: off by default, and with it the same plans, fills and cancels, plus one near a plan at most", () => {
  for (const coin of built.markets) {
    const plain = R.run(K.handle(whole[coin], TO), sweep(NY_OPENS), { from: FROM, to: TO }).events;
    assert.strictEqual(nearOf(plain).length, 0, "no near event without the setting");
    for (const near of [{ min: 5 }, { min: 30 }, { atr: 1 }, { atr: 3 }]) {
      const got = R.run(K.handle(whole[coin], TO), sweep(NY_OPENS), { from: FROM, to: TO, near }).events;
      assert.deepStrictEqual(got.filter((e) => e.kind !== "near"), plain, `${coin} ${JSON.stringify(near)}: the same events beside the near ones`);
      for (const id of new Set(got.map((e) => e.plan))) assert.ok(planOf(got, id).filter((e) => e.kind === "near").length <= 1, "once a plan");
    }
  }
});

test("near: at the close of the first minute while the plan stands, on its side of the entry, within the setting", () => {
  // the 1m candles are read where they exist: a warning never waits for the 5m close (autolab/questioner/forming.md)
  let seen = 0, between = 0;
  for (const coin of built.markets) {
    for (const near of [{ min: 60 }, { atr: 15 }]) { // the planted history drifts slowly: an hour of travel is near
      const got = R.run(K.handle(whole[coin], TO), sweep([]), { from: FROM, to: TO, near }).events;
      for (const n of nearOf(got)) {
        seen += 1;
        if (n.t % M5) between += 1;
        const [forming, ...rest] = planOf(got, n.plan), end = rest.find((e) => e.kind !== "near");
        assert.strictEqual(forming.kind, "forming");
        assert.ok(n.t >= forming.t, "never before its forming close");
        assert.strictEqual(n.known, n.t, "known at the close of its minute");
        if (end) assert.ok(n.t <= end.t && n.known <= end.known, "never after its fill or its cancel");
        assert.ok(n.distance > 0, "the price is still on its side of the entry");
        // worked out from the minutes, never from the reader: each minute's close from the forming close on, read with
        // the 5m candles closed by then
        const h = K.handle(whole[coin], TO), at = (u) => (u === forming.t ? K.at(h, u).price : minutes(coin, u - MIN, u)[0].c);
        const x = R.distanceOf(h, n.t, at(n.t), forming.entry, 1);
        assert.ok(near.min ? x.minutes <= near.min : x.atr <= near.atr, "within the setting");
        assert.ok(Math.abs(x.distance - n.distance) < 1e-9, "the distance said is the distance at that minute's close");
        // every minute before it while the plan stood was farther
        for (let u = forming.t; u < n.t; u += MIN) {
          const y = R.distanceOf(h, u, at(u), forming.entry, 1);
          if (y && y.distance > 0 && (near.min ? y.minutes : y.atr) != null) assert.ok(near.min ? y.minutes > near.min : y.atr > near.atr, `farther at ${new Date(u).toISOString()}`);
        }
      }
    }
  }
  assert.ok(seen > 0, "the planted history gives near events");
  assert.ok(between > 0, "some come between two 5m closes, where a 5m read would have been late");
});

test("near: without the 1m candles, at the 5m close as before", () => {
  const coin = built.markets[0], near = { min: 60 }, bare = { ...whole[coin], minutes: undefined };
  const got = R.run(K.handle(bare, TO), sweep([]), { from: FROM, to: TO, near }).events;
  assert.ok(nearOf(got).length > 0 && nearOf(got).every((n) => n.t % M5 === 0));
});

test("near: a run cut at any moment equals the whole run up to that moment", () => {
  const coin = "BTC", near = { min: 60 };
  const all = R.run(K.handle(whole[coin], TO), sweep([]), { from: FROM, to: TO, near });
  for (const n of nearOf(all.events).slice(0, 6)) {
    for (const cut of [n.t - M5, n.t - MIN, n.t, n.t + MIN, n.t + M5]) {
      const part = R.run(K.handle(candles(coin, cut), cut), sweep([]), { from: FROM, to: cut, near });
      assert.deepStrictEqual(part.events, all.events.filter((e) => e.known <= cut), `cut at ${new Date(cut).toISOString()}`);
    }
  }
});

test("a plan whose entry is already through the price is a market plan, with no near event, and one below it stands", () => {
  const coin = built.markets[0], near = { min: 1e9 }; // every standing plan is near at once
  const limit = R.run(K.handle(whole[coin], TO), sweep([]), { from: FROM, to: TO, near }).events;
  const formed = limit.filter((e) => e.kind === "forming");
  assert.ok(formed.length > 0 && formed.every((e) => !e.atMarket), "a buy limit under the close forms and stands");
  for (const f of formed) assert.strictEqual(planOf(limit, f.plan)[1].kind, "near", "near at its forming close with the widest setting");
  const above = R.run(K.handle(whole[coin], TO), sweep([], 50), { from: FROM, to: TO, near }).events; // a buy limit 50 percent over the low
  const mk = above.filter((e) => e.kind === "forming");
  assert.ok(mk.length > 0 && mk.every((e) => e.atMarket === true), "a buy limit over the close is a market plan");
  assert.strictEqual(nearOf(above).length, 0, "a market plan has no near event");
  for (const f of mk) assert.ok(f.entry > K.at(K.handle(whole[coin], TO), f.t).price);
});

test("a plan says the latest it stands: the first close of a later Berlin day inside its windows", () => {
  const got = R.run(K.handle(whole.BTC, TO), sweep([], -3, -4), { from: FROM, to: TO }).events;
  const formed = got.filter((e) => e.kind === "forming");
  for (let i = 0; i + 1 < formed.length; i++) {
    const again = got.find((e) => e.kind === "cancel" && e.plan === formed[i].plan && e.why === "day");
    if (again) assert.strictEqual(formed[i].endsBy, again.t, "it is read again exactly then");
  }
  assert.ok(formed.some((f) => got.some((e) => e.kind === "cancel" && e.plan === f.plan && e.why === "day")));
});
