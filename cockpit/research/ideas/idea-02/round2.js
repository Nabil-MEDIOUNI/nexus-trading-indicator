// Round 2 of idea 2 (IDEA_02_PROMPT.md section 5, rules.md 2026-11-06 17:02): the big picture of every event top down, the
// trader's trades inside London, every trade with its outcome, how far it ran each way, and its random entry.
//
// Run: node cockpit/research/ideas/idea-02/round2.js discovery [--coins A,B]
//   Reads days-<coin>.jsonl, cases-<coin>.jsonl, forward-<coin>.jsonl. Writes <root>/discovery/r2-trades-<coin>.jsonl.
"use strict";
const fs = require("fs");
const path = require("path");
const M = require("../../../engine/market.js");
const O = require("../../../engine/nexus-overlay.js");
const L = require("../lib/levels.js");
const F = require("../lib/find.js");
const SW = require("../lib/swings.js");
const SIM = require("../lib/sim.js");
const C = require("./common.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, WEEK = 7 * DAY;
const ST = O.SETTINGS;
const BUFFER = 0.0001, MIN_RISK = 0.001, R_LO = 1.2, R_HI = 5;
const HTF = new Set(["pd", "pw", "pm", "p4h", "fvg1h", "fvg4h", "fvg1d", "sr1h", "sr4h", "zone1h", "zone4h"]);
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const r3 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1e3) / 1e3);

// the series of one timeframe for the big picture
function series(bars, ms, tf) {
  const sw = M.swingStructureSeries(bars, tf === "1w" || tf === "1d" || tf === "4h" || tf === "1h" ? ST.swingLen : ST.lowerLen);
  return {
    bars, ms,
    swing: Array.from(sw, (x) => (x ? x.bias : 0)),
    internal: M.internalStructureSeries(bars, ST.cbLength).map((x) => (x ? x.state : 0)),
    ema: M.emaChannelSeries(bars, ST.emaSlow, ST.emaFast),
    atr: L.atrSeries(bars),
    pts: SW.swingPoints(bars),
  };
}

// the big picture at T, read with the event's beyond side (rules.md 17:02 point 1)
function picture(S, T, beyond) {
  const out = {};
  for (const [tf, s] of Object.entries(S)) {
    const j = F.lastClosed(s.bars, s.ms, T);
    if (j < 20) continue;
    const close = s.bars[j].close, atr = s.atr[j], hi = s.pts.lastHigh[j], lo = s.pts.lastLow[j];
    const w = (v) => (v === beyond ? "with" : v === -beyond ? "against" : "flat");
    out[`${tf}.swing`] = w(s.swing[j]);
    out[`${tf}.internal`] = w(s.internal[j]);
    out[`${tf}.ema`] = w(s.ema[j].state);
    // where price sits in the swing range, read toward the beyond side (1 at the beyond extreme)
    const pos = Number.isFinite(hi) && Number.isFinite(lo) && hi > lo ? (close - lo) / (hi - lo) : null;
    out[`${tf}.position`] = pos == null ? null : r3(beyond === 1 ? pos : 1 - pos);
    out[`${tf}.emaDist`] = atr > 0 ? r3((beyond * (close - s.ema[j].slow)) / atr) : null;
    out[`${tf}.move20`] = atr > 0 ? r3((beyond * (close - s.bars[j - 20].close)) / atr) : null;
  }
  return out;
}

// the previous month's high and low from the Daily candles, each untaken by T (no Daily candle closed since, nor a minute of
// today before T, reached it)
function prevMonth(b1d, m1, T) {
  const d = new Date(T), m0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), p0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1);
  let hi = -Infinity, lo = Infinity;
  for (const b of b1d) if (b.time >= p0 && b.time < m0) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); }
  if (!Number.isFinite(hi)) return [];
  const today = T - (T % DAY);
  let hiTaken = false, loTaken = false;
  for (const b of b1d) if (b.time >= m0 && b.time + DAY <= T) { if (b.high >= hi) hiTaken = true; if (b.low <= lo) loTaken = true; }
  for (let i = at(m1, today); i < m1.length && m1[i].time < T; i++) { if (m1[i].high >= hi) hiTaken = true; if (m1[i].low <= lo) loTaken = true; }
  const out = [];
  if (!hiTaken) out.push(["pm", hi]);
  if (!loTaken) out.push(["pm", lo]);
  return out;
}

// the volume of [a, b) and its median over the same window on the 20 days before
function volumeRel(vt, vv, a, b) {
  const sum = (x, y) => {
    let lo = 0, hi = vt.length, s = 0;
    while (lo < hi) { const m = (lo + hi) >> 1; if (vt[m] < x) lo = m + 1; else hi = m; }
    for (let i = lo; i < vt.length && vt[i] < y; i++) s += vv[i];
    return s;
  };
  const now = sum(a, b), past = [];
  for (let k = 1; k <= 20; k++) past.push(sum(a - k * DAY, b - k * DAY));
  past.sort((x, y) => x - y);
  const med = past[10];
  return med > 0 ? r3(now / med) : null;
}

// the first 15m candle closing beyond the level after the touch minute, closed by London's close
function firstClose15(b15, T, end, level, high) {
  for (let i = at(b15, T - 15 * MIN + 1); i < b15.length; i++) {
    const close = b15[i].time + 15 * MIN;
    if (close <= T) continue;
    if (close > end) return null;
    if (high ? b15[i].close > level : b15[i].close < level) return { at: close, close: b15[i].close };
  }
  return null;
}
// the first 5m change of character back inside after the touch minute, closed by London's close
function firstChoch5(chochs, T, end, dir) {
  for (const x of chochs) if (x.at > T && x.at <= end && x.dir === dir) return x;
  return null;
}

function main() {
  const args = process.argv.slice(2), ci = args.indexOf("--coins"), coins = ci >= 0 ? args.splice(ci, 2)[1].split(",") : M.WATCHLIST, set = args[0];
  if (!(["discovery", "early", "late"].includes(set) || (set === "heldout" && process.env.IDEA02_OPEN_HELDOUT === "once"))) { console.error("usage: node round2.js discovery [--coins A,B] (the sealed year with IDEA02_OPEN_HELDOUT=once)"); process.exit(2); }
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
      const t1 = Date.now(), key = (x) => x.day;
      const evs = readLines(f).filter((x) => x.state === "event");
      const cases = new Map(readLines(path.join(dir, `cases-${coin}.jsonl`)).map((x) => [key(x), x]));
      const fwd = new Map(readLines(path.join(dir, `forward-${coin}.jsonl`)).map((x) => [key(x), x]));
      const c = F.load(db, coin, from, to), m1 = c.m1;
      const bW = db.prepare("SELECT t, o, h, l, c FROM agg WHERE pair=? AND tf='1w' AND t>=? AND t<? ORDER BY t").all(coin, from - 1500 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
      const S = { "1w": series(bW, WEEK, "1w"), "1d": series(c.b1d, DAY, "1d"), "4h": series(c.b4h, 4 * HOUR, "4h"), "1h": series(c.b1h, HOUR, "1h"), "15m": series(c.b15, 15 * MIN, "15m"), "5m": series(c.b5, 5 * MIN, "5m") };
      const it5 = M.internalStructureSeries(c.b5, ST.cbLength), chochs = [];
      for (let i = 0; i < c.b5.length; i++) if (it5[i] && it5[i].event && it5[i].isChoch) chochs.push({ at: c.b5[i].time + 5 * MIN, dir: it5[i].dir, close: c.b5[i].close });
      const vrows = db.prepare("SELECT t, v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 25 * DAY, to + 2 * DAY);
      const vt = Float64Array.from(vrows, (r) => r.t), vv = Float64Array.from(vrows, (r) => r.v || 0);
      const out = [];
      for (const ev of evs) {
        const cs = cases.get(key(ev)), fw = fwd.get(key(ev));
        if (!cs) continue;
        const T = ev.touchAt, end = ev.london.end, level = ev.level, A = ev.asia.range, high = ev.side === "high", beyond = high ? 1 : -1;
        const pic = picture(S, T, beyond);
        pic["vol.asia"] = volumeRel(vt, vv, ev.asia.start, ev.asia.end);
        pic["vol.london"] = T - ev.london.start >= 5 * MIN ? volumeRel(vt, vv, ev.london.start, T) : null;
        const levels = cs.levels.map(([k, p]) => [k, p]).concat(prevMonth(c.b1d, m1, T));
        const sigs = [];
        const brk = firstClose15(c.b15, T, end, level, high);
        if (brk) {
          sigs.push({ family: "cont", entry: "break", at: brk.at, kind: "market", side: beyond });
          sigs.push({ family: "cont", entry: "retest", at: brk.at, kind: "limit", price: level, side: beyond });
        }
        const ch = firstChoch5(chochs, T, end, -beyond);
        if (ch) {
          sigs.push({ family: "rev", entry: "choch", at: ch.at, kind: "market", side: -beyond });
          sigs.push({ family: "rev", entry: "chochLimit", at: ch.at, kind: "limit", price: ch.close, side: -beyond });
        }
        const rm = fw && fw.random ? fw.random.at + MIN : null;
        for (const sg of sigs) {
          const side = sg.side, fl = SIM.fillOf(m1, sg, side, end);
          if (!fl) continue;
          // the sweep's extreme: the farthest price beyond the level from the touch to the signal
          let ext = level;
          for (let i = at(m1, T); i < m1.length && m1[i].time < sg.at; i++) ext = high ? Math.max(ext, m1[i].high) : Math.min(ext, m1[i].low);
          const sp = (tf) => { const s = S[tf], j = F.lastClosed(s.bars, s.ms, sg.at); return j >= 0 ? (side === 1 ? s.pts.lastLow[j] : s.pts.lastHigh[j]) : null; };
          const stops = [["swing15", sp("15m")], ["swing5", sp("5m")]];
          if (sg.family === "cont") stops.push(["asia", level - beyond * 0.1 * A]);
          else stops.push(["sweep", ext + beyond * 0.05 * A]);
          for (const [sname, raw] of stops) {
            if (raw == null || !Number.isFinite(raw)) continue;
            const stop = sname === "asia" || sname === "sweep" ? raw : raw - side * fl.price * BUFFER;
            const risk = side * (fl.price - stop);
            if (!(risk >= fl.price * MIN_RISK)) continue;
            const targets = [];
            let best = null;
            for (const [k, p] of levels) {
              if (!HTF.has(k)) continue;
              const rr = (side * (p - fl.price)) / risk;
              if (rr >= R_LO && rr <= R_HI && (!best || rr < best[2])) best = [k, p, rr];
            }
            if (best) targets.push(["nextHTF", best[1], best[2], best[0]]);
            if (sg.family === "rev") { const p = high ? ev.asia.low : ev.asia.high, rr = (side * (p - fl.price)) / risk; if (rr >= R_LO && rr <= R_HI) targets.push(["asiaOther", p, rr, "asiaOther"]); }
            targets.push(["2R", fl.price + side * 2 * risk, 2, null]);
            for (const [tname, tp, rr, tkind] of targets) {
              const res = SIM.play(m1, silences, fl, side, stop, tp);
              let rres = null;
              if (rm != null && rm < end) {
                const rf = SIM.fillOf(m1, { at: rm, kind: "market" }, side, end);
                if (rf) { const pct = risk / fl.price; rres = SIM.play(m1, silences, rf, side, rf.price * (1 - side * pct), rf.price * (1 + side * pct * rr)).result; }
              }
              out.push({ key: `${sg.family}.${sg.entry}|${sname}|${tname}`, coin, day: ev.day, side: ev.side, dir: side, touchAt: T, londonEnd: end, signalAt: sg.at, fillAt: fl.t, fill: fl.price, stop, target: tp, targetKind: tkind, R: r3(rr), ...res, random: rres, pic });
            }
          }
        }
      }
      const file = path.join(dir, `r2-trades-${coin}.jsonl`);
      fs.writeFileSync(file + ".tmp", out.map((x) => JSON.stringify(x)).join("\n") + (out.length ? "\n" : ""));
      fs.renameSync(file + ".tmp", file);
      console.log(`${coin}: ${evs.length} events, ${out.length} trades in ${((Date.now() - t1) / 1000).toFixed(1)}s`);
    }
  } finally { db.close(); }
}

if (require.main === module) main();
module.exports = { series, picture, prevMonth, volumeRel, firstClose15, firstChoch5, HTF };
