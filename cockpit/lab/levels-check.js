// The judge of lab/levels.js: levels and sessions from the raw 1m candles alone. It shares no code with the engine and never reads a stored
// candle of a higher timeframe. The rule in its plain words is RULE, so each part of it can be broken on purpose (lab/levels-years.js).
//   reader(minutes, clock)  minutes [[t, o, h, l, c]]   -> (tf, moment) => what stands, and what the last candle took
"use strict";
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, TF = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY, "1w": 7 * DAY };
// [name, from, to] in minutes of New York's day. A day's 24:00 is its end
const SESSIONS = [["Asia", 1200, 1440], ["London", 120, 300], ["New York AM", 570, 660], ["New York Lunch", 720, 780], ["New York PM", 810, 960]];

// New York's minute of the day. true dates: the time zone database. A blind day stands in an old year and keeps today's rule: summer time from
// the second Sunday of March to the first of November, changed at 2 in the morning
const FMT = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", hour: "2-digit" }), hours = new Map();
const byDate = (t) => { const h = Math.floor(t / HOUR); if (!hours.has(h)) hours.set(h, +FMT.format(h * HOUR)); return hours.get(h) * 60 + Math.floor(t / MIN) % 60; };
function byRule(t) {
  const y = new Date(t).getUTCFullYear(), sunday = (month, nth) => { let d = 1, n = 0; for (;; d++) if (new Date(Date.UTC(y, month, d)).getUTCDay() === 0 && ++n === nth) return Date.UTC(y, month, d); };
  const summer = t >= sunday(2, 2) + 7 * HOUR && t < sunday(10, 1) + 6 * HOUR; // 2:00 there, before the change
  return Math.floor(((t - (summer ? 4 : 5) * HOUR) % DAY + DAY) % DAY / MIN);
}

// Europe's summer: from the last Sunday of March to the last of October, changed at 1:00 UTC
const lastSunday = (y, month) => { const d = new Date(Date.UTC(y, month + 1, 0)); return d.getTime() - d.getUTCDay() * DAY + HOUR; };
const summerHere = (t) => { const y = new Date(t).getUTCFullYear(); return t >= lastSunday(y, 2) && t < lastSunday(y, 9); };
const RULE = {
  start: (t, span) => (span === TF["1w"] ? t - (((t / DAY | 0) + 3) % 7) * DAY - t % DAY : t - t % span), // the week from Monday: 1 January 1970 was a Thursday
  before: (blocks, now) => blocks.findLast((b) => b.t < now), // the newest one that traded before the running period
  ends: (far, p, s) => far * s >= p * s, // a touch ends a session's line
  after: 0, // the line is looked at from the first candle after the session
  day: (t) => Math.floor((t + (summerHere(t) ? 2 : 1) * HOUR) / DAY), // his day, Berlin's
  old: (ended, now) => ended < now, // a session of an earlier day counts no more, its line may still be drawn
  now: (t, span) => t + span, // read at its close: midnight's close belongs to the new day
  first: (v, best, s) => v * s > best * s, // of two equal extremes the first one holds
  beyond: (p, close, s) => p * s > close * s, // a level at the very close is neither over nor under
  end: (ends) => Math.min(...ends), // a price with two names holds until the first of them ends
};

function group(minutes, span, start) {
  const out = [];
  for (const [t, o, h, l, c] of minutes) {
    const at = start(t, span), x = out[out.length - 1];
    if (!x || x.t !== at) out.push({ t: at, o, h, l, c }); else { if (h > x.h) x.h = h; if (l < x.l) x.l = l; x.c = c; }
  }
  return out;
}

function reader(minutes, clock = byDate, rule = RULE) {
  const kept = {}, of = (tf) => (kept[tf] = kept[tf] || group(minutes, TF[tf], rule.start));
  return (tf, moment) => {
    const candles = of(tf).filter((b) => b.t + TF[tf] <= moment), last = candles[candles.length - 1], out = [], taken = [];
    let open = null;
    // the last period that traded before the running one. The period running is that of the chart's last candle
    for (const [name, big, most] of [["P4H", "4h", HOUR], ["PD", "1d", TF["4h"]], ["PW", "1w", 0]]) {
      if (big === "1w" ? tf !== "1d" : TF[tf] > most) continue;
      const b = rule.before(of(big), rule.start(last.t, TF[big])); if (!b) continue;
      out.push({ name: `${name}H`, p: b.h }, { name: `${name}L`, p: b.l });
    }
    if (TF[tf] <= 30 * MIN) for (const [name, from, to] of SESSIONS) {
      const inside = (b) => { const m = clock(b.t); return m >= from && m < to; };
      let e = candles.length - 1; while (e >= 0 && !inside(candles[e])) e--; if (e < 0) continue;
      let a = e; while (a > 0 && inside(candles[a - 1])) a--;
      const on = e === candles.length - 1; if (on) open = name;
      for (const [side, k, s] of [["high", "h", 1], ["low", "l", -1]]) {
        let i = a; for (let j = a + 1; j <= e; j++) if (rule.first(candles[j][k], candles[i][k], s)) i = j;
        const p = candles[i][k], one = { name: `${name} ${side}`, p, from: candles[i].t, old: rule.old(rule.day(candles[e].t), rule.day(rule.now(last.t, TF[tf]))) };
        if (on) { out.push({ ...one, running: true }); continue; }
        const hit = candles.findIndex((b, j) => j > e + rule.after && rule.ends(b[k], p, s));
        if (hit < 0) out.push(one); else if (hit === candles.length - 1) taken.push(one);
      }
    }
    // the next level over and under the close, with every name it has. A session's line has no end of its own but the touch and midnight
    const near = (s) => {
      const free = out.filter((x) => !x.running && !x.old && rule.beyond(x.p, last.c, s)); if (!free.length) return null;
      const p = s === 1 ? Math.min(...free.map((x) => x.p)) : Math.max(...free.map((x) => x.p)), mine = free.filter((x) => x.p === p);
      const ends = mine.map((x) => { const big = { P4: "4h", PD: "1d", PW: "1w" }[x.name.slice(0, 2)]; return big ? rule.start(last.t, TF[big]) + TF[big] : null; });
      return { p, names: mine.map((x) => x.name).sort(), until: ends.includes(null) ? null : rule.end(ends) };
    };
    return { list: out, taken, session: open, last, over: near(1), under: near(-1) };
  };
}
module.exports = { reader, group, byDate, byRule, RULE, SESSIONS, TF };
