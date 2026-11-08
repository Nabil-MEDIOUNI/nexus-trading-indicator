// The facts never tested before phase 4 (docs/ideas/idea-01/rules.md, 2026-11-08 11:44), measured for every trade of a
// play3 setup on candles closed before its order, relative to the trade's side: the 1H and 4H RSI regime (Cardwell's
// ranges), the touch volume against its time of day, absorption at the touch, the turning leg's volume, the regime of the
// daily closes, the draw on liquidity, the trigger's displacement and body, SMT, the EMAs, a gap at the entry.
//
// Run: node cockpit/research/ideas/idea-01/context.js <setup>
//   Writes <data home>/idea-01/<set>/context-<setup>.jsonl, one line per trade (coin, day, the facts).
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, H1 = 60 * MIN, H4 = 4 * H1, DAY = 86400000, SETS = ["unseen", "learning", "sealed"];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].t < t) lo = m + 1; else hi = m; } return lo; };
const closedBy = (bars, tf, t) => at(bars, t - tf + 1); // the index after the last candle closed by t

function rsiSeries(closes, n = 14) {
  const out = new Array(closes.length).fill(null);
  let up = 0, dn = 0;
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1], u = Math.max(d, 0), w = Math.max(-d, 0);
    if (i <= n) { up += u / n; dn += w / n; if (i === n) out[i] = 100 - 100 / (1 + up / (dn || 1e-12)); continue; }
    up = (up * (n - 1) + u) / n; dn = (dn * (n - 1) + w) / n; out[i] = 100 - 100 / (1 + up / (dn || 1e-12));
  }
  return out;
}
// Cardwell's ranges: over the last 30 closed candles, held 40 or more is a bull range, held 60 or less a bear range
function regime(rsi, k) {
  const s = rsi.slice(Math.max(0, k - 30), k).filter((x) => x != null);
  if (s.length < 20) return "none";
  if (Math.min(...s) >= 40) return "up";
  if (Math.max(...s) <= 60) return "down";
  return "none";
}
function atr(b, k, n = 14) {
  if (k < n + 1) return null;
  let s = 0; for (let i = k - n; i < k; i++) s += Math.max(b[i].h - b[i].l, Math.abs(b[i].h - b[i - 1].c), Math.abs(b[i].l - b[i - 1].c));
  return s / n;
}
const rel = (v, side) => (v === "up" ? (side === 1 ? "with" : "against") : v === "down" ? (side === -1 ? "with" : "against") : "neither");

function main() {
  const setup = process.argv[2];
  for (const set of SETS) {
    const dir = C.dataRoot(set), trades = lines(path.join(dir, `play3-${setup}.jsonl`));
    if (!trades.length) continue;
    const cases = new Map();
    for (const coin of C.COINS) for (const c of lines(path.join(dir, `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
    const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
    const out = [];
    try {
      for (const coin of C.COINS) {
        const mine = trades.filter((t) => t.coin === coin); if (!mine.length) continue;
        const lo = Math.min(...mine.map((t) => t.orderAt)) - 40 * DAY, hi = Math.max(...mine.map((t) => t.orderAt)) + DAY;
        const agg = (tf) => db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, lo - 60 * DAY, hi);
        const b5 = agg("5m"), b15 = agg("15m"), b1h = agg("1h"), b4h = agg("4h"), b1d = agg("1d");
        const rsi1h = rsiSeries(b1h.map((b) => b.c)), rsi4h = rsiSeries(b4h.map((b) => b.c));
        // the mean volume of each 5m slot of the day, kept per day so the 20 days before a touch can be read
        const slot = (t) => Math.floor((t % DAY) / M5);
        for (const t of mine) {
          const c = cases.get(`${coin}|${t.day}`); if (!c) continue;
          const s = t.side, k1h = closedBy(b1h, H1, t.orderAt), k4h = closedBy(b4h, H4, t.orderAt), k15 = closedBy(b15, M15, t.orderAt), a15 = atr(b15, k15);
          // the touch's 5m candle against the same slot of the 20 days before
          const kt = at(b5, c.touchAt - (c.touchAt % M5)), tb = b5[kt];
          let volRel = null;
          if (tb && tb.t === c.touchAt - (c.touchAt % M5)) {
            const same = []; for (let d = 1; d <= 20; d++) { const j = at(b5, tb.t - d * DAY); if (b5[j] && b5[j].t === tb.t - d * DAY) same.push(b5[j].v); }
            const m = same.length ? same.reduce((x, y) => x + y, 0) / same.length : 0; volRel = m > 0 ? tb.v / m : null;
          }
          const absorption = volRel != null && a15 ? volRel >= 2 && tb.h - tb.l < 0.5 * a15 : null;
          // the regime of the last 20 daily closes: the net move over the sum of the moves
          const kd = closedBy(b1d, DAY, t.orderAt), dc = b1d.slice(Math.max(0, kd - 21), kd).map((b) => b.c);
          let eff = null, trendDir = null;
          if (dc.length >= 15) { let sum = 0; for (let i = 1; i < dc.length; i++) sum += Math.abs(dc[i] - dc[i - 1]); eff = sum > 0 ? Math.abs(dc[dc.length - 1] - dc[0]) / sum : 0; trendDir = dc[dc.length - 1] > dc[0] ? "up" : "down"; }
          const regimeFact = eff == null ? null : eff < 0.25 ? "range" : rel(trendDir, s) === "with" ? "trend with the trade" : "trend against it";
          // the draw on liquidity: the nearer of the last 1H and 4H swing highs and lows and the previous day's high and low
          const prevDay = b1d[kd - 1], hiSet = [], loSet = [];
          for (const [b, k] of [[b1h, k1h], [b4h, k4h]]) { const w = b.slice(Math.max(0, k - 12), k); if (w.length) { hiSet.push(Math.max(...w.map((x) => x.h))); loSet.push(Math.min(...w.map((x) => x.l))); } }
          if (prevDay) { hiSet.push(prevDay.h); loSet.push(prevDay.l); }
          const above = hiSet.filter((x) => x > t.entry).map((x) => x - t.entry), below = loSet.filter((x) => x < t.entry).map((x) => t.entry - x);
          const up = above.length ? Math.min(...above) : Infinity, dn = below.length ? Math.min(...below) : Infinity;
          const draw = up === dn ? null : (up < dn) === (s === 1) ? "with" : "against";
          // the trigger candle: the 5m candle closing at the order for 5m triggers, the 15m candle for 15m triggers
          const tf = t.setup === "R15" ? M15 : M5, bars = tf === M15 ? b15 : b5, kb = at(bars, t.orderAt - tf), cb = bars[kb] && bars[kb].t === t.orderAt - tf ? bars[kb] : null;
          const line = t.setup === "B0" ? t.entry : null;
          const disp = cb && a15 && line != null ? (s * (cb.c - line)) / a15 : cb && a15 ? (s * (cb.c - cb.o)) / a15 : null;
          const body = cb && cb.h > cb.l ? Math.abs(cb.c - cb.o) / (cb.h - cb.l) : null;
          const tr = c.trigger || {};
          out.push({
            coin, day: t.day, setup: t.setup,
            rsi1h: rel(regime(rsi1h, k1h), s), rsi4h: rel(regime(rsi4h, k4h), s),
            rsiVol: c.sweep && c.sweep.m5_rsi != null && volRel != null ? ((s === -1 ? c.sweep.m5_rsi : 100 - c.sweep.m5_rsi) >= 70 && volRel >= 2 ? "yes" : "no") : null,
            volRel: volRel == null ? null : volRel < 1 ? "under 1" : volRel < 2 ? "1 to 2" : volRel < 4 ? "2 to 4" : "4 or more",
            absorption: absorption == null ? null : absorption ? "yes" : "no",
            turnLeg: tr.turn_leg_vol_rel == null || t.setup !== "B0" ? null : tr.turn_leg_vol_rel < 1 ? "under 1" : "1 or more",
            regime: regimeFact, draw,
            displacement: disp == null ? null : disp < 0.25 ? "under 0.25" : "0.25 or more",
            body: body == null ? null : body < 0.5 ? "under 0.5" : "0.5 or more",
            smt: c.london && c.london.smt != null ? String(c.london.smt) : null,
            emas: tr.ema5_fast == null || t.setup !== "B0" ? null : tr.ema5_fast < 0 && tr.ema5_slow < 0 ? "both with" : "else",
            gap: tr.fvg_at_entry && t.setup === "B0" ? (tr.fvg_at_entry.where === "none" ? "no" : "yes") : null,
          });
        }
      }
    } finally { db.close(); }
    fs.writeFileSync(path.join(dir, `context-${setup}.jsonl`), out.map((x) => JSON.stringify(x)).join("\n") + "\n");
    console.log(`${setup} ${set}: ${out.length} trades with their facts`);
  }
}

if (require.main === module) main();
