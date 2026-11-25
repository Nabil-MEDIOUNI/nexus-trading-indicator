// A backtest's run, as the server starts it (server/simulator_scout.py): one JSON job on stdin,
//   { setup, markets: [{ coin, from, to }], sets, seed, budget, out }
// every market not yet in `out` read in the pool (tools/pool.js), its answer written there as <coin>.json the moment it
// ends (a lost market as <coin>.error.json), so a run stopped half way picks up where it was. One line on stdout a market:
//   {"done": n, "of": n, "coin": "BTC", "ok": true}
"use strict";
const fs = require("fs");
const path = require("path");
const Pool = require("./pool.js");

// a month at a time, so years of BTC and ETH minutes are never held at once. A silence that runs across a month's end is
// one: two that touch are joined
function silencesOver(from, to) {
  const { DatabaseSync } = require("node:sqlite");
  const T = require("./history-candles.js"), S = require("../engine/silences.js");
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || T.HISTORY, { readOnly: true }), out = [];
  try {
    const ask = db.prepare("SELECT t FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t"), MONTH = 30 * 86400000;
    for (let a = from; a < to; a += MONTH) {
      const z = Math.min(to, a + MONTH), times = (pair) => ask.all(pair, a, z).map((r) => r.t);
      for (const s of S.silencesOfBoth(times("BTC"), times("ETH"), a, z)) {
        const last = out[out.length - 1];
        if (last && s[0] <= last[1] + 60000) last[1] = Math.max(last[1], s[1]);
        else out.push([s[0], s[1]]);
      }
    }
  } finally { db.close(); }
  return out;
}

let input = "";
process.stdin.on("data", (d) => { input += d; });
process.stdin.on("end", async () => {
  const job = JSON.parse(input);
  fs.mkdirSync(job.out, { recursive: true });
  // its process id while it runs: a server restarted under it never starts the same run beside it
  const pidfile = path.join(job.out, "run.pid");
  fs.writeFileSync(pidfile, String(process.pid));
  process.on("exit", () => { try { fs.rmSync(pidfile); } catch (e) { /* gone already */ } });
  const file = (coin, err) => path.join(job.out, `${coin}${err ? ".error" : ""}.json`);
  const left = job.markets.filter((m) => !fs.existsSync(file(m.coin)));
  let done = job.markets.length - left.length;
  // part: the part of the history the backtest reads (PLAN.md Chapter 2): Check for a frozen setup
  // the exchange's silences over the whole span, read once (BTC and ETH, engine/silences.js): a window with one is thin
  const silences = left.length ? silencesOver(Math.min(...left.map((m) => m.from)) - 86400000, Math.max(...left.map((m) => m.to))) : [];
  const jobs = left.map((m) => ({ coin: m.coin, setup: job.setup, from: m.from, to: m.to, sets: job.sets, seed: job.seed, budget: job.budget, part: job.part, hold: job.hold, silences: silences.filter(([a, b]) => b >= m.from - 86400000 && a < m.to) }));
  await Pool.run(path.join(__dirname, "scout-worker.js"), jobs, {
    size: job.size || Pool.SIZE,
    timeout: job.timeout || 3 * 3600000, // a worker that hangs gives its market up after three hours
    floor: job.floor != null ? job.floor : Pool.FLOOR,
    onDone: (k, got) => {
      const m = left[k];
      // written whole, then moved into place: a file of the folder is never half written
      const to = file(m.coin, !!got.error), tmp = `${to}.part`;
      fs.writeFileSync(tmp, JSON.stringify(got.error ? { coin: m.coin, error: got.error } : got.value));
      fs.renameSync(tmp, to);
      done += 1;
      process.stdout.write(`${JSON.stringify({ done, of: job.markets.length, coin: m.coin, ok: !got.error })}\n`);
    },
  });
});
