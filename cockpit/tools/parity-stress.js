#!/usr/bin/env node
// The parity stress test (D97): the candles and every indicator of the Cockpit against TradingView, coin by coin and timeframe
// by timeframe, with the edge cases that have bitten before. Fresh captures of the real indicators on the trader's TradingView
// chart (tools/tv-capture.js: Nexus, Liquidity Swings, Support Resistance Channels), then, per capture:
//   candles     every TradingView candle (Kraken's data) against the Cockpit's own history: same times, same open, high, low and
//               close, nothing missing, nothing extra; the volume reported apart (Kraken's archive volume may differ)
//   nexus       what the Nexus indicator drew against engine/nexus-overlay.js (tools/tv-parity.js): swings, CHoCH and BOS,
//               sessions, previous levels, equal highs and lows, the lower-timeframe overlay
//   liquidity   Liquidity Swings: labels, zones and levels at the same candles, prices and text; and the live levels (the ones
//               a lower chart may project, D86) exactly TradingView's lines that still run past the last candle, not dashed
//   sr          Support Resistance Channels: the same channels, the same colors
//   cut         engine/concepts.js: everything known before a cut is the same when the later candles do not exist (ten cuts)
// Run (TradingView Desktop open with the three indicators on the chart; the Cockpit server running):
//   node cockpit/tools/parity-stress.js --capture --coins BTC,ETH --tfs 1,5,15,60,240,D,W,M --out cockpit/data/parity/<date>
//   node cockpit/tools/parity-stress.js --coins BTC,ETH --tfs 15 --out cockpit/data/parity/<date>      (compare only)
// Writes results.json and summary.txt into --out and prints the summary. Exit code 1 when anything differs.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { flag, run } = require("./cli-flags.js");
const P = require("./tv-parity.js");
const LS = require("../engine/liquidity-swings.js");
const SR = require("../engine/sr-channels.js");
const C = require("../engine/concepts.js");

const OUR_TF = { "1": "1m", "5": "5m", "15": "15m", "60": "1h", "240": "4h", D: "1d", W: "1w", M: "1M" };
const MIN_MS = 60000;
const MINUTES = { "1": 1, "5": 5, "15": 15, "60": 60, "240": 240, D: 1440, W: 10080, M: 43200 };
// the channels first and Nexus last: Nexus loads more history for its 500 lines, and on 6000 bars and more the channels study
// hits its own limit of bars back (a red "!" on TradingView, no channels); the first two read the fresh load of about 1500
const STUDIES = [["Support Resistance|SRchannel", "-support-resistance-srchannel"], ["Liquidity Swings", "-liquidity-swings"], ["Nexus", ""]];
const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
const near = (a, b, rel = 1e-9) => Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * rel);
const iso = (t) => new Date(t).toISOString().replace(".000Z", "Z");

function capture(coin, tf, out, which) {
  const tool = path.join(__dirname, "tv-capture.js");
  for (const [study, suffix] of STUDIES.filter(([st]) => which.includes(st))) {
    const file = path.join(out, `${coin}USD-${tf}${suffix}.json`);
    if (fs.existsSync(file) && !process.argv.includes("--fresh")) { console.log(`kept ${path.basename(file)} (captured ${JSON.parse(fs.readFileSync(file, "utf8")).capturedAt}; --fresh to take it again)`); continue; }
    const args = [tool, "--symbol", `KRAKEN:${coin}USD`, "--tf", tf, "--out", out, "--study", study];
    if (study !== "Nexus") args.push("--htf", "0"); // the other two draw from the chart's own candles only
    const t = Date.now();
    try { execFileSync(process.execPath, args, { stdio: ["ignore", "pipe", "pipe"], timeout: 600000 }); } catch (e) { console.log(`capture failed ${coin} ${tf} ${study}: ${String(e.stderr || e.message).slice(0, 300)}`); continue; }
    console.log(`captured ${path.basename(file)} in ${Math.round((Date.now() - t) / 1000)}s`);
  }
}

async function ourCandles(server, coin, tf, from, to) { // in pages: the server answers at most 5000 candles a call
  const out = [], page = 4000 * MINUTES[tf] * MIN_MS;
  for (let a = from; a <= to; a += page) {
    const r = await fetch(`${server}/api/candles?coin=${coin}&tf=${OUR_TF[tf]}&from=${a}&to=${Math.min(to, a + page - 1)}&forming=0&fetch=0`);
    if (!r.ok) throw new Error(`${r.status} from the server for ${coin} ${tf}: ${(await r.text()).slice(0, 120)}`);
    out.push(...((await r.json()).candles || []));
  }
  return out;
}

// ---- the checks; each returns { ok, compared, problems: [strings], note }
async function candlesCheck(cap, coin, tf, server) {
  const tv = cap.candles.slice(0, -1); // the last one may still be forming on both sides
  if (!tv.length) return { ok: false, compared: 0, problems: ["no candles in the capture"] };
  const ours = await ourCandles(server, coin, tf, tv[0][0], tv[tv.length - 1][0]);
  const byT = new Map(ours.map((c) => [c[0], c]));
  const problems = [], missing = [], extra = [], diff = [], volDiff = [], diffT = new Set();
  const tvT = new Set(tv.map((c) => c[0]));
  // the live edge: candles of the last ten minutes before the capture may not have reached the history yet (the keeper
  // writes a closed candle a moment after its close); reported apart, never a failure
  const edge = Date.parse(cap.capturedAt || 0) - 10 * MIN_MS, lateMissing = [];
  for (const c of tv) {
    const o = byT.get(c[0]);
    if (!o) { (c[0] >= edge ? lateMissing : missing).push(iso(c[0])); continue; }
    for (const [k, name] of [[1, "open"], [2, "high"], [3, "low"], [4, "close"]]) if (!near(o[k], c[k])) { diff.push(`${iso(c[0])} ${name} tv ${c[k]} ours ${o[k]}`); diffT.add(c[0]); }
    if (c[5] != null && o[5] != null && !near(o[5], c[5], 0.01)) volDiff.push(`${iso(c[0])} volume tv ${c[5]} ours ${o[5]}`);
  }
  for (const o of ours) if (!tvT.has(o[0])) extra.push(iso(o[0]));
  // the step between candles: a hole on one side only would show above as missing or extra; a hole on both is Kraken's own
  const step = MINUTES[tf] * MIN_MS, holes = tf === "M" ? 0 : tv.filter((c, i) => i && c[0] - tv[i - 1][0] !== step).length;
  if (missing.length) problems.push(`${missing.length} TradingView candles missing on our side (first ${missing.slice(0, 3).join(", ")})`);
  if (extra.length) problems.push(`${extra.length} of our candles TradingView has not (first ${extra.slice(0, 3).join(", ")})`);
  if (diff.length) problems.push(`${diffT.size} candles with another open, high, low or close (first ${diff.slice(0, 3).join("; ")})`);
  return { ok: !problems.length, compared: tv.length, problems, note: `${holes} holes in TradingView's own series, ${volDiff.length} candles with a volume over 1% apart${lateMissing.length ? `, ${lateMissing.length} at the live edge not stored yet` : ""}`, volDiff: volDiff.slice(0, 5), diff: diff.slice(0, 20) };
}

function nexusCheck(cap) {
  if (!cap.lines) return { ok: false, compared: 0, problems: ["no drawings in the capture"] };
  const { report } = P.compare(cap);
  const problems = [];
  let compared = 0;
  for (const r of report) {
    compared += r.tv;
    if (!r.ok) problems.push(`${r.name}: TradingView ${r.tv}, Cockpit ${r.ours}; only TradingView ${r.onlyTv.slice(0, 3).join(" | ")}; only Cockpit ${r.onlyUs.slice(0, 3).join(" | ")}`);
  }
  return { ok: !problems.length, compared, problems, note: report.map((r) => `${r.name} ${r.tv}`).join(", ") };
}

function liquidityCheck(cap) {
  const b = bars(cap.candles), out = LS.liquiditySwings(b);
  if (b.length < 320) return { ok: true, compared: 0, problems: [], note: "too few candles for the warm-up" };
  const warm = b[300].time, last = b[b.length - 1].time;
  const inside = (t) => t != null && t >= warm && t < last, end = (t) => (t != null && t < last ? t : "future");
  const sets = (name, tv, ours) => { const a = new Set(tv), c = new Set(ours); const onlyTv = tv.filter((k) => !c.has(k)), onlyUs = ours.filter((k) => !a.has(k)); return { name, n: tv.length, onlyTv, onlyUs }; };
  const key = (l) => `${l.t} ${l.y} ${l.text}`;
  const L = sets("labels", cap.labels.filter((l) => inside(l.t)).map(key), out.labels.filter((l) => inside(l.t)).map(key));
  const zk = (z) => `${z.t1} ${end(z.t2)} ${z.top} ${z.bottom}`;
  const Z = sets("zones", cap.boxes.filter((x) => inside(x.t1) && x.border != null && (x.border >>> 24) === 0x80).map((x) => zk({ t1: x.t1, t2: x.t2, top: x.top, bottom: x.bottom })), out.zones.filter((z) => inside(z.t1)).map(zk));
  const lk = (l) => `${l.t1} ${end(l.t2)} ${l.y} ${l.dashed ? "dsh" : "sol"}`;
  const tvLines = cap.lines.filter((l) => l.color != null && (l.color >>> 24) > 0);
  const V = sets("levels", tvLines.filter((l) => inside(l.t1)).map((l) => lk({ t1: l.t1, t2: l.t2, y: l.y1, dashed: l.style === "dsh" })), out.levels.filter((l) => inside(l.t1)).map(lk));
  // the live levels (D86): TradingView's lines that still run past the last candle and are not dashed
  const tvLive = tvLines.filter((l) => (l.t2 == null || l.t2 >= last) && l.style !== "dsh").map((l) => `${l.y1}`).sort();
  const usLive = out.levels.filter((l) => l.live).map((l) => `${l.y}`).sort();
  const LV = sets("live levels", tvLive, usLive);
  const problems = [];
  for (const s of [L, Z, V, LV]) if (s.onlyTv.length || s.onlyUs.length) problems.push(`${s.name}: only TradingView ${s.onlyTv.slice(0, 3).join(" | ")}; only Cockpit ${s.onlyUs.slice(0, 3).join(" | ")}`);
  return { ok: !problems.length, compared: L.n + Z.n + V.n, problems, note: `${L.n} labels, ${Z.n} zones, ${V.n} levels, ${LV.n} live` };
}

function srCheck(cap) {
  const b = bars(cap.candles), ours = SR.srChannels(b), kind = { [SR.SETTINGS.res]: 0, [SR.SETTINGS.sup]: 1, [SR.SETTINGS.inCh]: 2 };
  const key = (top, bottom) => `${top}-${bottom}`;
  const us = ours.map((x) => key(x.top, x.bottom)).sort(), tv = cap.boxes.map((x) => key(x.top, x.bottom)).sort();
  const problems = [];
  if (JSON.stringify(us) !== JSON.stringify(tv)) problems.push(`channels: TradingView ${tv.join(" | ")}; Cockpit ${us.join(" | ")}`);
  const tvKind = new Map(cap.boxes.map((x) => [key(x.top, x.bottom), x.fill])), pairs = new Set(ours.map((x) => `${kind[x.color]}:${tvKind.get(key(x.top, x.bottom))}`));
  if (new Set([...pairs].map((p) => p.split(":")[0])).size !== pairs.size) problems.push(`colors: ${[...pairs].join(" ")}`);
  return { ok: !problems.length, compared: tv.length, problems, note: `${tv.length} channels` };
}

function cutCheck(cap, tf) {
  const our = OUR_TF[tf], ms = C.TF_MS[our];
  if (!ms) return { ok: true, compared: 0, problems: [], note: "no map on this timeframe" };
  const last = cap.candles[cap.candles.length - 1][0];
  const b = bars(cap.candles).filter((x) => x.time + ms <= last + 1).map(({ time, open, high, low, close }) => ({ time, open, high, low, close }));
  const strip = (e) => JSON.stringify(e);
  const evts = C.events(b, our), ser = C.series(b, our), problems = [];
  let cuts = 0;
  for (let k = 1; k <= 10; k++) {
    const i = Math.floor((b.length * k) / 11), T = b[i].time + ms;
    const cut = b.filter((x) => x.time + ms <= T), ev = C.events(cut, our);
    if (ev.some((e) => e.knownAt > T)) problems.push(`cut ${iso(T)}: an event known after the cut`);
    const a = evts.filter((e) => e.knownAt <= T).map(strip), c = ev.map(strip);
    if (a.length !== c.length || a.some((x, j) => x !== c[j])) problems.push(`cut ${iso(T)}: the events differ (${a.length} full, ${c.length} cut)`);
    const sc = C.series(cut, our), full = ser.ema.filter((x) => x.knownAt <= T);
    if (JSON.stringify(sc.ema) !== JSON.stringify(full)) problems.push(`cut ${iso(T)}: the EMA series differs`);
    cuts++;
  }
  return { ok: !problems.length, compared: cuts, problems, note: `${evts.length} events, ${cuts} cuts` };
}

async function main() {
  const argv = process.argv.slice(2);
  const coins = flag(argv, "coins", "BTC").split(","), tfs = flag(argv, "tfs", "15").split(",");
  const out = flag(argv, "out", path.join(__dirname, "..", "data", "parity", new Date().toISOString().slice(0, 10)));
  const server = flag(argv, "server", "http://localhost:8000"), doCapture = argv.includes("--capture");
  // --studies sr,liquidity,nexus: which to capture (TradingView's Basic plan runs two indicators at a time, so the channels go
  // in a second pass with Liquidity Swings taken off the chart); the compare reads whatever captures the folder holds
  const which = flag(argv, "studies", "sr,liquidity,nexus").split(",").map((k) => ({ sr: STUDIES[0][0], liquidity: STUDIES[1][0], nexus: STUDIES[2][0] })[k]).filter(Boolean);
  fs.mkdirSync(out, { recursive: true });
  const results = [], lines = [];
  for (const coin of coins) for (const tf of tfs) {
    if (doCapture) capture(coin, tf, out, which);
    const file = (suffix) => path.join(out, `${coin}USD-${tf}${suffix}.json`);
    const read = (suffix) => (fs.existsSync(file(suffix)) ? JSON.parse(fs.readFileSync(file(suffix), "utf8")) : null);
    const nx = read(""), lq = read("-liquidity-swings"), sr = read("-support-resistance-srchannel");
    const row = { coin, tf, checks: {} };
    const add = async (name, fn) => { try { row.checks[name] = await fn(); } catch (e) { row.checks[name] = { ok: false, compared: 0, problems: [String(e.message || e)] }; } };
    if (nx) { await add("candles", () => candlesCheck(nx, coin, tf, server)); await add("nexus", () => nexusCheck(nx)); await add("cut", () => cutCheck(nx, tf)); } else row.checks.nexus = { ok: false, compared: 0, problems: ["no capture"] };
    if (lq) await add("liquidity", () => liquidityCheck(lq)); else row.checks.liquidity = { ok: false, compared: 0, problems: ["no capture"] };
    if (sr) await add("sr", () => srCheck(sr)); else row.checks.sr = { ok: false, compared: 0, problems: ["no capture"] };
    results.push(row);
    for (const [name, c] of Object.entries(row.checks)) {
      const line = `${c.ok ? "ok  " : "FAIL"} ${coin} ${tf.padEnd(3)} ${name.padEnd(9)} ${String(c.compared).padStart(5)} compared${c.note ? "  (" + c.note + ")" : ""}`;
      lines.push(line); console.log(line);
      for (const p of c.problems || []) { lines.push("       " + p); console.log("       " + p); }
    }
  }
  const fails = results.flatMap((r) => Object.entries(r.checks).filter(([, c]) => !c.ok).map(([k]) => `${r.coin} ${r.tf} ${k}`));
  const tail = `${results.length} coin and timeframe pairs, ${results.length * 5 - fails.length} checks ok, ${fails.length} failed${fails.length ? ": " + fails.join(", ") : ""}`;
  lines.push(tail); console.log(tail);
  fs.writeFileSync(path.join(out, "results.json"), JSON.stringify({ at: new Date().toISOString(), server, results }, null, 1));
  fs.writeFileSync(path.join(out, "summary.txt"), lines.join("\n") + "\n");
  process.exitCode = fails.length ? 1 : 0;
}
if (require.main === module) run(main, { name: "parity_stress" });
module.exports = { candlesCheck, nexusCheck, liquidityCheck, srCheck, cutCheck };
