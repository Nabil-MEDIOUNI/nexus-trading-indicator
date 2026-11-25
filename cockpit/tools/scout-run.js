// A backtest's run, as the server starts it (server/simulator_scout.py): one JSON job on stdin,
//   { setup, markets: [{ coin, from, to }], sets, seed, budget, out }
// every market not yet in `out` read in the pool (tools/pool.js), its answer written there as <coin>.json the moment it
// ends (a lost market as <coin>.error.json), so a run stopped half way picks up where it was. One line on stdout a market:
//   {"done": n, "of": n, "coin": "BTC", "ok": true}
"use strict";
const fs = require("fs");
const path = require("path");
const Pool = require("./pool.js");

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
  const jobs = left.map((m) => ({ coin: m.coin, setup: job.setup, from: m.from, to: m.to, sets: job.sets, seed: job.seed, budget: job.budget, part: job.part, hold: job.hold }));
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
