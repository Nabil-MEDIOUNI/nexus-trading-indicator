// Speed on the full-size world (UPDATE-1.md Chapter 16, stress test Speed c16-s15): the first cases in under 3 seconds, the
// full count in under 30. Timed as the server runs them: one reader process each (tools/condition-cli.js, the history
// named by NEXUS_KRAKEN_DB), the examples request and the count (windows, facts, Paths and the plain version). Every day
// is Study (tests/fixtures/split-all-study.json): the count reads the whole world, its heaviest case.
//
//   node tools/test-world/stress-speed.js <dir> [runs=3]   builds the full world once (12 markets, 5 years) or reuses it
"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const W = require("./markets.js");

const [dir, runsArg] = process.argv.slice(2);
if (!dir) throw new Error("node stress-speed.js <dir> [runs]");
const runs = Number(runsArg) || 3;
const SPLIT = path.join(__dirname, "..", "..", "tests", "fixtures", "split-all-study.json");
const CLI = path.join(__dirname, "..", "condition-cli.js");
const DAY = 86400000;

// the full world: reused when it is there, the builder replaces a file of its name
const file = path.join(dir, "test-world-full-edge-1.sqlite");
let world;
const t0 = Date.now();
if (fs.existsSync(file)) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: true });
  const markets = db.prepare("SELECT DISTINCT pair FROM span ORDER BY pair").all().map((r) => r.pair);
  const sp = db.prepare("SELECT MIN(t0) a, MAX(t1) b FROM span").get();
  db.close();
  world = { file, markets, from: sp.a, to: sp.b };
} else {
  world = W.build({ size: "full", kind: "edge", seed: 1, dir });
}
const built = (Date.now() - t0) / 1000;

const idea = { bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5, 6, 7] }, side: "long", steps: [{ checks: [{ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, exists: true }] }] };
const ask = (q) => {
  const a = Date.now();
  const p = spawnSync(process.execPath, ["--no-warnings", CLI], { input: JSON.stringify(q), env: { ...process.env, NEXUS_KRAKEN_DB: world.file, NEXUS_SPLIT_FILE: SPLIT }, encoding: "utf8", maxBuffer: 1 << 28, timeout: 600000 });
  if (p.status !== 0) throw new Error(`the reader failed: ${(p.stderr || "").slice(-400)}`);
  return { s: (Date.now() - a) / 1000, got: JSON.parse(p.stdout) };
};
const from = world.from + 10 * DAY, to = world.to;
const out = { markets: world.markets.length, days: Math.round((world.to - world.from) / DAY), builtSeconds: +built.toFixed(1), examples: [], count: [] };
for (let k = 0; k < runs; k++) {
  const e = ask({ do: "ideaExamples", idea, parts: [0], markets: world.markets, from, to, seed: k + 1, budgetMs: 8000 });
  out.examples.push({ s: +e.s.toFixed(2), cases: e.got.clear.length + e.got.near.length + e.got.edge.length });
  const n = ask({ do: "ideaCount", idea, markets: world.markets, from, to });
  out.count.push({ s: +n.s.toFixed(2), windows: (n.got.parts && n.got.parts.study && n.got.parts.study.windows) || null });
}
out.examplesWorst = Math.max(...out.examples.map((x) => x.s));
out.countWorst = Math.max(...out.count.map((x) => x.s));
out.passes = out.examplesWorst < 3 && out.countWorst < 30;
console.log(JSON.stringify(out));
