// Round 3 of idea 2, lesson L3 (rules.md 2026-11-06 17:08 point 4): the reversal later in London. A market at the open of the
// minute 30, 60 or 90 minutes after the touch minute, only when that minute opens beyond the level, inside London, the stop
// 0.05 A beyond the farthest price beyond the level since the touch, the targets 2R, the other Asia level and the next higher
// timeframe level. The same exploration player, random entry and big picture as round 2.
//
// Run: node cockpit/research/ideas/idea-02/round3.js discovery [--coins A,B]
//   Writes <root>/discovery/r3-trades-<coin>.jsonl.
"use strict";
const fs = require("fs");
const path = require("path");
const M = require("../../../engine/market.js");
const F = require("../lib/find.js");
const SIM = require("../lib/sim.js");
const R2 = require("./round2.js");
const C = require("./common.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, WEEK = 7 * DAY;
const R_LO = 1.2, R_HI = 5, MIN_RISK = 0.001, DELAYS = [30, 60, 90];
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const r3 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1e3) / 1e3);

// the delayed reversal's order: { at, ext } when the minute `delay` after the touch opens beyond the level inside London
function delayed(m1, ev, delay) {
  const T = ev.touchAt, t = T + delay * MIN, high = ev.side === "high", level = ev.level;
  if (t >= ev.london.end) return null;
  const i = at(m1, t);
  if (i >= m1.length || m1[i].time !== t) return null;
  if (!(high ? m1[i].open > level : m1[i].open < level)) return null;
  let ext = level;
  for (let k = at(m1, T); k < i; k++) ext = high ? Math.max(ext, m1[k].high) : Math.min(ext, m1[k].low);
  return { at: t, ext };
}

function main() {
  const args = process.argv.slice(2), ci = args.indexOf("--coins"), coins = ci >= 0 ? args.splice(ci, 2)[1].split(",") : M.WATCHLIST, set = args[0];
  if (!(["discovery", "early", "late"].includes(set) || (set === "heldout" && process.env.IDEA02_OPEN_HELDOUT === "once"))) { console.error("usage: node round3.js discovery [--coins A,B] (the sealed year with IDEA02_OPEN_HELDOUT=once)"); process.exit(2); }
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
      const t1 = Date.now(), key = (x) => x.day, evs = readLines(f).filter((x) => x.state === "event");
      const cases = new Map(readLines(path.join(dir, `cases-${coin}.jsonl`)).map((x) => [key(x), x]));
      const fwd = new Map(readLines(path.join(dir, `forward-${coin}.jsonl`)).map((x) => [key(x), x]));
      const c = F.load(db, coin, from, to), m1 = c.m1;
      const bW = db.prepare("SELECT t, o, h, l, c FROM agg WHERE pair=? AND tf='1w' AND t>=? AND t<? ORDER BY t").all(coin, from - 1500 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
      const S = { "1w": R2.series(bW, WEEK, "1w"), "1d": R2.series(c.b1d, DAY, "1d"), "4h": R2.series(c.b4h, 4 * HOUR, "4h"), "1h": R2.series(c.b1h, HOUR, "1h"), "15m": R2.series(c.b15, 15 * MIN, "15m"), "5m": R2.series(c.b5, 5 * MIN, "5m") };
      const vrows = db.prepare("SELECT t, v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 25 * DAY, to + 2 * DAY);
      const vt = Float64Array.from(vrows, (r) => r.t), vv = Float64Array.from(vrows, (r) => r.v || 0);
      const out = [];
      for (const ev of evs) {
        const cs = cases.get(key(ev)), fw = fwd.get(key(ev));
        if (!cs) continue;
        const T = ev.touchAt, end = ev.london.end, A = ev.asia.range, high = ev.side === "high", beyond = high ? 1 : -1, side = -beyond;
        const pic = R2.picture(S, T, beyond);
        pic["vol.asia"] = R2.volumeRel(vt, vv, ev.asia.start, ev.asia.end);
        pic["vol.london"] = T - ev.london.start >= 5 * MIN ? R2.volumeRel(vt, vv, ev.london.start, T) : null;
        const levels = cs.levels.map(([k, p]) => [k, p]).concat(R2.prevMonth(c.b1d, m1, T));
        const rm = fw && fw.random ? fw.random.at + MIN : null;
        for (const delay of DELAYS) {
          const d = delayed(m1, ev, delay);
          if (!d) continue;
          const fl = SIM.fillOf(m1, { at: d.at, kind: "market" }, side, end);
          if (!fl) continue;
          const stop = d.ext + beyond * 0.05 * A, risk = side * (fl.price - stop);
          if (!(risk >= fl.price * MIN_RISK)) continue;
          const targets = [["2R", fl.price + side * 2 * risk, 2, null]];
          const po = high ? ev.asia.low : ev.asia.high, ro = (side * (po - fl.price)) / risk;
          if (ro >= R_LO && ro <= R_HI) targets.push(["asiaOther", po, ro, "asiaOther"]);
          let best = null;
          for (const [k, p] of levels) { if (!R2.HTF.has(k)) continue; const rr = (side * (p - fl.price)) / risk; if (rr >= R_LO && rr <= R_HI && (!best || rr < best[2])) best = [k, p, rr]; }
          if (best) targets.push(["nextHTF", best[1], best[2], best[0]]);
          for (const [tname, tp, rr, tkind] of targets) {
            const res = SIM.play(m1, silences, fl, side, stop, tp);
            let rres = null;
            if (rm != null && rm < end) {
              const rf = SIM.fillOf(m1, { at: rm, kind: "market" }, side, end);
              if (rf) { const pct = risk / fl.price; rres = SIM.play(m1, silences, rf, side, rf.price * (1 - side * pct), rf.price * (1 + side * pct * rr)).result; }
            }
            out.push({ key: `rev.after${delay}|extreme|${tname}`, coin, day: ev.day, side: ev.side, dir: side, touchAt: T, londonEnd: end, signalAt: d.at, fillAt: fl.t, fill: fl.price, stop, target: tp, targetKind: tkind, R: r3(rr), ...res, random: rres, pic });
          }
        }
      }
      const file = path.join(dir, `r3-trades-${coin}.jsonl`);
      fs.writeFileSync(file + ".tmp", out.map((x) => JSON.stringify(x)).join("\n") + (out.length ? "\n" : ""));
      fs.renameSync(file + ".tmp", file);
      console.log(`${coin}: ${out.length} trades in ${((Date.now() - t1) / 1000).toFixed(1)}s`);
    }
  } finally { db.close(); }
}

if (require.main === module) main();
module.exports = { delayed };
