// The cut test on the common data (09_concepts/02_common/SPEC.md, section 4). For one set and one coin it draws 20 touches
// (seeded 20261026) among the touches with a deciding 5m close, and for each rebuilds the events (events.js build), the touch
// row (touches.js build) and the reading row (reading.js build) from candles cut at the signal's close plus one minute: the
// 1m candles from the cut on removed, every higher timeframe candle that opens at or after the cut removed, the candle still
// forming at the cut rebuilt from the minutes before the cut (what a live feed holds then), the master table rows that close
// after the cut not read, the exchange's silences kept up to the cut (cutMinutes). Every value known by the cut is compared with the stored outputs (events-<coin>.jsonl,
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
//   lturn    the liquidity turn rows whose take is the drawn touch (lturn-<coin>.f32, rules.md 2026-10-31 22:00 point 4): each
//            row with a CHoCH rebuilt with lturn.js's own functions from the candles and the events cut at its CHoCH close
//            plus one minute, every fact and bias and the signal side of each first trade's block compared, the whole block
//            only when it was decided by then (lturnKnown: a fill through the stop, why 14 of playOne, is decided at the fill).
//            The rows of the part LTX (lturnx-<coin>.f32, the 1m and 4H CHoCH, rules.md 2026-11-01 15:40 point 1) the same
//            way when that table is built, the 4H candles cut like the others and the 1m holes read from the silences known
//            by the cut (lturnMinutesAt). The parts LTA, LTAX, LTH and LTHX (lturna, lturnax, lturnh, lturnhx, task 3.8) the same
//            way when built, their chart levels (lturn_levels.js) rebuilt from the cut 1H, 4H and Daily candles too
//   six      the six columns of each level and timeframe on its own (reading-extra-<coin>.f32, reading.js EXTRA_COLS, rules.md
//            2026-11-04 01:01 point 1), every one read at the touch minute, when that table is built
//   chart    the touches of the 26 other chart levels (rules.md 2026-11-04 00:20 and 01:01 point 4), when eventsc-<coin>.jsonl
//            and touchesc-<coin>.f32 are built: 20 of their touches with a deciding 5m close drawn the same way, each cut at
//            its own signal's close plus one minute, its chart events (chart_touches.js build on the cut candles, every event
//            known before the cut), its touch row (touchesc, the touch row's rule), its reading row (reading-touchesc-<coin>,
//            the reading's rule) and its six columns (reading-extra-touchesc-<coin>), each table when built (chartAt)
// A table not built yet is skipped with a line saying so.
// Beside each cut rebuild a control rebuild of the same rows from the uncut candles separates a cut difference from a
// difference of the rebuild itself (the touches and readings are rebuilt on the touches of the 25 days before the cut, which
// holds everything a row reads: the reading's typical stop reads 20 Nexus days back).
// The probe (a planted leak, to show the comparison sees a cut): with --probe the candles are cut 4 minutes before the
// signal's close while the values compared stay those known at the close plus one minute, so the deciding close itself is
// missing from the rebuild and must be counted. It writes cut-probe-<coin>.json and never the test's own file.
// Run:
//   node --max-old-space-size=8192 cockpit/research/autopsy/09_concepts/02_common/cut.js <set> <coin> [n] [--probe] [--fresh]
// Writes %LOCALAPPDATA%/nexus-trading-indicator/research/concepts/<set>/cut-<coin>.json: the touches drawn, the values compared and
// the values differing per part, every difference with its column, the full value, the cut value and the control value.
// Beside it cut-<coin>.checkpoint.json, written after each touch: a stopped run started again with the same arguments goes
// on from it, --fresh sets it aside and starts over (openCheckpoint below).
// The history is opened read only (events.js loadCandles through tools/find-setups.js, touches.js and reading.js
// loadContext). The test is tests/concepts-cut.test.js.
"use strict";
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const E = require("./events.js");
const X = require("./touches.js");
const R = require("./reading.js");
const LT = require("./lturn.js");
const CT = require("./chart_touches.js");
const SIL = require("../../../../engine/silences.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, H4 = 4 * HOUR, DAY = 24 * HOUR, WEEK = 7 * DAY;
const SEED = 20261026, N_DRAW = 20, BACK = 25 * DAY, MAX_LISTED = 60;
const NEW_PARTS = ["LTA", "LTAX", "LTH", "LTHX"]; // the liquidity turn's parts of task 3.8, each checked when its table is built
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
// the 1m candles of the touches as a feed holds them at cut (m1 already cut), with the exchange's silences known by then
// (touches.js blindOf): a silence over before the cut kept, one still running at the cut cut there and kept only while it is
// one by then (engine/silences.js cutAt: 15 minutes of BTC, or 3 of BTC and ETH both), a later one gone
function cutMinutes(m1, silences, cut) {
  const c = X.minutesOf(m1);
  c.silences = SIL.cutAt(silences, cut);
  return c;
}
// the touches.js context at cut, from the full context xc, the uncut 1m candles m1 (oldest first) and the levels of the cut
// events: the minutes before the cut with their silences, the candles as the history holds them (touches.js prepare cuts the
// bad prints of the cut minutes itself, s2.2b), the 1H, 4H and Daily candles of the gaps the 5m chart draws, the master rows
// closed by the cut. The tick is the coin's, the exchange's price step a trader knows from the start, never estimated again
// from the minutes before the cut (touches.js tickOf reads the set's first month, which a cut in that month holds only in part)
function touchContextAt(xc, m1, levels, cut) {
  return { coin: xc.coin, set: xc.set, from: xc.from, to: xc.to, c: cutMinutes(m1.slice(0, at(m1, cut)), xc.c.silences, cut),
    b5: cutBars(xc.b5raw || xc.b5 || [], M5, m1, cut), b15: cutBars(xc.b15raw || xc.b15 || [], M15, m1, cut),
    b1h: cutBars(xc.b1h || [], HOUR, m1, cut), b4h: cutBars(xc.b4h || [], H4, m1, cut), b1d: cutBars(xc.b1d || [], DAY, m1, cut),
    tab5: cutTable(xc.tab5, M5, cut), tab1h: cutTable(xc.tab1h, HOUR, cut), levels, windows: xc.windows, tick: xc.tick };
}
// a master table { n, time(r), get(r, name) } holding only the rows whose candle closed by the cut
function cutTable(tab, ms, cut) {
  if (!tab) return tab;
  const k = X.lastRow(tab, ms, cut) + 1;
  return { n: k, time: tab.time, get: (r, name) => (r < k ? tab.get(r, name) : NaN) };
}

// ---- the events
// the identity of an event across two builds (tests/concepts-events.test.js keyOf)
// the identity of a chart touch event (chart_touches.js): one take makes up to four events, one per relation
const chartKeyOf = (e) => `touchc|${e.level}|${e.rel}|${e.w}|${e.kz}`;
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
// extra, diffs } counted in values (a missing or an extra event counts each of its values). key: an event's identity (keyOf
// when left out, chartKeyOf for the chart touch events)
function compareEvents(full, cutEvents, cut, key = keyOf) {
  const res = { events: 0, compared: 0, differ: 0, missing: 0, extra: 0, diffs: [] };
  const seen = new Map();
  const keyed = (list) => { const m = new Map(); for (const e of list) { let k = key(e); const n = (seen.get(k) || 0); seen.set(k, n + 1); if (n) k += `#${n}`; m.set(k, e); } seen.clear(); return m; };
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

// ---- the liquidity turn rows (rules.md 2026-10-31 22:00 point 4)
const LT_TF_MS = { "5m": M5, "15m": M15, "1h": HOUR, "4h": H4, "1d": DAY };
const LT_PRE = new Set([6, 9, 19]), LT_SIGNAL = ["limT", "sig", "g4T", "g5T", "g6aT", "g6bT", "stopT"];
// the columns of a stored lturn row known at its CHoCH close plus one minute (cutMin, minutes since EPOCH): every fact and every
// bias, and of each first trade's block the signal side (the limit, the signal, the targets G4 to G6, the stop), the whole block
// when it was decided at the signal: why 6, 9 or 19, and why 14 when the limit itself is on the wrong side of the stop
// (lturn.js playBlock). A why 14 of touches.js playOne is decided at the fill (a fill through the stop): a limit's fill minute
// is not stored, so its block is known only by its signal side, and a market's (E4) is known when its fill, the first traded
// minute at or after the signal (firstMin, from the full minutes), is inside the cut (the rule of touchKnown). The second trade
// is played only after the first lost, never known by the cut
function lturnKnown(g, cutMin = Infinity, firstMin = (m) => m) {
  const cols = LT.FACTS.concat(LT.BIAS), side = g("side");
  for (const b of LT.BLOCKS) {
    if (b.t !== "T1") continue;
    const k = `${b.key}_`, why = g(k + "why"), limT = g(k + "limT");
    const at14 = why === 14 && (b.en === "E4" ? firstMin(g(k + "sig")) < cutMin : side * (limT - g(k + "stopT")) <= 0);
    for (const f of LT_PRE.has(why) || at14 ? LT.BF : LT_SIGNAL) cols.push(k + f);
  }
  return cols;
}
// the 1m minutes of the lturn context at cut: cutMinutes, and beside the silences known by the cut the stretches of BTC and
// ETH both silent known by then (engine/silences.js bothSilent, cut at the cut), so the 1m CHoCH's holes (lturn.js
// minuteBars) read inside a long BTC silence what the full build reads there by each minute's close
function lturnMinutesAt(m1, silences, cut) {
  const c = cutMinutes(m1, silences, cut), both = [];
  for (const [p, q] of (silences && silences.bothSilent) || []) if (p < cut) both.push([p, Math.min(q, cut - MIN)]);
  Object.defineProperty(c.silences, "bothSilent", { value: both, enumerable: false });
  return c;
}
// the lturn.js context at cut, prepared. src: { coin, set, from, to (ms), m1 (the uncut 1m candles, oldest first), silences,
// b5, b15, b4h (the history's 5m, 15m and 4H candles), tabs (lturn.js slim master tables by timeframe), tick, tfs (the CHoCH
// timeframes of the rows, lturn.js CHOCH_TFS or LTX_TFS), base (the rows' base part, LT when left out, LTA or LTH with b1h and
// b1d, the 1H and Daily candles their chart levels read) }, events: the events rebuilt from the cut candles. The horizon (lturn.js prepare: the last minute held plus one) is the cut itself: a feed knows
// the clock reached the cut even when the minutes before it held no trade (ALGO's thin minutes), and a CHoCH candle closed by
// the cut is known then. A candle still forming at the cut closes after it and stays out
function lturnContextAt(src, events, cut) {
  const tabs = {};
  for (const [tf, tab] of Object.entries(src.tabs || {})) tabs[tf] = cutTable(tab, LT_TF_MS[tf], cut);
  const cb = (bars, ms) => (bars ? cutBars(bars, ms, src.m1, cut) : null);
  const ctx = LT.prepare(LT.contextOf({ coin: src.coin, set: src.set, from: src.from, to: src.to, c: lturnMinutesAt(src.m1.slice(0, at(src.m1, cut)), src.silences, cut),
    b5: cutBars(src.b5 || [], M5, src.m1, cut), b15: cutBars(src.b15 || [], M15, src.m1, cut), b4h: cb(src.b4h, H4), b1h: cb(src.b1h, HOUR), b1d: cb(src.b1d, DAY), tabs, events, tick: src.tick, tfs: src.tfs, base: src.base }));
  ctx.horizon = cut;
  return ctx;
}
// the row of a prepared lturn context for the stored row g (its window, day, level name, take, play and CHoCH timeframe),
// built with rowOf (lturn.js rowOf): null when the context has no such take. The takes are those of the context's base part
// (LT, LTA or LTH, lturn.js specsFor)
function lturnRowOf(ctx, g, rowOf = LT.rowOf) {
  const name = LT.ALL_LEVELS[g("levelName") - 1], any = name === "AnyH" || name === "AnyL", take = EPOCH + g("tTake") * MIN;
  const sp = LT.specsFor(ctx).specs.find((s) => s.W.w === g("w") && (Date.parse(s.W.day + "T00:00:00Z") - EPOCH) / DAY === g("day") && (s.anyName || s.lv.name) === name && (any || s.take === take));
  if (!sp) return null;
  const out = new Float32Array(LT.NC);
  rowOf(ctx, sp, LT.TF_OF_MIN[g("chochTf")], g("play") === 1 ? "turn" : "twin", out, 0, { rowWhy: {}, t1Why: {} });
  return out;
}
// the cut test of the lturn rows of one take. o: { src (lturnContextAt), rows (the stored rows, Float32Array each), control (the
// lturn context of the uncut candles and the stored events, prepared), eventsAt(cut) (the events rebuilt from the candles cut
// there), rowOf (lturn.js rowOf, a test plants a leak through it), probe (the candles cut 4 minutes before the CHoCH close),
// firstMin(m) (the first traded minute at or after minute m, from the full minutes: lturnKnown) }.
// Each row with a CHoCH is rebuilt from the candles cut at its CHoCH close plus one minute, a row without one is counted
// apart. Returns { rows, noChoch, missing, compared, differ, controlDiffer, diffs }
function lturnCheck(o) {
  const rowOf = o.rowOf || LT.rowOf, res = { rows: 0, noChoch: 0, missing: 0, compared: 0, differ: 0, controlDiffer: 0, diffs: [] }, byCut = new Map();
  for (const full of o.rows) {
    const g = (name) => full[LT.CI[name]];
    if (g("rowWhy") !== 0) { res.noChoch++; continue; }
    const cut = EPOCH + g("tChoch") * MIN + (o.probe ? -4 * MIN : MIN);
    if (!byCut.has(cut)) byCut.set(cut, []);
    byCut.get(cut).push(full);
  }
  for (const [cut, rows] of byCut) {
    const ctx = lturnContextAt(o.src, o.eventsAt(cut), cut);
    for (const full of rows) {
      const g = (name) => full[LT.CI[name]], cutRow = lturnRowOf(ctx, g, rowOf), ctlRow = o.control ? lturnRowOf(o.control, g, rowOf) : null;
      const r = compareRow(lturnKnown(g, g("tChoch") + 1, o.firstMin), LT.CI, full, cutRow, ctlRow);
      res.rows++; if (!cutRow) res.missing++;
      res.compared += r.compared; res.differ += r.differ; res.controlDiffer += r.controlDiffer;
      const label = `${LT.ALL_LEVELS[g("levelName") - 1]} w${g("w")} ${g("chochTf")}m ${g("play") === 1 ? "turn" : "twin"}`;
      for (const d of r.diffs) if (res.diffs.length < MAX_LISTED) res.diffs.push(Object.assign({ row: label }, d));
    }
  }
  return res;
}
// the stored lturn rows whose take is one of the wanted touches: wants maps a take minute to [{ key, price, side }], the rows
// are read from the file in blocks. Returns a Map key -> [Float32Array rows]
function lturnRowsFor(file, wants) {
  const out = new Map(), nc = LT.NC, per = 4096, fd = fs.openSync(file, "r"), buf = Buffer.alloc(per * nc * 4);
  const kTake = LT.CI.tTake, kPrice = LT.CI.levelPrice, kSide = LT.CI.levelSide;
  try {
    for (let pos = 0; ; pos += per * nc * 4) {
      const got = fs.readSync(fd, buf, 0, buf.length, pos), n = Math.floor(got / (nc * 4));
      if (!n) break;
      const rows = new Float32Array(buf.buffer, buf.byteOffset, n * nc);
      for (let r = 0; r < n; r++) {
        const list = wants.get(rows[r * nc + kTake]);
        if (!list) continue;
        for (const w of list) {
          if (rows[r * nc + kSide] !== w.side || rows[r * nc + kPrice] !== Math.fround(w.price)) continue;
          if (!out.has(w.key)) out.set(w.key, []);
          out.get(w.key).push(rows.slice(r * nc, (r + 1) * nc));
        }
      }
      if (n < per) break;
    }
  } finally { fs.closeSync(fd); }
  return out;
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
// a chart touch event as reading.js chartOf reads it: no level of the events (no box, no age)
const chartReadingTouch = (e) => ({ level: null, name: e.name, levelKind: "chart", side: e.side, price: e.price, w: e.w, day: e.day, tTouch: e.tTouch });
// the reading.js context at cut: the touch events of the cut rebuild (sub) with their touch table tt, the levels and the 5m
// gaps of the cut events (L, listsOf), the candles of rc cut there (m1 the uncut 1m candles), the master rows closed by the cut
function readingContextAt(rc, m1, L, sub, tt, cut) {
  return { coin: rc.coin, set: rc.set, from: rc.from, to: rc.to, touches: sub.map(readingTouch), levels: L.rlevels, fvg5: L.fvg5, tt,
    b5: cutBars(rc.b5, M5, m1, cut), b15: cutBars(rc.b15, M15, m1, cut), b1h: cutBars(rc.b1h || [], HOUR, m1, cut), b4h: cutBars(rc.b4h, H4, m1, cut), b1d: cutBars(rc.b1d, DAY, m1, cut), b1w: cutBars(rc.b1w, WEEK, m1, cut),
    windows: rc.windows, tab5: cutTable(rc.tab5, M5, cut), tab15: cutTable(rc.tab15, M15, cut), tab1d: cutTable(rc.tab1d, DAY, cut) };
}

// ---- the touches of the 26 other chart levels (rules.md 2026-11-04 00:20 and 01:01 point 4)
// One chart touch e cut at its own signal's close plus one minute (4 minutes before it with probe). s: { from, to (ms), cE (the
// uncut candles, events.js loadCandles), xc (the touches.js context of the full candles, prepared), rc (the reading.js context
// of the full candles), touches (the stored events' touch events, in their order), chart (the stored chart touch events, in
// their order), firstMin(m) (the first traded minute at or after minute m, from the full minutes) }. full: { t (the stored
// touchesc row), r (its reading-touchesc row, null when that table is not built), x (its six columns, null when not built) }.
// o: { probe, rowOf (touches.js rowOf for the chart row, a test plants a leak through it) }.
// The chart events are rebuilt on the cut candles (chart_touches.js build) and compared with the stored ones known before the
// cut. The chart row is played in the touches.js context at the cut, the levels those of the events rebuilt there, and read
// by reading.js in the context of the events' touches of the 25 days before the cut (reading.js build's chart option), its
// typical stop from their rows. The control reads the same from the uncut candles and the stored events.
// Returns { cut, cutKnown, cutEvents, cutEventsAfterCut, found, events, touchRow, readingRow (null), extraRow (null) }
function chartAt(s, e, full, o = {}) {
  const rowOf = o.rowOf || X.rowOf, fullT = full.t, sig = EPOCH + fullT[X.CI.tSignal5] * MIN;
  if (!Number.isFinite(sig)) throw new Error(`chart touch ${e.level} ${e.rel} has no 5m signal`);
  const cutKnown = sig + MIN, cut = o.probe ? sig - 4 * MIN : cutKnown, cutMin = (cutKnown - EPOCH) / MIN;
  const cc = { m1: s.cE.m1.slice(0, at(s.cE.m1, cut)) };
  for (const [tf, ms] of Object.entries(E.TFS)) cc[tf] = cutBars(s.cE[tf], ms, s.cE.m1, cut);
  const ev = E.build(cc, { from: s.from, to: s.to, now: cut }).events;
  const evc = CT.build(cc, { from: s.from, to: s.to, now: cut }).events;
  // the chart events known before the cut
  let k = 0, z = s.chart.length;
  while (k < z) { const m = (k + z) >> 1; if (s.chart[m].knownAt < cutKnown) k = m + 1; else z = m; }
  const evRes = compareEvents(s.chart.slice(0, k), evc, cutKnown, chartKeyOf);
  const afterCut = evc.filter((x) => x.knownAt >= cut).length;
  // the touch rows at the cut: the events' touches of the 25 days before (the reading's context) and the chart touch itself
  const L = listsOf(ev), sub = L.touches.filter((x) => x.tTouch >= e.tTouch - BACK);
  const xcCut = touchContextAt(s.xc, s.cE.m1, L.levels, cut), tCut = X.build(xcCut, sub);
  const ce = evc.find((x) => chartKeyOf(x) === chartKeyOf(e));
  let rowT = null;
  if (ce) { rowT = new Float32Array(X.NC); rowOf(xcCut, ce, rowT, 0); }
  // the control: the same rows from the uncut candles and the stored events
  const subFull = s.touches.filter((x) => x.tTouch >= e.tTouch - BACK && x.knownAt < cutKnown), tCtl = new Float32Array(subFull.length * X.NC);
  for (let q = 0; q < subFull.length; q++) X.rowOf(s.xc, subFull[q], tCtl, q * X.NC);
  const ctlT = new Float32Array(X.NC);
  rowOf(s.xc, e, ctlT, 0);
  const g = (name) => fullT[X.CI[name]];
  const tRes = compareRow(touchKnown(g, cutMin, s.firstMin), X.CI, fullT, rowT, ctlT);
  // the reading row and its six columns
  let rRes = null, xRes = null;
  if (full.r || full.x) {
    const NE = R.EXTRA_COLS.length, extra = !!full.x;
    const rCut = rowT ? R.build(readingContextAt(s.rc, s.cE.m1, L, sub, X.tableOf(tCut.rows, tCut.n, X.COLS), cut), { extra, chart: { touches: [chartReadingTouch(ce)], tt: X.tableOf(rowT, 1, X.COLS) } }) : null;
    const rCtl = R.build(Object.assign({}, s.rc, { touches: subFull.map(readingTouch), tt: X.tableOf(tCtl, subFull.length, X.COLS) }), { extra, chart: { touches: [chartReadingTouch(e)], tt: X.tableOf(ctlT, 1, X.COLS) } });
    if (full.r) rRes = compareRow(readingKnown(g, cutMin), R.CI, full.r, rCut ? rCut.rows : null, rCtl.rows);
    if (full.x) xRes = compareRow(R.EXTRA_COLS, XCI, full.x, rCut ? rCut.extra.slice(0, NE) : null, rCtl.extra.slice(0, NE));
  }
  return { cut, cutKnown, cutEvents: evc.length, cutEventsAfterCut: afterCut, found: !!ce, events: evRes, touchRow: tRes, readingRow: rRes, extraRow: xRes };
}
// the column index of the six columns' table
const XCI = Object.fromEntries(R.EXTRA_COLS.map((c, i) => [c, i]));

// the indices of the touches with a deciding 5m close as their touch row reads it (touches.js rowOf): a touch before a
// killzone reads the killzone's close (kzClose5), every other touch its own window's (close5)
const eligibleOf = (touches) => touches.flatMap((e, i) => ((e.rel === "before" ? e.kzClose5 : e.close5) ? [i] : []));

// ---- the checkpoint (rules.md 2026-11-05 20:21 part B point 3): cut-<coin>.checkpoint.json (cut-probe-<coin>.checkpoint.json
// with probe) beside the JSON result, rewritten after each touch through a temporary file and a rename. It holds the run it
// belongs to (run: the set, the coin, the probe, the seed, the number drawn, the touches drawn, the size of every table file
// and a fingerprint of the code) and every touch result so far (touches, chartTouches). A run that finds the checkpoint of
// the same run skips the touches it holds. A checkpoint of another run, or any checkpoint with fresh, is renamed aside
// (never deleted) and the run starts over
const CODE_DIRS = [__dirname, path.join(__dirname, "..", "..", "..", "..", "engine")];
// a fingerprint of the code a run reads: the sha1 of the scripts of this folder and of cockpit/engine
function codeFingerprint(dirs = CODE_DIRS) {
  const h = require("crypto").createHash("sha1");
  for (const d of dirs) for (const f of fs.readdirSync(d).filter((x) => x.endsWith(".js")).sort()) h.update(f).update(fs.readFileSync(path.join(d, f)));
  return h.digest("hex");
}
// the table files of a set and coin with their sizes, null for a table not built
function tableSizes(dir, coin) {
  const names = [`events-${coin}.jsonl`, `touches-${coin}.f32`, `reading-${coin}.f32`, `reading-extra-${coin}.f32`, `lturn-${coin}.f32`, `lturnx-${coin}.f32`,
    ...NEW_PARTS.map((p) => `${LT.PARTS[p].prefix}-${coin}.f32`), `eventsc-${coin}.jsonl`, `touchesc-${coin}.f32`, `reading-touchesc-${coin}.f32`, `reading-extra-touchesc-${coin}.f32`];
  const out = {};
  for (const n of names) { try { out[n] = fs.statSync(path.join(dir, n)).size; } catch (err) { out[n] = null; } }
  return out;
}
// open the checkpoint file for the run: { file, run, touches, chartTouches (Maps index -> result), resumed }
function openCheckpoint(file, run, fresh = false, log = console.log) {
  const cp = { file, run, touches: new Map(), chartTouches: new Map(), resumed: false };
  if (!fs.existsSync(file)) return cp;
  let old = null;
  try { old = JSON.parse(fs.readFileSync(file, "utf8")); } catch (err) { old = null; }
  const differ = !old || !old.run ? ["unreadable"] : Object.keys(Object.assign({}, run, old.run)).filter((k) => JSON.stringify(run[k]) !== JSON.stringify(old.run[k]));
  if (!fresh && !differ.length) {
    for (const r of old.touches || []) cp.touches.set(r.index, r);
    for (const r of old.chartTouches || []) cp.chartTouches.set(r.index, r);
    cp.resumed = true;
    log(`${run.set} ${run.coin}: ${cp.touches.size} touches and ${cp.chartTouches.size} chart touches resumed from ${path.basename(file)}`);
    return cp;
  }
  const aside = file.replace(/\.json$/, `.old-${new Date().toISOString().replace(/[:.]/g, "")}.json`);
  fs.renameSync(file, aside);
  log(fresh ? `${run.set} ${run.coin}: --fresh, the checkpoint set aside as ${path.basename(aside)}, starting over`
    : `${run.set} ${run.coin}: the checkpoint is for another run (${differ.join(", ")} differ), set aside as ${path.basename(aside)}, starting over`);
  return cp;
}
// write the checkpoint: a temporary file, then a rename over the old one
function saveCheckpoint(cp) {
  const tmp = cp.file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify({ run: cp.run, saved: new Date().toISOString(), touches: [...cp.touches.values()], chartTouches: [...cp.chartTouches.values()] }));
  fs.renameSync(tmp, cp.file);
}

// ---- one coin
// the inputs of one set and coin: the stored events, the candles of the history (read only), the touches.js and reading.js
// contexts
function loadCoin(set, coin) {
  const from = Date.parse(E.SETS[set][0] + "T00:00:00Z"), to = Date.parse(E.SETS[set][1] + "T00:00:00Z");
  const fullEvents = readEvents(set, coin);
  const { DatabaseSync } = require("node:sqlite");
  const T = require("../../../../tools/find-setups.js");
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  let cE;
  try { cE = E.loadCandles(db, coin, from, to); } finally { db.close(); }
  const { ctx: xc, touches } = X.loadContext(set, coin);
  const rc = R.loadContext(set, coin);
  return { set, coin, from, to, dir: path.join(E.OUT_ROOT, set), fullEvents, cE, xc, rc, touches, history: T.HISTORY };
}
function runCoin(set, coin, nDraw = N_DRAW, probe = false, o = {}) {
  const t0 = Date.now();
  return runLoaded(loadCoin(set, coin), Object.assign({ nDraw, probe, t0 }, o));
}
// the cut test of loaded inputs src (loadCoin: { set, coin, from, to (ms), dir (the tables and the output), fullEvents, cE, xc,
// rc, touches, history (the history file, for the fingerprint, left out in a test) }). o: { nDraw, probe, fresh (ignore a
// checkpoint), t0 (the start, for the load time), stopAfter (a test stops the run after this many touches computed) }
function runLoaded(src, o = {}) {
  const nDraw = o.nDraw == null ? N_DRAW : o.nDraw, probe = !!o.probe, t0 = o.t0 || Date.now();
  const { set, coin, from, to, dir, fullEvents, cE, xc, rc, touches } = src;
  const tFile = path.join(dir, `touches-${coin}.f32`), rFile = path.join(dir, `reading-${coin}.f32`), known = fullEvents.map((e) => e.knownAt);
  const nT = touches.length, tRows = fs.statSync(tFile).size / (X.NC * 4), rRows = fs.statSync(rFile).size / (R.NC * 4);
  if (tRows !== nT || rRows !== nT) throw new Error(`row counts differ: ${nT} touches, ${tRows} touch rows, ${rRows} reading rows`);
  const sig5 = (i) => readRow(tFile, X.NC, i)[X.CI.tSignal5];
  const eligible = eligibleOf(touches);
  const picks = draw(eligible, nDraw, SEED).sort((a, b) => a - b);
  const cp = openCheckpoint(path.join(dir, probe ? `cut-probe-${coin}.checkpoint.json` : `cut-${coin}.checkpoint.json`),
    { set, coin, probe, seed: SEED, n: nDraw, sample: picks, tables: tableSizes(dir, coin), code: codeFingerprint() }, !!o.fresh);
  let computed = 0;
  // after each touch computed: the checkpoint written, and a test's stop
  const done = () => { saveCheckpoint(cp); if (o.stopAfter != null && ++computed >= o.stopAfter) throw new Error(`stopped after ${computed} touches`); };
  // the liquidity turn: the stored rows whose take is a drawn touch, the lturn context of the uncut candles (the control)
  // and the same for the part LTX (lturnx-<coin>, the 1m and 4H CHoCH, rules.md 2026-11-01 15:40 point 1) when it is built
  const lFile = path.join(dir, `lturn-${coin}.f32`), xFile = path.join(dir, `lturnx-${coin}.f32`);
  let lRows = new Map(), lSrc = null, lCtl = null, xRows = new Map(), xSrc = null, xCtl = null;
  const parts = {}, partFile = (part) => path.join(dir, `${LT.PARTS[part].prefix}-${coin}.f32`);
  if (fs.existsSync(lFile) || fs.existsSync(xFile) || NEW_PARTS.some((p) => fs.existsSync(partFile(p)))) {
    const wants = new Map();
    for (const i of picks) { const e = touches[i], m = Math.fround((e.tTouch - EPOCH) / MIN); if (!wants.has(m)) wants.set(m, []); wants.get(m).push({ key: i, price: e.price, side: e.side }); }
    const Lb = require("../../../edge/lib/edge-lib.js"), tabs = {};
    for (const tf of Object.keys(LT.TAB_COLS)) { try { tabs[tf] = LT.slim(Lb.read(coin, tf, X.V2), LT.TAB_COLS[tf]); } catch (err) { tabs[tf] = null; } }
    if (fs.existsSync(lFile)) {
      lRows = lturnRowsFor(lFile, wants);
      lSrc = { coin, set, from, to, m1: cE.m1, silences: xc.c.silences, b5: xc.b5, b15: xc.b15, tabs, tick: xc.tick };
      lCtl = LT.prepare(LT.contextOf({ coin, set, from, to, c: xc.c, b5: xc.b5, b15: xc.b15, tabs, events: fullEvents, tick: xc.tick }));
    }
    if (fs.existsSync(xFile)) {
      xRows = lturnRowsFor(xFile, wants);
      xSrc = { coin, set, from, to, m1: cE.m1, silences: xc.c.silences, b5: xc.b5, b15: xc.b15, b4h: xc.b4h, tabs, tick: xc.tick, tfs: LT.LTX_TFS };
      xCtl = LT.prepare(LT.contextOf({ coin, set, from, to, c: xc.c, b5: xc.b5, b15: xc.b15, b4h: xc.b4h, tabs, events: fullEvents, tick: xc.tick, tfs: LT.LTX_TFS }));
    }
    // the parts of task 3.8 (LTA, LTAX, LTH, LTHX), each when its table is built: the rows whose take is a drawn touch (the
    // killzone and daily levels these parts read), with the 1H and Daily candles their chart levels read
    for (const part of NEW_PARTS) {
      const file = partFile(part);
      if (!fs.existsSync(file)) continue;
      const base = LT.BASE_OF[part], tfs = LT.PARTS[part].tfs;
      const src = { coin, set, from, to, m1: cE.m1, silences: xc.c.silences, b5: xc.b5, b15: xc.b15, b4h: xc.b4h, b1h: xc.b1h, b1d: xc.b1d, tabs, tick: xc.tick, tfs, base };
      parts[part] = { rows: lturnRowsFor(file, wants), src, control: LT.prepare(LT.contextOf(Object.assign({}, src, { c: xc.c, events: fullEvents }))) };
    }
  }
  X.prepare(xc);
  // the six columns of each level and timeframe (rules.md 2026-11-04 01:01 point 1), when that table is built
  const NE = R.EXTRA_COLS.length, sixFile = path.join(dir, `reading-extra-${coin}.f32`), hasSix = fs.existsSync(sixFile);
  if (hasSix && fs.statSync(sixFile).size / (NE * 4) !== nT) throw new Error(`row counts differ: ${nT} touches, ${fs.statSync(sixFile).size / (NE * 4)} rows of the six columns`);
  if (!hasSix) console.log(`${set} ${coin}: no reading-extra-${coin}.f32, the six columns skipped`);
  const loaded = Date.now(), out = [];
  for (const i of picks) {
    if (cp.touches.has(i)) { out.push(cp.touches.get(i)); continue; }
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
    const tCut = X.build(touchContextAt(xc, cE.m1, L.levels, cut), sub);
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
    const rCut = R.build(readingContextAt(Object.assign({}, rc, { coin, set, from, to }), cE.m1, L, sub, X.tableOf(tCut.rows, tCut.n, X.COLS), cut), { extra: hasSix });
    const rCtl = R.build(Object.assign({}, rc, { touches: subFull.map(readingTouch), tt: X.tableOf(tCtl, subFull.length, X.COLS) }), { extra: hasSix });
    const rowR = j >= 0 ? rCut.rows.slice(j * R.NC, (j + 1) * R.NC) : null, ctlR = rCtl.rows.slice(jc * R.NC, (jc + 1) * R.NC);
    const rRes = compareRow(readingKnown(g, cutMin), R.CI, fullR, rowR, ctlR);
    // the six columns of each level and timeframe, all read at the touch minute
    const sixRes = hasSix ? compareRow(R.EXTRA_COLS, XCI, readRow(sixFile, NE, i), j >= 0 ? rCut.extra.slice(j * NE, (j + 1) * NE) : null, rCtl.extra.slice(jc * NE, (jc + 1) * NE)) : null;
    // the liquidity turn rows of this take, each cut at its own CHoCH close plus one minute
    const eventsAt = (cl) => { const cl1 = { m1: cE.m1.slice(0, at(cE.m1, cl)) }; for (const [tf, ms] of Object.entries(E.TFS)) cl1[tf] = cutBars(cE[tf], ms, cE.m1, cl); return E.build(cl1, { from, to, now: cl }).events; };
    const lRes = lSrc ? lturnCheck({ src: lSrc, rows: lRows.get(i) || [], control: lCtl, eventsAt, probe, firstMin }) : null;
    const xRes = xSrc ? lturnCheck({ src: xSrc, rows: xRows.get(i) || [], control: xCtl, eventsAt, probe, firstMin }) : null;
    const pRes = {};
    for (const [part, p] of Object.entries(parts)) pRes[part] = lturnCheck({ src: p.src, rows: p.rows.get(i) || [], control: p.control, eventsAt, probe, firstMin });
    const iso = (t) => new Date(t).toISOString().slice(0, 16) + "Z";
    out.push({ index: i, level: e.level, name: e.name, w: e.w, rel: e.rel, day: e.day, touch: iso(e.tTouch), signal: iso(sig), cut: iso(cut), cutEvents: ev.length, cutEventsAfterCut: afterCut,
      touchesRebuilt: sub.length, targetFound: j >= 0, events: evRes, touchRow: tRes, readingRow: rRes, sixRow: sixRes, lturnRows: lRes, lturnxRows: xRes, partRows: pRes, sec: +((Date.now() - t1) / 1000).toFixed(1) });
    const lText = (lRes ? `, lturn ${lRes.rows} rows ${lRes.compared}/${lRes.differ} (control ${lRes.controlDiffer})` : ", no lturn table") +
      (xRes ? `, lturnx ${xRes.rows} rows ${xRes.compared}/${xRes.differ} (control ${xRes.controlDiffer})` : "") +
      Object.entries(pRes).map(([part, r]) => `, ${part} ${r.rows} rows ${r.compared}/${r.differ} (control ${r.controlDiffer})`).join("");
    console.log(`${set} ${coin} touch ${i} ${iso(e.tTouch)}: events ${evRes.compared}/${evRes.differ}, touch row ${tRes.compared}/${tRes.differ} (control ${tRes.controlDiffer}), reading ${rRes.compared}/${rRes.differ} (control ${rRes.controlDiffer})${lText}, ${((Date.now() - t1) / 1000).toFixed(1)}s`);
    if (sixRes) console.log(`${set} ${coin} touch ${i} six columns ${sixRes.compared}/${sixRes.differ} (control ${sixRes.controlDiffer})`);
    cp.touches.set(i, out[out.length - 1]);
    done();
  }
  // the touches of the 26 other chart levels, each table when built
  const cFile = path.join(dir, `eventsc-${coin}.jsonl`), tcFile = path.join(dir, `touchesc-${coin}.f32`), rcFile = path.join(dir, `reading-touchesc-${coin}.f32`), scFile = path.join(dir, `reading-extra-touchesc-${coin}.f32`);
  const chartOut = [];
  let chartOf = 0, chartEligible = 0, hasRc = false, hasSc = false;
  if (!fs.existsSync(cFile) || !fs.existsSync(tcFile)) console.log(`${set} ${coin}: no eventsc-${coin}.jsonl or touchesc-${coin}.f32, the chart touches skipped`);
  else {
    const chart = CT.readEvents(cFile), nC = chart.length;
    hasRc = fs.existsSync(rcFile); hasSc = fs.existsSync(scFile);
    const counts = [[tcFile, X.NC], [rcFile, R.NC], [scFile, NE]].filter(([f]) => fs.existsSync(f)).map(([f, nc]) => fs.statSync(f).size / (nc * 4));
    if (counts.some((c) => c !== nC)) throw new Error(`chart row counts differ: ${nC} chart touches, rows ${counts.join(", ")}`);
    if (!hasRc) console.log(`${set} ${coin}: no reading-touchesc-${coin}.f32, the chart reading skipped`);
    if (!hasSc) console.log(`${set} ${coin}: no reading-extra-touchesc-${coin}.f32, the chart six columns skipped`);
    const eligibleC = eligibleOf(chart), picksC = draw(eligibleC, nDraw, SEED).sort((a, b) => a - b);
    chartOf = nC; chartEligible = eligibleC.length;
    const firstMinC = (m) => { const q = xc.c.idx(EPOCH + m * MIN); return q < xc.c.n ? (xc.c.time[q] - EPOCH) / MIN : Infinity; };
    const s = { from, to, cE, xc, rc: Object.assign({}, rc, { coin, set, from, to }), touches, chart, firstMin: firstMinC };
    for (const i of picksC) {
      if (cp.chartTouches.has(i)) { chartOut.push(cp.chartTouches.get(i)); continue; }
      const t1 = Date.now(), e = chart[i];
      const full = { t: readRow(tcFile, X.NC, i), r: hasRc ? readRow(rcFile, R.NC, i) : null, x: hasSc ? readRow(scFile, NE, i) : null };
      const res = chartAt(s, e, full, { probe });
      const iso = (t) => new Date(t).toISOString().slice(0, 16) + "Z", sig = res.cutKnown - MIN;
      chartOut.push(Object.assign({ index: i, level: e.level, name: e.name, rel: e.rel, w: e.w, day: e.day, touch: iso(e.tTouch), signal: iso(sig) }, res, { cut: iso(res.cut), cutKnown: iso(res.cutKnown), sec: +((Date.now() - t1) / 1000).toFixed(1) }));
      const part = (name, r, none) => (r ? `, ${name} ${r.compared}/${r.differ} (control ${r.controlDiffer})` : `, ${none}`);
      console.log(`${set} ${coin} chart touch ${i} ${e.name} ${e.rel} ${iso(e.tTouch)}: chart events ${res.events.compared}/${res.events.differ}, touch row ${res.touchRow.compared}/${res.touchRow.differ} (control ${res.touchRow.controlDiffer})` +
        `${part("reading", res.readingRow, "no chart reading")}${part("six columns", res.extraRow, "no chart six columns")}, ${((Date.now() - t1) / 1000).toFixed(1)}s`);
      cp.chartTouches.set(i, chartOut[chartOut.length - 1]);
      done();
    }
  }
  const sum = (f) => out.reduce((s, o) => s + f(o), 0);
  const totals = {
    touches: out.length, eligible: eligible.length, of: nT,
    events: { compared: sum((o) => o.events.compared), differ: sum((o) => o.events.differ), missing: sum((o) => o.events.missing), extra: sum((o) => o.events.extra), afterCut: sum((o) => o.cutEventsAfterCut) },
    touchRow: { compared: sum((o) => o.touchRow.compared), differ: sum((o) => o.touchRow.differ), controlDiffer: sum((o) => o.touchRow.controlDiffer) },
    readingRow: { compared: sum((o) => o.readingRow.compared), differ: sum((o) => o.readingRow.differ), controlDiffer: sum((o) => o.readingRow.controlDiffer) },
    lturnRow: lSrc ? { takes: out.filter((o) => o.lturnRows.rows + o.lturnRows.noChoch > 0).length, rows: sum((o) => o.lturnRows.rows), noChoch: sum((o) => o.lturnRows.noChoch), missing: sum((o) => o.lturnRows.missing),
      compared: sum((o) => o.lturnRows.compared), differ: sum((o) => o.lturnRows.differ), controlDiffer: sum((o) => o.lturnRows.controlDiffer) } : "no lturn table",
  };
  if (xSrc) totals.lturnxRow = { takes: out.filter((o) => o.lturnxRows.rows + o.lturnxRows.noChoch > 0).length, rows: sum((o) => o.lturnxRows.rows), noChoch: sum((o) => o.lturnxRows.noChoch), missing: sum((o) => o.lturnxRows.missing),
    compared: sum((o) => o.lturnxRows.compared), differ: sum((o) => o.lturnxRows.differ), controlDiffer: sum((o) => o.lturnxRows.controlDiffer) };
  totals.partRows = {};
  for (const part of Object.keys(parts)) {
    const g = (o) => o.partRows[part];
    totals.partRows[part] = { takes: out.filter((o) => g(o).rows + g(o).noChoch > 0).length, rows: sum((o) => g(o).rows), noChoch: sum((o) => g(o).noChoch), missing: sum((o) => g(o).missing),
      compared: sum((o) => g(o).compared), differ: sum((o) => g(o).differ), controlDiffer: sum((o) => g(o).controlDiffer) };
  }
  const lt = lSrc ? totals.lturnRow : { compared: 0, differ: 0 }, lx = totals.lturnxRow || { compared: 0, differ: 0 }, pt = Object.values(totals.partRows);
  totals.compared = totals.events.compared + totals.touchRow.compared + totals.readingRow.compared + lt.compared + lx.compared + pt.reduce((s, x) => s + x.compared, 0);
  totals.differ = totals.events.differ + totals.touchRow.differ + totals.readingRow.differ + totals.events.afterCut + lt.differ + lx.differ + pt.reduce((s, x) => s + x.differ, 0);
  // the parts added on rules.md 2026-11-04 00:20 and 01:01, counted apart so the totals above keep their meaning
  const rowSum = (list, f) => { const rs = list.map(f).filter(Boolean); return { compared: rs.reduce((a, r) => a + r.compared, 0), differ: rs.reduce((a, r) => a + r.differ, 0), controlDiffer: rs.reduce((a, r) => a + r.controlDiffer, 0) }; };
  totals.sixRow = hasSix ? rowSum(out, (o) => o.sixRow) : "no six columns table";
  totals.chart = chartOut.length || chartOf ? {
    touches: chartOut.length, eligible: chartEligible, of: chartOf, found: chartOut.filter((o) => o.found).length,
    events: { compared: chartOut.reduce((a, o) => a + o.events.compared, 0), differ: chartOut.reduce((a, o) => a + o.events.differ, 0), missing: chartOut.reduce((a, o) => a + o.events.missing, 0), extra: chartOut.reduce((a, o) => a + o.events.extra, 0), afterCut: chartOut.reduce((a, o) => a + o.cutEventsAfterCut, 0) },
    touchRow: rowSum(chartOut, (o) => o.touchRow), readingRow: hasRc ? rowSum(chartOut, (o) => o.readingRow) : "no chart reading table", sixRow: hasSc ? rowSum(chartOut, (o) => o.extraRow) : "no chart six columns table",
  } : "no chart touch table";
  const added = [totals.sixRow, totals.chart.events, totals.chart.touchRow, totals.chart.readingRow, totals.chart.sixRow].filter((x) => x && typeof x === "object");
  totals.added = { compared: added.reduce((a, x) => a + x.compared, 0), differ: added.reduce((a, x) => a + x.differ, 0) + (typeof totals.chart === "object" ? totals.chart.events.afterCut : 0) };
  let commit = null, st = null;
  try { commit = execSync("git rev-parse --short HEAD", { cwd: path.join(__dirname, "..", "..", "..", ".."), stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (err) { commit = null; }
  try { st = src.history ? fs.statSync(src.history) : null; } catch (err) { st = null; }
  const day = (t) => new Date(t).toISOString().slice(0, 10);
  const summary = { coin, set, probe, from: day(from), to: day(to), built: new Date().toISOString(), commit, seed: SEED,
    fingerprint: st ? { history: src.history, size: st.size, mtime: new Date(st.mtimeMs).toISOString(), master: X.V2 } : null,
    loadSec: +((loaded - t0) / 1000).toFixed(1), totals, touches: out, chartTouches: chartOut };
  summary.runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(dir, probe ? `cut-probe-${coin}.json` : `cut-${coin}.json`), JSON.stringify(summary, null, 1));
  console.log(`${set} ${coin}: the six columns and the chart touches, ${totals.added.compared} values compared, ${totals.added.differ} differ`);
  console.log(`${set} ${coin}: ${totals.compared} values compared, ${totals.differ} differ, ${summary.runtimeSec}s`);
  return summary;
}

function main() {
  const args = process.argv.slice(2), probe = args.includes("--probe"), fresh = args.includes("--fresh"), [set, coin, n] = args.filter((a) => !a.startsWith("--"));
  if (!E.SETS[set] || !E.COINS.includes(coin)) { console.error("usage: node cut.js <learning|validation|exam> <coin> [n] [--probe] [--fresh]"); process.exit(2); }
  runCoin(set, coin, n ? Number(n) : N_DRAW, probe, { fresh });
}

if (require.main === module) main();
module.exports = { runCoin, loadCoin, runLoaded, openCheckpoint, saveCheckpoint, tableSizes, codeFingerprint, eligibleOf, touchContextAt, cutBars, cutMinutes, cutTable, keyOf, knownBy, leaves, compareEvents, touchKnown, readingKnown, compareRow, listsOf, rng, draw, SEED,
  lturnKnown, lturnMinutesAt, lturnContextAt, lturnRowOf, lturnCheck, lturnRowsFor, chartKeyOf, chartAt, chartReadingTouch, readingContextAt };
