#!/usr/bin/env node
// The snapshot of one closed trade for the post-trade AI review (engine/post-review.js), printed as JSON on stdout.
// The server runs it in the background when a loss is saved (server/ai_review.py); it never writes anything.
//   node cockpit/tools/post-review-snapshot.js --id <journal id> [--url http://127.0.0.1:8000]
// Candles come from the server's candle store. NEXUS_POST_REVIEW_FIXTURE=<file with { m5, m15, h1, h4, d }> uses saved candles
// instead (tests), and NEXUS_POST_REVIEW_NOW=<ms> sets the clock (tests replay a past day).
const fs = require("fs");
const P = require("../engine/post-review.js");
const { flag, run } = require("./cli-flags.js");

const DAY = 86400000;
async function candles(url, coin, entryAt, now) {
  if (process.env.NEXUS_POST_REVIEW_FIXTURE) return JSON.parse(fs.readFileSync(process.env.NEXUS_POST_REVIEW_FIXTURE, "utf8"));
  const plan = { m5: ["5m", 3], m15: ["15m", 8], h1: ["1h", 30], h4: ["4h", 120], d: ["1d", 260] }, out = {};
  await Promise.all(Object.entries(plan).map(async ([k, [tf, days]]) => {
    const to = k === "m5" ? now : Math.min(now, entryAt + DAY); // 5m candles go on after the exit, for the candidates and the path
    const res = await fetch(`${url}/api/candles?coin=${encodeURIComponent(coin)}&tf=${tf}&from=${Math.floor(entryAt - days * DAY)}&to=${Math.floor(to)}&forming=0`, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`candles ${coin} ${tf}: the server answered ${res.status}`);
    const d = await res.json();
    out[k] = (d.candles || []).map((a) => ({ time: a[0], open: a[1], high: a[2], low: a[3], close: a[4], volume: a[5] }));
  }));
  return out;
}

async function main() {
  const argv = process.argv.slice(2);
  const id = flag(argv, "id", "");
  const url = flag(argv, "url", process.env.NEXUS_URL || "http://127.0.0.1:8000");
  if (!id) throw new Error("--id is required");
  const res = await fetch(`${url}/api/journal`, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`journal: the server answered ${res.status}`);
  const trade = ((await res.json()).entries || []).find((e) => e.id === id);
  if (!trade) throw new Error("no such trade");
  if (trade.status !== "closed") throw new Error("the trade is still open");
  const now = +process.env.NEXUS_POST_REVIEW_NOW || Date.now();
  const J = require("../engine/journal-rules.js"), entryAt = J.entryAt(trade);
  const snap = P.buildSnapshot(trade, await candles(url, trade.coin, entryAt, now), now);
  if (!P.entryIsClean(snap)) throw new Error("the entry evidence contains data from after the entry");
  process.stdout.write(JSON.stringify(snap));
}

if (require.main === module) run(main, { name: "post_review_snapshot" });
