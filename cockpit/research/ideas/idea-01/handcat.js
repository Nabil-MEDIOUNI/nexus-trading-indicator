// Phase 8 round 10 (docs/ideas/idea-01/rules.md, 2026-11-08 17:09): a few categories built by hand from understanding, the
// trader's theory. The stops and targets are measured on 2019 to 2023 only, the categories read once on 2024 to 2026.
//   D1: the sweep under 1 ATR, a 5m close back inside within 3 candles, the previous day's level not taken, BTC not at its own
//       same Asia level. D2: D1 and the sweep under 0.5 of a 4H internal leg that runs the trade's way.
//   A: a market at the change of character's close, the measured stop, the 1H internal leg's 0. B: the same, the Asia middle.
//   C: the stop past the 1H internal point, the 1H internal leg's 0. E: the entry after the second sweep fails (price past the
//      first sweep's extreme, then a 5m close back past it), the stop 0.1 ATR past the second extreme, the 1H internal leg's 0.
// The measured stop: past the entry by the 80th percentile of the worst move against it before the target, among the measure
// years' trades that reached the target. The trader's floor: a risk of 0.1 percent of the price or more.
//
// Run: node cockpit/research/ideas/idea-01/handcat.js
//   Writes docs/ideas/idea-01/round-p8-10.md
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");
const SR = require("./search.js");

const SETS = ["unseen", "learning", "sealed"], MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, DAY = 24 * 60 * MIN, AFTER = 6 * 60 * MIN;
const MEASURE_TO = "2023-12-31", FLOOR = 0.1, Q = 0.8;
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
// the first index at or after t: the 1m rows carry .time, the 5m and 15m rows from the history .t
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if ((bars[m].time ?? bars[m].t) < t) lo = m + 1; else hi = m; } return lo; };
const firstAt = (arr, v) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < v) lo = m + 1; else hi = m; } return lo < arr.length ? lo : -1; };
function atrAt(b15, t, n = 14) { const i = at(b15, t - M15 + 1); if (i < n + 1) return null; let s = 0; for (let k = i - n; k < i; k++) s += Math.max(b15[k].h - b15[k].l, Math.abs(b15[k].h - b15[k - 1].c), Math.abs(b15[k].l - b15[k - 1].c)); return s / n; }
const D1 = (f) => !!f && f["sweep depth"] && f["sweep depth"] !== "1 ATR or more" && f["5m close back inside within 3 candles"] === "yes" && f["took the previous day level too"] !== "yes" && f["BTC took its same Asia level"] !== "yes";
const D2 = (f, h) => D1(f) && !!h && h.way === "with" && (h.depth === "under 0.382" || h.depth === "0.382 to 0.5");
const quantile = (a, q) => { const v = a.slice().sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.floor(q * v.length))] : null; };

// the adverse move (in price) before the price first trades through the target, or null when it never does
function adverseBefore(P, side, p, target) {
  const k = firstAt(P.best, side === 1 ? target : -target);
  if (k < 0) return null;
  const w = k > 0 ? P.worst[k] : P.worst[0];
  return Math.max(0, side === 1 ? p + w : w - p);
}

function main() {
  const t0 = Date.now(), trades = [];
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  try {
    for (const set of SETS) {
      const dir = C.dataRoot(set), from = Date.parse(C.SETS[set].from + "T00:00:00Z"), to = Date.parse(C.SETS[set].to + "T00:00:00Z");
      const sil = JSON.parse(fs.readFileSync(path.join(dir, "silences.json"), "utf8"));
      const seq = new Map(lines(path.join(dir, "seqfacts.jsonl")).map((x) => [`${x.coin}|${x.day}|${x.path}`, x.f]));
      const htf = new Map(lines(path.join(dir, "htffib.jsonl")).map((x) => [`${x.coin}|${x.day}|${x.path}`, x.f]));
      const lev = new Map(lines(path.join(dir, "htf-paths.jsonl")).filter((x) => x.path === "5m" || x.path === "15m").map((x) => [`${x.coin}|${x.day}|${x.path}`, x]));
      const disc = new Map(lines(path.join(dir, "discover.jsonl")).map((d) => [`${d.coin}|${d.day}`, d]));
      for (const coin of C.COINS) {
        const cf = path.join(dir, `cases-${coin}.jsonl`);
        if (!fs.existsSync(cf)) continue;
        const cases = new Map(lines(cf).map((c) => [c.day, c]));
        const m1 = db.prepare("SELECT t,o,h,l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l }));
        const b5 = db.prepare("SELECT t,o,h,l,c FROM agg WHERE pair=? AND tf='5m' AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY);
        const b15 = db.prepare("SELECT t,h,l,c FROM agg WHERE pair=? AND tf='15m' AND t>=? AND t<? ORDER BY t").all(coin, from - 10 * DAY, to + 2 * DAY);
        for (const [k, p] of lev) {
          if (!k.startsWith(`${coin}|`)) continue;
          const f = seq.get(k), h = (htf.get(k) || {})["4h internal"], c = cases.get(p.day), d = disc.get(`${coin}|${p.day}`);
          if (!D1(f) || !c || !d || !(d.units && d.units.asiaRange > 0)) continue;
          const side = p.side, atr = atrAt(b15, p.closeAt);
          const lvl = (kind) => (p.levels.find((l) => l.kind === kind) || {}).price;
          const targets = { "1H internal 0": lvl("fib 1h 0"), "Asia middle": c.level + side * 0.5 * d.units.asiaRange, "London open": c.london && c.london.london_open };
          const base = { coin, day: p.day, year: p.day.slice(0, 4), side, tf: p.path, d2: D2(f, h), atr };
          // the market at the change of character's close
          const i0 = at(m1, p.closeAt);
          if (i0 < m1.length && m1[i0].time < p.londonEnd && atr > 0) {
            const e = m1[i0].open, P = SR.pathOf(m1, sil[coin] || [], i0, m1[i0].time, side);
            const adv = {}; for (const [n, T] of Object.entries(targets)) if (T != null && side * (T - e) > 0) adv[n] = adverseBefore(P, side, e, T);
            trades.push({ ...base, kind: "market", entry: e, fillAt: m1[i0].time, P, targets, adv, stopC: lvl("stop 1h internal") });
          }
          // the entry after the second sweep fails, on 5m candles closed inside London
          let j = at(b5, p.closeAt), x2 = null, done = false;
          for (; j < b5.length && b5[j].t + M5 <= p.londonEnd && !done; j++) {
            const b = b5[j];
            if (side * (p.extreme - (side === 1 ? b.l : b.h)) > 0) x2 = x2 == null ? (side === 1 ? b.l : b.h) : side === 1 ? Math.min(x2, b.l) : Math.max(x2, b.h);
            if (x2 != null && side * (b.c - p.extreme) > 0) {
              const i1 = at(m1, b.t + M5);
              if (i1 < m1.length && atr > 0) { const e = m1[i1].open; trades.push({ ...base, kind: "second sweep", entry: e, fillAt: m1[i1].time, P: SR.pathOf(m1, sil[coin] || [], i1, m1[i1].time, side), targets, stopE: x2 - side * 0.1 * atr }); }
              done = true;
            }
          }
        }
        console.log(`${set} ${coin}: ${trades.length} trades so far, ${Math.round((Date.now() - t0) / 1000)}s`);
      }
    }
  } finally { db.close(); }
  if (process.argv.includes("--second")) return second(trades);
  // the measure: the 80th percentile of the worst move before the target, in ATR, per timeframe, day reading and target
  const stopAtr = {};
  for (const tf of ["5m", "15m"]) for (const dd of ["D1", "D2"]) for (const n of ["1H internal 0", "Asia middle"]) {
    const v = trades.filter((t) => t.kind === "market" && t.tf === tf && (dd === "D1" || t.d2) && t.day <= MEASURE_TO && t.adv && t.adv[n] != null).map((t) => t.adv[n] / t.atr);
    stopAtr[`${tf}|${dd}|${n}`] = { q: quantile(v, Q), n: v.length };
  }
  // the test: the 16 categories on 2024 to 2026
  const cats = [];
  for (const tf of ["5m", "15m"]) for (const dd of ["D1", "D2"]) for (const cat of ["A", "B", "C", "E"]) {
    const n = cat === "B" ? "Asia middle" : "1H internal 0", out = [];
    for (const t of trades) {
      if (t.tf !== tf || (dd === "D2" && !t.d2) || t.day <= MEASURE_TO || (cat === "E") !== (t.kind === "second sweep")) continue;
      const T = t.targets[n], e = t.entry, side = t.side;
      if (T == null || !(side * (T - e) > 0)) continue;
      const stop = cat === "A" || cat === "B" ? e - side * stopAtr[`${tf}|${dd}|${n}`].q * t.atr : cat === "C" ? (t.stopC != null ? t.stopC - side * 0.05 * side * (e - t.stopC) : null) : t.stopE;
      if (stop == null || !(side * (e - stop) > 0) || (100 * side * (e - stop)) / e < FLOOR) continue;
      const o = SR.resolve(t.P, side, e, stop, T), risk = side * (e - stop);
      if (o.r !== "w" && o.r !== "l") continue;
      out.push({ ...t, P: null, w: o.r === "w" ? 1 : 0, R: o.r === "w" ? (side * (T - e)) / risk : o.R, tR: (side * (T - e)) / risk, mins: o.at ? (o.at - t.fillAt) / MIN : null });
    }
    cats.push({ name: `${tf} ${dd} ${cat}`, tf, dd, cat, n, trades: out });
  }
  report(cats, stopAtr);
}

// round 11 (rules.md 17:17): the entry after the second sweep with near targets, read on 2019 to 2023 and 2024 to 2026 apart
function second(trades) {
  const L = ["# Idea 1, round 11: the entry after the second sweep, near targets", "", "Written by `node cockpit/research/ideas/idea-01/handcat.js --second` (rules.md 2026-11-08 17:17). After the change of character, price goes past the first sweep's extreme, then a 5m candle closes back past it: a market at that close, the stop 0.1 ATR past the second extreme, the trader's floor. 16 categories, 16 tries.", "", "| Category | Years | Trades | A year | Win rate | Target in R | R a trade | Accounts at 1 percent | Closed within 5 min |", "|---|---|---|---|---|---|---|---|---|"];
  for (const tf of ["5m", "15m"]) for (const dd of ["D1", "D2"]) for (const tg of ["1R", "1.5R", "Asia middle", "London open"]) for (const [lab, lo, hi, yrs] of [["2019 to 2023", "2019", "2023-12-31", 5], ["2024 to 2026", "2024", "2026-12-31", 2.85]]) {
    const out = [];
    for (const t of trades) {
      if (t.kind !== "second sweep" || t.tf !== tf || (dd === "D2" && !t.d2) || t.day < lo || t.day > hi) continue;
      const e = t.entry, side = t.side, stop = t.stopE, risk = side * (e - stop);
      if (!(risk > 0) || (100 * risk) / e < FLOOR) continue;
      const T = tg === "1R" ? e + side * risk : tg === "1.5R" ? e + side * 1.5 * risk : t.targets[tg];
      if (T == null || !(side * (T - e) >= 0.3 * risk)) continue;
      const o = SR.resolve(t.P, side, e, stop, T);
      if (o.r !== "w" && o.r !== "l") continue;
      out.push({ fillAt: t.fillAt, w: o.r === "w" ? 1 : 0, R: o.r === "w" ? (side * (T - e)) / risk : o.R, tR: (side * (T - e)) / risk, mins: o.at ? (o.at - t.fillAt) / MIN : null });
    }
    const n = out.length, w = out.reduce((a, x) => a + x.w, 0), R = out.reduce((a, x) => a + x.R, 0), a = accounts(out);
    L.push(`| ${tf} ${dd} ${tg} | ${lab} | ${n} | ${Math.round(n / yrs)} | ${n ? ((100 * w) / n).toFixed(1) : ""} | ${n ? (out.reduce((s, x) => s + x.tR, 0) / n).toFixed(2) : ""} | ${n ? (R / n >= 0 ? "+" : "") + (R / n).toFixed(3) : ""} | ${a.p} passed, ${a.f} failed | ${n ? ((100 * out.filter((x) => x.mins != null && x.mins <= 5).length) / n).toFixed(0) : ""} percent |`);
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-11.md"), L.join("\n") + "\n");
  console.log(L.join("\n"));
}

function accounts(tr) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of tr.slice().sort((a, b) => a.fillAt - b.fillAt)) { const d = new Date(t.fillAt).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" }); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; eq += t.R; dl += Math.min(0, t.R); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return { p, f };
}

function report(cats, stopAtr) {
  const YRS = 2.85, raw = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/lab/trades.json"), "utf8")), all = Array.isArray(raw) ? raw : Object.values(raw.trades || raw);
  const locked = all.filter((t) => t.locked && !t.deletedAt && t.result && t.result.exit === "target" && t.entryTime && !(t.tags || []).includes("drawn by Claude"));
  const berlin = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
  const L = ["# Idea 1, round 10: a few categories built by hand from understanding", "", "Written by `node cockpit/research/ideas/idea-01/handcat.js` (rules.md 2026-11-08 17:09). The stops are measured on 2019 to 2023, the categories read once on 2024 to 2026-11-08. 16 categories, 16 tries. The trader's floor (a risk of 0.1 percent of the price or more).", "", "## The measured stops (the 80th percentile of the worst move before the target, among the 2019 to 2023 trades that reached it)", "", "| Timeframe and day reading | Target | Trades that reached it | Stop past the entry |", "|---|---|---|---|"];
  for (const [k, v] of Object.entries(stopAtr)) { const [tf, dd, n] = k.split("|"); L.push(`| ${tf} ${dd} | ${n} | ${v.n} | ${v.q == null ? "" : v.q.toFixed(2)} ATR |`); }
  L.push("", "## The categories on 2024 to 2026", "", "| Category | Trades | A year | Win rate | Target in R | R a trade | Accounts at 1 percent | Closed within 5 min | The trader's locked winners found |", "|---|---|---|---|---|---|---|---|---|");
  for (const c of cats) {
    const t = c.trades, n = t.length, w = t.reduce((s, x) => s + x.w, 0), R = t.reduce((s, x) => s + x.R, 0), a = accounts(t), tR = n ? t.reduce((s, x) => s + x.tR, 0) / n : 0;
    const found = locked.filter((l) => t.some((x) => x.coin === l.coin && x.day === berlin(l.entryTime) && x.side === l.side && x.w && Math.abs(x.fillAt - l.entryTime) <= 30 * MIN)).length;
    L.push(`| ${c.name} (${c.cat === "A" ? "measured stop, 1H internal 0" : c.cat === "B" ? "measured stop, Asia middle" : c.cat === "C" ? "past the 1H internal point, 1H internal 0" : "after the second sweep, 1H internal 0"}) | ${n} | ${Math.round(n / YRS)} | ${n ? (100 * w / n).toFixed(1) : ""} | ${tR.toFixed(2)} | ${n ? (R / n >= 0 ? "+" : "") + (R / n).toFixed(3) : ""} | ${a.p} passed, ${a.f} failed | ${n ? ((100 * t.filter((x) => x.mins != null && x.mins <= 5).length) / n).toFixed(0) : ""} percent | ${found} of ${locked.length} |`);
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-10.md"), L.join("\n") + "\n");
  console.log(L.join("\n"));
}

module.exports = { at, atrAt, adverseBefore, D1, D2 };
if (require.main === module) main();
