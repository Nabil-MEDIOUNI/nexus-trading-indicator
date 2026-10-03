// Layer 1 concept studies (docs/cockpit.md 0.6): each concept alone, per timeframe, against a random baseline, on the Kraken history
// (cockpit/research/lib/harness.js: 5m candles 2022-07-01 to 2026-07-01, 15 coins, 4 yearly windows, coin groups A and B).
// Concepts not studied before: the EMA channel flip, RSI regular divergence, previous-period levels, session highs and lows, and
// the S/R channels. (Liquidity levels, FVGs, CHoCH / BOS and the swing bias change: 0.5.1 to 0.5.4.)
//
// Measures (as in 0.5.2):
//   cont  from the first 5m candle after the event is known: does price move 1 ATR(14, the event's timeframe) in the event's
//         direction before 1 ATR against? Baseline: random candles of the same timeframe and direction.
//   rej   a level (or zone) known at a moment, watched on 5m within a horizon: on the first touch, does price move 0.5 ATR away in
//         the expected direction (away from the level, back to the side it came from) before 0.5 ATR beyond it? Baseline: a level
//         at the same distance from price, in ATR, on the same side, known at a random candle of the same timeframe.
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  L1  A direction concept (EMA channel flip to up or down, 5m to D; RSI regular divergence, 15m to 4H) carries information on a
//      timeframe when cont minus its baseline is at least +2 points in all 4 yearly windows. It is robust when that also holds
//      in both coin groups.
//  L2  A level concept (previous 4H, Daily and Weekly high and low; Asia, London and New York AM session high and low; S/R
//      channels on 1H, 4H and D) carries information on a timeframe when rej minus its distance-matched baseline is at least
//      +2 points in all 4 yearly windows, robust when also in both coin groups. A level that is reached less often than random
//      is reported, not judged.
//  L3  Nothing unplanned becomes a rule: any other difference is a hypothesis for layer 2, written as such.
const path = require("path"), fs = require("fs");
const root = process.argv[2] || path.join(__dirname, "..", "..", "..", "..");
const H = require(path.join(root, "cockpit/research/lib/harness.js"));
const M = require(path.join(root, "cockpit/engine/market.js"));
const O = require(path.join(root, "cockpit/engine/nexus-overlay.js"));
const DV = require(path.join(root, "cockpit/engine/rsi-divergence.js"));
const SR = require(path.join(root, "cockpit/engine/sr-channels.js"));
H.register("layer1-concepts", __filename, { source: "kraken", period: "2022-07-01..2026-07-01" });

const MIN = H.MIN, DAY = 1440 * MIN, rnd = H.rng(2027), C = H.cells();
const TFS = [["5m", 5], ["15m", 15], ["1H", 60], ["4H", 240], ["D", 1440]];
const keys = (concept, tf, t, coin) => { const w = H.windowOf(t), g = H.groupOf(coin); return [`${concept}|${tf}|${w}|${g}`, `${concept}|${tf}|${w}|*`, `${concept}|${tf}|all|*`]; };

// a random candle (index into b) whose ATR exists
const randomIdx = (b, atr) => { for (let t = 0; t < 50; t++) { const i = 20 + Math.floor(rnd() * (b.length - 40)); if (atr[i]) return i; } return null; };
function contEvent(concept, tf, coin, b5, b, atr, ms, i, dir) {
  const j = H.firstAtOrAfter(b5, b[i].time + ms), c1 = H.cont(b5, j, dir, atr[i]);
  const r = randomIdx(b, atr), c0 = r === null ? null : H.cont(b5, H.firstAtOrAfter(b5, b[r].time + ms), dir, atr[r]);
  if (c1 === null || c0 === null) return;
  C.add(keys(concept, tf, b[i].time, coin), (s) => { s.n = (s.n || 0) + 1; s.ok = (s.ok || 0) + c1; s.bn = (s.bn || 0) + 1; s.bok = (s.bok || 0) + c0; });
}
// a level known at time t with ATR unit a; dir 1: a level below price expected to hold (support), -1 above (resistance)
function levelEvent(concept, tf, coin, b5, b, atr, ms, knownAt, level, dir, a, horizonMs) {
  const j = H.firstAtOrAfter(b5, knownAt); if (j >= b5.length || !a) return;
  const px = b5[j].open, dist = (px - level) * dir / a; // >= 0 when the level is on its expected side
  if (dist < 0) return; // price already beyond it when it became known
  const r1 = H.rej(b5, j, level, level, dir, 0.5 * a, horizonMs);
  let r0 = null;
  for (let t = 0; t < 100 && !r0; t++) {
    const k = randomIdx(b, atr); if (k === null) break;
    const jk = H.firstAtOrAfter(b5, b[k].time + ms); if (jk >= b5.length) continue;
    const lv = b5[jk].open - dir * dist * atr[k];
    r0 = H.rej(b5, jk, lv, lv, dir, 0.5 * atr[k], horizonMs);
  }
  if (!r1 || !r0) return;
  C.add(keys(concept, tf, knownAt, coin), (s) => {
    s.tn = (s.tn || 0) + 1; s.touch = (s.touch || 0) + (r1.touched ? 1 : 0); s.btouch = (s.btouch || 0) + (r0.touched ? 1 : 0);
    if (r1.touched && r0.touched) { s.rn = (s.rn || 0) + 1; s.rok = (s.rok || 0) + (r1.ok ? 1 : 0); s.brn = (s.brn || 0) + 1; s.brok = (s.brok || 0) + (r0.ok ? 1 : 0); }
  });
}

for (const coin of H.COINS) {
  const b5 = H.load5m(coin); if (b5.length < 5000) { process.stderr.write(coin + "? "); continue; }
  const byTf = {};
  for (const [tf, mins] of TFS) {
    const b = H.aggregate(b5, mins), atr = H.atrSeries(b), ms = mins * MIN;
    byTf[tf] = { b, atr, ms };
    // EMA channel flip (8 / 14, the Nexus channel): the state turns to up or down
    const ema = M.emaChannelSeries(b, 14, 8);
    for (let i = 1; i < b.length; i++) if (ema[i].state !== 0 && ema[i].state !== ema[i - 1].state && atr[i]) contEvent("ema-flip", tf, coin, b5, b, atr, ms, i, ema[i].state);
    // RSI regular divergence (TradingView's built-in), 15m to 4H
    if (["15m", "1H", "4H"].includes(tf)) {
      const rsi = M.rsiSeries(b, 14), idx = new Map(b.map((x, i) => [x.time, i]));
      for (const d of DV.divergences(b, rsi, ms)) { const i = idx.get(d.knownAt - ms); if (i != null && atr[i]) contEvent("rsi-div", tf, coin, b5, b, atr, ms, i, d.kind === "bull" ? 1 : -1); }
    }
    // S/R channels on 1H, 4H and D: the channels after each pivot, each new channel watched as a zone for 50 candles
    if (["1H", "4H", "D"].includes(tf)) {
      let prev = new Set();
      for (let i = 610; i < b.length; i++) {
        const win = b.slice(i - 600, i + 1), ch = SR.srChannels(win), set = new Set(ch.map((x) => `${x.top}|${x.bottom}`));
        for (const x of ch) {
          const key = `${x.top}|${x.bottom}`; if (prev.has(key)) continue;
          const close = b[i].close, dir = x.top < close ? 1 : x.bottom > close ? -1 : 0; if (!dir || !atr[i]) continue;
          levelEvent("sr-channel", tf, coin, b5, b, atr, ms, b[i].time + ms, dir === 1 ? x.top : x.bottom, dir, atr[i], 50 * ms);
        }
        prev = set;
        i += 4; // a new look every 5 candles (the channels change only at pivots)
      }
    }
  }
  // previous-period levels: P4H (from 4H candles), PD (from D), PW (weeks from D, Monday 00:00 UTC); watched for one period
  const lv = (concept, tfLabel, bars, atrs, span) => {
    for (let k = 1; k < bars.length; k++) {
      const prev = bars[k - 1], knownAt = prev.time + span; if (bars[k].time !== knownAt || !atrs[k - 1]) continue;
      levelEvent(concept, tfLabel, coin, b5, bars, atrs, span, knownAt, prev.high, -1, atrs[k - 1], span);
      levelEvent(concept, tfLabel, coin, b5, bars, atrs, span, knownAt, prev.low, 1, atrs[k - 1], span);
    }
  };
  lv("prev-level", "4H", byTf["4H"].b, byTf["4H"].atr, 240 * MIN);
  lv("prev-level", "D", byTf.D.b, byTf.D.atr, DAY);
  const weeks = []; for (const d of byTf.D.b) { const day = Math.floor(d.time / DAY), wk = (day - ((day + 3) % 7)) * DAY; const cur = weeks[weeks.length - 1]; if (!cur || cur.time !== wk) weeks.push({ time: wk, open: d.open, high: d.high, low: d.low, close: d.close }); else { cur.high = Math.max(cur.high, d.high); cur.low = Math.min(cur.low, d.low); cur.close = d.close; } }
  lv("prev-level", "W", weeks, H.atrSeries(weeks), 7 * DAY);
  // session highs and lows (New York clock, the Nexus sessions): known when the session ends, watched for 24 hours
  const h1 = byTf["1H"];
  for (const s of O.SETTINGS.sessions.filter((x) => ["Asia", "London", "NYAM"].includes(x.key))) {
    let cur = null;
    for (let i = 0; i < b5.length; i++) {
      const on = O.inSession(b5[i].time, s);
      if (on) { if (!cur) cur = { hi: b5[i].high, lo: b5[i].low }; else { cur.hi = Math.max(cur.hi, b5[i].high); cur.lo = Math.min(cur.lo, b5[i].low); } continue; }
      if (cur) {
        const end = b5[i].time, hi = H.firstAtOrAfter(h1.b, end) - 1, a = hi >= 0 ? h1.atr[hi] : null;
        if (a) { levelEvent("session-" + s.key, "1H", coin, b5, h1.b, h1.atr, h1.ms, end, cur.hi, -1, a, DAY); levelEvent("session-" + s.key, "1H", coin, b5, h1.b, h1.atr, h1.ms, end, cur.lo, 1, a, DAY); }
        cur = null;
      }
    }
  }
  process.stderr.write(coin + " ");
}
process.stderr.write("\n");
fs.writeFileSync(path.join(__dirname, "layer1-concepts.json"), JSON.stringify(C.S));

const pct = (a, n) => (n ? (100 * a) / n : NaN), f = (x) => (Number.isNaN(x) ? "  -  " : (x >= 0 ? "+" : "") + x.toFixed(1));
const contD = (s) => pct(s.ok || 0, s.n) - pct(s.bok || 0, s.bn), rejD = (s) => pct(s.rok || 0, s.rn) - pct(s.brok || 0, s.brn);
const cell = (concept, tf, w, g) => C.S[`${concept}|${tf}|${w}|${g}`] || {};
const rows = [["ema-flip", ["5m", "15m", "1H", "4H", "D"], contD, "L1 cont"], ["rsi-div", ["15m", "1H", "4H"], contD, "L1 cont"], ["prev-level", ["4H", "D", "W"], rejD, "L2 rej"], ["session-Asia", ["1H"], rejD, "L2 rej"], ["session-London", ["1H"], rejD, "L2 rej"], ["session-NYAM", ["1H"], rejD, "L2 rej"], ["sr-channel", ["1H", "4H", "D"], rejD, "L2 rej"]];
const verdicts = [];
console.log("Layer 1, Kraken 2022-07-01 to 2026-07-01. Difference against the baseline in points, per year y1..y4, then per coin group.");
for (const [concept, tfs, fn, rule] of rows) for (const tf of tfs) {
  const all = cell(concept, tf, "all", "*"), years = [0, 1, 2, 3].map((w) => fn(cell(concept, tf, w, "*")));
  const ga = [0, 1, 2, 3].map((w) => fn(cell(concept, tf, w, "A"))), gb = [0, 1, 2, 3].map((w) => fn(cell(concept, tf, w, "B")));
  const pass = years.every((x) => x >= 2), robust = pass && ga.every((x) => x >= 2) && gb.every((x) => x >= 2);
  const n = all.n || all.rn || 0, touch = all.tn ? ` touched ${pct(all.touch, all.tn).toFixed(0)}% vs ${pct(all.btouch, all.tn).toFixed(0)}%` : "";
  console.log(`${concept.padEnd(15)} ${tf.padEnd(3)} n ${String(n).padStart(7)}${touch}  ${rule} y1-4 ${years.map(f).join(" ")}  | A ${ga.map(f).join(" ")}  | B ${gb.map(f).join(" ")}  => ${robust ? "carries information (robust)" : pass ? "carries information" : "no information"}`);
  verdicts.push({ concept, tf, years: years.map((x) => Math.round(x * 10) / 10), pass, robust });
}
H.record("layer1-concepts", { json: "layer1-concepts.json", output: "layer1-concepts.output.txt", verdicts });
