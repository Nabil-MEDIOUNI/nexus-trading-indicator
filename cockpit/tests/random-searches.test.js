// Random searches (UPDATE-1.md Chapter 16, stress test c16-s12): thousands of searches built at random from the language.
// Each one runs, or is refused with a reason. None crashes or runs past its time. Built from the fact catalogue
// (tools/fact-catalogue.js) with a seed, so a failure is the same search again: about a third have one wrong piece.
// Run: node --test cockpit/tests/random-searches.test.js   (RANDOM_SEARCHES=<n> for more, RANDOM_SEED=<n> for another set)
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const W = require("../tools/test-world/markets.js");
const S = require("../tools/search.js");
const R = require("../tools/condition-reader.js");
const F = require("../tools/fact-catalogue.js");
const P = require("../tools/paths.js");

const DAY = 86400000;
const N = Number(process.env.RANDOM_SEARCHES) || 2000, SEED = Number(process.env.RANDOM_SEED) || 7;
const LIMIT_MS = 5000; // one search over three days of one market: far longer than any takes
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-random-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const world = W.build({ size: "tiny", kind: "null", seed: 2, dir, days: 30, markets: 2 });

function maker(rnd) {
  const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const junk = () => pick(["", "nonsense", 42, null, -1, "7m", { a: 1 }, [], "HH ", "Tokyo"]);
  let spoilt = false;
  const spoil = (good, odds = 0.06) => (rnd() < odds ? ((spoilt = true), junk()) : good);
  const ref = () => {
    const f = pick(F.FACTS), r = { fact: spoil(f.name, 0.03) };
    if (!["t", "session", "price", "day", "weekly", "biasSince"].includes(f.name) || rnd() < 0.03) r.tf = spoil(pick(f.only || F.TIMEFRAMES));
    if (f.name === "leg" && rnd() < 0.5) { r.kind = spoil(pick(["swing", "internal"])); r.pivot = spoil(pick([2, 5, 8, 10, 20, 50])); }
    const fields = f.fields ? Object.keys(f.fields) : [];
    if (fields.length && rnd() < 0.7) r.field = spoil(pick(fields));
    if (f.values && rnd() < 0.6) {
      r.where = {};
      for (const k of Object.keys(f.values)) if (rnd() < 0.7) r.where[k] = spoil(pick(f.values[k]));
    }
    return { r, f };
  };
  const check = (depth = 0) => {
    if (depth < 2 && rnd() < 0.1) return { any: Array.from({ length: spoil(2 + Math.floor(rnd() * 2), 0.03) === 2 ? 2 : 3 }, () => check(depth + 1)) };
    const { r, f } = ref(), kind = pick(["is", "isnt", "exists", "op", "within"]);
    if (kind === "exists") return { ref: r, exists: true };
    if (kind === "within") {
      // within reads a moment: the fact's own, or its field that gives one
      const at = f.fields && Object.keys(f.fields).find((k) => f.fields[k] === "moment");
      if (at && r.field == null) r.field = at;
      return { ref: r, within: spoil(pick([5, 15, 60, 240]) * 60000) };
    }
    if (kind === "op") return { ref: r, op: spoil(pick([">", "<", ">=", "<="])), than: rnd() < 0.7 ? spoil(Math.round(rnd() * 200) / 10) : ref().r };
    // "is" names one value: a field of a fact with several, and a value of the kind the catalogue says it gives
    if (!f.gives && f.fields && r.field == null) r.field = pick(Object.keys(f.fields));
    const gives = r.field != null ? f.fields && f.fields[r.field] : f.gives;
    const words = r.field != null ? f.values && !Array.isArray(f.values) && f.values[r.field] : Array.isArray(f.values) && f.values;
    const v = gives === "direction" ? pick([1, -1, 0]) : words ? pick(words) : Math.round(rnd() * 1000) / 10;
    return { ref: r, [kind]: spoil(v) };
  };
  return () => {
    spoilt = false;
    const steps = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => {
      const st = { checks: Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => check()) };
      if (rnd() < 0.2) st.wait = spoil(pick([1, 3, 12]));
      return st;
    });
    const idea = {
      bind: { windows: spoil([...new Set(Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => pick(F.WINDOWS)))], 0.03), weekdays: spoil([1, 2, 3, 4, 5, 6, 7], 0.02) },
      steps: spoil(steps, 0.01),
    };
    if (rnd() < 0.05) idea.side = pick(["long", "short"]);
    return { idea, spoilt };
  };
}

test("the holes the random searches found: steps that are not a list, and a value the fact can never give", () => {
  const bind = { windows: ["London"], weekdays: [1] }, one = (c) => R.problems({ bind, steps: [{ checks: [c] }] }, [], { windowsOnly: true });
  assert.deepStrictEqual(R.problems({ bind, steps: "nonsense" }, [], { windowsOnly: true }), ["a setup has at least one step"], "refused, never thrown");
  assert.deepStrictEqual(one({ ref: { fact: "session" }, is: "Tokyo" }), ["step 1: session is one of Asia, London, After London, NY AM, NY midday, NY PM, After NY PM"]);
  assert.deepStrictEqual(one({ ref: { tf: "1h", fact: "swingBias" }, is: "7m" }), ["step 1: swingBias is one of up, down, neither"]);
  assert.deepStrictEqual(one({ ref: { tf: "5m", fact: "lastBreak", field: "kind" }, isnt: [] }), ['step 1: "is" names one value']);
  assert.deepStrictEqual(one({ ref: { tf: "5m", fact: "candle", field: "close" }, isnt: "Tokyo" }), ["step 1: candle close is a number"]);
  assert.deepStrictEqual(one({ ref: { tf: "5m", fact: "lastBreak" }, isnt: "Tokyo" }), ['step 1: lastBreak has several values, "is" names one of them: kind, dir, level, at']);
  assert.deepStrictEqual(one({ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, within: 300000 }), ["step 1: within reads a moment: taken's at"]);
  assert.deepStrictEqual(one({ ref: { tf: "1h", fact: "swingBias" }, within: 300000 }), ["step 1: within reads a moment: swingBias gives none"]);
  assert.deepStrictEqual(one({ ref: { tf: "5m", fact: "taken", field: "at", where: { key: "Asia", side: "low" } }, within: 300000 }), []);
  assert.deepStrictEqual(one({ ref: { tf: "1h", fact: "biasSince" }, within: 300000 }), []);
  assert.deepStrictEqual(one({ ref: { tf: "1d", fact: "swingBias" }, op: null, than: 5 }), ['step 1: "null" is not a comparison'], "refused, never read");
  assert.deepStrictEqual(one({ ref: { tf: "1d", fact: "swingBias" }, op: "toString", than: 5 }), ['step 1: "toString" is not a comparison']);
  // what the language does give still reads
  for (const c of [{ ref: { fact: "session" }, is: "Out1" }, { ref: { tf: "1h", fact: "swingBias" }, is: { long: 1, short: -1 } }, { ref: { fact: "weekly", field: "internal" }, isnt: 0 }, { ref: { tf: "5m", fact: "gaps", field: "touched" }, is: "no" }, { ref: { tf: "5m", fact: "candle", field: "close" }, is: 101.5 }]) {
    assert.deepStrictEqual(one(c), [], JSON.stringify(c));
  }
});

test(`${N} random searches: each runs or is refused with a reason, none crashes or runs past its time`, () => {
  const make = maker(P.rng(SEED)), db = S.openHistory(world.file);
  const tally = { ran: 0, refused: 0, spoiltRan: 0, found: 0 };
  let slowest = 0;
  try {
    for (let i = 0; i < N; i++) {
      const { idea, spoilt } = make(), say = `search ${i} (seed ${SEED}): ${JSON.stringify(idea).slice(0, 300)}`;
      let bad;
      assert.doesNotThrow(() => { bad = R.problems(idea, [], { windowsOnly: true }); }, say);
      if (bad.length) {
        assert.ok(bad.every((x) => typeof x === "string" && x.trim().length > 8), `${say}: each reason in words`);
        tally.refused++;
        continue;
      }
      const m = world.markets[i % world.markets.length], from = world.from + (10 + (i % 15)) * DAY;
      const t0 = Date.now();
      let got;
      assert.doesNotThrow(() => { got = S.ideaWindows(db, null, m, idea, from, from + 3 * DAY); }, say);
      const ms = Date.now() - t0;
      slowest = Math.max(slowest, ms);
      assert.ok(ms < LIMIT_MS, `${say}: ${ms} ms`);
      assert.ok(Array.isArray(got) && got.every((w) => Number.isFinite(w.t) && w.t >= from), say);
      tally.ran++;
      tally.found += got.length ? 1 : 0;
      if (spoilt) tally.spoiltRan++;
    }
  } finally {
    db.close();
  }
  // both sides are used: a generator that only made refusals (or only good searches) would prove nothing
  assert.ok(tally.ran >= N * 0.2, `ran ${tally.ran}`);
  assert.ok(tally.refused >= N * 0.1, `refused ${tally.refused}`);
  assert.ok(tally.found > 0, "some find windows");
  console.log(`# ${JSON.stringify({ ...tally, slowestMs: slowest })}`);
});
