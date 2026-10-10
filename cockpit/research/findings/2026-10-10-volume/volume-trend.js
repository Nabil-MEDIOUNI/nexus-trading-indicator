// Volume confirms the trend? (docs/cockpit.md 0.5.10) The claim, from the trader on 2026-10-10: "In a bullish market, as price
// rises the volume rises, as price falls the volume falls. In a bearish market, as price falls the volume rises, as price rallies
// the volume falls. A spike up on rising volume at the bottom is accumulation; a fall on rising volume at the top is distribution."
// Tested alone, per timeframe, on the Kraken history (cockpit/research/lib/harness.js: 5m candles 2022-07-01 to 2026-07-01, 15
// coins, 4 yearly windows, coin groups A and B), as a description of the market (V1) and as a signal (V2).
//
// Objects: the Nexus swing legs (market.js swingStructureSeries, pivot length 10, the trader's setting), each leg from one
// confirmed pivot to the next. A leg's volume is its volume per candle (the candles after the first pivot up to and including the
// second). A leg is known when its end pivot is confirmed (the trend flips), at the close of the confirming candle.
//
// Measures:
//   V1  pairs of adjacent legs, the swing bias as known at the pair's end (Nexus: HH+HL up, LH+LL down; pairs with no bias are
//       skipped): does the leg in the bias direction carry more volume per candle than the other leg? Share of pairs, per state
//       (up bias, down bias). Baseline: 50 percent. Also reported, not judged: the mean volume of candles closing with the bias
//       against candles closing against it, per state.
//   V2  at every confirmed pivot with two known legs, the louder leg (more volume per candle) gives the predicted direction.
//       cont from the first 5m candle after the confirming candle closes: does price move 1 ATR(14, the timeframe) in the
//       predicted direction before 1 ATR against? Baseline: random candles of the same timeframe and direction (as in 0.5.5).
//       Judged on all pivots and on two planned subsets: the predicted direction with the swing bias (the claim as confirmation
//       of the trend) and against it (the claim as accumulation or distribution, a reversal call).
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  V1  The claim describes a timeframe when the leg in the bias direction is the louder one in at least 55 percent of pairs in
//      all 4 yearly windows, in both the up state and the down state. Robust when that also holds in both coin groups. A
//      timeframe where it holds in one state only is reported as such (volume is known to run higher on falls in crypto; that
//      alone is not the claim).
//  V2  The claim carries information on a timeframe (all pivots, or one of the two subsets) when cont minus its baseline is at
//      least +2 points in all 4 yearly windows; robust when also in both coin groups.
//  V3  Nothing unplanned becomes a rule: any other difference is a hypothesis, written as such. Comparisons counted: 10 (V1,
//      5 timeframes by 2 states) plus 15 (V2, 5 timeframes by 3 sets) = 25.
const path = require("path"), fs = require("fs");
const root = process.argv[2] || path.join(__dirname, "..", "..", "..", "..");
const H = require(path.join(root, "cockpit/research/lib/harness.js"));
const M = require(path.join(root, "cockpit/engine/market.js"));
H.register("volume-confirms-trend", __filename, { source: "kraken", period: "2022-07-01..2026-07-01" });

const MIN = H.MIN, rnd = H.rng(2026), C = H.cells(), PIV = 10;
const TFS = [["5m", 5], ["15m", 15], ["1H", 60], ["4H", 240], ["D", 1440]];
const keys = (concept, tf, t, coin) => { const w = H.windowOf(t), g = H.groupOf(coin); return [`${concept}|${tf}|${w}|${g}`, `${concept}|${tf}|${w}|*`, `${concept}|${tf}|all|*`]; };
const randomIdx = (b, atr) => { for (let t = 0; t < 50; t++) { const i = 20 + Math.floor(rnd() * (b.length - 40)); if (atr[i]) return i; } return null; };

for (const coin of H.COINS) {
  const b5 = H.load5m(coin); if (b5.length < 5000) { process.stderr.write(coin + "? "); continue; }
  for (const [tf, mins] of TFS) {
    const b = H.aggregate(b5, mins), atr = H.atrSeries(b), ms = mins * MIN;
    const S = M.swingStructureSeries(b, PIV), labels = S.labels;
    // the legs, each known at the close of its confirming candle
    const legs = [];
    for (let k = 1; k < labels.length; k++) {
      const a = labels[k - 1], z = labels[k];
      if (z.idx <= a.idx) continue;
      let vol = 0, n = 0;
      for (let i = a.idx + 1; i <= z.idx; i++) { vol += b[i].volume || 0; n++; }
      legs.push({ dir: z.price > a.price ? 1 : -1, vpc: vol / n, knownIdx: z.confirmedAt, candles: n });
    }
    for (let k = 1; k < legs.length; k++) {
      const cur = legs[k], prev = legs[k - 1], i = cur.knownIdx;
      if (!atr[i] || cur.vpc === prev.vpc) continue;
      const t = b[i].time, bias = S[i].bias;
      // V1: the leg with the bias against the other one
      if (bias !== 0) {
        const withLeg = cur.dir === bias ? cur : prev, agLeg = cur.dir === bias ? prev : cur;
        if (withLeg.dir !== agLeg.dir) C.add(keys(`v1-${bias > 0 ? "up" : "down"}`, tf, t, coin), (s) => { s.n = (s.n || 0) + 1; s.ok = (s.ok || 0) + (withLeg.vpc > agLeg.vpc ? 1 : 0); s.ratio = (s.ratio || 0) + Math.log(withLeg.vpc / agLeg.vpc); });
      }
      // V2: the louder leg's direction, watched from the next candle
      const dir = cur.vpc > prev.vpc ? cur.dir : prev.dir;
      const j = H.firstAtOrAfter(b5, t + ms), c1 = H.cont(b5, j, dir, atr[i]);
      const r = randomIdx(b, atr), c0 = r === null ? null : H.cont(b5, H.firstAtOrAfter(b5, b[r].time + ms), dir, atr[r]);
      if (c1 === null || c0 === null) continue;
      const sets = ["v2-all"]; if (bias !== 0) sets.push(dir === bias ? "v2-with" : "v2-against");
      for (const set of sets) C.add(keys(set, tf, t, coin), (s) => { s.n = (s.n || 0) + 1; s.ok = (s.ok || 0) + c1; s.bn = (s.bn || 0) + 1; s.bok = (s.bok || 0) + c0; });
    }
    // reported only: candle volume with and against the bias
    for (let i = 1; i < b.length; i++) {
      const bias = S[i].bias, d = b[i].close > b[i].open ? 1 : b[i].close < b[i].open ? -1 : 0;
      if (!bias || !d) continue;
      C.add(keys(`cand-${bias > 0 ? "up" : "down"}`, tf, b[i].time, coin), (s) => { if (d === bias) { s.wn = (s.wn || 0) + 1; s.wv = (s.wv || 0) + Math.log(Math.max(b[i].volume || 0, 1e-9)); } else { s.an = (s.an || 0) + 1; s.av = (s.av || 0) + Math.log(Math.max(b[i].volume || 0, 1e-9)); } });
    }
  }
  process.stderr.write(coin + " ");
}
process.stderr.write("\n");
fs.writeFileSync(path.join(__dirname, "volume-trend.json"), JSON.stringify(C.S));

const pct = (a, n) => (n ? (100 * a) / n : NaN), f = (x) => (Number.isNaN(x) ? "  -  " : (x >= 0 ? "+" : "") + x.toFixed(1));
const cell = (c, tf, w, g) => C.S[`${c}|${tf}|${w}|${g}`] || {};
const shareD = (s) => pct(s.ok || 0, s.n) - 50, contD = (s) => pct(s.ok || 0, s.n) - pct(s.bok || 0, s.bn);
const verdicts = [];
console.log("Volume confirms the trend? Kraken 2022-07-01 to 2026-07-01, swing legs of pivot length 10. Points against the baseline per year y1..y4, then per coin group.");
console.log("V1: share of leg pairs where the leg with the bias is the louder one, minus 50. V2: continuation in the louder leg's direction minus random candles of the same direction.");
const line = (c, tf, fn, bar, label) => {
  const all = cell(c, tf, "all", "*"), years = [0, 1, 2, 3].map((w) => fn(cell(c, tf, w, "*")));
  const ga = [0, 1, 2, 3].map((w) => fn(cell(c, tf, w, "A"))), gb = [0, 1, 2, 3].map((w) => fn(cell(c, tf, w, "B")));
  const pass = years.every((x) => x >= bar), robust = pass && ga.every((x) => x >= bar) && gb.every((x) => x >= bar);
  const extra = all.ratio != null ? ` median-ish ratio ${Math.exp(all.ratio / all.n).toFixed(2)}` : "";
  console.log(`${c.padEnd(11)} ${tf.padEnd(3)} n ${String(all.n || 0).padStart(7)}${extra}  ${label} y1-4 ${years.map(f).join(" ")}  | A ${ga.map(f).join(" ")}  | B ${gb.map(f).join(" ")}  => ${robust ? "holds (robust)" : pass ? "holds" : "no"}`);
  verdicts.push({ concept: c, tf, years: years.map((x) => Math.round(x * 10) / 10), pass, robust });
  return pass;
};
for (const [tf] of TFS) {
  const up = line("v1-up", tf, shareD, 5, "V1 share"), dn = line("v1-down", tf, shareD, 5, "V1 share");
  const cu = cell("cand-up", tf, "all", "*"), cd = cell("cand-down", tf, "all", "*");
  const g = (s) => (s.wn && s.an ? Math.exp(s.wv / s.wn - s.av / s.an).toFixed(2) : "-");
  console.log(`            ${tf.padEnd(3)} candles: geometric mean volume with the bias over against it, up state ${g(cu)}, down state ${g(cd)}  => V1 ${up && dn ? "describes this timeframe" : up ? "up state only" : dn ? "down state only" : "does not describe this timeframe"}`);
}
for (const [tf] of TFS) for (const set of ["v2-all", "v2-with", "v2-against"]) line(set, tf, contD, 2, "V2 cont");
H.record("volume-confirms-trend", { json: "volume-trend.json", output: "volume-trend.output.txt", verdicts });
