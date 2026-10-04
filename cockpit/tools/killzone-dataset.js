#!/usr/bin/env node
// The killzone discovery data set (docs/cockpit.md 0.10, steps 1 and 2). Everything is read through the Nexus engine
// (engine/strategy-run.js: the swing and internal structure, sessions, period levels, EQH and EQL, FVG, order blocks, EMA; engine/
// conditions.js: RSI, volume, S/R channels, Liquidity Swings), only from what was known at each moment.
//   step 1  every killzone of every day: its range, the liquidity it took first, its direction against the killzone before it,
//           the hour before and after it, the 4H and 1H bias at its open and at its close
//   step 2  every sweep then CHoCH (Q3) inside a killzone, on 5m and 15m triggers: the context of Q2 at the killzone's open and at
//           the trade, the trade under both stop models (Q5), the target (Q6), the same-day exit (Q7), the result in R after fees
//   node cockpit/tools/killzone-dataset.js [COINS]   -> cockpit/data/lab/killzones.json, cockpit/data/lab/setups.json
"use strict";
const path = require("path"), fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const H = require("../research/lib/harness.js");
const B = require("./backtest.js");
const E = require("../engine/market.js");
const R = require("../engine/strategy-run.js");
const S = require("../engine/strategies.js");
const K = require("../engine/conditions.js");
const T = require("../engine/trade-state.js");
const SR = require("../engine/sr-channels.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, MS5 = 5 * MIN, TF_MS = { "5m": 5 * MIN, "15m": 15 * MIN };
const FEE = 0.0005; // taker a side (Q9)
const KZ = [["London", 2, 5], ["NYAM", 9.5, 11], ["NYPM", 13.5, 16]]; // New York hours, the Nexus windows
const nyOff = (t) => E.nyOffsetHours(t) * HOUR;
const nyDay = (t) => { const d = new Date(t - nyOff(t)); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const at = (day, h) => { const guess = day + h * HOUR; return guess + nyOff(guess); }; // New York wall time h on day -> UTC ms
const firstAt = (b, t) => { let lo = 0, hi = b.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b[m].time < t) lo = m + 1; else hi = m; } return lo; };
const rel = (v, dir) => (v === 0 || v === null || v === undefined ? 0 : v === dir ? 1 : -1);
const word = (r) => (r === 1 ? "with" : r === -1 ? "against" : "none");

// the 4H leg: the last two 4H swing points; premium or discount of a price against its 0.5
function leg4h(s) {
  const sw = s.recent("4h", (e) => e.kind === "swing", s.t - 60 * DAY, 2);
  if (sw.length < 2) return null;
  const hi = Math.max(sw[0].price, sw[1].price), lo = Math.min(sw[0].price, sw[1].price);
  return { hi, lo, half: (hi + lo) / 2 };
}
// valid 4H and 1H order blocks and FVGs with a direction, containing a price
function inPoi(s, price, dir) {
  for (const tf of ["4h", "1h"]) {
    const ended = new Set(s.recent(tf, (e) => e.kind === "ob-end" || e.kind === "fvg-end", s.t - 60 * DAY).map((e) => e.id.replace(/\|end$/, "")));
    if (s.recent(tf, (e) => (e.kind === "ob" || e.kind === "fvg") && e.dir === dir && !ended.has(e.id) && price >= e.lo && price <= e.hi, s.t - 30 * DAY).length) return tf;
  }
  return "none";
}

// the liquidity levels known at a state, with their kind (Q3)
function liquidity(s, prevKz) {
  const out = [];
  for (const l of S.levels(s)) {
    if (/FVG/.test(l.name)) continue;
    const kind = /^Asia/.test(l.name) ? "Asia" : /^(London|NYAM|NYLunch|NYPM)/.test(l.name) ? "session" : /^PD/.test(l.name) ? "PD" : /^P4H/.test(l.name) ? "P4H" : /^PW/.test(l.name) ? "PW" : /EQ[HL]$/.test(l.name) ? "EQ" : "swing";
    out.push({ price: l.price, side: /(low|L)$/.test(l.name) ? "low" : "high", kind, name: l.name });
  }
  if (prevKz) out.push({ price: prevKz.high, side: "high", kind: "prevKZ", name: `${prevKz.name} high` }, { price: prevKz.low, side: "low", kind: "prevKZ", name: `${prevKz.name} low` });
  return out;
}

// mode "sweep" (iteration 1): a wick beyond a level and the close back inside, then a CHoCH the other way; mode "break"
// (iteration 2): a candle that opened on the near side of a level closes beyond it, the trade goes the break's way at that close,
// stop "sweep" = beyond the break candle's other extreme, "leg" = beyond the killzone's extreme so far on the other side
function runCoin(db, coin, mode = "sweep") {
  const bars = B.load(db, coin), run = R.createRun({ coin, bars }), b5 = bars["5m"], b1d = bars["1d"];
  const killzones = [], setups = [];
  let prev = null;
  for (let day = nyDay(H.PERIOD.from); day < H.PERIOD.to; day += DAY) {
    for (const [name, h0, h1] of KZ) {
      const t0 = at(day, h0), t1 = at(day, h1);
      if (t0 < H.PERIOD.from || t1 > H.PERIOD.to) continue;
      const i0 = firstAt(b5, t0), i1 = firstAt(b5, t1), kb = b5.slice(i0, i1);
      if (kb.length < 0.5 * ((t1 - t0) / MS5)) { prev = null; continue; } // a gap in the candles (Kraken JTO has a trade in only about 30% of 5m periods)
      const s0 = run.stateAt(t0), s1 = run.stateAt(t1), atr1h = s0.atr("1h"), atrD = s0.atr("1d");
      if (!atr1h || !atrD) continue;
      const high = Math.max(...kb.map((c) => c.high)), low = Math.min(...kb.map((c) => c.low)), open = kb[0].open, close = kb[kb.length - 1].close;
      const dirK = Math.abs(close - open) >= 0.5 * (high - low) ? Math.sign(close - open) : 0;
      // the liquidity taken first inside the killzone
      const liq = liquidity(s0, prev);
      let first = null;
      for (const c of kb) { const l = liq.find((x) => (x.side === "high" ? c.high > x.price && x.price > open : c.low < x.price && x.price < open)); if (l) { first = l; break; } }
      const before = b5.slice(firstAt(b5, t0 - HOUR), i0), after = b5.slice(i1, firstAt(b5, t1 + HOUR));
      const kz = {
        coin, name, day, t0, window: H.windowOf(t0), group: H.groupOf(coin),
        rangeAtr: (high - low) / atr1h, dir: dirK, prevDir: prev ? prev.dir : null, prevName: prev ? prev.name : null,
        tookPrevHigh: prev ? high > prev.high : null, tookPrevLow: prev ? low < prev.low : null,
        firstTaken: first ? `${first.kind} ${first.side}` : "none",
        hourBefore: before.length ? (before[before.length - 1].close - before[0].open) / atr1h : null,
        hourAfter: after.length ? (after[after.length - 1].close - after[0].open) / atr1h : null,
        bias4hOpen: s0.bias("4h"), bias4hClose: s1.bias("4h"), bias1hOpen: s0.bias("1h"), bias1hClose: s1.bias("1h"),
        int1hOpen: s0.internal("1h"), int1hClose: s1.internal("1h"), int4hOpen: s0.internal("4h"),
        biasD: s0.bias("1d"), biasW: s0.bias("1w"),
      };
      killzones.push(kz);
      const thisKz = { name, high, low, dir: dirK };

      // step 2: every sweep then CHoCH inside this killzone
      for (const trigTf of ["5m", "15m"]) {
        const ms = TF_MS[trigTf], tb = bars[trigTf], j0 = firstAt(tb, t0), j1 = firstAt(tb, t1);
        let busyUntil = 0;
        for (let j = j0; j < j1; j++) {
          const c = tb[j];
          if (c.time < busyUntil) continue;
          const sOpen = run.stateAt(c.time);
          let lv, dir, ch, sweepExt, legExt;
          if (mode === "break") {
            lv = liquidity(sOpen, prev).filter((l) => (l.side === "high" ? c.open < l.price && c.close > l.price : c.open > l.price && c.close < l.price));
            if (!lv.length) continue;
            dir = lv[0].side === "high" ? 1 : -1;
            ch = run.stateAt(c.time + ms);
            sweepExt = dir === 1 ? c.low : c.high;
            const sofar = tb.slice(j0, j + 1);
            legExt = dir === 1 ? Math.min(...sofar.map((x) => x.low)) : Math.max(...sofar.map((x) => x.high));
          } else {
            lv = liquidity(sOpen, prev).filter((l) => (l.side === "high" ? c.high > l.price && c.close < l.price : c.low < l.price && c.close > l.price));
            if (!lv.length) continue;
            dir = lv[0].side === "high" ? -1 : 1;
            // the CHoCH the other way within 12 trigger candles, still inside the killzone
            let k = j; ch = null;
            for (; k < Math.min(j + 13, j1); k++) { const st = run.stateAt(tb[k].time + ms); if (S.trigger(st, trigTf, dir)) { ch = st; break; } }
            if (!ch) continue;
            const span = tb.slice(j, k + 1);
            sweepExt = dir === 1 ? Math.min(...span.map((x) => x.low)) : Math.max(...span.map((x) => x.high));
            const chEv = ch.recent(trigTf, (e) => e.kind === "choch" && e.knownAt === ch.t, ch.t, 1)[0];
            const legBars = bars["15m"].slice(firstAt(bars["15m"], Math.min(chEv ? chEv.pivotAt : c.time, c.time)), firstAt(bars["15m"], ch.t));
            legExt = legBars.length ? (dir === 1 ? Math.min(sweepExt, ...legBars.map((x) => x.low)) : Math.max(sweepExt, ...legBars.map((x) => x.high))) : sweepExt;
          }
          const entry = ch.candle(trigTf).close, atr = ch.atr(trigTf);
          if (!atr) continue;
          // the target levels (Q6): Nexus levels, the 4H leg's 0.5, the 1H S/R channel edges; within 1 Daily ATR
          const L4 = leg4h(ch), levels = S.levels(ch).concat(L4 ? [{ price: L4.half, name: "4H 0.5" }] : []);
          const h1 = ch.bars("1h"), srB = h1.list.slice(Math.max(0, h1.n - 400), h1.n);
          if (srB.length >= 300) for (const x of SR.srChannels(srB)) levels.push({ price: x.top, name: "S/R" }, { price: x.bottom, name: "S/R" });
          const dayEnd = at(nyDay(ch.t), 17);
          const trade = (ext) => {
            const stop = ext - dir * 0.1 * atr, risk = (entry - stop) * dir;
            if (!(risk > 0)) return null;
            let best = null;
            for (const l of levels) { const d = (l.price - entry) * dir; if (d >= 1.5 * risk && d <= atrD && (!best || d < (best.price - entry) * dir)) best = l; }
            if (!best) return { stop, risk, target: null };
            const i = firstAt(b5, ch.t), end = firstAt(b5, dayEnd), win = b5.slice(i, end);
            const res = T.resolveTrade({ dir, entry, stop, target: best.price, entryAt: ch.t, gross: true }, win, Infinity);
            const feeR = (2 * FEE * entry) / risk;
            if (res) return { stop, target: best.price, targetName: best.name, risk, plannedR: ((best.price - entry) * dir) / risk, R: res.rMultiple - feeR, exit: res.exit, mins: (res.resolvedTime - ch.t) / MIN };
            const last = win.length ? win[win.length - 1].close : entry;
            return { stop, target: best.price, targetName: best.name, risk, plannedR: ((best.price - entry) * dir) / risk, R: ((last - entry) * dir) / risk - feeR, exit: "time", mins: (dayEnd - ch.t) / MIN };
          };
          const trSweep = trade(sweepExt), trLeg = trade(legExt);
          const L4e = leg4h(s0);
          const cond = K.evaluate(ch, { side: dir, entry, stop: trSweep ? trSweep.stop : entry, target: trSweep && trSweep.target ? trSweep.target : entry, trigTf });
          setups.push({
            coin, kz: name, trigTf, t: ch.t, window: H.windowOf(ch.t), group: H.groupOf(coin), dir, entry,
            swept: lv[0].kind, sweptName: lv[0].name, sweepAt: c.time, chochMins: (ch.t - c.time - ms) / MIN,
            // context at the killzone's open (Q2), relative to the trade's direction
            ctx: {
              w: word(rel(s0.bias("1w"), dir)), d: word(rel(s0.bias("1d"), dir)),
              h4: word(rel(s0.bias("4h"), dir)), h1: word(rel(s0.bias("1h"), dir)),
              i4: word(rel(s0.internal("4h"), dir)), i1: word(rel(s0.internal("1h"), dir)),
              align: [s0.bias("4h"), s0.bias("1h")].filter((b) => b === dir).length,
              ema1h: word(rel(s0.ema("1h"), dir)), ema15: word(rel(ch.ema("15m"), dir)),
              zone4h: L4e ? ((s0.candle("5m").close - L4e.half) * dir < 0 ? "discount" : "premium") : "none",
              poi: inPoi(ch, entry, dir),
              prevKz: prev ? word(rel(prev.dir, dir)) : "none",
              hourBefore: kz.hourBefore === null ? "none" : kz.hourBefore * dir > 0.3 ? "with" : kz.hourBefore * dir < -0.3 ? "against" : "flat",
              firstTaken: kz.firstTaken,
              stopPct: trSweep ? ((trSweep.risk / entry) * 100 < 0.3 ? "<0.3" : (trSweep.risk / entry) * 100 < 0.6 ? "0.3-0.6" : (trSweep.risk / entry) * 100 < 1 ? "0.6-1" : ">1") : "none",
              dow: new Date(ch.t - nyOff(ch.t)).getUTCDay(),
            },
            cond, sweep: trSweep, leg: trLeg,
          });
          busyUntil = ch.t;
        }
      }
      prev = thisKz;
    }
  }
  return { killzones, setups };
}

function main() {
  const mode = process.env.LAB_MODE || "sweep", coins = process.argv[2] ? process.argv[2].split(",") : H.COINS;
  const db = new DatabaseSync(H.HISTORY, { readOnly: true }), outDir = path.join(__dirname, "..", "data", "lab");
  fs.mkdirSync(outDir, { recursive: true });
  let kzAll = [], suAll = [];
  for (const coin of coins) {
    const t0 = Date.now(), r = runCoin(db, coin, mode);
    kzAll = kzAll.concat(r.killzones); suAll = suAll.concat(r.setups);
    console.log(`${coin}: ${r.killzones.length} killzones, ${r.setups.length} setups (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  const tag = (mode === "break" ? "-break" : "") + (process.argv[2] ? "-" + coins.join("-") : "");
  fs.writeFileSync(path.join(outDir, `killzones${tag}.json`), JSON.stringify(kzAll));
  fs.writeFileSync(path.join(outDir, `setups${tag}.json`), JSON.stringify(suAll));
  console.log(`saved ${kzAll.length} killzones and ${suAll.length} setups`);
}
if (require.main === module) main();
module.exports = { runCoin, KZ };
