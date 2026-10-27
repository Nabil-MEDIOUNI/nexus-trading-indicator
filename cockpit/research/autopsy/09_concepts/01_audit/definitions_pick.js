// Item s0.11 (00_program.md version 36, section 0.2): the moments of the definitions audit, and the counts that check a definition's
// code where a picture cannot. For each of the 35 definitions of the retired review page it picks three moments of the learning
// years (2022-04-25 to 2026-04-25) from the events table (02_common/events.js) and the touch outcomes (02_common/touches.js),
// seeded with 20261026, three distinct coins and days, and writes the moments file 03_reader/shoot.js reads. Nothing is drawn.
//
// Run (from the repo root, detached through run_detached.ps1, it reads all 15 touch tables, about 4 GB in turn):
//   node cockpit/research/autopsy/09_concepts/01_audit/definitions_pick.js
// Writes in %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/definitions/:
//   moments.json   the moments for shoot.js ({ id, coin, at, tfs })
//   picks.json     per definition the three moments with their facts (the level, the touch, the deciding close, the signal, the
//                  fill, the stop and the target as prices, the result), times in UTC
//   stats.json     the counts: exact touches of the box levels (the ledger counts them, the chart's line runs on), the 5m and
//                  15m stop pivots (P3, P4) against the swing points the chart draws, the trades of N8 and G6 per side
// The Kraken history is opened read only.
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("../02_common/events.js");
const TO = require("../02_common/touches.js");
const M = require("../../../../engine/market.js");

const SEED = 20261026, MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, DAY = 86400000;
const OUT = path.join(E.OUT_ROOT, "audit", "definitions");
const LEARN = path.join(E.OUT_ROOT, "learning");
const EPOCH = TO.EPOCH;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = rng(SEED);
const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const iso = (ms) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");
const ms = (tmin) => EPOCH + tmin * MIN;

// ---- the events of every coin: the touches (with their index, the row of the touch table), the 1H internal CHoCH, the London
// closes and the 15m FVGs born
function readEvents(coin) {
  const text = fs.readFileSync(path.join(LEARN, `events-${coin}.jsonl`), "utf8");
  const touches = [], choch = [], london = [], fvg = [];
  let a = 0;
  while (a < text.length) {
    let z = text.indexOf("\n", a);
    if (z < 0) z = text.length;
    if (text.startsWith('{"kind":"touch"', a)) { const e = JSON.parse(text.slice(a, z)); e.i = touches.length; touches.push(e); }
    else if (text.startsWith('{"kind":"choch","tf":"1h","structure":"internal"', a)) choch.push(JSON.parse(text.slice(a, z)));
    else if (text.startsWith('{"kind":"window","event":"close","w":3,', a)) london.push(JSON.parse(text.slice(a, z)));
    else if (text.startsWith('{"kind":"fvg","event":"born","tf":"15m"', a)) fvg.push(JSON.parse(text.slice(a, z)));
    a = z + 1;
  }
  return { touches, choch, london, fvg };
}

// ---- the definitions: where a moment comes from, the timeframes it is shot on
const T = "touch", TAB = "table";
const DEFS = [
  { id: "L1", src: T, tfs: ["15m"], ok: (e) => e.levelKind === "kz" },
  { id: "L2", src: T, tfs: ["15m"], ok: (e) => e.name === "PDH" || e.name === "PDL" },
  { id: "L3", src: T, tfs: ["15m"], ok: (e) => e.name === "P4HH" || e.name === "P4HL" },
  { id: "L4", src: T, tfs: ["1d"], ok: (e) => e.name === "PWH" || e.name === "PWL" },
  { id: "T1", src: T, tfs: ["15m"], sub: [
    { tag: "before", ok: (e) => e.name.startsWith("Asia") && e.w === 2 && e.rel === "before" },
    { tag: "within", ok: (e) => e.name.startsWith("Asia") && e.w === 3 && e.rel === "within" },
    { tag: "after", ok: (e) => e.name.startsWith("London") && e.rel === "after" }] },
  { id: "O1", src: TAB, tfs: ["5m"], sub: [{ tag: "continuation", outcome: 1 }, { tag: "reversal", outcome: 2 }, { tag: "whipsaw", outcome: 3 }] },
  ...["N1", "N2", "N3", "N4", "N5", "N6", "N7", "N8"].map((en) => ({ id: en, src: TAB, tfs: en === "N2" || en === "N3" ? ["15m"] : ["5m"], en, st: "P1", target: "G1" })),
  ...["P1", "P2", "P3", "P4", "P5", "P6"].map((st) => ({ id: st, src: TAB, tfs: st === "P4" ? ["15m"] : st === "P5" ? ["1h"] : ["5m"], en: "N1", st, target: "G1", sides: st === "P6" ? ["cont"] : null })),
  ...[["G1", "G1"], ["G2", "G2_2"], ["G3", "G3"], ["G4", "G4"], ["G5", "G5"], ["G6", "G6a"]].map(([id, target]) => ({ id, src: TAB, tfs: id === "G3" || id === "G4" || id === "G5" ? ["15m"] : ["5m"], en: "N1", st: "P1", target })),
  { id: "S1", src: T, tfs: ["4h", "1h"], ok: () => true },
  { id: "S2", src: T, tfs: ["15m"], ok: () => true },
  { id: "S3", src: T, tfs: ["15m"], ok: () => true },
  { id: "S4", src: T, tfs: ["15m"], ok: () => true },
  { id: "S5", src: TAB, tfs: ["5m"], en: "N1", st: "P1", target: "G1" },
  { id: "S6", src: TAB, tfs: ["5m"], en: "N1", st: "P1", target: "G1" },
  { id: "K1", src: "london", tfs: ["15m"] },
  { id: "H1", src: "choch", tfs: ["1h", "4h"] },
  { id: "X1", src: "fvg", tfs: ["15m"] },
];
const LIMIT = new Set(["N4", "N5", "N6", "N8"]);

// a table play of a row: the facts of one side, entry, stop and target, or null when it makes no trade
function playFacts(tab, r, side, en, st, target) {
  const b = tab.block(r, side, en, st, 0), res = TO.playOf(tab, r, side, en, st, 0, target, b);
  if (res.why) return null;
  const L = tab.get(r, "levelPrice"), tick = tab.get(r, "tick"), P = (x) => (Number.isNaN(x) ? null : +(L + x * tick).toPrecision(8));
  const dir = tab.get(r, "side") * (side === "cont" ? 1 : -1), risk = dir * (b.fillT - b.stopT);
  const tgtT = typeof TO.targetOf(tab, r, side, en, target) === "number" ? b.fillT + dir * TO.targetOf(tab, r, side, en, target) * risk : TO.targetOf(tab, r, side, en, target).T;
  return { side, dir: dir === 1 ? "long" : "short", entry: en, stop: st, target, sig: iso(ms(tab.get(r, `sig_${side}_${en}`))), sigMs: ms(tab.get(r, `sig_${side}_${en}`)),
    limit: P(tab.get(r, `limT_${side}_${en}`)), fill: iso(ms(b.fill)), fillMs: ms(b.fill), fillPrice: P(b.fillT), stopPrice: P(b.stopT), targetPrice: P(tgtT), won: res.won, R: +res.R.toFixed(2) };
}
const rowFacts = (tab, r, e) => ({ level: e.name, levelPrice: e.price, high: e.side === 1, rel: e.rel, window: e.key, touch: iso(e.tTouch), close5: e.close5 ? { t: iso(e.close5.t), price: e.close5.price } : null, beyond5: e.beyond5,
  close15: e.close15 ? { t: iso(e.close15.t), price: e.close15.price } : null, outcome: ["neither", "continuation", "reversal", "whipsaw"][tab.get(r, "outcome")] });

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const t0 = Date.now(), ev = {};
  for (const c of E.COINS) ev[c] = readEvents(c);
  console.log(`events read in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

  // ---- every coin's order per definition (and per sub case) drawn first, in the order of the definitions
  const plan = [];
  for (const d of DEFS) for (const s of d.sub || [null]) plan.push({ d, s, order: shuffle(E.COINS) });

  // ---- the table candidates per coin, one table in memory at a time, and the counts of N8 and G6 per side
  const cand = new Map(), sideCounts = { N8: { cont: 0, rev: 0 }, G6a: { cont: 0, rev: 0 }, G6b: { cont: 0, rev: 0 }, N1P1: { cont: 0, rev: 0 } };
  const key = (p, coin) => `${p.d.id}|${p.s ? p.s.tag : ""}|${coin}`;
  for (const coin of E.COINS) {
    const tab = TO.readTable("learning", coin);
    for (const p of plan) {
      if (p.d.src !== TAB) continue;
      const list = [];
      for (let r = 0; r < tab.n; r++) {
        if (p.s) {
          if (tab.get(r, "outcome") !== p.s.outcome) continue;
          const first = tab.get(r, "firstSide") === 1 ? "cont" : "rev", other = first === "cont" ? "rev" : "cont";
          if (tab.get(r, `${first}_N1_P1_f0_why`) === 0 && (p.s.outcome !== 3 || !Number.isNaN(tab.get(r, `sig_${other}_N1`)))) list.push([r, null]);
          continue;
        }
        for (const side of p.d.sides || ["cont", "rev"]) if (tab.get(r, `${side}_${p.d.en}_${p.d.st}_f0_why`) === 0 && !TO.playOf(tab, r, side, p.d.en, p.d.st, 0, p.d.target).why) list.push([r, side]);
      }
      cand.set(key(p, coin), list);
    }
    for (let r = 0; r < tab.n; r++) for (const side of ["cont", "rev"]) {
      if (tab.get(r, `${side}_N8_P1_f0_why`) === 0) sideCounts.N8[side]++;
      if (tab.get(r, `${side}_N1_P1_f0_why`) === 0) { sideCounts.N1P1[side]++; for (const g of ["G6a", "G6b"]) if (!TO.playOf(tab, r, side, "N1", "P1", 0, g).why) sideCounts[g][side]++; }
    }
    console.log(`${coin} table read, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }

  // ---- the picks: per definition three coins in its drawn order with a candidate, distinct days
  const picks = {}, wantTab = new Map();
  const groups = new Map();
  for (const p of plan) { if (!groups.has(p.d.id)) groups.set(p.d.id, []); groups.get(p.d.id).push(p); }
  for (const [id, ps] of groups) {
    const usedCoins = new Set(), usedDays = new Set(), out = [];
    const need = ps.length === 1 ? 3 : 1;
    for (const p of ps) {
      let got = 0;
      for (const coin of p.order) {
        if (got >= need) break;
        if (usedCoins.has(coin)) continue;
        let pool;
        if (p.d.src === T) pool = ev[coin].touches.filter((e) => (p.s ? p.s.ok(e) : p.d.ok(e)) && e.close5 && (e.rel !== "before" || e.kzClose5));
        else if (p.d.src === TAB) pool = cand.get(key(p, coin)) || [];
        else pool = ev[coin][p.d.src];
        if (!pool.length) continue;
        for (let tries = 0; tries < 60; tries++) {
          const x = pool[Math.floor(R() * pool.length)];
          const e = p.d.src === TAB ? ev[coin].touches[x[0]] : x;
          const day = p.d.src === TAB || p.d.src === T ? e.day : iso(e.knownAt).slice(0, 10);
          if (usedDays.has(day)) continue;
          usedDays.add(day); usedCoins.add(coin); got++;
          const m = { def: id, tag: p.s ? p.s.tag : null, coin, day, tfs: p.d.tfs };
          if (p.d.src === T) { Object.assign(m, { level: e.name, levelPrice: e.price, high: e.side === 1, rel: e.rel, window: e.key, touch: iso(e.tTouch), close5: { t: iso(e.close5.t), price: e.close5.price }, beyond5: e.beyond5, close15: e.close15 ? { t: iso(e.close15.t), price: e.close15.price } : null }); m.at = e.rel === "before" && p.s ? e.kzClose5.t : e.close5.t; if (e.rel === "before" && p.s) m.kzClose5 = { t: iso(e.kzClose5.t), price: e.kzClose5.price, beyond: e.kzBeyond5 }; }
          else if (p.d.src === TAB) { m.row = x[0]; m.side = x[1]; m.e = e; if (!wantTab.has(coin)) wantTab.set(coin, []); wantTab.get(coin).push({ m, p }); }
          else if (p.d.src === "choch") Object.assign(m, { at: e.knownAt, choch: { dir: e.dir === 1 ? "up" : "down", level: e.level, candle: iso(e.t), known: iso(e.knownAt) } });
          else if (p.d.src === "london") Object.assign(m, { at: e.knownAt, london: { open: iso(e.open), close: iso(e.close), high: e.high, low: e.low, openPrice: e.openPrice, closePrice: e.closePrice } });
          else Object.assign(m, { at: e.knownAt, fvg: { dir: e.dir === 1 ? "bull" : "bear", lo: e.lo, hi: e.hi, first: iso(e.t), known: iso(e.knownAt) } });
          out.push(m);
          break;
        }
      }
    }
    picks[id] = out;
  }

  // ---- the facts of the table picks, one table in memory at a time
  for (const [coin, list] of wantTab) {
    const tab = TO.readTable("learning", coin);
    for (const { m, p } of list) {
      const r = m.row, e = m.e;
      Object.assign(m, rowFacts(tab, r, e));
      if (p.s) {
        const a = playFacts(tab, r, "cont", "N1", "P1", "G1"), b = playFacts(tab, r, "rev", "N1", "P1", "G1");
        m.plays = [a, b].filter(Boolean);
        const first = tab.get(r, "firstSide") === 1 ? "cont" : "rev", other = first === "cont" ? "rev" : "cont";
        m.at = p.s.outcome === 3 ? ms(tab.get(r, `sig_${other}_N1`)) : ms(tab.get(r, `sig_${first}_N1`));
      } else {
        m.play = playFacts(tab, r, m.side, p.d.en, p.d.st, p.d.target);
        if (p.d.id === "S6" || p.d.target !== "G1") m.g1 = playFacts(tab, r, m.side, p.d.en, p.d.st, "G1");
        m.at = LIMIT.has(p.d.en) ? m.play.fillMs + MIN : m.play.sigMs;
        if (p.d.st === "P6" || p.d.en === "N5") { const t5 = e.tTouch - (e.tTouch % M5); m.touchCandle5 = iso(t5); }
        if (p.d.id === "N8" || p.d.id === "G6") { const r5 = tab.get(r, "row5"); m.row5 = r5; }
      }
      delete m.e;
    }
  }

  // ---- the moments for shoot.js
  const moments = [];
  for (const id of Object.keys(picks)) for (const m of picks[id]) {
    m.atIso = iso(m.at);
    m.id = `${id}-${m.tag ? m.tag + "-" : ""}${m.coin}-${m.atIso.replace(/[-: ]/g, "").slice(0, 12)}`.toLowerCase();
    moments.push({ id: m.id, coin: m.coin, at: m.at, tfs: m.tfs });
  }
  fs.writeFileSync(path.join(OUT, "moments.json"), JSON.stringify(moments, null, 1));
  fs.writeFileSync(path.join(OUT, "picks.json"), JSON.stringify({ seed: SEED, built: new Date().toISOString(), picks }, null, 1));

  // ---- the counts a picture cannot give
  const stats = { seed: SEED, sideCounts, exactTouch: {}, pivots: {} };
  const { DatabaseSync } = require("node:sqlite");
  const F = require("../../../../tools/find-setups.js");
  const db = new DatabaseSync(F.HISTORY, { readOnly: true });
  try {
    const q = db.prepare("SELECT h, l FROM m1 WHERE pair=? AND t=?");
    const from = Date.parse("2022-04-25T00:00:00Z"), to = Date.parse("2026-04-25T00:00:00Z");
    for (const coin of ["BTC", "ETH", "SOL"]) {
      // a box level the ledger takes with a wick exactly at its price, while the chart's line runs on until a trade through
      let n = 0, exact = 0;
      for (const e of ev[coin].touches) {
        if (e.levelKind !== "kz") continue;
        const row = q.get(coin, e.tTouch);
        if (!row) continue;
        n++;
        if ((e.side === 1 ? row.h : row.l) === e.price) exact++;
      }
      stats.exactTouch[coin] = { boxTouches: n, exactAtThePrice: exact, pct: +((100 * exact) / n).toFixed(2) };
      // P3 and P4: the stop's pivot (10 candles each side) against the last swing point the chart draws on that timeframe
      // (market.js swingStructureSeries, length 10, the dashed structure of a 5m or 15m chart)
      stats.pivots[coin] = {};
      for (const [tf, msTf] of [["5m", M5], ["15m", M15]]) {
        const bars = F.load(db, coin, tf, from - 20 * DAY, to);
        const pv = TO.pivotsOf(bars, 10), sw = M.swingStructureSeries(bars, 10), labels = sw.labels.slice().sort((a, b) => a.confirmedAt - b.confirmedAt);
        let k = 0, lastHi = NaN, lastLo = NaN, nH = 0, sH = 0, nL = 0, sL = 0;
        for (let j = 0; j < bars.length; j++) {
          while (k < labels.length && labels[k].confirmedAt <= j) { const l = labels[k++]; if (/^(HH|LH|High)$/.test(l.text)) lastHi = l.price; else lastLo = l.price; }
          if (bars[j].time < from) continue;
          if (!Number.isNaN(pv.lastHigh[j]) && !Number.isNaN(lastHi)) { nH++; if (pv.lastHigh[j] === lastHi) sH++; }
          if (!Number.isNaN(pv.lastLow[j]) && !Number.isNaN(lastLo)) { nL++; if (pv.lastLow[j] === lastLo) sL++; }
        }
        stats.pivots[coin][tf] = { candles: nH, sameHigh: +((100 * sH) / nH).toFixed(1), sameLow: +((100 * sL) / nL).toFixed(1), tfMs: msTf };
      }
    }
  } finally { db.close(); }
  fs.writeFileSync(path.join(OUT, "stats.json"), JSON.stringify(stats, null, 1));
  console.log(`${moments.length} moments, ${moments.reduce((s, m) => s + m.tfs.length, 0)} pictures, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

if (require.main === module) main();
module.exports = { rng, DEFS };
