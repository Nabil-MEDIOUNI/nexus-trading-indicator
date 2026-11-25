// The scout's stress on the real history (the old plan (git 118643b9^), phase 8, Stress: every market over ten years inside a
// time budget and under the memory floor). Every market of engine/markets.js, from its first minute, ten years at most,
// up to the exam's cut, a plain sweep setup, through the runner and its pool (tools/scout-run.js, tools/pool.js). It
// writes its markets' files and a summary under the data home (scout-stress/), and samples the free memory every 5 s.
//   node tools/scout-stress.js [cut YYYY-MM-DD]   run it detached: it takes tens of minutes
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { DatabaseSync } = require("node:sqlite");
const H = require("./data-home.js");
const { COINS } = require("../engine/markets.js");

const DAY = 86400000, YEAR = 365.25 * DAY;
const cut = Date.parse(`${process.argv[2] || "2025-11-24"}T00:00:00Z`) - 3600000;
const out = H.dataHome("scout-stress", new Date().toISOString().slice(0, 19).replace(/:/g, ""));
fs.mkdirSync(out, { recursive: true });
const SW = { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } };
const setup = {
  side: "long", bind: { windows: ["London", "Out1"], weekdays: [1, 2, 3, 4, 5] },
  steps: [{ checks: [{ ref: { fact: "session" }, is: "London" }, { ref: SW, exists: true }], keep: { swept: SW } }, { checks: [{ ref: { tf: "15m", fact: "swingBias" }, is: 1 }], wait: 24 }],
  entry: { ref: { kept: "swept", field: "price" }, pct: 0.1 }, stop: { ref: { kept: "swept", field: "price" }, pct: -0.3 }, target: { r: 2 }, cancel: [{ ref: { fact: "session" }, is: "NYAM" }],
};
const db = new DatabaseSync(H.historyDb(), { readOnly: true });
const markets = COINS.map((coin) => {
  const first = db.prepare("SELECT MIN(t) AS t FROM m1 WHERE pair=?").get(coin).t;
  return first == null ? null : { coin, from: Math.max(first, cut - 10 * YEAR), to: cut };
}).filter(Boolean);
db.close();
let lowest = os.freemem();
const sample = setInterval(() => { lowest = Math.min(lowest, os.freemem()); }, 5000);
const t0 = Date.now(), log = fs.createWriteStream(path.join(out, "progress.jsonl"));
const p = spawn(process.execPath, ["--no-warnings", path.join(__dirname, "scout-run.js")], { stdio: ["pipe", "pipe", "inherit"] });
p.stdout.on("data", (d) => log.write(String(d).split("\n").filter(Boolean).map((l) => JSON.stringify({ ...JSON.parse(l), ms: Date.now() - t0, freeGB: +(os.freemem() / 1024 ** 3).toFixed(1) })).join("\n") + "\n"));
p.on("exit", (code) => {
  clearInterval(sample);
  const files = fs.readdirSync(out).filter((f) => /^[A-Z0-9]+\.json$/.test(f));
  let trades = 0, years = 0;
  for (const f of files) { const m = JSON.parse(fs.readFileSync(path.join(out, f), "utf8")); trades += m.trades.length; years += m.days / 365; }
  const summary = { code, markets: markets.length, done: files.length, lost: fs.readdirSync(out).filter((f) => f.endsWith(".error.json")).length, trades, marketYears: +years.toFixed(1), minutes: +((Date.now() - t0) / 60000).toFixed(1), lowestFreeGB: +(lowest / 1024 ** 3).toFixed(1), floorGB: 6 };
  fs.writeFileSync(path.join(out, "summary.json"), JSON.stringify(summary, null, 1));
  console.log(JSON.stringify(summary));
});
p.stdin.end(JSON.stringify({ setup, markets, sets: 1000, seed: 1, budget: 60000, out }));
