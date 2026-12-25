// From high to low (the trader, 25 Dec 2026, 236: "whatever happens on high timeframes should first happen at lower timeframes"). Counted on the
// Study weeks of his 7 markets, by the engine's own CHoCH and BOS, no trade and no result in it:
//   down the ladder: at the close of a high timeframe's CHoCH, had price closed past its line on the lower one, did the lower one already point
//                    the same way, and how long before had it turned
//   up the ladder:   of the lower timeframe's CHoCHs against the high one's way, how many became the high one's CHoCH before the lower turned back
//   node cockpit/lab/ladder-years.js [windows a market and pair, 3 when not said] [seed]
"use strict";
const { DatabaseSync } = require("node:sqlite");
const T = require("../tools/history-candles.js"), M = require("../engine/market.js");
const { SETTINGS } = require("../engine/nexus-overlay.js"), F = require("./first.js");
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"], MS = { "1m": 6e4, "5m": 3e5, "15m": 9e5, "1h": 36e5, "4h": 144e5, "1d": 864e5 };
const HL = Object.fromEntries(Object.entries(MS).map(([k, v]) => [v, k]));
const BELOW = { "1d": ["4h", "1h", "15m"], "4h": ["1h", "15m", "5m"], "1h": ["15m", "5m", "1m"], "15m": ["5m", "1m"], "5m": ["1m"] };
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const WIDE = { "1d": 200, "4h": 200, "1h": 200, "15m": 200, "5m": 300 }, WARM = 40; // the high one's candles of a window, the first of them only warm it up

// what the lower one said at each of the high one's turns. high, low: candles with time, the lower ones from the same moment on
function hold(high, low, stepH, stepL) {
  const H = M.internalStructureSeries(high, SETTINGS.cbLength), L = M.internalStructureSeries(low, SETTINGS.cbLength), out = { turns: [], low: [], judged: [], first: [] };
  const shutL = low.map((b) => b.time + stepL), flips = []; L.forEach((x, k) => { if (x && x.event && x.isChoch) flips.push({ k, at: shutL[k], dir: x.dir }); });
  let k = 0, f = 0;
  for (let i = WARM; i < high.length; i++) {
    if (!H[i] || !H[i].event || !H[i].isChoch) continue;
    const at = high[i].time + stepH, d = H[i].dir; while (k + 1 < low.length && shutL[k + 1] <= at) k++; while (f + 1 < flips.length && flips[f + 1].at <= at) f++;
    let first = k; for (let j = k; j >= 0 && low[j].time >= high[i].time; j--) if ((low[j].close - H[i].level) * d > 0) first = j;
    const same = L[k] && L[k].state === d, turn = flips[f] && flips[f].at <= at && flips[f].dir === d ? flips[f] : null;
    if (F.DOWN[HL[stepH]] === HL[stepL]) { // the point: the furthest price of the last 20 candles, near enough to hold the two against each other
      let p = i; for (let j = i; j >= Math.max(0, i - 20); j--) if (d === 1 ? high[j].low < high[p].low : high[j].high > high[p].high) p = j;
      const from = { t: high[p].time, step: stepH }, x = F.first(low, HL[stepL], at, d, from); out.first.push(x && { early: (at - x.at) / stepH, again: x.again });
      out.judged.push(JSON.stringify(x) === JSON.stringify(F.judge(low.map((b) => [b.time, b.open, b.high, b.low, b.close]), HL[stepL], at, d, from)));
    }
    out.turns.push({ past: (low[k].close - H[i].level) * d > 0, early: (at - shutL[first]) / stepH, same, before: turn ? (at - turn.at) / stepH : null });
  }
  // up: a lower turn against the high one's way, until the lower turns back
  let i = 0; const shutH = high.map((b) => b.time + stepH);
  flips.forEach((x, n) => {
    if (x.at < shutH[WARM]) return; while (i + 1 < high.length && shutH[i + 1] <= x.at) i++;
    if (!H[i] || H[i].state === x.dir || !H[i].state) return; const end = flips[n + 1] ? flips[n + 1].at : null; if (end === null) return;
    let made = false; for (let j = i + 1; j < high.length && shutH[j] <= end; j++) if (H[j].event && H[j].isChoch && H[j].dir === x.dir) { made = true; break; }
    out.low.push(made);
  });
  return out;
}

function run(windows, seed) {
  const db = new DatabaseSync(T.HISTORY, { readOnly: true }), rnd = random(seed), weeks = require("../../docs/build/split.json").weeks.study, rows = {}, raw = db.prepare("SELECT t, o, h, l, c, v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const get = (coin, tf, from, end) => (tf === "1m" ? raw.all(coin, from, end).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c })) : T.load(db, coin, tf, from, end));
  for (const [tf, lows] of Object.entries(BELOW)) for (const lo of lows) for (const coin of COINS) for (let n = 0; n < windows; n++) {
    const end = Math.floor((Date.parse(weeks[Math.floor(rnd() * weeks.length)]) + 7 * 864e5) / MS[tf]) * MS[tf], from = end - WIDE[tf] * MS[tf];
    const high = get(coin, tf, from, end), low = get(coin, lo, from, end); if (high.length < WIDE[tf] * 0.9 || !low.length) continue;
    const got = hold(high, low, MS[tf], MS[lo]), r = (rows[`${tf} ${lo}`] ||= { turns: [], low: [], judged: [], first: [] }); r.turns.push(...got.turns); r.low.push(...got.low); r.judged.push(...got.judged); r.first.push(...got.first);
  }
  db.close(); return rows;
}
module.exports = { hold, run };
if (require.main === module) {
  const t0 = Date.now(), rows = run(+process.argv[2] || 3, +process.argv[3] || 1), pct = (n, of) => `${((100 * n) / of).toFixed(1)}`.padStart(5), mid = (l) => l.sort((a, b) => a - b)[Math.floor(l.length / 2)];
  console.log("high low | its CHoCHs | past the line on the low one too | the low one already the same way | it had turned, in high candles before (middle) | low CHoCHs against it | became the high one's");
  for (const [k, r] of Object.entries(rows)) { const t = r.turns, n = t.length, b = t.map((x) => x.before).filter((x) => x !== null); console.log(`${k.padEnd(8)} | ${String(n).padStart(5)} | ${pct(t.filter((x) => x.past).length, n)} % | ${pct(t.filter((x) => x.same).length, n)} % | ${mid(b).toFixed(2)} | ${String(r.low.length).padStart(5)} | ${pct(r.low.filter(Boolean).length, r.low.length)} %`); }
  for (const [k, r] of Object.entries(rows)) { const x = r.first.filter(Boolean); if (x.length) console.log(`${k.padEnd(8)} | the first lower turn since the point came ${mid(x.map((y) => y.early)).toFixed(2)} high candles before (middle), and turned back in between in ${pct(x.filter((y) => y.again).length, x.length)} %`); }
  const j = Object.values(rows).flatMap((r) => r.judged); console.log(`Where the turn came first, script against judge: ${j.length} asked, ${j.filter((x) => !x).length} different.`); if (j.some((x) => !x)) process.exitCode = 1;
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
