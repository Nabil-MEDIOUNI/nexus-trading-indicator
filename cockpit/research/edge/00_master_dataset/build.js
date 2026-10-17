// The master dataset (D142, stage 0): every candle of 5m, 15m, 1H, 4H, Daily and Weekly of one coin with every feature known at
// its close (engine/features.js), 2017-01-01 to today, from the Kraken history (read-only). One coin per run, one run at a time
// (memory). Writes, outside OneDrive (D22):
//   <out>/<coin>-<tf>.f32   the rows, Float32, row major, n times the columns
//   <out>/<coin>-<tf>.json  { coin, tf, n, cols, from, to, builtAt }
// and the data dictionary next to this script. Read a table with read(coin, tf) below (Node) or numpy.frombuffer (Python).
//   node cockpit/research/edge/00_master_dataset/build.js BTC [5m,15m,...]   (EDGE_OUT overrides the output folder)
// One timeframe per process keeps the peak memory near 2 GB (a whole coin in one process reached what the machine had).
"use strict";
const path = require("path"), fs = require("fs"), os = require("os");
const { DatabaseSync } = require("node:sqlite");
const T = require("../../../tools/find-setups.js");
const Fe = require("../../../engine/features.js");

const DAY = 864e5, FROM = Date.UTC(2017, 0, 1), TO = Date.now() - (Date.now() % DAY);
const OUT = process.env.EDGE_OUT || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "research", "edge", "v1");
// the warm up each timeframe reads before `from` (the swing and the zones settle, the previous week stands)
const WARM = { "5m": 30 * DAY, "15m": 60 * DAY, "1h": 150 * DAY, "4h": 450 * DAY, "1d": 700 * DAY, "1w": 1600 * DAY };

function build(coin, from = FROM, to = TO, tfs = Fe.TFS) {
  fs.mkdirSync(OUT, { recursive: true });
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  const byTf = {};
  for (const tf of Fe.TFS) byTf[tf] = T.load(db, coin, tf, from - WARM[tf], to);
  db.close();
  const out = {};
  for (const tf of tfs) {
    if (byTf[tf].length < 100) continue;
    const t0 = Date.now(), t = Fe.table(byTf, tf, { from, to });
    fs.writeFileSync(path.join(OUT, `${coin}-${tf}.f32`), Buffer.from(t.rows.buffer, t.rows.byteOffset, t.rows.byteLength));
    fs.writeFileSync(path.join(OUT, `${coin}-${tf}.json`), JSON.stringify({ coin, tf, n: t.n, cols: t.cols, from, to, builtAt: new Date().toISOString() }));
    out[tf] = { n: t.n, seconds: Math.round((Date.now() - t0) / 1000) };
  }
  return out;
}

// a table back: { meta, rows: Float32Array, n, cols, row(r) }
function read(coin, tf, dir = OUT) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, `${coin}-${tf}.json`), "utf8"));
  const buf = fs.readFileSync(path.join(dir, `${coin}-${tf}.f32`));
  const rows = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  const nC = meta.cols.length, CI = Object.fromEntries(meta.cols.map((c, i) => [c, i]));
  const time = (r) => Fe.EPOCH + rows[r * nC + CI.tmin] * 60000;
  return { meta, rows, n: meta.n, cols: meta.cols, CI, time, get: (r, name) => rows[r * nC + CI[name]], row: (r) => Fe.rowOf({ cols: meta.cols, rows }, r) };
}

function dictionary() {
  const lines = ["# The master dataset: data dictionary (D142, stage 0)", "", "Built by `build.js` from the Kraken history, one file per coin and timeframe (5m, 15m, 1H, 4H, Daily, Weekly), 2017-01-01 to the build day, outside OneDrive in `%LOCALAPPDATA%/nexus-cockpit/research/edge/v1/`. Rows are candles, oldest first; every value is known at the candle's close (a higher timeframe from its last candle closed by then, a zone or a level from the moment it was known until it ended). NaN where a value does not exist. Distances are percent of the close, positive above it. Values are 32 bit floats (about 7 significant digits: a BTC price is exact to a few cents, enough for research; a fill is always read from the 1m candles); the time is whole minutes since 2017, exact. The 1m candles stay in the history database as the fill and exit reference.", "", "The rules behind the values are the engine's own: `market.js` (structure, EMA, RSI), `fvg.js` (the trader's FVG, D19), `order-blocks.js` (the order block as the demand and supply zone), `sr-channels.js` and `liquidity-swings.js` (the trader's pines), `concepts.js` (equal highs and lows), `killzone-setups.js` (the sessions on the New York clock), `session-edge.js` (what a killzone did). `tests/features.test.js` is the cut test.", "", "| Column | Meaning |", "|---|---|"];
  for (const c of Fe.COLUMNS) lines.push(`| \`${c.name}\` | ${c.what} |`);
  lines.push("", "Codes: windows 1 Asia, 2 London, 3 after London, 4 New York AM, 5 between New York AM and PM, 6 New York PM, 7 after New York PM. Zone kinds 1 FVG, 2 order block, 3 S/R channel. Zone timeframes 1 own, 2 1H, 3 4H, 4 15m. What a killzone did: 0 nothing, 1 reversal, 2 continuation, 3 both sides.", "");
  fs.writeFileSync(path.join(__dirname, "data_dictionary.md"), lines.join("\n"));
}

if (require.main === module) {
  const coin = process.argv[2];
  if (!coin) { dictionary(); console.log("data_dictionary.md written"); }
  else { const tfs = process.argv[3] ? process.argv[3].split(",") : Fe.TFS, t0 = Date.now(), r = build(coin, FROM, TO, tfs); dictionary(); console.log(coin, JSON.stringify(r), Math.round((Date.now() - t0) / 1000) + " s ->", OUT); }
}
module.exports = { build, read, dictionary, OUT, FROM };
