// The touch events of the 26 other chart levels (rules.md 2026-11-04 00:20, step (c)): EQ5m, EQ15m, EQ1h, FVG15m, FVG1h,
// FVG4h, FVG1d, LS15m, LS1h, LS4h, SR15m, SR1h and SR4h, each _above and _below, in events.js's own touch form so touches.js
// plays them unchanged (its --chart table, touchesc-<coin>). The levels are lturn_levels.js's instances, born when the chart
// first draws them, each taken at its first 1m touch through engine/level-ledger.js (the one reader of a level's state) on the
// 1m candles with the bad prints cut and the 5m candles rebuilt from them, and dead after it. A chart level belongs to no
// window, so each of the ten windows w (events.js windowsBetween, the New York clock) reads the takes of each code so:
//   within  the first take of the code inside w, its deciding 5m and 15m closes inside w (rel "within", kz w)
//   before  the last take of the code in the window just before w (the freshest), its deciding closes the first ones inside w
//           (rel "before", kz, kzDay, kzClose5 and kzClose15 are w's, as events.js reads a level's W0)
//   after   the first take of the code in the window just after w (rel "after", kz and fromKz w)
//   any     every take of the code, its deciding closes in the window that holds it (rel "any", kz null)
// The window of an event (w, key, day) is always the one that holds the take, as in events.js. Only a take whose minute is
// inside the set's range counts (from <= tTouch < the horizon). One take can so make up to four events, each a row of its own.
// Run:
//   node cockpit/research/autopsy/09_concepts/02_common/chart_touches.js <set> <coin>
// Writes %LOCALAPPDATA%/nexus-trading-indicator/research/concepts/<set>/eventsc-<coin>.jsonl (one touch event a line, sorted by
// knownAt) and eventsc-<coin>.json (the counts, the runtime, the data fingerprint). The Kraken history is read in read only
// mode through events.js loadCandles. Then touches.js <set> <coin> --chart and ideas.js <set> <coin> --part=touchesc.
"use strict";
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const E = require("./events.js");
const CL = require("./clean.js");
const LV = require("./lturn_levels.js");

const MIN = 60000, M5 = 5 * MIN, DAY = 24 * 60 * MIN;
// the 26 codes in lturn_levels.js's order (the catalogue's OTHER: FVG, SR, LS, EQ), the swing points and P1HH and P1HL left
// out (they stay LTA's and LTH's)
const CODES = LV.CODES.filter((x) => /^(FVG|SR|LS|EQ)/.test(x));
const RELS = ["within", "before", "after", "any"];
const REL_ORDER = Object.fromEntries(RELS.map((r, i) => [r, i]));

// the touch events of the chart levels of one coin. c: { m1, "5m", "15m", "1h", "4h", "1d" } oldest first, as events.js build
// takes them. opts: from and to (ms UTC, a take with from <= tTouch < to counts), now (the data horizon, as events.js: a candle
// counts as closed when its close is at or before now), levels (the instances, lturn_levels.js instancesOf's form, made here
// from the candles when left out), codes (the codes read, the 26 when left out). Returns { events, counts }
function build(c, opts) {
  const from = opts.from, to = opts.to, now = opts.now == null ? Infinity : opts.now, horizon = Math.min(to, now);
  const inRange = (k) => k >= from && k < horizon;
  const codes = opts.codes || CODES, m1 = c.m1 || [];
  const counts = { levels: 0, taken: 0, touches: { n: 0, byRel: { within: 0, before: 0, after: 0, any: 0 }, byName: {} } };
  if (!m1.length) return { events: [], counts };
  const closed = E.closedBy(c, now);
  let levels = opts.levels;
  if (!levels) {
    // the ledger reads the minutes with the bad prints cut and the 5m candles rebuilt from them (events.js, rules.md "A bad print")
    const { minutes: m1c, cuts } = CL.clean(m1, E.BAD_PRINT);
    const minutes = (a, z) => m1c.slice(E.at(m1c, a), E.at(m1c, z));
    const b5 = CL.rebar(c["5m"] || [], M5, m1c, cuts);
    const bars = { "5m": closed["5m"], "15m": closed["15m"], "1h": closed["1h"], "4h": closed["4h"], "1d": closed["1d"] };
    levels = LV.instancesOf({ bars, b5, minutes, since: from - 2 * DAY, horizon, codes: new Set(codes) });
  }
  levels = levels.filter((lv) => codes.includes(lv.name));
  counts.levels = levels.length;

  // the windows, the clock's, from the first minute to two days past the last or the set's end
  const wins = E.windowsBetween(m1[0].time, Math.max(m1[m1.length - 1].time + MIN, to) + 2 * DAY);
  const winAt = (t) => { let lo = 0, hi = wins.length; while (lo < hi) { const m = (lo + hi) >> 1; if (wins[m].open <= t) lo = m + 1; else hi = m; } return lo > 0 && t < wins[lo - 1].close ? lo - 1 : -1; };
  // the takes of each code by the window that holds them, oldest first
  const byCode = new Map();
  for (const lv of levels) {
    if (lv.touch == null || lv.touch >= horizon) continue;
    const i = winAt(lv.touch);
    if (i < 0) continue;
    counts.taken++;
    if (!byCode.has(lv.name)) byCode.set(lv.name, new Map());
    const m = byCode.get(lv.name);
    if (!m.has(i)) m.set(i, []);
    m.get(i).push(lv);
  }

  const decide = (tf, tAfter, win) => E.decideClose(closed, tf, tAfter, win);
  const ev = [];
  // one event of a take: win the window holding it, ref the window it is read for (null at any hour)
  const add = (lv, win, rel, ref) => {
    const t = lv.touch;
    if (!inRange(t)) return;
    const c5 = decide("5m", t, win), c15 = decide("15m", t, win);
    const e = { kind: "touch", level: lv.id, levelKind: lv.levelKind, name: lv.name, price: lv.price, side: lv.side, w: win.w, key: win.key, day: win.day, rel, kz: ref ? ref.w : null, kzDay: ref ? ref.day : null, fromKz: rel === "after" ? ref.w : null, t, tTouch: t, knownAt: t, minIntoWindow: (t - win.open) / MIN, close5: c5, beyond5: c5 ? E.beyond(c5.price, lv.price, lv.side) : null, close15: c15, beyond15: c15 ? E.beyond(c15.price, lv.price, lv.side) : null };
    if (rel === "before") {
      const k5 = decide("5m", ref.open, ref), k15 = decide("15m", ref.open, ref);
      Object.assign(e, { kzClose5: k5, kzBeyond5: k5 ? E.beyond(k5.price, lv.price, lv.side) : null, kzClose15: k15, kzBeyond15: k15 ? E.beyond(k15.price, lv.price, lv.side) : null });
    }
    ev.push(e);
    const o = counts.touches, b = o.byName[lv.name] || (o.byName[lv.name] = { n: 0, within: 0, before: 0, after: 0, any: 0 });
    o.n++; o.byRel[rel]++; b.n++; b[rel]++;
  };
  for (const [, m] of byCode) {
    for (const [i, list] of m) {
      list.sort((a, b) => a.touch - b.touch || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      const win = wins[i], firstTake = list[0], lastTake = list[list.length - 1];
      add(firstTake, win, "within", win);
      if (i + 1 < wins.length) add(lastTake, win, "before", wins[i + 1]);
      if (i > 0) add(firstTake, win, "after", wins[i - 1]);
      for (const lv of list) add(lv, win, "any", null);
    }
  }
  const codeAt = Object.fromEntries(CODES.map((x, i) => [x, i]));
  ev.sort((a, b) => a.knownAt - b.knownAt || (codeAt[a.name] ?? 99) - (codeAt[b.name] ?? 99) || REL_ORDER[a.rel] - REL_ORDER[b.rel] || (a.level < b.level ? -1 : a.level > b.level ? 1 : 0));
  return { events: ev, counts };
}

// the chart touch events of a file: the lines of kind touch
function readEvents(file) {
  const out = [], text = fs.readFileSync(file, "utf8");
  for (let a = 0; a < text.length;) {
    let z = text.indexOf("\n", a);
    if (z < 0) z = text.length;
    if (text.startsWith('{"kind":"touch"', a)) out.push(JSON.parse(text.slice(a, z)));
    a = z + 1;
  }
  return out;
}
const fileOf = (set, coin, dir = path.join(E.OUT_ROOT, set)) => path.join(dir, `eventsc-${coin}.jsonl`);

function main() {
  const [set, coin] = process.argv.slice(2);
  if (!E.SETS[set] || !E.COINS.includes(coin)) { console.error(`usage: node chart_touches.js <${Object.keys(E.SETS).join("|")}> <coin>`); process.exit(2); }
  const t0 = Date.now(), from = Date.parse(E.SETS[set][0] + "T00:00:00Z"), to = Date.parse(E.SETS[set][1] + "T00:00:00Z");
  const { DatabaseSync } = require("node:sqlite");
  const T = require("../../../../tools/find-setups.js");
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  let c;
  try { c = E.loadCandles(db, coin, from, to); } finally { db.close(); }
  const loaded = Date.now();
  const { events, counts } = build(c, { from, to });
  const dir = path.join(E.OUT_ROOT, set);
  fs.mkdirSync(dir, { recursive: true });
  const fd = fs.openSync(fileOf(set, coin, dir), "w");
  for (let i = 0; i < events.length; i += 5000) fs.writeSync(fd, events.slice(i, i + 5000).map((e) => JSON.stringify(e)).join("\n") + "\n");
  fs.closeSync(fd);
  let commit = null, st = null;
  try { commit = execSync("git rev-parse --short HEAD", { cwd: path.join(__dirname, "..", "..", "..", ".."), stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { commit = null; }
  try { st = fs.statSync(T.HISTORY); } catch (e) { st = null; }
  const summary = Object.assign({ coin, set, from: E.SETS[set][0], to: E.SETS[set][1], built: new Date().toISOString(), commit, seed: "none, deterministic", fingerprint: st ? { history: T.HISTORY, size: st.size, mtime: new Date(st.mtimeMs).toISOString() } : null, codes: CODES, minutes: c.m1.length, events: events.length, loadSec: +((loaded - t0) / 1000).toFixed(1), runtimeSec: +((Date.now() - t0) / 1000).toFixed(1) }, counts);
  fs.writeFileSync(path.join(dir, `eventsc-${coin}.json`), JSON.stringify(summary, null, 1));
  console.log(`${set} ${coin}: ${events.length} chart touch events of ${counts.taken} takes, ${summary.runtimeSec}s`);
}

if (require.main === module) main();
module.exports = { build, readEvents, fileOf, CODES, RELS };
