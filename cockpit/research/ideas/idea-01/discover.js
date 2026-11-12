// Phase 5 of idea 1, discovery (docs/ideas/idea-01/prompt.md section 10): every London touch of an untouched Asia level, 2019 to
// 2026, every coin. For each: every Nexus fact at the touch on every timeframe (the engine's state at the touch minute),
// oriented to the push (up on an Asia high, down on an Asia low), and everything that happened after it: which came first
// (the other Asia side, one Asia range further, or neither), how far and when each way, which levels were reached and in
// what order, which triggers formed and when, and the hindsight geometry (how far the sweep went, how much heat a stop
// needed). No rule, no filter, no setup.
//
// Run: node cockpit/research/ideas/idea-01/discover.js [set ...]
//   Writes <data home>/idea-01/<set>/discover.jsonl, one line per touch.
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");
const ES = require("../../../tools/entry-state.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR, AFTER = 3 * HOUR;
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].t < t) lo = m + 1; else hi = m; } return lo; };
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
function atrOf(b, k, n = 14) { if (k < n + 1) return null; let s = 0; for (let i = k - n; i < k; i++) s += Math.max(b[i].h - b[i].l, Math.abs(b[i].h - b[i - 1].c), Math.abs(b[i].l - b[i - 1].c)); return s / n; }
// a direction relative to the push: "with" the push, "against" it
const rel = (v, push) => (v === "up" || v === "bullish" || v === 1 ? (push === 1 ? "with" : "against") : v === "down" || v === "bearish" || v === -1 ? (push === -1 ? "with" : "against") : v == null ? null : "neither");

// the Nexus facts of one timeframe at the touch, oriented to the push, distances in ATR of 15m
function tfFacts(f, push, level, a15) {
  if (!f) return null;
  const d = (p) => (Number.isFinite(p) && a15 ? r2((push * (p - level)) / a15) : null); // + beyond the level the push's way
  const gapNear = (["above", "below"].map((k) => f.fvg[k]).filter(Boolean).map((z) => ({ dir: rel(z.dir, push), d: d(push === 1 ? (z.lo > level ? z.lo : z.hi) : (z.hi < level ? z.hi : z.lo)) })));
  return {
    swing: rel(f.swing.bias, push), internal: rel(f.internal.state, push),
    lastBreak: f.internal.lastBreak ? `${f.internal.lastBreak.kind} ${rel(f.internal.lastBreak.dir, push)}` : null,
    ema: rel(f.ema.state, push), rsi: f.rsi.value == null ? null : r2(push === 1 ? f.rsi.value : 100 - f.rsi.value),
    div: f.rsi.divergence ? rel(f.rsi.divergence.kind, push) : null,
    inGap: f.fvg.inside ? rel(f.fvg.inside.dir, push) : null, gaps: gapNear,
    liqAhead: f.liquidity[push === 1 ? "above" : "below"] ? d(f.liquidity[push === 1 ? "above" : "below"].price) : null,
    liqBehind: f.liquidity[push === 1 ? "below" : "above"] ? d(f.liquidity[push === 1 ? "below" : "above"].price) : null,
    inSR: f.sr.inside ? true : false,
    vol: f.volume ? r2(f.volume.lastVsAverage) : null, legs: f.volume && f.volume.legs ? `${rel(f.volume.legs.last, push)} ${r2(f.volume.legs.ratio)}` : null,
  };
}

function main() {
  const sets = process.argv.slice(2).length ? process.argv.slice(2) : ["unseen", "learning", "sealed"];
  for (const set of sets) {
    const dir = C.dataRoot(set), from = Date.parse(C.SETS[set].from), to = Date.parse(C.SETS[set].to);
    const p5 = new Map(), p15 = new Map(), cont = new Map();
    for (const p of lines(path.join(dir, "paths.jsonl"))) (p.path === "5m" ? p5 : p15).set(`${p.coin}|${p.day}`, p);
    for (const p of lines(path.join(dir, "cont-paths.jsonl"))) cont.set(`${p.coin}|${p.day}|${p.path}`, p);
    const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
    const out = [];
    try {
      for (const coin of C.COINS) {
        const cases = lines(path.join(dir, `cases-${coin}.jsonl`)).filter((c) => c.touchAt >= from && c.touchAt < to);
        if (!cases.length) continue;
        const t0 = Date.now(), evs = new Map(lines(path.join(dir, `days-${coin}.jsonl`)).filter((e) => e.state === "event").map((e) => [e.day, e]));
        const m1 = db.prepare("SELECT t,o,h,l,c,v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY);
        const agg = (tf, back) => db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, from - back * DAY, to + 2 * DAY);
        const b5 = agg("5m", 5), b15 = agg("15m", 10);
        for (const c of cases) {
          const ev = evs.get(c.day); if (!ev) continue;
          const push = c.side === "high" ? 1 : -1, L = c.level, T = c.touchAt, AR = ev.asia.range, end = c.londonEnd;
          const a15 = atrOf(b15, at(b15, T - M15 + 1)), a5 = atrOf(b5, at(b5, T - M5 + 1));
          if (!(AR > 0) || !a15 || !a5) continue;
          const st = ES.entryState(coin, T, L, undefined);
          // what happened after the touch, to London's close + 3 hours
          let pushMax = 0, pushAt = null, revMax = 0, revAt = null, first = null, firstAt = null, pushBeforeRev = 0, half = null, halfAt = null;
          const iEnd = at(m1, end + AFTER);
          for (let i = at(m1, T); i < iEnd; i++) {
            const b = m1[i], pu = push * ((push === 1 ? b.h : b.l) - L), rv = push * (L - (push === 1 ? b.l : b.h));
            if (pu > pushMax) { pushMax = pu; pushAt = b.t; }
            if (rv > revMax) { revMax = rv; revAt = b.t; }
            if (!half) { if (rv >= AR / 2) { half = "half an Asia range back first"; halfAt = b.t; } else if (pu >= AR / 2) { half = "half an Asia range further first"; halfAt = b.t; } }
            if (!first) { if (rv >= AR) { first = "the other Asia side first"; firstAt = b.t; pushBeforeRev = pushMax; } else if (pu >= AR) { first = "one Asia range further first"; firstAt = b.t; } }
          }
          // the same by London's close only
          let firstLondon = null;
          for (let i = at(m1, T); i < at(m1, end); i++) { const b = m1[i]; if (push * (L - (push === 1 ? b.l : b.h)) >= AR) { firstLondon = "the other Asia side"; break; } if (push * ((push === 1 ? b.h : b.l) - L) >= AR) { firstLondon = "one Asia range further"; break; } }
          // the levels reached in the reversal's way and in the push's way, in order (the case's map levels at its moment)
          const lonOpen = c.london.london_open, marks = [["London open", lonOpen], ["the other Asia side", push === 1 ? ev.asia.low : ev.asia.high]];
          for (const [k, v] of Object.entries(ev.at.near || {})) if (v && Number.isFinite(v.price) && !v.taken) marks.push([k, v.price]);
          const reached = [];
          for (const [name, price] of marks) {
            if (!Number.isFinite(price)) continue;
            const way = push * (price - L) > 0 ? "push" : "reversal";
            for (let i = at(m1, T); i < iEnd; i++) { const b = m1[i]; if (b.l <= price && price <= b.h) { reached.push({ name, way, min: Math.round((b.t - T) / MIN), dist: r2(Math.abs(price - L) / a15) }); break; } }
          }
          reached.sort((x, y) => x.min - y.min);
          const k5 = `${coin}|${c.day}`, r5 = p5.get(k5), r15 = p15.get(k5), cf = cont.get(`${k5}|first close`), cb = cont.get(`${k5}|break`);
          // the hindsight geometry: after the 5m change of character, the heat beyond the sweep extreme before the reversal
          // reached the other Asia side, in ATR of 15m
          let heat5 = null;
          if (r5 && first === "the other Asia side first" && firstAt > r5.closeAt) { let w = 0; for (let i = at(m1, r5.closeAt); i < at(m1, firstAt); i++) w = Math.max(w, push * ((push === 1 ? m1[i].h : m1[i].l) - r5.extreme)); heat5 = r2(Math.max(0, w) / a15); }
          out.push({
            coin, day: c.day, year: c.day.slice(0, 4), side: c.side, push, touchAt: T, minutesIn: c.london.minutes_in,
            units: { atr5: r2(a5), atr15: r2(a15), asiaRange: r2(AR), asiaInAtr15: r2(AR / a15) },
            day1: { story: c.week.story, dRange: c.week.d_range_rel, pdDir: rel(c.dayBefore.pd_dir, push), pdClosePos: c.dayBefore.pd_close_pos, asiaDir: rel(c.night.asia_dir, push), asiaRangeRel: c.night.asia_range_rel, asiaClosePos: c.night.asia_close_pos, asiaVol: c.night.asia_vol_rel },
            london: { openPos: c.london.london_open_pos, path: c.london.path_to_touch, coins: c.london.same_side_by_now, btcD: rel(c.london.btc_swing_d, push), btcH4: rel(c.london.btc_swing_h4, push), btcH1: rel(c.london.btc_swing_h1, push), smt: c.london.smt, touchVol: c.sweep.touch_vol_rel },
            nexus: Object.fromEntries(["5m", "15m", "1h", "4h", "1d", "1w"].map((tf) => [tf, tfFacts(st[tf], push, L, a15)])),
            happened: {
              half, halfMin: halfAt ? Math.round((halfAt - T) / MIN) : null, first, firstMin: firstAt ? Math.round((firstAt - T) / MIN) : null, firstLondon,
              pushMaxAtr15: r2(pushMax / a15), pushMaxAr: r2(pushMax / AR), pushMaxMin: pushAt ? Math.round((pushAt - T) / MIN) : null,
              revMaxAtr15: r2(revMax / a15), revMaxAr: r2(revMax / AR), revMaxMin: revAt ? Math.round((revAt - T) / MIN) : null,
              pushBeforeReversalAtr15: first === "the other Asia side first" ? r2(pushBeforeRev / a15) : null,
              reached: reached.slice(0, 8),
              trig5: r5 ? { min: r5.minutes, extremeAtr15: r2(push * (r5.extreme - L) / a15), lineAtr15: r2(push * (r5.line - L) / a15) } : null,
              trig15: r15 ? { min: r15.minutes } : null, firstClose: cf ? { min: cf.minutes } : null, break: cb ? { min: cb.minutes } : null,
              heatAfter5mTrigAtr15: heat5,
            },
          });
        }
        console.log(`${set} ${coin}: ${out.length} touches so far, ${Math.round((Date.now() - t0) / 1000)}s`);
      }
    } finally { db.close(); }
    fs.writeFileSync(path.join(dir, "discover.jsonl"), out.map((x) => JSON.stringify(x)).join("\n") + "\n");
    console.log(`${set}: ${out.length} touches read`);
  }
}

module.exports = { main };
if (require.main === module) main();
