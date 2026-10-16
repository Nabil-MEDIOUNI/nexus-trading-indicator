// The trader's killzone checklist in New York (D134; docs/trading-rules.md "Step by step"; the trader, 2026-10-16: "I didn't like
// many of the New York AM trades that you found ... I think you can find better facts ... the nexus indicator and all time frames").
// The first study (killzones.js) judged the bare templates; this one judges the checklist as the Found list's finder runs it
// (engine/killzone-setups.js newYork): the Daily and 4H swing agree, the 5m swing with them, the first side of the previous
// killzone's high or low taken (New York AM: London's, New York PM: New York AM's), the close says continuation or reversal, the
// trade only with the bias, a closed 5m CHoCH or BOS within six candles, the 0.5 entry, the stop past the swept or pullback
// extreme, 1.5R, no fill in the first 30 or last 10 minutes. Kraken history, 5m candles 2022-07-01 to 2026-07-01, 15 coins, 4
// yearly windows, coin groups A and B (cockpit/research/lib/harness.js).
//
// Measures, per killzone (New York AM, New York PM) and kind (reversal, continuation): filled trades, won, expectancy in R.
//   Q1  the checklist as the finder runs it.
//   Q2  the same with step 7, level backed: the swept price is the previous 4H high or low.
//   Q3  the same with the 1H EMA channel not against the trade (the killzone system's New York AM check).
//   Baseline: the same gates (bias, structure, the close, the trigger, the entry, the stop, the target) at a random level, the
//   real level's distance from the killzone's open in 1H ATR units on a random day of the same coin and killzone, same side.
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  K1  The checklist (Q1) on a killzone and kind is a candidate rule when its expectancy is at least +0.10R pooled over at least 100
//      filled trades, above 0 in at least 3 of the 4 windows, and at least +0.10R above its random-level baseline; robust when
//      above 0 in both coin groups.
//  K2  Q2 or Q3 improves the checklist when, with at least 50 trades, it beats Q1's expectancy by at least +0.10R in at least 3 of
//      the 4 windows and in both coin groups. Otherwise a hypothesis.
//  K3  Nothing unplanned becomes a rule. Comparisons: 4 (K1) plus 8 (K2) = 12.
const path = require("path"), fs = require("fs");
const root = process.argv[2] || path.join(__dirname, "..", "..", "..", "..");
const H = require(path.join(root, "cockpit/research/lib/harness.js"));
const K = require(path.join(root, "cockpit/engine/killzone-setups.js"));
const M = require(path.join(root, "cockpit/engine/market.js"));
const DRY = process.env.KZ_DRY || null;
if (!DRY) H.register("killzone-checklist-new-york", __filename, { source: "kraken", period: "2022-07-01..2026-07-01" });

const MIN = H.MIN, HOUR = 60 * MIN, DAY = 24 * HOUR, rnd = H.rng(1617), C = H.cells();
const keys = (name, t, coin) => { const w = H.windowOf(t), g = H.groupOf(coin); return [`${name}|${w}|${g}`, `${name}|${w}|*`, `${name}|all|${g}`, `${name}|all|*`]; };
const PREV = { NYAM: "London", NYPM: "NYAM" };

for (const coin of DRY ? [DRY] : H.COINS) {
  const b5 = H.load5m(coin); if (b5.length < 20000) { process.stderr.write(coin + "? "); continue; }
  const b1h = H.aggregate(b5, 60), b4h = H.aggregate(b5, 240), b1d = H.aggregate(b5, 1440), atr1h = H.atrSeries(b1h);
  const ema1h = M.emaChannelSeries(b1h, 14, 8);
  const ctx = K.context(b5, b1h, { "4h": b4h, "1d": b1d }), boxes = K.sessionBoxes(b5), days = K.dayLevels(b5);
  const unitAt = (t) => { const k = K.at(b1h, t - HOUR + 1) - 1; return k >= 0 ? atr1h[k] : null; };
  const emaAt = (t) => { const k = K.at(b1h, t - HOUR + 1) - 1; return k >= 0 ? ema1h[k].state : null; };
  const byKz = {}; for (const x of boxes) (byKz[x.key] ||= []).push(x);
  for (const name of ["NYAM", "NYPM"]) {
    for (const kz of byKz[name] || []) {
      if (kz.start < H.PERIOD.from + 40 * DAY) continue;
      const i0 = K.at(b5, kz.start); if (K.at(b5, kz.end) - i0 < 6) continue;
      const open = b5[i0].open, unit0 = unitAt(kz.start); if (!unit0) continue;
      const levels = K.kzLevels(kz, boxes, days, b5).filter((lv) => lv.key === PREV[name] && lv.today);
      for (const ev of K.touches(kz, levels, b5)) {
        const add = (pre, p, t) => C.add(keys(`${pre}|${name}|${p.kind}`, t, coin), (s) => { s.n = (s.n || 0) + 1; s.R = (s.R || 0) + p.outcome.R; s.w = (s.w || 0) + (p.outcome.exit === "target" ? 1 : 0); });
        const p = K.newYork(ev, ctx);
        if (p && p.outcome.filled && p.outcome.exit) {
          add("Q1", p, ev.t);
          if (p.backed) add("Q2", p, ev.t);
          const e = emaAt(ev.t); if (e !== null && e !== -p.side) add("Q3", p, ev.t);
        }
        // the baseline: the same gates at a random level (its box is a copy that only it touches, so the first side holds)
        const lv = ev.level, other = byKz[name][Math.floor(rnd() * byKz[name].length)], j0 = K.at(b5, other.start), u2 = unitAt(other.start);
        if (!u2 || j0 >= b5.length) continue;
        const dist = Math.abs(lv.price - open) / unit0, p2 = b5[j0].open + (lv.side === "high" ? 1 : -1) * dist * u2;
        const box2 = lv.side === "high" ? { high: p2, low: -Infinity } : { high: Infinity, low: p2 };
        const lv2 = Object.assign({}, lv, { price: p2, box: box2 });
        const ev2 = K.touches(other, [lv2], b5)[0];
        if (!ev2) continue;
        const q = K.newYork(Object.assign({}, ev2, { kz: other }), ctx);
        if (q && q.outcome.filled && q.outcome.exit) add("B", q, ev.t);
      }
    }
  }
  process.stderr.write(coin + " ");
}
process.stderr.write("\n");

const S = C.S, W = [0, 1, 2, 3], fmt = (x, d = 3) => (x == null || !Number.isFinite(x) ? "  -  " : x.toFixed(d));
const e = (pre, n, w = "all", g = "*") => { const s = S[`${pre}|${n}|${w}|${g}`]; return s && s.n ? s.R / s.n : null; };
const nOf = (pre, n) => (S[`${pre}|${n}|all|*`] || {}).n || 0;
const out = [], judged = [];
for (const n of ["NYAM|reversal", "NYAM|continuation", "NYPM|reversal", "NYPM|continuation"]) {
  const q1 = e("Q1", n), ws = W.map((w) => e("Q1", n, w)), base = e("B", n), cand = nOf("Q1", n) >= 100 && q1 >= 0.1 && ws.filter((x) => x != null && x > 0).length >= 3 && base != null && q1 - base >= 0.1;
  const verdict = cand ? `CANDIDATE${e("Q1", n, "all", "A") > 0 && e("Q1", n, "all", "B") > 0 ? ", robust" : ""}` : nOf("Q1", n) < 100 ? "too few" : "not a candidate";
  judged.push({ n, measure: "Q1", trades: nOf("Q1", n), R: q1, windows: ws, random: base, verdict });
  out.push(`Q1 ${n.padEnd(20)} n ${String(nOf("Q1", n)).padStart(5)}  win ${fmt(100 * ((S[`Q1|${n}|all|*`] || {}).w || 0) / Math.max(1, nOf("Q1", n)), 0)}%  R ${fmt(q1)} | ${ws.map((x) => fmt(x, 2)).join(" ")} | random ${fmt(base)} (n ${nOf("B", n)}) | A ${fmt(e("Q1", n, "all", "A"), 2)} B ${fmt(e("Q1", n, "all", "B"), 2)}  ${verdict}`);
  for (const pre of ["Q2", "Q3"]) {
    const d = (w, g) => { const a = e(pre, n, w, g), b = e("Q1", n, w, g); return a != null && b != null ? a - b : null; };
    const better = nOf(pre, n) >= 50 && W.filter((w) => d(w, "*") != null && d(w, "*") >= 0.1).length >= 3 && d("all", "A") >= 0.1 && d("all", "B") >= 0.1;
    judged.push({ n, measure: pre, trades: nOf(pre, n), R: e(pre, n), lift: d("all", "*"), windows: W.map((w) => d(w, "*")), verdict: better ? "IMPROVES" : "hypothesis" });
    out.push(`   ${pre} ${n.padEnd(17)} n ${String(nOf(pre, n)).padStart(5)}  R ${fmt(e(pre, n))}  lift ${fmt(d("all", "*"))} | ${W.map((w) => fmt(d(w, "*"), 2)).join(" ")} | A ${fmt(d("all", "A"), 2)} B ${fmt(d("all", "B"), 2)}  ${better ? "IMPROVES" : "hypothesis"}`);
  }
}
const text = out.join("\n");
if (DRY) { console.log(text); process.exit(0); }
fs.writeFileSync(path.join(__dirname, "checklist.output.txt"), text + "\n");
fs.writeFileSync(path.join(__dirname, "checklist.json"), JSON.stringify({ judged, cells: S }));
H.record("killzone-checklist-new-york", { judged: judged.map((x) => `${x.measure} ${x.n}: ${x.verdict}`) });
console.log(text);
