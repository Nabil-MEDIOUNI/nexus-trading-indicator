const test = require("node:test");
const assert = require("node:assert");
const { flag } = require("../tools/cli-flags.js");
const E = require("../engine/market.js");

test("flag: defaults, numbers, lists and clear errors", () => {
  assert.strictEqual(flag(["--days", "200"], "days", 700, { type: "int", min: 30 }), 200);
  assert.strictEqual(flag([], "days", 700, { type: "int" }), 700);
  assert.deepStrictEqual(flag(["--coins", "BTC, ETH"], "coins", [], { type: "list", allowed: ["BTC", "ETH", "SOL"] }), ["BTC", "ETH"]);
  assert.throws(() => flag(["--days", "abc"], "days", 1, { type: "int" }), /whole number/);
  assert.throws(() => flag(["--days", "1.5"], "days", 1, { type: "int" }), /whole number/);
  assert.throws(() => flag(["--days", "5"], "days", 1, { type: "int", min: 30 }), /at least 30/);
  assert.throws(() => flag(["--days", "9999"], "days", 1, { type: "int", max: 2000 }), /at most 2000/);
  assert.throws(() => flag(["--coins", "XYZ"], "coins", [], { type: "list", allowed: ["BTC"] }), /unknown value "XYZ"/);
  assert.throws(() => flag(["--days"], "days", 1, { type: "int" }), /needs a value/);
  assert.throws(() => flag(["--days", "--seed"], "days", 1, { type: "int" }), /needs a value/);
});

const withFetch = async (impl, fn) => { const real = global.fetch; global.fetch = impl; try { return await fn(); } finally { global.fetch = real; } };

test("fetchWithTimeout: retries once on a 5xx answer and then returns the good one", async () => {
  let calls = 0;
  const res = await withFetch(async () => (++calls === 1 ? { status: 503 } : { status: 200, ok: true }), () => E.fetchWithTimeout("http://x/y?z=1", 1000, 1));
  assert.strictEqual(res.status, 200);
  assert.strictEqual(calls, 2);
});

test("fetchWithTimeout: a stalled request ends with a clear timeout error, not a hang", async () => {
  const stalled = (url, o) => new Promise((_, rej) => o.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
  await withFetch(stalled, () => assert.rejects(E.fetchWithTimeout("http://x/y?z=1", 30, 0), /timed out after 0.03 s/));
});

test("fetchWithTimeout: a network error is reported once the retry is used up", async () => {
  let calls = 0;
  await withFetch(async () => { calls++; throw new Error("ECONNRESET"); }, () => assert.rejects(E.fetchWithTimeout("http://x", 1000, 1), /Network error: ECONNRESET/));
  assert.strictEqual(calls, 2);
});
