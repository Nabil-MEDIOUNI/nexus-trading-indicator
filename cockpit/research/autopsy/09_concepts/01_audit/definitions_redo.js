// Item s0.11, the second batch of the definitions audit. The first batch (definitions_pick.js) left three gaps:
//   1. Two moments of JTO had no 15m candle at the moment (a thin coin, the chart has nothing to show): L3 and S2 get a
//      replacement on another coin, drawn with the seed 20261027 from the coins the definition does not use yet.
//   2. The Daily chart builds its forming candle from the 15m candles closed by the moment (web/candle-client.js formingAt,
//      BASE "1d": "15m"), so a touch in the last 14 minutes is not on it yet: the three L4 moments are shot again at the close
//      of the 15m candle that holds the touch.
//   3. N6 was shot at the fill, when the gap is already touched and the chart no longer draws it: the three N6 moments are
//      shot again at the signal.
// Run (from the repo root, a few seconds):
//   node cockpit/research/autopsy/09_concepts/01_audit/definitions_redo.js
// Reads and writes in %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/definitions/: reads picks.json, writes
// moments2.json (for shoot.js) and picks2.json (the new moments with their facts).
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("../02_common/events.js");
const { rng } = require("./definitions_pick.js");

const OUT = path.join(E.OUT_ROOT, "audit", "definitions");
const M15 = 15 * 60000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");
const SAFE = ["BTC", "ETH", "SOL", "XRP", "LTC", "LINK", "ADA", "DOGE", "DOT", "ATOM"];

function touchesOf(coin) {
  const text = fs.readFileSync(path.join(E.OUT_ROOT, "learning", `events-${coin}.jsonl`), "utf8"), out = [];
  let a = 0;
  while (a < text.length) {
    let z = text.indexOf("\n", a);
    if (z < 0) z = text.length;
    if (text.startsWith('{"kind":"touch"', a)) out.push(JSON.parse(text.slice(a, z)));
    a = z + 1;
  }
  return out;
}

function main() {
  const picks = JSON.parse(fs.readFileSync(path.join(OUT, "picks.json"), "utf8")).picks, R = rng(20261027), out = [];
  for (const [id, ok] of [["L3", (e) => e.name === "P4HH" || e.name === "P4HL"], ["S2", () => true]]) {
    const used = new Set(picks[id].map((m) => m.coin)), days = new Set(picks[id].map((m) => m.day));
    const coins = SAFE.filter((c) => !used.has(c));
    const coin = coins[Math.floor(R() * coins.length)], pool = touchesOf(coin).filter((e) => ok(e) && e.close5 && !days.has(e.day));
    const e = pool[Math.floor(R() * pool.length)];
    out.push({ def: id, why: "replaces the JTO moment, no 15m candle at the moment", coin, day: e.day, tfs: ["15m"], level: e.name, levelPrice: e.price, high: e.side === 1, rel: e.rel, window: e.key, touch: iso(e.tTouch), close5: { t: iso(e.close5.t), price: e.close5.price }, beyond5: e.beyond5, at: e.close5.t });
  }
  for (const m of picks.L4) {
    const t = Date.parse(m.touch.replace(" ", "T") + ":00Z"), at = t - (t % M15) + M15;
    out.push(Object.assign({}, m, { def: "L4", why: "the Daily's forming candle holds the touch only once its 15m candle closed", at, tfs: ["1d"] }));
  }
  for (const m of picks.N6) out.push(Object.assign({}, m, { def: "N6", why: "at the signal, before the gap is touched", at: m.play.sigMs, tfs: ["5m"] }));
  const moments = out.map((m) => {
    m.atIso = iso(m.at);
    m.id = `${m.def}-r-${m.coin}-${m.atIso.replace(/[-: ]/g, "").slice(0, 12)}`.toLowerCase();
    return { id: m.id, coin: m.coin, at: m.at, tfs: m.tfs };
  });
  fs.writeFileSync(path.join(OUT, "moments2.json"), JSON.stringify(moments, null, 1));
  fs.writeFileSync(path.join(OUT, "picks2.json"), JSON.stringify({ seed: 20261027, built: new Date().toISOString(), picks: out }, null, 1));
  console.log(moments.map((m) => `${m.id} ${m.tfs}`).join("\n"));
}

if (require.main === module) main();
