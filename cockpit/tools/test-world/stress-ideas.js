// Paths on worlds with a known answer (UPDATE-1.md Chapter 16, stress tests c16-s01 "No edge" and c16-s02 "Planted
// edge"). On the null world nothing is planted, so an idea whose cell "differs" does so by luck: about 1 idea in 20, not
// more. On the edge world the marker idea's planted push must show as a gap. Each idea runs as the count runs it
// (tools/condition-cli.js): ideaWindows, ideaPaths, ideaComparisons, on every day of the world as Study.
//
//   node tools/test-world/stress-ideas.js null <dir> [ideas=50] [seed=1]   -> JSON on stdout, one line an idea on stderr
//   node tools/test-world/stress-ideas.js edge <dir> [seed=1]
"use strict";
const fs = require("fs");
const path = require("path");
const W = require("./markets.js");
const S = require("../search.js");
const P = require("../paths.js");

const DAY = 86400000;
const ALL_STUDY = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "tests", "fixtures", "split-all-study.json"), "utf8"));
const WEEK = [1, 2, 3, 4, 5, 6, 7];

// invented ideas: a window, one or two facts of the engine, a side. Each is a plain idea a trader could say
function invent(n, seed) {
  const rnd = P.rng(seed), pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const dir = () => pick([1, -1]);
  const FACTS = [
    () => ({ ref: { tf: pick(["15m", "1h", "4h"]), fact: "swingBias" }, is: dir() }),
    () => ({ ref: { tf: pick(["5m", "15m", "1h"]), fact: "internal" }, is: dir() }),
    () => ({ ref: { tf: pick(["5m", "15m", "1h"]), fact: "ema" }, is: dir() }),
    () => ({ ref: { tf: "5m", fact: "taken", where: { key: pick(["Asia", "London"]), side: pick(["high", "low"]) } }, exists: true }),
    () => ({ ref: { tf: pick(["5m", "15m"]), fact: "lastBreak", field: "kind" }, is: pick(["choch", "bos"]) }),
    () => ({ ref: { tf: pick(["5m", "15m"]), fact: "lastBreak", field: "dir" }, is: dir() }),
    () => ({ ref: { tf: "5m", fact: "gaps", field: "touched" }, is: pick(["yes", "no"]) }),
  ];
  const out = [];
  while (out.length < n) {
    const checks = [pick(FACTS)()];
    if (rnd() < 0.5) checks.push(pick(FACTS)());
    out.push({ bind: { windows: [pick(["London", "NYAM", "NYPM", "Asia"])], weekdays: WEEK }, side: pick(["long", "short"]), steps: [{ checks }] });
  }
  return out;
}

function one(db, world, idea) {
  const from = world.from + 10 * DAY, to = world.to;
  const windows = Object.fromEntries(world.markets.map((m) => [m, S.ideaWindows(db, null, m, idea, from, to)]));
  const mine = S.ideaPaths({ db, idea, markets: world.markets, windows, split: ALL_STUDY });
  if (!mine.cases) return { cases: 0 };
  const comp = S.ideaComparisons({ db, idea, markets: world.markets, windows, split: ALL_STUDY, paths: mine });
  return { cases: mine.cases, days: mine.days, differs: comp.cells.filter((c) => c.differs).length, cells: comp.cells, byTail: verdicts(mine._cases, comp) };
}

// the same cases judged with wider ranges: for each tail, how many cells stand apart from every comparison. Chooses how
// wide a range must be so a world with nothing planted shows about 1 idea in 20 as different, never more
const TAILS = [0.1, 0.05, 0.025, 0.01, 0.005];
function verdicts(cases, comp) {
  const groups = [cases, comp._normal, comp._move, comp.level ? comp._level : null];
  const out = {};
  for (const tail of TAILS) {
    let n = 0;
    for (const c of comp.cells) {
      const share = (xs) => (xs.length ? xs.reduce((a, x) => a + (P.firstHit(x.path, c.target, c.stop).first === "target" ? 1 : 0), 0) / xs.length : null);
      const r = groups.map((g) => (g ? P.luck(g, share, { rounds: 200, seed: 1, tail }) : null));
      const apart = (x, y) => x && y && (x.low > y.high || x.high < y.low);
      if (r.slice(1).every((y, k) => (k === 2 && !groups[3]) || apart(r[0], y))) n++;
    }
    out[tail] = n;
  }
  return out;
}

function main() {
  const [kind, dir, a, b] = process.argv.slice(2);
  if (!["null", "trend", "edge"].includes(kind) || !dir) throw new Error("node stress-ideas.js null|trend|edge <dir> [ideas] [seed]");
  const t0 = Date.now();
  if (kind === "null" || kind === "trend") {
    const n = Number(a) || 50, seed = Number(b) || 1;
    // "null": nothing an idea can predict (no drift). "trend": the null world's trends of days kept, a real edge for an idea
    // that reads the trend, so such ideas should show as different there
    const world = W.build({ size: "tiny", kind: "null", seed, dir, days: 180, markets: 4, trends: kind === "trend" });
    const db = S.openHistory(world.file), rows = [];
    try {
      for (const [i, idea] of invent(n, seed).entries()) {
        const r = one(db, world, idea);
        rows.push({ i, cases: r.cases, days: r.days, differs: r.differs || 0, byTail: r.byTail || {} });
        process.stderr.write(`${JSON.stringify({ i, windows: idea.bind.windows, side: idea.side, cases: r.cases, days: r.days || 0, differs: r.differs || 0, byTail: r.byTail || {} })}\n`);
      }
    } finally {
      db.close();
    }
    const counted = rows.filter((r) => r.cases >= 30);
    const differ = counted.filter((r) => r.differs > 0);
    // each tail: ideas with at least 1, 2 or 4 cells apart
    const byTail = Object.fromEntries(TAILS.map((t) => [t, Object.fromEntries([1, 2, 4].map((k) => [`atLeast${k}`, counted.filter((r) => (r.byTail[t] || 0) >= k).length]))]));
    console.log(JSON.stringify({ kind, seed, ideas: n, counted: counted.length, ideasThatDiffer: differ.length, share: counted.length ? differ.length / counted.length : null, cellsThatDiffer: counted.reduce((s, r) => s + r.differs, 0), cells: counted.length * 16, byTail, minutes: (Date.now() - t0) / 60000 }));
  } else {
    const seed = Number(a) || 1;
    // the plant sized in Paths' own unit (the day's Asia range), and the idea of the marker: the Asia low taken in London,
    // fresh (within the last 5m close), so a day it was touched before London is not the idea
    const world = W.build({ size: "tiny", kind: "edge", seed, dir, days: 180, markets: 4, plant: "yardstick" });
    const TAKEN = { ref: { tf: "5m", fact: "taken", field: "at", where: { key: "Asia", side: "low" } }, within: 5 * 60000 };
    const idea = { bind: { windows: ["London"], weekdays: WEEK }, side: "long", steps: [{ checks: [TAKEN] }] };
    const db = S.openHistory(world.file);
    try {
      const r = one(db, world, idea);
      console.log(JSON.stringify({ kind, seed, byTail: r.byTail, markers: world.markers.length, wins: world.markers.filter((m) => m.planted === "win").length, losses: world.markers.filter((m) => m.planted === "loss").length, cases: r.cases, days: r.days, differs: r.differs, cells: r.cells.map((c) => ({ t: c.target, s: c.stop, idea: c.idea && [c.idea.low, c.idea.value, c.idea.high].map((x) => +x.toFixed(2)), normal: c.normal && +c.normal.value.toFixed(2), move: c.move && +c.move.value.toFixed(2), level: c.level && +c.level.value.toFixed(2), differs: c.differs })), minutes: (Date.now() - t0) / 60000 }));
    } finally {
      db.close();
    }
  }
}

main();
