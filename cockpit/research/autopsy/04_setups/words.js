// The autopsy setups' names and facts in plain words (D145): one place for the setup builders (found_c.js, found_l.js), the
// Found import and the live detector, so a live row carries the same name as its backtest rows. A name reads like the trader's
// own: the window, the level or the event, the conditions, the entry, the stop, the target.
"use strict";
const A = require("../../../engine/autopsy-rules.js");

const PAIRS = ["London|Asia", "NYAM|London", "NYAM|Asia", "NYPM|NYAM", "NYPM|London", "Out1|London", "Out1|Asia", "Out2|NYAM", "Out2|London", "Out3|NYPM", "Out3|NYAM", "London|Asia|early", "NYAM|London|early", "NYAM|Asia|early", "NYPM|NYAM|early", "NYPM|London|early", "Out1|London|early", "Out1|Asia|early", "Out2|NYAM|early", "Out2|London|early", "Out3|NYPM|early", "Out3|NYAM|early", "Asia|pNYPM", "Asia|pNYAM", "Asia|pDay", "London|pNYPM", "London|pNYAM", "London|pDay", "NYAM|pDay", "NYPM|pDay", "Asia|pNYPM|early", "Asia|pNYAM|early", "Asia|pDay|early", "London|pNYPM|early", "London|pNYAM|early", "London|pDay|early", "NYAM|pDay|early", "NYPM|pDay|early", "London|pLondon", "NYAM|pNYAM", "NYAM|pNYPM", "NYPM|pNYPM", "NYPM|pNYAM", "Out1|pDay", "Out2|pDay", "Out3|pDay", "London|pLondon|early", "NYAM|pNYAM|early", "NYAM|pNYPM|early", "NYPM|pNYPM|early", "NYPM|pNYAM|early", "Out1|pDay|early", "Out2|pDay|early", "Out3|pDay|early"]; // D173 (19.7b): the early takes appended
const SHORT_KEY = { London: "London", NYAM: "NY AM", NYPM: "NY PM", Out1: "After London", Out2: "NY midday", Out3: "After NY PM", Asia: "Asia", pLondon: "yesterday's London", pNYAM: "yesterday's NY AM", pNYPM: "yesterday's NY PM", pDay: "yesterday" };
const fmt = (v) => (v == null || Number.isNaN(v) ? "none" : Number.isInteger(v) ? String(v) : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
const sideWord = (rule) => { const c = (rule.conds || []).find((x) => x.feature === "side"); return c ? (c.value === 1 ? "buy" : "sell") : "buy or sell"; };
// the grower's words read as the trader speaks (the same table as rank.py's)
function polish(w) {
  return w
    .replace(/^the confirmation is a change of character: no$/, "confirmed by a break of structure")
    .replace(/^the confirmation is a change of character: yes$/, "confirmed by a change of character")
    .replace(/^the event is a change of character: no$/, "a break of structure, not a turn")
    .replace(/^the event is a change of character: yes$/, "a change of character")
    .replace(/^(.*) distance ahead at most ([\d.]+)$/, "$1 within $2 percent ahead")
    .replace(/^(.*) distance ahead more than ([\d.]+)$/, "$1 more than $2 percent ahead")
    .replace(/^(.*) distance behind at most ([\d.]+)$/, "$1 within $2 percent behind")
    .replace(/^(.*) distance behind more than ([\d.]+)$/, "$1 more than $2 percent behind")
    .replace(/^no (.*) distance (ahead|behind)$/, "no $1 $2")
    .replace(/^(.*) size (ahead|behind) (at most|more than) ([\d.]+)$/, "the $1 $2 $3 $4 percent tall")
    .replace(/^(.*) RSI on the trade's side more than (-?[\d.]+)$/, (m, tf, v) => (+v >= 0 ? `${tf} RSI with the trade by more than ${v}` : `${tf} RSI not more than ${Math.abs(+v)} against the trade`))
    .replace(/^(.*) RSI on the trade's side at most (-?[\d.]+)$/, (m, tf, v) => (+v >= 0 ? `${tf} RSI not more than ${v} with the trade` : `${tf} RSI at least ${Math.abs(+v)} against the trade`))
    .replace(/^candles since the (.*) change of character at most ([\d.]+)$/, "the $1 turned within the last $2 candles")
    .replace(/^candles since the (.*) change of character more than ([\d.]+)$/, "the $1 turned more than $2 candles ago")
    .replace(/^nearest level (ahead|behind) in R (at most|more than) ([\d.]+)$/, "the nearest level $1 $2 $3R away")
    .replace(/^levels in the path before 1.5R at most ([\d.]+)$/, "at most $1 levels in the path to 1.5R")
    .replace(/^minutes into the window (at most|more than) ([\d.]+)$/, "$1 $2 minutes into the window")
    .replace(/^minutes from the window's start to the (take|confirmation) (at most|more than) ([\d.]+)$/, "the $1 $2 $3 minutes after the window opened");
}
const condWords = (rule) => (rule.words || []).filter((w) => w !== "buy" && w !== "sell").map(polish);

// base C: "<Window>: 5m structure break, buy, <conditions>, stop past the swing leg, 1.5R"
function nameC(rule, window, stopWords, tg) {
  const w = window == null ? "Any window" : A.SHORT[window];
  return `${w}: 5m structure break, ${sideWord(rule)}, ${condWords(rule).join(", ")}, ${stopWords}, ${tg}`;
}
// base L: "<Window>: <Reference> <high|low> <reversal|break>, <conditions>, <5m|15m> entry, stop past the sweep, 1.5R"
// pairIdx null: a rule of every window; first 0: a rule of both sides (the same words as rank.py's name_setup)
function nameL(rule, pairIdx, first, kind, conf, stopKind, tg) {
  const sc = (rule.conds || []).find((c) => c.feature === "side");
  const side = sc ? (kind === 1 ? -sc.value : sc.value) : first || 0;
  // D173 (19.7b): an early take says so in its family's name, before the level ("London: Asia, taken before London, high ..." would
  // split the family at its comma)
  const pk = pairIdx == null ? null : PAIRS[pairIdx].split("|"), early = pk && pk[2] === "early";
  const head = pairIdx == null ? "Any window: the session" : `${SHORT_KEY[pk[0]]}: ${SHORT_KEY[pk[1]]}${early ? ` (before ${SHORT_KEY[pk[0]]})` : ""}`;
  const lvl = side === 1 ? "high" : side === -1 ? "low" : "high or low", what = kind === 1 ? "reversal" : "break";
  const stop = { sweep: kind === 1 ? "stop past the sweep" : "stop past the pullback", zone: "stop past the zone", swing: "stop past the 15m swing" }[stopKind];
  // D173 (19.7a): a limit entry at the middle of the turn says so (the order stands at that price from the turn's close)
  return `${head} ${lvl} ${what}, ${condWords(rule).join(", ")}, ${conf === 1 ? "5m" : "15m"} ${rule.entry === "mid" ? "limit entry" : "entry"}, ${stop}, ${tg}`;
}
// the conditions as facts with what the row showed
const conditionFacts = (rule, feats) => (rule.conds || []).map((c, i) => { const w = polish(rule.words[i]); const v = feats[c.feature]; return c.op === "==" || c.op === "absent" || c.op === "present" ? w.replace(/^./, (x) => x.toUpperCase()) : `${w.replace(/^./, (x) => x.toUpperCase())} (now ${fmt(v)})`; });

module.exports = { nameC, nameL, conditionFacts, polish, PAIRS, SHORT_KEY, WINDOW: A.WINDOW, fmt };
