// Phase 6 (read only): the replay page's data for one trading day: the 5m candles from the day before to two days after, the
// windows with their New York and Berlin times, and every level of the day (mine_levels.js, the levels compared with the
// independent calculator) with its birth and first touch.
//   node cockpit/research/audit/replay_day.js COIN YYYY-MM-DD [why]   -> research/audit/replay/data/day_<COIN>_<day>.js
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { DatabaseSync } = require("node:sqlite");
const T = require("../../tools/find-setups.js");
const K = require("../../engine/killzone-setups.js");
const DAY = 864e5, OUT = path.join(__dirname, "replay", "data");
const [coin, day, why = ""] = process.argv.slice(2);
const D = Date.parse(day + "T00:00:00Z");
const db = new DatabaseSync(T.HISTORY, { readOnly: true });
const b5 = T.load(db, coin, "5m", D - 1.2 * DAY, D + 1.6 * DAY);
const NAMES = { asia: "Asia", london: "London", nyam: "New York AM", nypm: "New York PM", pday: "yesterday's range", utcday: "previous UTC day", h4: "4H", week: "previous week" };
const raw = JSON.parse(execFileSync("node", [path.join(__dirname, "mine_levels.js"), coin, day, "10"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const end = b5[b5.length - 1].time;
const levels = raw.map((l) => { const [k, side] = l.kind.split("_"); return { kind: k, name: `${NAMES[k]} ${l.owner.length > 10 ? l.owner.slice(11, 16) + " UTC " : ""}${side} (${l.owner.slice(0, 10)})`, price: l.price, high: side === "high", born: l.born_at, touch: l.touched_at, alive: l.touched_at == null || l.touched_at >= end, deadBeforeTake: false }; });
const windows = K.sessionBoxes(b5).filter((x) => x.key !== "NYLunch").map((x) => ({ key: x.key, name: K.NAME[x.key], start: x.start, end: x.end }));
const out = { mode: "day", id: `${coin} ${day}`, coin, why, day: D, levels, zones: [], windows, candles: b5.map((b) => [b.time, b.open, b.high, b.low, b.close]) };
const name = `day_${coin}_${day}`;
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, `${name}.js`), `window.REPLAY_DATA = ${JSON.stringify(out)};\n`);
const idxFile = path.join(OUT, "index.js");
const list = (() => { try { const s = fs.readFileSync(idxFile, "utf8"); return JSON.parse(s.slice(s.indexOf("["), s.lastIndexOf("]") + 1)); } catch (e) { return []; } })();
const item = { name, id: out.id, coin, setup: `day ${day}${why ? ": " + why : ""}`, invalid: null }, k = list.findIndex((q) => q.name === name);
if (k >= 0) list[k] = item; else list.push(item);
fs.writeFileSync(idxFile, `window.REPLAY_INDEX = ${JSON.stringify(list, null, 1)};\n`);
console.log("wrote", name);
