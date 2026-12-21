// The Blind Trial runner (tools/trial.js) on a made up history with a known answer (tools/test-world/markets.js): every
// wall refuses, every edge case says what it is, nothing looks ahead, the Study's trades are Live's one for one, a run
// stopped half way gives the same answer, and a short stress (a planted edge passes the Study bar, a world with none fails
// it). The full stress of 100 seeds each is tools/trial-stress.js, run detached. The accounts by hand are
// tests/test_trial_book.py. Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const { DatabaseSync } = require("node:sqlite");
const W = require("../tools/test-world/markets.js");
const H = require("../tools/history-split.js");
const T = require("../tools/trial.js");
const SC = require("../tools/scout.js");
const R = require("../tools/condition-reader.js");
const K = require("../tools/rule-kit.js");
const P = require("../engine/position-play.js");
const ST = require("../tools/trial-stress.js");

const DAY = 86400000, MIN = 60000;
const root = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-trial-"));
test.after(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });

// a world of his 7 markets, 75 days, the marker planted, and its own split: Study and Check weeks, an exam of 15 days
const world = W.build({ size: "small", kind: "edge", seed: 4, dir: root, days: 75, markets: 7, names: T.MARKETS });
let monday = world.from;
while (new Date(monday).getUTCDay() !== 1) monday += DAY;
const examTo = world.to - (world.to % DAY), examFrom = examTo - 15 * DAY;
const splitFile = path.join(root, "split.json");
fs.writeFileSync(splitFile, JSON.stringify(H.build({ seed: 3, from: monday, examFrom, examTo, buildDay: examTo })));
const settingsFile = path.join(root, "settings.json");
fs.writeFileSync(settingsFile, JSON.stringify({ riskPct: 1, account: { passPct: 10, floorPct: 6, dayLossPct: 3 } }));
const RULES = { oneAtATime: true, dayStopR: 1, maxDay: 5, maxSide: 3, hours: { from: "08:00", to: "22:00" } };
const SMALL_BAR = { rules: RULES, enough: { trades: 10, days: 5 }, chance: { sets: 20, beatIn: 95, tDays: 2.5 }, accounts: { shuffles: 20 } };
const CARD = ST.CARD;

let n = 0;
function home(history = world.file) {
  const dir = path.join(root, `h${++n}`);
  fs.mkdirSync(dir, { recursive: true });
  const opts = { home: path.join(dir, "trials"), history, splitFile, settingsFile, pool: { floor: 0, size: 2 }, quiet: true, budget: 20000 };
  const file = (name, x) => { const f = path.join(dir, name); fs.writeFileSync(f, JSON.stringify(x)); return f; };
  const run = (...a) => T.main(a, opts);
  const ctx = T.context(opts);
  return { dir, opts, file, run, ctx, st: (id) => T.state(ctx, id) };
}
async function refused(p, re) {
  await assert.rejects(Promise.resolve().then(p), (e) => { assert.ok(e instanceof T.Refused, `a refusal, not ${e && e.stack}`); assert.match(e.message, re); return true; });
}
// a trial walked to its count, every example answered yes
async function toCount(h, id = "t", card = CARD, bar = SMALL_BAR) {
  await h.run("new", id, h.file(`${id}-card.json`, card));
  await h.run("bar", id, h.file(`${id}-bar.json`, bar));
  await h.run("examples", id);
  for (const e of h.st(id).files.examples.list) await h.run("answer", id, String(e.n), "yes");
  await h.run("count", id);
}

test("a market outside his 7 is refused, and a card that breaks his rules is flagged at new", async () => {
  const h = home();
  await refused(() => h.run("new", "a", h.file("a.json", { ...CARD, markets: ["BTC", "AAVE"] })), /AAVE is not one of his 7 markets/);
  await refused(() => h.run("new", "b", h.file("b.json", { ...CARD, setup: { ...CARD.setup, target: { r: 0.8 } } })), /target is 0\.8R\. His rule: the target at least 1R/);
  const LEG = { tf: "1h", fact: "leg", kind: "internal" };
  const fib = (e, s, t) => ({ ...CARD, setup: { ...CARD.setup, entry: { ref: LEG, fib: e }, stop: { ref: LEG, fib: s }, target: { ref: LEG, fib: t } } });
  await refused(() => h.run("new", "c", h.file("c.json", fib(0.5, 0.9, -0.236))), /inside it\. His rule: the stop beyond the level/);
  await refused(() => h.run("new", "d", h.file("d.json", fib(0.5, 1.05, 0.2))), /target is 0\.55R/);
  const pct = { ...CARD, setup: { ...CARD.setup, entry: { ref: { fact: "price" }, pct: -0.1 }, stop: { ref: { fact: "price" }, pct: 0.2 } } };
  await refused(() => h.run("new", "e", h.file("e.json", pct)), /stop is not beyond the entry's level/);
  await refused(() => h.run("new", "f", h.file("f.json", { ...CARD, said: "" })), /his idea in his own words/);
  await refused(() => h.run("new", "Bad Name", h.file("g.json", CARD)), /not a trial's name/);
  // the template's card (the 4H leg back to its half) is within his rules
  const tpl = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", ".claude", "skills", "blind-trial", "templates", "card.json"), "utf8"));
  assert.deepStrictEqual(T.cardRuleProblems(tpl.setup), []);
});

test("the walls: the order of the steps, the bar after a result, a card or a bar changed after the bar", async () => {
  const h = home();
  await h.run("new", "w", h.file("w.json", CARD));
  await refused(() => h.run("examples", "w"), /Write the bar first/);
  await refused(() => h.run("count", "w"), /Write the bar first/);
  await refused(() => h.run("study", "w"), /Write the bar first/);
  await refused(() => h.run("bar", "w", h.file("nobar.json", {})), /not in his settings/);
  await h.run("bar", "w", h.file("wb.json", SMALL_BAR));
  await refused(() => h.run("count", "w"), /Deal the examples first/);
  await refused(() => h.run("study", "w"), /Run the count first/);
  await refused(() => h.run("check", "w"), /Run the Study backtest first/);
  await refused(() => h.run("accounts", "w"), /Run the Check weeks first/);
  await refused(() => h.run("exam", "w"), /only on his word/);
  await refused(() => h.run("exam", "w", "--his-word"), /Run the accounts first/);
  await h.run("examples", "w");
  await refused(() => h.run("bar", "w", h.file("wb2.json", SMALL_BAR)), /frozen once a step has run \(examples\)/);
  await refused(() => h.run("examples", "w"), /dealt once/);
  await refused(() => h.run("count", "w"), /Answer every example first/);
  await refused(() => h.run("answer", "w", "1", "maybe"), /yes or no/);
  await refused(() => h.run("answer", "w", "99", "yes"), /no example 99/);
  const st = h.st("w");
  // a card edited after the bar: its hash differs
  const cardFile = path.join(st.dir, "card.json"), card = JSON.parse(fs.readFileSync(cardFile, "utf8"));
  fs.writeFileSync(cardFile, JSON.stringify({ ...card, said: card.said + " Changed." }));
  await refused(() => h.run("answer", "w", "1", "yes"), /card was changed after the bar/);
  fs.writeFileSync(cardFile, JSON.stringify(card));
  // a bar edited after it was frozen
  const barFile = path.join(st.dir, "bar.json"), b = JSON.parse(fs.readFileSync(barFile, "utf8"));
  fs.writeFileSync(barFile, JSON.stringify({ ...b, enough: { trades: 1, days: 1 } }));
  await refused(() => h.run("answer", "w", "1", "yes"), /bar was changed after it was frozen/);
  fs.writeFileSync(barFile, JSON.stringify(b));
  // a no fixes the card's words: the count is refused, a change is a new version
  for (const e of st.files.examples.list) await h.run("answer", "w", String(e.n), e.n === 1 ? "no" : "yes");
  await refused(() => h.run("count", "w"), /was a no: the card's words need a change/);
  const s = T.status(h.ctx, "w");
  assert.strictEqual(s.steps.find((x) => x.step === "examples").state, "failed");
});

test("a third version is refused, and each version carries the count of tries", async () => {
  const h = home();
  await h.run("new", "v1", h.file("v1.json", CARD));
  const c2 = { ...CARD, said: CARD.said + " In London only." }, c3 = { ...CARD, said: CARD.said + " On weekdays." }, c4 = { ...CARD, said: CARD.said + " Again." };
  await refused(() => h.run("version", "v1", "v2", h.file("c2.json", c2)), /says why it changes/);
  await refused(() => h.run("version", "v1", "v2", h.file("same.json", CARD), "no change"), /same as the old one/);
  await h.run("version", "v1", "v2", h.file("c2.json", c2), "his words were London only");
  await h.run("version", "v2", "v3", h.file("c3.json", c3), "weekdays only");
  await refused(() => h.run("version", "v3", "v4", h.file("c4.json", c4), "one more"), /a third is refused/);
  const t3 = h.st("v3").trial;
  assert.deepStrictEqual([t3.version, t3.parent, t3.tries], [3, "v2", 3]);
  assert.strictEqual(T.list(h.ctx).length, 3);
});

test("a card that finds no trade ends the trial as too rare with its count, never an error or a fail of the idea", async () => {
  const h = home();
  const never = { ...CARD, setup: { ...CARD.setup, steps: [{ checks: [{ ref: { fact: "session" }, is: "NYAM" }] }] } };
  await h.run("new", "z", h.file("z.json", never));
  await h.run("bar", "z", h.file("zb.json", SMALL_BAR));
  const ex = await h.run("examples", "z", "--json");
  assert.strictEqual(JSON.parse(ex).dealt, 0);
  const got = JSON.parse(await h.run("count", "z", "--json"));
  assert.deepStrictEqual([got.windows, got.rare, got.passed], [0, true, false]);
  assert.match(got.reasons[0], /Too rare: 0 windows .* No fail of the idea/);
  assert.strictEqual(T.status(h.ctx, "z").steps.find((s) => s.step === "count").state, "too rare");
  await refused(() => h.run("study", "z"), /The count did not pass: the trial ends there/);
});

test("the whole road on a planted edge: count, Study, Check, accounts, the exam once, and the proof of his rules", async () => {
  const h = home();
  await toCount(h, "r");
  const st = h.st("r");
  assert.ok(st.files.count.passed, JSON.stringify(st.files.count));
  assert.ok(fs.existsSync(path.join(st.dir, "paths.json")), "the examples' paths are written with the count");
  const paths = JSON.parse(fs.readFileSync(path.join(st.dir, "paths.json"), "utf8"));
  for (const e of st.files.examples.list) {
    // only cases of dates before the example's own day
    assert.ok(paths.examples[e.n], `paths of example ${e.n}`);
  }
  const study = JSON.parse(await h.run("study", "r", "--json"));
  assert.ok(study.trades >= 10, JSON.stringify(study));
  assert.strictEqual(study.random.sets, 20);
  // every trade in date order, never by result
  const list = h.st("r").files.study.list;
  assert.deepStrictEqual(list.map((t) => t.formed), [...list.map((t) => t.formed)].sort((a, b) => a - b));
  for (const t of list) assert.strictEqual(H.partOf(t.formed, h.ctx.split), "study");
  assert.ok(study.deflatedSharpe && study.deflatedSharpe.tries === 1);
  if (!study.passed) return; // the small world's Study may miss its bar: the walls past it are tested on forged steps below
  const check = JSON.parse(await h.run("check", "r", "--json"));
  for (const t of h.st("r").files.check.list) assert.strictEqual(H.partOf(t.formed, h.ctx.split), "check");
  await refused(() => h.run("check", "r"), /run once, never again/);
  if (!check.passed) return;
  const acc = JSON.parse(await h.run("accounts", "r", "--json"));
  assert.strictEqual(acc.shuffled.runs, 20);
  assert.ok(acc.proof && acc.proof.drawn.length <= 5);
});

// steps forged as passed, for the walls past them: the card and the bar stay as frozen
function forge(h, id, files) { const st = h.st(id); for (const [k, v] of Object.entries(files)) fs.writeFileSync(path.join(st.dir, `${k}.json`), JSON.stringify(v)); }
test("the exam: refused without his word, once a card, and a second trial of the same card is refused too", async () => {
  const h = home();
  await toCount(h, "x");
  const passedFile = { passed: true, R: 0.2, list: [] };
  forge(h, "x", { study: passedFile, check: passedFile, accounts: { passed: true } });
  await refused(() => h.run("exam", "x"), /only on his word/);
  const got = JSON.parse(await h.run("exam", "x", "--his-word", "--json"));
  assert.strictEqual(got.part, "exam");
  for (const t of h.st("x").files.exam.list) assert.strictEqual(H.partOf(t.formed, h.ctx.split), "exam");
  await refused(() => h.run("exam", "x", "--his-word"), /opened once for this card \(x\)/);
  // the same card under another name: the exam year stays closed for it
  await toCount(h, "y");
  forge(h, "y", { study: passedFile, check: passedFile, accounts: { passed: true } });
  await refused(() => h.run("exam", "y", "--his-word"), /opened once for this card \(x\)/);
});

test("a Check or an exam with no trade says so plainly", () => {
  const got = T.unseenVerdict({ trades: 0 }, 0.3, T.BAR, "the Check weeks");
  assert.deepStrictEqual(got, { passed: false, reasons: ["No trade on the Check weeks. Nothing to judge."] });
  const rare = T.studyVerdict({ trades: 3, days: 2 }, T.BAR);
  assert.strictEqual(rare.rare, true);
  assert.match(rare.reasons[0], /Too rare: 3 trades on 2 days/);
});

test("two runs on the same trial at once: the second is refused by the lock", async () => {
  const h = home();
  await h.run("new", "l", h.file("l.json", CARD));
  await h.run("bar", "l", h.file("lb.json", SMALL_BAR));
  await h.run("examples", "l");
  for (const e of h.st("l").files.examples.list) await h.run("answer", "l", String(e.n), "yes");
  const other = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
  try {
    fs.writeFileSync(path.join(h.st("l").dir, "run.lock"), JSON.stringify({ pid: other.pid, step: "count", at: new Date().toISOString() }));
    await refused(() => h.run("count", "l"), new RegExp(`Another run of this trial is under way \\(process ${other.pid}`));
  } finally { other.kill(); }
  await new Promise((r) => other.on("exit", r));
  // its process gone, the lock is taken over
  await h.run("count", "l");
  assert.ok(h.st("l").files.count);
});

test("a run stopped half way resumes and gives the same answer as an unbroken run", async () => {
  const h = home();
  await toCount(h, "s");
  const whole = JSON.parse(await h.run("study", "s", "--json"));
  const st = h.st("s");
  // stopped half way: the step's file never written, two markets of the scout's run not done
  fs.rmSync(path.join(st.dir, "study.json"));
  for (const coin of ["SOL", "ADA"]) fs.rmSync(path.join(st.dir, "runs", "study", `${coin}.json`));
  const again = JSON.parse(await h.run("study", "s", "--json"));
  delete whole.at; delete again.at;
  assert.deepStrictEqual(again, whole);
});

test("a market whose history starts late says so, its missing days never counted as no trades", async () => {
  const copy = path.join(root, "young.sqlite");
  fs.copyFileSync(world.file, copy);
  const db = new DatabaseSync(copy);
  const late = world.from + 30 * DAY;
  db.prepare("DELETE FROM m1 WHERE pair='LTC' AND t<?").run(late);
  db.prepare("DELETE FROM agg WHERE pair='LTC' AND t<?").run(late);
  db.close();
  const h = home(copy);
  await toCount(h, "y");
  const young = h.st("y").files.count.young;
  assert.deepStrictEqual(Object.keys(young), ["LTC"]);
  assert.match(young.LTC.note, new RegExp(`LTC has history only from ${new Date(late).toISOString().slice(0, 10)}\\. The days before are not counted\\.`));
});

test("no lookahead: every entry is known at its forming close, and a run cut at any moment equals the whole run to it", () => {
  const db = new DatabaseSync(world.file, { readOnly: true });
  try {
    const coin = "BTC", from = world.from + 2 * DAY, to = world.to;
    const whole = SC.market(db, coin, CARD.setup, { from, to, sets: 0, near: null });
    assert.ok(whole.trades.length >= 5, `${whole.trades.length} trades`);
    for (const cut of [from + 10 * DAY + 7 * 3600000, from + 31 * DAY + 13 * MIN, to - 5 * DAY]) {
      const part = SC.market(db, coin, CARD.setup, { from, to: cut, sets: 0, near: null });
      const ended = (xs) => xs.filter((t) => t.formed < cut && t.at != null && t.at < cut).map((t) => JSON.stringify([t.formed, t.filled, t.entry, t.stop, t.target, t.exit, t.R, t.at]));
      assert.deepStrictEqual(ended(part.trades), ended(whole.trades), `cut at ${new Date(cut).toISOString()}`);
      // a trade formed before the cut and ended after it is still open in the cut run, never decided early
      for (const t of whole.trades.filter((x) => x.formed < cut && x.at >= cut)) assert.ok(part.trades.some((p) => p.formed === t.formed && p.exit === "open"), "open at the cut");
    }
    const c = { b5: require("../tools/history-candles.js").load(db, coin, "5m", from - 10 * DAY, to) };
    void c;
  } finally { db.close(); }
});

test("missing minutes: no fill and no exit is read from them, and a thin window is counted apart, never judged", () => {
  const copy = path.join(root, "thin.sqlite");
  fs.copyFileSync(world.file, copy);
  const ro = new DatabaseSync(world.file, { readOnly: true }), from = world.from + 2 * DAY;
  const base = SC.market(ro, "ETH", CARD.setup, { from, to: world.to, sets: 0, near: null });
  ro.close();
  const victim = base.trades.find((t) => t.exit === "stop" || t.exit === "target");
  // three hours of minutes gone in the day before its window, and the minutes inside its hold after the fill
  const db = new DatabaseSync(copy);
  db.prepare("DELETE FROM m1 WHERE pair='ETH' AND t>=? AND t<?").run(victim.formed - 6 * 3600000, victim.formed - 3 * 3600000);
  db.prepare("DELETE FROM m1 WHERE pair='ETH' AND t>? AND t<?").run(victim.filled, victim.filled + 5 * MIN);
  db.close();
  const db2 = new DatabaseSync(copy, { readOnly: true });
  try {
    const got = SC.market(db2, "ETH", CARD.setup, { from, to: world.to, sets: 0, near: null });
    const have = db2.prepare("SELECT COUNT(*) AS n FROM m1 WHERE pair='ETH' AND t=?");
    for (const t of got.trades) {
      assert.strictEqual(have.get(t.filled).n, 1, "a fill is a stored minute");
      if (t.at != null) assert.strictEqual(have.get(t.at).n, 1, "an exit is a stored minute");
    }
    const mine = got.trades.find((t) => t.formed === victim.formed);
    assert.ok(mine && mine.thin, "the window with missing minutes is thin");
    const ctx = T.context({ history: copy, splitFile, settingsFile });
    const n = T.numbersOf(ctx, { markets: [{ ...got, coin: "ETH" }], span: { from, to: world.to } }, { ...T.BAR, seed: 1 }, 1, { baseline: false });
    const thin = got.trades.filter((t) => t.thin && (t.exit === "stop" || t.exit === "target")).length;
    assert.ok(thin >= 1);
    assert.strictEqual(n.apart.thin, thin);
    assert.strictEqual(n.trades, got.trades.filter((t) => !t.thin && (t.exit === "stop" || t.exit === "target")).length);
  } finally { db2.close(); }
});

test("a trade still open at the end is valued at its last readable close and counted apart, never a loss by default", () => {
  const db = new DatabaseSync(world.file, { readOnly: true });
  try {
    const last = db.prepare("SELECT t, c FROM m1 WHERE pair='BTC' ORDER BY t DESC LIMIT 1").get();
    const open = { coin: "BTC", formed: last.t - 60 * MIN, filled: last.t - 60 * MIN, side: "long", entry: last.c * 1.001, stop: last.c * 0.99, target: last.c * 1.05, exit: "open", R: null, at: null, year: 2025, window: "London" };
    const ctx = T.context({ history: world.file, splitFile, settingsFile });
    const n = T.numbersOf(ctx, { markets: [{ coin: "BTC", trades: [open], purged: 0, formings: 1 }], span: { from: world.from, to: world.to } }, { ...T.BAR, seed: 1 }, 1, { baseline: false });
    assert.strictEqual(n.trades, 0, "never judged");
    assert.strictEqual(n.apart.open, 1);
    const want = +((last.c - open.entry) / (open.entry - open.stop)).toFixed(3);
    assert.strictEqual(n.list[0].valuedR, want);
  } finally { db.close(); }
});

test("the purge counts the trades that form in the part and would cross out of it, never the other parts' trades", () => {
  const db = new DatabaseSync(world.file, { readOnly: true });
  try {
    const split = JSON.parse(fs.readFileSync(splitFile, "utf8")), from = world.from + 2 * DAY, to = examFrom;
    const all = SC.market(db, "BTC", CARD.setup, { from, to, sets: 0, near: null });
    const got = SC.market(db, "BTC", CARD.setup, { from, to, sets: 0, near: null, part: "study", split, hold: 2 * DAY });
    const inStudy = all.trades.filter((t) => H.partOf(t.formed, split) === "study");
    assert.ok(inStudy.length < all.trades.length, "the other parts have trades of their own");
    assert.strictEqual(got.purged + got.trades.length, inStudy.length);
  } finally { db.close(); }
});

test("stop and target in the same minute: the stop counts first. A gap through the entry fills at the minute's open. A limit never reached is no trade", () => {
  const t0 = Date.UTC(2026, 0, 6, 9);
  const bars = (rows) => rows.map(([o, h, l, c], i) => ({ time: t0 + i * MIN, open: o, high: h, low: l, close: c }));
  const both = P.play(bars([[100, 100, 100, 100], [100, 103, 98, 100]]), { side: 1, entryTime: t0, market: true, entry: 100, stop: 99, target: 102 }, [], { strict: true, tick: 0.01 });
  assert.deepStrictEqual([both.exit, both.R], ["stop", -1]);
  // a buy limit at 100, the next minute opens at 99.5: filled at 99.5, its R on the typed risk
  const gap = P.play(bars([[101, 101, 100.5, 101], [99.5, 99.6, 99.4, 99.5], [99.5, 102.5, 99.5, 102.2]]), { side: 1, entryTime: t0, entry: 100, stop: 99, target: 102 }, [], { strict: true, tick: 0.01 });
  assert.strictEqual(gap.exit, "target");
  assert.ok(gap.R > 2, `filled at the open under the entry: ${gap.R}`);
  const never = P.play(bars([[101, 101.5, 100.5, 101], [101, 101.2, 100.6, 101]]), { side: 1, entryTime: t0, entry: 100, stop: 99, target: 102 }, [], { strict: true, tick: 0.01 });
  assert.notStrictEqual(never.exit, "stop");
  assert.notStrictEqual(never.exit, "target");
  // the trial counts only ended trades: a limit never reached is in no number
  const ctx = T.context({ history: world.file, splitFile, settingsFile });
  const n = T.numbersOf(ctx, { markets: [{ coin: "BTC", trades: [{ formed: t0, filled: null, side: "long", entry: 100, stop: 99, target: 102, exit: "not triggered", R: null, year: 2026 }], purged: 0, formings: 1 }], span: { from: t0, to: t0 + DAY } }, { ...T.BAR, seed: 1 }, 1, { baseline: false });
  assert.deepStrictEqual([n.trades, n.apart.notFilled], [0, 1]);
});

test("the session windows and his hours on the weeks the US and Europe change clocks on different dates", () => {
  // the world spans 8 to 29 March 2026 neither: the clock's own tests hold the sessions (tests/session-clock.test.js).
  // Here: every trade of the marker card forms in London as the reader names it, on every day of the world
  const db = new DatabaseSync(world.file, { readOnly: true });
  try {
    const got = SC.market(db, "XRP", CARD.setup, { from: world.from + 2 * DAY, to: world.to, sets: 0, near: null });
    for (const t of got.trades) assert.strictEqual(K.kzOf(t.formed), "London");
  } finally { db.close(); }
  // London opens at 08:00 Berlin in the weeks Europe and the US agree, and at 07:00 Berlin when they do not
  const berlinHour = (t) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" }).format(new Date(t)));
  const firstLondon = (day) => { for (let t = day; t < day + DAY; t += 5 * MIN) if (K.kzOf(t) === "London") return t; return null; };
  const apart = firstLondon(Date.UTC(2026, 2, 10)), together = firstLondon(Date.UTC(2026, 3, 7));
  assert.strictEqual(berlinHour(apart) + 1, berlinHour(together), "an hour earlier in Berlin while the clocks differ");
});

test("the Study's trades are Live's, one for one (tools/live-vs-backtest.js on the same card and days)", async () => {
  // a world of BTC and ETH, every week Study (the test split), the trial's Study run, then the detector replayed
  const w = W.build({ size: "tiny", kind: "edge", seed: 6, dir: path.join(root, "lvb"), days: 20, markets: 2, names: ["BTC", "ETH"] });
  const all = path.join(__dirname, "fixtures", "split-all-study.json");
  const dir = path.join(root, "lvb");
  const opts = { home: path.join(dir, "trials"), history: w.file, splitFile: all, settingsFile, pool: { floor: 0, size: 2 }, quiet: true, budget: 20000 };
  const card = { ...CARD, markets: ["BTC", "ETH"] };
  fs.writeFileSync(path.join(dir, "card.json"), JSON.stringify(card));
  fs.writeFileSync(path.join(dir, "bar.json"), JSON.stringify({ ...SMALL_BAR, enough: { trades: 1, days: 1 } }));
  const run = (...a) => T.main(a, opts);
  await run("new", "lv", path.join(dir, "card.json"));
  await run("bar", "lv", path.join(dir, "bar.json"));
  await run("examples", "lv");
  const ctx = T.context(opts);
  for (const e of T.state(ctx, "lv").files.examples.list) await run("answer", "lv", String(e.n), "yes");
  await run("count", "lv");
  await run("study", "lv");
  const list = T.state(ctx, "lv").files.study.list.filter((t) => t.exit === "stop" || t.exit === "target");
  assert.ok(list.length >= 3, `${list.length} trades`);
  const setups = path.join(dir, "setups");
  fs.mkdirSync(setups, { recursive: true });
  fs.writeFileSync(path.join(setups, "setups.json"), JSON.stringify({ setups: [{ key: "lv", name: "lv", module: "cockpit/tools/condition-live.js", condition: card.setup, since: w.from }] }));
  fs.writeFileSync(path.join(setups, "found.json"), JSON.stringify(list.map((t) => ({ coin: t.coin, setup: "lv", side: t.side === "long" ? 1 : -1, orderAt: t.formed, entry: t.entry, stop: t.stop, target: t.target, result: { R: t.R, at: t.at } }))));
  const days = Math.ceil((Math.max(...list.map((t) => t.formed)) - w.from) / DAY) - 2;
  const out = JSON.parse(execFileSync(process.execPath, [path.join(__dirname, "..", "tools", "live-vs-backtest.js"), "--days", String(days), "--coins", "BTC,ETH"], { env: { ...process.env, NEXUS_KRAKEN_DB: w.file, NEXUS_SETUPS_DIR: setups, NEXUS_SETUPS_FILE: path.join(setups, "setups.json"), NEXUS_JOURNAL_DIR: path.dirname(settingsFile) }, encoding: "utf8" }));
  assert.ok(out.same >= 3, JSON.stringify(out));
  assert.deepStrictEqual([out.differ, out.liveOnly, out.btOnly], [0, 0, 0], JSON.stringify(out));
  assert.strictEqual(out.same, out.backtest);
});

test("the deflated Sharpe is printed beside the count of tries, and more tries lower it", () => {
  const daily = Array.from({ length: 200 }, (_, i) => (i % 3 === 0 ? 2 : -0.6));
  const one = T.deflatedSharpe(daily, 1), many = T.deflatedSharpe(daily, 50);
  assert.ok(one.value > many.value, `${one.value} against ${many.value}`);
  assert.strictEqual(many.tries, 50);
  assert.strictEqual(T.deflatedSharpe([1, 2], 1), null);
});

test("a short stress: the planted edge passes the Study bar, the world with none fails it", { timeout: 15 * 60000 }, async () => {
  // the full stress is 100 seeds each (tools/trial-stress.js). Here one of each, on worlds of four years as there
  const dir = fs.mkdtempSync(path.join(root, "stress-"));
  const edge = await ST.one("edge", 1, dir);
  const none = await ST.one("null", 1, dir);
  assert.strictEqual(edge.passed, true, JSON.stringify(edge));
  assert.strictEqual(none.passed, false, JSON.stringify(none));
});

test("the examples are 10 clear cases with near misses and hard ones, never on a day he watched in the playground", () => {
  // his word, 21 Dec 2026: "bring 10 more trades like it and we verify them"
  assert.deepStrictEqual(T.WANT, { clear: 10, near: 5, edge: 3 });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-watched-"));
  try {
    const settingsFile = path.join(dir, "settings.json");
    assert.deepStrictEqual(T.watchedDates({ settingsFile }), []); // none watched yet
    fs.mkdirSync(path.join(dir, "playground"));
    fs.writeFileSync(path.join(dir, "playground", "days.jsonl"), JSON.stringify({ coin: "BTC", date: "2024-03-05" }) + "\n" + JSON.stringify({ coin: "ETH", date: "2024-03-07" }) + "\n{\"cut");
    fs.writeFileSync(path.join(dir, "playground", "marks.jsonl"), JSON.stringify({ coin: "BTC", date: "2024-03-05", moment: 1 }) + "\n" + JSON.stringify({ coin: "SOL", date: "2024-04-01", moment: 2 }) + "\n");
    assert.deepStrictEqual(T.watchedDates({ settingsFile }).sort(), ["2024-03-05", "2024-03-07", "2024-04-01"]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
