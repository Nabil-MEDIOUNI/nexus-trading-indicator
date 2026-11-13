// The pool of every idea's long runs (cockpit/research/ideas/lib/pool.js): it never starts a job the memory has no room
// for, never more than its maximum at once, and it cannot stall with nothing running.
// Run: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { run, mayStart, DEFAULTS } = require("../research/ideas/lib/pool.js");

const GB = 1024 ** 3, o = { ...DEFAULTS, max: 4, floorGb: 6, jobGb: 2.5, settleMs: 30000 };

test("with nothing running a job always starts, even when memory is short", () => {
  assert.equal(mayStart(1 * GB, [], 0, o), true);
});

test("a job starts only when the floor still holds after it", () => {
  const old = [{ startedAt: 0 }];
  assert.equal(mayStart(8.4 * GB, old, 60000, o), false); // 8.4 - 2.5 is under the floor of 6
  assert.equal(mayStart(8.6 * GB, old, 60000, o), true);
});

test("a job that just started still counts for the memory it has not taken yet", () => {
  assert.equal(mayStart(10 * GB, [{ startedAt: 59000 }], 60000, o), false); // 10 - 2.5 to come - 2.5 is under 6
  assert.equal(mayStart(10 * GB, [{ startedAt: 0 }], 60000, o), true);
});

test("never more than the maximum at once, whatever the memory", () => {
  assert.equal(mayStart(100 * GB, [1, 2, 3, 4].map(() => ({ startedAt: 0 })), 60000, o), false);
});

test("the jobs run, at most the maximum at once, and each result says how it ended", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pool-")), mark = path.join(dir, "marks.txt");
  // each job writes "in", waits, writes "out": the most "in" without an "out" is the most at once
  const code = (n) => `const fs=require("fs");fs.appendFileSync(${JSON.stringify(mark)},"in ");setTimeout(()=>{fs.appendFileSync(${JSON.stringify(mark)},"out ");process.exit(${n});},300)`;
  const jobs = [0, 0, 3, 0, 0].map((n, i) => ({ name: `job${i}`, cmd: process.execPath, args: ["-e", code(n)] }));
  const res = await run(jobs, { max: 2, floorGb: 0, jobGb: 0, tickMs: 20, logDir: dir });
  assert.deepEqual(res.map((r) => r.name), jobs.map((j) => j.name));
  assert.deepEqual(res.map((r) => r.code), [0, 0, 3, 0, 0]);
  let open = 0, most = 0;
  for (const l of fs.readFileSync(mark, "utf8").split(" ").filter(Boolean)) { open += l === "in" ? 1 : -1; most = Math.max(most, open); }
  assert.equal(most, 2);
  assert.ok(fs.existsSync(path.join(dir, "job0.log")));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("with memory short the jobs still all run, one after the other", async () => {
  const jobs = [0, 1, 2].map((i) => ({ name: `j${i}`, cmd: process.execPath, args: ["-e", "0"] }));
  const res = await run(jobs, { max: 4, floorGb: 6, jobGb: 2.5, tickMs: 20, freemem: () => 1 * GB });
  assert.deepEqual(res.map((r) => r.code), [0, 0, 0]);
});
