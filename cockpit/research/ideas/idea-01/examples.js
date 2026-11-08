// Step 0 of idea 1 (docs/ideas/idea-01/rules.md, 2026-11-07 17:50): does the reading give the trader's entry on their own 27
// examples? For each locked example: the day is an event of the side traded against, the engine's first 5m change of
// character against the sweep closed after the touch and inside London, the trader's entry on that candle's close or
// within the next two candles, the entry price within 0.15R of the line the change of character broke (try 2, rules.md
// 2026-11-07 17:53: try 1 read the price against the candle's close and matched 15 of 27, the trader draws the line), the
// stop beyond the sweep extreme by at most 0.6R.
// The examples were drawn at the 5m change of character, the outcome not known (the trader, 2026-11-08): this checks the reading, it counts no result.
//
// Run: node cockpit/research/ideas/idea-01/examples.js
//   Reads <data home>/idea-01/examples.json and the earlier study's late set (the check set), rewrites the step 0 section of
//   docs/ideas/idea-01/examples.md, prints the count.
"use strict";
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const M = require("../../../engine/market.js");
const ST = require("../../../engine/nexus-overlay.js").SETTINGS;
const HISTORY = require("../../../tools/data-home.js").HISTORY_DB;
const C = require("./common.js");

const TOLERANCE_CANDLES = 2, TOLERANCE_R = 0.15, STOP_BEYOND_MAX_R = 0.6, PASS = 25;

function events(set) {
  const dir = C.dataRoot(set), out = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.startsWith("days-"))) for (const line of fs.readFileSync(C.path.join(dir, f), "utf8").split("\n")) {
    if (!line.trim()) continue;
    const d = JSON.parse(line);
    out[`${d.coin}|${d.day}`] = d;
  }
  return out;
}

function check(db, t, ev) {
  const long = t.side === 1, R = Math.abs(t.entry - t.stop), touchedHigh = ev && ev.side === "high";
  const row = { coin: t.coin, day: C.berlinDay(t.entryTime), entry: C.berlinClock(t.entryTime), side: long ? "long" : "short" };
  if (!ev || ev.state !== "event") return Object.assign(row, { event: "no event that day", pass: false });
  row.event = `Asia ${ev.side} at ${C.berlinClock(ev.touchAt)}`;
  if (long === touchedHigh) return Object.assign(row, { event: row.event + ", traded with the sweep", pass: false });
  // the first 5m change of character against the sweep, closed after the touch and inside London
  const b5 = db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf='5m' AND t>=? AND t<? ORDER BY t").all(t.coin, ev.touchAt - 3 * 86400000, ev.london.end)
    .map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
  const it = M.internalStructureSeries(b5, ST.cbLength);
  let ch = null;
  for (let i = 0; i < b5.length && !ch; i++) {
    const closeAt = b5[i].time + C.M5;
    if (it[i] && it[i].event && it[i].isChoch && closeAt > ev.touchAt && closeAt <= ev.london.end && it[i].dir === (touchedHigh ? -1 : 1)) ch = { closeAt, close: b5[i].close, line: it[i].level };
  }
  if (!ch) return Object.assign(row, { choch: "none inside London", pass: false });
  const candlesAfter = Math.round((t.entryTime - ch.closeAt) / C.M5), closeOff = Math.abs(t.entry - ch.close) / R, lineOff = Math.abs(t.entry - ch.line) / R;
  row.choch = C.berlinClock(ch.closeAt);
  row.candlesAfter = candlesAfter;
  row.closeOffR = C.r2(closeOff);
  row.lineOffR = C.r2(lineOff);
  row.closeBeyondLineR = C.r2((long ? ch.close - ch.line : ch.line - ch.close) / R); // how far the breaking candle closed past its line
  row.entryMatch = candlesAfter >= 0 && candlesAfter <= TOLERANCE_CANDLES && lineOff <= TOLERANCE_R;
  // the stop against the sweep extreme between the touch and the entry
  const m1 = db.prepare("SELECT t,h,l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(t.coin, ev.touchAt, t.entryTime);
  const extreme = touchedHigh ? Math.max(...m1.map((r) => r.h)) : Math.min(...m1.map((r) => r.l));
  const beyond = (long ? extreme - t.stop : t.stop - extreme) / R;
  row.stopBeyondR = C.r2(beyond);
  row.stopMatch = beyond >= 0 && beyond <= STOP_BEYOND_MAX_R;
  row.inLondon = t.entryTime <= ev.london.end;
  row.pass = row.entryMatch && row.inLondon;
  return row;
}

function main() {
  const examples = JSON.parse(fs.readFileSync(C.dataRoot("examples.json"), "utf8")).filter((t) => t.locked).sort((a, b) => a.entryTime - b.entryTime);
  const ev = events("late");
  const db = new DatabaseSync(HISTORY, { readOnly: true });
  const rows = examples.map((t) => check(db, t, ev[`${t.coin}|${C.berlinDay(t.entryTime)}`]));
  db.close();
  const passed = rows.filter((r) => r.pass).length, stops = rows.filter((r) => r.stopMatch).length;
  const lines = ["## What the reading says (step 0)", "",
    `Run 2026-11-07 with \`node cockpit/research/ideas/idea-01/examples.js\` (rules.md 2026-11-07 17:50 and 17:53). The engine's`,
    `first 5m change of character against the sweep, closed after the touch and inside London, against the trader's entry: on`,
    `that candle's close or within the next ${TOLERANCE_CANDLES} candles, the price within ${TOLERANCE_R}R of the line the change of character broke`,
    `(try 1 read it against the candle's close: 15 of 27). The stop against the sweep extreme between the touch and the entry,`,
    `beyond it by at most ${STOP_BEYOND_MAX_R}R.`, "",
    `**Entry and inside London: ${passed} of ${rows.length} (pass is ${PASS}). Stop beyond the extreme: ${stops} of ${rows.length}.**`, "",
    "| Coin | Day | Event | First 5m CHoCH closed | Entry | Candles after | Entry off the line in R | Entry off the close in R | The close past its line in R | Stop beyond in R | Inside London | Pass |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|"];
  for (const r of rows) lines.push(`| ${r.coin} | ${r.day} | ${r.event} | ${r.choch || ""} | ${r.entry} | ${r.candlesAfter ?? ""} | ${r.lineOffR ?? ""} | ${r.closeOffR ?? ""} | ${r.closeBeyondLineR ?? ""} | ${r.stopBeyondR ?? ""} | ${r.inLondon === undefined ? "" : r.inLondon ? "yes" : "no"} | ${r.pass ? "yes" : "no"} |`);
  lines.push("", "Observation, not a result: the examples cover three weeks only. The trader's entry price is the line the",
    "change of character broke, not the breaking candle's close. Where the candle closed well past its line, a fill at the",
    "line needs price to come back to it, which is a limit order and may never fill (JTO 6 November never filled). This is",
    "the first question for the trader in progress.md.");
  const file = C.path.join(__dirname, "..", "..", "..", "..", "docs", "ideas", "idea-01", "examples.md");
  const doc = fs.readFileSync(file, "utf8"), at = doc.indexOf("## What the reading says (step 0)");
  fs.writeFileSync(file, (at >= 0 ? doc.slice(0, at) : doc + "\n") + lines.join("\n") + "\n");
  process.stdout.write(`${passed} of ${rows.length} entries match inside London, ${stops} of ${rows.length} stops beyond the extreme\n`);
  for (const r of rows.filter((x) => !x.pass)) process.stdout.write(`  not passed: ${r.coin} ${r.day} ${r.event}${r.choch ? ", CHoCH " + r.choch : ""}, entry ${r.entry}, inside London ${r.inLondon}\n`);
}

if (require.main === module) main();
module.exports = { check, TOLERANCE_CANDLES, TOLERANCE_R, STOP_BEYOND_MAX_R };
