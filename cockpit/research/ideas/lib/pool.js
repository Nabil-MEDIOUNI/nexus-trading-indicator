// The pool of every idea's long runs: several jobs side by side, never past the laptop's memory. A job is one process
// (one coin, one setup). A new job starts only while the free memory, less what the jobs just started will still take,
// stays above the floor, and never more than `max` at once. Every job runs below normal priority, so the trader's own work
// stays quick. When memory is short the pool waits. With nothing running it always starts one job, so it cannot stall.
//
//   const { run } = require("../lib/pool.js");
//   const res = await run([{ name: "cases-BTC", cmd: process.execPath, args: ["cases.js", "london", "sealed", "--coins", "BTC"] }], { logDir });
//   res: [{ name, code, seconds }], in the order given. A job's output goes to <logDir>/<name>.log.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const GB = 1024 ** 3;
const DEFAULTS = { max: 4, floorGb: 6, jobGb: 2.5, settleMs: 30000, tickMs: 1000 };

// may one more job start now? free: bytes free, running: [{ startedAt }], now: ms
function mayStart(free, running, now, o) {
  if (!running.length) return true;
  if (running.length >= o.max) return false;
  // a job younger than settleMs has not taken its memory yet: count it as jobGb still to come
  const coming = running.filter((r) => now - r.startedAt < o.settleMs).length * o.jobGb * GB;
  return free - coming - o.jobGb * GB >= o.floorGb * GB;
}

function run(jobs, opts = {}) {
  const o = { ...DEFAULTS, ...opts }, say = o.log || (() => {});
  if (o.logDir) fs.mkdirSync(o.logDir, { recursive: true });
  const free = o.freemem || (() => os.freemem());
  return new Promise((resolve) => {
    const queue = jobs.map((j, i) => ({ ...j, i })), running = [], done = new Array(jobs.length);
    let timer = null;
    const finish = () => { if (!queue.length && !running.length) { clearInterval(timer); resolve(done); } };
    const start = (j) => {
      const out = o.logDir ? fs.openSync(path.join(o.logDir, `${j.name}.log`), "w") : "ignore";
      const child = spawn(j.cmd, j.args || [], { cwd: j.cwd || process.cwd(), env: { ...process.env, ...(j.env || {}) }, stdio: ["ignore", out, out], windowsHide: true });
      const r = { job: j, startedAt: Date.now() };
      running.push(r);
      try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* the job ended already, or the system does not allow it */ }
      const end = (code) => {
        if (r.ended) return;
        r.ended = true;
        if (typeof out === "number") fs.closeSync(out);
        running.splice(running.indexOf(r), 1);
        done[j.i] = { name: j.name, code, seconds: Math.round((Date.now() - r.startedAt) / 100) / 10 };
        say(`${j.name}: ${code === 0 ? "done" : `failed with ${code}`} in ${done[j.i].seconds}s (${running.length} running, ${queue.length} waiting)`);
        tick(); finish();
      };
      child.on("error", () => end(-1));
      child.on("exit", (code) => end(code == null ? -1 : code));
    };
    const tick = () => { while (queue.length && mayStart(free(), running, Date.now(), o)) start(queue.shift()); };
    timer = setInterval(tick, o.tickMs);
    tick(); finish();
  });
}

module.exports = { run, mayStart, DEFAULTS };
