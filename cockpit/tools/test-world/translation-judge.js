// The judge of Claude's translations (docs/simulator/plan-additions.md A11): two conditions are the same when they do the
// same on a test world, never when their words read alike. A step part (context, point of interest, an entry with its
// trigger) is run as a whole setup by the reader: the same windows, on a buy and on a sell. A level (entry, stop, target)
// gives the same price at 600 sampled closes, on both sides. An invalidation holds at the same closes. A CANNOT is right
// when the right answer is CANNOT.
//
//   judge(items, dir) -> [{ id, same, why }]   items: [{ id, part, expected, got }], expected or got null for CANNOT
//   node translation-judge.js <in.json>        prints the same as JSON
"use strict";
const fs = require("fs");
const path = require("path");
const R = require("../condition-reader.js");
const K = require("../rule-kit.js");
const X = require("../facts-index.js");
const W = require("./markets.js");

const ALL_WINDOWS = ["Asia", "London", "Out1", "NYAM", "Out2", "NYPM", "Out3"];
const SIDES = ["long", "short"];

function worldOf(dir) {
  const w = W.build({ size: "tiny", kind: "edge", seed: 11, dir, days: 90, markets: 2 });
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(w.file, { readOnly: true });
  const from = w.from + 20 * 86400000, to = w.to;
  const markets = w.markets.map((coin) => {
    const c = X.candles(db, coin, from, to), q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
    c.minutes = (a, z) => q.all(coin, a, Math.min(z, to));
    return { coin, c };
  });
  // 300 closes a market, spread over the span, the same ones every time
  const samples = [];
  for (const m of markets) for (let k = 0; k < 300; k++) {
    const t = from + Math.floor((((k * 2654435761) >>> 0) % 1e6) / 1e6 * (to - from) / 300000) * 300000;
    samples.push({ m, t });
  }
  return { from, to, markets, samples, close: () => db.close() };
}

// a step part run as a whole setup: the windows it opens, on one side
function windows(part, cond, side, world) {
  const steps = part === "entry" ? cond.steps : cond.steps;
  const setup = {
    side, bind: { windows: ALL_WINDOWS, weekdays: [1, 2, 3, 4, 5, 6, 7] }, steps,
    entry: { at: "close" }, stop: { ref: { fact: "price" }, pct: side === "long" ? -0.3 : 0.3 }, target: { r: 2 }, cancel: [],
  };
  const out = [];
  for (const m of world.markets) {
    for (const e of R.run(K.handle(m.c, world.to), setup, { from: world.from, to: world.to }).events)
      if (e.kind === "forming" && !e.again) out.push(`${m.coin}|${e.t}`);
  }
  return out;
}

function same(part, a, b, world) {
  const isSteps = (x) => x && Array.isArray(x.steps);
  if (isSteps(a) || isSteps(b)) {
    if (!isSteps(a) || !isSteps(b)) return { same: false, why: "one is a trigger or a context, the other is not" };
    for (const side of SIDES) {
      const x = windows(part, a, side, world), y = windows(part, b, side, world);
      if (JSON.stringify(x) !== JSON.stringify(y)) return { same: false, why: `on a ${side === "long" ? "buy" : "sell"}: ${x.length} windows against ${y.length}` };
    }
    return { same: true, why: "the same windows on a buy and on a sell" };
  }
  if (a.level || b.level) {
    if (!a.level || !b.level) return { same: false, why: "one is a level, the other is not" };
    for (const side of SIDES) for (const { m, t } of world.samples) {
      const chart = K.at(K.handle(m.c, t), t);
      const x = R.level(a.level, chart, {}, side), y = R.level(b.level, chart, {}, side);
      if (!(x === y || (x != null && y != null && Math.abs(x - y) <= 1e-9 * Math.abs(x)))) return { same: false, why: `on a ${side === "long" ? "buy" : "sell"} at ${new Date(t).toISOString()}: ${x} against ${y}` };
    }
    return { same: true, why: "the same price at 600 closes on both sides" };
  }
  if (a.checks || b.checks) {
    if (!a.checks || !b.checks) return { same: false, why: "one is an invalidation, the other is not" };
    const any = (cs, chart, side) => cs.some((c) => R.holds(c, chart, {}, side));
    for (const side of SIDES) for (const { m, t } of world.samples) {
      const chart = K.at(K.handle(m.c, t), t);
      if (any(a.checks, chart, side) !== any(b.checks, chart, side)) return { same: false, why: `on a ${side === "long" ? "buy" : "sell"} at ${new Date(t).toISOString()} one calls it off, the other does not` };
    }
    return { same: true, why: "called off at the same closes on both sides" };
  }
  return { same: false, why: "a condition of no part the judge knows" };
}

function judge(items, dir) {
  const world = worldOf(dir);
  try {
    return items.map(({ id, part, expected, got }) => {
      if (expected == null) return { id, same: got == null, why: got == null ? "CANNOT, as it should" : "a condition where the engine has no fact for it" };
      if (got == null) return { id, same: false, why: "CANNOT where the facts can say it" };
      return { id, ...same(part, expected, got, world) };
    });
  } finally {
    world.close();
  }
}

if (require.main === module) {
  const q = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  process.stdout.write(JSON.stringify(judge(q.items, q.dir || path.join(require("os").tmpdir(), "nexus-translation-world"))));
}
module.exports = { judge };
