#!/usr/bin/env node
// Reproduces the legacy kill-zone matrix (killzone-matrix-v1.js with the frozen engine 2026-09-25-a next to it) from recorded
// inputs, so the redesign starts from a hashed, repeatable baseline. Research only, Legacy provenance.
//   node --max-old-space-size=8000 cockpit/research/legacy/run-legacy-baseline.js [--days 730] [--as-of 2026-09-20T00:00:00Z]
// The legacy script measured its window from Date.now(); here the clock is pinned to --as-of so two runs read identical inputs.
// Writes the full output to cockpit/data/research/legacy-matrix-v1/<as-of>/ and a small tracked manifest and summary to
// cockpit/research/runs/legacy-matrix-v1/.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { flag, run } = require("../../tools/cli-flags.js");

const ROOT = path.join(__dirname, "..", "..");
const CACHE = path.join(ROOT, "data", "cache");
const hashFile = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const hashStr = (s) => crypto.createHash("sha256").update(s).digest("hex");

// the same file choice as killzone-matrix-v1.js cached()
function chosen(coin, tf, days) {
  const re = new RegExp(`^${coin}_${tf}_(\\d+)_(\\d{4}-\\d{2}-\\d{2})\\.json$`);
  const files = fs.readdirSync(CACHE).map((f) => [f, re.exec(f)]).filter(([, m]) => m && +m[1] >= days).sort((a, b) => (a[1][2] < b[1][2] ? 1 : a[1][2] > b[1][2] ? -1 : +a[1][1] - +b[1][1]));
  return files.length ? files[0][0] : null;
}

async function main() {
  const argv = process.argv.slice(2);
  const days = flag(argv, "days", 730, { type: "int", min: 30, max: 1500 });
  const asOf = flag(argv, "as-of", "2026-09-20T00:00:00Z");
  const asOfMs = Date.parse(asOf);
  if (!Number.isFinite(asOfMs)) throw new Error("--as-of must be an ISO time");
  const realNow = Date.now;
  Date.now = () => asOfMs; // the legacy window is measured from here
  const legacy = require("./killzone-matrix-v1.js");
  const E = require("./engine-2026-09-25-a/market.js");
  const S = require("./engine-2026-09-25-a/detector.js");
  const inputs = [];
  for (const coin of E.WATCHLIST) {
    for (const [tf, span] of [["5m", days + 1], ["15m", days + 1], ["1h", days + 61], ["4h", days + 61], ["1d", days + 61]]) {
      const f = chosen(coin, tf, span);
      inputs.push({ coin, tf, file: f, sha256: f ? hashFile(path.join(CACHE, f)) : null, source: "binance (BINANCE_PAIRS, USDT quote) via tools/backtest.js cache" });
    }
  }
  const all = { days, asOf, engineVersion: S.ENGINE_VERSION, k: [], m: [], tooTight: 0, perCoin: {} };
  const t0 = realNow();
  for (const coin of E.WATCHLIST) {
    const r = legacy.study(coin, days);
    all.k.push(...r.kzRows); all.m.push(...r.moments); all.tooTight += r.tooTight;
    all.perCoin[coin] = { killzones: r.kzRows.length, moments: r.moments.length, tooTight: r.tooTight };
    console.error(`${coin}: ${r.kzRows.length} killzones, ${r.moments.length} moments`);
  }
  const body = JSON.stringify(all);
  const outDir = path.join(ROOT, "data", "research", "legacy-matrix-v1", asOf.replace(/[:.]/g, "-"));
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, "killzone-study.json");
  fs.writeFileSync(outFile, body);
  // summary: counts by session, trigger timeframe, event and move kind, and the legacy fixed-R outcome proxy
  const by = {};
  const add = (k, m) => {
    const x = (by[k] = by[k] || { moments: 0, choch: 0, bos: 0, reversal: 0, continuation: 0, both: 0, inside: 0, stoppedBeforeHorizon: 0, fav2_5: 0 });
    x.moments++; x[m.ev === "CHoCH" ? "choch" : "bos"]++; x[m.kind]++; if (m.stopped) x.stoppedBeforeHorizon++; if (m.fav >= 2.5) x.fav2_5++;
  };
  for (const m of all.m) { add(`${m.sess}|${m.tf}`, m); add(`${m.sess}|all`, m); }
  const kz = {};
  for (const k of all.k) kz[k.sess] = (kz[k.sess] || 0) + 1;
  const reps = {};
  for (const m of all.m) { const k = m.sess; (reps[k] = reps[k] || []); if (reps[k].length < 3) reps[k].push(m); }
  const legacyFields = Object.keys(all.m[0] || {});
  const summary = { killzonesBySession: kz, momentsBySessionTf: by, tooTight: all.tooTight, perCoin: all.perCoin, legacyMomentFields: legacyFields, representativeRows: reps };
  const manifest = {
    schema: "nexus-run-manifest/1", kind: "legacy-matrix-reproduction", status: "legacy", runId: `legacy-matrix-v1@${asOf}`,
    command: `node --max-old-space-size=8000 cockpit/research/legacy/run-legacy-baseline.js --days ${days} --as-of ${asOf}`,
    generatedAt: new Date(realNow()).toISOString(), asOf, days, runSeconds: Math.round((realNow() - t0) / 1000),
    code: Object.fromEntries(["killzone-matrix-v1.js", "engine-2026-09-25-a/market.js", "engine-2026-09-25-a/detector.js", "engine-2026-09-25-a/killzone-compare.js", "engine-2026-09-25-a/killzone-groups.js", "engine-2026-09-25-a/conditions.js", "engine-2026-09-25-a/order-blocks.js"].map((f) => [f, hashFile(path.join(__dirname, f))])),
    inputs, output: { file: path.relative(ROOT, outFile).replace(/\\/g, "/"), sha256: hashStr(body), moments: all.m.length, killzones: all.k.length },
    source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; not Kraken prices" },
  };
  const tracked = path.join(__dirname, "..", "runs", "legacy-matrix-v1");
  fs.mkdirSync(tracked, { recursive: true });
  const prevManifest = path.join(tracked, "manifest.json");
  let reproduced = null;
  if (fs.existsSync(prevManifest)) {
    const p = JSON.parse(fs.readFileSync(prevManifest, "utf8"));
    if (p.asOf === asOf && p.days === days) reproduced = { previousOutputSha256: p.output.sha256, identical: p.output.sha256 === manifest.output.sha256, previousGeneratedAt: p.generatedAt };
  }
  manifest.reproduction = reproduced;
  fs.writeFileSync(prevManifest, JSON.stringify(manifest, null, 2));
  fs.writeFileSync(path.join(tracked, "summary.json"), JSON.stringify(summary, null, 2));
  console.error(`written ${outFile} (${all.m.length} moments, sha256 ${manifest.output.sha256.slice(0, 12)})${reproduced ? `; reproduction ${reproduced.identical ? "IDENTICAL" : "DIFFERS"}` : ""}`);
}

if (require.main === module) run(main, { name: "legacy_baseline" });
