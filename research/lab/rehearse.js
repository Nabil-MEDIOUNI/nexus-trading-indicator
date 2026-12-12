// The rehearsal of Step 1 (LAB.md, A rehearsal first, where the answer is known): the lab's own reading of a morning,
// run on the worlds of invented markets (cockpit/tools/test-world/markets.js), where the answer key says every case and
// which trades were made to win. Nothing here reads a real candle.
//
// The world's marker is the case its key holds: in London, the first 1m candle whose low is under the Asia low of the same
// Berlin day, when no minute reached that low between Asia's close and London's open. The lab finds its own cases with
// its own clock (Intl, research/lab/mornings.js) and must find the key's cases, minute for minute. Then each case is
// played by the platform's strict player (engine/position-play.js play, strict) and averaged in R with a range of luck
// built from whole days (tools/paths.js luck). No edge must give a range that holds 0. A planted edge must give a range
// that holds the planted worth. An edge that fades must hold it before the Exam year, and 0 inside it.
//
//   node research/lab/rehearse.js [--dir FOLDER] [--out FILE]
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..", "..");
const WORLD = require(path.join(ROOT, "cockpit/tools/test-world/markets.js"));
const PLAY = require(path.join(ROOT, "cockpit/engine/position-play.js"));
const { luck } = require(path.join(ROOT, "cockpit/tools/paths.js"));
const { tickOf } = require(path.join(ROOT, "cockpit/tools/scout.js"));
const { zoneInstant, zoneParts } = require("./mornings.js");

const MIN = 60000, DAY = 86400000;
const shiftDate = (date, days) => new Date(Date.parse(date + "T00:00:00Z") + days * DAY).toISOString().slice(0, 10);

// the clock of one Berlin day, from Intl alone, kept per date
const clocks = new Map();
function clockOf(day) {
  if (clocks.has(day)) return clocks.get(day);
  const nyDay = zoneParts(zoneInstant(day, 12, 0, "Europe/Berlin"), "America/New_York").date;
  const c = {
    asiaFrom: zoneInstant(shiftDate(nyDay, -1), 20, 0, "America/New_York"),
    asiaTo: zoneInstant(nyDay, 0, 0, "America/New_York"),
    londonOpen: zoneInstant(nyDay, 2, 0, "America/New_York"),
    londonEnd: zoneInstant(nyDay, 5, 0, "America/New_York"),
  };
  clocks.set(day, c);
  return c;
}

// the Berlin date of a minute, from Intl once an hour (Berlin moves its clock on whole hours only)
const dates = new Map();
function berlinDate(t) {
  const h = Math.floor(t / 3600000);
  if (!dates.has(h)) dates.set(h, zoneParts(h * 3600000, "Europe/Berlin").date);
  return dates.get(h);
}

// the lab's cases on one market: the world's marker, read by the lab's own clock
function casesOf(rows, coin) {
  const byDay = new Map();
  for (const b of rows) {
    const day = berlinDate(b.t);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(b);
  }
  const out = [];
  for (const [day, bars] of byDay) {
    const c = clockOf(day);
    const asia = bars.filter((b) => b.t >= c.asiaFrom && b.t < c.asiaTo);
    if (!asia.length) continue;
    const low = Math.min(...asia.map((b) => b.l));
    let touched = false;
    for (const b of bars) {
      if (b.t < c.asiaTo || b.t >= c.londonEnd) continue;
      if (b.t < c.londonOpen) { if (b.l <= low) touched = true; continue; }
      if (touched) break;
      if (b.l < low) { out.push({ coin, day, t: b.t + MIN, entry: b.c, low }); break; }
    }
  }
  return out;
}

function world(kind, size, seed, dir, trends = true) {
  const w = WORLD.build({ size, kind, seed, dir, trends });
  const db = new DatabaseSync(w.file, { readOnly: true });
  const key = new Map(w.markers.map((m) => [`${m.coin}|${m.t}`, m]));
  const found = [], played = [], unplayed = [];
  for (const coin of w.markets) {
    const rows = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? ORDER BY t").all(coin);
    const bars = rows.map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
    const tick = tickOf(bars.slice(0, 5000));
    const idx = new Map(bars.map((b, i) => [b.time, i]));
    for (const c of casesOf(rows, coin)) {
      found.push(`${coin}|${c.t}`);
      const k = key.get(`${coin}|${c.t}`);
      if (!k) continue;
      // the key's own trade: long at the close of the take's minute, its stop and its target. A limit at that close is
      // what the key means (the close is the price), the strict player fills it on the next minute that trades through
      const i = idx.get(c.t);
      const r = PLAY.play(bars.slice(i, i + 4000), { side: 1, entryTime: c.t, entry: k.entry, stop: k.stop, target: k.target, market: true }, [], { strict: true, tick });
      if (r.R != null) played.push({ day: c.day, R: r.R, exam: c.t >= w.examFrom, planted: k.planted });
      else unplayed.push(r.exit);
    }
  }
  db.close();
  const keys = [...key.keys()], set = new Set(found);
  const missed = keys.filter((x) => !set.has(x)), extra = found.filter((x) => !key.has(x));
  const avg = (xs) => xs.reduce((s, x) => s + x.R, 0) / xs.length;
  const range = (xs) => xs.length ? luck(xs, avg, { rounds: 1000, seed: 1, tail: 0.05 }) : null;
  const round = (r) => r && { value: +r.value.toFixed(3), low: +r.low.toFixed(3), high: +r.high.toFixed(3), days: r.days, cases: r.cases };
  return {
    world: `${size} ${kind}${trends ? "" : " flat"} seed ${seed}`, markets: w.markets.length, from: new Date(w.from).toISOString().slice(0, 10), to: new Date(w.to).toISOString().slice(0, 10), examFrom: new Date(w.examFrom).toISOString().slice(0, 10),
    key: keys.length, found: found.length, missed: missed.length, extra: extra.length, sample: { missed: missed.slice(0, 3), extra: extra.slice(0, 3) },
    played: played.length, unplayed: unplayed.length,
    // where R goes: a stop filled at a worse open (R under -1), a stop at its price (-1), a target (+2), and the cost of
    // the worse fills against a stop at its price, in R a trade
    shape: { underMinus1: played.filter((x) => x.R < -1 - 1e-9).length, minus1: played.filter((x) => Math.abs(x.R + 1) < 1e-9).length, plus2: played.filter((x) => Math.abs(x.R - 2) < 0.002).length, other: played.filter((x) => !(x.R < -1 - 1e-9) && Math.abs(x.R + 1) >= 1e-9 && Math.abs(x.R - 2) >= 0.002).length, gapCost: played.length ? +(played.filter((x) => x.R < -1).reduce((s, x) => s + (x.R + 1), 0) / played.length).toFixed(3) : null, ifStopsAtPrice: played.length ? +(played.reduce((s, x) => s + Math.max(x.R, -1), 0) / played.length).toFixed(3) : null },
    byPlant: Object.fromEntries(["win", "loss", null].map((p) => { const xs = played.filter((x) => x.planted === p); return [String(p), { n: xs.length, R: xs.length ? +avg(xs).toFixed(3) : null }]; })),
    all: round(range(played)), beforeExam: round(range(played.filter((x) => !x.exam))), exam: round(range(played.filter((x) => x.exam))),
  };
}

function main(argv) {
  const dir = argv.includes("--dir") ? argv[argv.indexOf("--dir") + 1] : fs.mkdtempSync(path.join(os.tmpdir(), "lab-world-"));
  const out = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : null;
  const only = argv.includes("--only") ? argv[argv.indexOf("--only") + 1] : null;
  // The rule, fixed before the run (LAB.md, accuracy test 1). Each case must play to its key, one for one: a planted win
  // to +2R, a planted loss to -1R. The worth is a draw of luck, so a range that holds 90 worlds in 100 (tail 0.05) is
  // judged on ten seeds each, never on one: it must hold the planted worth on 8 of 10 or more. Seed 7 alone was seen
  // first, on 12 December, and planted 137 wins in 236 (+0.74R): the reason for this rule, written in the log.
  const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const runs = [
    { kind: "null", size: "tiny", seeds: [7], want: "the clock change weeks: the key's cases, found minute for minute" },
    // no edge is a world with no drift: a trend of days is an edge for an idea that reads the trend, and a take of the Asia
    // low happens while price falls (test-world/markets.js, trends). The worlds with trends were run first, on 12
    // December: every case to its key, but 29 wins in 100 at +2R, -0.11R a trade. Written in the log
    { kind: "null", size: "small", trends: false, seeds: SEEDS, want: "no edge: every case found, the range holds 0 on 8 seeds of 10 or more" },
    { kind: "edge", size: "small", seeds: SEEDS, want: "a planted edge of +0.50R: every case plays to its key, the range holds +0.50 on 8 of 10 or more, and 0 on none" },
    { kind: "fading", size: "full", trends: false, seeds: [1], want: "an edge that fades: every case plays to its key, +0.50 held before the Exam year, 0 held inside it" },
  ];
  const sheet = { sheet: "1.8 the rehearsal", ...require("./stamp.js").stamp(), worlds: [], judged: [] };
  const holds = (x, v) => !!x && x.low <= v && v <= x.high;
  for (const r of runs.filter((x) => !only || `${x.size}-${x.kind}` === only)) {
    const got = [];
    for (const seed of r.seeds) {
      const t0 = Date.now();
      const w = world(r.kind, r.size, seed, dir, r.trends !== false);
      w.seconds = Math.round((Date.now() - t0) / 1000);
      w.exact = w.missed === 0 && w.extra === 0 && w.unplayed === 0 && w.byPlant.win.R === (w.byPlant.win.n ? 2 : null) && w.byPlant.loss.R === (w.byPlant.loss.n ? -1 : null);
      got.push(w);
      sheet.worlds.push(w);
      process.stderr.write(`${w.world}: key ${w.key}, found ${w.found}, exact ${w.exact}, R ${JSON.stringify(w.all)} (${w.seconds} s)\n`);
    }
    const exact = got.every((w) => w.exact);
    let pass;
    if (r.size === "tiny") pass = exact;
    else if (r.kind === "null") pass = exact && got.filter((w) => holds(w.all, 0)).length >= 8;
    else if (r.kind === "edge") pass = exact && got.filter((w) => holds(w.all, 0.5)).length >= 8 && !got.some((w) => holds(w.all, 0));
    else pass = exact && holds(got[0].beforeExam, 0.5) && holds(got[0].exam, 0) && !holds(got[0].exam, 0.5);
    sheet.judged.push({ world: `${r.size} ${r.kind}${r.trends === false ? " flat" : ""}`, seeds: r.seeds, want: r.want, exact, held: got.map((w) => r.kind === "fading" ? { before: w.beforeExam, exam: w.exam } : w.all), pass });
    process.stderr.write(`== ${r.size} ${r.kind}${r.trends === false ? " flat" : ""}: ${pass ? "pass" : "FAIL"}\n`);
  }
  sheet.pass = sheet.judged.every((j) => j.pass);
  if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(sheet, null, 1)); }
  process.stdout.write(JSON.stringify(sheet, null, 1) + "\n");
  process.exitCode = sheet.pass ? 0 : 1;
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { casesOf, clockOf };
