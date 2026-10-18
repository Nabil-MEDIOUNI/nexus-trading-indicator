// Stage 1 of the autopsy program (D145): every Found trade of the 4 years joined with what Nexus showed at its confirmation
// candle: the master dataset's row of its own timeframe (127 features), the RSI, relative volume and ATR of the 15m, 1H and 4H
// at that moment, the path to its target (every standing level in the trade's direction nearer than the target, in R), the
// nearest level against the trade behind the stop, and, for the second round's trades, the 35 features of their confirmation.
// No decision is made here. One coin's tables in memory at a time.
//   node cockpit/research/autopsy/01_autopsy/join.js            -> %LOCALAPPDATA%/nexus-cockpit/research/autopsy/trades.csv
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const B = require("../../edge/00_master_dataset/build.js");
const Fe = require("../../../engine/features.js");

const MIN = 60000, YEAR = 365.25 * 864e5, Y0 = Date.UTC(2022, 9, 17), Y4 = Y0 + 4 * YEAR;
const ROOT = path.join(__dirname, "..", "..", "..");
const OUT = process.env.AUTOPSY_OUT || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "research", "autopsy");
const ROWS2 = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "research", "session-edge2", "v2");
const GROUP_A = new Set(["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"]);
const ACCEPTED2 = JSON.parse(fs.readFileSync(path.join(ROOT, "research", "session-edge2", "v2", "i3", "accepted.json"), "utf8"));
const F2 = ["zone", "zoneHTF", "zoneFvg", "zoneOb", "zoneSr", "premium", "trendWith", "trendAgainst", "topDown", "topDownAgainst", "d1IntWith", "h4IntWith", "h1With", "m15With", "volTake", "volConf", "volLeg", "shallow", "quick", "disp", "choch", "weekend", "takesPD", "takesP4", "takesEq", "rejected", "lateTake", "firstHalf", "htfLevel", "liqLevel", "tightRef", "clearPath", "refReversed", "refContinued", "refNothing"];

// the level columns of the dataset: a distance in percent of the close, positive above it
const LEVELS = ["pdhDist", "pdlDist", "p4hDist", "p4lDist", "pwhDist", "pwlDist", "fvgAbove_own", "fvgBelow_own", "obAbove_own", "obBelow_own", "fvgAbove_1h", "fvgBelow_1h", "obAbove_1h", "obBelow_1h", "fvgAbove_4h", "fvgBelow_4h", "obAbove_4h", "obBelow_4h",
  "srAbove_15m", "srBelow_15m", "srAbove_1h", "srBelow_1h", "srAbove_4h", "srBelow_4h", "liqAbove_15m", "liqBelow_15m", "liqAbove_1h", "liqBelow_1h", "eqhDist_own", "eqlDist_own", "eqhDist_15m", "eqlDist_15m", "eqhDist_1h", "eqlDist_1h",
  "asiaHighDist", "asiaLowDist", "londonHighDist", "londonLowDist", "nyamHighDist", "nyamLowDist", "nypmHighDist", "nypmLowDist"];
const KIND = (c) => (/^pd/.test(c) ? "previous day" : /^p4/.test(c) ? "previous 4H" : /^pw/.test(c) ? "previous week" : /^fvg/.test(c) ? "FVG " + c.split("_")[1] : /^ob/.test(c) ? "order block " + c.split("_")[1] : /^sr/.test(c) ? "S/R " + c.split("_")[1] : /^liq/.test(c) ? "liquidity " + c.split("_")[1] : /^eq/.test(c) ? "equal " + c.split("_")[1] : c.replace(/Dist$/, ""));

// the row of a table whose candle holds time t (the last row with time <= t)
function rowAt(tab, t) {
  const nC = tab.cols.length, tmin = (t - Fe.EPOCH) / MIN;
  let lo = 0, hi = tab.n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (tab.rows[m * nC] <= tmin) lo = m + 1; else hi = m; }
  return lo - 1;
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const all = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "lab", "findings.json"), "utf8"));
  const trades = all.filter((x) => x.source !== "live" && x.orderAt >= Y0 && x.orderAt < Y4 && x.result && x.result.R != null && x.entry && x.stop && x.target);
  const byCoin = {};
  for (const t of trades) (byCoin[t.coin] ||= []).push(t);
  const cols = ["id", "setup", "source", "coin", "group", "side", "tf", "kz", "orderAt", "year", "entry", "stop", "target", "riskPct", "targetR", "R", "won", "exit", "hours"];
  let featCols = null;
  const extra = ["rsi_15m", "relVol_15m", "atrPct_15m", "rsi_1h", "relVol_1h", "atrPct_1h", "rsi_4h", "relVol_4h", "atrPct_4h", "pathN", "pathNearestR", "pathNearestKind", "againstNearestR", "againstNearestKind", "stopAtr", "targetAtr"].concat(F2.map((f) => "f2_" + f));
  const lines = [];
  let joined = 0, missing = 0, withF2 = 0;
  for (const coin of Object.keys(byCoin).sort()) {
    const tabs = {};
    for (const tf of ["5m", "15m", "1h", "4h"]) { try { tabs[tf] = B.read(coin, tf); } catch (e) { tabs[tf] = null; } }
    if (!tabs["5m"]) { missing += byCoin[coin].length; continue; }
    featCols ||= tabs["5m"].cols;
    // the second round's rows of this coin, by pair and window start, for the 35 features
    const rows2 = new Map();
    const f2file = path.join(ROWS2, `rows-${coin}.jsonl`);
    if (fs.existsSync(f2file)) for (const line of fs.readFileSync(f2file, "utf8").split("\n")) { if (!line) continue; const s = line.indexOf('"start":'), st = +line.slice(s + 8, line.indexOf(",", s)); if (st < Y0 - 864e5 || st >= Y4) continue; const r = JSON.parse(line); rows2.set(`${r.pair}|${r.start}`, r); }
    for (const t of byCoin[coin]) {
      const tf = tabs[t.tf] ? t.tf : "5m", tab = tabs[tf], nC = tab.cols.length, CI = tab.CI;
      const r = rowAt(tab, t.orderAt - Fe.TF_MS[tf]);
      if (r < 0) { missing++; continue; }
      const get = (c) => tab.rows[r * nC + CI[c]];
      const side = t.side, entry = t.entry, risk = side * (entry - t.stop), riskPct = (100 * risk) / entry, targetR = (side * (t.target - entry)) / risk;
      // the path: every level in the trade's direction nearer than the target, in R
      let pathN = 0, pathNearestR = NaN, pathNearestKind = "", againstNearestR = NaN, againstNearestKind = "";
      for (const c of LEVELS) {
        const d = get(c); if (Number.isNaN(d)) continue;
        const inR = Math.abs(d) / riskPct;
        if (side * d > 0) { if (inR < targetR) pathN++; if (!(pathNearestR <= inR)) { pathNearestR = inR; pathNearestKind = KIND(c); } }
        else if (side * d < 0 && !(againstNearestR <= inR)) { againstNearestR = inR; againstNearestKind = KIND(c); }
      }
      const htf = {};
      for (const h of ["15m", "1h", "4h"]) { const ht = tabs[h]; const q = ht ? rowAt(ht, t.orderAt - Fe.TF_MS[h]) : -1; for (const c of ["rsi", "relVol", "atrPct"]) htf[`${c}_${h}`] = q >= 0 ? ht.rows[q * ht.cols.length + ht.CI[c]] : NaN; }
      // the second round's features of this trade's confirmation
      let f2 = null;
      const m2 = /\|i3s(\d+)$/.exec(t.id);
      if (m2 && t.facts && t.facts.length) { const c = ACCEPTED2[+m2[1] - 1]; const row = rows2.get(`${c.pair}|${t.facts[0].t}`); const conf = c.key.split("|")[0]; if (row && row.k && row.k[c.kind] && row.k[c.kind].f && row.k[c.kind].f[conf]) { f2 = row.k[c.kind].f[conf]; withF2++; } }
      const atr = get("atr");
      const vals = [t.id, JSON.stringify(t.setup), t.source || "finder", coin, GROUP_A.has(coin) ? "A" : "B", side, tf, t.kz, t.orderAt, 1 + Math.floor((t.orderAt - Y0) / YEAR), entry, t.stop, t.target, riskPct, targetR, t.result.R, t.result.R > 0 ? 1 : 0, t.result.exit || "", t.result.at ? (t.result.at - t.orderAt) / 36e5 : ""]
        .concat(featCols.map((c) => get(c)))
        .concat([htf.rsi_15m, htf.relVol_15m, htf.atrPct_15m, htf.rsi_1h, htf.relVol_1h, htf.atrPct_1h, htf.rsi_4h, htf.relVol_4h, htf.atrPct_4h, pathN, pathNearestR, pathNearestKind, againstNearestR, againstNearestKind, atr ? risk / atr : NaN, atr ? (targetR * risk) / atr : NaN])
        .concat(F2.map((f) => (f2 ? (f2[f] ? 1 : 0) : "")));
      lines.push(vals.map((v) => (typeof v === "number" ? (Number.isNaN(v) ? "" : +v.toPrecision(8)) : v)).join(","));
      joined++;
    }
    process.stderr.write(`${coin} ${byCoin[coin].length} `);
  }
  process.stderr.write("\n");
  fs.writeFileSync(path.join(OUT, "trades.csv"), [cols.concat(featCols, extra).join(",")].concat(lines).join("\n") + "\n");
  console.log(JSON.stringify({ trades: trades.length, joined, missing, withSecondRoundFeatures: withF2, out: path.join(OUT, "trades.csv") }));
}
main();
