// NEAR7, one module for the detector, the forward test and Live (CLAUDE.md: one code for all three). The rule is the lab's
// frozen card autolab/theses/NEAR7/card.md and its run autolab/theses/NEAR7/run.js, read here decision for decision.
//
// Weekdays, two sessions: W opens at 09:00 Berlin and R at 09:30 New York. Each has a 15 minute range on each of the
// setup's coins (BTC, ETH, SOL, XRP, DOGE, ADA, LTC). A coin's range counts when it is at least 1 ATR(14) of the 5m and at
// most 3 ATR(14) of the 1h (Wilder's average, as TradingView's ta.atr), both read at the range close.
// 180 seconds after the range close, P is the close of the minute that ends then. The buy price is the range high plus
// 0.05 percent, the sell price the range low less 0.05 percent. A coin is eligible when P is strictly inside both prices,
// the two distances are not equal, and the stop (buy less sell) is at least 1 over the coin's leverage in percent of the
// order price (the leverage of the trader's Kraken prop list, engine/markets.js). The one coin of the session is the
// eligible coin nearest its own nearer edge, in percent of P (a tie goes to the smaller range in percent). It gets one stop
// order on that edge. The stop is the far order price, the target 2R from the fill, and the order is cancelled 75 minutes
// after the range close. One order a session, never moved.
//
// What the trader sees, as the detector replays it at any moment:
//   from the range close to the order minute   "forming": every coin eligible if the order were placed now (P read at the
//                                               last range minute). The nearest rings once for the session: its plan
//                                               carries every candidate, ranked by nearness now, each with its buy stop
//                                               and its sell stop (each the other's stop, the target 2R from the fill),
//                                               and the order minute that decides. The coin is not decided at the close:
//                                               on the facts half the nearest then was the coin ordered 1 time in 5, the
//                                               first three 1 time in 2, and the list held it every time (port/parity.json
//                                               rank). The others are listed with their edge, silent
//   from the order minute                       "entry": the stop order stands. "active" from the minute it filled
//   75 minutes after the range close unfilled   "expired", with the reason
//   a forming coin that was not the one chosen  "expired", with the coin that was chosen
// The detector asks for a run at each order minute (wakeAt), so the order is told within seconds of its minute.
// The candles are read as the lab reads them: the minutes, the 5m and 1h candles built from them (a bucket with no minute
// is no candle). The 5m ATR is warmed on the 20 hours before the range close, the 1h ATR on the 72 hours before (the lab
// guard's reach for each, autolab/guard.js REACH).
//
//   scan({ coin, candles, now, since, setup, market }) -> [trade]   the detector's format (tools/detect-live.js)
//   decide(ses, candlesOf, now, rules) -> the session read at `now`, for the parity tool (autolab/theses/NEAR7/port)
//   wakeAt({ now, setup }) -> the next order minutes after now, for the detector's own run at each
"use strict";
const MK = require("../../engine/markets.js");
const K = require("../../tools/rule-kit.js");

const MIN = 60000, M5 = 5 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
const DEFAULTS = Object.freeze({
  coins: ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"],
  sessions: ["W", "R"],
  rangeMin: 15,
  waitMin: 3, // the order minute: 180 seconds after the range close
  lifeMin: 75, // the order is cancelled this long after the range close
  buffer: 0.0005, // 0.05 percent beyond each edge (run.js BUF)
  floorAtr5: 1,
  capAtr1h: 3,
  targetR: 2,
  // the card's slip, 0.02 percent a side (run.js SLIP1): each row carries it and the platform's strict player plays it
  // (server/position_result.py slip_pct), so the forward test and Live measure R as the lab did
  slipPct: 0.02,
  warm5Hours: 20,
  warm1hHours: 72,
});
const LEVERAGE = Object.fromEntries(MK.MARKETS.map((m) => [m.coin, m.leverage]));

// ---- the clock: the UTC moment of a wall time in a zone, worked out per date (autolab/bb/audit/audit.js wall)
function offsetOf(t, zone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - t;
}
function wall(date, hh, mm, zone) {
  const g = Date.parse(`${date}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00Z`);
  let t = g - offsetOf(g, zone);
  t = g - offsetOf(t, zone);
  return t;
}
// one session of a date: S the range open, T its close, O the order minute, E the cancel
function sessionOf(date, name, rules = DEFAULTS) {
  const S = name === "W" ? wall(date, 9, 0, "Europe/Berlin") : wall(date, 9, 30, "America/New_York");
  const T = S + rules.rangeMin * MIN;
  return { date, name, S, T, O: T + rules.waitMin * MIN, E: T + rules.lifeMin * MIN };
}
const isWeekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay() % 6 !== 0;

// ---- the minutes and the candles built from them (audit.js lower, candles and atrAt, Wilder's ATR)
function lower(T, t) { let a = 0, b = T.length; while (a < b) { const m = (a + b) >> 1; if (T[m] < t) a = m + 1; else b = m; } return a; }
function arrays(rows) {
  const n = rows.length, T = new Float64Array(n), O = new Float64Array(n), H = new Float64Array(n), L = new Float64Array(n), C = new Float64Array(n);
  rows.forEach((r, i) => { T[i] = r.time; O[i] = r.open; H[i] = r.high; L[i] = r.low; C[i] = r.close; });
  return { T, O, H, L, C, n };
}
function candles(m, size) {
  const out = { t: [], h: [], l: [], c: [] };
  let cur = -1;
  for (let i = 0; i < m.n; i++) {
    const b = Math.floor(m.T[i] / size) * size;
    if (b !== cur) { out.t.push(b); out.h.push(m.H[i]); out.l.push(m.L[i]); out.c.push(m.C[i]); cur = b; } else {
      const k = out.t.length - 1;
      if (m.H[i] > out.h[k]) out.h[k] = m.H[i];
      if (m.L[i] < out.l[k]) out.l[k] = m.L[i];
      out.c[k] = m.C[i];
    }
  }
  const n = out.t.length, atr = new Float64Array(n).fill(NaN), tr = new Float64Array(n);
  for (let k = 0; k < n; k++) tr[k] = k === 0 ? out.h[k] - out.l[k] : Math.max(out.h[k] - out.l[k], Math.abs(out.h[k] - out.c[k - 1]), Math.abs(out.l[k] - out.c[k - 1]));
  let s = 0;
  for (let k = 0; k < n; k++) {
    if (k < 13) { s += tr[k]; continue; }
    if (k === 13) { atr[k] = (s + tr[k]) / 14; continue; }
    atr[k] = (atr[k - 1] * 13 + tr[k]) / 14;
  }
  return { t: Float64Array.from(out.t), atr, size };
}
// the ATR of the last candle closed at moment T
function atrAt(cs, T) { const k = lower(cs.t, T - cs.size + 1) - 1; return k >= 0 ? cs.atr[k] : NaN; }

// ---- the rule's parts, as run.js has them
// a coin's range, its two order prices and its filters, read at the range close (run.js readCoin, up to the cap)
function readRange(m, cs5, cs1h, ses, rules = DEFAULTS) {
  const a = lower(m.T, ses.S), b = lower(m.T, ses.T);
  if (b <= a) return { skip: "none" };
  let hi = -Infinity, lo = Infinity;
  for (let i = a; i < b; i++) { if (m.H[i] > hi) hi = m.H[i]; if (m.L[i] < lo) lo = m.L[i]; }
  const size = hi - lo, a5 = atrAt(cs5, ses.T), a1 = atrAt(cs1h, ses.T), ref = m.C[b - 1];
  const o = { hi, lo, rangePct: (size / ref) * 100, buy: hi * (1 + rules.buffer), sell: lo * (1 - rules.buffer), ref, b, a5, a1 };
  if (!(size >= rules.floorAtr5 * a5)) { o.skip = "floor"; return o; }
  if (!(size <= rules.capAtr1h * a1)) { o.skip = "cap"; return o; }
  return o;
}
// P at the order minute: the close of the minute that ends then, or "noMinute" when that minute has no trade (run.js readCoin)
function orderPoint(o, m, ses, rules = DEFAULTS) {
  if (o.skip) return o;
  const x = Object.assign({}, o);
  x.i0 = lower(m.T, ses.T + rules.waitMin * MIN); x.P = m.C[x.i0 - 1];
  if (!(x.i0 > o.b && m.T[x.i0 - 1] === ses.T + (rules.waitMin - 1) * MIN)) x.skip = "noMinute";
  return x;
}
// the stop floor in percent: 1 over the leverage (run.js levFit)
const levFit = (coin) => 100 / (LEVERAGE[coin] || 2) / 100;
// an eligible coin's side and distances, or null (run.js eligOf)
function eligOf(coin, o) {
  if (o.skip || o.i0 == null) return null;
  const pb = !(o.P >= o.buy), ps = !(o.P <= o.sell);
  if (!(pb && ps)) return null;
  const Db = o.buy - o.P, Ds = o.P - o.sell; if (Db === Ds) return null;
  const side = Db < Ds ? "long" : "short";
  const stopPct = ((o.buy - o.sell) / (side === "long" ? o.buy : o.sell)) * 100;
  if (!(stopPct >= levFit(coin))) return null;
  return { coin, side, distPct: (Math.min(Db, Ds) / o.P) * 100, rangePct: o.rangePct, stopPct, buy: o.buy, sell: o.sell, P: o.P };
}
// the one coin: the smallest distance, a tie to the smaller range (run.js chooseNear)
const chooseNear = (el) => (el.length ? el.slice().sort((x, y) => x.distPct - y.distPct || x.rangePct - y.rangePct)[0] : null);
// the first minute from the order minute and before the cancel that reaches the one order (run.js tradeFor, one side placed)
function fillOf(m, o, side, ses, upTo) {
  for (let i = o.i0; i < m.n && m.T[i] < ses.E && m.T[i] + MIN <= upTo; i++) {
    const hit = side === "long" ? m.H[i] >= o.buy : m.L[i] <= o.sell;
    if (!hit) continue;
    const level = side === "long" ? o.buy : o.sell;
    const gap = side === "long" ? m.O[i] > level : m.O[i] < level;
    return { i, t: m.T[i], base: gap ? m.O[i] : level, gap };
  }
  return null;
}

// ---- one session read at `now`. candlesOf(coin) -> the detector's candles of a coin as they stood at `now`
// ({ minutes(from, to, kind), storedTo }), null when not readable. Returns null while a coin is not stored to the range close.
// { forming, elForming, decided, pick, read }: elForming the coins eligible on the last range minute's close, forming the nearest. decided is false
// until the order minute is stored for every coin, then pick is the one coin (null when none fits) with its fill so far
function decide(ses, candlesOf, now, rules = DEFAULTS) {
  if (now < ses.T) return null;
  const read = {};
  let stored = Infinity;
  for (const coin of rules.coins) {
    const c = candlesOf(coin);
    if (!c || typeof c.minutes !== "function") return null;
    const to = Number.isFinite(c.storedTo) ? Math.min(now, c.storedTo) : now;
    if (to < ses.T) return null; // the range is not stored for this coin yet
    stored = Math.min(stored, to);
    const from5 = Math.floor((ses.T - rules.warm5Hours * HOUR) / M5) * M5, from1h = Math.floor((ses.T - rules.warm1hHours * HOUR) / HOUR) * HOUR;
    const m = arrays(c.minutes(from5, Math.min(to, ses.E)).filter((r) => r.time + MIN <= to));
    const mh = arrays(c.minutes(from1h, ses.T, "context").filter((r) => r.time + MIN <= ses.T));
    read[coin] = { m, o: readRange(m, candles(m, M5), candles(mh, HOUR), ses, rules) };
  }
  const valid = rules.coins.filter((c) => !read[c].o.skip);
  // forming: as if the order were placed at the range close, P the close of its last minute
  const elForming = valid.map((c) => eligOf(c, Object.assign({}, read[c].o, { i0: read[c].o.b, P: read[c].o.ref }))).filter(Boolean);
  const forming = chooseNear(elForming);
  if (stored < ses.O) return { ses, forming, elForming, decided: false, read };
  for (const c of valid) read[c].o = orderPoint(read[c].o, read[c].m, ses, rules);
  const el = valid.map((c) => eligOf(c, read[c].o)).filter(Boolean), pick = chooseNear(el);
  const out = { ses, forming, elForming, decided: true, pick, el, read, valid: valid.length };
  if (pick) out.fill = fillOf(read[pick.coin].m, read[pick.coin].o, pick.side, ses, stored);
  out.over = stored >= ses.E; // the cancel minute has passed
  return out;
}

// ---- the rows of the detector
const fmt = (x) => String(+Number(x).toPrecision(8));
const pct = (x) => `${(+x).toFixed(3)} percent`;
function berlin(t) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return `${p.hour}:${p.minute}`;
}
const SESSION_NAME = { W: "London", R: "New York" };
const SKIP_WORDS = { none: "has no minute in the range", floor: "is under 1 ATR of the 5m", cap: "is over 3 ATR of the 1h", noMinute: "has no trade in the order minute" };
const dirOf = (side) => (side === "long" ? 1 : -1);
const posOf = (side, entry, stop, rules) => ({ entry, stop, target: entry + dirOf(side) * rules.targetR * Math.abs(entry - stop) });

function factsOf(d, e, rules, at, el) {
  const { ses } = d, o = d.read[e.coin].o;
  const others = rules.coins.filter((c) => c !== e.coin).map((c) => {
    const x = d.read[c].o, y = el.find((z) => z.coin === c);
    return x.skip ? `${c}'s range ${SKIP_WORDS[x.skip] || x.skip}` : y ? `${c} ${pct(y.distPct)}` : `${c} not eligible`;
  });
  return [
    { t: ses.T, text: `The ${SESSION_NAME[ses.name]} range (${ses.name}), 15 minutes from ${berlin(ses.S)} Berlin, ran from ${fmt(o.lo)} to ${fmt(o.hi)} on ${e.coin}.` },
    { t: at, text: `${e.coin} at ${fmt(e.P)} stood ${pct(e.distPct)} from its ${e.side === "long" ? "buy" : "sell"} price, the nearest of the eligible coins (${others.join(", ") || "no other coin"}).` },
    { t: at, text: `One ${e.side === "long" ? "buy" : "sell"} stop at ${fmt(e.side === "long" ? e.buy : e.sell)}, ${rules.buffer * 100} percent beyond the edge. The stop is ${fmt(e.side === "long" ? e.sell : e.buy)}, the far order price. The target is ${rules.targetR}R from the fill. Cancelled at ${berlin(ses.E)} Berlin if not filled.` },
  ];
}

function rowsOf(coin, d, rules) {
  const { ses } = d, out = [];
  const key = (side) => `${ses.name}|${ses.date}|${side}`;
  const base = (e) => Object.assign({ side: dirOf(e.side), orderAt: ses.O, tf: "5m", kz: K.kzOf(ses.O), stopEntry: true, order: e.side === "long" ? e.buy : e.sell, targetR: rules.targetR, expiresAt: ses.E }, rules.slipPct > 0 ? { slipPct: rules.slipPct } : {});
  // every coin that can still get the order, nearest first, each with both its stop orders (the side can change by the order minute)
  const candidates = () => (d.elForming || []).slice().sort((x, y) => x.distPct - y.distPct || x.rangePct - y.rangePct).map((e) => ({ coin: e.coin, side: dirOf(e.side), buy: e.buy, sell: e.sell }));
  // forming: every coin eligible at the range close, each with the order it would get (the coin ordered at the order minute
  // was on this list in every session of the facts half, but the nearest one here was it about 1 time in 5: autolab/theses/NEAR7/port/parity.json)
  const mine = (d.elForming || []).filter((e) => e.coin === coin);
  const rank = (e) => 1 + d.elForming.filter((x) => x.distPct < e.distPct || (x.distPct === e.distPct && x.rangePct < e.rangePct)).length;
  if (!d.decided) {
    for (const f of mine) {
      const level = f.side === "long" ? f.buy : f.sell, stop = f.side === "long" ? f.sell : f.buy, pos = posOf(f.side, level, stop, rules);
      const facts = factsOf(d, f, rules, ses.T, d.elForming).concat([{ t: ses.T, text: `One of ${d.elForming.length} coins that could get the order, nearest ${rank(f)} of ${d.elForming.length} now. The order goes at ${berlin(ses.O)} Berlin to the coin nearest its edge then.` }]);
      out.push(Object.assign(base(f), {
        key: key(f.side), entry: null, stop: null, target: null, facts,
        // only the nearest now carries its position and rings (one alert a session, not one a coin): the others are listed
        plan: Object.assign({ key: "stop", level: f.side === "long" ? d.read[coin].o.hi : d.read[coin].o.lo }, f === d.forming ? { expected: true, entry: level, stop, target: pos.target, formedAt: ses.T, readAt: ses.T, endsBy: ses.O, decideAt: ses.O, candidates: candidates() } : {}),
        live: { state: "forming", since: ses.T },
      }));
    }
    return out;
  }
  const p = d.pick;
  for (const f of mine) {
    if (p && p.coin === f.coin && p.side === f.side) continue;
    const why = p ? `At ${berlin(ses.O)} Berlin ${p.coin} stood nearer its edge, so the one order went to ${p.coin} ${p.side}` : `At ${berlin(ses.O)} Berlin no coin fitted the rule, so no order`;
    out.push(Object.assign(base(f), { key: key(f.side), entry: null, stop: null, target: null, facts: factsOf(d, f, rules, ses.T, d.elForming), live: { state: "expired", since: ses.T, expiredAt: ses.O, why } }));
  }
  if (!p || p.coin !== coin) return out;
  const level = p.side === "long" ? p.buy : p.sell, stop = p.side === "long" ? p.sell : p.buy, facts = factsOf(d, p, rules, ses.O, d.el);
  if (d.fill) {
    const pos = posOf(p.side, d.fill.base, stop, rules);
    out.push(Object.assign(base(p), pos, { key: key(p.side), facts, filledAt: d.fill.t, live: { state: "active", since: d.fill.t } }));
  } else if (d.over) {
    out.push(Object.assign(base(p), { key: key(p.side), entry: null, stop: null, target: null, facts, live: { state: "expired", since: ses.O, expiredAt: ses.E, why: `The stop order at ${fmt(level)} did not fill by ${berlin(ses.E)} Berlin` } }));
  } else {
    out.push(Object.assign(base(p), posOf(p.side, level, stop, rules), { key: key(p.side), facts, live: { state: "entry", since: ses.O } }));
  }
  return out;
}

// the sessions whose range closed in [since, now]
function sessionsIn(since, now, rules) {
  const out = [];
  for (let d = Math.floor((since - DAY) / DAY) * DAY; d <= now + DAY; d += DAY) {
    const date = new Date(d).toISOString().slice(0, 10);
    if (!isWeekday(date)) continue;
    for (const name of rules.sessions) { const ses = sessionOf(date, name, rules); if (ses.T >= since && ses.T <= now) out.push(ses); }
  }
  return out;
}

// one run reads a session once for all of its coins (the detector calls scan once a coin, at the same `now`)
const memo = { now: null, market: null, by: new Map() };
function scan({ coin, candles: own, now, since, setup, market }) {
  const rules = Object.assign({}, DEFAULTS, (setup && setup.rules) || {});
  if (!rules.coins.includes(coin)) return [];
  if (memo.now !== now || memo.market !== market) { memo.now = now; memo.market = market; memo.by = new Map(); }
  const cOf = (x) => (x === coin ? own : typeof market === "function" ? market(x) : null);
  const out = [];
  for (const ses of sessionsIn(Number.isFinite(since) ? since : now - 2 * DAY, now, rules)) {
    const k = `${(setup && setup.key) || ""}|${ses.T}`;
    if (!memo.by.has(k)) memo.by.set(k, decide(ses, cOf, now, rules));
    const d = memo.by.get(k);
    if (d) out.push(...rowsOf(coin, d, rules));
  }
  return out;
}

// the order minutes still to come within a day, for the detector's run at each
function wakeAt({ now, setup }) {
  const rules = Object.assign({}, DEFAULTS, (setup && setup.rules) || {});
  return sessionsIn(now - DAY, now + DAY, rules).map((s) => s.O).filter((t) => t > now && t <= now + DAY).sort((a, b) => a - b);
}

module.exports = { scan, decide, rowsOf, wakeAt, sessionOf, sessionsIn, readRange, orderPoint, eligOf, chooseNear, fillOf, candles, atrAt, lower, wall, levFit, DEFAULTS, _memo: memo };
