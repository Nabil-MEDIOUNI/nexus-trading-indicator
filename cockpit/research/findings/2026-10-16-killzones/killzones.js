// How the killzones move on each other (D134; the trader, 2026-10-16: "how the New York session behaves within and beyond it,
// after it and before it, compared to levels and to other kill zones and how the nexus is showing at that moment ... New York
// could sweep the previous kill zone and just move the opposite way, or just continue moving ... it depends on Nexus, what volume
// is doing and ATR size ... learn from what London was doing"). On the Kraken history (cockpit/research/lib/harness.js: 5m candles
// 2022-07-01 to 2026-07-01, 15 coins, 4 yearly windows, coin groups A and B), the sessions on the New York clock as the chart
// draws them (engine/killzone-setups.js, the same module the Found list's finder runs).
//
// Objects. The killzones London (02:00 to 05:00 New York), New York AM (09:30 to 11:00) and New York PM (13:30 to 16:00). At a
// killzone's start, the levels standing (untaken since they were made, the Nexus rule): the highs and lows of the sessions before
// it within 30 hours (today's Asia, London, New York AM, New York lunch, yesterday's sessions) and the previous UTC day's. A take:
// the first 5m candle in the killzone that reaches the level. The unit: ATR(14) of the 1H candles closed before the take.
//
// Measures.
//   A1  take rate: the share of killzones that take a level of the kind, of those where it stood.
//   A2  after a take: reversal first (price 1 unit back through the level, the other way) against continuation first (1 unit
//       beyond it), from the take, to the end of the day; a candle doing both is left out. Baseline: distance-matched random
//       levels (the real level's distance from the killzone's open in units, put on a random day of the same coin and killzone,
//       same side), their first touch, the same measure.
//   A3  direction: the killzone's close against its open, the same direction as the killzone before it (Asia to London, London
//       to New York AM, New York AM to New York PM). Baseline: 50 percent.
//   A4  first side: of the killzones that take the previous killzone's high or low, the share whose first take is on the side
//       the previous killzone moved to. Baseline: 50 percent.
//   B   the two templates (killzone-setups.js template): reversal, the trader's London template (a 5m change of character the
//       other way within six candles of the take, the 0.5 entry, the stop just past the sweep, 1.5R), and continuation (a 5m
//       break in the take's direction within six candles, the 0.5 of the leg from the pullback, the stop past it, 1.5R); no
//       fill in the killzone's first 30 or last 10 minutes; the trade to its stop or target. Per killzone and level kind: trades
//       filled, won, expectancy in R (no fees, R only). Baseline: the same template on the random levels' touches.
//   C   conditions known at the take, on each template: c1 the Daily and 1H swing both with the trade, c2 the take candle's
//       volume at least 2 times the 20 before, c3 the day already stretched (the UTC day's range at the take at least 1 ATR(14)
//       of the Daily), c4 the killzone before it moved with the trade.
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  R1  A2: a level kind in a killzone reverses more than chance when reversal first minus its baseline is at least +3 points
//      pooled and in at least 3 of the 4 yearly windows; it continues more than chance at -3 points the same way. Robust when it
//      also holds in both coin groups. Kinds with fewer than 300 takes are reported, not judged.
//  R2  A3 and A4: a killzone follows the one before it (or turns against it) when the share is at least 55 percent (at most 45)
//      pooled and in all 4 windows.
//  R3  B: a template on a killzone and level kind is a candidate rule for the Found list when its expectancy is at least +0.10R
//      pooled over at least 100 filled trades, above 0 in at least 3 of the 4 windows, and at least +0.10R above the same template
//      on the random levels; robust when above 0 in both coin groups. The London row of the Asia high and low (the trader's own
//      template) is judged by the same rule, as the anchor.
//  R4  C: a condition improves a template when, with at least 50 trades, its expectancy beats the template's own by at least
//      +0.10R in at least 3 of the 4 windows and in both coin groups. Otherwise it is a hypothesis.
//  R5  Nothing unplanned becomes a rule: every other difference is a hypothesis, written as such. Comparisons are counted in the
//      output.
const path = require("path"), fs = require("fs");
const root = process.argv[2] || path.join(__dirname, "..", "..", "..", "..");
const H = require(path.join(root, "cockpit/research/lib/harness.js"));
const K = require(path.join(root, "cockpit/engine/killzone-setups.js"));
// KZ_DRY=COIN: the mechanics on one coin, nothing registered or written (never read for a verdict)
const DRY = process.env.KZ_DRY || null;
if (!DRY) H.register("killzones-on-each-other", __filename, { source: "kraken", period: "2022-07-01..2026-07-01" });

const MIN = H.MIN, HOUR = 60 * MIN, DAY = 24 * HOUR, rnd = H.rng(1610), C = H.cells();
const KZ = ["London", "NYAM", "NYPM"];
const PREV = { London: "Asia", NYAM: "London", NYPM: "NYAM" };
const kindOf = (lv) => (lv.key === "PD" ? "previous day" : `${lv.today ? "" : "yesterday's "}${K.NAME[lv.key]}`);
const keys = (name, t, coin) => { const w = H.windowOf(t), g = H.groupOf(coin); return [`${name}|${w}|${g}`, `${name}|${w}|*`, `${name}|all|${g}`, `${name}|all|*`]; };

// first to happen from candle i: 1 unit back through the level (reversal) or 1 unit beyond it (continuation), to the day's end
function a2(b5, i, p, high, unit) {
  const end = b5[i].time + DAY;
  for (let k = i; k < b5.length && b5[k].time < end; k++) {
    const b = b5[k], rev = high ? b.low <= p - unit : b.high >= p + unit, cont = high ? b.high >= p + unit : b.low <= p - unit;
    if (rev && cont) return null;
    if (rev) return 1;
    if (cont) return 0;
  }
  return null;
}

let comparisons = 0;
for (const coin of DRY ? [DRY] : H.COINS) {
  const b5 = H.load5m(coin); if (b5.length < 20000) { process.stderr.write(coin + "? "); continue; }
  const b1h = H.aggregate(b5, 60), b1d = H.aggregate(b5, 1440), atr1h = H.atrSeries(b1h), atr1d = H.atrSeries(b1d);
  const ctx = K.context(b5, b1h, { "1d": b1d }), boxes = K.sessionBoxes(b5), days = K.dayLevels(b5);
  const lastClosed = (bars, ms, t) => K.at(bars, t - ms + 1) - 1;
  const unitAt = (t) => { const k = lastClosed(b1h, HOUR, t); return k >= 0 ? atr1h[k] : null; };
  const byKz = {}; for (const x of boxes) (byKz[x.key] ||= []).push(x);
  const prevOf = (kz) => { const list = byKz[PREV[kz.key]] || []; let best = null; for (const x of list) if (x.end <= kz.start && kz.start - x.end < 20 * HOUR) best = x; return best; };
  const dir = (x) => { const i0 = K.at(b5, x.start), i1 = K.at(b5, x.end) - 1; return i1 > i0 ? Math.sign(b5[i1].close - b5[i0].open) : 0; };
  for (const name of KZ) {
    for (const kz of byKz[name] || []) {
      if (kz.start < H.PERIOD.from + 30 * DAY) continue;
      const i0 = K.at(b5, kz.start), i1 = K.at(b5, kz.end); if (i1 - i0 < 6) continue;
      const open = b5[i0].open, unit0 = unitAt(kz.start); if (!unit0) continue;
      const prev = prevOf(kz), pdir = prev ? dir(prev) : 0, kdir = dir(kz);
      // A3: the same direction as the killzone before
      if (prev && pdir && kdir) C.add(keys(`A3|${PREV[name]}>${name}`, kz.start, coin), (s) => { s.n = (s.n || 0) + 1; s.ok = (s.ok || 0) + (pdir === kdir ? 1 : 0); });
      const levels = K.kzLevels(kz, boxes, days, b5), evs = K.touches(kz, levels, b5);
      // A4: the first take of the previous killzone's high or low, on the side it moved to
      if (prev && pdir) {
        const mine = evs.filter((e) => e.level.box === prev).sort((a, z) => a.t - z.t)[0];
        if (mine) C.add(keys(`A4|${PREV[name]}>${name}`, kz.start, coin), (s) => { s.n = (s.n || 0) + 1; s.ok = (s.ok || 0) + ((mine.level.side === "high" ? 1 : -1) === pdir ? 1 : 0); });
      }
      for (const lv of levels) {
        const kind = kindOf(lv), ev = evs.find((e) => e.level === lv);
        C.add(keys(`A1|${name}|${kind}`, kz.start, coin), (s) => { s.n = (s.n || 0) + 1; s.ok = (s.ok || 0) + (ev ? 1 : 0); });
        if (!ev) continue;
        const unit = unitAt(ev.t); if (!unit) continue;
        // the random level at the same distance in units, a random day of the same coin and killzone, the same side
        const dist = Math.abs(lv.price - open) / unit0, other = byKz[name][Math.floor(rnd() * byKz[name].length)];
        const j0 = K.at(b5, other.start), u2 = unitAt(other.start);
        let rev0 = null, base = null;
        if (u2 && j0 < b5.length) {
          const p2 = b5[j0].open + (lv.side === "high" ? 1 : -1) * dist * u2, lv2 = { ...lv, price: p2, box: null };
          const ev2 = K.touches(other, [lv2], b5)[0];
          if (ev2) { const u3 = unitAt(ev2.t); if (u3) rev0 = a2(b5, ev2.i, p2, lv.side === "high", u3); base = ev2; }
        }
        const rev = a2(b5, ev.i, lv.price, lv.side === "high", unit);
        if (rev !== null && rev0 !== null) C.add(keys(`A2|${name}|${kind}`, ev.t, coin), (s) => { s.n = (s.n || 0) + 1; s.ok = (s.ok || 0) + rev; s.bn = (s.bn || 0) + 1; s.bok = (s.bok || 0) + rev0; });
        // B and C: the two templates on the take, and on the random level's touch
        for (const tpl of ["reversal", "continuation"]) {
          const p = K.template(ev, ctx, tpl), q = base ? K.template(base, ctx, tpl) : null;
          if (q && q.outcome.filled && q.outcome.exit) C.add(keys(`B0|${tpl}|${name}|${kind}`, ev.t, coin), (s) => { s.n = (s.n || 0) + 1; s.R = (s.R || 0) + q.outcome.R; s.w = (s.w || 0) + (q.outcome.exit === "target" ? 1 : 0); });
          if (!p || !p.outcome.filled || !p.outcome.exit) continue;
          const o = p.outcome, add = (k) => C.add(keys(k, ev.t, coin), (s) => { s.n = (s.n || 0) + 1; s.R = (s.R || 0) + o.R; s.w = (s.w || 0) + (o.exit === "target" ? 1 : 0); });
          add(`B|${tpl}|${name}|${kind}`);
          const d1 = K.stateAt(ctx, "1d", ev.t), h1 = K.stateAt(ctx, "1h", ev.t);
          if (d1 && h1 && d1.swing === p.side && h1.swing === p.side) add(`C1|${tpl}|${name}|${kind}`);
          const v20 = b5.slice(Math.max(0, ev.i - 20), ev.i).reduce((x, b) => x + (b.volume || 0), 0) / 20;
          if (v20 > 0 && (b5[ev.i].volume || 0) >= 2 * v20) add(`C2|${tpl}|${name}|${kind}`);
          const dk = lastClosed(b1d, DAY, ev.t), day0 = ev.t - (ev.t % DAY);
          let hi = -Infinity, lo = Infinity; for (let k = K.at(b5, day0); k <= ev.i; k++) { hi = Math.max(hi, b5[k].high); lo = Math.min(lo, b5[k].low); }
          if (dk >= 0 && atr1d[dk] && hi - lo >= atr1d[dk]) add(`C3|${tpl}|${name}|${kind}`);
          if (pdir === p.side) add(`C4|${tpl}|${name}|${kind}`);
        }
      }
    }
  }
  process.stderr.write(coin + " ");
}
process.stderr.write("\n");

// ---- the report
const S = C.S, W = [0, 1, 2, 3] /* the harness's yearly windows (windowOf) */, fmt = (x, d = 1) => (x == null || !Number.isFinite(x) ? "  -  " : x.toFixed(d));
const names = (pre) => [...new Set(Object.keys(S).filter((k) => k.startsWith(pre + "|") && k.endsWith("|all|*")).map((k) => k.slice(pre.length + 1, -6)))].sort();
const cell = (pre, n, w = "all", g = "*") => S[`${pre}|${n}|${w}|${g}`] || {};
const out = [], judged = { A2: [], A34: [], B: [], C: [] };
out.push("A1  take rate: share of killzones taking a standing level of the kind (n = killzones where it stood)");
for (const n of names("A1")) { const s = cell("A1", n); out.push(`    ${n.padEnd(40)} ${fmt((100 * s.ok) / s.n)}%  n ${s.n}`); }
out.push("", "A2  after a take: reversal first, real minus random (points); per window y1..y4; groups A, B");
for (const n of names("A2")) {
  const d = (w, g) => { const s = cell("A2", n, w, g); return s.n && s.bn ? (100 * s.ok) / s.n - (100 * s.bok) / s.bn : null; };
  const s = cell("A2", n), pooled = d("all", "*"), ws = W.map((w) => d(w, "*")), ga = d("all", "A"), gb = d("all", "B");
  comparisons++;
  let verdict = "reported only (under 300 takes)";
  if (s.n >= 300) {
    const rev = pooled >= 3 && ws.filter((x) => x != null && x >= 3).length >= 3, cont = pooled <= -3 && ws.filter((x) => x != null && x <= -3).length >= 3;
    verdict = rev ? `REVERSES more than chance${ga >= 3 && gb >= 3 ? ", robust" : ""}` : cont ? `CONTINUES more than chance${ga <= -3 && gb <= -3 ? ", robust" : ""}` : "no difference from chance";
  }
  judged.A2.push({ n, takes: s.n, real: (100 * s.ok) / s.n, base: (100 * s.bok) / s.bn, diff: pooled, windows: ws, A: ga, B: gb, verdict });
  out.push(`    ${n.padEnd(40)} real ${fmt((100 * s.ok) / s.n)}% random ${fmt((100 * s.bok) / s.bn)}%  diff ${fmt(pooled)} | ${ws.map((x) => fmt(x)).join(" ")} | A ${fmt(ga)} B ${fmt(gb)}  n ${s.n}  ${verdict}`);
}
out.push("", "A3  the same direction as the killzone before; A4  the first take on the side the killzone before moved to");
for (const pre of ["A3", "A4"]) for (const n of names(pre)) {
  const sh = (w, g) => { const s = cell(pre, n, w, g); return s.n ? (100 * s.ok) / s.n : null; };
  const ws = W.map((w) => sh(w, "*")), p = sh("all", "*");
  comparisons++;
  const verdict = p >= 55 && ws.every((x) => x != null && x >= 55) ? "FOLLOWS" : p <= 45 && ws.every((x) => x != null && x <= 45) ? "TURNS AGAINST" : "no rule";
  judged.A34.push({ measure: pre, n, share: p, windows: ws, count: cell(pre, n).n, verdict });
  out.push(`    ${pre} ${n.padEnd(20)} ${fmt(p)}% | ${ws.map((x) => fmt(x)).join(" ")}  n ${cell(pre, n).n}  ${verdict}`);
}
out.push("", "B   the templates: filled trades, win rate, expectancy R pooled, per window, groups; the random levels' expectancy");
for (const n of names("B")) {
  const e = (w, g, pre = "B") => { const s = cell(pre, n, w, g); return s.n ? s.R / s.n : null; };
  const s = cell("B", n), pooled = e("all", "*"), ws = W.map((w) => e(w, "*")), base = e("all", "*", "B0"), ga = e("all", "A"), gb = e("all", "B");
  comparisons++;
  const cand = s.n >= 100 && pooled >= 0.1 && ws.filter((x) => x != null && x > 0).length >= 3 && base != null && pooled - base >= 0.1;
  const verdict = cand ? `CANDIDATE${ga > 0 && gb > 0 ? ", robust" : ""}` : s.n < 100 ? "too few" : "not a candidate";
  judged.B.push({ n, trades: s.n, win: (100 * s.w) / s.n, R: pooled, windows: ws, random: base, A: ga, B: gb, verdict });
  out.push(`    ${n.padEnd(52)} n ${String(s.n).padStart(5)}  win ${fmt((100 * s.w) / s.n, 0)}%  R ${fmt(pooled, 3)} | ${ws.map((x) => fmt(x, 2)).join(" ")} | random ${fmt(base, 3)} | A ${fmt(ga, 2)} B ${fmt(gb, 2)}  ${verdict}`);
}
out.push("", "C   conditions on the templates (each against the template's own expectancy)");
for (const pre of ["C1", "C2", "C3", "C4"]) for (const n of names(pre)) {
  const e = (p, w, g) => { const s = cell(p, n, w, g); return s.n ? s.R / s.n : null; };
  const s = cell(pre, n), d = (w, g) => { const a = e(pre, w, g), b = e("B", w, g); return a != null && b != null ? a - b : null; };
  const ws = W.map((w) => d(w, "*")), ga = d("all", "A"), gb = d("all", "B");
  comparisons++;
  const better = s.n >= 50 && ws.filter((x) => x != null && x >= 0.1).length >= 3 && ga >= 0.1 && gb >= 0.1;
  judged.C.push({ condition: pre, n, trades: s.n, R: e(pre, "all", "*"), lift: d("all", "*"), windows: ws, A: ga, B: gb, verdict: better ? "IMPROVES" : "hypothesis" });
  if (s.n >= 50) out.push(`    ${pre} ${n.padEnd(52)} n ${String(s.n).padStart(5)}  R ${fmt(e(pre, "all", "*"), 3)}  lift ${fmt(d("all", "*"), 3)} | ${ws.map((x) => fmt(x, 2)).join(" ")} | A ${fmt(ga, 2)} B ${fmt(gb, 2)}  ${better ? "IMPROVES" : "hypothesis"}`);
}
out.push("", `Comparisons judged: ${comparisons}. Conditions with under 50 trades are left out of the table above (kept in the JSON).`);
const text = out.join("\n");
if (DRY) { console.log(text); process.exit(0); }
fs.writeFileSync(path.join(__dirname, "killzones.output.txt"), text + "\n");
fs.writeFileSync(path.join(__dirname, "killzones.json"), JSON.stringify({ judged, cells: S }, null, 0));
H.record("killzones-on-each-other", { comparisons, candidates: judged.B.filter((x) => x.verdict.startsWith("CANDIDATE")).map((x) => x.n), A2: judged.A2.filter((x) => !x.verdict.startsWith("no") && !x.verdict.startsWith("reported")).map((x) => `${x.n}: ${x.verdict}`), A34: judged.A34.filter((x) => x.verdict !== "no rule").map((x) => `${x.measure} ${x.n}: ${x.verdict}`), C: judged.C.filter((x) => x.verdict === "IMPROVES").map((x) => `${x.condition} ${x.n}`) });
console.log(text);
