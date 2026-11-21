// The Simulator's client (web/simulator-api.js): every failure comes back as a refusal, never as a throw. A throw left the
// setup's "Saving" stuck for good and a failed save uncounted, so the lock could seal a value the summary never showed
// (2026-11-21, a fourth fresh review). Run: node --test cockpit/tests/simulator-api.test.js
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");

function load(fetchImpl) {
  global.window = {};
  global.fetch = fetchImpl;
  delete require.cache[require.resolve(path.join(__dirname, "..", "web", "simulator-api.js"))];
  require(path.join(__dirname, "..", "web", "simulator-api.js"));
  return global.window.SimulatorApi;
}
const headers = { get: () => null };

test("a connection that drops while the answer is read is a refusal, never a throw", async () => {
  const api = load(async () => ({ ok: true, status: 200, headers, text: async () => { throw new TypeError("network error"); } }));
  const r = await api.setPart("g_abcdef", "goal", { name: "A" }, 1, "k1");
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.problem.type, "network");
  const l = await api.lock("g_abcdef", 1, "k2");
  assert.strictEqual(l.ok, false);
});

test("a dropped request is tried once more with the same key, then a refusal", async () => {
  const keys = [];
  const api = load(async (u, o) => { keys.push(o.headers["Idempotency-Key"]); throw new TypeError("failed to fetch"); });
  const r = await api.setPart("g_abcdef", "goal", { name: "A" }, 1, "same");
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(keys, ["same", "same"]);
});

test("an answer that is not JSON is a refusal in words", async () => {
  const api = load(async () => ({ ok: false, status: 502, headers, text: async () => "<html>bad gateway</html>" }));
  const r = await api.get("g_abcdef");
  assert.strictEqual(r.ok, false);
  assert.match(r.problem.detail, /502/);
});
