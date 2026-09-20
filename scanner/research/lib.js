// Shared helpers for the research scripts: cached Binance candles, the candidate table, and small statistics.
// Nothing here changes the engine. Plain numbers in, plain numbers out.

const fs = require("fs");
const path = require("path");

const SCANNER = path.join(__dirname, "..");
const CACHE = path.join(SCANNER, ".cache");
const DATA_DIR = path.join(CACHE, "research");
const INTERVAL = { m5: "5m", m15: "15m", h1: "1h", h4: "4h", d: "1d" };

// The newest cached file for a coin and timeframe, whatever day it was downloaded.
function cacheFile(coin, tf, days) {
  const pre = `${coin}_${INTERVAL[tf]}_${days}_`;
  const f = fs.readdirSync(CACHE).filter((x) => x.startsWith(pre)).sort().pop();
  if (!f) throw new Error(`no cached ${coin} ${tf}. Run: node scanner/tools/backtest2.js --days ${days} --coins ${coin}`);
  return path.join(CACHE, f);
}
function loadCoin(coin, days = 700) {
  const htf = Math.max(days + 60, 120), o = {};
  for (const k of Object.keys(INTERVAL)) o[k] = JSON.parse(fs.readFileSync(cacheFile(coin, k, k === "m5" || k === "m15" ? days : htf), "utf8")).slice(0, -1);
  return o;
}

// The candidate table is columnar: one Float64Array per column.
function saveTable(name, cols) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const names = Object.keys(cols), n = cols[names[0]].length;
  const buf = Buffer.alloc(n * names.length * 8);
  let off = 0;
  for (const c of names) { Buffer.from(new Float64Array(cols[c]).buffer).copy(buf, off); off += n * 8; }
  fs.writeFileSync(path.join(DATA_DIR, name + ".bin"), buf);
  fs.writeFileSync(path.join(DATA_DIR, name + ".json"), JSON.stringify({ n, cols: names }));
}
function loadTable(name) {
  const meta = JSON.parse(fs.readFileSync(path.join(DATA_DIR, name + ".json"), "utf8"));
  const buf = fs.readFileSync(path.join(DATA_DIR, name + ".bin"));
  const cols = {};
  meta.cols.forEach((c, k) => {
    const copy = Buffer.from(buf.subarray(k * meta.n * 8, (k + 1) * meta.n * 8));
    cols[c] = new Float64Array(copy.buffer, copy.byteOffset, meta.n);
  });
  return { n: meta.n, cols };
}

// ---------------------------------------------------------------- statistics
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
function quantiles(values, cuts) {
  const v = Array.from(values).filter(Number.isFinite).sort((a, b) => a - b);
  return cuts.map((q) => v[Math.min(v.length - 1, Math.floor(q * v.length))]);
}
// Normal cdf for p-values (Abramowitz and Stegun).
function normCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}
// Mean and a standard error that groups trades by day, because trades on the same day are not independent.
function clusterStats(rs, days) {
  const n = rs.length;
  if (!n) return { n: 0, mean: 0, se: 0, t: 0, p: 1 };
  const m = mean(rs), by = new Map();
  for (let i = 0; i < n; i++) by.set(days[i], (by.get(days[i]) || 0) + (rs[i] - m));
  let ss = 0;
  for (const v of by.values()) ss += v * v;
  const se = Math.sqrt(ss) / n || 0;
  const t = se > 0 ? m / se : 0;
  return { n, mean: m, se, t, p: 1 - normCdf(t) };
}
// Benjamini-Hochberg: returns adjusted p-values in the original order.
function benjaminiHochberg(ps) {
  const idx = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
  const out = new Array(ps.length), m = ps.length;
  let prev = 1;
  for (let k = m - 1; k >= 0; k--) { const adj = Math.min(prev, (idx[k][0] * m) / (k + 1)); out[idx[k][1]] = adj; prev = adj; }
  return out;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

module.exports = { SCANNER, CACHE, DATA_DIR, INTERVAL, cacheFile, loadCoin, saveTable, loadTable, mean, quantiles, normCdf, clusterStats, benjaminiHochberg, rng };
