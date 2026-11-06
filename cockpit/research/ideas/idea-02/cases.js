// The case file of every event of idea 2 (rules.md 2026-11-06 15:17): everything the chart shows at the touch, what price
// did after it (the side that paid, the pullback and the level that held it, the move's end and the level it ended at), and
// the event's hindsight trade, a description only. Units in A, the event's Asia range.
//
// Run: node cockpit/research/ideas/idea-02/cases.js discovery [--coins A,B]
//   Writes <root>/discovery/cases-<coin>.jsonl. Never the sealed year in this step.
"use strict";
const fs = require("fs");
const path = require("path");
const M = require("../../../engine/market.js");
const Z = require("../../../engine/zones.js");
const L = require("../lib/levels.js");
const R = require("../lib/read.js");
const F = require("../lib/find.js");
const SW = require("../lib/swings.js");
const C = require("./common.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, HORIZON = 24 * HOUR, ZONE_BACK = 15 * DAY;
const PAY = 1.0, END_BACK = 0.5, NEAR = 0.05, NEAR_SIDE = 0.01;
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const r4 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4);

// every level the chart shows at the touch, as [kind, price] (rules.md 15:17 point 1)
function levelsAt(ev, zones, swings) {
  const high = ev.side === "high", level = ev.level, out = [["asiaLevel", level], ["asiaOther", high ? ev.asia.low : ev.asia.high]];
  const price = (pct, beyond) => level * (1 + ((high === beyond ? 1 : -1) * pct) / 100);
  for (const [kind, k] of Object.entries(ev.at.levels.kinds || {})) {
    if (k.nextBeyondPct != null) out.push([kind.replace(/(High|Low)$/, ""), price(k.nextBeyondPct, true)]);
    if (k.nextInsidePct != null) out.push([kind.replace(/(High|Low)$/, ""), price(k.nextInsidePct, false)]);
  }
  for (const [name, lv] of Object.entries(ev.at.near || {})) if (name.startsWith("pw") && lv && !lv.taken) out.push(["pw", lv.price]);
  for (const z of zones) out.push([`zone${z.tf}`, z.near]);
  for (const [name, v] of Object.entries(swings)) if (v != null && Number.isFinite(v)) out.push([name.replace(/(High|Low)$/, ""), v]);
  return out;
}

// the nearest supply and demand zone of each timeframe alive at T above and below price p (its edge facing p)
function zonesAt(ctx, obs, T, p) {
  const out = [];
  for (const [tf, list] of Object.entries(obs)) {
    let above = null, below = null;
    for (const z of list) {
      if (z.knownAt > T || z.knownAt < T - ZONE_BACK || !ctx.L.zoneAlive(z, T)) continue;
      if (z.lo > p && (!above || z.lo < above.lo)) above = z;
      if (z.hi < p && (!below || z.hi > below.hi)) below = z;
    }
    if (above) out.push({ tf, near: above.lo, far: above.hi, side: 1 });
    if (below) out.push({ tf, near: below.hi, far: below.lo, side: -1 });
  }
  return out;
}

// the nearest level of the list to price x within NEAR A, on x's far side from the move (dir) or on it
function heldBy(levels, x, dir, A) {
  let best = null;
  for (const [kind, p] of levels) {
    const far = dir * (x - p); // positive when p lies beyond x on the side the move left
    if (far < -NEAR_SIDE * A || far > NEAR * A) continue;
    if (!best || Math.abs(p - x) < Math.abs(best[1] - x)) best = [kind, p];
  }
  return best;
}
function endedAt(levels, x, A) {
  let best = null;
  for (const [kind, p] of levels) if (Math.abs(p - x) <= NEAR * A && (!best || Math.abs(p - x) < Math.abs(best[1] - x))) best = [kind, p];
  return best;
}

// what price did after the touch (rules.md 15:17 points 2 to 5)
function afterTouch(m1, silences, ev, levels) {
  const T = ev.touchAt, level = ev.level, A = ev.asia.range, beyond = ev.side === "high" ? 1 : -1, end = T + HORIZON;
  const s = R.silenceIn(silences, T, end), stop = s ? s[0] : end, i0 = at(m1, T);
  let paid = null, iPaid = -1;
  for (let i = i0; i < m1.length && m1[i].time < stop; i++) {
    const b = m1[i], up = b.high >= level + A * PAY, down = b.low <= level - A * PAY;
    if (!up && !down) continue;
    paid = up && down ? "both" : (up ? 1 : -1) === beyond ? "continuation" : "reversal";
    iPaid = i;
    break;
  }
  if (paid == null) {
    const last = m1.length && i0 < m1.length ? m1[Math.min(m1.length - 1, at(m1, stop) - 1)].time : null;
    return { paid: s ? "unknown" : last != null && last >= end - HOUR ? "none" : "unknown" };
  }
  if (paid === "both") return { paid };
  const dir = paid === "continuation" ? beyond : -beyond; // the move's way: 1 up, -1 down
  // the pullback: the farthest price against the move from the touch minute to the minute it paid
  let ext = level, extAt = T;
  for (let i = i0; i <= iPaid; i++) { const b = m1[i], p = dir === 1 ? b.low : b.high; if (dir * (p - ext) < 0) { ext = p; extAt = b.time; } }
  // the move's end: its running extreme until price comes back END_BACK A from it, within 24 hours
  let run = dir === 1 ? m1[iPaid].high : m1[iPaid].low, runAt = m1[iPaid].time, closed = false;
  for (let i = iPaid + 1; i < m1.length && m1[i].time < stop; i++) {
    const b = m1[i], fav = dir === 1 ? b.high : b.low, back = dir === 1 ? b.low : b.high;
    if (dir * (fav - run) > 0) { run = fav; runAt = b.time; }
    if (dir * (run - back) >= END_BACK * A) { closed = true; break; }
  }
  const held = heldBy(levels, ext, dir, A), ended = endedAt(levels, run, A);
  const entry = ext, stopP = (held ? held[1] : ext) - dir * NEAR * A, target = ended ? ended[1] : run;
  const risk = dir * (entry - stopP), reward = dir * (target - entry);
  return {
    paid,
    paidAt: m1[iPaid].time,
    pullback: { depth: r4((dir * (level - ext)) / A), at: extAt, minutes: Math.round((extAt - T) / MIN), heldBy: held ? held[0] : null, price: ext },
    move: { size: r4((dir * (run - level)) / A), at: runAt, minutes: Math.round((runAt - T) / MIN), endedAt: ended ? ended[0] : null, price: run, closed },
    hindsight: { entry, stop: stopP, target, R: risk > 0 ? r4(reward / risk) : null, entryInLondon: extAt < ev.london.end },
  };
}

function main() {
  const args = process.argv.slice(2), ci = args.indexOf("--coins"), coins = ci >= 0 ? args.splice(ci, 2)[1].split(",") : M.WATCHLIST, set = args[0];
  if (!(["discovery", "early", "late"].includes(set) || (set === "heldout" && process.env.IDEA02_OPEN_HELDOUT === "once"))) { console.error("usage: node cases.js discovery [--coins A,B] (the sealed year with IDEA02_OPEN_HELDOUT=once)"); process.exit(2); }
  const dir = C.dataRoot(set), [fromDay, toDay] = C.SETS[set], from = Date.parse(fromDay + "T00:00:00Z"), to = Date.parse(toDay + "T00:00:00Z");
  const silences = JSON.parse(fs.readFileSync(path.join(dir, "silences.json"), "utf8"));
  const readLines = (p) => fs.readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const { DatabaseSync } = require("node:sqlite");
  const H = require("../../../tools/data-home.js");
  const db = new DatabaseSync(H.historyDb(), { readOnly: true });
  try {
    for (const coin of coins) {
      const f = path.join(dir, `days-${coin}.jsonl`);
      if (!fs.existsSync(f)) continue;
      const t1 = Date.now(), evs = readLines(f).filter((x) => x.state === "event");
      const c = F.load(db, coin, from, to), ctx = L.prepare(c, from, to);
      const obs = { "15m": Z.obEvents(c.b15, "15m"), "1h": Z.obEvents(c.b1h, "1h"), "4h": Z.obEvents(c.b4h, "4h") };
      for (const k of Object.keys(obs)) obs[k] = obs[k].filter((z) => z.kind === "ob");
      const sw = { "5m": [c.b5, SW.swingPoints(c.b5), 5 * MIN], "15m": [c.b15, SW.swingPoints(c.b15), 15 * MIN], "1h": [c.b1h, SW.swingPoints(c.b1h), HOUR] };
      const rsi = { "5m": [c.b5, M.rsiSeries(c.b5, 14), 5 * MIN], "15m": [c.b15, M.rsiSeries(c.b15, 14), 15 * MIN], "1h": [c.b1h, M.rsiSeries(c.b1h, 14), HOUR] };
      const volQ = db.prepare("SELECT t, v FROM m1 WHERE pair=? AND t>=? AND t<=? ORDER BY t");
      const out = [];
      for (const ev of evs) {
        const T = ev.touchAt;
        const swings = {}, rsis = {};
        for (const [tf, [bars, s, ms]] of Object.entries(sw)) { const j = F.lastClosed(bars, ms, T); swings[`swing${tf}High`] = j >= 0 ? s.lastHigh[j] : null; swings[`swing${tf}Low`] = j >= 0 ? s.lastLow[j] : null; }
        for (const [tf, [bars, s, ms]] of Object.entries(rsi)) { const j = F.lastClosed(bars, ms, T); const v = j >= 0 ? (s[j] && s[j].value !== undefined ? s[j].value : s[j]) : null; rsis[tf] = Number.isFinite(v) ? r4(v) : null; }
        const rows = volQ.all(coin, T - HOUR, T), last = rows.length ? rows[rows.length - 1] : null, now = last && last.t === T ? last.v : null;
        const prev = rows.filter((x) => x.t < T).map((x) => x.v).sort((a, b) => a - b), med = prev.length ? prev[Math.floor(prev.length / 2)] : null;
        const zones = zonesAt(ctx, obs, T, ev.level), levels = levelsAt(ev, zones, swings);
        out.push({
          coin, day: ev.day, side: ev.side, touchAt: T, level: ev.level, A: ev.asia.range, londonEnd: ev.london.end,
          at: Object.assign({}, ev.at, { rsi: rsis, volRel: now == null || !(med > 0) ? null : r4(now / med), zones, swings }),
          levels: levels.map(([k, p]) => [k, p, r4(((ev.side === "high" ? 1 : -1) * (p - ev.level)) / ev.asia.range)]),
          after: afterTouch(c.m1, silences, ev, levels),
        });
      }
      const file = path.join(dir, `cases-${coin}.jsonl`);
      fs.writeFileSync(file + ".tmp", out.map((x) => JSON.stringify(x)).join("\n") + (out.length ? "\n" : ""));
      fs.renameSync(file + ".tmp", file);
      console.log(`${coin}: ${out.length} cases in ${((Date.now() - t1) / 1000).toFixed(1)}s`);
    }
  } finally { db.close(); }
}

if (require.main === module) main();
module.exports = { afterTouch, heldBy, endedAt, levelsAt, zonesAt };
