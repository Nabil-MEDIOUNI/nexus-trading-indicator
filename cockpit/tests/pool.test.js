// The pool of tools/pool.js: work run side by side in child processes, never more than its size, never a new one while
// the free memory is under its floor, every answer in the order it was asked, a failed job said as failed.
// Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const P = require("../tools/pool.js");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-pool-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
// a worker: answers its input doubled after a wait, fails on 13, and says how many run beside it through a file each
const worker = path.join(dir, "worker.js");
fs.writeFileSync(worker, `
const fs = require("fs"), path = require("path");
process.on("message", async (x) => {
  const me = path.join(${JSON.stringify(dir)}, "running-" + x.n);
  fs.writeFileSync(me, "1");
  const beside = fs.readdirSync(${JSON.stringify(dir)}).filter((f) => f.startsWith("running-")).length;
  await new Promise((r) => setTimeout(r, 120));
  fs.rmSync(me);
  if (x.n === 13) { process.send({ error: "thirteen" }); return; }
  if (x.n === 99) return; // hangs: never answers
  process.send({ value: { n: x.n, double: x.n * 2, beside } });
});
`);

test("every job is answered in the order it was asked, never more at once than the size", async () => {
  const jobs = Array.from({ length: 9 }, (_, n) => ({ n }));
  const got = await P.run(worker, jobs, { size: 3, floor: 0 });
  assert.deepStrictEqual(got.map((x) => x.value.double), jobs.map((j) => j.n * 2));
  assert.ok(Math.max(...got.map((x) => x.value.beside)) <= 3, "three at most");
  assert.ok(Math.max(...got.map((x) => x.value.beside)) >= 2, "side by side");
});

test("a failed job is said as failed, the others still answered", async () => {
  const got = await P.run(worker, [{ n: 1 }, { n: 13 }, { n: 2 }], { size: 2, floor: 0 });
  assert.deepStrictEqual(got.map((x) => (x.error ? "failed" : x.value.double)), [2, "failed", 4]);
  assert.strictEqual(got[1].error, "thirteen");
});

test("no job starts while the free memory is under the floor, and the wait ends when there is room", async () => {
  let free = 1e9, started = 0;
  const seen = [];
  const run = P.run(worker, [{ n: 1 }, { n: 2 }], { size: 2, floor: 2e9, freemem: () => free, wait: 20, onStart: () => { started++; seen.push(free); } });
  await new Promise((r) => setTimeout(r, 150));
  assert.strictEqual(started, 0, "under the floor: nothing starts");
  free = 8e9;
  const got = await run;
  assert.strictEqual(got.length, 2);
  assert.ok(seen.every((m) => m >= 2e9));
});

test("its floor is named, 6 GB of free memory by default", () => {
  assert.strictEqual(P.FLOOR, 6 * 1024 ** 3);
});

test("a worker that hangs past the time limit is ended and its job said as failed", async () => {
  const t0 = Date.now();
  // the limit counts from the worker's start: a fresh worker answers in about 0.1 s alone and in up to 0.53 s beside the
  // whole unit suite (measured 2026-11-25), so 2 s ends the hung one and never the next
  const got = await P.run(worker, [{ n: 99 }, { n: 3 }], { size: 1, floor: 0, timeout: 2000 });
  assert.match(got[0].error, /no answer/);
  assert.strictEqual(got[1].value.double, 6, "the lane goes on");
  assert.ok(Date.now() - t0 < 6000);
});
