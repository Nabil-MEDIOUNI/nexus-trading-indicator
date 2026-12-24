// Two trades that are held for days, from what others measured on these coins (.claude/skills/blind-trial/references/features.md, "Two slower trades",
// 24 Dec 2026). On trial, no setup.
//
//   the state   up from a daily close over the 20 closes before it, until a daily close under the middle of the last 20 closes. That middle only rises
//               while the state lasts. Days are Kraken's, 00:00 UTC (Zarattini, Pagani, Barbon, "Catching Crypto Trends", 2025)
//   "trend"     at 08:00 Berlin, while up: buy the price. Stop one average day (ATR 14) below, target 2R. Buys alone
//   "weekend"   Monday 08:00 Berlin, the state up: a stop order a little over the high of Saturday and Sunday, off at 22:00. Stop at the middle of that
//               range, target 2R. Down is up turned over
//   orders({ bars, from, use: { way } }) -> the shape of lab/card.js
"use strict";
const C = require("./card.js"), { TF } = require("./reader.js");
const Q = TF["15m"], DAY = TF["1d"], OPEN = 8 * 60, SHUT = 22 * 60, LOOK = 20, PAST = 0.0005, R = 2;

// each closed day -> is the state up after its close
function states(days) {
  const out = [];
  let up = false, floor = -Infinity;
  days.forEach((d, i) => {
    if (i < LOOK) return out.push(false);
    const before = days.slice(i - LOOK, i).map((x) => x.close), last = days.slice(i - LOOK + 1, i + 1).map((x) => x.close), middle = (Math.max(...last) + Math.min(...last)) / 2;
    if (up) { floor = Math.max(floor, middle); if (d.close < floor) up = false; }
    else if (d.close > Math.max(...before)) { up = true; floor = middle; }
    out.push(up);
  });
  return out;
}

function buys(bars, from, use) {
  const low = bars["15m"], days = bars["1d"], up = states(days), size = C.atrs(days), out = [];
  for (let i = C.count(low, Q, from); i < low.length; i++) {
    const t = low[i].time + Q, k = C.count(days, DAY, t) - 1, price = low[i].close;
    if (C.minutes(t) !== OPEN || k < LOOK || !up[k]) continue;
    let entry = price, stop = price - size[k], range = null;
    if (use.way === "weekend") {
      const monday = t - (t % DAY);
      if (new Date(monday).getUTCDay() !== 1) continue;
      const two = low.filter((c) => c.time >= monday - 2 * DAY && c.time < monday);
      if (!two.length) continue;
      const hi = Math.max(...two.map((c) => c.high)), lo = Math.min(...two.map((c) => c.low));
      entry = hi + PAST * Math.abs(hi); stop = (hi + lo) / 2; range = [lo, hi];
      if (price >= entry) continue;
    }
    const risk = entry - stop;
    out.push({ t, price, way: use.way, dir: 1, line: entry, bias: { "1w": 0, "1d": 1, "4h": 0 }, until: t + (SHUT - OPEN) * 60000, facts: { range }, order: { entry, stop, target: entry + R * risk, r: R } });
  }
  return out;
}

const orders = ({ bars, from, use }) => {
  if (use.way === "trend") return buys(bars, from, use);
  const over = (x) => ({ time: x.time, open: -x.open, high: -x.low, low: -x.high, close: -x.close });
  const down = buys(Object.fromEntries(Object.entries(bars).map(([tf, l]) => [tf, l.map(over)])), from, use);
  const back = (o) => ({ ...o, price: -o.price, dir: -1, line: -o.line, bias: { ...o.bias, "1d": -1 }, facts: { range: [-o.facts.range[1], -o.facts.range[0]] }, order: { entry: -o.order.entry, stop: -o.order.stop, target: -o.order.target, r: R } });
  return [...buys(bars, from, use), ...down.map(back)].sort((x, y) => x.t - y.t);
};
module.exports = { orders, states };
