// The lab's playground, its data (research/lab/PLAYGROUND.md, part 1): every clean case of the 7 markets of the London card version 2 in the facts half
// of the Study days, from runs/4-cases.jsonl (its list and its facts at the touch), with what price and the trader's tools
// did after it on the case's own day, and his trades of the menu played by the platform's strict player. Read only: the
// history is opened read only. Nothing is read of a day after the case but the minutes that end its trades, and never a
// minute of another part.
//
// Each case holds:
//   start        the 5m close where the touch is known (the alert). Early Sweep: 08:00, the London open, as the plan reads it
//   path         the 5m closes from the start to 23:59, in hundredths of the Asia range from the line, beyond the line up
//   raceLine     what came first from the line at a quarter range, on 1m candles, from the touch (the sheets' race)
//   raceStart    the same from the start, from the price then
//   normal       up to 3 ordinary minutes: a 5m close at the same place of the window, on another facts day within 14 days,
//                no Asia line taken yet, its race from its price and its path. The baseline of a reading from the start
//   level        up to 3 lines that mean nothing: the case's own line moved by 25 to 75 percent of the range, crossed the
//                same way after a like move, its race from that line and its path. The baseline of a reading from the line
//   events       the minute after the start when each of his tools first fired, to 15:30 (null: not by then)
//   plays        the menu of PLAYGROUND.md part 2, each trade's [code, R, fill, minutes, against, for]. A trade runs for up to
//                24 hours after 15:30, as Step 5 holds it. Those minutes are read only to end it. A trade still open when
//                its minutes reach a day of another part (a Check week) is dropped, never played on
//
//   node research/lab/playground.js [--coins BTC] [--setups london] [--out DIR] [--check]
//     --check   the builder's race from the line set beside 4-cases.jsonl's, for every case: the count of each must agree
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const ROOT = path.join(__dirname, "..", "..");
const { DATA_HOME, HISTORY_DB } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const PP = require(path.join(ROOT, "cockpit/engine/position-play.js"));
const FVG = require(path.join(ROOT, "cockpit/engine/fvg.js"));
const { tickOf } = require(path.join(ROOT, "cockpit/tools/scout.js"));
const { rng } = require(path.join(ROOT, "cockpit/tools/paths.js"));
const { clocksOf } = require("./clocks.js");
const O = require("./outcomes.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, DAY = 86400000;
const MARKETS = ["BTC", "ETH", "SOL", "XRP", "LTC", "DOGE", "ADA"]; // the London card version 2, the trader's word of 18 December 2026
const SETUPS = ["early", "london", "late"];
const SEED = 1215; // decided once, 15 December 2026, before the first run
const PER = 3, NEAR_DAYS = 28, LOOK = 6 * M5; // 28 days before, never after: as many days as the 14 each side of Step 4
const ORDER_IN = 3 * MIN; // the alert leaves 40 seconds after a 5m close, plus his 2 minutes: the next whole minute
const MAX_STOP = 0.03; // a stop more than 3 percent from the entry is no trade (LAB.md Step 5)
const D = 0.25; // the race's distance, a quarter of the Asia range each way (Step 4)

// the menu (PLAYGROUND.md part 2), fixed before the first run. Each is a story, an entry, a stop and a target
const MENU = {
  back: {
    entries: ["alert", "close5", "choch5", "choch15", "gap15"],
    stops: ["wick", "candle"],
    targets: ["mid", "other", "r1", "r2"],
  },
  on: {
    entries: ["alert", "retest", "brk5", "gap15"],
    stops: ["candle", "mid"],
    targets: ["r1", "r2", "level", "prevDay"],
  },
};
const PLAYS = Object.entries(MENU).flatMap(([story, m]) => m.entries.flatMap((e) => m.stops.flatMap((s) => m.targets.map((t) => `${story}.${e}.${s}.${t}`))));
const CODES = { "no trigger": 0, target: 1, stop: 2, open: 3, "not triggered": 4, "no trade": 5, cancelled: 6, unknown: 7, dropped: 8 };
const HOLD = DAY; // a trade runs to its stop or its target, for up to 24 hours after the end of the entries (LAB.md Step 5)

const r2 = (x) => Math.round(x * 100) / 100;
const hund = (x) => Math.round(x * 100);
const isoAdd = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const startOf = (box, at, c) => (box === "early" ? c.london.from : at - (at % M5) + M5);

// 1m candles into candles of `ms` from `from` (aligned), to `to`: { time, open, high, low, close }, a quiet span none
function bucket(bars, from, to, ms) {
  const out = [];
  let cur = null;
  for (const b of bars) {
    if (b.time < from || b.time >= to) continue;
    const t = from + Math.floor((b.time - from) / ms) * ms;
    if (!cur || cur.time !== t) { cur = { time: t, open: b.open, high: b.high, low: b.low, close: b.close }; out.push(cur); }
    else { cur.high = Math.max(cur.high, b.high); cur.low = Math.min(cur.low, b.low); cur.close = b.close; }
  }
  return out;
}

// the closes of every 5m step from `from` to `to`, in hundredths of the range from `ref`, turned (dir 1: up is up). A step
// with no trade keeps the close before it
function closesOf(bars, from, to, ref, range, dir) {
  const fives = bucket(bars, from, to, M5), out = [];
  let k = 0, last = null;
  for (const b of bars) { if (b.time >= from) break; last = b.close; }
  for (let t = from; t < to; t += M5) {
    while (k < fives.length && fives[k].time < t) k++;
    if (k < fives.length && fives[k].time === t) last = fives[k].close;
    out.push(last == null ? null : hund((dir * (last - ref)) / range));
  }
  return out;
}

// the race at a quarter range from a moment, on 1m candles: [first, minutes from the moment] (null minutes: neither)
function raceFrom(bars, t, side, ref, range, touch) {
  const p = O.orient(bars.filter((b) => b.time >= t), side, ref, range);
  if (!p || !p.length) return null;
  const r = O.race(p, D, D, touch);
  return [r.first, r.t == null ? null : (r.t - t) / MIN];
}

// The minute after the start each of his tools first fired, by its candle's close, to the entry's end (15:30). Pure.
//   five, fifteen   the 5m and 15m candles of the market (oldest first), with their internal structure series (engine/market.js)
//   gaps            the 15m gaps (engine/fvg.js fvgs), known at their third candle's close
//   side            "high" or "low": the side of the touch. Back is toward the inside, on is beyond
function eventsOf({ start, end, side, line, range, other, five, fifteen, gaps, minutes }) {
  const back = side === "high" ? -1 : 1, on = -back;
  const mins = (t) => (t - start) / MIN;
  const ev = {};
  const firstBar = (tf, test) => {
    for (let i = lowerBound(tf.bars, start - tf.ms); i < tf.bars.length; i++) {
      const b = tf.bars[i], close = b.time + tf.ms;
      if (close < start) continue;
      if (close > end) break;
      if (test(i, b)) return { i, b, close };
    }
    return null;
  };
  const inside = (c) => (side === "high" ? c < line : c > line);
  const c5 = firstBar(five, (i, b) => inside(b.close));
  ev.close5 = c5 ? { m: mins(c5.close), hi: c5.b.high, lo: c5.b.low } : null;
  for (const [key, tf, dir, choch] of [["choch5", five, back, true], ["choch15", fifteen, back, true], ["brk5", five, on, false]]) {
    const got = firstBar(tf, (i) => { const s = tf.internal[i]; return s && s.event && s.dir === dir && (!choch || s.isChoch); });
    ev[key] = got ? { m: mins(got.close), hi: got.b.high, lo: got.b.low, choch: !!tf.internal[got.i].isChoch } : null;
  }
  for (const [key, dir] of [["gapBack", back], ["gapOn", on]]) {
    const g = gaps.find((z) => z.dir === dir && z.knownAt >= start && z.knownAt <= end);
    ev[key] = g ? { m: mins(g.knownAt), lo: g.lo, hi: g.hi, through: g.closedThroughAt } : null;
  }
  const o = minutes.find((b) => b.time >= start && b.time < end && (side === "high" ? b.low <= other : b.high >= other));
  ev.other = o ? { m: mins(o.time) } : null;
  return ev;
}

function lowerBound(bars, t) {
  let lo = 0, hi = bars.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; }
  return lo;
}

// One trade of the menu, as an order: { side, entryTime, entry, market, stop, target | targetR, expiresAt, cancelOnTarget }
// or { none: why }. k: the case ({ side, line, range, high, low, start, nyOpen, wickTo(t), five(t), levels }).
function orderOf(key, k, ev, tick) {
  const [story, entry, stop, target] = key.split(".");
  const dir = story === "back" ? (k.side === "high" ? -1 : 1) : k.side === "high" ? 1 : -1; // the trade's side: 1 long
  let decided, limit = null, trigger = null, gapFar = null;
  if (entry === "alert") { decided = k.start; trigger = k.five(k.start); }
  else if (entry === "close5" || entry === "choch5" || entry === "choch15" || entry === "brk5") {
    const e = ev[entry];
    if (!e) return { none: "no trigger" };
    decided = k.start + e.m * MIN; trigger = { high: e.hi, low: e.lo };
  } else if (entry === "retest") { decided = k.start; limit = k.line; trigger = k.five(k.start); }
  else if (entry === "gap15") {
    const g = story === "back" ? ev.gapBack : ev.gapOn;
    if (!g) return { none: "no trigger" };
    decided = k.start + g.m * MIN;
    limit = dir === 1 ? g.hi : g.lo; // the near edge: price left the gap on the trade's side
    gapFar = dir === 1 ? g.lo : g.hi;
  }
  if (!trigger && entry !== "gap15") return { none: "no trigger" };
  const entryTime = decided + ORDER_IN;
  if (entryTime > k.nyOpen) return { none: "no trigger" }; // entries end at 15:30
  let stopAt;
  if (stop === "wick") stopAt = k.wickTo(decided) + (dir === 1 ? -tick : tick);
  else if (stop === "candle") stopAt = gapFar != null ? gapFar - dir * tick : dir === 1 ? trigger.low - tick : trigger.high + tick;
  else if (stop === "mid") stopAt = (k.high + k.low) / 2;
  const o = { side: dir, entryTime, stop: stopAt, market: limit == null };
  if (limit != null) Object.assign(o, { entry: limit, expiresAt: k.nyOpen, cancelOnTarget: true });
  if (entry === "gap15") {
    const g = story === "back" ? ev.gapBack : ev.gapOn;
    if (g.through != null) o.expiresAt = Math.min(o.expiresAt, g.through); // a close through its far edge ends the gap and its order
  }
  if (target === "r1") o.targetR = 1;
  else if (target === "r2") o.targetR = 2;
  else if (target === "mid") o.target = (k.high + k.low) / 2;
  else if (target === "other") o.target = k.side === "high" ? k.low : k.high;
  else if (target === "level" || target === "prevDay") {
    const d = target === "level" ? k.levels.nearest : k.levels.prevDay;
    if (d == null) return { none: "no trade" };
    o.target = k.line + (k.side === "high" ? 1 : -1) * d * k.range;
  }
  return o;
}

// where the order filled: { at, price } or null, as playStrict fills it (a market order at the first minute's open, a limit
// on a trade through it, or at the open beyond it)
function fillOf(bars, o) {
  for (const b of bars) {
    if (b.time < o.entryTime) continue;
    if (o.market) return { at: b.time, price: b.open, open: true };
    if (o.expiresAt != null && b.time >= o.expiresAt) return null;
    if (o.side === 1 ? b.low < o.entry : b.high > o.entry) {
      const gap = o.side === 1 ? b.open < o.entry : b.open > o.entry;
      return { at: b.time, price: gap ? b.open : o.entry, open: gap };
    }
  }
  return null;
}

// a trade of the menu played: [code, R, fill (minutes after the start), minutes in the trade, worst against, best for] (R),
// the rules of simulator_courses.excursions: the fill's minute adds no best when it filled inside it, the exit's minute none
function play(bars, o, k, tick, edge = Infinity) {
  if (o.none) return [CODES[o.none]];
  const f = fillOf(bars, o);
  if (f) {
    const risk = o.side * (f.price - o.stop);
    if (risk > 0 && risk / f.price > MAX_STOP) return [CODES["no trade"]];
  }
  const got = PP.play(bars, o, [], { strict: true, tick });
  if (got.exit === "open" && edge !== Infinity) return [CODES.dropped]; // its minutes stop at a day of another part
  const code = CODES[got.exit];
  if (got.exit !== "target" && got.exit !== "stop" && got.exit !== "open") return [code];
  if (!f) return [code]; // cannot be: playStrict filled
  const risk = o.side * (f.price - o.stop), until = got.at != null ? got.at : Infinity;
  let worst = 0, best = 0;
  for (const b of bars) {
    if (b.time < f.at || b.time > until) continue;
    const hi = o.side === 1 ? b.high : -b.low, lo = o.side === 1 ? b.low : -b.high;
    worst = Math.min(worst, (lo - o.side * f.price) / risk);
    if (!((b.time === f.at && !f.open) || (b.time === until && got.at != null))) best = Math.max(best, (hi - o.side * f.price) / risk);
  }
  if (got.exit === "stop") worst = got.R;
  if (got.exit === "target") { best = Math.max(best, got.R); worst = Math.max(worst, -1); }
  return [code, got.R == null ? null : r2(got.R), (f.at - k.start) / MIN, got.mins, r2(worst), r2(best)];
}

// the anonymous name of a case: never its market or its date
const idOf = (coin, date) => crypto.createHash("sha256").update(`${SEED}:${coin}:${date}`).digest("hex").slice(0, 10);

// The Nexus table at every 5m step of a case, as his chart's table reads it on closed candles (touch-facts.js, the engine's
// own series): for the daily, 4H, 1H, 15m and 5m, the internal structure, the swing structure and the EMA channel, turned to
// the touch (w: with it, a: against it, n: flat or none, x: no candle yet). Step i is the moment start + (i + 1) x 5m, as the
// path's. Run-length coded: "w40a150" is 40 steps with the touch, then 150 against it
const TABLE_TFS = ["1d", "4h", "1h", "15m", "5m"], TABLE_COLS = ["internal", "swing", "ema"];
const sgn = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);
function rle(vals) {
  let out = "", prev = null, n = 0;
  for (const v of vals) { if (v === prev) n++; else { if (prev != null) out += prev + n; prev = v; n = 1; } }
  return prev != null ? out + prev + n : out;
}
function tableOf(P, start, steps, dir, lastClosed) {
  const out = {};
  for (const tf of TABLE_TFS) {
    const s = P.tf[tf]; if (!s) continue;
    const cols = { internal: [], swing: [], ema: [] };
    for (let i = 0; i < steps; i++) {
      const k = lastClosed(s.bars, s.ms, start + (i + 1) * M5);
      if (k < 0) { for (const c of TABLE_COLS) cols[c].push("x"); continue; }
      const ch = (v) => { const x = sgn(v) * dir; return x === 1 ? "w" : x === -1 ? "a" : "n"; };
      cols.internal.push(ch(s.internal[k].state)); cols.swing.push(ch(s.swing[k].bias)); cols.ema.push(ch(s.ema[k].state));
    }
    out[tf] = TABLE_COLS.map((c) => rle(cols[c])).join(" ");
  }
  return out;
}

function main(argv) {
  const arg = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null);
  const coins = arg("--coins") ? arg("--coins").split(",") : MARKETS;
  const setups = arg("--setups") ? arg("--setups").split(",") : SETUPS;
  const outDir = arg("--out") || path.join(DATA_HOME, "lab", "playground");
  const check = argv.includes("--check");
  const { DatabaseSync } = require("node:sqlite");
  const SPLIT = require(path.join(ROOT, "cockpit/tools/history-split.js"));
  const F = require("./touch-facts.js");
  const { halfOf } = require("./halves.js");
  const split = SPLIT.load(), examFrom = Date.parse(split.exam.from);
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || HISTORY_DB, { readOnly: true });
  const say = (s) => process.stdout.write(`${new Date().toISOString().slice(11, 19)} ${s}\n`);
  const q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const casesFile = path.join(DATA_HOME, "lab", "runs", "4-cases.jsonl");
  const map = JSON.parse(fs.readFileSync(path.join(DATA_HOME, "lab", "sheets", "3-map.json"), "utf8"));
  const col = Object.fromEntries(map.columns.map((k, i) => [k, i]));
  const out = Object.fromEntries(setups.map((s) => [s, []]));
  const counts = { cases: 0, skipped: 0, raceSame: 0, raceDiffers: 0 };

  // the rows of 4-cases.jsonl of the 7 markets, by market
  const rows = new Map();
  for (const line of fs.readFileSync(casesFile, "utf8").split("\n")) {
    if (!line) continue;
    const r = JSON.parse(line);
    if (!coins.includes(r.coin) || !setups.includes(r.box)) continue;
    if (!rows.has(r.coin)) rows.set(r.coin, []);
    rows.get(r.coin).push(r);
  }

  for (const coin of coins) {
    const list = rows.get(coin) || [];
    if (!list.length) continue;
    const t0 = Date.now();
    const P = F.prepare(db, coin, examFrom);
    const five = P.tf["5m"], fifteen = P.tf["15m"];
    const gaps = FVG.fvgs(fifteen.bars, M15);
    // the map's mornings of the market: whether a line was taken by a moment, for the ordinary minutes
    const mine = new Map();
    for (const r of map.rows) if (r[col.coin] === coin) mine.set(r[col.date], { box: r[col.box], at: r[col.at], range: r[col.range], weekend: r[col.weekend] === 1, part: r[col.part] });
    const facts = (d) => { const y = mine.get(d); return y && y.part === "study" && halfOf(d, split) === "facts"; };
    const cache = new Map();
    const barsOf = (d) => { if (!cache.has(d)) { const c = clocksOf(d); cache.set(d, q.all(coin, c.asia.from, c.dayEnd).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }))); } return cache.get(d); };
    const fiveClose = (t) => { const i = F.lastClosed(five.bars, M5, t); return i >= 0 && five.bars[i].time + M5 === t ? five.bars[i].close : null; };
    const moveAt = (t) => { const a = fiveClose(t - LOOK), b = fiveClose(t); return a && b ? (b - a) / a : null; };
    let n = 0;
    for (const r of list.sort((a, b) => (a.date < b.date ? -1 : 1))) {
      if (r.skip || r.unclean || !r.out) { counts.skipped++; continue; }
      if (!facts(r.date)) throw new Error(`${coin} ${r.date}: not a facts day of the Study weeks`); // never: 4-cases reads the facts half only
      for (const d of [...cache.keys()]) if (d < isoAdd(r.date, -NEAR_DAYS - 1)) cache.delete(d);
      const c = clocksOf(r.date), bars = barsOf(r.date);
      const asia = bars.filter((b) => b.time < c.asia.to);
      const high = Math.max(...asia.map((b) => b.high)), low = Math.min(...asia.map((b) => b.low)), range = high - low;
      const line = r.side === "high" ? high : low, other = r.side === "high" ? low : high, dir = r.side === "high" ? 1 : -1;
      const start = startOf(r.box, r.at, c), end = c.nyOpen;
      if (start >= c.dayEnd) { counts.skipped++; continue; }
      const tick = tickOf(asia);
      const day = bars.filter((b) => b.time >= r.at);
      const ev = eventsOf({ start, end, side: r.side, line, range, other, five, fifteen, gaps, minutes: day });
      const lv = r.facts && r.facts.levels ? r.facts.levels : {};
      const ds = ["15m", "1h", "4h"].map((s) => lv[s] && lv[s].d).filter((d) => d != null && d > 0.1);
      const k = {
        side: r.side, line, range, high, low, start, nyOpen: c.nyOpen, dayEnd: c.dayEnd,
        levels: { nearest: ds.length ? Math.min(...ds) : null, prevDay: lv.prevDay && lv.prevDay.d != null && lv.prevDay.d > 0.1 ? lv.prevDay.d : null },
        // the furthest point beyond the line from the touch to a moment: the sweep's wick
        wickTo: (t) => { let w = line; for (const b of day) { if (b.time >= t) break; w = dir === 1 ? Math.max(w, b.high) : Math.min(w, b.low); } return w; },
        five: (t) => { const i = F.lastClosed(five.bars, M5, t); return i >= 0 ? five.bars[i] : null; },
      };
      // the minutes a trade is played on: from the start to 24 hours after 15:30, cut at the first minute of another part
      const hold = q.all(coin, start, c.nyOpen + HOLD).map((x) => ({ time: x.t, open: x.o, high: x.h, low: x.l, close: x.c }));
      let edge = Infinity;
      for (let h = start - (start % 3600000); h < c.nyOpen + HOLD; h += 3600000) if (SPLIT.partOf(h, split) !== "study") { edge = Math.max(h, start); break; }
      const after = hold.filter((b) => b.time < edge);
      const plays = PLAYS.map((key) => play(after, orderOf(key, k, ev, tick), k, tick, edge));
      const p0 = after.length ? after[0].open : null;
      const raceLine = raceFrom(bars, r.at, r.side, line, range, true);
      if (check) { const want = r.out.races[String(D)]; if (raceLine && want && raceLine[0] === want[0] && raceLine[1] === want[1]) counts.raceSame++; else counts.raceDiffers++; }
      const startPrice = bars.filter((b) => b.time < start).pop();
      const ref = startPrice ? startPrice.close : p0;
      // the baselines: ordinary minutes at the same place of the window, and lines that mean nothing
      const rnd = rng(SEED + Date.parse(r.date) / DAY + coin.charCodeAt(0));
      const choose = (arr) => { const left = [...arr], got = []; while (got.length < PER && left.length) got.push(left.splice(Math.floor(rnd() * left.length), 1)[0]); return got; };
      const freeAt = (d, t) => { const y = mine.get(d); return y && facts(d) && y.range > 0 && !["no box", "unknown"].includes(y.box) && (y.at == null || y.at > t); };
      const off = start - c.asia.to;
      const near = [];
      for (let j = -NEAR_DAYS; j < 0; j++) { const d = isoAdd(r.date, j); if (mine.has(d) && facts(d) && mine.get(d).weekend === r.weekend) near.push(d); }
      const normal = [];
      for (const d of choose(near.filter((d) => freeAt(d, clocksOf(d).asia.to + off)))) {
        const cd = clocksOf(d), t = cd.asia.to + off, bs = barsOf(d), pA = fiveClose(t);
        if (pA == null || !(mine.get(d).range > 0)) continue;
        const rc = raceFrom(bs, t, r.side, pA, mine.get(d).range, false);
        if (rc) normal.push({ race: rc, path: closesOf(bs, t, cd.dayEnd, pA, mine.get(d).range, dir), end: (cd.dayEnd - t) / MIN, ny: (cd.nyOpen - t) / MIN });
      }
      const level = [], own = moveAt(start), [wa, wb] = r.box === "early" ? [c.asia.to, c.london.from] : r.box === "london" ? [c.london.from, c.london.to] : [c.london.to, c.nyOpen];
      if (own) {
        const took = new Set();
        for (let j = 0; j < 12 && took.size < PER; j++) {
          const u = (0.25 + 0.5 * rnd()) * (rnd() < 0.5 ? -1 : 1), L = line + u * range;
          let prev = null, hit = null;
          for (const b of bars) { if (b.time >= wb) break; if (b.time >= wa && prev && (dir === 1 ? prev.high < L && b.high >= L : prev.low > L && b.low <= L)) { hit = b; break; } if (b.time >= c.asia.to) prev = b; }
          if (!hit || took.has(hit.time)) continue;
          const t5 = hit.time - (hit.time % M5) + M5, mv = moveAt(t5);
          if (!mv || Math.sign(mv) !== Math.sign(own) || Math.abs(mv) < 0.75 * Math.abs(own) || Math.abs(mv) > 1.25 * Math.abs(own)) continue;
          took.add(hit.time);
          const rc = raceFrom(bars, hit.time, r.side, L, range, true);
          if (rc) level.push({ race: rc, at: (hit.time - start) / MIN, path: closesOf(bars, t5, c.dayEnd, L, range, dir) });
        }
      }
      const f = r.facts || {};
      const tf = (x) => (f.tf && f.tf[x] ? [f.tf[x].swing, f.tf[x].internal, f.tf[x].ema] : null);
      out[r.box].push({
        id: idOf(coin, r.date), coin, date: r.date, year: r.year, weekend: r.weekend, side: r.side, tags: r.tags,
        start, touch: (r.at - start) / MIN, ny: (c.nyOpen - start) / MIN, end: (c.dayEnd - start) / MIN,
        rangePct: r.rangePct, ref: hund((dir * (ref - line)) / range),
        facts: { bias: f.bias || null, d1: tf("1d"), h4: tf("4h"), h1: tf("1h"), m15: tf("15m"), m5: tf("5m"), levels: Object.fromEntries(Object.entries(lv).map(([s, x]) => [s, x.status])), board: f.board ? f.board.half : null, atLondonOpen: r.atLondonOpen || null },
        // how far price went the other way before the race from the line was decided, and the furthest each way, from
        // runs/4-cases.jsonl (1m candles, Step 4's stop question). Early Sweep: from 08:00, as its sheet reads it
        before: r.box === "early" ? r.beforeEnd8 : r.beforeEnd,
        reach: r.box === "early" ? (r.from8Line ? r.from8Line.reach : null) : r.out.reach,
        path: closesOf(bars, start, c.dayEnd, line, range, dir),
        table: tableOf(P, start, Math.round((c.dayEnd - start) / M5), dir, F.lastClosed),
        raceLine, raceStart: ref != null ? raceFrom(bars, start, r.side, ref, range, false) : null,
        normal, level,
        events: Object.fromEntries(Object.entries(ev).map(([key, e]) => [key, e ? e.m : null])),
        plays,
      });
      n++; counts.cases++;
    }
    say(`${coin}: ${n} cases in ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  db.close();
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = { made: new Date().toISOString(), commit: require("child_process").execSync("git rev-parse --short HEAD", { cwd: ROOT }).toString().trim(), seed: SEED, markets: coins, menu: MENU, plays: PLAYS, codes: CODES, distance: D, orderInMinutes: ORDER_IN / MIN, maxStop: MAX_STOP };
  for (const s of setups) {
    const file = path.join(outDir, `${s}.json`), tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ setup: s, stamp, cases: out[s] }));
    fs.renameSync(tmp, file);
    say(`${s}: ${out[s].length} cases, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`);
  }
  say(`done: ${JSON.stringify(counts)}`);
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { rle, tableOf, TABLE_TFS, TABLE_COLS, MARKETS, MENU, PLAYS, CODES, bucket, closesOf, raceFrom, eventsOf, orderOf, fillOf, play, idOf, startOf, ORDER_IN, MAX_STOP };
