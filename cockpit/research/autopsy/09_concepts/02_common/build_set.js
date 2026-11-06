// One numbered build of the common data (FULL_RUN_PROMPT.md section 10, task 2.2 of docs/tasks.json): for one set, every coin
// that set holds, the steps in order, each in its own process (memory): the master tables of every timeframe
// (edge/00_master_dataset/build.js), then events.js, touches.js, reading.js, random.js and lturn.js, then random.js summary. Every
// output goes to %LOCALAPPDATA%/nexus-trading-indicator/builds/<build>/research/ (NEXUS_BUILD, EDGE_OUT). A step whose output is
// already there is skipped, so a stopped build goes on where it stopped. Writes builds/<build>/manifest.json (the code
// commit, a clean tree, the history's fingerprint, the set, the coins, each step's time and exit) and build-log.jsonl.
// Run (detached, cockpit/research/autopsy/09_concepts/run_detached.ps1):
//   node cockpit/research/autopsy/09_concepts/02_common/build_set.js <build> <set> [COIN,COIN,...]
// A part added after a build, alone, on a set whose events and master tables are already built (task 3.12): with --part=LTX
// only lturn.js --ltx runs for each coin (the liquidity turn on the 1m and 4H CHoCH, lturnx-<coin>, rules.md 2026-11-01 15:40
// point 1). It writes no file the build already holds and keeps its record in the manifest under "<set> LTX":
//   node cockpit/research/autopsy/09_concepts/02_common/build_set.js <build> <set> [COIN,COIN,...] --part=LTX
// The parts of task 3.8 the same way, each its own table: --part=LTA (lturna-<coin>), LTAX (lturnax), LTH (lturnh), LTHX (lturnhx)
// The trader's idea factors (tasks 3.14 to 3.22, ideas.js) after every table and every coin's events of the set are built:
// with --ideas ideas.js runs for each coin on the level geometry and on each part of the liquidity turn (a table not built is
// skipped by ideas.js and tried again on the next run), its record in the manifest under "<set> ideas":
//   node cockpit/research/autopsy/09_concepts/02_common/build_set.js <build> <set> [COIN,COIN,...] --ideas
"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync, execSync } = require("child_process");

const ROOT = path.join(__dirname, "..", "..", "..", "..", "..");
const HERE = path.relative(ROOT, __dirname).split(path.sep).join("/");
const MASTER = "cockpit/research/edge/00_master_dataset/build.js";
const TFS = ["5m", "15m", "1h", "4h", "1d", "1w"];
// the coins each set holds (FULL_RUN_PROMPT.md section 6, the table of sets)
const COINS = {
  discovery: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"],
  confirmation: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"],
  validation: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "DOT", "ATOM", "CRV", "LINK"],
  exam: ["BTC", "ETH", "LTC", "XRP", "ADA", "ATOM", "LINK", "DOGE", "ALGO"],
};

// the steps of one coin: [name, script and arguments, the output that says it is done (relative to the build's research)]
function stepsOf(set, coin) {
  const s = [];
  for (const tf of TFS) s.push([`master ${tf}`, [MASTER, coin, tf], `edge/v2/${coin}-${tf}.json`]);
  s.push(["events", [`${HERE}/events.js`, set, coin], `concepts/${set}/events-${coin}.json`]);
  s.push(["touches", [`${HERE}/touches.js`, set, coin], `concepts/${set}/touches-${coin}.json`]);
  s.push(["reading", [`${HERE}/reading.js`, set, coin], `concepts/${set}/reading-${coin}.json`]);
  s.push(["random", [`${HERE}/random.js`, set, coin], `concepts/${set}/random-${coin}.json`]);
  s.push(["lturn", [`${HERE}/lturn.js`, set, coin], `concepts/${set}/lturn-${coin}.json`]); // the liquidity turn (rules.md 17:30)
  s.push(["random pool", [`${HERE}/random_pool.js`, set, coin], `concepts/${set}/randpool-${coin}.json`]); // rules.md 18:00 part 2
  return s;
}

// the steps of a part built alone on a set already built: [name, script and arguments, the output that says it is done]
const PART_STEPS = {
  LTX: (set, coin) => [["lturn LTX", [`${HERE}/lturn.js`, set, coin, "--ltx"], `concepts/${set}/lturnx-${coin}.json`]],
};
// the parts of task 3.8: all liquidity (LTA), the higher timeframe version (LTH) and their 1m and 4H twins, each lturn.js
// --part=<name> to its own table (lturn.js PARTS)
for (const [part, prefix] of [["LTA", "lturna"], ["LTAX", "lturnax"], ["LTH", "lturnh"], ["LTHX", "lturnhx"]]) {
  PART_STEPS[part] = (set, coin) => [[`lturn ${part}`, [`${HERE}/lturn.js`, set, coin, `--part=${part}`], `concepts/${set}/${prefix}-${coin}.json`]];
}
// the idea factors of every table of a coin: ideas.js --part=<table> to ideas-<table>-<coin> (ideas.js TABLES)
const IDEA_TABLES = { touches: "touches", LT: "lturn", LTX: "lturnx", LTA: "lturna", LTAX: "lturnax", LTH: "lturnh", LTHX: "lturnhx" };
PART_STEPS.ideas = (set, coin) => Object.entries(IDEA_TABLES).map(([part, prefix]) => [`ideas ${part}`, [`${HERE}/ideas.js`, set, coin, `--part=${part}`], `concepts/${set}/ideas-${prefix}-${coin}.json`]);
function partStepsOf(part, set, coin) {
  if (!PART_STEPS[part]) throw new Error(`no part ${part}, the parts: ${Object.keys(PART_STEPS).join(", ")}`);
  return PART_STEPS[part](set, coin);
}
// the arguments: <build> <set> [COIN,COIN,...] [--part=NAME | --ideas]. --ideas is the part "ideas"
function argsOf(argv) {
  const flag = argv.find((a) => a.startsWith("--part=")), [build, set, only] = argv.filter((a) => !a.startsWith("--"));
  return { build, set, only, part: flag ? flag.slice("--part=".length) : argv.includes("--ideas") ? "ideas" : null };
}

function main() {
  const { build, set, only, part } = argsOf(process.argv.slice(2));
  if (!/^\d+$/.test(build || "") || !COINS[set] || (part && !PART_STEPS[part])) {
    console.error(`usage: node build_set.js <build number> <discovery|confirmation|validation|exam> [COIN,COIN,...] [--part=${Object.keys(PART_STEPS).join("|")}]`);
    process.exit(2);
  }
  const DH = require("../../../../tools/data-home.js");
  const env = Object.assign({}, process.env, { NEXUS_BUILD: build });
  const research = path.join(DH.DATA_HOME, "builds", build, "research");
  env.EDGE_OUT = path.join(research, "edge", "v2");
  const dir = path.join(DH.DATA_HOME, "builds", build);
  fs.mkdirSync(env.EDGE_OUT, { recursive: true });
  const git = (cmd) => { try { return execSync(cmd, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { return null; } };
  const commit = git("git rev-parse HEAD"), dirty = git("git status --porcelain");
  const st = fs.statSync(DH.historyDb());
  const coins = only ? only.split(",") : COINS[set];
  const manifestFile = path.join(dir, "manifest.json");
  const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, "utf8")) : { build: +build, sets: {} };
  const key = part ? `${set} ${part}` : set; // a part built alone keeps the set's own record as it is
  manifest.sets[key] = { started: new Date().toISOString(), commit, cleanTree: !dirty, history: { path: DH.historyDb(), size: st.size, mtime: new Date(st.mtimeMs).toISOString() }, coins, steps: [] };
  const save = () => fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 1));
  save();
  const log = (x) => fs.appendFileSync(path.join(dir, "build-log.jsonl"), JSON.stringify(x) + "\n");
  const run = (name, coin, args, out) => {
    if (out && fs.existsSync(path.join(research, out))) { log({ set, coin, name, skipped: "already built" }); return true; }
    const t0 = Date.now();
    const r = spawnSync(process.execPath, ["--no-warnings", "--max-old-space-size=8192", ...args], { cwd: ROOT, env, encoding: "utf8", maxBuffer: 1 << 26 });
    const rec = { set, coin, name, exit: r.status, sec: Math.round((Date.now() - t0) / 1000), out: (r.stdout || "").trim().split("\n").slice(-2).join(" | "), err: (r.stderr || "").trim().split("\n").slice(-3).join(" | ") };
    log(rec);
    manifest.sets[key].steps.push(rec);
    save();
    console.log(`${set} ${coin} ${name}: exit ${r.status}, ${rec.sec}s`);
    return r.status === 0;
  };
  for (const coin of coins) {
    for (const [name, args, out] of part ? partStepsOf(part, set, coin) : stepsOf(set, coin)) if (!run(name, coin, args, out)) break; // a failed step stops this coin
  }
  if (!part) {
    run("random summary", "all", [`${HERE}/random.js`, set, "summary"], null);
    run("random pool summary", "all", [`${HERE}/random_pool.js`, set, "summary"], null);
  }
  manifest.sets[key].finished = new Date().toISOString();
  manifest.sets[key].failed = manifest.sets[key].steps.filter((x) => x.exit !== 0).length;
  save();
}

if (require.main === module) main();
module.exports = { stepsOf, partStepsOf, argsOf, PART_STEPS, IDEA_TABLES, COINS, TFS };
