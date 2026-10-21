// Stage 4 of the autopsy program (D145), base C: every verified rule of `03_judge/rules_C.json` as a setup. Each of its trades is
// read back from the base rows (the candle, its close as the entry, the stop version, the target) with the facts the trader
// reads, named in plain words; the random baseline of the rule's trades (A4) is read here too (edge-lib.baseline).
//   node cockpit/research/autopsy/04_setups/found_c.js [rules file]   -> 04_setups/setups-C.json
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const L = require("../../edge/lib/edge-lib.js");
const Fe = require("../../../engine/features.js");
const W = require("./words.js");
const A = require("../../../engine/autopsy-rules.js");

const MIN = 60000, M5 = 5 * MIN;
let mismatches = 0;
const DATA = process.env.AUTOPSY_OUT || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "research", "autopsy");
const KZ = { 1: "Asia", 2: "London", 3: "Out1", 4: "NYAM", 5: "Out2", 6: "NYPM", 7: "Out3" };
const said = (p) => +(+p).toPrecision(8);
const rulesFile = process.argv[2] || path.join(__dirname, "..", "03_judge", "rules_C.json");
const R = JSON.parse(fs.readFileSync(rulesFile, "utf8"));

// the base rows of a coin, by tmin
const bases = {};
function baseOf(coin) {
  if (bases[coin]) return bases[coin];
  const m = JSON.parse(fs.readFileSync(path.join(DATA, `baseC-${coin}.json`), "utf8"));
  const buf = fs.readFileSync(path.join(DATA, `baseC-${coin}.f32`));
  const rows = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4), nC = m.cols.length, CI = Object.fromEntries(m.cols.map((c, i) => [c, i]));
  const byT = new Map();
  for (let r = 0; r < m.n; r++) { const k = `${rows[r * nC + CI.tmin]}|${rows[r * nC + CI.side]}`; byT.set(k, r); }
  return (bases[coin] = { rows, nC, CI, byT, get: (r, c) => rows[r * nC + CI[c]] });
}

// D166: the base holds prices in 32 bits (77321.1015625 for 77321.1): the shortest decimal with the same 32 bit value is the
// candle's own price, so the list shows the entry the candle closed at (tools/check_entries.py checks it)
const f32 = (x) => { for (let p = 1; p <= 9; p++) { const y = +x.toPrecision(p); if (Math.fround(y) === x) return y; } return x; };
const setups = [];
R.list.forEach((rule, k) => {
  const stopWords = rule.stop === "A" ? "stop past the swing leg" : "stop past the last 6 candles", tg = rule.target === 1.5 ? "1.5R" : "2R";
  const window = rule.segmentCode == null ? null : rule.segmentCode;
  const name = W.nameC(rule, window, stopWords, tg);
  const trades = [];
  for (const [ci, tmin, side] of rule.rows) {
    const coin = R.coins[ci], b = baseOf(coin), r = b.byT.get(`${tmin}|${side}`);
    if (r == null) continue;
    const close = f32(b.get(r, "close")), stop = f32(b.get(r, `stop${rule.stop}`)), risk = side * (close - stop), target = close + side * rule.target * risk;
    const Rv = b.get(r, `R_${rule.stop}${rule.target === 1.5 ? "15" : "2"}`), hours = b.get(r, `hours${rule.stop}${rule.target === 1.5 ? "15" : "2"}`);
    if (Number.isNaN(Rv)) continue;
    const time = Fe.EPOCH + tmin * MIN, orderAt = time + M5, w = b.get(r, "window");
    const exitAt = orderAt + Math.round(hours * 3600000), exit = Rv <= -1 ? "stop" : Rv >= rule.target - 1e-6 ? "target" : "time";
    const get = (c) => b.get(r, c), htf = {};
    for (const h of ["15m", "1h", "4h"]) for (const c of ["rsi", "relVol", "atrPct"]) htf[`${c}_${h}`] = get(`${c}_${h}`);
    const feats = A.features({ get, side, htf, risk: { riskPct: get(`riskPct${rule.stop}`), stopAtr: get(`stopAtr${rule.stop}`) } });
    if (!A.holds(rule, feats)) mismatches++; // the module must read the rule as the research did
    const condFacts = W.conditionFacts(rule, feats);
    trades.push({
      id: `found|${coin}|${orderAt}|${side}|a${k + 1}`, coin, tf: "5m", side, kz: KZ[w], setup: name, orderAt, touchAt: null, entry: close, stop, target,
      facts: [
        { t: time, text: `${W.WINDOW[w]}: the 5m ${b.get(r, "inChoch") === 1 ? "change of character" : "break of structure"} ${side === 1 ? "up" : "down"} closed at ${said(close)}` },
        ...condFacts.map((text) => ({ t: time, text })),
        { t: orderAt, text: `Entered at the candle's close (${said(close)}), ${stopWords} (${said(stop)}), target ${tg} (${said(target)})` },
      ],
      study: `The autopsy program (D145): ${rule.n} trades over the 4 years one at a time per coin, ${Math.round(100 * rule.win)} percent won, each year at 60 percent or more.`,
      result: { exit, R: Rv, at: exitAt },
      // for the baseline
      _b: { coin, time, side, window: w, weekday: b.get(r, "weekday"), entry: close, stop, target, tf: "5m" },
    });
  }
  setups.push({
    key: `C${k + 1}`, base: "C", name, rule: { stop: rule.stop, target: rule.target, window, conds: rule.conds, words: rule.words.map(W.polish) }, segment: rule.segment,
    n: rule.n, win: rule.win, avgR: rule.avgR, years: rule.years, groups: rule.groups, raw: rule.raw || null,
    baseline: null,
    trades: trades.map(({ _b, ...t }) => t),
    _b: trades.map((t) => ({ ...t._b, tag: `C${k + 1}` })),
  });
  process.stderr.write(`${k + 1}/${R.list.length} ${trades.length} trades\n`);
});
// A4: one baseline run for every setup's trades together (each coin's candles read once), measured per setup by its tag
const base = L.baseline(setups.flatMap((s) => s._b), "5m", 11);
for (const s of setups) { const m = L.measure(base.filter((t) => t.tag === s.key)); s.baseline = { n: m.n, win: m.win, avgR: m.avgR }; delete s._b; }
fs.writeFileSync(process.env.FOUND_OUT || path.join(__dirname, "setups-C.json"), /* D165: a version of a setup writes elsewhere */ JSON.stringify({ base: "C", setups }));
console.log(JSON.stringify({ setups: setups.length, trades: setups.reduce((s, x) => s + x.trades.length, 0), rulesNotHoldingOnTheirOwnRows: mismatches }));
