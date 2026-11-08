// Phase 5 discovery, step 2 (docs/ideas/idea-03/rules.md, 2026-11-08 12:08): the trader's 5m reversal (B0) read at two
// moments. Part A: every loser that fell on a reversal day, read on the 1m candles: what killed it (the stop by a little,
// the target past where price turned, a late fill, the move against it in full), and where the stop, the target and the
// entry would have had to sit for it to win. Part B: every B0 trade's facts at the minute its 5m change of character
// closed (the time since the touch, the 15m turned or not, how far the push went, the turning leg's volume, the Nexus on
// every timeframe at that minute), split by the kind of day of discover.jsonl. Observations only.
//
// Run: node cockpit/research/ideas/idea-03/why5m.js
//   Writes docs/ideas/idea-03/discovery-trigger.md.
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");
const ES = require("../../../tools/entry-state.js");

const MIN = 60000, DAY = 86400000, SETS = ["unseen", "learning", "sealed"];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].t < t) lo = m + 1; else hi = m; } return lo; };
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const pc = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
const q = (a, p) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); return s.length ? r2(s[Math.floor(p * (s.length - 1))]) : null; };
const rel = (v, side) => (v === "up" || v === "bullish" ? (side === 1 ? "with" : "against") : v === "down" || v === "bearish" ? (side === -1 ? "with" : "against") : v == null ? null : "neither");
const KIND = { "half an Asia range back first": "reversal", "half an Asia range further first": "continuation" };

function main() {
  const disc = new Map(), trades = [], p15 = new Map(), cases = new Map();
  for (const s of SETS) {
    const dir = C.dataRoot(s);
    for (const x of lines(path.join(dir, "discover.jsonl"))) disc.set(`${x.coin}|${x.day}`, x);
    for (const p of lines(path.join(dir, "paths.jsonl"))) if (p.path === "15m") p15.set(`${p.coin}|${p.day}`, p);
    for (const coin of C.COINS) for (const c of lines(path.join(dir, `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
    for (const t of lines(path.join(dir, "play3-B0.jsonl"))) if (t.exit === "target" || t.exit === "stop") trades.push(t);
  }
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const lost = [], facts = [];
  try {
    for (const coin of C.COINS) {
      const mine = trades.filter((t) => t.coin === coin); if (!mine.length) continue;
      const lo = Math.min(...mine.map((t) => t.alertAt)) - DAY, hi = Math.max(...mine.map((t) => t.exitAt)) + 2 * DAY;
      const m1 = db.prepare("SELECT t,o,h,l,c,v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, lo, hi);
      for (const t of mine) {
        const x = disc.get(`${coin}|${t.day}`); if (!x) continue;
        const kind = KIND[x.happened.half] || "chop", s = t.side, risk = s * (t.entry - t.stop), a = x.units.atr15;
        // Part A: a loser on a reversal day
        if (kind === "reversal" && t.exit === "stop") {
          let mfe = 0, pierce = 0, after = false, best = 0;
          for (let i = at(m1, t.fillAt); i < at(m1, t.exitAt); i++) mfe = Math.max(mfe, (s * ((s === 1 ? m1[i].h : m1[i].l) - t.entry)) / risk);
          // after the stop: how far past it price went before it reached the trade's target, within 24 hours
          for (let i = at(m1, t.exitAt); i < at(m1, t.exitAt + DAY); i++) {
            const b = m1[i]; pierce = Math.max(pierce, (s * (t.stop - (s === 1 ? b.l : b.h))) / risk);
            best = Math.max(best, (s * ((s === 1 ? b.h : b.l) - t.entry)) / risk);
            if (s === 1 ? b.h >= t.target : b.l <= t.target) { after = true; break; }
          }
          const wait = (t.fillAt - t.orderAt) / MIN;
          const cause = mfe >= 1 ? "went 1R or more first, the target was further than where price turned" : after && pierce <= 0.5 ? "stopped by a little (half R or less past the stop), then the target" : after ? "stopped deep, then the target" : wait >= 20 ? "filled 20 minutes or more after the trigger, then stopped" : "went against in full";
          lost.push({ cause, mfe: r2(mfe), pierce: r2(pierce), targetR: t.targetR, wait: Math.round(wait), riskAtr: r2(risk / a) });
        }
        // Part B: the facts at the trigger's close
        const st = ES.entryState(coin, t.orderAt, t.entry, undefined), c = cases.get(`${coin}|${t.day}`), q15 = p15.get(`${coin}|${t.day}`);
        const f = { kind, won: t.exit === "target" };
        f["minutes from the touch to the trigger"] = (t.orderAt - t.alertAt) / MIN;
        f["the 15m turned before the trigger"] = q15 && q15.closeAt <= t.orderAt ? "yes" : "no";
        f["the push beyond the level before the trigger, ATR"] = c ? Math.abs(c.map.stop - c.level) / a : null;
        f["the risk, ATR"] = risk / a;
        f["the turning leg's volume against the sweep's"] = c && c.trigger ? c.trigger.turn_leg_vol_rel : null;
        f["the trigger's close past its line, R"] = c && c.trigger ? c.trigger.close_past_line_r : null;
        for (const tf of ["5m", "15m", "1h", "4h"]) { const g = st[tf]; if (!g) continue; f[`${tf} swing`] = rel(g.swing.bias, s); f[`${tf} internal`] = rel(g.internal.state, s); f[`${tf} ema`] = rel(g.ema.state, s); f[`${tf} rsi on the trade's side`] = g.rsi.value == null ? null : s === 1 ? g.rsi.value : 100 - g.rsi.value; f[`${tf} last break`] = g.internal.lastBreak ? `${g.internal.lastBreak.kind} ${rel(g.internal.lastBreak.dir, s)}` : null; }
        facts.push(f);
      }
    }
  } finally { db.close(); }
  const L = ["# Idea 3, phase 5: the 5m reversal at the moment of its trigger", "", "Written by `node cockpit/research/ideas/idea-03/why5m.js` on the trader's 5m trade (B0) on play_strict, 2019 to 7 November 2026, and the kinds of day of `discovery.md`. Observations only.", ""];
  L.push(`## A. The losers on reversal days: ${lost.length}`, "", "| What killed it | Losers | Share | Median best R before the stop | Median past the stop after (R) | Median target R | Median wait to the fill (min) |", "|---|---|---|---|---|---|---|");
  const causes = {}; for (const x of lost) (causes[x.cause] = causes[x.cause] || []).push(x);
  for (const [k, s] of Object.entries(causes).sort((a, b) => b[1].length - a[1].length)) L.push(`| ${k} | ${s.length} | ${pc(s.length, lost.length)} | ${q(s.map((x) => x.mfe), 0.5)} | ${q(s.map((x) => x.pierce), 0.5)} | ${q(s.map((x) => x.targetR), 0.5)} | ${q(s.map((x) => x.wait), 0.5)} |`);
  L.push("", "## B. Every trade's facts at the trigger, by the kind of day", "", "| Fact at the trigger | Bucket | Trades | Reversal day | Continuation day | Chop | Won |", "|---|---|---|---|---|---|---|");
  const bucket = (k, v) => { if (v == null) return null; if (typeof v !== "number") return String(v); if (/minutes/.test(k)) return v <= 30 ? "30 or less" : v <= 60 ? "31 to 60" : v <= 120 ? "61 to 120" : "over 120"; if (/rsi/.test(k)) return v < 40 ? "under 40" : v < 50 ? "40 to 50" : v < 60 ? "50 to 60" : "60 or more"; return v < 0.5 ? "under 0.5" : v < 1 ? "0.5 to 1" : v < 2 ? "1 to 2" : "2 or more"; };
  const keys = Array.from(new Set(facts.flatMap((f) => Object.keys(f)))).filter((k) => k !== "kind" && k !== "won");
  for (const k of keys) {
    const g = new Map(); for (const f of facts) { const b = bucket(k, f[k]); if (b == null) continue; (g.get(b) || g.set(b, []).get(b)).push(f); }
    for (const [b, s] of [...g.entries()].sort()) if (s.length >= 100) L.push(`| ${k} | ${b} | ${s.length} | ${pc(s.filter((f) => f.kind === "reversal").length, s.length)} | ${pc(s.filter((f) => f.kind === "continuation").length, s.length)} | ${pc(s.filter((f) => f.kind === "chop").length, s.length)} | ${pc(s.filter((f) => f.won).length, s.length)} |`);
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-03/discovery-trigger.md"), L.join("\n") + "\n");
  console.log(`A: ${lost.length} losers on reversal days, ${JSON.stringify(Object.fromEntries(Object.entries(causes).map(([k, v]) => [k, v.length])))} | B: ${facts.length} trades read at the trigger`);
}

if (require.main === module) main();
