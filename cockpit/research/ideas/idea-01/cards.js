// The trade cards of idea 1's phase 3 (docs/ideas/idea-01/prompt.md section 8, the trader's words of 2026-11-08): every trade the
// trader drew and locked on the Reviews page, read in depth at its entry. Where the stop sits against the sweep's leg and
// the levels beyond it, what the target is (which level or swing point it sits on), the Nexus structure on every
// timeframe, and what the price did after. The trader's trades teach the categories of stops and targets.
//
// Run: node cockpit/research/ideas/idea-01/cards.js [b0 <from day> <to day>]
//   b0: the cards of the 5m trigger's trades (play3-B0, the read year) in the window, each marked drawn or not drawn.
//   Reads cockpit/data/lab/trades.json (read only), writes docs/ideas/idea-01/cards-locked.md and
//   <data home>/idea-01/cards-locked.json.
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");
const ES = require("../../../tools/entry-state.js");

const MIN = 60000, M15 = 15 * MIN, DAY = 86400000;
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].t < t) lo = m + 1; else hi = m; } return lo; };
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
function atr(b15, upto, n = 14) {
  const k = at(b15, upto - M15 + 1); if (k < n + 1) return null;
  let s = 0; for (let i = k - n; i < k; i++) s += Math.max(b15[i].h - b15[i].l, Math.abs(b15[i].h - b15[i - 1].c), Math.abs(b15[i].l - b15[i - 1].c));
  return s / n;
}

// every level the engine shows at the entry, with its kind: the map of the case and the swing points of each timeframe
function levelsAt(state, c) {
  const out = [];
  for (const l of (c && c.map && c.map.levels) || []) out.push({ kind: l.kind, price: l.price, alive: l.alive });
  for (const tf of ["5m", "15m", "1h", "4h"]) { const f = state[tf]; if (f) for (const s of f.swing.last) out.push({ kind: `${tf} swing ${s.label}`, price: s.price, alive: true }); }
  return out;
}

function main() {
  const store = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/lab/trades.json"), "utf8"));
  const locked = (Array.isArray(store) ? store : Object.values(store.trades || store)).filter((t) => t.locked && !t.deletedAt).sort((a, b) => a.entryTime - b.entryTime);
  const [mode, fromDay, toDay] = process.argv.slice(2);
  const drawn = new Set(locked.map((t) => `${t.coin}|${C.berlinDay(t.entryTime)}`));
  const all = mode !== "b0" ? locked : fs.readFileSync(path.join(C.dataRoot("sealed"), "play3-B0.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
    .filter((x) => x.day >= fromDay && x.day <= toDay && (x.exit === "target" || x.exit === "stop"))
    .map((x) => ({ coin: x.coin, side: x.side, entryTime: x.fillAt, entry: x.entry, stop: x.stop, target: x.target, result: { exit: x.exit, R: x.R, at: x.exitAt, mins: Math.round((x.exitAt - x.fillAt) / MIN) }, drawn: drawn.has(`${x.coin}|${x.day}`) }));
  const cases = new Map(), paths = new Map();
  const dir = C.dataRoot("sealed");
  for (const coin of C.COINS) { const f = path.join(dir, `cases-${coin}.jsonl`); if (fs.existsSync(f)) for (const l of fs.readFileSync(f, "utf8").split("\n")) if (l.trim()) { const x = JSON.parse(l); cases.set(`${coin}|${x.day}`, x); } }
  for (const l of fs.readFileSync(path.join(dir, "paths.jsonl"), "utf8").split("\n")) if (l.trim()) { const p = JSON.parse(l); paths.set(`${p.coin}|${p.day}|${p.path}`, p); }
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const cards = [];
  try {
    for (const t of all) {
      const day = C.berlinDay(t.entryTime), c = cases.get(`${t.coin}|${day}`), p5 = paths.get(`${t.coin}|${day}|5m`), p15 = paths.get(`${t.coin}|${day}|15m`);
      const R = Math.abs(t.entry - t.stop), side = t.side;
      const m1 = db.prepare("SELECT t,h,l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(t.coin, t.entryTime - DAY, t.entryTime + 2 * DAY);
      const b15 = db.prepare("SELECT t,h,l,c FROM agg WHERE pair=? AND tf='15m' AND t>=? AND t<? ORDER BY t").all(t.coin, t.entryTime - 5 * DAY, t.entryTime + DAY);
      const a = atr(b15, t.entryTime);
      const state = ES.entryState(t.coin, t.entryTime, t.entry, undefined);
      const lv = levelsAt(state, c);
      const extreme = p5 ? p5.extreme : c ? c.map.stop : null;
      // the stop: how far beyond the sweep extreme, and the levels between the extreme and the stop or just past it
      const beyond = extreme != null ? side * (extreme - t.stop) / R : null;
      const between = extreme != null ? lv.filter((l) => side * (extreme - l.price) > 0 && side * (l.price - t.stop) > 0).map((l) => l.kind) : [];
      const pastStop = lv.filter((l) => side * (t.stop - l.price) > 0).sort((x, y) => side * (y.price - x.price))[0];
      // the target: the level it sits on (within 0.1R), else the nearest one
      const tR = side * (t.target - t.entry) / R;
      const near = lv.map((l) => ({ ...l, off: Math.abs(l.price - t.target) / R })).sort((x, y) => x.off - y.off)[0];
      const ahead = lv.filter((l) => side * (l.price - t.entry) > 0 && side * (t.target - l.price) > 0.05 * R).map((l) => `${l.kind} at ${r2(side * (l.price - t.entry) / R)}R`);
      // what the price did after the entry, to the exit
      let mae = 0, mfe = 0, exitAt = t.result && t.result.at ? t.result.at : t.entryTime + DAY;
      for (let i = at(m1, t.entryTime); i < m1.length && m1[i].t <= exitAt; i++) { const b = m1[i]; mae = Math.max(mae, side * (t.entry - (side === 1 ? b.l : b.h)) / R); mfe = Math.max(mfe, side * ((side === 1 ? b.h : b.l) - t.entry) / R); }
      const st = (tf) => (state[tf] ? `${state[tf].swing.bias}/${state[tf].internal.state}` : "");
      cards.push({
        drawn: t.drawn, coin: t.coin, day, entryClock: C.berlinClock(t.entryTime), side: side === 1 ? "long" : "short", result: t.result ? t.result.exit : null, R: t.result ? t.result.R : null, mins: t.result ? t.result.mins : null,
        touch: c ? `Asia ${c.side} at ${C.berlinClock(c.touchAt)}` : "no event", path: c ? c.london.path_to_touch : null, coinsSameSide: c ? c.london.same_side_by_now : null,
        trig5: p5 ? `${C.berlinClock(p5.closeAt)} (${p5.minutes} min)` : "none", trig15: p15 ? `${C.berlinClock(p15.closeAt)} (${p15.minutes} min)` : "none",
        lineOffR: p5 ? r2(Math.abs(t.entry - p5.line) / R) : null, riskAtr: a ? r2(R / a) : null, stopBeyondExtremeR: r2(beyond), stopBeyondExtremeAtr: a && extreme != null ? r2(side * (extreme - t.stop) / a) : null,
        levelsBetweenExtremeAndStop: between, firstLevelPastStop: pastStop ? `${pastStop.kind} ${r2(side * (t.stop - pastStop.price) / R)}R past` : "none",
        targetR: r2(tR), targetOn: near && near.off <= 0.1 ? near.kind : `nearest ${near ? near.kind : "none"} ${near ? r2(near.off) : ""}R away`, levelsBeforeTarget: ahead,
        nexus: `1H ${st("1h")}, 15m ${st("15m")}, 5m ${st("5m")}, 4H ${st("4h")}`, mae: r2(mae), mfe: r2(mfe),
      });
    }
  } finally { db.close(); }
  const name = mode === "b0" ? `cards-b0-${fromDay}-${toDay}` : "cards-locked";
  fs.writeFileSync(C.dataRoot(`${name}.json`), JSON.stringify(cards, null, 1));
  const L = ["# Idea 1: the trader's locked trades, one card each", "", "Written by `node cockpit/research/ideas/idea-01/cards.js` from the trades the trader drew and locked on the Reviews page (read only). R is the trader's own risk. The Nexus structure is swing bias / internal state at the entry. MAE and MFE are the worst and best excursion in R up to the exit.", ""];
  L.push("| Coin | Day | Entry | Side | Result | R | Min | Touch | 5m trigger | 15m trigger | Entry off the 5m line (R) | Risk in 15m ATR | Stop past the extreme (R) | Levels between extreme and stop | First level past the stop | Target R | Target on | Levels before the target | Nexus | MAE | MFE |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const k of cards) L.push(`| ${k.coin} | ${k.day} | ${k.entryClock} | ${k.side} | ${k.result} | ${k.R ?? ""} | ${k.mins ?? ""} | ${k.touch} | ${k.trig5} | ${k.trig15} | ${k.lineOffR ?? ""} | ${k.riskAtr ?? ""} | ${k.stopBeyondExtremeR ?? ""} | ${k.levelsBetweenExtremeAndStop.join(", ")} | ${k.firstLevelPastStop} | ${k.targetR} | ${k.targetOn} | ${k.levelsBeforeTarget.join(", ")} | ${k.nexus} | ${k.mae} | ${k.mfe} |`);
  if (mode !== "b0") fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/cards-locked.md"), L.join("\n") + "\n");
  console.log(`${cards.length} cards`);
  for (const k of cards) console.log(`${k.drawn === undefined ? "" : k.drawn ? "DRAWN " : "undrawn "}${k.coin} ${k.day} ${k.side} ${k.result} ${k.R} | risk ${k.riskAtr} ATR, stop ${k.stopBeyondExtremeR}R past extreme | target ${k.targetR}R on: ${k.targetOn} | before target: ${k.levelsBeforeTarget.slice(0, 2).join("; ")} | ${k.nexus}`);
}

if (require.main === module) main();
