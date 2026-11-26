// An idea's examples (PLAN.md Chapter 3 step 2, plan-additions A4): clear cases, near misses that fail the idea in exactly
// one check, and edge cases at the session's edges, each checked here against the reader's own windows, never against
// the search. Run: node --test cockpit/tests/idea-examples.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const W = require("../tools/test-world/markets.js");
const X = require("../tools/facts-index.js");
const S = require("../tools/search.js");
const K = require("../tools/rule-kit.js");
const R = require("../tools/condition-reader.js");

const DAY = 86400000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-ideas-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const world = W.build({ size: "tiny", kind: "edge", seed: 4, dir, days: 90, markets: 4 });
const from = world.from + 3 * DAY, to = world.to;
// two card parts: London takes the Asia low (part 0), and the 1H swing is up (part 1)
const TAKEN = { ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, exists: true };
const UP = { ref: { tf: "1h", fact: "swingBias" }, is: 1 };
const idea = { bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5, 6, 7] }, steps: [{ checks: [TAKEN] }, { checks: [UP] }] };
const parts = [0, 1];

function reader(coin) {
  const db = new DatabaseSync(world.file, { readOnly: true });
  const c = X.candles(db, coin, from, to), q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  c.minutes = (a, z) => q.all(coin, a, Math.min(z, to));
  const h = K.handle(c, to);
  const windows = R.run(h, idea, { from, to, windowsOnly: true }).events;
  return { windows, at: (t) => { const h2 = K.handle(c, to); return K.at(h2, t); }, db };
}
const day = (coin, t) => `${coin}|${K.berlin(t).day}`;

test("a near miss leaves out one check, a clear case none", () => {
  const l = S.loosened(idea);
  assert.deepStrictEqual(l.map((x) => [x.step, x.check]), [[0, 0], [1, 0]]);
  assert.deepStrictEqual(l[0].idea.steps, [{ checks: [UP] }]);
});

test("clear, near and edge cases from the reader's own windows, one a market a day", () => {
  const got = S.ideaExamples({ history: world.file, idea, parts, markets: world.markets, from, to, seed: 3, budgetMs: 60000 });
  assert.strictEqual(got.clear.length, 3, "three clear cases");
  assert.ok(got.near.length >= 1, "at least one near miss in 90 days of four markets");
  const runs = Object.fromEntries(world.markets.map((m) => [m, reader(m)]));
  try {
    const seen = new Set();
    for (const e of [...got.clear, ...got.near, ...got.edge]) {
      assert.ok(!seen.has(day(e.coin, e.t)), "one a market a day");
      seen.add(day(e.coin, e.t));
    }
    for (const e of [...got.clear, ...got.edge]) {
      assert.ok(runs[e.coin].windows.some((w) => w.t === e.t), `${e.kind}: a window of the whole idea`);
      const edge = !["London"].includes(K.kzOf(e.t - S.EDGE)) || !["London"].includes(K.kzOf(e.t + S.EDGE));
      assert.strictEqual(edge, e.kind === "edge", `${e.kind} at ${new Date(e.t).toISOString()}`);
    }
    for (const e of got.near) {
      assert.ok(!runs[e.coin].windows.some((w) => day(e.coin, w.t) === day(e.coin, e.t)), "the whole idea opens no window that day");
      const failed = idea.steps[e.step].checks[e.check];
      assert.strictEqual(R.holds(failed, runs[e.coin].at(e.t), {}, "long"), false, `the check it fails, part ${e.failed}, is false at its close`);
      assert.strictEqual(e.failed, parts[e.step]);
    }
  } finally {
    for (const r of Object.values(runs)) r.db.close();
  }
});

test("a day seen is never shown, and examples come from Study only", () => {
  const first = S.ideaExamples({ history: world.file, idea, parts, markets: world.markets, from, to, seed: 3, budgetMs: 60000 });
  const exclude = first.clear.map((e) => day(e.coin, e.t));
  const again = S.ideaExamples({ history: world.file, idea, parts, markets: world.markets, from, to, seed: 3, budgetMs: 60000, exclude });
  for (const e of [...again.clear, ...again.near, ...again.edge]) assert.ok(!exclude.includes(day(e.coin, e.t)));
  assert.throws(() => S.ideaExamples({ history: world.file, idea, parts, markets: world.markets, from, to, part: "check" }), /Study only/);
});

test("his examples kept as fixtures: a condition that loses a confirmed one, or opens on a refused one, is caught (a4-002)", () => {
  const got = S.ideaExamples({ history: world.file, idea, parts, markets: world.markets, from, to, seed: 3, budgetMs: 60000 });
  const fixtures = [...got.clear.map((e) => ({ coin: e.coin, t: e.t, want: "in" })), ...got.near.map((e) => ({ coin: e.coin, t: e.t, want: "out" }))];
  assert.deepStrictEqual(S.checkFixtures({ history: world.file, idea, fixtures }), [], "the idea he confirmed keeps every one");
  // the 1H swing must now be down: every confirmed day it opened on is lost
  const changed = { ...idea, steps: [{ checks: [TAKEN] }, { checks: [{ ...UP, is: -1 }] }] };
  const broken = S.checkFixtures({ history: world.file, idea: changed, fixtures });
  assert.ok(broken.some((f) => f.want === "in" && f.now === "out"), "a confirmed example lost is named");
  // the swing check left out: the near misses now open, each refused one is named
  const looser = { ...idea, steps: [{ checks: [TAKEN] }] };
  const opened = S.checkFixtures({ history: world.file, idea: looser, fixtures });
  assert.strictEqual(opened.filter((f) => f.want === "out").length, got.near.filter((e) => e.step === 1).length);
});

test("the scout of an idea finds the same windows when the data is cut off at each window's open (c3-002)", () => {
  const db = S.openHistory(world.file);
  try {
    for (const coin of world.markets) {
      const full = S.ideaWindows(db, null, coin, idea, from, to);
      assert.ok(full.length > 0, `${coin} has windows`);
      for (const w of full) {
        const cut = S.ideaWindows(db, null, coin, idea, from, w.t + 1);
        assert.deepStrictEqual(cut.map((e) => e.t), full.filter((e) => e.t <= w.t).map((e) => e.t), `${coin}, cut at ${new Date(w.t).toISOString()}`);
        assert.deepStrictEqual(cut[cut.length - 1].kept, w.kept, "what its steps kept is the same too");
      }
    }
  } finally {
    db.close();
  }
});

// ---------------------------------------------------------------- the fact sheet (c3-004)
const ALL_STUDY = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "split-all-study.json"), "utf8"));

test("the fact sheet: every Study window measured forward, each figure with its count and days, beside a random minute", () => {
  const db = S.openHistory(world.file);
  try {
    const windows = Object.fromEntries(world.markets.map((m) => [m, S.ideaWindows(db, null, m, idea, from, to)]));
    const n = Object.values(windows).reduce((a, x) => a + x.length, 0);
    const got = S.ideaFacts({ db, idea, markets: world.markets, from, to, windows, split: ALL_STUDY });
    assert.strictEqual(got.windows.n, n, "every window measured");
    assert.ok(got.windows.days > 0 && got.windows.days <= n);
    for (const side of [got.windows, got.baseline]) {
      for (const h of got.horizons) {
        const f = side.at[h];
        assert.ok(Number.isInteger(f.n) && Number.isInteger(f.days), `${h}: its count and its days`);
        if (f.n) for (const k of ["ret", "up", "down"]) assert.ok(f[k].low <= f[k].mid && f[k].mid <= f[k].high, `${h} ${k}: the middle inside its spread`);
      }
    }
    // the baseline: one random minute of the session window a market a day with candles there
    assert.ok(got.baseline.n > got.windows.n, "more random minutes than windows: a day each");
    // one window by hand: the close it opened at, then 30 minutes of minutes
    const coin = world.markets.find((m) => windows[m].length), w = windows[coin][0];
    const q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
    const p = q.all(coin, w.t - 60000, w.t)[0].c, rows = q.all(coin, w.t, w.t + 30 * 60000);
    const hand = { ret: (rows[rows.length - 1].c / p - 1) * 100, up: (Math.max(...rows.map((m) => m.h)) / p - 1) * 100 };
    const one = S.ideaFacts({ db, idea, markets: [coin], from, to, windows: { [coin]: [w] }, split: ALL_STUDY }).windows.at["30 minutes"];
    assert.strictEqual(one.n, 1);
    assert.ok(Math.abs(one.ret.mid - hand.ret) < 0.001 && Math.abs(one.up.mid - hand.up) < 0.001, `${JSON.stringify(one)} against ${JSON.stringify(hand)}`);
    // the same seed, the same sheet
    assert.deepStrictEqual(S.ideaFacts({ db, idea, markets: world.markets, from, to, windows, split: ALL_STUDY }), got);
  } finally {
    db.close();
  }
});

test("a case he says it missed: the part that failed, what it found, by how much, and the change that lets it in (a4-001)", () => {
  const db = S.openHistory(world.file);
  try {
    // a near miss is a day it missed in exactly one check: the answer names that check
    const got = S.ideaExamples({ history: world.file, idea, parts, markets: world.markets, from, to, seed: 3, budgetMs: 60000 });
    const near = got.near.find((e) => e.step === 1);
    assert.ok(near, "a near miss on the 1H swing");
    const why = S.whyNot({ db, idea, coin: near.coin, t: near.t, parts });
    assert.strictEqual(why.found, false);
    assert.strictEqual(why.part, 1, "the 1H swing's part");
    assert.strictEqual(why.failed.length, 1);
    assert.match(why.failed[0].words, /1h swing direction/);
    assert.notStrictEqual(why.failed[0].found, 1);
    // a window it did open: said so, when
    const w = S.ideaWindows(db, null, near.coin, idea, from, to)[0];
    assert.deepStrictEqual(S.whyNot({ db, idea, coin: near.coin, t: w.t, parts }), { found: true, window: w.t });
    // a moment outside its window: said so, naming both
    const asia = w.t - (w.t % DAY) + 60 * 60000; // 01:00 UTC: Asia
    assert.deepStrictEqual(S.whyNot({ db, idea, coin: near.coin, t: asia, parts }).outside.reads, ["London"]);
    // a number missed by how much, and the change that lets it in
    const big = { ...idea, steps: [{ checks: [TAKEN] }, { checks: [{ ref: { tf: "1h", fact: "leg", field: "size" }, op: ">=", than: 999 }] }] };
    const b = S.whyNot({ db, idea: big, coin: w ? near.coin : near.coin, t: w.t, parts });
    assert.strictEqual(b.failed[0].want, ">= 999");
    assert.ok(b.failed[0].by > 0 && b.failed[0].offer.than === +b.failed[0].found.toFixed(4));
  } finally {
    db.close();
  }
});

test("a case he says it missed, before that day's window: it opened later that day (review L3)", () => {
  const db = S.openHistory(world.file);
  try {
    const w = world.markets.map((m) => S.ideaWindows(db, null, m, idea, from, to).map((x) => ({ ...x, coin: m }))).flat().find((x) => K.kzOf(x.t - 5 * 60000) === "London");
    assert.ok(w, "a window five minutes into London or later");
    assert.deepStrictEqual(S.whyNot({ db, idea, coin: w.coin, t: w.t - 5 * 60000, parts }), { found: false, later: w.t });
  } finally {
    db.close();
  }
});
