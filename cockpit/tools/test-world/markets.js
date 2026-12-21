// The test world's markets (PLAN.md Chapter 15, part 1): a made up history in the exact format of the Kraken history
// (the tables m1, agg, span and meta), so the engine cannot tell the difference. Nothing in it is a real candle. One seed
// makes one world, to the last number.
//
//   build({ size, kind, seed, dir, shape }) -> { file, markets, from, to, size, kind, seed, markers, hard }
//     size    tiny (2 markets, 30 days, the fast tier), small (6 markets, 1 year), full (12 markets, 5 years)
//     kind    null     noise with a realistic shape, nothing planted
//             edge     after each marker event a push is planted: the trade of the marker wins with the chance that
//                      gives +0.50R a trade (strength "strong") or +0.20R ("subtle"), or a number: the chance a planted trade wins (1.3/3 gives about +0.30R at 2R)
//             fading   the strong push before the Exam year only, nothing planted from it on
//             hostile  the edge world with every hard case switched on
//             shapes   a quiet world (small noise, no drift) where only planted structures pass an idea's size rule,
//                      for the known-answer test of each idea shape (docs/build/plan-additions.md A1): shape 1 the
//                      marker above, shape 2 a 1H leg down of about 6 percent and its pullback to 0.5, shape 3 a 5m gap
//                      of at least 0.5 percent in a rise and its retest. Each plant's outcome is planted too. The
//                      answer key is `shapes`
//     shape   the calibrated numbers (tools/test-world/calibrate.js), or the defaults below
//
// The marker event, the one the scripted traders' idea names: in London's killzone, the first 1m candle whose low is under
// the Asia low of the same Berlin day, when no minute touched that low between Asia's close and London's open. Its trade:
// long at that candle's close, the stop RISK below, the target two RISK above. Without a plant a random walk wins it about
// one time in three (0R a trade on average). A planted win carries the price to the target before the stop, a planted
// loss to the stop: the answer key (markers) says which, so every count of the platform can be checked.
//
//   node markets.js <size> <kind> <seed> <dir>   builds it and prints the answer as JSON
"use strict";
const fs = require("fs");
const path = require("path");
const MK = require("../../engine/market.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const SIZES = {
  // tiny holds the weeks the US and Europe change their clocks apart (8 to 29 March) and the Berlin change itself
  tiny: { markets: 2, from: Date.UTC(2026, 2, 1), days: 30 },
  small: { markets: 6, from: Date.UTC(2025, 5, 1), days: 365 },
  full: { markets: 12, from: Date.UTC(2021, 5, 1), days: 5 * 365 + 1 },
};
const KINDS = ["null", "edge", "fading", "hostile", "shapes"];
const NAMES = "ABCDEFGHIJKL".split("").map((x) => `TEST-${x}`);
const RISK = 0.003; // the marker trade's stop, as a part of the price
const WIN = { strong: 0.5, subtle: 0.4 }; // a 2R target: 3p - 1 is +0.50R at p 0.5, +0.20R at p 0.4

// The shape of the walk, from the numbers calibrate.js measured on the trader's history (shape.json): never a candle of
// it. The walk's own settings are fitted so a world measured by calibrate.measure gives those numbers back
// (tests/test-world-markets.test.js holds them within a tolerance). Without shape.json, the defaults of before.
const MEASURED = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, "shape.json"), "utf8")); } catch { return null; }
})();
const SHAPE = MEASURED
  ? {
      // a minute's mean |move| is about 0.79 of the walk's sigma here (0.80 for a normal draw, the markets' spread of
      // sizes and the clusters move it a little): fitted on tiny worlds, 2026-11-25
      minuteVol: MEASURED.minuteVol / 0.79,
      session: { ...MEASURED.session },
      weekend: MEASURED.weekend,
      // an hour's |move| then correlates with the next hour's as measured (0.25): fitted on tiny worlds, 2026-11-25
      cluster: { keep: 0.997, shock: 0.36 },
      // two markets' minutes correlate about as the square of this
      together: Math.sqrt(MEASURED.together),
    }
  : {
      minuteVol: 0.0007,
      session: { Asia: 0.8, London: 1.3, NYAM: 1.5, NYLunch: 1.0, NYPM: 1.1, none: 0.7 },
      weekend: 0.6,
      cluster: { keep: 0.97, shock: 0.2 },
      together: 0.6,
    };

// mulberry32: a small generator that gives the same numbers for the same seed on every machine
function random(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare = null;
  const normal = () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u = 0, v = 0;
    while (u === 0) u = next();
    v = next();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
  return { next, normal };
}

const round = (x) => Math.round(x * 1e6) / 1e6;
// the Berlin date of a moment, worked out once an hour (the clock only changes on the hour)
const dayCache = new Map();
const berlinDay = (t) => {
  const h = t - (t % HOUR);
  let d = dayCache.get(h);
  if (d === undefined) {
    d = new Date(h).toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 10);
    if (dayCache.size > 100000) dayCache.clear();
    dayCache.set(h, d);
  }
  return d;
};

// the hard cases of a hostile world, chosen by the seed: holes, a market that starts late, one that stops, an hour with no
// trade, a spike candle. Duplicate and out of order candles belong to the feed (part 3): the history's key forbids them
function hardCases(rng, names, from, to) {
  const pick = (a, b) => a + Math.floor(rng.next() * (b - a));
  const span = to - from;
  const hard = { holes: [], lateStart: null, stop: null, quietHours: [], spikes: [] };
  for (const pair of names) {
    for (let i = 0; i < 3; i++) {
      const t0 = from + Math.floor((pick(5, 95) / 100) * span / MIN) * MIN;
      hard.holes.push({ pair, t0, t1: t0 + pick(5, 240) * MIN });
    }
    const q = from + Math.floor((pick(5, 95) / 100) * span / HOUR) * HOUR;
    hard.quietHours.push({ pair, t0: q, t1: q + HOUR });
    hard.spikes.push({ pair, t: from + Math.floor((pick(5, 95) / 100) * span / MIN) * MIN });
  }
  if (names.length >= 2) {
    hard.lateStart = { pair: names[names.length - 1], t: from + Math.floor(0.4 * span / DAY) * DAY };
    hard.stop = { pair: names[names.length - 2], t: from + Math.floor(0.8 * span / DAY) * DAY };
  }
  return hard;
}

// plant: "risk" (the fixed RISK of before, every answer key so far) or "yardstick" (the day's Asia range, for Paths)
// trends: false walks with no drift. A trend of days is a real edge for an idea that reads the trend (UPDATE-1.md c16-s01
// found it: on a world with trends, Paths rightly shows such ideas as different), so the "no edge" test needs none
// turnBack: after any fast move price turns back half of it, whatever the level: the world where the move is the edge
function build({ size = "tiny", kind = "null", seed = 1, dir, strength = "strong", shape = SHAPE, days, markets, names: own, plant: unit = "risk", trends = true, turnBack = false }) {
  if (!SIZES[size]) throw new Error(`size is one of ${Object.keys(SIZES).join(", ")}`);
  if (!KINDS.includes(kind)) throw new Error(`kind is one of ${KINDS.join(", ")}`);
  // days and markets may be set for a test that needs a span between the sizes (tests/search.test.js)
  const S = { ...SIZES[size], ...(days ? { days } : {}), ...(markets ? { markets } : {}) }, from = S.from, to = from + S.days * DAY;
  // own names: a server test lays a world under markets of his list (BTC, ETH), the server knowing no TEST- market
  const names = (own || NAMES).slice(0, S.markets);
  // the Exam year of this world: its last 12 full months, as PLAN.md Chapter 2 splits the trader's history
  const end = new Date(to), examFrom = Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth(), 1);
  const rng = random(seed);
  const hostile = kind === "hostile";
  const hard = hostile ? hardCases(rng, names, from, to) : null;
  const plant = (t) =>
    kind === "edge" || kind === "hostile" || kind === "shapes" || (kind === "fading" && t < examFrom);
  const calm = kind === "shapes"; // a quiet world: small noise, no drift
  const shapes = [];

  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `test-world-${size}-${kind}-${seed}${days || markets ? `-${S.markets}x${S.days}` : ""}${unit === "yardstick" ? "-ys" : ""}${trends ? "" : "-flat"}${turnBack ? "-turn" : ""}.sqlite`);
  if (fs.existsSync(file)) fs.rmSync(file);
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE m1 (pair TEXT NOT NULL, t INTEGER NOT NULL, o REAL NOT NULL, h REAL NOT NULL, l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (pair, t)) WITHOUT ROWID;
CREATE TABLE agg (pair TEXT NOT NULL, tf TEXT NOT NULL, t INTEGER NOT NULL, o REAL NOT NULL, h REAL NOT NULL, l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (pair, tf, t)) WITHOUT ROWID;
CREATE TABLE span (pair TEXT NOT NULL, source TEXT NOT NULL, t0 INTEGER NOT NULL, t1 INTEGER NOT NULL);
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE INDEX span_pair ON span (pair, t0);`);
  const putM1 = db.prepare("INSERT INTO m1 VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  const putAgg = db.prepare("INSERT INTO agg VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
  const putSpan = db.prepare("INSERT INTO span VALUES (?, 'archive', ?, ?)");
  const markers = [];

  // each market's own numbers, then one walk of all markets together, minute by minute
  const mk = names.map((pair, i) => ({
    pair,
    price: 100 * (1 + i),
    vol: shape.minuteVol * (0.8 + 0.6 * rng.next()),
    beta: shape.together * (0.8 + 0.4 * rng.next()),
    cluster: 0,
    trend: 0,
    trendLeft: 0,
    plan: null, // a planted path being walked: { to, other, minutesLeft }
    segs: [], // a planted structure being walked, segment by segment: { to, minutes, floor, ceil }
    index: i,
    day: null, // the Berlin day's Asia low and whether it was touched since Asia closed, and the marker taken
    rows: [],
  }));
  db.exec("BEGIN");
  for (let t = from; t < to; t += MIN) {
    const session = MK.sessionOf(t) || "none";
    const wd = new Date(t).getUTCDay(), weekend = wd === 0 || wd === 6;
    const common = rng.normal();
    for (const m of mk) {
      if (hard && hard.lateStart && hard.lateStart.pair === m.pair && t < hard.lateStart.t) continue;
      if (hard && hard.stop && hard.stop.pair === m.pair && t >= hard.stop.t) continue;
      // volatility in clusters: a slow random level on the log scale, the session's weight on top
      m.cluster = shape.cluster.keep * m.cluster + shape.cluster.shock * rng.normal() * 0.1;
      const sigma = m.vol * Math.exp(m.cluster) * (shape.session[session] || 1) * (weekend ? shape.weekend : 1) * (calm ? 0.15 : 1);
      if (calm && !m.plan && !m.segs.length) startShape(m, t, from, rng, shapes);
      if (m.trendLeft <= 0) {
        // a trend or a range for a few days: the drift of a trend is a small part of the noise
        m.trend = rng.next() < 0.5 ? 0 : (rng.next() < 0.5 ? -1 : 1) * 0.04 * m.vol;
        m.trendLeft = Math.floor((2 + 6 * rng.next()) * DAY / MIN);
      }
      m.trendLeft--;
      if (calm || !trends) m.trend = 0; // no drift: no natural leg grows to an idea's size, nothing an idea can predict
      const o = m.price;
      let c, guard = null;
      if (m.segs.length) {
        // a planted structure: each segment walks to its level inside its own bounds and ends exactly on it
        const g = m.segs[0];
        c = o + (g.to - o) / Math.max(1, g.minutes) + rng.normal() * sigma * o * 0.3;
        guard = { floor: g.floor, ceil: g.ceil };
        c = Math.min(Math.max(c, g.floor), g.ceil);
        if (--g.minutes <= 0) {
          c = g.to;
          if (g.mark) g.mark.at = t; // the minute a planted extreme is reached, for the answer key
          m.segs.shift();
        }
      } else if (m.plan) {
        // a planted path: straight to its level with noise that never reaches the other side. Every price of the minute
        // (open, close and wicks) stays inside [floor, ceil], until its last minute crosses its own level
        const step = (m.plan.to - o) / Math.max(1, m.plan.minutesLeft);
        c = o + step + rng.normal() * sigma * o * 0.3;
        const lo = Math.min(m.plan.to, m.plan.other), hi = Math.max(m.plan.to, m.plan.other);
        const margin = 0.05 * (hi - lo);
        guard = { floor: lo + margin, ceil: hi - margin };
        c = Math.min(Math.max(c, guard.floor), guard.ceil);
        m.plan.minutesLeft--;
        if (m.plan.minutesLeft <= 0) {
          c = m.plan.to + Math.sign(m.plan.to - m.plan.other) * margin;
          // the last minute may reach its own level, never the other one
          guard = m.plan.to > m.plan.other ? { floor: guard.floor, ceil: Infinity } : { floor: -Infinity, ceil: guard.ceil };
          m.plan = null;
        }
      } else {
        const z = m.beta * common + Math.sqrt(1 - m.beta * m.beta) * rng.normal();
        c = o * Math.exp(m.trend + sigma * z);
      }
      // the minute's range from four steps inside it, wicks never beyond what the steps reached
      let h = Math.max(o, c), l = Math.min(o, c);
      for (let k = 0; k < 4; k++) {
        const x = o + (c - o) * rng.next() + rng.normal() * sigma * o * 0.5;
        h = Math.max(h, x);
        l = Math.min(l, x);
      }
      if (guard) {
        // inside a planted path no wick reaches the other level: the planted outcome is the only one. A candle still
        // holds its open and close
        l = Math.min(Math.max(l, guard.floor), o, c);
        h = Math.max(Math.min(h, guard.ceil), o, c);
      }
      // turnBack (UPDATE-1.md c16-s03, "move, not level"): after any fast move, level or not, price turns back half of it
      // over the next 10 to 30 minutes. A fast move: the last 15 minutes moved more than 2.5 times their usual spread
      if (turnBack) {
        m.last = m.last || [];
        m.last.push(c);
        if (m.last.length > 16) m.last.shift();
        const was = m.last[0], usual = shape.minuteVol * Math.sqrt(15) * was;
        if (!m.plan && !m.segs.length && m.last.length === 16 && Math.abs(c - was) > 2.5 * usual) {
          const back = c + 0.5 * (was - c);
          m.plan = { to: back, other: c - 2 * (back - c), minutesLeft: 10 + Math.floor(rng.next() * 20) };
          m.last = [];
        }
      }
      let v = (0.5 + rng.next()) * 10 * (shape.session[session] || 1), n = 1 + Math.floor(v * 3);
      if (hard && hard.spikes.some((s) => s.pair === m.pair && s.t === t)) { h = Math.max(o, c) * 1.05; l = Math.min(o, c) * 0.95; }
      m.price = c;
      const quiet = hard && hard.quietHours.some((q) => q.pair === m.pair && t >= q.t0 && t < q.t1);
      const hole = hard && hard.holes.some((q) => q.pair === m.pair && t >= q.t0 && t < q.t1);
      if (!quiet && !hole) {
        const row = [t, round(o), round(h), round(l), round(c), round(v), n];
        putM1.run(m.pair, ...row);
        m.rows.push(row);
      }
      watchMarker(m, t, session, { o, h, l, c }, plant(t), strength, rng, markers, unit);
    }
  }
  // the spans: the whole stretch of each market, cut at its holes (a hole is not known, a quiet hour is)
  for (const m of mk) {
    const a = hard && hard.lateStart && hard.lateStart.pair === m.pair ? hard.lateStart.t : from;
    const z = hard && hard.stop && hard.stop.pair === m.pair ? hard.stop.t : to;
    const cuts = (hard ? hard.holes.filter((q) => q.pair === m.pair) : []).sort((x, y) => x.t0 - y.t0);
    let s = a;
    for (const q of cuts) { if (q.t0 > s) putSpan.run(m.pair, s, q.t0); s = Math.max(s, q.t1); }
    if (z > s) putSpan.run(m.pair, s, z);
    aggregate(putAgg, m.pair, m.rows);
  }
  if (calm) readShapes(shapes, mk);
  const meta = db.prepare("INSERT INTO meta VALUES (?, ?)");
  meta.run("test-world", JSON.stringify({ size, kind, seed, strength, from, to, examFrom }));
  db.exec("COMMIT");
  db.close();
  return { file, markets: names, from, to, examFrom, size, kind, seed, strength, markers, hard, shapes };
}

// The planted structures of a shapes world. Shape 2 starts at 00:00 UTC on every sixth day of a market, shape 3 at
// 12:00 UTC three days later, never while another plant runs. A segment's bounds keep every price of its minutes
// between them, so a planted high or low is exact.
function startShape(m, t, from, rng, shapes) {
  const day = Math.floor((t - from) / DAY), atMidnight = t % DAY === 0, atNoon = t % DAY === 12 * HOUR;
  const P = m.price;
  if (atMidnight && (day + m.index) % 6 === 1) {
    const H = P * 1.03, L = H * 0.94, mid = (H + L) / 2;
    const win = rng.next() < WIN.strong;
    const stop = H * 1.001, target = L - 0.236 * (H - L);
    const plant = { shape: 2, coin: m.pair, side: -1, high: round(H), low: round(L), entry: round(mid), stop: round(stop), target: round(target), planted: win ? "win" : "loss" };
    const hi = { at: null }, lo = { at: null }, end = { at: null };
    m.segs.push(
      { to: H, minutes: 900, floor: P * 0.995, ceil: H, mark: hi },
      { to: L, minutes: 900, floor: L, ceil: H, mark: lo },
      // the pullback trades through 0.5 by 0.2 percent: a limit there fills only on a trade through its price
      { to: mid * 1.002, minutes: 600, floor: L, ceil: mid * 1.002 },
      win
        ? { to: target * 0.999, minutes: 300 + Math.floor(rng.next() * 400), floor: target * 0.999, ceil: mid * 1.002, mark: end }
        : { to: stop * 1.001, minutes: 300 + Math.floor(rng.next() * 400), floor: L, ceil: stop * 1.001, mark: end },
      // it settles for 15 hours without passing its last extreme, so that extreme is exact and the swing turns: after a
      // win back up under the pullback's top, after a loss down a little
      win
        ? { to: mid * 1.001, minutes: 900, floor: target * 0.999, ceil: mid * 1.001 }
        : { to: H * 0.99, minutes: 900, floor: H * 0.985, ceil: stop * 1.001 },
    );
    // a win's fall from the pullback to the extension is a leg of the idea's size itself: a second leg in the key
    if (win) plant.next = { high: round(mid * 1.002), low: round(target * 0.999) };
    plant.marks = { hi, lo, end };
    shapes.push(plant);
  } else if (atNoon && (day + m.index) % 6 === 4) {
    const P1 = P * 1.015, P2 = P1 * 1.025, stop = P1 * 0.998;
    const win = rng.next() < WIN.strong;
    const plant = { shape: 3, coin: m.pair, side: 1, gapLo: round(P1), stop: round(stop), target: round(P2 * 1.001), planted: win ? "win" : "loss" };
    const c0 = { at: null }, top = { at: null }, end = { at: null };
    m.segs.push(
      { to: P1, minutes: 120, floor: P * 0.997, ceil: P1 }, // a rise, ending at 14:00 UTC on a 5m boundary
      { to: P1, minutes: 5, floor: P1 * 0.999, ceil: P1 }, // candle A: its high is P1 exactly
      { to: P1 * 1.012, minutes: 5, floor: P1, ceil: P1 * 1.012 }, // candle B: the strong middle candle
      { to: P1 * 1.01, minutes: 5, floor: P1 * 1.007, ceil: P1 * 1.012, mark: c0 }, // candle C: its low stays over P1
      { to: P2, minutes: 60, floor: P1 * 1.007, ceil: P2, mark: top }, // on up: the high a retest aims back at
      { to: P1 * 1.005, minutes: 90, floor: P1 * 1.004, ceil: P2 }, // back into the gap, never under its bottom
      win
        ? { to: P2 * 1.002, minutes: 120 + Math.floor(rng.next() * 200), floor: P1 * 1.003, ceil: P2 * 1.002, mark: end }
        : { to: stop * 0.999, minutes: 120 + Math.floor(rng.next() * 200), floor: stop * 0.999, ceil: P2 * 0.999, mark: end },
    );
    plant.marks = { c0, top, end };
    shapes.push(plant);
  }
}

// What a plant's answer key needs from the minutes it left: shape 3's gap top (candle C's low), when the gap is known
// (C's close), and the first minute after the rise that trades back to the gap's top (the retest)
function readShapes(shapes, mk) {
  for (const p of shapes) {
    const rows = mk.find((m) => m.pair === p.coin).rows;
    if (p.shape === 2) {
      p.highAt = p.marks.hi.at;
      p.lowAt = p.marks.lo.at;
      p.endAt = p.marks.end.at;
    } else {
      const cEnd = p.marks.c0.at + MIN, cStart = cEnd - 5 * MIN;
      const c = rows.filter((r) => r[0] >= cStart && r[0] < cEnd);
      p.gapHi = Math.min(...c.map((r) => r[3]));
      p.entry = p.gapHi;
      p.knownAt = cEnd;
      const back = rows.find((r) => r[0] >= p.marks.top.at && r[3] <= p.gapHi);
      p.retestAt = back ? back[0] : null;
      p.endAt = p.marks.end.at;
    }
    delete p.marks;
  }
}


// the marker event, watched minute by minute in the order the candles close, never ahead of them
function watchMarker(m, t, session, b, planting, strength, rng, markers, unit) {
  const day = berlinDay(t);
  if (!m.day || m.day.date !== day) m.day = { date: day, asiaLow: Infinity, asiaHigh: -Infinity, asiaDone: false, touched: false, taken: false };
  const d = m.day;
  if (session === "Asia") { d.asiaLow = Math.min(d.asiaLow, b.l); d.asiaHigh = Math.max(d.asiaHigh, b.h); return; }
  if (d.asiaLow === Infinity) return;
  // a yardstick plant starts at the 5m close that ends the take's candle: the window's own price, as the engine reads it
  if (d.due && t + MIN === d.due) { d.due = null; mark(t, b.c); return; }
  if (session !== "London") { if (!d.asiaDone) d.asiaDone = true; if (b.l <= d.asiaLow && !d.taken) d.touched = true; return; }
  if (d.touched || d.taken) return;
  if (b.l < d.asiaLow) {
    d.taken = true;
    if (unit === "yardstick") { d.due = Math.ceil((t + MIN) / (5 * MIN)) * 5 * MIN; if (d.due === t + MIN) { d.due = null; mark(t, b.c); } return; }
    mark(t, b.c);
  }
  function mark(t, close) {
    // every take is in the key: one while a planted trade or structure still runs is kept unplanted, its prices left as
    // they were (no random number drawn, no plan started), so the key holds every window a scout should find (A1)
    const busy = !!(m.plan || (m.segs && m.segs.length));
    // sized by the day's Asia range (plant "yardstick", for Paths, UPDATE-1.md c16-s02): the stop half a range below, the
    // target one range above, the cell "target 1, stop 0.5" of Paths. Otherwise the fixed RISK of before
    const ys = unit === "yardstick" ? d.asiaHigh - d.asiaLow : null;
    const entry = close, stop = ys ? entry - 0.5 * ys : entry * (1 - RISK), target = ys ? entry + ys : entry * (1 + 2 * RISK);
    const marker = { coin: m.pair, t: t + MIN, entry: round(entry), stop: round(stop), target: round(target), planted: null };
    if (planting && !busy) {
      const win = rng.next() < (typeof strength === "number" ? strength : WIN[strength] || WIN.strong);
      marker.planted = win ? "win" : "loss";
      const to = win ? target : stop, other = win ? stop : target;
      // a yardstick plant lands in 10 to 30 minutes, inside the window Paths follows a case through (to the window's end)
      m.plan = { to, other, minutesLeft: ys ? 10 + Math.floor(rng.next() * 20) : 20 + Math.floor(rng.next() * 70) };
    }
    markers.push(marker);
  }
}

// every timeframe the history keeps, built from its own minutes, on UTC boundaries (a week from Monday, a month from its 1st)
function aggregate(put, pair, rows) {
  const TF = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY };
  const keyOf = {
    ...Object.fromEntries(Object.entries(TF).map(([tf, ms]) => [tf, (t) => t - (t % ms)])),
    "1w": (t) => { const d = new Date(t - (t % DAY)); return d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY; },
    "1M": (t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); },
  };
  for (const [tf, key] of Object.entries(keyOf)) {
    let cur = null;
    const flush = () => { if (cur) put.run(pair, tf, cur.t, cur.o, cur.h, cur.l, cur.c, round(cur.v), cur.n); };
    for (const [t, o, h, l, c, v, n] of rows) {
      const k = key(t);
      if (!cur || cur.t !== k) { flush(); cur = { t: k, o, h, l, c, v, n }; }
      else { cur.h = Math.max(cur.h, h); cur.l = Math.min(cur.l, l); cur.c = c; cur.v += v; cur.n += n; }
    }
    flush();
  }
}

if (require.main === module) {
  const [size, kind, seed, dir] = process.argv.slice(2);
  const got = build({ size, kind, seed: Number(seed || 1), dir: path.resolve(dir || ".") });
  process.stdout.write(JSON.stringify({ ...got, markers: got.markers.length, planted: got.markers.filter((x) => x.planted).length, shapes: got.shapes.length }) + "\n");
}
module.exports = { build, random, SIZES, KINDS, NAMES, RISK, WIN, SHAPE };
