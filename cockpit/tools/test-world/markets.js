// The test world's markets (PLAN.md Chapter 15, part 1): a made up history in the exact format of the Kraken history
// (the tables m1, agg, span and meta), so the engine cannot tell the difference. Nothing in it is a real candle. One seed
// makes one world, to the last number.
//
//   build({ size, kind, seed, dir, shape }) -> { file, markets, from, to, size, kind, seed, markers, hard }
//     size    tiny (2 markets, 30 days, the fast tier), small (6 markets, 1 year), full (12 markets, 5 years)
//     kind    null     noise with a realistic shape, nothing planted
//             edge     after each marker event a push is planted: the trade of the marker wins with the chance that
//                      gives +0.50R a trade (strength "strong") or +0.20R ("subtle")
//             fading   the strong push before the Exam year only, nothing planted from it on
//             hostile  the edge world with every hard case switched on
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
const KINDS = ["null", "edge", "fading", "hostile"];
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

function build({ size = "tiny", kind = "null", seed = 1, dir, strength = "strong", shape = SHAPE }) {
  if (!SIZES[size]) throw new Error(`size is one of ${Object.keys(SIZES).join(", ")}`);
  if (!KINDS.includes(kind)) throw new Error(`kind is one of ${KINDS.join(", ")}`);
  const S = SIZES[size], from = S.from, to = from + S.days * DAY;
  const names = NAMES.slice(0, S.markets);
  // the Exam year of this world: its last 12 full months, as PLAN.md Chapter 2 splits the trader's history
  const end = new Date(to), examFrom = Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth(), 1);
  const rng = random(seed);
  const hostile = kind === "hostile";
  const hard = hostile ? hardCases(rng, names, from, to) : null;
  const plant = (t) =>
    kind === "edge" || kind === "hostile" || (kind === "fading" && t < examFrom);

  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `test-world-${size}-${kind}-${seed}.sqlite`);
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
      const sigma = m.vol * Math.exp(m.cluster) * (shape.session[session] || 1) * (weekend ? shape.weekend : 1);
      if (m.trendLeft <= 0) {
        // a trend or a range for a few days: the drift of a trend is a small part of the noise
        m.trend = rng.next() < 0.5 ? 0 : (rng.next() < 0.5 ? -1 : 1) * 0.04 * m.vol;
        m.trendLeft = Math.floor((2 + 6 * rng.next()) * DAY / MIN);
      }
      m.trendLeft--;
      const o = m.price;
      let c, guard = null;
      if (m.plan) {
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
      watchMarker(m, t, session, { o, h, l, c }, plant(t), strength, rng, markers);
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
  const meta = db.prepare("INSERT INTO meta VALUES (?, ?)");
  meta.run("test-world", JSON.stringify({ size, kind, seed, strength, from, to, examFrom }));
  db.exec("COMMIT");
  db.close();
  return { file, markets: names, from, to, examFrom, size, kind, seed, strength, markers, hard };
}

// the marker event, watched minute by minute in the order the candles close, never ahead of them
function watchMarker(m, t, session, b, planting, strength, rng, markers) {
  const day = berlinDay(t);
  if (!m.day || m.day.date !== day) m.day = { date: day, asiaLow: Infinity, asiaDone: false, touched: false, taken: false };
  const d = m.day;
  if (session === "Asia") { d.asiaLow = Math.min(d.asiaLow, b.l); return; }
  if (d.asiaLow === Infinity) return;
  if (session !== "London") { if (!d.asiaDone) d.asiaDone = true; if (b.l <= d.asiaLow && !d.taken) d.touched = true; return; }
  if (d.touched || d.taken || m.plan) return;
  if (b.l < d.asiaLow) {
    d.taken = true;
    const entry = b.c, stop = entry * (1 - RISK), target = entry * (1 + 2 * RISK);
    const marker = { coin: m.pair, t: t + MIN, entry: round(entry), stop: round(stop), target: round(target), planted: null };
    if (planting) {
      const win = rng.next() < (WIN[strength] || WIN.strong);
      marker.planted = win ? "win" : "loss";
      const to = win ? target : stop, other = win ? stop : target;
      m.plan = { to, other, minutesLeft: 20 + Math.floor(rng.next() * 70) };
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
  process.stdout.write(JSON.stringify({ ...got, markers: got.markers.length, planted: got.markers.filter((x) => x.planted).length }) + "\n");
}
module.exports = { build, random, SIZES, KINDS, NAMES, RISK, WIN, SHAPE };
