// Track G, cross coin (D142, stage 3): do the coins move together, does BTC lead, does a setup on BTC predict the same on the
// others. Hypotheses written before the run.
//   G1 the 1H returns of each coin against BTC's (correlation), by year.
//   G2 BTC leads: after a BTC 5m change of character, the other coins' return over the next 12 candles, against random candles.
//   G3 a trade: enter the other coin at BTC's 5m CHoCH close (in a killzone, BTC's 1H swing with it), stop one 5m ATR of that
//      coin, targets 1.5R and 2R, against the same coin's own trigger (track F2).
//   node cockpit/research/edge/02_agents/G_crosscoin/track.js
"use strict";
const fs = require("fs"), path = require("path");
const L = require("../../lib/edge-lib.js");
const R = require("../../lib/runner.js");
const dir = __dirname;
fs.writeFileSync(path.join(dir, "results.md"), "# Track G, cross coin: results\n\nWritten by `track.js` from the master dataset.\n\n");
const coins = L.coins().filter((c) => c !== "BTC");
const btc = L.read("BTC", "5m"), nB = btc.cols.length, gB = (r, c) => btc.rows[r * nB + btc.CI[c]];
// the BTC rows by minute
const btcAt = new Map(); for (let r = 0; r < btc.n; r++) btcAt.set(gB(r, "tmin"), r);
// G1 and G2
const corr = {}, lead = { after: [], random: [] }, md = [];
let seed = 5; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
for (const coin of coins) {
  const t = L.read(coin, "5m"), nC = t.cols.length, g = (r, c) => t.rows[r * nC + t.CI[c]];
  // hourly returns paired with BTC's (every 12th 5m candle)
  const pairs = {};
  for (let r = 12; r < t.n; r += 12) { const rb = btcAt.get(g(r, "tmin")), rb0 = btcAt.get(g(r - 12, "tmin")); if (rb == null || rb0 == null) continue; const y = new Date(t.time(r)).getUTCFullYear(); (pairs[y] ||= []).push([Math.log(g(r, "close") / g(r - 12, "close")), Math.log(gB(rb, "close") / gB(rb0, "close"))]); }
  corr[coin] = {};
  for (const [y, ps] of Object.entries(pairs)) { const n = ps.length, mx = ps.reduce((s, p) => s + p[0], 0) / n, my = ps.reduce((s, p) => s + p[1], 0) / n; let sxy = 0, sxx = 0, syy = 0; for (const [x, yv] of ps) { sxy += (x - mx) * (yv - my); sxx += (x - mx) ** 2; syy += (yv - my) ** 2; } corr[coin][y] = sxx && syy ? sxy / Math.sqrt(sxx * syy) : null; }
  // BTC's 5m CHoCH: the coin's return over the next 12 candles, signed by BTC's direction, against random candles
  let k = 0;
  for (let r = 1; r + 12 < t.n; r++) {
    const rb = btcAt.get(g(r, "tmin")); if (rb == null) continue;
    const s = gB(rb, "inChoch") === 1 ? gB(rb, "inEvent") : 0;
    if (!s) continue;
    lead.after.push(s * Math.log(g(r + 12, "close") / g(r, "close")) * 100);
    const q = 1 + Math.floor(rnd() * (t.n - 14)); lead.random.push((rnd() < 0.5 ? 1 : -1) * Math.log(g(q + 12, "close") / g(q, "close")) * 100);
    if (++k > 20000) break;
  }
  process.stderr.write(coin + " ");
}
process.stderr.write("\n");
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null), share = (a) => (a.length ? a.filter((x) => x > 0).length / a.length : null);
md.push("## G1 the coins move with BTC", "", "Correlation of hourly log returns with BTC's, by year.", "", "| Coin | " + Object.keys(corr[coins[0]] || {}).join(" | ") + " |", "|---|" + Object.keys(corr[coins[0]] || {}).map(() => "---").join("|") + "|");
for (const coin of coins) md.push(`| ${coin} | ${Object.values(corr[coin]).map((v) => (v == null ? "-" : v.toFixed(2))).join(" | ")} |`);
md.push("", "## G2 after a BTC 5m change of character", "", `The other coins' return over the next hour, signed by BTC's direction: mean ${mean(lead.after).toFixed(3)} percent, positive ${(100 * share(lead.after)).toFixed(1)} percent of the time, on ${lead.after.length} cases; random candles with a random sign: mean ${mean(lead.random).toFixed(3)} percent, positive ${(100 * share(lead.random)).toFixed(1)} percent.`, "");
fs.appendFileSync(path.join(dir, "results.md"), md.join("\n") + "\n");
fs.writeFileSync(path.join(dir, "G1_G2.json"), JSON.stringify({ corr, lead: { after: { n: lead.after.length, mean: mean(lead.after), positive: share(lead.after) }, random: { n: lead.random.length, mean: mean(lead.random), positive: share(lead.random) } } }, null, 1));
// G3 the trade on the other coin at BTC's trigger
R.run(dir, { name: "G3 the other coin entered at BTC's 5m CHoCH", hypothesis: "BTC's change of character in a killzone, with BTC's 1H swing, is a trigger for the other coins too.", rule: "BTC prints a 5m CHoCH in a killzone with its 1H swing in that direction: enter the other coin at the same candle's close in that direction, stop one 5m ATR of that coin.", when: (ctx, r) => { const rb = btcAt.get(ctx.get(r, "tmin")); if (rb == null || !R.killzone(ctx, r)) return 0; const s = gB(rb, "inChoch") === 1 ? gB(rb, "inEvent") : 0; return s && gB(rb, "sw_1h") === s ? s : 0; }, stop: R.STOPS.atr, targets: ["R1.5", "R2"] }, { coins });
console.log("track G done");
