// The two halves of the Study days (LAB.md Step 4): the facts half, which the outcome sheets read, and the practice
// half, kept for the trader's blind practice in the replay. Cut once, before any outcome is read, by a seed kept here.
//
// Inside each Study week the seven Berlin dates are shuffled by the seed and the week's number, and the first four go to
// facts in one Study week, the first three in the next, so the halves stay even and both hold every weekday and every season.
// A date belongs to the week its Asia close falls in, as the map's part does (count.js). Every market of a date is in
// the same half. Pure, and the same answer every time.
//
//   halfOf(date, split) -> "facts" | "practice" | null (a date of no Study week)
"use strict";

const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const SPLIT = require(path.join(ROOT, "cockpit/tools/history-split.js"));
const { rng } = require(path.join(ROOT, "cockpit/tools/paths.js"));
const { clocksOf } = require("./clocks.js");

const SEED = 20261213; // decided once, on 13 December 2026, before any outcome of Step 4 was read
const DAY = 86400000, WEEK = 7 * DAY;

const weekOf = (t, split) => {
  const from = Date.parse(split.from);
  return Math.floor((t - from) / WEEK);
};

const cache = new Map();
function halfOf(date, split = SPLIT.load()) {
  const t = clocksOf(date).asia.to;
  if (SPLIT.partOf(t, split) !== "study") return null;
  const w = weekOf(t, split);
  if (!cache.has(w)) {
    // the dates whose Asia close falls in week w: from the day before its start to its end, those that land in it
    const start = Date.parse(split.from) + w * WEEK, dates = [];
    for (let d = start - DAY; d < start + WEEK + DAY; d += DAY) {
      const iso = new Date(d).toISOString().slice(0, 10);
      if (weekOf(clocksOf(iso).asia.to, split) === w) dates.push(iso);
    }
    const r = rng(SEED + w);
    for (let i = dates.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [dates[i], dates[j]] = [dates[j], dates[i]]; }
    // four and three by turns, by the week's place among the Study weeks
    const place = split.weeks.study.indexOf(new Date(start).toISOString().slice(0, 10));
    const take = place % 2 === 0 ? Math.ceil(dates.length / 2) : Math.floor(dates.length / 2);
    cache.set(w, new Set(dates.slice(0, take)));
  }
  return cache.get(w).has(date) ? "facts" : "practice";
}

module.exports = { halfOf, SEED };
