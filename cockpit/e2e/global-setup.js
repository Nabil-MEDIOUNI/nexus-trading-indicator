// D167: a browser run that was stopped from outside (the computer short of memory) never ran its tests' clean up, and 70 test
// servers were left running on 2026-10-20, about 3 GB. Every server a test starts is written down (fixtures.js); a new run
// first stops the ones still alive. A recorded process is stopped only when it is still that test server (its command line
// holds server.py and its port), so a process that reused the number is never touched.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const LIST = path.join(__dirname, ".tmp", "servers.txt");

module.exports = async () => {
  let rows = [];
  try { rows = fs.readFileSync(LIST, "utf8").split("\n").map((l) => l.trim().split(" ")).filter((x) => x.length === 2 && +x[0] > 0); } catch (e) { return; }
  if (rows.length && process.platform === "win32") {
    const q = spawnSync("powershell", ["-NoProfile", "-Command", `Get-CimInstance Win32_Process -Filter "Name='python.exe'" | ForEach-Object { "$($_.ProcessId)\`t$($_.CommandLine)" }`], { encoding: "utf8" });
    const cmd = new Map(String(q.stdout || "").split(/\r?\n/).filter(Boolean).map((l) => { const i = l.indexOf("\t"); return [l.slice(0, i), l.slice(i + 1)]; }));
    for (const [pid, port] of rows) {
      const c = cmd.get(pid);
      if (c && c.includes("server.py") && c.trim().endsWith(" " + port)) spawnSync("taskkill", ["/pid", pid, "/T", "/F"], { stdio: "ignore" });
    }
  }
  fs.writeFileSync(LIST, "");
};
