// The Blind Trial's stress on made up markets with a known answer (the test world, tools/test-world/markets.js): the
// runner is trusted only once it finds a planted edge and finds nothing where nothing was planted.
//   null   no edge planted: the Study bar must pass in at most 5 of 100 seeds
//   edge   the marker trade planted at +0.30R (its 2R target first with the chance 1.3 in 3): it must pass in at least 80
// Each seed builds its own world under his 7 markets' names, with no drift of days (a trend of days is a real edge for or
// against an idea that reads a low being taken, so the "no edge" world needs none, as tools/test-world/stress-ideas.js), its own split (an exam of the last 60 days), and runs the
// trial's own steps as the skill runs them: new, bar, examples, an answer of yes to each, count, study.
//   node cockpit/tools/trial-stress.js <null|edge> <first seed> <last seed> <folder> [days=1461]
// One JSON line a seed in <folder>/<kind>-<first>-<last>.jsonl, and a summary line at the end. Run it detached: a seed
// takes about a minute and a half.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const W = require("./test-world/markets.js");
const H = require("./history-split.js");
const T = require("./trial.js");

const DAY = 86400000;
const EDGE_WIN = 1.3 / 3; // a 2R target first with this chance: 3p - 1 = +0.30R a trade
// the marker of the test world as a card: the Asia low taken in London, in at the close, the stop 0.3 percent under it,
// the target 2R
const TAKEN = { ref: { tf: "5m", fact: "taken", field: "at", where: { key: "Asia", side: "low" } }, within: 4 * 60000 };
const CARD = {
  name: "The marker of the test world",
  said: "Buy when the Asia low is taken in London.",
  why: "The stops under the Asia low are taken, and the move up starts from there.",
  setup: { side: "long", bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5, 6, 7] }, steps: [{ checks: [TAKEN] }], entry: { at: "close" }, stop: { ref: { fact: "price" }, pct: -0.3 }, target: { r: 2 }, cancel: [] },
};
const RULES = { oneAtATime: true, dayStopR: 1, maxDay: 5, maxSide: 3, hours: { from: "08:00", to: "22:00" } };

// one seed: its world, its split, the trial's steps to the Study's verdict
async function one(kind, seed, root, days = 1461, { paths = false } = {}) {
  const dir = fs.mkdtempSync(path.join(root, `${kind}-${seed}-`));
  try {
    const w = W.build({ size: "small", kind, seed, dir, days, markets: 7, names: T.MARKETS, strength: EDGE_WIN, trends: false });
    let first = w.from;
    while (new Date(first).getUTCDay() !== 1) first += DAY;
    const examTo = w.to - (w.to % DAY), examFrom = examTo - 60 * DAY;
    fs.writeFileSync(path.join(dir, "split.json"), JSON.stringify(H.build({ seed, from: first, examFrom, examTo, buildDay: examTo })));
    fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ riskPct: 1, account: { passPct: 10, floorPct: 6, dayLossPct: 3 } }));
    fs.writeFileSync(path.join(dir, "card.json"), JSON.stringify(CARD));
    fs.writeFileSync(path.join(dir, "bar.json"), JSON.stringify({ rules: RULES }));
    const opts = { home: path.join(dir, "trials"), history: w.file, splitFile: path.join(dir, "split.json"), settingsFile: path.join(dir, "settings.json"), pool: { floor: 0, size: 1 }, quiet: true, paths };
    const run = (...a) => T.main(a, opts);
    await run("new", "t", path.join(dir, "card.json"));
    await run("bar", "t", path.join(dir, "bar.json"));
    await run("examples", "t");
    const ctx = T.context(opts), ex = T.state(ctx, "t").files.examples.list;
    for (const e of ex) await run("answer", "t", String(e.n), "yes");
    await run("count", "t");
    const st = T.state(ctx, "t");
    if (!st.files.count.passed) return { kind, seed, passed: false, rare: true, windows: st.files.count.windows };
    await run("study", "t");
    const s = T.state(ctx, "t").files.study;
    return { kind, seed, passed: s.passed, rare: !!s.rare, trades: s.trades, days: s.days, R: s.R, randomR: s.random.R, diff: s.random.diff, tDays: s.random.tDays, beat: s.random.beat, sets: s.random.sets, planted: w.markers.filter((m) => m.planted === "win").length + "/" + w.markers.filter((m) => m.planted).length, reasons: s.reasons };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

async function main() {
  const [kind, a, b, out, days] = process.argv.slice(2);
  if (!["null", "edge"].includes(kind) || !out) throw new Error("node trial-stress.js <null|edge> <first seed> <last seed> <folder> [days]");
  fs.mkdirSync(out, { recursive: true });
  const log = path.join(out, `${kind}-${a}-${b}.jsonl`), root = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-trial-stress-"));
  const t0 = Date.now(), got = [];
  for (let seed = +a; seed <= +b; seed++) {
    const t = Date.now();
    let r;
    try { r = await one(kind, seed, root, +days || 1461); } catch (e) { r = { kind, seed, error: String(e && e.message ? e.message : e) }; }
    r.seconds = Math.round((Date.now() - t) / 1000);
    got.push(r);
    fs.appendFileSync(log, JSON.stringify(r) + "\n");
  }
  const ok = got.filter((r) => !r.error);
  fs.appendFileSync(log, JSON.stringify({ summary: true, kind, seeds: got.length, passed: ok.filter((r) => r.passed).length, rare: ok.filter((r) => r.rare).length, errors: got.length - ok.length, minutes: Math.round((Date.now() - t0) / 60000) }) + "\n");
  fs.rmSync(root, { recursive: true, force: true });
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { one, CARD, RULES, EDGE_WIN };
