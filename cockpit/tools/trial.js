// The Blind Trial runner (.claude/skills/blind-trial): one trading idea of the trader, judged on days it never saw. One tool
// for every step. Each step reads the trial's folder and writes its own file there, and refuses to run before the step it
// needs has passed. The folder is <data home>/trials/<id>/ (tools/data-home.js, NEXUS_TRIALS_DIR moves it), never in git
// and never in cockpit/data. Every number comes from the platform's own code: the reader Live uses (condition-reader.js),
// the search (search.js examples and count), the scout and its random baseline (scout.js through scout-run.js), the split
// of the history (history-split.js) and the book with his rules and Kraken's three limits (server/trader_book.py through
// tools/trial_book.py). The runner adds no trading logic of its own.
//
//   node cockpit/tools/trial.js new <id> <card.json>        card.json: { name, said, why, setup, markets? }
//   node cockpit/tools/trial.js bar <id> [bar.json]         the bar, frozen with its SHA-256 and time
//   node cockpit/tools/trial.js examples <id>               18 Study windows: 10 clear, 5 near misses, 3 hard ones
//   node cockpit/tools/trial.js answer <id> <n> yes|no [why]
//   node cockpit/tools/trial.js count <id>                  the windows of the Study weeks, and the paths for the examples
//   node cockpit/tools/trial.js study <id>                  the scout on the Study weeks with its random baseline
//   node cockpit/tools/trial.js check <id>                  the same frozen card on the Check weeks, once
//   node cockpit/tools/trial.js accounts <id>               the Check trades as Kraken accounts, 1,000 shuffled orders
//   node cockpit/tools/trial.js exam <id> --his-word        the exam year, once a card
//   node cockpit/tools/trial.js status <id>                 each step with its numbers, and the proof of his rules
//   node cockpit/tools/trial.js list                        every trial
//   node cockpit/tools/trial.js version <id> <new-id> <card.json> <why>   a counted change, at most 2 a trial
//   node cockpit/tools/trial.js system <id> <id> ...        passed trials played together as one book
// A refusal prints "Refused: <why>" and ends with code 2. --json prints the step's answer as JSON.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn, spawnSync } = require("child_process");
const R = require("./condition-reader.js");
const S = require("./search.js");
const H = require("./history-split.js");
const P = require("./paths.js");
const D = require("./data-home.js");
const TS = require("./trader-settings.js");
const K = require("./rule-kit.js");

const DAY = 86400000;
// his 7 markets, the ones with no gaps (his word, 21 Dec 2026: "we're only trading 7 markets that don't have gaps"). In
// this order: the order also decides between two trades of the same minute (a fixed, written order)
const MARKETS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"];
const STEPS = ["card", "bar", "examples", "count", "study", "check", "accounts", "exam"];
const FILES = { card: "card.json", bar: "bar.json", examples: "examples.json", count: "count.json", study: "study.json", check: "check.json", accounts: "accounts.json", exam: "exam.json" };
const RESULTS = ["examples", "count", "study", "check", "accounts", "exam"];
const MAX_VERSION = 3; // the first card and at most 2 counted changes
// the bar's defaults (the skill's method: Davey, Pardo, Bailey and López de Prado, Harvey and Liu)
const BAR = {
  enough: { trades: 100, days: 50 },
  chance: { sets: 100, beatIn: 95, tDays: 2.5 },
  luck: { monthShareMax: 0.5 },
  unseen: { range: 90, studyShare: 0.5 },
  accounts: { shuffles: 1000 },
  seed: 1,
  holdHours: null, // the longest a trade is held, for the purge between parts: none, its own length
};
const RULE_KEYS = ["earned", "oneAtATime", "dayStopR", "maxDay", "maxSide", "halfAtPct", "hours", "fitLimits", "maxStopPct", "sizeFit"];

class Refused extends Error {}
const refuse = (why) => { throw new Refused(why); };

// ---------------------------------------------------------------- the place and the files
function context(opts = {}) {
  const home = opts.home || process.env.NEXUS_TRIALS_DIR || D.dataHome("trials");
  const history = opts.history || process.env.NEXUS_KRAKEN_DB || D.historyDb();
  // the split a test world names (its own file) reaches the scout's processes too
  const splitFile = opts.splitFile || null;
  return {
    home,
    history,
    split: splitFile ? JSON.parse(fs.readFileSync(splitFile, "utf8")) : H.load(),
    env: { ...process.env, NEXUS_KRAKEN_DB: history, ...(splitFile ? { NEXUS_SPLIT_FILE: splitFile } : {}), ...(opts.settingsFile ? { NEXUS_JOURNAL_DIR: path.dirname(opts.settingsFile) } : {}), ...(opts.env || {}) },
    settingsFile: opts.settingsFile,
    pool: opts.pool || {},
    budget: opts.budget,
    quiet: opts.quiet,
    paths: opts.paths !== false, // the stress leaves the examples' paths out: the count's numbers are the same
  };
}
const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
function dirOf(ctx, id) {
  if (typeof id !== "string" || !ID.test(id)) refuse(`"${id}" is not a trial's name: small letters, digits and dashes, 48 at most.`);
  return path.join(ctx.home, id);
}
function read(dir, name) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")); } catch (e) { return null; }
}
function write(dir, name, value) {
  fs.mkdirSync(dir, { recursive: true });
  const to = path.join(dir, name), tmp = `${to}.part`;
  fs.writeFileSync(tmp, typeof value === "string" ? value : JSON.stringify(value, null, 1) + "\n");
  fs.renameSync(tmp, to); // written whole, then moved into place: a file of the trial is never half written
}
function sorted(x) {
  if (Array.isArray(x)) return x.map(sorted);
  if (x && typeof x === "object") return Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])]));
  return x;
}
const sha = (x) => crypto.createHash("sha256").update(JSON.stringify(sorted(x))).digest("hex");
const cardBody = (c) => ({ name: c.name || "", said: c.said, why: c.why, setup: c.setup, markets: c.markets });
const barBody = (b) => { const { hash, ...rest } = b; return rest; };

// one run of a trial at a time: a lock with the process id, taken over only when that process is gone
function lock(dir) {
  const file = path.join(dir, "run.lock");
  const held = read(dir, "run.lock");
  if (held && held.pid !== process.pid && alive(held.pid)) refuse(`Another run of this trial is under way (process ${held.pid}, step ${held.step}). Wait for it to end.`);
  fs.mkdirSync(dir, { recursive: true });
  return {
    take(step) { fs.writeFileSync(file, JSON.stringify({ pid: process.pid, step, at: new Date().toISOString() })); },
    free() { try { const now = JSON.parse(fs.readFileSync(file, "utf8")); if (now.pid === process.pid) fs.rmSync(file); } catch (e) { /* gone already */ } },
  };
}
function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}

// ---------------------------------------------------------------- the card
// his rules that a card can show before it runs: the target at least 1R, the stop beyond the level the entry is at. Where
// it can only be known per trade (levels on different references), the study counts the trades that break it
function cardRuleProblems(s) {
  const out = [], dir = s.side === "long" ? 1 : -1, same = (a, b) => a && b && a.ref && b.ref && JSON.stringify(sorted(a.ref)) === JSON.stringify(sorted(b.ref));
  const { entry: e, stop: st, target: tg } = s;
  if (tg && typeof tg.r === "number" && tg.r < 1) out.push(`The target is ${tg.r}R. His rule: the target at least 1R.`);
  if (same(e, st) && "pct" in st && typeof e.pct === "number" && Math.sign(st.pct - e.pct) !== -dir) out.push("The stop is not beyond the entry's level. His rule: the stop beyond the level.");
  if (same(e, st) && "fib" in e && "fib" in st) {
    const away = st.fib - e.fib, toward = same(e, tg) && "fib" in tg ? tg.fib - e.fib : null;
    if (!(st.fib > 1 || st.fib < 0)) out.push(`The stop sits at ${st.fib} of the leg, inside it. His rule: the stop beyond the level.`);
    if (toward != null && Math.sign(away) === Math.sign(toward)) out.push("The stop and the target are on the same side of the entry.");
    if (toward != null && Math.abs(toward) < Math.abs(away) - 1e-9) out.push(`The target is ${(Math.abs(toward) / Math.abs(away)).toFixed(2)}R. His rule: the target at least 1R.`);
  }
  if (same(e, tg) && "pct" in tg && typeof e.pct === "number" && same(e, st) && "pct" in st) {
    const r = Math.abs(tg.pct - e.pct) / Math.abs(st.pct - e.pct);
    if (r < 1 - 1e-9) out.push(`The target is ${r.toFixed(2)}R. His rule: the target at least 1R.`);
  }
  return out;
}
function checkCard(c) {
  if (!c || typeof c !== "object") refuse("The card is not a JSON object.");
  if (typeof c.said !== "string" || !c.said.trim()) refuse("The card needs his idea in his own words (said).");
  if (typeof c.why !== "string" || !c.why.trim()) refuse("The card needs one sentence on why it should work (why).");
  if (!c.setup || typeof c.setup !== "object") refuse("The card needs the setup as data (setup).");
  const markets = c.markets == null ? MARKETS : c.markets;
  if (!Array.isArray(markets) || !markets.length) refuse("The card's markets: a list of his markets.");
  const out = markets.filter((m) => !MARKETS.includes(m));
  if (out.length) refuse(`${out.join(", ")} ${out.length === 1 ? "is not one of his 7 markets" : "are not among his 7 markets"}: ${MARKETS.join(", ")}.`);
  const p = R.problems(c.setup);
  if (p.length) refuse(`The setup has a problem: ${p.join(" ")}`);
  const rules = cardRuleProblems(c.setup);
  if (rules.length) refuse(rules.join(" "));
  return { name: String(c.name || "").slice(0, 120), said: c.said, why: c.why, setup: c.setup, markets: MARKETS.filter((m) => markets.includes(m)) };
}
function created(ctx, id, c, meta) {
  const dir = dirOf(ctx, id);
  if (fs.existsSync(path.join(dir, FILES.card))) refuse(`The trial ${id} exists already. A change is a new version (trial.js version).`);
  const card = checkCard(c), hash = sha(cardBody(card));
  write(dir, FILES.card, card);
  write(dir, "card.txt", `${card.said}\n\nRead back: ${R.say(card.setup)}\n`);
  write(dir, "trial.json", { id, version: 1, parent: null, tries: 1, createdAt: new Date().toISOString(), cardHash: hash, ...meta });
  return { id, cardHash: hash, readBack: R.say(card.setup) };
}
const newTrial = (ctx, id, c) => created(ctx, id, c, {});

function version(ctx, id, newId, c, why) {
  const dir = dirOf(ctx, id), t = read(dir, "trial.json");
  if (!t) refuse(`There is no trial ${id}.`);
  if (typeof why !== "string" || !why.trim()) refuse("A version says why it changes, before it runs.");
  if (t.version + 1 > MAX_VERSION) refuse(`The trial ${id} is version ${t.version}. At most 2 counted changes: a third is refused. Close it, or start a new idea.`);
  const got = created(ctx, newId, c, { version: t.version + 1, parent: id, tries: t.tries + 1, why: why.trim() });
  if (got.cardHash === t.cardHash) { fs.rmSync(dirOf(ctx, newId), { recursive: true, force: true }); refuse("The new card is the same as the old one."); }
  return got;
}

// ---------------------------------------------------------------- the state of a trial and its walls
function state(ctx, id) {
  const dir = dirOf(ctx, id);
  const trial = read(dir, "trial.json");
  if (!trial) refuse(`There is no trial ${id}.`);
  const card = read(dir, FILES.card), bar = read(dir, FILES.bar);
  const files = Object.fromEntries(RESULTS.map((s) => [s, read(dir, FILES[s])]));
  return { dir, trial, card, bar, files, answers: read(dir, "answers.json") || {} };
}
// the card and the bar as they were frozen: any change after the bar is refused
function frozen(st) {
  if (!st.bar) refuse("Write the bar first (trial.js bar). The bar is frozen before any result.");
  if (sha(barBody(st.bar)) !== st.bar.hash) refuse("The bar was changed after it was frozen. Its hash differs.");
  if (sha(cardBody(st.card)) !== st.bar.cardHash) refuse("The card was changed after the bar was frozen. Its hash differs. A change is a new version.");
}
const passed = (x) => !!(x && x.passed);

function settingsRules(ctx) {
  const got = TS.read(ctx.settingsFile);
  return got && got.guard && typeof got.guard === "object" ? got.guard : null;
}
function accountOf(ctx) {
  const got = TS.read(ctx.settingsFile), a = got.account || {};
  const num = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return { riskPct: num(got.riskPct, 1), targetPct: num(a.passPct, 10), floorPct: -Math.abs(num(a.floorPct, 6)), dayLossPct: num(a.dayLossPct, 3), count: num(a.count, 1) };
}
function bar(ctx, id, given = {}) {
  const st = state(ctx, id);
  const done = RESULTS.filter((s) => st.files[s]);
  if (done.length) refuse(`The bar is frozen once a step has run (${done.join(", ")}). A new bar is a new version.`);
  const merge = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] && typeof a[k] === "object" && !Array.isArray(a[k]) ? { ...a[k], ...((b || {})[k] || {}) } : (b || {})[k] !== undefined ? b[k] : a[k]]));
  const b = merge(BAR, given || {});
  // his rules: from his settings (the bodyguard's rules, `guard`), else the ones the bar names
  let rules = settingsRules(ctx), from = "settings";
  if (!rules) { rules = given && given.rules; from = "bar"; }
  if (!rules || typeof rules !== "object") refuse("His account rules are not in his settings (guard) and the bar names none. Set them in Settings, or give them in bar.json as rules.");
  const bad = Object.keys(rules).filter((k) => !RULE_KEYS.includes(k));
  if (bad.length) refuse(`Unknown rules: ${bad.join(", ")}.`);
  const out = { ...b, rules, rulesFrom: from, account: accountOf(ctx), frozenAt: new Date().toISOString(), cardHash: st.trial.cardHash };
  if (sha(cardBody(st.card)) !== st.trial.cardHash) refuse("The card was changed after it was written. Its hash differs. A change is a new version.");
  out.hash = sha(out);
  write(st.dir, FILES.bar, out);
  return { hash: out.hash, frozenAt: out.frozenAt, rulesFrom: from };
}

// ---------------------------------------------------------------- the span of each part
function spanOf(ctx, part) {
  const sp = ctx.split, at = (s) => Date.parse(`${s}T00:00:00Z`);
  if (part === "exam") return { from: at(sp.exam.from), to: at(sp.exam.to) };
  return { from: at(sp.from), to: at(sp.exam.from) };
}
function firstMinutes(ctx, markets) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(ctx.history, { readOnly: true });
  try {
    const q = db.prepare("SELECT MIN(t) AS a, MAX(t) AS z FROM m1 WHERE pair=?");
    return Object.fromEntries(markets.map((m) => { const r = q.get(m) || {}; return [m, { first: r.a == null ? null : r.a, last: r.z == null ? null : r.z }]; }));
  } finally { db.close(); }
}
const iso = (t) => new Date(t).toISOString().slice(0, 10);

// ---------------------------------------------------------------- 3. the examples and his answers
// his word (21 Dec 2026): "see if it's able to bring 10 more trades like it and we verify them". 10 clear cases, and near
// misses and hard ones beside them, so his no is measured as much as his yes
const WANT = { clear: 10, near: 5, edge: 3 };
// the Berlin dates he already watched in the day playground (server/day_playground.py): never dealt to him again as an example
function watchedDates(ctx) {
  const dir = ctx.settingsFile ? path.dirname(ctx.settingsFile) : process.env.NEXUS_JOURNAL_DIR || path.join(__dirname, "..", "data");
  const out = new Set();
  for (const f of ["days.jsonl", "marks.jsonl"]) {
    let text = "";
    try { text = fs.readFileSync(path.join(dir, "playground", f), "utf8"); } catch (e) { continue; } // none watched yet
    for (const line of text.split("\n")) { try { const r = JSON.parse(line); if (r && r.date) out.add(r.date); } catch (e) { /* a line cut short */ } }
  }
  return [...out];
}
function examples(ctx, id) {
  const st = state(ctx, id);
  frozen(st);
  if (st.files.examples) refuse("The examples were dealt once. Dealing them again would pick among them.");
  const { setup } = st.card, span = spanOf(ctx, "study");
  const idea = { side: setup.side, bind: setup.bind, steps: setup.steps };
  const got = S.ideaExamples({ history: ctx.history, index: null, idea, parts: setup.steps.map((_, i) => `step ${i + 1}`), markets: st.card.markets, from: span.from, to: span.to, part: "study", split: ctx.split, seed: st.bar.seed, budgetMs: ctx.budget || 120000, want: WANT, excludeDates: watchedDates(ctx) });
  const list = [...got.clear.map((e) => ({ ...e, kind: "clear" })), ...got.near.map((e) => ({ ...e, kind: "near" })), ...got.edge.map((e) => ({ ...e, kind: "hard" }))].map((e, i) => ({ n: i + 1, coin: e.coin, t: e.t, kind: e.kind, ...(e.failed != null ? { failed: e.failed } : {}) }));
  write(st.dir, FILES.examples, { at: new Date().toISOString(), list, wanted: WANT.clear + WANT.near + WANT.edge });
  return { dealt: list.length, kinds: { clear: got.clear.length, near: got.near.length, hard: got.edge.length } };
}
function answer(ctx, id, n, said, why = "") {
  const st = state(ctx, id);
  frozen(st);
  if (!st.files.examples) refuse("Deal the examples first (trial.js examples).");
  if (st.files.count) refuse("The count has run: the answers are kept as they were.");
  const k = Number(n), ex = st.files.examples.list.find((e) => e.n === k);
  if (!ex) refuse(`There is no example ${n}.`);
  if (said !== "yes" && said !== "no") refuse("An answer is yes or no.");
  const answers = { ...st.answers, [k]: { answer: said, why: String(why || "").slice(0, 2000), at: new Date().toISOString() } };
  write(st.dir, "answers.json", answers);
  return { n: k, answer: said, answered: Object.keys(answers).length, of: st.files.examples.list.length };
}

// ---------------------------------------------------------------- 4. the count, and the paths of the examples
function count(ctx, id) {
  const st = state(ctx, id);
  frozen(st);
  if (!st.files.examples) refuse("Deal the examples first (trial.js examples).");
  const list = st.files.examples.list, missing = list.filter((e) => !st.answers[e.n]);
  if (missing.length) refuse(`Answer every example first: ${missing.map((e) => e.n).join(", ")} ${missing.length === 1 ? "has" : "have"} no answer yet.`);
  const no = list.filter((e) => st.answers[e.n].answer === "no");
  if (no.length) refuse(`Example ${no.map((e) => e.n).join(", ")} ${no.length === 1 ? "was" : "were"} a no: the card's words need a change. A change is a new version (trial.js version).`);
  if (st.files.count) refuse("The count has run once.");
  const L = lock(st.dir); L.take("count");
  try {
    const { setup, markets } = st.card, span = spanOf(ctx, "study");
    const got = S.count({ history: ctx.history, index: null, setup, markets, from: span.from, to: span.to, part: "study", split: ctx.split });
    const days = Object.values(got.markets).reduce((a, m) => a + m.days, 0);
    const young = youngOf(ctx, markets, span);
    const rare = got.windows < st.bar.enough.trades || days < st.bar.enough.days;
    const out = { at: new Date().toISOString(), windows: got.windows, marketDays: days, markets: got.markets, young, passed: !rare, rare, reasons: rare ? [`Too rare: ${got.windows} windows on ${days} market days of the Study weeks, the bar asks ${st.bar.enough.trades} trades on ${st.bar.enough.days} days. No fail of the idea.`] : [] };
    write(st.dir, FILES.count, out);
    if (ctx.paths) write(st.dir, "paths.json", pathsOf(ctx, st, span));
    return out;
  } finally { L.free(); }
}
// a market whose history starts after the span's start: its missing years say so, never counted as no trades
function youngOf(ctx, markets, span) {
  const first = firstMinutes(ctx, markets), out = {};
  for (const m of markets) {
    const f = first[m].first;
    if (f == null) out[m] = { from: null, note: `${m} has no history.` };
    else if (f > span.from + DAY) out[m] = { from: iso(f), note: `${m} has history only from ${iso(f)}. The days before are not counted.` };
  }
  return out;
}
// what past Study cases did from the same kind of moment (tools/paths.js fan), beside random moments of the same market and
// window, for each example: only cases of dates before the example's own day, never its day or after
function pathsOf(ctx, st, span) {
  const { setup, markets } = st.card, idea = { side: setup.side, bind: setup.bind, steps: setup.steps };
  const db = S.openHistory(ctx.history);
  try {
    const windows = Object.fromEntries(markets.map((m) => [m, S.ideaWindows(db, null, m, idea, span.from, span.to)]));
    const mine = S.ideaPaths({ db, idea, markets, windows, part: "study", split: ctx.split });
    const comp = mine._cases.length ? S.ideaComparisons({ db, idea, markets, windows, part: "study", split: ctx.split, seed: st.bar.seed, per: 1, paths: mine }) : { _normal: [] };
    const group = (cases) => ({ cases: cases.length, days: new Set(cases.map((c) => c.day)).size, fan: P.fan(cases.map((c) => c.path)).map((x) => ({ i: x.i, n: x.n, p10: r3(x.p10), p25: r3(x.p25), p50: r3(x.p50), p75: r3(x.p75), p90: r3(x.p90) })) });
    const out = {};
    for (const e of st.files.examples.list) {
      const day = K.berlin(e.t).day;
      out[e.n] = { mine: group(mine._cases.filter((c) => c.day < day)), random: group(comp._normal.filter((c) => c.day < day)) };
    }
    return { yardstick: mine.yardstick, examples: out };
  } finally { db.close(); }
}
const r3 = (x) => (x == null ? x : +x.toFixed(3));

// ---------------------------------------------------------------- the scout on a part: scout-run.js, resumable
function scoutPart(ctx, st, part) {
  const span = spanOf(ctx, part), out = path.join(st.dir, "runs", part);
  const first = firstMinutes(ctx, st.card.markets);
  const markets = st.card.markets.filter((m) => first[m].first != null && first[m].first < span.to).map((m) => ({ coin: m, from: Math.max(span.from, first[m].first), to: span.to }));
  const hold = st.bar.holdHours ? st.bar.holdHours * 3600000 : undefined;
  const job = { setup: st.card.setup, markets, sets: st.bar.chance.sets, seed: st.bar.seed, budget: 600000, part, hold, out, size: ctx.pool.size, floor: ctx.pool.floor != null ? ctx.pool.floor : 2 * 1024 ** 3 };
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ["--no-warnings", path.join(__dirname, "scout-run.js")], { stdio: ["pipe", "pipe", "pipe"], env: ctx.env, windowsHide: true });
    let err = "";
    p.stderr.on("data", (d) => { err = (err + d).slice(-2000); });
    p.stdout.on("data", (d) => { if (!ctx.quiet) for (const l of String(d).split("\n").filter(Boolean)) process.stderr.write(`${part}: ${l}\n`); });
    p.on("error", reject);
    p.on("exit", (code) => {
      if (code !== 0) return reject(new Error(`the scout ended with code ${code}: ${err.trim()}`));
      const got = [];
      for (const m of markets) {
        const f = path.join(out, `${m.coin}.json`);
        if (!fs.existsSync(f)) return reject(new Error(`the scout lost ${m.coin}: ${(read(out, `${m.coin}.error.json`) || {}).error || "no answer"}`));
        got.push(JSON.parse(fs.readFileSync(f, "utf8")));
      }
      resolve({ markets: got, span, young: youngOf(ctx, st.card.markets, span) });
    });
    p.stdin.end(JSON.stringify(job));
  });
}

// ---------------------------------------------------------------- the numbers of a list of trades
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sdOf = (xs) => { if (xs.length < 2) return null; const m = mean(xs); return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1)); };
const round = (x, k = 3) => (x == null || !Number.isFinite(x) ? null : +x.toFixed(k));
const dayKey = (t) => K.berlin(t).day;
const monthOf = (t) => new Date(K.berlin(t).day * DAY).toISOString().slice(0, 7);
function erf(x) { const s = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a); return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a)); }
const phi = (x) => 0.5 * (1 + erf(x / Math.SQRT2));
function phiInv(p) { // Acklam's rational approximation
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924], b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857], c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878], d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742];
  if (p <= 0) return -Infinity; if (p >= 1) return Infinity;
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - 0.02425) return -phiInv(1 - p);
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
// the deflated Sharpe (Bailey and López de Prado, 2014) of the R by day, for the count of tries. Printed, never deciding
function deflatedSharpe(daily, tries) {
  const T = daily.length;
  if (T < 3) return null;
  const m = mean(daily), s = sdOf(daily);
  if (!(s > 0)) return null;
  const sr = m / s, z = daily.map((x) => (x - m) / s);
  const skew = mean(z.map((x) => x ** 3)), kurt = mean(z.map((x) => x ** 4));
  const g = 0.5772156649, N = Math.max(1, tries), v = 1 / (T - 1);
  const sr0 = N <= 1 ? 0 : Math.sqrt(v) * ((1 - g) * phiInv(1 - 1 / N) + g * phiInv(1 - 1 / (N * Math.E)));
  const den = Math.sqrt(Math.max(1e-12, 1 - skew * sr + ((kurt - 1) / 4) * sr * sr));
  return { value: round(phi(((sr - sr0) * Math.sqrt(T - 1)) / den), 3), sharpeByDay: round(sr, 3), tries: N };
}
// R of a trade still open at the end of the data: valued at its last readable close, never a loss by default
function openValue(ctx, trades, to) {
  const open = trades.filter((t) => t.exit === "open");
  if (!open.length) return [];
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(ctx.history, { readOnly: true });
  try {
    const q = db.prepare("SELECT t, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t DESC LIMIT 1");
    return open.map((t) => {
      const last = q.get(t.coin, t.filled, to), dir = t.side === "long" ? 1 : -1;
      return { ...t, lastAt: last ? last.t : null, valuedR: last ? round((dir * (last.c - t.entry)) / Math.abs(t.entry - t.stop), 3) : null };
    });
  } finally { db.close(); }
}
function numbersOf(ctx, run, bar, tries, { baseline = true } = {}) {
  const all = [];
  let purged = 0, windows = 0;
  for (const m of run.markets) {
    purged += m.purged || 0; windows += m.formings || 0;
    for (const t of m.trades) all.push({ coin: m.coin, ...t });
  }
  all.sort((a, b) => a.formed - b.formed || MARKETS.indexOf(a.coin) - MARKETS.indexOf(b.coin));
  const done = all.filter((t) => t.exit === "stop" || t.exit === "target");
  const used = done.filter((t) => !t.thin); // a window with missing minutes or an exchange silence is thin: shown, never judged
  const thin = done.filter((t) => t.thin), open = openValue(ctx, all, run.span.to);
  const under1R = used.filter((t) => Math.abs(t.target - t.entry) < Math.abs(t.entry - t.stop) * (1 - 1e-9)).length;
  const Rs = used.map((t) => t.R), avg = mean(Rs);
  const byDay = new Map();
  for (const t of used) byDay.set(dayKey(t.formed), (byDay.get(dayKey(t.formed)) || 0) + t.R);
  const out = {
    windows, trades: used.length, days: byDay.size, won: used.filter((t) => t.R > 0).length,
    winRate: used.length ? round(used.filter((t) => t.R > 0).length / used.length, 3) : null,
    R: avg == null ? null : round(avg), totalR: round(Rs.reduce((a, b) => a + b, 0), 2),
    apart: { thin: thin.length, open: open.length, openValuedR: round(open.reduce((a, t) => a + (t.valuedR || 0), 0), 2), purged, notFilled: all.filter((t) => t.exit !== "stop" && t.exit !== "target" && t.exit !== "open").length, under1R },
  };
  if (baseline) {
    // the random entries of the same market, year, window and side (scout.js baseline): set k of every market together
    const sets = Math.min(...run.markets.filter((m) => m.sets && m.sets.done).map((m) => m.sets.done));
    const rnd = [];
    for (let k = 0; Number.isFinite(sets) && k < sets; k++) {
      let s = 0, n = 0;
      for (const m of run.markets) if (m.sets && m.sets.done > k) { s += m.sets.sums[k]; n += m.sets.counts[k]; }
      if (n) rnd.push(s / n);
    }
    const mu = mean(rnd);
    const diffs = [...new Map(used.map((t) => [dayKey(t.formed), 0])).keys()].map((d) => used.filter((t) => dayKey(t.formed) === d).reduce((a, t) => a + t.R - mu, 0));
    const sd = sdOf(diffs);
    out.random = { sets: rnd.length, R: round(mu), beat: rnd.filter((x) => avg > x).length, diff: avg == null || mu == null ? null : round(avg - mu), tDays: sd ? round((mean(diffs) / sd) * Math.sqrt(diffs.length), 2) : null };
  }
  const months = {}, years = {};
  for (const t of used) { months[monthOf(t.formed)] = (months[monthOf(t.formed)] || 0) + t.R; years[t.year] = (years[t.year] || 0) + t.R; }
  const best = Object.entries(months).sort((a, b) => b[1] - a[1])[0];
  out.months = Object.fromEntries(Object.entries(months).map(([k, v]) => [k, round(v, 2)]));
  out.years = Object.fromEntries(Object.entries(years).map(([k, v]) => [k, round(v, 2)]));
  out.bestMonth = best ? { month: best[0], R: round(best[1], 2), share: out.totalR > 0 ? round(best[1] / out.totalR, 3) : null } : null;
  out.deflatedSharpe = deflatedSharpe([...byDay.values()], tries);
  out.range = used.length ? (() => { const l = P.luck(used.map((t) => ({ day: dayKey(t.formed), R: t.R })), (xs) => mean(xs.map((x) => x.R)), { rounds: 1000, seed: bar.seed, tail: (1 - bar.unseen.range / 100) / 2 }); return l ? { low: round(l.low), high: round(l.high), of: bar.unseen.range } : null; })() : null;
  out.list = all.map((t) => ({ coin: t.coin, side: t.side, formed: t.formed, filled: t.filled, entry: t.entry, stop: t.stop, target: t.target, exit: t.exit, R: t.R, at: t.at, ...(t.thin ? { thin: true } : {}), ...(open.find((o) => o.formed === t.formed && o.coin === t.coin) ? { valuedR: open.find((o) => o.formed === t.formed && o.coin === t.coin).valuedR } : {}) }));
  return out;
}
// the bar of the Study weeks: enough, better than chance, no lucky stretch
function studyVerdict(n, bar) {
  const reasons = [];
  if (n.trades < bar.enough.trades || n.days < bar.enough.days) return { passed: false, rare: true, reasons: [`Too rare: ${n.trades} trades on ${n.days} days, the bar asks ${bar.enough.trades} on ${bar.enough.days}. No fail of the idea.`] };
  const r = n.random || {};
  if (!(r.sets > 0)) reasons.push("The random entries made no set.");
  else {
    const need = Math.ceil((bar.chance.beatIn / 100) * r.sets);
    if (r.beat < need) reasons.push(`It beat the random entries in ${r.beat} of ${r.sets} sets, the bar asks ${need}.`);
  }
  if (!(r.diff > 0)) reasons.push(`Its R a trade less the random R is ${r.diff}, the bar asks above 0.`);
  if (!(r.tDays >= bar.chance.tDays)) reasons.push(`Its t by whole days is ${r.tDays}, the bar asks ${bar.chance.tDays} or more.`);
  if (!(n.totalR > 0)) reasons.push(`Its total is ${n.totalR}R.`);
  else if (n.bestMonth && n.bestMonth.share > bar.luck.monthShareMax) reasons.push(`One month (${n.bestMonth.month}) makes ${Math.round(100 * n.bestMonth.share)} percent of the profit, the bar asks at most ${Math.round(100 * bar.luck.monthShareMax)}.`);
  const ys = Object.values(n.years), up = ys.filter((v) => v > 0).length;
  if (ys.length && !(up > ys.length / 2)) reasons.push(`${up} of ${ys.length} years are positive, the bar asks most.`);
  return { passed: !reasons.length, rare: false, reasons };
}
// the bar of unseen days (the Check weeks, the exam year): R above 0 with its range clear of 0, half the Study R at least
function unseenVerdict(n, studyR, bar, name) {
  if (!n.trades) return { passed: false, reasons: [`No trade on ${name}. Nothing to judge.`] };
  const reasons = [];
  if (!(n.R > 0)) reasons.push(`Its R a trade is ${n.R}, the bar asks above 0.`);
  if (!(n.range && n.range.low > 0)) reasons.push(`Its ${bar.unseen.range} in 100 range is ${n.range ? `${n.range.low} to ${n.range.high}` : "not known"}, the bar asks it clear of 0.`);
  if (!(n.R >= bar.unseen.studyShare * studyR)) reasons.push(`Its R a trade is ${n.R}, under ${Math.round(100 * bar.unseen.studyShare)} percent of the Study's ${studyR}.`);
  return { passed: !reasons.length, reasons };
}

// ---------------------------------------------------------------- 5, 6, 8. the Study, the Check, the exam
async function study(ctx, id) {
  const st = state(ctx, id);
  frozen(st);
  if (!passed(st.files.count)) refuse(st.files.count ? "The count did not pass: the trial ends there." : "Run the count first (trial.js count).");
  if (st.files.study) refuse("The Study backtest has run once.");
  const L = lock(st.dir); L.take("study");
  try {
    const run = await scoutPart(ctx, st, "study");
    const n = numbersOf(ctx, run, st.bar, st.trial.tries);
    const out = { at: new Date().toISOString(), part: "study", young: run.young, ...n, ...studyVerdict(n, st.bar) };
    write(st.dir, FILES.study, out);
    return out;
  } finally { L.free(); }
}
async function unseen(ctx, id, part) {
  const st = state(ctx, id);
  frozen(st);
  const name = part === "check" ? "the Check weeks" : "the exam year";
  if (part === "check" && !passed(st.files.study)) refuse(st.files.study ? "The Study backtest did not pass: the Check weeks stay closed." : "Run the Study backtest first (trial.js study).");
  if (part === "check" && st.files.check) refuse("The Check weeks are run once, never again.");
  const L = lock(st.dir); L.take(part);
  try {
    const run = await scoutPart(ctx, st, part);
    const n = numbersOf(ctx, run, st.bar, st.trial.tries, { baseline: part === "check" });
    const out = { at: new Date().toISOString(), part, young: run.young, ...n, ...unseenVerdict(n, st.files.study.R, st.bar, name) };
    write(st.dir, FILES[part], out);
    return out;
  } finally { L.free(); }
}
const check = (ctx, id) => unseen(ctx, id, "check");
async function exam(ctx, id, hisWord) {
  const st = state(ctx, id);
  frozen(st);
  if (!hisWord) refuse("The exam year opens only on his word (--his-word). Ask him: \"The idea passed. Open the exam year?\"");
  if (!passed(st.files.accounts)) refuse(st.files.accounts ? "The accounts did not pass: the exam year stays closed." : "Run the accounts first (trial.js accounts).");
  const reg = read(ctx.home, "exams.json") || {}, hash = st.trial.cardHash;
  if (st.files.exam || reg[hash]) refuse(`The exam year was opened once for this card (${(reg[hash] || {}).trial || id}). Its result is final.`);
  write(ctx.home, "exams.json", { ...reg, [hash]: { trial: id, at: new Date().toISOString() } }); // written before it runs: a second try never opens it again
  return unseen(ctx, id, "exam");
}

// ---------------------------------------------------------------- 7. the accounts: tools/trial_book.py, the book with his rules
function python() { return process.env.NEXUS_PYTHON || (process.platform === "win32" ? "python" : "python3"); }
function bookItems(list, setup) {
  return list.filter((t) => (t.exit === "stop" || t.exit === "target") && !t.thin).map((t) => ({
    // two trades of the same minute: the order of his 7 markets decides, written in the id (the book sorts by minute, then id)
    id: `${String(MARKETS.indexOf(t.coin)).padStart(2, "0")}|${t.coin}|${t.filled}|${setup}`, coin: t.coin, setup, side: t.side === "long" ? 1 : -1,
    orderAt: t.filled, entry: t.entry, stop: t.stop, target: t.target, result: { R: t.R, at: t.at },
  }));
}
function playBook(job) {
  const r = spawnSync(python(), [path.join(__dirname, "trial_book.py")], { input: JSON.stringify(job), encoding: "utf8", maxBuffer: 256 * 1024 * 1024, windowsHide: true });
  if (r.status !== 0) throw new Error(`the book ended with code ${r.status}: ${(r.stderr || "").slice(-2000)}`);
  return JSON.parse(r.stdout);
}
function accounts(ctx, id) {
  const st = state(ctx, id);
  frozen(st);
  if (!passed(st.files.check)) refuse(st.files.check ? "The Check weeks did not pass: no accounts to play." : "Run the Check weeks first (trial.js check).");
  if (st.files.accounts) refuse("The accounts have run once.");
  const L = lock(st.dir); L.take("accounts");
  try {
    const items = bookItems(st.files.check.list, id);
    const got = playBook({ trades: items, account: st.bar.account, rules: st.bar.rules, shuffles: st.bar.accounts.shuffles, seed: st.bar.seed, draw: 5 });
    const mc = got.shuffled;
    const reasons = mc.passed > mc.failed ? [] : [`${mc.passed} accounts passed and ${mc.failed} failed over ${mc.runs} orders, the bar asks more passed than failed.`];
    const out = { at: new Date().toISOString(), ...got, passed: !reasons.length, reasons };
    write(st.dir, FILES.accounts, out);
    return out;
  } finally { L.free(); }
}
function system(ctx, ids) {
  if (!ids.length) refuse("Name the trials that play together.");
  const items = [];
  let rules = null, account = null;
  for (const id of ids) {
    const st = state(ctx, id);
    frozen(st);
    if (!passed(st.files.accounts)) refuse(`The trial ${id} has not passed its accounts: it is not part of a system.`);
    items.push(...bookItems(st.files.check.list, id));
    rules = rules || st.bar.rules; account = account || st.bar.account;
  }
  const acct = accountOf(ctx);
  return playBook({ trades: items, account: { ...account, ...acct }, rules: settingsRules(ctx) || rules, shuffles: 1000, seed: 1, slots: Math.max(1, Math.min(20, acct.count || 1)), draw: 0 });
}

// ---------------------------------------------------------------- status
function stepOf(st, step) {
  if (step === "card") return { step, state: st.card ? "passed" : "not run" };
  if (step === "bar") return { step, state: st.bar ? "passed" : "not run", ...(st.bar ? { hash: st.bar.hash, frozenAt: st.bar.frozenAt } : {}) };
  if (step === "examples") {
    const ex = st.files.examples;
    if (!ex) return { step, state: "not run" };
    const n = ex.list.length, a = ex.list.filter((e) => st.answers[e.n]), no = a.filter((e) => st.answers[e.n].answer === "no").length;
    return { step, state: no ? "failed" : a.length < n ? "waiting" : "passed", dealt: n, answered: a.length, no };
  }
  const f = st.files[step];
  if (!f) return { step, state: "not run" };
  return { step, state: f.rare ? "too rare" : f.passed ? "passed" : "failed", reasons: f.reasons || [] };
}
function status(ctx, id) {
  const st = state(ctx, id);
  const steps = STEPS.map((s) => stepOf(st, s));
  const acc = st.files.accounts;
  let walls = null;
  try { frozen(st); } catch (e) { walls = st.bar ? e.message : null; }
  return {
    id, trial: st.trial, card: st.card, readBack: st.card ? R.say(st.card.setup) : "", bar: st.bar, steps, walls,
    numbers: Object.fromEntries(["count", "study", "check", "exam"].filter((s) => st.files[s]).map((s) => { const { list, ...rest } = st.files[s]; return [s, rest]; })),
    proof: acc ? acc.proof : null, accounts: acc ? acc.shuffled : null,
  };
}
function list(ctx) {
  if (!fs.existsSync(ctx.home)) return [];
  return fs.readdirSync(ctx.home).filter((d) => ID.test(d) && fs.existsSync(path.join(ctx.home, d, "trial.json"))).map((d) => {
    const st = state(ctx, d), steps = STEPS.map((s) => stepOf(st, s));
    const last = [...steps].reverse().find((s) => s.state !== "not run") || steps[0];
    return { id: d, name: st.card ? st.card.name : "", version: st.trial.version, createdAt: st.trial.createdAt, step: last.step, state: last.state };
  }).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

// ---------------------------------------------------------------- the words a step prints
function words(cmd, got) {
  const lines = [];
  const pct = (x) => (x == null ? "not known" : `${x}`);
  if (cmd === "new" || cmd === "version") lines.push(`Trial ${got.id} written. Card hash ${got.cardHash}.`, `Read back: ${got.readBack}`);
  else if (cmd === "bar") lines.push(`The bar is frozen at ${got.frozenAt}, hash ${got.hash}. His rules from ${got.rulesFrom === "settings" ? "his settings" : "the bar"}.`);
  else if (cmd === "examples") lines.push(`${got.dealt} examples dealt: ${got.kinds.clear} clear, ${got.kinds.near} near misses, ${got.kinds.hard} hard ones.`);
  else if (cmd === "answer") lines.push(`Example ${got.n}: ${got.answer}. ${got.answered} of ${got.of} answered.`);
  else if (cmd === "count") lines.push(`${got.windows} windows on ${got.marketDays} market days of the Study weeks.`, ...got.reasons, ...Object.values(got.young).map((y) => y.note));
  else if (["study", "check", "exam"].includes(cmd)) {
    lines.push(`${got.trades} trades on ${got.days} days, won ${got.won}, R a trade ${pct(got.R)}, total ${pct(got.totalR)}R.`);
    if (got.random) lines.push(`Random entries: R a trade ${pct(got.random.R)}, beaten in ${got.random.beat} of ${got.random.sets} sets, difference ${pct(got.random.diff)}, t by days ${pct(got.random.tDays)}.`);
    if (got.range) lines.push(`The ${got.range.of} in 100 range of R a trade: ${got.range.low} to ${got.range.high}.`);
    if (got.deflatedSharpe) lines.push(`Deflated Sharpe ${got.deflatedSharpe.value} for ${got.deflatedSharpe.tries} ${got.deflatedSharpe.tries === 1 ? "try" : "tries"}. Printed, it decides nothing.`);
    lines.push(`Counted apart: ${got.apart.thin} thin, ${got.apart.open} still open (valued ${got.apart.openValuedR}R at their last close), ${got.apart.purged} purged, ${got.apart.under1R} with a target under 1R.`);
    lines.push(got.rare ? "Too rare." : got.passed ? "Passed." : "Failed.", ...got.reasons);
  } else if (cmd === "accounts" || cmd === "system") {
    const m = got.shuffled;
    lines.push(`In the real order: ${got.real.passed} passed, ${got.real.failed} failed, ${got.real.unfinished} still running at the end, ${got.real.payouts} payouts.`);
    lines.push(`Over ${m.runs} orders: ${m.passed} passed, ${m.failed} failed, ${m.unfinished} still running at the end, ${m.payouts} payouts. Days to pass, 10th to 90th: ${m.daysToPass ? `${m.daysToPass.p10} to ${m.daysToPass.p90}` : "none passed"}. Worst drawdown ${m.worstPct} percent.`);
    if (got.proof) lines.push(proofWords(got.proof));
    if (cmd === "accounts") lines.push(got.passed ? "Passed." : "Failed.", ...got.reasons);
  } else if (cmd === "status") {
    lines.push(`Trial ${got.id}, version ${got.trial.version}, ${got.trial.tries} ${got.trial.tries === 1 ? "try" : "tries"}.`);
    for (const s of got.steps) lines.push(`${s.step}: ${s.state}${s.reasons && s.reasons.length ? `. ${s.reasons.join(" ")}` : ""}`);
    if (got.walls) lines.push(`Refused from here: ${got.walls}`);
    if (got.proof) lines.push(proofWords(got.proof));
  } else if (cmd === "list") for (const t of got) lines.push(`${t.id}: version ${t.version}, ${t.step} ${t.state}`);
  return lines.join("\n");
}
function proofWords(p) {
  const r = p.refused || {};
  return `His rules held: ${p.dayStops} day stops hit, refused ${r.hours || 0} outside his hours, ${r.open || 0} while a trade was open, ${r.maxDay || 0} past his trades a day, ${r.maxSide || 0} past his trades a side, ${r.dayStop || 0} by his day stop. Drawn by seed: ${p.drawn.map((t) => `${t.coin} ${new Date(t.orderAt).toISOString().slice(0, 16)}`).join(", ") || "none"}.`;
}

// ---------------------------------------------------------------- the command line
async function main(argv, opts = {}) {
  const ctx = context(opts), json = argv.includes("--json"), a = argv.filter((x) => x !== "--json");
  const [cmd, ...rest] = a;
  const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { refuse(`${f} cannot be read as JSON: ${e.message}`); } };
  let got;
  switch (cmd) {
    case "new": got = newTrial(ctx, rest[0], readJson(rest[1])); break;
    case "bar": got = bar(ctx, rest[0], rest[1] ? readJson(rest[1]) : {}); break;
    case "examples": got = examples(ctx, rest[0]); break;
    case "answer": got = answer(ctx, rest[0], rest[1], rest[2], rest.slice(3).join(" ")); break;
    case "count": got = count(ctx, rest[0]); break;
    case "study": got = await study(ctx, rest[0]); break;
    case "check": got = await check(ctx, rest[0]); break;
    case "accounts": got = accounts(ctx, rest[0]); break;
    case "exam": got = await exam(ctx, rest[0], rest.includes("--his-word")); break;
    case "status": got = status(ctx, rest[0]); break;
    case "list": got = list(ctx); break;
    case "version": got = version(ctx, rest[0], rest[1], readJson(rest[2]), rest.slice(3).join(" ")); break;
    case "system": got = system(ctx, rest); break;
    default: refuse(`trial.js ${cmd || ""}: the steps are new, bar, examples, answer, count, study, check, accounts, exam, status, list, version and system.`);
  }
  if (got && got.list && cmd !== "list") { const { list: _l, ...rest2 } = got; got = rest2; }
  return json ? JSON.stringify(got, null, 1) : words(cmd, got);
}

if (require.main === module) {
  main(process.argv.slice(2)).then((out) => { process.stdout.write(out + "\n"); }, (e) => {
    if (e instanceof Refused) { process.stderr.write(`Refused: ${e.message}\n`); process.exit(2); }
    process.stderr.write(`Failed: ${e && e.stack ? e.stack : e}\n`); process.exit(1);
  });
}
module.exports = { main, context, newTrial, version, bar, examples, watchedDates, WANT, answer, count, study, check, accounts, exam, status, list, system, state, numbersOf, studyVerdict, unseenVerdict, deflatedSharpe, cardRuleProblems, bookItems, playBook, sha, cardBody, Refused, MARKETS, STEPS, BAR, MAX_VERSION };
