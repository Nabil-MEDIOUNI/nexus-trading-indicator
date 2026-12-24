// Which of the two places does price reach first, the one over it or the one under it? The question under A and B, counted on the Study
// weeks that another Study week follows. The places and the bias are the top down key of the drills (lab/drill.js). Without an edge the way up
// comes first with the chance down / (up + down), the distances to the two places: every line below is measured against that.
//   node cockpit/lab/ways-count.js            all 7 markets, 3 at a time
//   node cockpit/lab/ways-count.js COIN       one market, a line a moment (what the first form reads)
"use strict";
const fs = require("node:fs"), path = require("node:path"), { execFile } = require("node:child_process"), { createHash } = require("node:crypto");
const D = require("./drill.js"), T = require("../tools/history-candles.js"), { DatabaseSync } = require("node:sqlite");
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"], DAY = 86400000, WEEK = 7 * DAY, TF = { "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": DAY }, HOURS = [8, 12, 16, 20];

const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" });
// the first of the two prices the candles after the moment reach: 1 up, -1 down, null both in one candle or neither
function first(candles, up, down) {
  for (const c of candles) { const u = c.high >= up, d = c.low <= down; if (u && d) return null; if (u) return 1; if (d) return -1; }
  return null;
}
const fair = (price, up, down) => (price - down) / (up - down);

function weeks() {
  const all = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "build", "split.json"), "utf8")).weeks.study, has = new Set(all.map((w) => Date.parse(w)));
  return all.filter((w) => has.has(Date.parse(w) + WEEK));
}
function* market(coin) {
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  for (const week of weeks()) {
    const from = Date.parse(week), to = from + 2 * WEEK, all = {};
    for (const [tf, ms] of Object.entries(TF)) all[tf] = T.load(db, coin, tf, from - 300 * ms, to).filter((c) => c.time + ms <= to);
    if (all["1d"].length < 100) continue;
    for (let t = from; t < from + 5 * DAY; t += TF["1h"]) {
      const hour = +berlin.format(t); if (!HOURS.includes(hour)) continue;
      const bars = Object.fromEntries(Object.entries(all).map(([tf, l]) => [tf, l.filter((c) => c.time + TF[tf] <= t).slice(-300).map((c) => [c.time, c.open, c.high, c.low, c.close])]));
      if (!bars["15m"].length || bars["4h"].length < 100) continue;
      const { key: k } = D.key({ concept: "topdown", tf: "15m", moment: t, bars }), price = bars["15m"].at(-1)[4];
      if (!k.above || !k.below) { yield { t, none: true }; continue; }
      const p = fair(price, k.above.low, k.below.high), got = first(all["15m"].filter((c) => c.time >= t), k.above.low, k.below.high);
      yield { t, coin, week, hour, bias: k.bias, four: k.four, daily: k.daily, inside: k.inside, p, got };
    }
  }
}
// rows with a side each: how often that side came first against its chance, with the t by whole weeks
function line(name, rows) {
  const by = new Map(); let n = 0, sum = 0, won = 0, chance = 0;
  for (const { side, p, got, week } of rows) { const f = side === 1 ? p : 1 - p, w = got === side ? 1 : 0; won += w; chance += f; sum += w - f; n++; const x = by.get(week) || [0, 0]; x[0] += w - f; x[1]++; by.set(week, x); }
  if (!n) return `${name.padEnd(34)}    0`;
  const m = sum / n, err = Math.sqrt([...by.values()].reduce((a, [s, c]) => a + (s - m * c) ** 2, 0)) / n;
  return `${name.padEnd(34)}${String(n).padStart(6)}   first ${(100 * won / n).toFixed(1)}%   by distance ${(100 * chance / n).toFixed(1)}%   more by ${(100 * m >= 0 ? "+" : "") + (100 * m).toFixed(1)}   t ${(m / err).toFixed(1)}`;
}
const half = (week) => ["learn", "confirm"][createHash("sha256").update(week).digest()[0] % 2];

async function main() {
  const run = (coin) => new Promise((ok, no) => execFile(process.execPath, ["--no-warnings", __filename, coin], { maxBuffer: 1 << 28, windowsHide: true }, (e, out) => (e ? no(e) : ok(out.trim().split("\n").filter(Boolean).map((x) => JSON.parse(x))))));
  const todo = [...COINS], rows = []; await Promise.all([0, 1, 2].map(async () => { while (todo.length) rows.push(...await run(todo.shift())); }));
  const two = rows.filter((r) => !r.none), done = two.filter((r) => r.got !== null), way = { up: 1, down: -1 };
  console.log(`${rows.length} moments, ${two.length} with a place on both sides, ${two.length - done.length} of those without a first one`);
  const on = (f, side) => done.filter(f).map((r) => ({ ...r, side: side(r) })), agreed = (r) => r.bias !== "split", bias = (r) => way[r.bias];
  console.log(line("up, all moments", on(() => true, () => 1)));
  console.log(line("THE BIAS, daily and 4H agree", on(agreed, bias)));
  for (const h of ["learn", "confirm"]) console.log(line(`  ${h}`, on((r) => agreed(r) && half(r.week) === h, bias)));
  console.log(line("  since 2022", on((r) => agreed(r) && r.week >= "2022", bias)));
  for (const s of ["up", "down"]) console.log(line(`  bias ${s}`, on((r) => r.bias === s, bias)));
  for (const c of COINS) console.log(line(`  ${c}`, on((r) => agreed(r) && r.coin === c, bias)));
  console.log("only looked at:"); console.log(line("split, the 4H's way", on((r) => !agreed(r), (r) => way[r.four])));
  for (const h of HOURS) console.log(line(`bias at ${h}:00`, on((r) => agreed(r) && r.hour === h, bias)));
  console.log(line("inside a demand, up", on((r) => r.inside === "demand", () => 1))); console.log(line("inside a supply, down", on((r) => r.inside === "supply", () => -1)));
}
if (require.main === module) { if (process.argv[2]) { for (const r of market(process.argv[2])) process.stdout.write(JSON.stringify(r) + "\n"); } else main(); }
module.exports = { first, fair, line, half };
