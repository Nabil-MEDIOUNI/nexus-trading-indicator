// The counts, two ways (LAB.md Step 3, board line 3.3): the lab's map (research/lab/family-map.js, its rows in
// 3-map.json) and the platform's own engine (cockpit/engine/map-events.js, the session events the market map is built
// from) read the same mornings on the same 1m candles. For each morning the platform's box is the minute of the first
// "taken" event of that day's Asia session, high or low: before 08:00 Early, 08:00 to 11:00 London, to 15:30 Late, none
// inside. The two must give the same box and the same minute, but for the ties at the line, each listed.
//
// Only the mornings the lab reads into a box are compared (Early, London, Late or inside). A morning with no box or an
// unknown box is one the exchange was silent in, and the platform's engine has no silences: they are counted apart.
// Read only. No outcome.
//
//   node research/lab/platform-count.js [--coins A,B] [--map FILE] [--out FILE]
"use strict";

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..", "..");
const { HISTORY_DB, DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
// --engine FOLDER: the map-events.js of another checkout (the platform before a change), to see what the change moved
const ENGINE = process.argv.includes("--engine") ? process.argv[process.argv.indexOf("--engine") + 1] : path.join(ROOT, "cockpit/engine");
const ME = require(path.join(ENGINE, "map-events.js"));
const { clocksOf, berlin } = require("./clocks.js");

const BOXES = ["early", "london", "late", "inside"];

// the platform's box of one morning, from the 1m candles of the Asia open to the New York AM open
function platformBox(bars, c) {
  const ev = ME.events(bars, "1m", ["session"]);
  const asia = ev.find((e) => e.kind === "session" && e.key === "Asia" && e.drawnAt >= c.asia.from && e.drawnAt < c.asia.to);
  if (!asia) return { box: "no session" };
  const taken = ev.filter((e) => e.kind === "taken" && e.key === "Asia" && e.sessionStart === asia.drawnAt && e.drawnAt < c.nyOpen).sort((a, b) => a.drawnAt - b.drawnAt);
  if (!taken.length) return { box: "inside", high: asia.high, low: asia.low };
  const t = taken[0].drawnAt, both = taken.length > 1 && taken[1].drawnAt === t;
  const box = t < c.london.from ? "early" : t < c.london.to ? "london" : "late";
  return { box, at: t, side: both ? null : taken[0].side, high: asia.high, low: asia.low };
}

function main(argv) {
  const arg = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
  const lab = path.join(DATA_HOME, "lab", "sheets");
  const map = JSON.parse(fs.readFileSync(arg("--map", path.join(lab, "3-map.json")), "utf8"));
  const out = arg("--out", path.join(lab, "3.3-two-ways.json"));
  const pick = arg("--coins", null)?.split(",");
  const col = Object.fromEntries(map.columns.map((k, i) => [k, i]));
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || HISTORY_DB, { readOnly: true });
  const q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const say = (s) => process.stdout.write(`${new Date().toISOString().slice(11, 19)} ${s}\n`);

  const tally = { compared: 0, same: 0, apart: 0, ties: 0 }, byBox = {}, differ = [], tieList = [];
  const rows = map.rows.filter((r) => !pick || pick.includes(r[col.coin]));
  let coin = null, n = 0;
  for (const r of rows) {
    if (r[col.coin] !== coin) { if (coin) say(`${coin}: ${n} mornings`); coin = r[col.coin]; n = 0; }
    n++;
    const lab = { box: r[col.box], at: r[col.at] ?? null, side: r[col.side] ?? null };
    if (!BOXES.includes(lab.box)) { tally.apart++; continue; }
    const c = clocksOf(r[col.date]);
    const bars = q.all(r[col.coin], c.asia.from, c.nyOpen).map((x) => ({ time: x.t, open: x.o, high: x.h, low: x.l, close: x.c }));
    const p = platformBox(bars, c);
    tally.compared++;
    const k = `${lab.box} | ${p.box}`;
    byBox[k] = (byBox[k] || 0) + 1;
    // a tie: the candle of the touch reaches the Asia line exactly, and goes no further
    if (lab.at != null && p.high != null) {
      const b = bars.find((x) => x.time === lab.at);
      if (b && ((lab.side !== "low" && b.high === p.high) || (lab.side !== "high" && b.low === p.low))) { tally.ties++; tieList.push({ coin: r[col.coin], date: r[col.date], part: r[col.part], box: lab.box, side: lab.side, at: berlin(lab.at) }); }
    }
    if (lab.box === p.box && (lab.at ?? null) === (p.at ?? null)) tally.same++;
    else differ.push({ coin: r[col.coin], date: r[col.date], part: r[col.part], lab: { box: lab.box, at: lab.at != null ? berlin(lab.at) : null, side: lab.side }, platform: { box: p.box, at: p.at != null ? berlin(p.at) : null, side: p.side ?? null } });
  }
  if (coin) say(`${coin}: ${n} mornings`);
  db.close();
  const london = { lab: 0, platform: 0 };
  for (const [k, v] of Object.entries(byBox)) { const [a, b] = k.split(" | "); if (a === "london") london.lab += v; if (b === "london") london.platform += v; }
  const sheet = {
    sheet: "3.3 the counts, two ways",
    ...require("./stamp.js").stamp(),
    from: "3-map.json",
    note: "The lab's map and the platform's session events on the same mornings and the same 1m candles. Mornings with no box or an unknown box (the exchange silent) are counted apart: the platform's engine has no silences. A tie: the candle of the touch reaches the Asia line exactly.",
    ...tally,
    londonSweeps: london,
    byBox,
    differ: differ.slice(0, 2000),
    differCount: differ.length,
    engine: path.relative(ROOT, ENGINE) || ".",
    tieList,
  };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(sheet, null, 1) + "\n");
  return sheet;
}

if (require.main === module) {
  const s = main(process.argv.slice(2));
  console.log(`compared ${s.compared}, the same ${s.same}, different ${s.differCount}, apart ${s.apart}, ties ${s.ties}. London Sweeps: lab ${s.londonSweeps.lab}, platform ${s.londonSweeps.platform}`);
  for (const d of s.differ.slice(0, 15)) console.log(JSON.stringify(d));
}
module.exports = { platformBox };
