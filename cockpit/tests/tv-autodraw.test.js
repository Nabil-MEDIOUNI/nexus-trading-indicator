// The automatic TradingView drawing queue: one job per setup, never a duplicate, one at a time, backoff when TradingView is
// closed, a failure never loses the setup, and only fresh setups the Cockpit found itself are drawn.
const test = require("node:test");
const assert = require("node:assert");
const Q = require("../tools/tv-autodraw.js");

const T0 = Date.UTC(2026, 8, 26, 14, 0);
const entry = (id, o) => Object.assign({ id, coin: "BTC", tf: "5m", dir: 1, sess: "NYAM", source: "auto", status: "open", entry: 100, stop: 99, target: 102.5, openedAt: T0 / 1000 }, o);
const mk = (post, clock) => Q.createQueue({ post, entryAtOf: () => T0, now: () => clock.t, random: () => 0.5 });

test("a qualifying setup is drawn once, with its levels, and never again on a later offer", async () => {
  const clock = { t: T0 + 60000 }, sent = [];
  const q = mk(async (p) => { sent.push(p); return { ok: true }; }, clock);
  q.offer([entry("a")], new Set());
  await q.pump();
  q.offer([entry("a")], new Set()); // the next scan offers the same journal again
  await q.pump();
  assert.strictEqual(sent.length, 1);
  assert.deepStrictEqual(sent[0], { key: "a", coin: "BTC", tf: "5m", dir: 1, entry: 100, stop: 99, target: 102.5, time: T0 });
  assert.strictEqual(q.stats().drawn, 1);
});

test("a key the server already drew (a restart, a second watcher) is never queued", async () => {
  const clock = { t: T0 + 60000 }; let n = 0;
  const q = mk(async () => { n++; return {}; }, clock);
  q.offer([entry("a")], new Set(["a"]));
  await q.pump();
  assert.strictEqual(n, 0);
});

test("forming, manual, blocked, old, closed and other-session entries are not drawn", async () => {
  const clock = { t: T0 + 60000 }; let n = 0;
  const q = mk(async () => { n++; return {}; }, clock);
  q.offer([entry("m", { source: "manual" }), entry("b", { blockedBy: "x" }), entry("c", { status: "closed" }), entry("l", { sess: "NYLunch" }), entry("n", { entry: NaN })], new Set());
  clock.t = T0 + 7 * 3600000;
  q.offer([entry("old")], new Set());
  await q.pump();
  assert.strictEqual(n, 0);
});

test("jobs run one at a time in order", async () => {
  const clock = { t: T0 + 60000 };
  let active = 0, peak = 0; const order = [];
  const q = Q.createQueue({ post: async (p) => { active++; peak = Math.max(peak, active); await new Promise((r) => setTimeout(r, 5)); order.push(p.key); active--; return {}; }, entryAtOf: () => T0, now: () => clock.t });
  q.offer([entry("a"), entry("b"), entry("c")], new Set());
  await Promise.all([q.pump(), q.pump(), q.pump()]); // pumps started twice never overlap
  assert.strictEqual(peak, 1);
  assert.deepStrictEqual(order, ["a", "b", "c"]);
});

test("TradingView closed: the job waits with backoff, the rest wait too, and it draws when TradingView is back", async () => {
  const clock = { t: T0 + 60000 }; let up = false, calls = 0;
  const q = mk(async () => { calls++; if (!up) throw new Error("TradingView is not running"); return {}; }, clock);
  q.offer([entry("a"), entry("b")], new Set());
  await q.pump();
  assert.strictEqual(calls, 1, "the second job does not wait for its own timeout");
  assert.strictEqual(q.jobs.get("a").status, "retry");
  await q.pump();
  assert.strictEqual(calls, 1, "nothing before the backoff has passed");
  up = true; clock.t += 60000;
  await q.pump();
  assert.strictEqual(q.stats().drawn, 2);
  assert.strictEqual(q.jobs.get("a").ms.ok, true);
});

test("after six failures the job is failed, and the backoff never exceeds 15 minutes", async () => {
  const clock = { t: T0 + 60000 };
  const q = mk(async () => { throw new Error("no"); }, clock);
  q.offer([entry("a")], new Set());
  for (let i = 0; i < 8; i++) { await q.pump(); clock.t += 20 * 60000; }
  assert.strictEqual(q.jobs.get("a").status, "failed");
  assert.strictEqual(q.jobs.get("a").attempts, Q.MAX_ATTEMPTS);
  for (let a = 1; a < 12; a++) assert.ok(Q.backoffMs(a, () => 1) <= 15 * 60000 * 1.2 + 1);
});
