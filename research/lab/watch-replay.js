// The watch's stress test on the stored history (LAB.md board line 3.5): past days played through the watch's live path
// (watch.js tickCore) as if they were arriving, each minute seen only once it closed and `lag` seconds more, every 5
// seconds around each 5m close, then set beside the count of the whole day (compareDay). On final candles the live path
// must give the count's cases, one for one and on time: any row else is a fault of the watch itself, not of the feed.
//
//   node research/lab/watch-replay.js [--days 60] [--lag 20] [--to YYYY-MM-DD]
//
// It reads the history read only and writes research/lab sheet 3.5-watch-replay.json.
"use strict";

const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const W = require("./watch.js");
const { clocksOf } = require("./clocks.js");
const { zoneParts } = require("./mornings.js");

const MIN = 60000, M5 = 5 * MIN, DAY = 86400000;
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };

function main() {
  const { DatabaseSync } = require("node:sqlite");
  const { HISTORY_DB, dataHome } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
  const db = new DatabaseSync(HISTORY_DB, { readOnly: true });
  const days = Number(arg("--days", 60)), lag = Number(arg("--lag", 20)) * 1000;
  const lastBtc = db.prepare("SELECT MAX(t) AS t FROM m1 WHERE pair='BTC'").get().t;
  let to = arg("--to", null) || zoneParts(lastBtc - 2 * DAY, "Europe/Berlin").date;
  const dates = [];
  for (let d = to; dates.length < days; d = new Date(Date.parse(`${d}T12:00:00Z`) - DAY).toISOString().slice(0, 10)) dates.unshift(d);

  // the live reader sees a minute once it closed and lag more
  const full = W.reader(db);
  let now = 0;
  const live = { ...full, bars: (coin, a, b) => full.bars(coin, a, Math.min(b, now - lag - MIN + 1)), silences: (a, b) => full.silences(a, Math.min(b, now - lag)) };
  const out = [], t0 = Date.now();
  const total = { events: 0, same: 0, late: 0, missing: 0, extra: 0, notWatched: 0 };
  for (const date of dates) {
    const c = clocksOf(date);
    const state = W.fresh(c.asia.to - 10 * MIN);
    const ticks = [];
    for (let t = c.asia.to - 10 * MIN; t <= c.nyOpen + 10 * MIN; t += M5) for (let s = 0; s < M5; s += W.TICK_MS) if (s <= lag + 30000 || s >= M5 - 10000) ticks.push(t + s);
    // the watch ticks every 5 s: the ticks far from a 5m close see nothing new, so only their span is kept
    let last = null;
    for (const t of ticks) {
      if (last != null && t - last > W.TICK_MS) state.watched = W.addSpan(state.watched, last, t), (state.lastTick = t - W.TICK_MS);
      now = t;
      W.tickCore(state, t, { history: { state: "current" } }, live);
      last = t;
    }
    now = Infinity;
    const d = W.compareDay(state, date, W.countDay(date, full), Date.now());
    for (const k of Object.keys(total)) total[k] += d[k];
    out.push(d);
    process.stdout.write(`${date}: ${d.events} events, ${d.same} same, ${d.late} late, ${d.missing} missing, ${d.extra} extra, ${d.notWatched} not watched, delay ${JSON.stringify(d.delayS)}\n`);
  }
  const sheet = {
    sheet: "3.5 the watch's replay on stored candles",
    made: new Date().toISOString(),
    note: `The watch's live path played on ${days} stored days to ${to}, each minute seen ${lag / 1000} s after it closed, set beside the count of each whole day. Final candles: every row else than the same is a fault of the watch.`,
    lagS: lag / 1000,
    totals: total,
    seconds: Math.round((Date.now() - t0) / 1000),
    days: out,
  };
  const dir = path.join(dataHome("lab"), "sheets");
  fs.mkdirSync(dir, { recursive: true });
  W.writeWhole(path.join(dir, "3.5-watch-replay.json"), sheet);
  console.log(JSON.stringify({ totals: total, seconds: sheet.seconds }));
  db.close();
  return total.late + total.missing + total.extra + total.notWatched ? 1 : 0;
}

if (require.main === module) process.exit(main());
