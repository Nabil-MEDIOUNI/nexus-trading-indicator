"use strict";
// npm run doctor: is this computer ready for the Nexus Cockpit? One line a check, "ok" or the one thing to do. It changes
// nothing, installs nothing and never prints the value of a setting (the phone's topic is a password).
//   node cockpit/tools/doctor.js          every check, Kraken's clock included
//   node cockpit/tools/doctor.js --offline  without the one call to Kraken
// Exit code 1 when a line says what to do.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { historyDb } = require("./data-home.js");

const ROOT = path.join(__dirname, "..", "..");
const NEED_NODE = [22, 13]; // node:sqlite without a flag
const NEED_PYTHON = [3, 12];
const RUFF = "0.15.8"; // as CI pins it
const FREE_GB = 25; // the history takes 7 GB or more
const SETTINGS = { NEXUS_NTFY_TOPIC: "the phone alerts (ntfy)", NEXUS_KRAKEN_DB: "where the history lives", NEXUS_KEEP_AWAKE: "keep the laptop awake while the server runs", NEXUS_TRAY: "the icon beside the clock" };

const at = (ok, name, said) => ({ ok, name, said });
const older = (have, need) => have[0] < need[0] || (have[0] === need[0] && have[1] < need[1]);
const version = (s) => (String(s).match(/(\d+)\.(\d+)/) || []).slice(1).map(Number);

function checkNode(v = process.versions.node) {
  const have = version(v);
  return older(have, NEED_NODE) ? at(false, "Node", `${v}: install Node ${NEED_NODE.join(".")} or newer`) : at(true, "Node", v);
}

// the Microsoft Store's stand-in sits in WindowsApps and opens the Store instead of running Python
function checkPython(run) {
  const r = run("python", ["-c", "import sys; print(sys.executable); print('%d.%d.%d' % sys.version_info[:3])"]);
  if (!r.ok) return at(false, "Python", "not found: install Python 3.13 from python.org and tick \"Add python.exe to PATH\"");
  const [exe, v] = r.out.trim().split(/\r?\n/);
  if (/WindowsApps/i.test(exe)) return at(false, "Python", "the Microsoft Store's stand-in: install Python from python.org, or turn its app alias off in Settings");
  if (older(version(v), NEED_PYTHON)) return at(false, "Python", `${v}: install Python ${NEED_PYTHON.join(".")} or newer`);
  return at(true, "Python", `${v} at ${exe}`);
}

function checkPythonw(exe, exists = fs.existsSync, platform = process.platform) {
  if (platform !== "win32") return null;
  const w = path.join(path.dirname(exe), "pythonw.exe");
  return exists(w) ? at(true, "pythonw", "beside python.exe: the background start runs with no window") : at(false, "pythonw", "missing beside python.exe: install Python from python.org");
}

function checkTimeZone(run) {
  const r = run("python", ["-c", "from zoneinfo import ZoneInfo; ZoneInfo('Europe/Berlin')"]);
  return r.ok ? at(true, "Berlin time zone", "found") : at(false, "Berlin time zone", "missing: python -m pip install -r requirements.txt");
}

function checkDevTools(run) {
  const ruff = run("python", ["-m", "ruff", "--version"]), pc = run("python", ["-m", "pre_commit", "--version"]);
  const have = ruff.ok ? ruff.out.trim().split(/\s+/).pop() : null;
  if (!ruff.ok || !pc.ok || have !== RUFF) return at(false, "ruff and pre-commit", `${ruff.ok ? `ruff ${have}` : "no ruff"}, ${pc.ok ? "pre-commit" : "no pre-commit"}: python -m pip install -r requirements-dev.txt`);
  return at(true, "ruff and pre-commit", `ruff ${have}`);
}

function checkLineEnds(read = (f) => fs.readFileSync(path.join(ROOT, f), "latin1")) {
  const bad = ["indicator/validate.sh", ".husky/pre-commit", ".husky/commit-msg"].filter((f) => { try { return read(f).includes("\r\n"); } catch (e) { return false; } });
  return bad.length ? at(false, "Line ends", `${bad.join(", ")} have Windows line ends: delete them, then git checkout -- ${bad.join(" ")}`) : at(true, "Line ends", "the scripts and hooks are LF");
}

// a synced folder copies a live SQLite file while it is written
function checkFolder(dir = ROOT, env = process.env) {
  const synced = [env.OneDrive, env.OneDriveConsumer, env.OneDriveCommercial].filter(Boolean).map((p) => path.resolve(p).toLowerCase());
  const here = path.resolve(dir).toLowerCase();
  const inside = synced.find((p) => here === p || here.startsWith(p + path.sep));
  if (inside || /[\\/](onedrive|dropbox|google drive|icloud ?drive)[\\/]/i.test(here + path.sep)) return at(false, "Folder", `${dir} is in a synced folder: clone into a short folder outside it, such as C:\\dev`);
  return at(true, "Folder", dir);
}

function checkSpace(db = historyDb(), statfs = fs.statfsSync) {
  let dir = path.dirname(db);
  while (!fs.existsSync(dir) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  const s = statfs(dir), gb = (s.bavail * s.bsize) / 1e9;
  const has = fs.existsSync(db);
  if (has) return at(true, "Disk", `${gb.toFixed(0)} GB free beside the history`);
  return gb < FREE_GB ? at(false, "Disk", `${gb.toFixed(0)} GB free: the first load needs ${FREE_GB} GB`) : at(true, "Disk", `${gb.toFixed(0)} GB free for the first load`);
}

function checkHistory(db = historyDb(), stat = (p) => fs.statSync(p)) {
  try { const s = stat(db); return at(true, "History", `${(s.size / 1e9).toFixed(1)} GB at ${db}`); } catch (e) { return at(true, "History", `none yet at ${db}: the first load brings it`); }
}

function checkCommand(run, name, args, why, fix) {
  const r = run(name, args);
  return r.ok ? at(true, name, `${(r.out.trim().split(/\r?\n/)[0] || "found").slice(0, 60)}`) : at(false, name, `not found (${why}): ${fix}`);
}

function checkGit(run) {
  const name = run("git", ["config", "user.name"]), mail = run("git", ["config", "user.email"]);
  return name.ok && name.out.trim() && mail.ok && mail.out.trim() ? at(true, "Git", "your name and mail are set") : at(false, "Git", "set your name and mail: git config --global user.name and user.email");
}

function checkChrome(exists = fs.existsSync, env = process.env, platform = process.platform) {
  if (platform !== "win32") return null;
  const places = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(Boolean).map((p) => path.join(p, "Google", "Chrome", "Application", "chrome.exe"));
  return places.some(exists) ? at(true, "Chrome", "found: the browser tests use it") : at(false, "Chrome", "not found: the browser tests need it (PW_CHANNEL=chrome)");
}

// which of his own settings are set: the names only, never a value
function checkSettings(env = process.env) {
  const set = (k) => env[k] != null && env[k] !== "";
  return Object.entries(SETTINGS).map(([k, what]) =>
    k === "NEXUS_NTFY_TOPIC" && !set(k) ? at(false, k, `not set: the phone gets no alert. Set it to the topic of the ntfy app on your phone`) : at(true, k, `${set(k) ? "set" : "not set"} (${what})`));
}

async function checkKrakenClock(get = (u) => fetch(u, { signal: AbortSignal.timeout(8000) }).then((r) => r.json())) {
  try {
    const t0 = Date.now(), j = await get("https://api.kraken.com/0/public/Time"), t1 = Date.now();
    const off = (t0 + t1) / 2000 - j.result.unixtime;
    return Math.abs(off) > 2 ? at(false, "Clock", `${off.toFixed(1)} s off Kraken's: turn on Set time automatically in Windows' date and time settings`) : at(true, "Clock", `within ${Math.max(1, Math.ceil(Math.abs(off)))} s of Kraken's`);
  } catch (e) { return at(false, "Clock", "Kraken did not answer: check the internet line, then run the doctor again"); }
}

function runner(cmd, args) {
  let r = spawnSync(cmd, args, { encoding: "utf8", timeout: 20000 });
  if (r.error && process.platform === "win32") r = spawnSync(`${cmd}.cmd`, args, { encoding: "utf8", timeout: 20000 }); // an npm install of a command is a .cmd shim
  return { ok: !r.error && r.status === 0, out: r.stdout || "" };
}

async function main(argv = process.argv.slice(2)) {
  const run = runner;
  const py = checkPython(run);
  const exe = py.ok ? py.said.split(" at ").pop() : null;
  const rows = [checkNode(), py, exe ? checkPythonw(exe) : null, py.ok ? checkTimeZone(run) : null, py.ok ? checkDevTools(run) : null, checkLineEnds(), checkFolder(), checkSpace(), checkHistory(), checkGit(run), checkCommand(run, "claude", ["--version"], "the pages ask Claude", "irm https://claude.ai/install.ps1 | iex"), checkChrome(), ...checkSettings()];
  if (!argv.includes("--offline")) rows.push(await checkKrakenClock());
  const shown = rows.filter(Boolean);
  for (const r of shown) console.log(`${r.ok ? "ok  " : "todo"}  ${r.name}: ${r.said}`);
  const todo = shown.filter((r) => !r.ok).length;
  console.log(todo ? `${todo} to do.` : "All ok.");
  return todo ? 1 : 0;
}

if (require.main === module) main().then((c) => process.exit(c));
module.exports = { checkNode, checkPython, checkPythonw, checkTimeZone, checkDevTools, checkLineEnds, checkFolder, checkSpace, checkHistory, checkGit, checkChrome, checkSettings, checkKrakenClock, main };
