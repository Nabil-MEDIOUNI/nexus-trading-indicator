// Shared setup for the analysis scripts: the candidate table, the reward configs, net results at any fee,
// the development / holdout split, and the "first qualifying candidate per killzone" evaluator.

const L = require("./lib.js");

const STOPS = ["kz", "leg", "atr1", "atr15", "atr2"];
const STOP_NAME = { kz: "beyond the killzone extreme", leg: "beyond the last 20 candles", atr1: "1 ATR", atr15: "1.5 ATR", atr2: "2 ATR" };
const RRS = [1.5, 2, 3];
const MIN_RISK = 0.0015, FEE_CAP_R = 0.15;
const FEES = [0.0005, 0.0002];

function open(name = "candidates") {
  const T = L.loadTable(name), C = T.cols, n = T.n;
  // one id per killzone and direction (the engine takes one trade per killzone per direction)
  const gdId = new Int32Array(n), map = new Map();
  for (let i = 0; i < n; i++) { const k = C.group[i] + "|" + C.dir[i]; let id = map.get(k); if (id === undefined) { id = map.size; map.set(k, id); } gdId[i] = id; }
  let dMin = Infinity, dMax = -Infinity;
  for (let i = 0; i < n; i++) { dMin = Math.min(dMin, C.day[i]); dMax = Math.max(dMax, C.day[i]); }
  const dayCut = Math.floor(dMin + 0.8 * (dMax - dMin)), dayMid = Math.floor(dMin + 0.4 * (dMax - dMin));
  // net result of every reward config at each fee. NaN when the trade is skipped (stop too tight or fee cost above the cap).
  const cfgs = [];
  for (const s of STOPS) RRS.forEach((rr, ri) => cfgs.push({ id: `${s}@${rr}R`, stop: s, ri, rr, gross: C[`g_${s}_${ri}`], risk: C["r_" + s] }));
  for (const cf of cfgs) {
    cf.net = {};
    for (const fee of FEES) {
      const a = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const r = cf.risk[i], g = cf.gross[i];
        const feeR = (2 * fee) / r;
        a[i] = r >= MIN_RISK && !Number.isNaN(g) && feeR <= FEE_CAP_R ? g - feeR : NaN;
      }
      cf.net[fee] = a;
    }
  }
  return { T, C, n, gdId, gdCount: map.size, dayCut, dayMid, dMin, dMax, cfgs };
}

const fmt = (x, d = 3) => (Number.isFinite(x) ? (x >= 0 ? "+" : "") + x.toFixed(d) : "n/a");

// First qualifying candidate per killzone and direction, in time order (rows are sorted by time).
// pred(i) is the rule, rows limited to [from, to) and to day < dayLimit. Returns the chosen row indices.
function pick(D, pred, cf, fee, opts = {}) {
  const { C, n, gdId } = D, net = cf.net[fee];
  const from = opts.from || 0, to = opts.to === undefined ? n : opts.to, seen = opts.seen || new Uint8Array(D.gdCount);
  if (!opts.seen) seen.fill(0);
  const out = [];
  for (let i = from; i < to; i++) {
    if (Number.isNaN(net[i]) || seen[gdId[i]] || !pred(i)) continue;
    seen[gdId[i]] = 1; out.push(i);
  }
  return out;
}

// Everything worth printing about a set of trades.
function summarize(D, idx, cf, fee) {
  const { C } = D, net = cf.net[fee], nets = [], days = [];
  let g = 0, wins = 0;
  for (const i of idx) { nets.push(net[i]); days.push(C.day[i]); g += cf.gross[i]; if (cf.gross[i] > 0) wins++; }
  const st = L.clusterStats(nets, days);
  const older = [], newer = [], byCoin = new Map(), byMonth = new Map();
  idx.forEach((i, k) => {
    (C.day[i] < D.dayMid ? older : newer).push(nets[k]);
    (byCoin.get(C.coin[i]) || byCoin.set(C.coin[i], []).get(C.coin[i])).push(nets[k]);
    (byMonth.get(C.month[i]) || byMonth.set(C.month[i], []).get(C.month[i])).push(nets[k]);
  });
  const pos = (m, minN) => { let a = 0, b = 0; for (const v of m.values()) if (v.length >= minN) { b++; if (L.mean(v) > 0) a++; } return [a, b]; };
  return { n: idx.length, win: idx.length ? wins / idx.length : 0, gross: idx.length ? g / idx.length : 0, net: st.mean, t: st.t, p: st.p, se: st.se,
    older: L.mean(older), newer: L.mean(newer), nOlder: older.length, nNewer: newer.length, coins: pos(byCoin, 10), months: pos(byMonth, 5), nets };
}

module.exports = { STOPS, STOP_NAME, RRS, FEES, MIN_RISK, FEE_CAP_R, open, pick, summarize, fmt };
