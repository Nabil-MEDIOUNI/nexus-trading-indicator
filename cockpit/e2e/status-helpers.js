// Helpers for the status's browser tests (history-status.spec.js, desk-status.spec.js): a probe server of the test's own,
// started on a world the test writes first. Every file is in a fresh temporary folder: the history, the market map, the
// long jobs' state files, the data folder and the log. The clock is the server's movable clock (NEXUS_CLOCK), stopped at
// the moment the test names. Nothing reaches Kraken: no background work (NEXUS_WARM=0), no first load, no alert leaves.
// What a keeper or a detector would have met (a dead line, Kraken silent, a failed check) comes from the facts file the
// server reads in the test world (NEXUS_STATUS_FACTS, server/status_api.py).
const { spawn, execFileSync } = require("child_process");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");

const COCKPIT = path.resolve(__dirname, "..");
const MIN = 60000;
// the markets of the platform, as the server reads them
const COINS = JSON.parse(execFileSync(process.env.PYTHON || "python", ["-c", "import json, kraken_history; print(json.dumps(list(kraken_history.PAIRS)))"], { cwd: path.join(COCKPIT, "server"), encoding: "utf8" }));

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

// A world: the folder and the paths of each file in it.
function makeWorld() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-status-e2e-"));
  const w = { dir, journal: path.join(dir, "data"), jobs: path.join(dir, "jobs"), history: path.join(dir, "history.sqlite"), map: path.join(dir, "map.sqlite"), facts: path.join(dir, "facts.json"), logs: path.join(dir, "logs") };
  for (const d of [w.journal, w.jobs, w.logs]) fs.mkdirSync(d, { recursive: true });
  return w;
}

// The history file holds these candles: { coin: the end of its covered minutes (ms) } (a coin left out has none). null
// leaves a file with no candle at all (an empty file is not a history).
const HISTORY_PY = `
import json, sys
import kraken_history
h = kraken_history.History(sys.argv[1])
ends = json.loads(sys.argv[2])
with h.lock:
    h.db.execute("DELETE FROM span")
for coin, end in ends.items():
    h.add_span(coin, "test", int(end) - 60 * 60000, int(end))
h.close()
`;
function writeHistory(w, ends) {
  execFileSync(process.env.PYTHON || "python", ["-c", HISTORY_PY, w.history, JSON.stringify(ends || {})], { cwd: path.join(COCKPIT, "server"), env: { ...process.env, NEXUS_KRAKEN_DB: w.history } });
}
const everyCoin = (end, some = {}) => Object.assign(Object.fromEntries(COINS.map((c) => [c, end])), some);

// The first load's state file, as tools/first_load.py writes it (desk_status.write_job's shape).
function writeJob(w, job) {
  const p = path.join(w.jobs, "first-load.json");
  if (!job) { fs.rmSync(p, { force: true }); return; }
  fs.writeFileSync(p, JSON.stringify(Object.assign({ job: "first-load", pid: 1, state: "running", step: "trades", reason: null, startedAt: 0, updatedAt: 0, done: 0, total: COINS.length, current: null, markets: {}, pace: null, eta: null }, job)));
}
const writeFacts = (w, facts) => fs.writeFileSync(w.facts, JSON.stringify(facts || {}));
const writeSettings = (w, s) => fs.writeFileSync(path.join(w.journal, "settings.json"), JSON.stringify(s));
// the last minute the desk was alive: a server that starts later finds a break
const writeAlive = (w, aliveAt) => fs.writeFileSync(path.join(w.journal, "desk-alive.json"), JSON.stringify({ aliveAt }));

// A probe server on the world, its clock stopped at `at`. Returns { url, pid, stop() }.
async function startProbe(w, at, env = {}) {
  const port = await freePort();
  const proc = spawn(process.env.PYTHON || "python", [path.join(COCKPIT, "server", "server.py"), String(port)], {
    cwd: COCKPIT, stdio: "ignore", windowsHide: true,
    env: {
      ...process.env,
      NEXUS_JOURNAL_DIR: w.journal, NEXUS_KRAKEN_DB: w.history, NEXUS_MAP_DB: w.map, NEXUS_JOBS_DIR: w.jobs, NEXUS_LOG_DIR: w.logs,
      NEXUS_STATUS_FACTS: w.facts, NEXUS_CLOCK: `${at},${Date.now()},0`, NEXUS_POWER: "ac",
      NEXUS_WARM: "0", NEXUS_FIRST_LOAD: "0", NEXUS_TRAY: "0", NEXUS_SIMULATOR: "1", NEXUS_KEEP_AWAKE: "0", NEXUS_NOTIFY: "0", NEXUS_NTFY_TOPIC: "",
      NEXUS_DEV_RELOAD: "0", NEXUS_SUPERVISE: "0", NEXUS_SETUPS_FILE: path.join(w.journal, "setups.json"),
      // the Simulator's index of the readable days in the world too (fixtures.seedReadable({ dir: w.journal }) writes it),
      // never the computer's own, and the test split where every week is Study, as the other test servers have it
      NEXUS_READABLE_INDEX: path.join(w.journal, "readable-days.sqlite"),
      NEXUS_SPLIT_FILE: path.join(COCKPIT, "tests", "fixtures", "split-all-study.json"), NEXUS_BACKTEST_PART: "",
      ...env,
    },
  });
  try { fs.mkdirSync(path.join(__dirname, ".tmp"), { recursive: true }); fs.appendFileSync(path.join(__dirname, ".tmp", "servers.txt"), `${proc.pid} ${port}\n`); } catch (e) { /* the list is a help */ }
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 600; i++) {
    try { if ((await fetch(url + "/api/version")).ok) break; } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 25));
  }
  const stop = () => new Promise((r) => {
    if (process.platform === "win32") { const k = spawn("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }); k.on("exit", r); k.on("error", r); } else { proc.on("exit", r); proc.kill(); }
  });
  return { url, pid: proc.pid, stop };
}

// A first load that runs: "it runs" is a question to its lock beside the history (server/first_load_state.py), so a
// process that holds the lock is a running first load to the server. Returns stop().
async function holdLoadLock(w) {
  const py = ["import sys, time, history_keeper", "f = history_keeper.take_lock(sys.argv[1])", "print('held' if f else 'busy', flush=True)", "time.sleep(900)"].join("\n");
  const proc = spawn(process.env.PYTHON || "python", ["-c", py, w.history + ".first-load.lock"], { cwd: path.join(COCKPIT, "server"), windowsHide: true });
  await new Promise((r) => proc.stdout.once("data", r));
  return () => new Promise((r) => {
    if (process.platform === "win32") { const k = spawn("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }); k.on("exit", r); k.on("error", r); } else { proc.on("exit", r); proc.kill(); }
  });
}

function removeWorld(w) {
  try { fs.rmSync(w.dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { /* Windows may hold a file a moment longer */ }
}

// The answer of /api/status, as the page reads it.
async function status(url) { return (await fetch(url + "/api/status")).json(); }

module.exports = { COINS, MIN, makeWorld, writeHistory, everyCoin, writeJob, writeFacts, writeSettings, writeAlive, startProbe, holdLoadLock, removeWorld, status };
