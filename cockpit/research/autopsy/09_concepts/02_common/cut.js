// The cut test on the common data (09_concepts/02_common/SPEC.md, section 4). For one set and one coin it draws 20 touches
// (seeded 20261026) among the touches with a deciding 5m close, and for each rebuilds the events (events.js build), the touch
// row (touches.js build) and the reading row (reading.js build) from candles cut at the signal's close plus one minute: the
// 1m candles from the cut on removed, every higher timeframe candle that opens at or after the cut removed, the candle still
// forming at the cut rebuilt from the minutes before the cut (what a live feed holds then), the master table rows that close
// after the cut not read. Every value known by the cut is compared with the stored outputs (events-<coin>.jsonl,
// touches-<coin>.f32, reading-<coin>.f32): identical or not.
//   events   every event known before the cut (knownAt < cut), every field, a deciding close known only at its own close
//            (the rule of tests/concepts-events.test.js knownBy: a close after the cut is expected as null)
//   touch    the touch's facts, and of every entry whose signal is at or before the cut: the signal, the limit, the targets
//            G4 and G5, the stop of every block, the reason and the fill when the fill minute is inside the cut, the stop
//            and the 1.5R target fields when they fell inside the cut (touchKnown below). A market fill is at the first traded
//            minute at or after the signal plus the delay (a minute without a trade has no candle), so its fields are known
//            only when that minute is inside the cut, and the touch's own yours (its reference play, the first side's N1 P1 at
//            the next open) only when that play's fill is
//   reading  every column (all are read at the touch minute), the S/R channel reached by the signal only when that side's
//            signal is at or before the cut
// Beside each cut rebuild a control rebuild of the same rows from the uncut candles separates a cut difference from a
// difference of the rebuild itself (the touches and readings are rebuilt on the touches of the 25 days before the cut, which
// holds everything a row reads: the reading's typical stop reads 20 Nexus days back).
// The probe (a planted leak, to show the comparison sees a cut): with --probe the candles are cut 4 minutes before the
// signal's close while the values compared stay those known at the close plus one minute, so the deciding close itself is
// missing from the rebuild and must be counted. It writes cut-probe-<coin>.json and never the test's own file.
// Run:
//   node --max-old-space-size=8192 cockpit/research/autopsy/09_concepts/02_common/cut.js <set> <coin> [n] [--probe]
// Writes %LOCALAPPDATA%/nexus-cockpit/research/concepts/<set>/cut-<coin>.json: the touches drawn, the values compared and
// the values differing per part, every difference with its column, the full value, the cut value and the control value.
// The history is opened read only (events.js loadCandles through tools/find-setups.js, touches.js and reading.js
// loadContext). The test is tests/concepts-cut.test.js.
"use strict";
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const E = require("./events.js");
const X = require("./touches.js");
const R = require("./reading.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, H4 = 4 * HOUR, DAY = 24 * HOUR, WEEK = 7 * DAY;
const SEED = 20261026, N_DRAW = 20, BACK = 25 * DAY, MAX_LISTED = 60;
const EPOCH = X.EPOCH;

// the index of the first element at or after t
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const same = (a, b) => a === b || (Number.isNaN(a) && Number.isNaN(b)) || (a == null && b == null);

// a seeded generator (mulberry32) and a draw of k distinct elements
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function draw(list, k, seed) {
  const a = list.slice(), r = rng(seed), out = [];
  for (let i = 0; i < a.length && out.length < k; i++) { const j = i + Math.floor(r() * (a.length - i)); [a[i], a[j]] = [a[j], a[i]]; out.push(a[i]); }
  return out;
}

// ---- the cut
// the candles of a timeframe as a feed holds them at cut: the closed candles, and the candle still forming rebuilt from the
// minutes before the cut (m1 oldest first). A candle opening at or after the cut is gone.
function cutBars(bars, ms, m1, cut) {
  const k = at(bars, cut), out = bars.slice(0, k);
  if (k && out[k - 1].time + ms > cut) {
    const b = out.pop(), mins = m1.slice(at(m1, b.time), at(m1, cut));
    if (mins.length) {
      const f = { time: b.time, open: mins[0].open, high: -Infinity, low: Infinity, close: mins[mins.length - 1].close, volume: 0 };
      for (const m of mins) { if (m.high > f.high) f.high = m.high; if (m.low < f.low) f.low = m.low; f.volume += m.volume || 0; }
      out.push(f);
    }
  }
  return out;
}
// a master table { n, time(r), get(r, name) } holding only the rows whose candle closed by the cut
function cutTable(tab, ms, cut) {
  if (!tab) return tab;
  const k = X.lastRow(tab, ms, cut) + 1;
  return { n: k, time: tab.time, get: (r, name) => (r < k ? tab.get(r, name) : NaN) };
}

// ---- the events
// the identity of an event across two builds (tests/concepts-events.test.js keyOf)
const keyOf = (e) => (e.kind === "window" ? `window|${e.event}|${e.w}|${e.open}` : e.kind === "level" ? `level|${e.id}` : e.kind === "touch" ? `touch|${e.level}` : e.kind === "never" ? `never|${e.level}|${e.w}` : e.kind === "fvg" ? `fvg|${e.event}|${e.id}` : `${e.kind}|${e.tf}|${e.structure}|${e.t}`);
// the part of an event known by cut: a deciding close has its own time (tests/concepts-events.test.js knownBy)
function knownBy(e, cut) {
  const o = Object.assign({}, e);
  for (const [c, b] of [["close5", "beyond5"], ["close15", "beyond15"], ["kzClose5", "kzBeyond5"], ["kzClose15", "kzBeyond15"]]) if (o[c] && o[c].t > cut) { o[c] = null; o[b] = null; }
  return o;
}
// the values of an event as [path, value] pairs
function leaves(e, pre = "", out = []) {
  for (const [k, v] of Object.entries(e)) { if (v && typeof v === "object") leaves(v, `${pre}${k}.`, out); else out.push([pre + k, v]); }
  return out;
}
// full: the stored events known before the cut, cut: the events of the cut rebuild. Returns { compared, differ, missing,
// extra, diffs } counted in values (a missing or an extra event counts each of its values)
function compareEvents(full, cutEvents, cut) {
  const res = { events: 0, compared: 0, differ: 0, missing: 0, extra: 0, diffs: [] };
  const seen = new Map();
  const keyed = (list) => { const m = new Map(); for (const e of list) { let k = keyOf(e); const n = (seen.get(k) || 0); seen.set(k, n + 1); if (n) k += `#${n}`; m.set(k, e); } seen.clear(); return m; };
  const A = keyed(full), B = keyed(cutEvents);
  for (const [k, e0] of A) {
    const e = knownBy(e0, cut), lv = leaves(e), c = B.get(k);
    res.events++;
    if (!c) { res.missing++; res.compared += lv.length; res.differ += lv.length; if (res.diffs.length < MAX_LISTED) res.diffs.push({ event: k, field: "*", full: "present", cut: "missing" }); continue; }
    const cv = new Map(leaves(c));
    const names = new Set([...lv.map((x) => x[0]), ...cv.keys()]);
    const fv = new Map(lv);
    for (const name of names) {
      res.compared++;
      const a = fv.has(name) ? fv.get(name) : undefined, b = cv.has(name) ? cv.get(name) : undefined;
      if (!same(a, b)) { res.differ++; if (res.diffs.length < MAX_LISTED) res.diffs.push({ event: k, field: name, full: a === undefined ? "absent" : a, cut: b === undefined ? "absent" : b }); }
    }
  }
  for (const [k, c] of B) if (!A.has(k)) { const n = leaves(c).length; res.extra++; res.compared += n; res.differ += n; if (res.diffs.length < MAX_LISTED) res.diffs.push({ event: k, field: "*", full: "missing", cut: "present" }); }
  return res;
}

// ---- the touch row: the columns known by the cut, read from the full row g(name)
const TOUCH_STATIC = ["coin", "set", "day", "w", "wPlay", "rel", "fromKz", "levelKind", "levelName", "side", "levelPrice", "tick", "tTouch", "tWinOpen", "tWinClose",
  "minIntoWindow", "tSignal5", "beyond5", "firstSide", "row5", "g3T", "g6aT", "g6bT"];
const FIRST5 = new Set(["N1", "N4", "N5", "N6", "N8"]), LIMIT = new Set(["N4", "N5", "N6", "N8"]);
const PRE = new Set([3, 5, 6, 9]);
// firstMin(m): the first traded minute at or after minute m (minutes since EPOCH), from the full minutes
function touchKnown(g, cutMin, firstMin = (m) => m) {
  const cols = TOUCH_STATIC.slice(), known = (t) => !Number.isNaN(t) && t <= cutMin, knownBlocks = new Set();
  if (known(g("tSignal15"))) cols.push("tSignal15", "beyond15", "firstSide15");
  const s = g("side");
  X.SIDES.forEach((side, si) => {
    const dir = si === 0 ? s : -s;
    for (const en of X.ENTRIES) {
      let sig = g(`sig_${side}_${en}`);
      const implied = Number.isNaN(sig);
      if (implied) sig = en === "N2" ? (g("firstSide15") === si + 1 ? g("tSignal15") : NaN) : g("firstSide") === si + 1 && FIRST5.has(en) ? g("tSignal5") : NaN;
      if (!known(sig)) continue;
      cols.push(`sig_${side}_${en}`, `limT_${side}_${en}`, `g4T_${side}_${en}`, `g5T_${side}_${en}`);
      const limit = LIMIT.has(en), limT = g(`limT_${side}_${en}`);
      for (const st of X.STOPS) {
        if (side === "rev" && st === "P6") continue;
        for (const d of X.FILLS(en)) {
          const k = `${side}_${en}_${st}_f${d}_`, why = g(k + "why"), stopT = g(k + "stopT"), fill = g(k + "fill");
          const whyKnown = PRE.has(why) || (why === 13 && en === "N5" && implied) || (why === 14 && limit && dir * (limT - stopT) <= 0) ||
            (!limit && firstMin(sig + d) < cutMin && (why === 0 || why === 14)) || (limit && why === 0 && fill < cutMin);
          if (!whyKnown) { cols.push(k + "stopT"); continue; }
          knownBlocks.add(k);
          if (why !== 0) { for (const f of X.FIELDS) cols.push(k + f); continue; }
          cols.push(k + "why", k + "fill", k + "fillT", k + "stopT", k + "yours");
          if (limit) cols.push(k + "preFillFavT");
          if (known(g(k + "stopAt")) && g(k + "stopAt") < cutMin) cols.push(k + "stopAt", k + "stopFillT", k + "stopMinFavT", k + "favT");
          if (known(g(k + "g1At")) && g(k + "g1At") < cutMin) cols.push(k + "g1At", k + "advG1T");
        }
      }
    }
  });
  const fs0 = g("firstSide");
  if ((fs0 === 1 || fs0 === 2) && knownBlocks.has(`${X.SIDES[fs0 - 1]}_N1_P1_f0_`)) cols.push("yours");
  return cols;
}
// the reading row: every column, the S/R channel reached by a side's signal only when that signal is known by the cut
function readingKnown(gt, cutMin) {
  return R.COLS.filter((c) => { const m = /^srReachedSig_(cont|rev)$/.exec(c); if (!m) return true; const t = gt(`sig_${m[1]}_N1`); return !Number.isNaN(t) && t <= cutMin; });
}
// compare the named columns of two rows: { compared, differ, diffs }
function compareRow(names, ci, full, cut, ctl) {
  const res = { compared: 0, differ: 0, controlDiffer: 0, diffs: [] };
  for (const name of names) {
    const k = ci[name], a = full[k], b = cut ? cut[k] : undefined, c = ctl ? ctl[k] : undefined;
    res.compared++;
    const d = !same(a, b), dc = ctl ? !same(a, c) : false;
    if (d) res.differ++;
    if (dc) res.controlDiffer++;
    if ((d || dc) && res.diffs.length < MAX_LISTED) res.diffs.push({ col: name, full: a, cut: b === undefined ? "missing" : b, control: c === undefined ? "none" : c });
  }
  return res;
}

// ---- the stored outputs
function readEvents(set, coin) {
  const text = fs.readFileSync(path.join(E.OUT_ROOT, set, `events-${coin}.jsonl`), "utf8"), out = [];
  for (let a = 0; a < text.length;) { let z = text.indexOf("\n", a); if (z < 0) z = text.length; if (z > a) out.push(JSON.parse(text.slice(a, z))); a = z + 1; }
  return out;
}
function readRow(file, nc, i) {
  const fd = fs.openSync(file, "r"), buf = Buffer.alloc(nc * 4);
  try { fs.readSync(fd, buf, 0, nc * 4, i * nc * 4); } finally { fs.closeSync(fd); }
  return new Float32Array(buf.buffer, buf.byteOffset, nc).slice();
}
// the level and touch lists the way touches.js and reading.js loadContext read them from an events list
function listsOf(events) {
  const levels = [], rlevels = [], touches = [], fvg5 = [], touchOf = new Map();
  for (const e of events) {
    if (e.kind === "level") { levels.push({ id: e.id, name: e.name, price: e.price, side: e.side, born: e.born, expire: e.expire, touch: null }); rlevels.push({ id: e.id, price: e.price, born: e.born, expire: e.expire, touch: null }); }
    else if (e.kind === "touch") { touches.push(e); touchOf.set(e.level, e.tTouch); }
    else if (e.kind === "fvg" && e.event === "born" && e.tf === "5m") fvg5.push({ dir: e.dir, knownAt: e.knownAt });
  }
  for (const lv of levels) if (touchOf.has(lv.id)) lv.touch = touchOf.get(lv.id);
  for (const lv of rlevels) if (touchOf.has(lv.id)) lv.touch = touchOf.get(lv.id);
  return { levels, rlevels, touches, fvg5 };
}
const readingTouch = (e) => ({ level: e.level, name: e.name, levelKind: e.levelKind, side: e.side, price: e.price, w: e.w, day: e.day, tTouch: e.tTouch });

// ---- one coin
function runCoin(set, coin, nDraw = N_DRAW, probe = false) {
  const t0 = Date.now(), from = Date.parse(E.SETS[set][0] + "T00:00:00Z"), to = Date.parse(E.SETS[set][1] + "T00:00:00Z");
  const dir = path.join(E.OUT_ROOT, set), tFile = path.join(dir, `touches-${coin}.f32`), rFile = path.join(dir, `reading-${coin}.f32`);
  const fullEvents = readEvents(set, coin), known = fullEvents.map((e) => e.knownAt);
  const { DatabaseSync } = require("node:sqlite");
  const T = require("../../../../tools/find-setups.js");
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  let cE;
  try { cE = E.loadCandles(db, coin, from, to); } finally { db.close(); }
  const { ctx: xc, touches } = X.loadContext(set, coin);
  const rc = R.loadContext(set, coin);
  const nT = touches.length, tRows = fs.statSync(tFile).size / (X.NC * 4), rRows = fs.statSync(rFile).size / (R.NC * 4);
  if (tRows !== nT || rRows !== nT) throw new Error(`row counts differ: ${nT} touches, ${tRows} touch rows, ${rRows} reading rows`);
  const sig5 = (i) => readRow(tFile, X.NC, i)[X.CI.tSignal5];
  const eligible = [];
  for (let i = 0; i < nT; i++) if (touches[i].close5 || touches[i].kzClose5) eligible.push(i);
  const picks = draw(eligible, nDraw, SEED).sort((a, b) => a - b);
  X.prepare(xc);
  const loaded = Date.now(), out = [];
  for (const i of picks) {
    const t1 = Date.now(), e = touches[i], fullT = readRow(tFile, X.NC, i), fullR = readRow(rFile, R.NC, i);
    const sig = EPOCH + fullT[X.CI.tSignal5] * MIN, cutKnown = sig + MIN, cut = probe ? sig - 4 * MIN : cutKnown, cutMin = (cutKnown - EPOCH) / MIN;
    if (!Number.isFinite(sig) || sig !== EPOCH + sig5(i) * MIN) throw new Error(`touch ${i} has no 5m signal`);
    // the cut candles of each script, cut the same way
    const m1 = cE.m1.slice(0, at(cE.m1, cut));
    const cc = { m1 };
    for (const [tf, ms] of Object.entries(E.TFS)) cc[tf] = cutBars(cE[tf], ms, cE.m1, cut);
    const ev = E.build(cc, { from, to, now: cut }).events;
    // the events
    let k = 0, z = known.length;
    while (k < z) { const m = (k + z) >> 1; if (known[m] < cutKnown) k = m + 1; else z = m; }
    const evRes = compareEvents(fullEvents.slice(0, k), ev, cutKnown);
    const afterCut = ev.filter((x) => x.knownAt >= cut).length;
    // the touch rows, rebuilt on the touches of the 25 days before the cut
    const L = listsOf(ev), sub = L.touches.filter((x) => x.tTouch >= e.tTouch - BACK);
    const j = sub.findIndex((x) => x.level === e.level);
    const cm = X.minutesOf(m1);
    // the candles as the history holds them (touches.js prepare cuts the bad prints of the cut minutes itself, s2.2b), and the
    // 1H, 4H and Daily candles of the gaps the 5m chart draws
    const xcCut = { coin, set, from, to, c: cm, b5: cutBars(xc.b5raw || xc.b5, M5, cE.m1, cut), b15: cutBars(xc.b15raw || xc.b15, M15, cE.m1, cut),
      b1h: cutBars(xc.b1h || [], HOUR, cE.m1, cut), b4h: cutBars(xc.b4h || [], H4, cE.m1, cut), b1d: cutBars(xc.b1d || [], DAY, cE.m1, cut),
      tab5: cutTable(xc.tab5, M5, cut), tab1h: cutTable(xc.tab1h, HOUR, cut), levels: L.levels, windows: xc.windows, tick: X.tickOf(cm, from) };
    const tCut = X.build(xcCut, sub);
    // the control: the same rows from the uncut candles and the stored events
    let a = i; while (a > 0 && touches[a - 1].tTouch >= e.tTouch - BACK) a--;
    let b = i + 1; while (b < nT && touches[b].knownAt < cutKnown) b++;
    const subFull = touches.slice(a, b), jc = i - a, tCtl = new Float32Array(subFull.length * X.NC);
    for (let q = 0; q < subFull.length; q++) X.rowOf(xc, subFull[q], tCtl, q * X.NC);
    const rowT = j >= 0 ? tCut.rows.slice(j * X.NC, (j + 1) * X.NC) : null, ctlT = tCtl.slice(jc * X.NC, (jc + 1) * X.NC);
    const g = (name) => fullT[X.CI[name]];
    const firstMin = (m) => { const q = xc.c.idx(EPOCH + m * MIN); return q < xc.c.n ? (xc.c.time[q] - EPOCH) / MIN : Infinity; };
    const tRes = compareRow(touchKnown(g, cutMin, firstMin), X.CI, fullT, rowT, ctlT);
    // the reading rows
    const rCut = R.build({ coin, set, from, to, touches: sub.map(readingTouch), levels: L.rlevels, fvg5: L.fvg5, tt: X.tableOf(tCut.rows, tCut.n, X.COLS),
      b5: cutBars(rc.b5, M5, cE.m1, cut), b15: cutBars(rc.b15, M15, cE.m1, cut), b1h: cutBars(rc.b1h || [], HOUR, cE.m1, cut), b4h: cutBars(rc.b4h, H4, cE.m1, cut), b1d: cutBars(rc.b1d, DAY, cE.m1, cut), b1w: cutBars(rc.b1w, WEEK, cE.m1, cut),
      windows: rc.windows, tab5: cutTable(rc.tab5, M5, cut), tab15: cutTable(rc.tab15, M15, cut), tab1d: cutTable(rc.tab1d, DAY, cut) });
    const rCtl = R.build(Object.assign({}, rc, { touches: subFull.map(readingTouch), tt: X.tableOf(tCtl, subFull.length, X.COLS) }));
    const rowR = j >= 0 ? rCut.rows.slice(j * R.NC, (j + 1) * R.NC) : null, ctlR = rCtl.rows.slice(jc * R.NC, (jc + 1) * R.NC);
    const rRes = compareRow(readingKnown(g, cutMin), R.CI, fullR, rowR, ctlR);
    const iso = (t) => new Date(t).toISOString().slice(0, 16) + "Z";
    out.push({ index: i, level: e.level, name: e.name, w: e.w, rel: e.rel, day: e.day, touch: iso(e.tTouch), signal: iso(sig), cut: iso(cut), cutEvents: ev.length, cutEventsAfterCut: afterCut,
      touchesRebuilt: sub.length, targetFound: j >= 0, events: evRes, touchRow: tRes, readingRow: rRes, sec: +((Date.now() - t1) / 1000).toFixed(1) });
    console.log(`${set} ${coin} touch ${i} ${iso(e.tTouch)}: events ${evRes.compared}/${evRes.differ}, touch row ${tRes.compared}/${tRes.differ} (control ${tRes.controlDiffer}), reading ${rRes.compared}/${rRes.differ} (control ${rRes.controlDiffer}), ${((Date.now() - t1) / 1000).toFixed(1)}s`);
  }
  const sum = (f) => out.reduce((s, o) => s + f(o), 0);
  const totals = {
    touches: out.length, eligible: eligible.length, of: nT,
    events: { compared: sum((o) => o.events.compared), differ: sum((o) => o.events.differ), missing: sum((o) => o.events.missing), extra: sum((o) => o.events.extra), afterCut: sum((o) => o.cutEventsAfterCut) },
    touchRow: { compared: sum((o) => o.touchRow.compared), differ: sum((o) => o.touchRow.differ), controlDiffer: sum((o) => o.touchRow.controlDiffer) },
    readingRow: { compared: sum((o) => o.readingRow.compared), differ: sum((o) => o.readingRow.differ), controlDiffer: sum((o) => o.readingRow.controlDiffer) },
  };
  totals.compared = totals.events.compared + totals.touchRow.compared + totals.readingRow.compared;
  totals.differ = totals.events.differ + totals.touchRow.differ + totals.readingRow.differ + totals.events.afterCut;
  let commit = null, st = null;
  try { commit = execSync("git rev-parse --short HEAD", { cwd: path.join(__dirname, "..", "..", "..", ".."), stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (err) { commit = null; }
  try { st = fs.statSync(T.HISTORY); } catch (err) { st = null; }
  const summary = { coin, set, probe, from: E.SETS[set][0], to: E.SETS[set][1], built: new Date().toISOString(), commit, seed: SEED,
    fingerprint: st ? { history: T.HISTORY, size: st.size, mtime: new Date(st.mtimeMs).toISOString(), master: X.V2 } : null,
    loadSec: +((loaded - t0) / 1000).toFixed(1), totals, touches: out };
  summary.runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(dir, probe ? `cut-probe-${coin}.json` : `cut-${coin}.json`), JSON.stringify(summary, null, 1));
  console.log(`${set} ${coin}: ${totals.compared} values compared, ${totals.differ} differ, ${summary.runtimeSec}s`);
  return summary;
}

function main() {
  const args = process.argv.slice(2), probe = args.includes("--probe"), [set, coin, n] = args.filter((a) => a !== "--probe");
  if (!E.SETS[set] || !E.COINS.includes(coin)) { console.error("usage: node cut.js <learning|validation|exam> <coin> [n]"); process.exit(2); }
  runCoin(set, coin, n ? Number(n) : N_DRAW, probe);
}

if (require.main === module) main();
module.exports = { runCoin, cutBars, cutTable, keyOf, knownBy, leaves, compareEvents, touchKnown, readingKnown, compareRow, listsOf, rng, draw, SEED };
