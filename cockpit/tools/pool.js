// A pool of child processes for the work of the tools (docs/simulator-design.md, The backtest, step by step: "Markets run
// side by side in a pool with a memory floor"). Each job goes to a fresh child running the worker script, never more at
// once than the pool's size, and no new child starts while the computer's free memory is under the floor, so a long run
// never takes the laptop from the trader. The answers come back in the order the jobs were given.
//
//   const P = require("./pool.js");
//   await P.run(workerPath, jobs, { size, floor, freemem, wait, timeout, onStart, onDone })
//     timeout: ms a job may take before its worker is ended and the job said as failed (0: no limit)
//     -> [{ value } | { error }], one a job. A worker gets its job by process.on("message") and answers with
//        process.send({ value }) or process.send({ error }). A child that ends without an answer is a failed job.
//   P.FLOOR   the floor, 6 GB of free memory
"use strict";
const os = require("os");
const { fork } = require("child_process");

const FLOOR = 6 * 1024 ** 3;
const SIZE = Math.max(1, Math.min(3, os.cpus().length - 1)); // the laptop's cores are full at three (CLAUDE.md, the browser tests)

function one(worker, job, timeout) {
  return new Promise((resolve) => {
    let answered = false, timer = null;
    const child = fork(worker, [], { stdio: ["ignore", "ignore", "pipe", "ipc"] });
    let err = "";
    child.stderr.on("data", (d) => { err = (err + d).slice(-500); });
    const done = (x) => { if (answered) return; answered = true; clearTimeout(timer); resolve(x); child.kill(); };
    if (timeout) timer = setTimeout(() => done({ error: `the worker gave no answer in ${Math.round(timeout / 1000)} s` }), timeout);
    child.on("message", (m) => done(m && "error" in m ? { error: String(m.error) } : { value: m ? m.value : null }));
    child.on("exit", (code) => done({ error: `the worker ended without an answer (${code}) ${err}`.trim() }));
    child.on("error", (e) => done({ error: String(e.message || e) }));
    child.send(job);
  });
}

async function run(worker, jobs, { size = SIZE, floor = FLOOR, freemem = os.freemem, wait = 2000, timeout = 0, onStart, onDone } = {}) {
  const out = new Array(jobs.length);
  let next = 0;
  async function lane() {
    while (next < jobs.length) {
      while (freemem() < floor) await new Promise((r) => setTimeout(r, wait)); // under the floor: wait for room
      if (next >= jobs.length) return;
      const k = next++;
      if (onStart) onStart(k, jobs[k]);
      out[k] = await one(worker, jobs[k], timeout);
      if (onDone) onDone(k, out[k]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, lane));
  return out;
}

module.exports = { run, FLOOR, SIZE };
