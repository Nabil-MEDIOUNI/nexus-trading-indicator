// The trader's judged examples of Step 3, kept as tests (LAB.md Step 3: "Keeps your judged examples as tests. A later change
// must still agree with all of them"). For each of the 24 examples it saves the market's 1m candles from the Asia open to the
// New York AM open, the exchange's silences in that span, the tick and the market's first trade, and the trader's answer.
// research/lab/tests/examples.test.js gives them to the map again: a yes must land in the setup's box, a no outside it.
//
// Before it writes, it checks that the saved candles give the map's own row (3-map.json): the same box, side and minute.
//
//   node research/lab/examples-fixture.js
"use strict";

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..", "..");
const { HISTORY_DB, DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const SIL = require(path.join(ROOT, "cockpit/engine/silences.js"));
const { classify } = require("./family-map.js");
const { clocksOf } = require("./clocks.js");

const LAB = path.join(DATA_HOME, "lab");
const OUT = path.join(__dirname, "tests", "fixtures", "3.1-examples.json");
const HOUR = 3600000;

function main() {
  const sheet = JSON.parse(fs.readFileSync(path.join(LAB, "sheets", "3.1-examples.json"), "utf8"));
  const answers = JSON.parse(fs.readFileSync(path.join(LAB, "answers", "3.1-examples.json"), "utf8")).answers;
  const map = JSON.parse(fs.readFileSync(path.join(LAB, "sheets", "3-map.json"), "utf8"));
  const col = Object.fromEntries(map.columns.map((k, i) => [k, i]));
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || HISTORY_DB, { readOnly: true });
  const q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const times = db.prepare("SELECT t FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const firstQ = db.prepare("SELECT MIN(t) AS t FROM m1 WHERE pair=?");
  const out = [];
  for (const e of sheet.examples) {
    const a = answers[e.id];
    if (!a) throw new Error(`${e.id} has no answer`);
    const c = clocksOf(e.date), from = c.asia.from, to = c.nyOpen;
    const bars = q.all(e.coin, from, to).map((r) => [r.t, r.o, r.h, r.l, r.c]);
    // the silences of BTC and ETH, read a day either side so one that crosses the span's edges is whole
    const t = (coin) => times.all(coin, from - 24 * HOUR, to + 24 * HOUR).map((r) => r.t);
    const silences = SIL.silencesOfBoth(t("BTC"), t("ETH"), from - 24 * HOUR, to + 24 * HOUR).filter(([s, f]) => f > from && s < to);
    const firstTradeAt = firstQ.get(e.coin).t;
    const r = classify({ bars: bars.map(([time, open, high, low, close]) => ({ time, open, high, low, close })), date: e.date, tick: e.tick, firstTradeAt, silences });
    const row = map.rows.find((x) => x[col.coin] === e.coin && x[col.date] === e.date);
    if (!row) throw new Error(`${e.id}: no row in 3-map.json`);
    const want = { box: row[col.box], side: row[col.side] ?? null, at: row[col.at] ?? null };
    const got = { box: r.box, side: r.side ?? null, at: r.at ?? null };
    if (JSON.stringify(want) !== JSON.stringify(got)) throw new Error(`${e.id}: the saved candles say ${JSON.stringify(got)}, the map ${JSON.stringify(want)}`);
    out.push({ id: e.id, setup: e.setup, kind: e.kind, coin: e.coin, date: e.date, tick: e.tick, firstTradeAt, silences, answer: a.answer, why: a.why, map: want, bars });
  }
  db.close();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `{"sheet":"3.1 the judged examples","examples":[\n${out.map((x) => JSON.stringify(x)).join(",\n")}\n]}\n`);
  console.log(`${out.length} examples saved, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB, each checked against the map's row`);
}

if (require.main === module) main();
module.exports = { OUT };
