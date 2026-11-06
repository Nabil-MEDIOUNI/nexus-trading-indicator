// The events table of the killzone research (09_concepts/02_common/SPEC.md, section 1). For one set and one coin it writes
// every event the later stages read, each stamped with t (the minute it happened) and knownAt (the minute it became known),
// and nothing in an event reads a candle after knownAt:
//   window  the ten windows of every Nexus trading day on the New York clock (engine/market.js gives the offset, the real US
//           calendar): an open event at the open, a close event with the high, the low and the close price at the close
//   level   the five killzone boxes' highs and lows (engine/killzone-setups.js sessionBoxes, born at the box's end) and the
//           previous UTC day's (dayLevels), the previous 4H candle's and the previous week's high and low (born at the close)
//   touch   the first 1m touch of a level (engine/level-ledger.js, the one reader of a level's state), the window it fell in,
//           its time against the level's killzone (before, within, after) and the deciding 5m and 15m closes. The ledger reads
//           the 1m candles with the bad prints cut (clean.js, rules.md "A bad print", 10 percent) and the 5m candles rebuilt from
//           them (clean.js rebar), the levels, the windows and the structure read the history as it is
//   expiry  a previous 4H, Daily or Weekly level lives from its birth to the end of its own candle, birth plus 4 hours, a day
//           or a week (rules.md, 2026-10-27 03:15, rule 1), a killzone level to the close of the last window that reads it
//   never   a level that stood untouched through a window that reads it, known at the window's close
//   bos, choch  the internal structure (pivots of 1) and the swing structure (pivots of 10) breaks on 5m, 15m, 1h, 4h, 1d
//   fvg     an FVG born or ended (engine/fvg.js, the trader's definition) on the same timeframes
// Run:
//   node cockpit/research/autopsy/09_concepts/02_common/events.js <set> <coin>      set: learning, validation or exam
// Writes %LOCALAPPDATA%/nexus-trading-indicator/research/concepts/<set>/events-<coin>.jsonl (one event a line, sorted by knownAt) and
// events-<coin>.json (the counts, the runtime, the data fingerprint). The Kraken history is read in read only mode through
// tools/find-setups.js load. The test (tests/concepts-events.test.js) feeds hand made 1m candles through aggregate() and
// build(), the same code, cut at an event's knownAt plus one minute.
"use strict";
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execSync } = require("child_process");
const M = require("../../../../engine/market.js");
const K = require("../../../../engine/killzone-setups.js");
const LEDGER = require("../../../../engine/level-ledger.js");
const FVG = require("../../../../engine/fvg.js");
const CL = require("./clean.js");

const BAD_PRINT = 0.1; // rules.md, the decisions taken by delegation, "A bad print"
const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR, WEEK = 7 * DAY;
// rules.md 2026-10-31 15:30: the learning years are built as two sets, discovery and confirmation, so the search can never read
// a confirmation row by mistake. learning (both halves) stays for the tests and is never built by the run.
const SETS = { learning: ["2022-04-25", "2026-04-25"], discovery: ["2022-04-25", "2024-04-25"], confirmation: ["2024-04-25", "2026-04-25"], validation: ["2020-07-01", "2022-04-25"], exam: ["2019-01-01", "2020-07-01"] };
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"];
const OUT_ROOT = require("../../../../tools/data-home.js").dataHome("research", "concepts");
// the ten windows on the New York wall clock, minutes from midnight (SPEC, the windows)
const WINDOWS = [
  { code: 1, key: "Asia", from: 1200, to: 1440, kz: true },
  { code: 2, key: "Gap", from: 0, to: 120 },
  { code: 3, key: "London", from: 120, to: 300, kz: true },
  { code: 4, key: "AfterLondon", from: 300, to: 570 },
  { code: 5, key: "NYAM", from: 570, to: 660, kz: true },
  { code: 6, key: "BeforeLunch", from: 660, to: 720 },
  { code: 7, key: "Lunch", from: 720, to: 780, kz: true },
  { code: 8, key: "BeforePM", from: 780, to: 810 },
  { code: 9, key: "NYPM", from: 810, to: 960, kz: true },
  { code: 10, key: "AfterPM", from: 960, to: 1200 },
];
// a killzone box (sessionBoxes' key), the name of its levels and the windows that read them (SPEC, the levels each window
// reads): the windows of the same Nexus day after the box, and for New York PM the next day's Asia too
const BOX = {
  Asia: { name: "Asia", code: 1, readers: [2, 3, 4, 5, 6, 7, 8, 9, 10] },
  London: { name: "London", code: 3, readers: [4, 5, 6, 7, 8, 9, 10] },
  NYAM: { name: "NYAM", code: 5, readers: [6, 7, 8, 9, 10] },
  NYLunch: { name: "Lunch", code: 7, readers: [8, 9, 10] },
  NYPM: { name: "NYPM", code: 9, readers: [10, "next 1"] },
};
const TFS = { "5m": M5, "15m": M15, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY, "1w": WEEK };
const STRUCT_TFS = ["5m", "15m", "1h", "4h", "1d"];
const RANK = { level: 0, window: 1, touch: 2, never: 3, bos: 4, choch: 4, fvg: 5 };

const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const nextDay = (day) => isoDay(Date.parse(day + "T00:00:00Z") + DAY);
// the index of the first candle at or after t
function at(bars, t) { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; }

// the first UTC instant at which the New York wall clock reads minute m of the UTC date dayMs. A minute the spring change skips
// (02:00 to 02:59 New York) is reached when the clock jumps, 07:00 UTC, as the chart's London starts at 03:00 that Sunday.
function utcOf(dayMs, m) {
  for (const off of [4, 5]) { const t = dayMs + m * MIN + off * HOUR; if (M.nyOffsetHours(t) === off) return t; }
  return dayMs + 7 * HOUR;
}

// the ten windows of every Nexus trading day touching [t0, t1), oldest first. The day is the UTC date of the New York
// midnight its Asia runs into, the open and the close are on the wall clock (the Gap holds three hours on the autumn change
// Sunday and the Gap and London two hours each on the spring one).
function windowsBetween(t0, t1) {
  const out = [];
  for (let d = t0 - (t0 % DAY) - 2 * DAY; d < t1 + 2 * DAY; d += DAY) {
    for (const W of WINDOWS) {
      const open = W.code === 1 ? utcOf(d - DAY, W.from) : utcOf(d, W.from), close = W.code === 1 ? utcOf(d, 0) : utcOf(d, W.to);
      if (close <= open || close <= t0 || open >= t1) continue;
      out.push({ w: W.code, key: W.key, kz: !!W.kz, day: isoDay(d), open, close });
    }
  }
  return out;
}

// the candles of a timeframe from 1m candles, UTC boundaries, the week from Monday 00:00 UTC (what the history's agg table
// holds, built here for the test and for a cut rebuild). The last candle may still be forming.
function aggregate(m1, tfMs) {
  const out = [];
  let cur = null;
  for (const b of m1) {
    const t0 = tfMs === WEEK ? b.time - ((b.time - 4 * DAY) % WEEK) : b.time - (b.time % tfMs);
    if (!cur || cur.time !== t0) { cur = { time: t0, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 }; out.push(cur); }
    else { if (b.high > cur.high) cur.high = b.high; if (b.low < cur.low) cur.low = b.low; cur.close = b.close; cur.volume += b.volume || 0; }
  }
  return out;
}

const beyond = (close, price, side) => (side === 1 ? (close > price ? 1 : 0) : close < price ? 1 : 0);

// the first close of a timeframe at or after tAfter, inside the window win, or null when the window closed first or the candle
// has not closed by the horizon. closed: the candles of each timeframe closed by the horizon (closedBy, chart_touches.js reads
// its closes so too)
function decideClose(closed, tf, tAfter, win) {
  const ms = TFS[tf], bars = closed[tf], i = at(bars, tAfter - (tAfter % ms));
  if (i >= bars.length) return null;
  const tc = bars[i].time + ms;
  return tc > win.close ? null : { t: tc, price: bars[i].close };
}
// the candles of each timeframe closed by now (every candle when now is Infinity)
function closedBy(c, now) {
  const closed = {};
  for (const [tf, ms] of Object.entries(TFS)) { const bars = c[tf] || []; closed[tf] = now === Infinity ? bars : bars.filter((b) => b.time + ms <= now); }
  return closed;
}

// the events of one coin from its candles. c: { m1, "5m", "15m", "1h", "4h", "1d", "1w" } oldest first, each timeframe from
// the same minutes. opts: from and to (ms UTC, events with from <= knownAt < to are kept), now (the data horizon: a candle
// counts as closed when its close is at or before now, every event known at or after now is dropped, default none).
function build(c, opts) {
  const from = opts.from, to = opts.to, now = opts.now == null ? Infinity : opts.now, horizon = Math.min(to, now);
  const inRange = (k) => k >= from && k < horizon;
  const m1 = c.m1 || [], b5 = c["5m"] || [];
  const closed = closedBy(c, now);
  const ev = [];
  const counts = { windows: { n: 0, empty: 0 }, levels: {}, touches: { n: 0, byRel: {}, byWindow: {}, byLevelKind: {}, byName: {} }, never: { n: 0, byWindow: {} }, structure: {}, fvg: {}, touchedAfterExpiry: 0, boxesUnmatched: 0, precheck: { touches: 0, closes5: 0, beyond5: 0 } };
  if (!m1.length) return { events: ev, counts };

  // ---- the windows and their prices (the windows are the clock's, so they run past the candles: a level's readers and its
  // expiry never depend on how far the candles reach)
  const wins = windowsBetween(Math.min(m1[0].time, b5.length ? b5[0].time : Infinity), Math.max(m1[m1.length - 1].time + MIN, to) + 8 * DAY);
  const byDay = new Map(), byOpen = new Map();
  for (const w of wins) {
    if (!byDay.has(w.day)) byDay.set(w.day, {});
    byDay.get(w.day)[w.w] = w;
    byOpen.set(`${w.w}|${w.open}`, w);
    const i0 = at(m1, w.open), i1 = at(m1, w.close);
    w.n = i1 - i0;
    if (w.n) {
      let hi = -Infinity, lo = Infinity;
      for (let i = i0; i < i1; i++) { if (m1[i].high > hi) hi = m1[i].high; if (m1[i].low < lo) lo = m1[i].low; }
      w.high = hi; w.low = lo; w.closePrice = m1[i1 - 1].close;
    } else { w.high = w.low = w.closePrice = null; }
    // the open price is known at the open: the last close at or before it (item s2.5, the first traded minute after the
    // open can come an hour later on a thin coin), null only when no minute closed before the open
    w.openPrice = i0 > 0 ? m1[i0 - 1].close : null;
    if (inRange(w.open)) ev.push({ kind: "window", event: "open", w: w.w, key: w.key, day: w.day, t: w.open, knownAt: w.open, open: w.open, close: w.close, openPrice: w.openPrice });
    if (inRange(w.close)) {
      ev.push({ kind: "window", event: "close", w: w.w, key: w.key, day: w.day, t: w.open, knownAt: w.close, open: w.open, close: w.close, openPrice: w.openPrice, closePrice: w.closePrice, high: w.high, low: w.low, n: w.n });
      counts.windows.n++;
      if (!w.n) counts.windows.empty++;
    }
  }
  const windowAt = (t) => { let lo = 0, hi = wins.length; while (lo < hi) { const m = (lo + hi) >> 1; if (wins[m].open <= t) lo = m + 1; else hi = m; } const w = wins[lo - 1]; return w && t < w.close ? w : null; };
  // the windows overlapping [a, z)
  const winCloses = wins.map((w) => ({ time: w.close }));
  const windowsIn = (a, z) => { const out = []; for (let i = at(winCloses, a + 1); i < wins.length && wins[i].open < z; i++) out.push(wins[i]); return out; };

  // ---- the levels: the killzone boxes, then the previous day, 4H and week
  const levels = [];
  const addLevel = (lv) => {
    if (!lv.readers.length) return;
    // a killzone level lives to the close of the last window that reads it, a previous 4H, Daily or Weekly level to the end of
    // its own candle (rules.md, 2026-10-27 03:15, rule 1)
    lv.expire = lv.period ? Math.min(lv.born + lv.period, lv.readers[lv.readers.length - 1].close) : lv.readers[lv.readers.length - 1].close;
    lv.W0 = lv.readers.find((r) => r.kz && r.close > lv.born && r.open < lv.expire) || null;
    lv.id = `${lv.name}|${lv.born}`;
    levels.push(lv);
  };
  for (const box of K.sessionBoxes(b5)) {
    const B = BOX[box.key], w = byOpen.get(`${B.code}|${box.start}`);
    if (!B || !w) { counts.boxesUnmatched++; continue; }
    const readers = [];
    for (const r of B.readers) { const win = typeof r === "number" ? (byDay.get(w.day) || {})[r] : (byDay.get(nextDay(w.day)) || {})[1]; if (win) readers.push(win); }
    for (const side of ["high", "low"]) addLevel({ levelKind: "kz", name: `${B.name} ${side}`, price: box[side], side: side === "high" ? 1 : -1, born: box.end, ownerDay: w.day, readers });
  }
  const dailyLevel = (hiName, loName, high, low, born, period, ownerStart) => {
    if (born >= horizon) return;
    const readers = windowsIn(born, born + period);
    for (const [name, price, side] of [[hiName, high, 1], [loName, low, -1]]) addLevel({ levelKind: "daily", name, price, side, born, ownerStart, period, readers: readers.slice() });
  };
  const days = K.dayLevels(b5);
  for (let i = 1; i < days.length; i++) dailyLevel("PDH", "PDL", days[i].high, days[i].low, days[i].day + DAY, DAY, days[i].day);
  for (let i = 1; i < closed["4h"].length; i++) { const b = closed["4h"][i]; dailyLevel("P4HH", "P4HL", b.high, b.low, b.time + 4 * HOUR, 4 * HOUR, b.time); }
  for (let i = 1; i < closed["1w"].length; i++) { const b = closed["1w"][i]; dailyLevel("PWH", "PWL", b.high, b.low, b.time + WEEK, WEEK, b.time); }

  // ---- the touches, through the one reader of a level's state
  // the ledger reads the minutes with the bad prints cut and the 5m candles rebuilt from them (rules.md, "A bad print")
  const { minutes: m1c, cuts } = CL.clean(m1, BAD_PRINT);
  counts.badPrints = cuts.filter((x) => inRange(x.time)).length;
  const minutes = (a, z) => m1c.slice(at(m1c, a), at(m1c, z));
  const L = LEDGER.ledger(CL.rebar(b5, M5, m1c, cuts), minutes);
  // the deciding close of a timeframe inside a window (decideClose)
  const decide = (tf, tAfter, win) => decideClose(closed, tf, tAfter, win);
  const bump = (o, k, f) => { if (!o[k]) o[k] = { n: 0, before: 0, within: 0, after: 0, none: 0, closes5: 0, beyond5: 0, closes15: 0, beyond15: 0 }; f(o[k]); };
  for (const lv of levels) {
    if (inRange(lv.born)) {
      ev.push(Object.assign({ kind: "level", id: lv.id, levelKind: lv.levelKind, name: lv.name, price: lv.price, side: lv.side, t: lv.born, knownAt: lv.born, born: lv.born, kz: lv.W0 ? lv.W0.w : null, expire: lv.expire }, lv.levelKind === "kz" ? { ownerDay: lv.ownerDay } : { ownerStart: lv.ownerStart }));
      counts.levels[lv.name] = (counts.levels[lv.name] || 0) + 1;
    }
    const t = L.touch(lv.price, lv.side === 1, lv.born);
    let tTouch = t != null && t < lv.expire ? t : null;
    if (t != null && t >= lv.expire && inRange(t)) counts.touchedAfterExpiry++;
    if (tTouch != null && tTouch >= horizon) tTouch = null;
    if (tTouch != null) {
      const w = lv.readers.find((r) => r.open <= tTouch && tTouch < r.close);
      if (w && inRange(tTouch)) {
        const W0 = lv.W0, rel = !W0 ? "none" : tTouch < W0.open ? "before" : tTouch < W0.close ? "within" : "after";
        const c5 = decide("5m", tTouch, w), c15 = decide("15m", tTouch, w);
        const e = { kind: "touch", level: lv.id, levelKind: lv.levelKind, name: lv.name, price: lv.price, side: lv.side, w: w.w, key: w.key, day: w.day, rel, kz: W0 ? W0.w : null, kzDay: W0 ? W0.day : null, fromKz: rel === "after" ? W0.w : null, t: tTouch, tTouch, knownAt: tTouch, minIntoWindow: (tTouch - w.open) / MIN, close5: c5, beyond5: c5 ? beyond(c5.price, lv.price, lv.side) : null, close15: c15, beyond15: c15 ? beyond(c15.price, lv.price, lv.side) : null };
        if (rel === "before") {
          const k5 = decide("5m", W0.open, W0), k15 = decide("15m", W0.open, W0);
          Object.assign(e, { kzClose5: k5, kzBeyond5: k5 ? beyond(k5.price, lv.price, lv.side) : null, kzClose15: k15, kzBeyond15: k15 ? beyond(k15.price, lv.price, lv.side) : null });
        }
        ev.push(e);
        const add = (o) => { o.n++; o[rel]++; if (c5) { o.closes5++; o.beyond5 += e.beyond5; } if (c15) { o.closes15++; o.beyond15 += e.beyond15; } };
        counts.touches.n++;
        counts.touches.byRel[rel] = (counts.touches.byRel[rel] || 0) + 1;
        bump(counts.touches.byWindow, w.w, add);
        bump(counts.touches.byLevelKind, lv.levelKind, add);
        bump(counts.touches.byName, lv.name, add);
        // the subset the pre-check of the program's section 2 counted: the killzone chain and the previous day's level, inside a killzone
        if (w.kz && (lv.levelKind === "kz" || lv.name === "PDH" || lv.name === "PDL")) {
          const p = counts.precheck, q = p[rel] || (p[rel] = { touches: 0, closes5: 0, beyond5: 0 });
          for (const o of [p, q]) { o.touches++; if (c5) { o.closes5++; o.beyond5 += e.beyond5; } }
        }
      }
    }
    for (const r of lv.readers) {
      const a = Math.max(r.open, lv.born), z = Math.min(r.close, lv.expire);
      if (z <= a || !inRange(z)) continue;
      if (t != null && t < z) continue;
      ev.push({ kind: "never", level: lv.id, levelKind: lv.levelKind, name: lv.name, w: r.w, key: r.key, day: r.day, t: a, knownAt: z });
      counts.never.n++;
      counts.never.byWindow[r.w] = (counts.never.byWindow[r.w] || 0) + 1;
    }
  }

  // ---- the structure: internal (pivots of 1) and swing (pivots of 10) breaks, counted on a closed candle
  for (const tf of STRUCT_TFS) {
    const bars = closed[tf], ms = TFS[tf];
    counts.structure[tf] = {};
    for (const [piv, structure] of [[1, "internal"], [10, "swing"]]) {
      const s = M.internalStructureSeries(bars, piv), n = { bos: 0, choch: 0 };
      for (let i = 0; i < bars.length; i++) {
        if (!s[i].event) continue;
        const knownAt = bars[i].time + ms;
        if (!inRange(knownAt)) continue;
        const kind = s[i].isChoch ? "choch" : "bos";
        ev.push({ kind, tf, structure, dir: s[i].dir, level: s[i].level, t: bars[i].time, knownAt });
        n[kind]++;
      }
      counts.structure[tf][structure] = n;
    }
  }

  // ---- the FVGs born and ended
  for (const tf of STRUCT_TFS) {
    const ms = TFS[tf], n = { born: 0, ended: 0 };
    for (const z of FVG.fvgs(closed[tf], ms)) {
      const id = `${tf}|${z.t3}|${z.dir}`;
      if (inRange(z.knownAt)) { ev.push({ kind: "fvg", event: "born", tf, dir: z.dir, lo: z.lo, hi: z.hi, id, t: z.t1, knownAt: z.knownAt }); n.born++; }
      if (z.closedThroughAt != null && inRange(z.closedThroughAt)) { ev.push({ kind: "fvg", event: "ended", tf, dir: z.dir, lo: z.lo, hi: z.hi, id, t: z.closedThroughAt - ms, knownAt: z.closedThroughAt }); n.ended++; }
    }
    counts.fvg[tf] = n;
  }

  ev.sort((a, b) => a.knownAt - b.knownAt || RANK[a.kind] - RANK[b.kind] || a.t - b.t || String(a.id || a.level || a.w).localeCompare(String(b.id || b.level || b.w)));
  return { events: ev, counts };
}

// the candles of a coin for a set, from the history (read only): the minutes from 8 days before the set (the week's levels),
// the higher timeframes further back so the structure is warm, everything to 2 days after the set
function loadCandles(db, coin, from, to) {
  const T = require("../../../../tools/find-setups.js");
  const back = { "5m": 20, "15m": 20, "1h": 40, "4h": 120, "1d": 400, "1w": 1500 }, c = {};
  for (const tf of Object.keys(TFS)) c[tf] = T.load(db, coin, tf, from - back[tf] * DAY, to + 2 * DAY);
  c.m1 = db.prepare("SELECT t, o, h, l, c, v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 8 * DAY, to + 2 * DAY)
    .map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
  return c;
}

function main() {
  const [set, coin] = process.argv.slice(2);
  if (!SETS[set] || !COINS.includes(coin)) { console.error("usage: node events.js <learning|validation|exam> <coin>"); process.exit(2); }
  const t0 = Date.now(), from = Date.parse(SETS[set][0] + "T00:00:00Z"), to = Date.parse(SETS[set][1] + "T00:00:00Z");
  const { DatabaseSync } = require("node:sqlite");
  const T = require("../../../../tools/find-setups.js");
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  let c;
  try { c = loadCandles(db, coin, from, to); } finally { db.close(); }
  const loaded = Date.now();
  const { events, counts } = build(c, { from, to });
  const dir = path.join(OUT_ROOT, set);
  fs.mkdirSync(dir, { recursive: true });
  const fd = fs.openSync(path.join(dir, `events-${coin}.jsonl`), "w");
  for (let i = 0; i < events.length; i += 5000) fs.writeSync(fd, events.slice(i, i + 5000).map((e) => JSON.stringify(e)).join("\n") + "\n");
  fs.closeSync(fd);
  const byKind = {};
  for (const e of events) { const k = e.kind === "window" || e.kind === "fvg" ? `${e.kind} ${e.event}` : e.kind; byKind[k] = (byKind[k] || 0) + 1; }
  let commit = null, st = null;
  try { commit = execSync("git rev-parse --short HEAD", { cwd: path.join(__dirname, "..", "..", "..", ".."), stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { commit = null; }
  try { st = fs.statSync(T.HISTORY); } catch (e) { st = null; }
  const summary = Object.assign({ coin, set, from: SETS[set][0], to: SETS[set][1], built: new Date().toISOString(), commit, seed: "none, deterministic", fingerprint: st ? { history: T.HISTORY, size: st.size, mtime: new Date(st.mtimeMs).toISOString() } : null, minutes: c.m1.length, candles5m: c["5m"].length, events: events.length, byKind, loadSec: +((loaded - t0) / 1000).toFixed(1), runtimeSec: +((Date.now() - t0) / 1000).toFixed(1) }, counts);
  fs.writeFileSync(path.join(dir, `events-${coin}.json`), JSON.stringify(summary, null, 1));
  console.log(`${set} ${coin}: ${events.length} events, ${counts.touches.n} touches, ${summary.runtimeSec}s`);
}

if (require.main === module) main();
module.exports = { build, aggregate, windowsBetween, decideClose, closedBy, beyond, at, utcOf, loadCandles, SETS, COINS, WINDOWS, TFS, OUT_ROOT, BAD_PRINT };
