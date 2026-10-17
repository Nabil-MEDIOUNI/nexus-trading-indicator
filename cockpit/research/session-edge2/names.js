// The second round's setup names in plain words (D139): one place, read by the Found builder (found.js) and the live detector
// (tools/detect-live.js), so a live row carries the same name as its backtest rows.
"use strict";
const SHORT = { London: "London", NYAM: "NY AM", NYPM: "NY PM", Out1: "After London", Out2: "NY midday", Out3: "After NY PM" };
const RS = { Asia: "Asia", London: "London", NYAM: "NY AM", NYPM: "NY PM" };
const FS = { zone: "in a zone", zoneHTF: "in a 1H or 4H zone", zoneFvg: "in an FVG", zoneOb: "in demand or supply", zoneSr: "in S/R", premium: "premium or discount", trendWith: "with Daily and 4H", trendAgainst: "against Daily and 4H", h1With: "with 1H", m15With: "with 15m", volTake: "high volume take", volConf: "high volume confirmation", volLeg: "more volume off", shallow: "shallow sweep", quick: "quick", disp: "5m FVG off the sweep", choch: "CHoCH", weekend: "weekends", "!weekend": "weekdays", takesPD: "took PD level", takesP4: "took 4H level", takesEq: "took equal levels", topDown: "with W D 4H", topDownAgainst: "against W D 4H", d1IntWith: "with D internal", h4IntWith: "with 4H internal", rejected: "closed back", "!rejected": "not closed back", lateTake: "late take", "!lateTake": "early take", firstHalf: "first half", htfLevel: "HTF level", liqLevel: "Liq level", tightRef: "tight range", clearPath: "clear path", "!clearPath": "level in the way", refReversed: "prior reversed", refContinued: "prior continued", refNothing: "prior quiet" };
const SS = { sweep: "stop past sweep", zone: "stop past zone", swing: "stop past 15m swing" };
// c: an accepted setup { pair, before, first, kind, filters, key }
function nameOf(c) {
  const [w, ref] = c.pair.split("|"), r = RS[ref], side = c.first === 1 ? "high" : "low";
  const before = c.before === "any" ? "" : c.before === "neither" ? ", untouched before" : c.before === "both" ? ", both taken before" : `, ${c.before} taken before`;
  const [conf, , stop, target] = c.key.split("|");
  const ss = c.kind === "cont" ? SS[stop].replace("sweep", "pullback") : SS[stop];
  return `${SHORT[w]}: ${r} ${side} ${c.kind === "rev" ? "reversal" : "break"}${before}, ${c.filters.map((f) => (c.kind === "cont" && f === "shallow" ? "shallow take" : FS[f] || f)).join(", ")}, ${conf === "c5" ? "5m" : "15m"} entry, ${ss}, ${target === "level" ? "next level" : target.slice(1) + "R"}`;
}
module.exports = { nameOf, SHORT, RS, FS, SS };
