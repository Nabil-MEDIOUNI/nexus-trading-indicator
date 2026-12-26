// Levels and sessions at one moment, as Nexus draws them (concept 3 of the training, the plan: blind-trial skill, references/plans/levels.md).
// The names, prices and ends come from the overlay the chart itself paints, never from a count of our own. Added here is only what he needs
// live: which level is the nearest over and under price, every name it has, what ends it, and what the last candle did to it.
// Every level has an age (the trader, 24 Dec 2026: "killzones of yesterday's or before are not relevant to today's reading"). The 4H, day and week pairs
// are the last ones and change with their period. A session's line counts on his own day: "at midnight the day's session lines are dead"
// (the tools tab of his page), Berlin's midnight. Nexus may draw one of an earlier day still: it is listed as old and never the nearest.
//   read({ tf, moment, bars: { "5m": [candle], "1h", "4h", "1d", "1w" } })   candles { time, open, high, low, close }, the open ones too
// moment: a candle's close, never the clock's now: between two closes the last candle's news would be told again
"use strict";
const O = require("../engine/nexus-overlay.js"), MIN = 60000, DAY = 1440 * MIN;
const TF = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": DAY, "1w": 7 * DAY };
const NAMES = Object.fromEntries(O.SETTINGS.sessions.map((s) => [s.key, s.name])), PERIOD = { P4: "4h", PD: "1d", PW: "1w" };

// when the running period of a level ends: the pair changes with the first candle after it. Weeks start on Monday
// Berlin's day: its number, and the moment the next one begins
const HOUR = 60 * MIN, FMT = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hourCycle: "h23", hour: "2-digit" }), ahead = new Map();
const berlin = (t) => { const h = Math.floor(t / HOUR); if (!ahead.has(h)) ahead.set(h, (+FMT.format(h * HOUR) - (h % 24) + 24) % 24); return ahead.get(h) * HOUR; };
const dayOf = (t) => Math.floor((t + berlin(t)) / DAY), nextDay = (t) => { const at = (dayOf(t) + 1) * DAY; return at - berlin(at - 2 * HOUR); };
const turns = (kind, t) => { const span = TF[PERIOD[kind]], off = kind === "PW" ? 4 * DAY : 0; return Math.floor((t - off) / span) * span + off + span; };

// every line that stands at the last candle, and every session line that candle ended
function lines(bars, tf) {
  const c = bars[tf], last = c.at(-1), ov = O.overlay({ tfMin: TF[tf] / MIN, candles: c, h1: bars["1h"] || [], h4: bars["4h"] || [], d: bars["1d"] || [], w: bars["1w"] || [] });
  if (!ov) return { list: [], open: null }; // a market's first two candles: nothing is drawn yet
  const out = ov.levels.map((l) => ({ name: l.text, side: l.text.endsWith("H") ? "high" : "low", p: l.y, from: l.t1, until: turns(l.text.slice(0, 2), last.time), stands: true }));
  let open = null;
  for (const s of O.SETTINGS.sessions) {
    const box = ov.sessions.boxes.find((b) => b.key === s.key); // the newest of its kind, the only one whose lines run on
    if (!box) continue;
    const on = O.inSession(last.time, s), seen = c.findLast((x) => O.inSession(x.time, s)).time, old = dayOf(seen) < dayOf(last.time + TF[tf]); /* at the close of midnight itself it is dead: the next candle is of a new day (the critic, 25 Dec 2026) */ if (on) open = s.key;
    for (const side of ["high", "low"]) {
      const l = ov.sessions.lines.find((x) => x.key === s.key && x.kind === side); // newest first
      const met = !on && (side === "high" ? last.high >= l.y : last.low <= l.y) && l.t2 === last.time;
      if (l.t2 !== last.time) continue; // it ended at an earlier candle
      out.push({ name: `${NAMES[s.key]} ${side}`, side, p: l.y, from: l.t1, until: null, stands: !met, running: on, old, of: s, seen });
    }
  }
  return { list: out, open };
}

// what the last candle did to a level that stood before it: null, "touched" to the tick, "wick" past it, "closed" past it. From the side it stood on
function met(l, c) {
  const s = l.side === "high" ? 1 : -1, far = s === 1 ? c.high : c.low;
  return far * s < l.p * s ? null : far === l.p ? "touched" : c.close * s > l.p * s ? "closed" : "wick";
}

function read({ tf, moment, bars }) {
  const shut = Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, k === tf ? l.filter((c) => c.time + TF[k] <= moment) : l.filter((c) => c.time < moment)]));
  const { list, open } = lines(shut, tf), last = shut[tf].at(-1), at = list.filter((l) => l.stands && !l.running && !l.old);
  const pick = (s) => {
    const l = at.filter((x) => (x.p - last.close) * s > 0).sort((a, b) => (a.p - b.p) * s)[0];
    if (!l) return null;
    const same = at.filter((x) => x.p === l.p);
    return { p: l.p, names: same.map((x) => x.name).sort(), until: same.some((x) => x.until == null) ? null : Math.min(...same.map((x) => x.until)) };
  };
  return { over: pick(1), under: pick(-1), session: open, running: list.filter((l) => l.running).map(({ name, p }) => ({ name, p })), taken: list.filter((l) => !l.stands && !l.old).map((l) => ({ name: l.name, p: l.p, how: met(l, last) })), all: list };
}
// what stands for the candle after the moment, for a script that decides at a close. At the very close of a 4H, day or week Nexus still draws the old
// pair, the new one comes with the next candle. The next candle meets the new one (the critic, 25 Dec 2026: at a 4H close two scripts named two pairs)
function next({ tf, moment, bars }) {
  const { all } = read({ tf, moment, bars });
  // a session that ends with this close stands for the next candle, one of before Berlin's midnight does not: asked of the moment, not of the last
  // candle, so a quiet market is right too (the critic, 26 Dec 2026: 230 of 8,870 closes, 765 of 4,250 quiet moments)
  const alive = (l) => l.stands && (!l.of || (!(l.running && O.inSession(moment, l.of)) && dayOf(l.seen) === dayOf(moment)));
  return all.filter(alive).flatMap((l) => {
    if (l.until == null || l.until > moment) return [{ name: l.name, p: l.p }];
    const big = PERIOD[l.name.slice(0, 2)], b = (bars[big] || []).findLast((c) => c.time + TF[big] <= moment);
    return b ? [{ name: l.name, p: l.side === "high" ? b.high : b.low }] : [];
  });
}
module.exports = { read, next, lines, met, dayOf, nextDay, TF, NAMES };
