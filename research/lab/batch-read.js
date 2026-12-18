// The read of a blind batch (LAB.md Step 5, "the session reads your first batch"), kept up to date while the trader trades
// it. For every day he has answered, never one he has not: the day's levels and where they stood from his entry, every
// timeframe of his Nexus table and its EMAs at that minute, his trade played minute by minute, and what other stops and
// targets drawn from the same chart would have done that day. It reads the history and the lab's files read only, and
// writes one sheet in the lab's folder. It proposes nothing: the menu of stops and targets is the chart's own lines, each
// shown with what it did, so his own choices can be read beside them. Nothing here is a rule or a try.
//
//   node research/lab/batch-read.js [--setup london] [--watch]     --watch: read again each time an answer is saved
//
// The core (levelsAt, play, sideOf) is pure and tested (research/lab/tests/batch-read.test.js).
"use strict";

const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const { DATA_HOME, HISTORY_DB } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const { clocksOf, berlin } = require("./clocks.js");

const MIN = 60000, H4 = 4 * 3600000, DAY = 86400000, WEEK = 7 * DAY;
const TFS = ["5m", "15m", "1h", "4h", "1d"];

// ---------------------------------------------------------------- pure
// the highest high and lowest low of 1m bars in [a, b)
function span(bars, a, b) {
  let hi = -Infinity, lo = Infinity;
  for (const x of bars) if (x.time >= a && x.time < b) { if (x.high > hi) hi = x.high; if (x.low < lo) lo = x.low; }
  return Number.isFinite(hi) ? { high: hi, low: lo } : null;
}

// the chart's levels at moment t, from closed time only: the Asia lines, the previous exchange day (00:00 UTC), the
// previous 4H candle (UTC), the previous week (Monday 00:00 UTC), and the extreme price reached since the touch
function levelsAt(bars, { t, asiaFrom, asiaTo, touchAt, side }) {
  const day0 = t - (t % DAY), h40 = t - (t % H4);
  const wd = new Date(day0).getUTCDay(), week0 = day0 - ((wd + 6) % 7) * DAY;
  const asia = span(bars, asiaFrom, asiaTo), pd = span(bars, day0 - DAY, day0), p4 = span(bars, h40 - H4, h40), pw = span(bars, week0 - WEEK, week0);
  const since = touchAt != null ? span(bars, touchAt, t) : null;
  const out = [];
  if (asia) out.push(["Asia high", asia.high], ["Asia low", asia.low]);
  if (pd) out.push(["PDH", pd.high], ["PDL", pd.low]);
  if (p4) out.push(["P4HH", p4.high], ["P4HL", p4.low]);
  if (pw) out.push(["PWH", pw.high], ["PWL", pw.low]);
  if (since) out.push([side === "low" ? "the sweep's low" : "the sweep's high", side === "low" ? since.low : since.high]);
  return { list: out.map(([name, price]) => ({ name, price })), asiaRange: asia ? asia.high - asia.low : null };
}

// a trade played on 1m bars from its time: filled when a minute trades its entry, then the stop or the target, whichever a
// minute reaches first. A minute that reaches both is "both" (its order is not known), never guessed. R from the entry
// and the stop. Ends at `until` when neither is reached ("open")
function play(bars, { side, entry, stop, target, time }, until) {
  const dir = side === "long" ? 1 : -1, risk = (entry - stop) * dir;
  if (!(risk > 0)) return { result: "bad", r: null };
  let filled = null, worst = 0, best = 0;
  for (const x of bars) {
    if (x.time < time || x.time >= until) continue;
    if (filled == null) { if (x.low <= entry && x.high >= entry) filled = x.time; else continue; }
    const adverse = dir > 0 ? entry - x.low : x.high - entry, favour = dir > 0 ? x.high - entry : entry - x.low;
    const hitStop = dir > 0 ? x.low <= stop : x.high >= stop, hitTarget = dir > 0 ? x.high >= target : x.low <= target;
    if (hitStop && hitTarget) return { result: "both", r: null, filled, end: x.time, mae: Math.max(worst, adverse) / risk, mfe: Math.max(best, favour) / risk };
    if (hitStop) return { result: "stop", r: -1, filled, end: x.time, mae: 1, mfe: best / risk };
    if (hitTarget) return { result: "target", r: ((target - entry) * dir) / risk, filled, end: x.time, mae: worst / risk, mfe: ((target - entry) * dir) / risk };
    worst = Math.max(worst, adverse); best = Math.max(best, favour);
  }
  return { result: filled == null ? "not filled" : "open", r: null, filled, mae: filled == null ? null : worst / risk, mfe: filled == null ? null : best / risk };
}

// a reading of the table turned to the trade: "with", "against" or "mixed"
const sideOf = (state, tradeSide) => (state === "mixed" || state == null ? "mixed" : (state === "up") === (tradeSide === "long") ? "with" : "against");

// ---------------------------------------------------------------- one day
function readDay(db, ES, e, a) {
  const c = clocksOf(e.date);
  const t = a.trade && Number.isFinite(a.trade.time) ? a.trade.time : a.moment;
  const bars = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(e.coin, c.asia.from - 9 * DAY, e.dayEnd + 7 * DAY)
    .map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
  const lv = levelsAt(bars, { t, asiaFrom: c.asia.from, asiaTo: c.asia.to, touchAt: e.touchAt <= t ? e.touchAt : null, side: e.side });
  const price = a.trade ? a.trade.entry : (bars.filter((x) => x.time < t).pop() || {}).close;
  const st = require(path.join(ROOT, "cockpit/tools/entry-state.js")).entryState(e.coin, t, price);
  const table = {};
  for (const tf of TFS) {
    const f = st[tf];
    if (!f) continue;
    table[tf] = { swing: f.swing.bias, internal: f.internal.state, ema: f.ema.state, emaFast: f.ema.fast, emaSlow: f.ema.slow, lastBreak: f.internal.lastBreak ? `${f.internal.lastBreak.kind} ${f.internal.lastBreak.dir} at ${f.internal.lastBreak.level}, ${berlin(f.internal.lastBreak.at)}` : null, swingPoints: f.swing.last };
  }
  const day = { n: e.n, coin: e.coin, date: e.date, asiaLine: e.side === "low" ? "the Asia low" : "the Asia high", touch: berlin(e.touchAt), answer: a.answer, why: a.why, at: berlin(t), asiaRange: lv.asiaRange, levels: lv.list, table };
  if (!a.trade) return day;
  const tr = a.trade, dir = tr.side === "long" ? 1 : -1, risk = (tr.entry - tr.stop) * dir, until = e.dayEnd + 7 * DAY;
  day.trade = { side: tr.side, entry: tr.entry, stop: tr.stop, target: tr.target, plannedR: +(((tr.target - tr.entry) * dir) / risk).toFixed(2) };
  const p = play(bars, tr, until);
  day.result = { ...p, r: p.r == null ? null : +p.r.toFixed(2), mae: p.mae == null ? null : +p.mae.toFixed(2), mfe: p.mfe == null ? null : +p.mfe.toFixed(2), filledAt: p.filled ? berlin(p.filled) : null, endAt: p.end ? `${new Date(p.end).toISOString().slice(0, 10)} ${berlin(p.end)}` : null, hours: p.filled && p.end ? +((p.end - p.filled) / 3600000).toFixed(1) : null };
  // where each level stood from his entry, in his R and in Asia ranges, on the side of his target or his stop
  day.levelsFromEntry = lv.list.map((l) => ({ name: l.name, price: l.price, r: +(((l.price - tr.entry) * dir) / risk).toFixed(2), ranges: lv.asiaRange ? +((Math.abs(l.price - tr.entry)) / lv.asiaRange).toFixed(2) : null }));
  // the table and its EMAs turned to his trade
  day.tableToTrade = Object.fromEntries(Object.entries(table).map(([tf, x]) => [tf, { swing: sideOf(x.swing, tr.side), internal: sideOf(x.internal, tr.side), ema: sideOf(x.ema, tr.side), priceVsEma: x.emaFast == null ? null : (tr.entry - (x.emaFast + x.emaSlow) / 2) * dir > 0 ? "beyond both on his side" : "behind them" }]));
  // the menu: his stop with every level on his target's side as a target, and his target with every level on his stop's
  // side as a stop, plus 1R, 2R and 3R. Each played the same way
  const tick = e.tick || 0;
  const targets = [["his target", tr.target], ...lv.list.filter((l) => (l.price - tr.entry) * dir > 0).map((l) => [l.name, l.price - dir * tick]), ["1R", tr.entry + dir * risk], ["2R", tr.entry + dir * 2 * risk], ["3R", tr.entry + dir * 3 * risk]];
  const stops = [["his stop", tr.stop], ...lv.list.filter((l) => (tr.entry - l.price) * dir > 0).map((l) => [`beyond ${l.name}`, l.price - dir * tick])];
  const pts = st["5m"] && st["5m"].swing.last ? st["5m"].swing.last.filter((x) => (tr.entry - x.price) * dir > 0) : [];
  for (const x of pts) stops.push([`beyond the 5m ${x.label} (${x.price})`, x.price - dir * tick]);
  const once = (s, g) => { const q = play(bars, { ...tr, stop: s, target: g }, until), rk = (tr.entry - s) * dir; return { result: q.result, r: q.r == null ? null : +q.r.toFixed(2), rOfHisRisk: q.r == null ? null : +((q.r * rk) / risk).toFixed(2) }; };
  day.menu = {
    targets: targets.map(([name, g]) => ({ name, price: +g.toPrecision(8), ...once(tr.stop, g) })),
    stops: stops.map(([name, s]) => ({ name, price: +s.toPrecision(8), ...once(s, tr.target) })),
  };
  return day;
}

// ---------------------------------------------------------------- the whole batch
function readBatch(setup = "london") {
  const sheets = path.join(DATA_HOME, "lab", "sheets"), answersFile = path.join(DATA_HOME, "lab", "answers", `5.1-batch1-${setup}.json`);
  const sheet = JSON.parse(fs.readFileSync(path.join(sheets, `5.1-batch1-${setup}.json`), "utf8"));
  const answers = fs.existsSync(answersFile) ? JSON.parse(fs.readFileSync(answersFile, "utf8")).answers : {};
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || HISTORY_DB, { readOnly: true });
  const ES = require(path.join(ROOT, "cockpit/engine/entry-state.js"));
  const days = [];
  for (const e of sheet.examples) { const a = answers[e.id]; if (a) days.push(readDay(db, ES, e, a)); } // only days he answered
  db.close();
  const traded = days.filter((d) => d.trade);
  const tally = {};
  for (const d of traded) for (const [tf, x] of Object.entries(d.tableToTrade)) for (const k of ["swing", "internal", "ema"]) { const key = `${tf} ${k}`; tally[key] = tally[key] || { with: 0, against: 0, mixed: 0 }; tally[key][x[k]]++; }
  const out = { sheet: `5.1 the read of batch 1, ${setup}`, made: new Date().toISOString(), answered: days.length, of: sheet.examples.length, traded: traded.length, results: traded.map((d) => d.result.r), tableOnHisTrades: tally, days };
  const file = path.join(sheets, `5.1-batch1-${setup}-read.json`);
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(out, null, 1));
  fs.renameSync(`${file}.tmp`, file);
  return { file, out };
}

if (require.main === module) {
  const argv = process.argv.slice(2), setup = argv.includes("--setup") ? argv[argv.indexOf("--setup") + 1] : "london";
  const once = () => { try { const { file, out } = readBatch(setup); process.stdout.write(`${new Date().toISOString()} read ${out.answered} of ${out.of} days, ${out.traded} traded: ${file}\n`); } catch (err) { process.stdout.write(`${new Date().toISOString()} the read failed: ${err.message}\n`); } };
  once();
  if (argv.includes("--watch")) {
    const answers = path.join(DATA_HOME, "lab", "answers", `5.1-batch1-${setup}.json`);
    let last = 0;
    setInterval(() => { try { const m = fs.statSync(answers).mtimeMs; if (m !== last) { if (last) once(); last = m; } } catch { /* no answer yet */ } }, 5000);
  }
}

module.exports = { levelsAt, play, sideOf, span };
