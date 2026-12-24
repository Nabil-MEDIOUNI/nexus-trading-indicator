// Levels and sessions at one moment, as Nexus draws them (concept 3 of the training, the plan: blind-trial skill, references/plans/levels.md).
// The names, prices and ends come from the overlay the chart itself paints, never from a count of our own. Added here is only what he needs
// live: which level is the nearest over and under price, every name it has, what ends it, and what the last candle did to it.
//   read({ tf, moment, bars: { "5m": [candle], "1h", "4h", "1d", "1w" } })   candles { time, open, high, low, close }, the open ones too
"use strict";
const O = require("../engine/nexus-overlay.js"), MIN = 60000, DAY = 1440 * MIN;
const TF = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": DAY, "1w": 7 * DAY };
const NAMES = Object.fromEntries(O.SETTINGS.sessions.map((s) => [s.key, s.name])), PERIOD = { P4: "4h", PD: "1d", PW: "1w" };

// when the running period of a level ends: the pair changes with the first candle after it. Weeks start on Monday
const turns = (kind, t) => { const span = TF[PERIOD[kind]], off = kind === "PW" ? 4 * DAY : 0; return Math.floor((t - off) / span) * span + off + span; };

// every line that stands at the last candle, and every session line that candle ended
function lines(bars, tf) {
  const c = bars[tf], last = c.at(-1), ov = O.overlay({ tfMin: TF[tf] / MIN, candles: c, h1: bars["1h"] || [], h4: bars["4h"] || [], d: bars["1d"] || [], w: bars["1w"] || [] });
  const out = ov.levels.map((l) => ({ name: l.text, side: l.text.endsWith("H") ? "high" : "low", p: l.y, from: l.t1, until: turns(l.text.slice(0, 2), last.time), stands: true }));
  let open = null;
  for (const s of O.SETTINGS.sessions) {
    const box = ov.sessions.boxes.find((b) => b.key === s.key); // the newest of its kind, the only one whose lines run on
    if (!box) continue;
    const on = O.inSession(last.time, s); if (on) open = s.key;
    for (const side of ["high", "low"]) {
      const l = ov.sessions.lines.find((x) => x.key === s.key && x.kind === side); // newest first
      const met = !on && (side === "high" ? last.high >= l.y : last.low <= l.y) && l.t2 === last.time;
      if (l.t2 !== last.time) continue; // it ended at an earlier candle
      out.push({ name: `${NAMES[s.key]} ${side}`, side, p: l.y, from: l.t1, until: null, stands: !met, running: on });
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
  const { list, open } = lines(shut, tf), last = shut[tf].at(-1), at = list.filter((l) => l.stands && !l.running);
  const pick = (s) => {
    const l = at.filter((x) => (x.p - last.close) * s > 0).sort((a, b) => (a.p - b.p) * s)[0];
    if (!l) return null;
    const same = at.filter((x) => x.p === l.p);
    return { p: l.p, names: same.map((x) => x.name).sort(), until: same.some((x) => x.until == null) ? null : Math.min(...same.map((x) => x.until)) };
  };
  return { over: pick(1), under: pick(-1), session: open, running: list.filter((l) => l.running).map(({ name, p }) => ({ name, p })), taken: list.filter((l) => !l.stands).map((l) => ({ name: l.name, p: l.p, how: met(l, last) })), all: list };
}
module.exports = { read, lines, met, TF, NAMES };
