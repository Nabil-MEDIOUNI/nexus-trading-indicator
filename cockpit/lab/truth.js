// What the script says of a chart, held against what Nexus draws on it at that very moment (the trader, 24 Dec 2026: "was a bos in 15min not
// a choch ... nexus provides you everything you need, we need accuracy in reading chart and indicators"). For each turn of his way (lab/his-way.js)
// the chart is built anew from the candles closed by then alone, with the chart's own functions (engine/nexus-overlay.js), and asked:
//   name     the CHoCH or BOS the script says, its level and its first candle, or that Nexus wrote nothing there
//   bias     the weekly, daily and 4H side, as the Nexus table's internal arrow
//   level    yesterday's low or high it says was taken, as the PDL or PDH of the day of the turn's low
//   zone     the edges of the place and of the zone in the way are wicks of real candles of their timeframe
//   drawn    the place and the zone in the way are ones the chart's own zone code finds, at the turn or at its low (24 Dec 2026: a third of
//            the zones the script traded were never drawn)
//   change   an order only after a CHoCH, never after a BOS
//   order    the entry between stop and target, 1R or more, the line on the wick of a real candle
//   missed   a CHoCH the chart shows on the 15m or the 4H that the script never named
//   again    the same turn when nothing after it is known
//   check({ bars, from }) -> { turns, wrong: [{ t, what, said, chart }] }
//   node truth.js COIN < ["2020-01-06", ...]      the Study weeks asked, the history read only
"use strict";
const O = require("../engine/nexus-overlay.js"), M = require("../engine/map-events.js"), Z = require("../engine/supply-demand.js"), W = require("./his-way.js"), { TF } = require("./reader.js");
const MIN = 60000, DAY = TF["1d"], near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));

function check({ bars, from, use, spoil }) {
  use = { all: true, ...use };
  const turns = W.turns({ bars, from, use }), wrong = [], cut = (tf, t, keep = 1200) => (bars[tf] || []).filter((b) => b.time + TF[tf] <= t).slice(-keep);
  // the chart of one timeframe at a moment, as the page asks for it
  const drawn = (tf, t) => { const c = cut(tf, t, 600); return { last: c.at(-1), ...O.overlay({ candles: c, tfMin: TF[tf] / MIN, h1: cut("1h", t, 300), h4: cut("4h", t, 60), d: cut("1d", t, 60), w: cut("1w", t, 10) }) }; };
  if (spoil) turns.forEach(spoil);
  for (const e of turns) {
    const say = (what, said, chart) => wrong.push({ t: e.t, what, said, chart }), at = e.turnAt;
    // the name
    const { last, breaks } = drawn(e.tf, at), shown = breaks.filter((b) => b.t2 === last.time && b.dir === e.dir).at(-1);
    const chart = shown ? `${shown.isChoch ? "choch" : "bos"} ${shown.y} ${shown.t1}` : "nothing", said = e.nexus ? `${e.nexus.kind} ${e.nexus.level} ${e.nexus.from}` : "nothing";
    if (said !== chart) say("name", said, chart);
    // the bias, when it was read
    for (const tf of ["1w", "1d", "4h"]) {
      const b = cut(tf, e.readAt), m = b.length > 3 ? M.mapAt(M.events(b, tf, ["swing", "internal"]), M.series(b, tf), Infinity) : null;
      if (tf !== "1w" && m && (m.internal || 0) !== (e.bias[tf] || 0)) say(`bias ${tf}`, e.bias[tf], m.internal);
    }
    // yesterday's level: Nexus draws it from the last whole day before the candle of the low
    if (e.taken.includes("day")) {
      const lv = drawn("15m", e.lowAt + TF["15m"]).levels.find((l) => l.text === (e.dir === 1 ? "PDL" : "PDH"));
      if (!lv || !(e.dir * e.low < e.dir * lv.y)) say("level", e.low, lv && lv.y);
    }
    // the zones
    for (const [what, z] of [["place", e.place], ["in the way", e.against]]) {
      if (!z) continue;
      const b = bars[z.tf], wick = (p) => b.some((x) => near(x.high, p) || near(x.low, p));
      if (!(z.lo < z.hi)) say(what, z.lo, z.hi);
      if (z.what !== "gap") {
        const dir = what === "place" ? e.dir : -e.dir, edge = dir === 1 ? z.hi : z.lo;
        const found = [e.readAt, e.lowAt].some((t) => Z.open(cut(z.tf, t), dir * Infinity).some((x) => x.dir === dir && near(dir === 1 ? x.hi : x.lo, edge)));
        if (!found) say("drawn", `${what} ${z.tf} ${z.lo} ${z.hi}`, "no such zone");
      }
      if (what === "place" ? !wick(e.dir === 1 ? z.hi : z.lo) : !wick(e.dir === 1 ? z.lo : z.hi)) say(what, `${z.lo} ${z.hi}`, "no candle's wick");
    }
    if (!bars[e.tf].some((b) => near(e.dir === 1 ? b.high : b.low, e.line))) say("line", e.line, "no candle's wick");
    if (e.order && !(e.nexus && e.nexus.kind === "choch")) say("change", "order", said);
    if (e.order) { const { entry, stop, target, r } = e.order; if (!(e.dir * (entry - stop) > 0 && e.dir * (target - entry) > 0 && r >= 1 && near(r, (target - entry) / (entry - stop)))) say("order", JSON.stringify(e.order), "not a trade of 1R or more"); }
  }
  if (!spoil) for (const tf of ["15m", "4h"]) for (const n of M.events(bars[tf], tf, ["internal"])) {
    if (n.kind !== "choch" || n.knownAt <= from + TF["15m"] || !bars["15m"].some((c) => c.time + TF["15m"] === n.knownAt)) continue;
    if (!turns.some((e) => e.tf === tf && e.turnAt === n.knownAt && e.dir === n.dir)) wrong.push({ t: n.knownAt, what: "missed", said: "nothing", chart: `${tf} choch ${n.dir} ${n.level}` });
  }
  // a turn is the same when nothing after it is known: the last few, for it reads everything anew
  for (const e of spoil ? [] : turns.slice(-3)) {
    const b = Object.fromEntries(Object.keys(bars).map((tf) => [tf, cut(tf, e.t, Infinity)])), twin = W.turns({ bars: b, from, use }).find((x) => x.t === e.t && x.dir === e.dir && x.turnAt === e.turnAt && x.tf === e.tf);
    if (JSON.stringify(twin) !== JSON.stringify(e)) wrong.push({ t: e.t, what: "again", said: JSON.stringify(e), chart: JSON.stringify(twin) });
  }
  return { turns: turns.length, named: turns.filter((e) => e.nexus).length, orders: turns.filter((e) => e.order).length, apart: turns.filter((e) => e.nexus && !near(e.nexus.level, e.line)).length, wrong };
}
module.exports = { check };

if (require.main === module) {
  const T = require("../tools/history-candles.js"), { DatabaseSync } = require("node:sqlite"), coin = process.argv[2];
  let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => {
    const db = new DatabaseSync(T.HISTORY, { readOnly: true });
    for (const week of JSON.parse(s)) {
      const from = Date.parse(week), to = from + 7 * DAY, bars = {};
      for (const [tf, ms] of Object.entries(TF)) bars[tf] = T.load(db, coin, tf, from - 1000 * ms, to).filter((c) => c.time + ms <= to);
      if (bars["1d"].length < 100 || bars["15m"].length < 1200) continue;
      process.stdout.write(JSON.stringify({ coin, week, ...check({ bars, from }) }) + "\n");
    }
  });
}
