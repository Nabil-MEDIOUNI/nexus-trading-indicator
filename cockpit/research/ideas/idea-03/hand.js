// The raw material of one event for the hand reading of idea 3 (docs/ideas/idea-03/rules.md, 2026-11-07 18:35, step 2):
// the candles of each timeframe up to the moment, printed as numbers in Berlin time, the chart's levels as prices, and the
// 1m path after the moment. No derived field of cases.js, so the hand reads the chart, not the code. The reader writes
// docs/ideas/idea-03/cases/<coin>-<day>.md from this and nothing else.
//
// Run: node cockpit/research/ideas/idea-03/hand.js <learning|check> <COIN> <day>
"use strict";
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const ES = require("../../../tools/entry-state.js");
const C = require("./common.js");

const MIN = C.MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
const clock = (ms) => new Date(ms).toLocaleString("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const hm = C.berlinClock;
const row = (b) => `${clock(b.t)}  o ${b.o} h ${b.h} l ${b.l} c ${b.c} v ${Math.round(b.v)}`;

function main() {
  const [set, coin, day] = process.argv.slice(2);
  if (!C.SETS[set] || set === "sealed" || !coin || !day) { console.error("usage: node cockpit/research/ideas/idea-03/hand.js <learning|check> <COIN> <day>"); process.exit(2); }
  const dir = C.dataRoot(set);
  const ev = fs.readFileSync(C.path.join(dir, `days-${coin}.jsonl`), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((x) => x.day === day && x.state === "event");
  if (!ev) { console.error("no event that day"); process.exit(1); }
  const cs = fs.existsSync(C.path.join(dir, `cases-${coin}.jsonl`)) ? fs.readFileSync(C.path.join(dir, `cases-${coin}.jsonl`), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((x) => x.day === day) : null;
  const T = ev.touchAt, moment = cs && !cs.trigger.noTrigger ? cs.trigger.choch_at : null;
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const q = (tf, from, to) => (tf === "1m" ? db.prepare("SELECT t,o,h,l,c,v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t") : db.prepare(`SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf='${tf}' AND t>=? AND t<? ORDER BY t`)).all(coin, from, to);
  const closedBy = (xs, ms, at) => xs.filter((b) => b.t + ms <= at);
  console.log(`=== ${coin} ${day}: London ${hm(ev.london.start)} to ${hm(ev.london.end)} Berlin, Asia ${hm(ev.asia.start)} to ${hm(ev.asia.end)} high ${ev.asia.high} low ${ev.asia.low}, touched the ${ev.side} ${ev.level} at ${hm(T)} (${ev.minutesIntoLondon} min in)${moment ? `, the 5m change of character closed ${hm(moment)}` : ", no 5m change of character against it inside London"}`);
  console.log(`\n--- the last 7 daily candles closed before the day (Berlin dates)`);
  for (const b of closedBy(q("1d", T - 9 * DAY, T), DAY, T).slice(-7)) console.log(row(b));
  console.log(`\n--- the last 12 4H candles closed before the touch`);
  for (const b of closedBy(q("4h", T - 3 * DAY, T), 4 * HOUR, T).slice(-12)) console.log(row(b));
  console.log(`\n--- the last 24 1H candles closed before the touch`);
  for (const b of closedBy(q("1h", T - 2 * DAY, T), HOUR, T).slice(-24)) console.log(row(b));
  console.log(`\n--- the 15m candles from Asia's open, closed before ${moment ? "the trigger" : "the touch"}`);
  for (const b of closedBy(q("15m", ev.asia.start, (moment || T) + HOUR), 15 * MIN, moment || T)) console.log(row(b));
  console.log(`\n--- the 5m candles from London's open, closed before ${moment ? "the trigger" : "the touch"}`);
  for (const b of closedBy(q("5m", ev.london.start, (moment || T) + HOUR), 5 * MIN, moment || T)) console.log(row(b));
  console.log(`\n--- the 1m candles from the touch to ${moment ? "the trigger" : "15 minutes after"}`);
  for (const b of q("1m", T, moment || T + 15 * MIN)) console.log(row(b));
  if (moment) {
    // parts 1 to 5 of the reading are at the touch, so the 15m and 5m swing are printed at the touch too (rules.md 19:51)
    const st0 = ES.entryState(coin, T, null);
    console.log(`\n--- the 15m and 5m swing at the touch (parts 1 to 5 are read at the touch, the levels below at the trigger)`);
    for (const tf of ["15m", "5m"]) { const f = st0[tf]; if (f) console.log(`${tf}: swing ${f.swing.bias} (${f.swing.last.map((x) => `${x.label} ${x.price}`).join(", ")}) | internal ${f.internal.state}${f.internal.lastBreak ? ` last ${f.internal.lastBreak.kind} ${f.internal.lastBreak.dir} line ${f.internal.lastBreak.level} at ${hm(f.internal.lastBreak.at)}` : ""}`); }
  }
  console.log(`\n--- the chart's levels at ${moment ? "the trigger" : "the touch"} (prices only, the engine's ports)`);
  const st = ES.entryState(coin, moment || T, null); // a day without a trigger: at the touch minute, like cases.js (rules.md 20:21)
  for (const tf of ["1w", "1d", "4h", "1h", "15m", "5m"]) {
    const f = st[tf]; if (!f) continue;
    const bits = [`swing ${f.swing.bias} (${f.swing.last.map((s) => `${s.label} ${s.price}`).join(", ")})`, `internal ${f.internal.state}${f.internal.lastBreak ? ` last ${f.internal.lastBreak.kind} ${f.internal.lastBreak.dir} line ${f.internal.lastBreak.level} at ${hm(f.internal.lastBreak.at)}` : ""}`, `EMA ${f.ema.state} fast ${f.ema.fast} slow ${f.ema.slow}`, `RSI ${f.rsi.value}${f.rsi.divergence ? ` ${f.rsi.divergence.kind} div` : ""}`];
    const g = (z) => (z ? `${z.dir} ${z.lo} to ${z.hi}${z.touched ? " touched" : ""}` : "none");
    bits.push(`FVG inside ${g(f.fvg.inside)}, above ${g(f.fvg.above)}, below ${g(f.fvg.below)}`);
    const l = (x) => (x ? `${x.side} ${x.price}` : "none");
    bits.push(`liquidity above ${l(f.liquidity.above)}, below ${l(f.liquidity.below)}${f.liquidity.swept.length ? `, swept ${f.liquidity.swept.map((s) => `${s.side} ${s.price} at ${hm(s.sweptAt)}`).join(", ")}` : ""}`);
    const z = (c) => (c ? `${c.bottom} to ${c.top}` : "none");
    bits.push(`S/R inside ${z(f.sr.inside)}, above ${z(f.sr.above)}, below ${z(f.sr.below)}`);
    bits.push(`volume last x${f.volume.lastVsAverage}${f.volume.legs ? `, leg ${f.volume.legs.last} x${f.volume.legs.ratio}` : ""}`);
    console.log(`${tf}: ` + bits.join(" | "));
  }
  const L = (x) => x || { price: null, taken: null }, n0 = ev.at.near, near = { pdHigh: L(n0.pdHigh), pdLow: L(n0.pdLow), p4hHigh: L(n0.p4hHigh), p4hLow: L(n0.p4hLow), pwHigh: L(n0.pwHigh), pwLow: L(n0.pwLow) };
  console.log(`day levels: PDH ${near.pdHigh.price}${near.pdHigh.taken ? " taken" : ""}, PDL ${near.pdLow.price}${near.pdLow.taken ? " taken" : ""}, P4HH ${near.p4hHigh.price}${near.p4hHigh.taken ? " taken" : ""}, P4HL ${near.p4hLow.price}${near.p4hLow.taken ? " taken" : ""}, PWH ${near.pwHigh.price}${near.pwHigh.taken ? " taken" : ""}, PWL ${near.pwLow.price}${near.pwLow.taken ? " taken" : ""}; London open ${(q("1m", ev.london.start, T)[0] || {}).o}; other coins at the same side by the touch ${ev.at.wide ? ev.at.wide.sameSideByNow : "?"}; BTC swing d ${ev.at.ref.swing.d} 4h ${ev.at.ref.swing.h4} 1h ${ev.at.ref.swing.h1}, SMT ${ev.at.ref.smt}`);
  console.log(`\n--- AFTER (read last, write under heading 8 only): the 1m path from ${hm(moment || T)} for 24 hours, every 15th minute and every new extreme`);
  // every new extreme until London closes, then every new extreme and one line an hour (the reader needs the shape, not every minute)
  const after = q("1m", moment || T + MIN, (moment || T) + DAY);
  let hi = -Infinity, lo = Infinity, lastHour = -1;
  after.forEach((b) => { const newHi = b.h > hi, newLo = b.l < lo, hour = Math.floor(b.t / HOUR); hi = Math.max(hi, b.h); lo = Math.min(lo, b.l); if (newHi || newLo || (b.t >= ev.london.end && hour !== lastHour)) { lastHour = hour; console.log(`${row(b)}${newHi ? "  new high" : ""}${newLo ? "  new low" : ""}`); } });
  db.close();
}

main();
