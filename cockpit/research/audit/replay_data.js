// Phase 7 (read only): the data of the replay page (research/audit/replay/index.html) for one backtest trade: its 5m candles,
// every level around it with its birth, its first touch and its state at the order, the windows shaded with their New York and
// Berlin times, its setup's conditions as the code read them and as the trader's rules read them, and what the audit found.
//   node cockpit/research/audit/replay_data.js "<trade id>" [...more ids]   -> research/audit/replay/data/<name>.js
"use strict";
const fs = require("fs"), path = require("path");
const { DatabaseSync } = require("node:sqlite");
const T = require("../../tools/find-setups.js");
const E = require("../../engine/session-edge2.js");
const Fe = require("../../engine/features.js");
const A = require("../../engine/autopsy-rules.js");
const K = require("../../engine/killzone-setups.js");
const X = require("./lib/fixed.js");
const MIN = 60000, HOUR = 60 * MIN, DAY = 864e5;
const SET = path.join(__dirname, "..", "autopsy", "04_setups"), OUT = path.join(__dirname, "replay", "data");
const DATA = path.join(process.env.LOCALAPPDATA, "nexus-cockpit", "research", "autopsy-v3");
const AUDIT = path.join(process.env.LOCALAPPDATA, "nexus-cockpit", "research", "level-audit");
const ALL = { price: 1, zones: 1, equal: 1, day: 1, eqMinute: 1, swing: 1 };
const REF = { Asia: "Asia", London: "London", NYAM: "New York AM", NYPM: "New York PM", pLondon: "yesterday's London", pNYAM: "yesterday's New York AM", pNYPM: "yesterday's New York PM", pDay: "yesterday", p2NYAM: "the New York AM of two days ago", p2NYPM: "the New York PM of two days ago", p2Day: "two days ago" };
const WORDS = {
  B1: "The window took a level that was already dead: the reference's own level had been touched before the window, and the setup traded the gap's extreme under the reference's name.",
  B2: "A condition read a level price had already taken (a dead level was counted as standing).",
  B3: "A condition or the stop read a zone price had already touched (a zone is used on its first touch).",
  B5: "A level reached exactly to the tick was counted as untouched.",
  B6: "A condition read the previous day as the day before yesterday.",
  B7: "Equal highs or lows were counted as taken before the wick that took them.",
  S: "The stop went past a 15m swing price had already touched.",
};
const keyOf = (rule) => `${rule.conf === 1 ? "c5" : "c15"}|${rule.entry === "mid" ? "mid" : "close"}|${rule.stopKind}|${rule.target === 1.5 ? "R1.5" : rule.target === 2 ? "R2" : "level"}`;
const found = JSON.parse(fs.readFileSync(path.join(SET, "found.json"), "utf8"));
const setups = JSON.parse(fs.readFileSync(path.join(SET, "setups.json"), "utf8")).setups;
fs.mkdirSync(OUT, { recursive: true });

function auditRec(id, coin) {
  try { for (const l of fs.readFileSync(path.join(AUDIT, `audit-${coin}.jsonl`), "utf8").split("\n")) if (l.includes(JSON.stringify(id))) return JSON.parse(l); } catch (e) { /* not audited yet */ }
  return null;
}

function build(id) {
  const tr = found.find((x) => x.id === id), coin = tr.coin, s = setups.find((q) => q.key.toLowerCase() === id.split("|").pop());
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  const m1 = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const minutes = (a, z) => m1.all(coin, a, z).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
  const t0 = tr.facts[0].t, a = t0 - 60 * DAY, z = t0 + 10 * DAY;
  const bars = { b5: T.load(db, coin, "5m", a - 140 * DAY, z), b15: T.load(db, coin, "15m", a - 340 * DAY, z), b1h: T.load(db, coin, "1h", a - 1440 * DAY, z), b4h: T.load(db, coin, "4h", Date.UTC(2017, 0, 1), z), b1d: T.load(db, coin, "1d", a - 540 * DAY, z), b1w: T.load(db, coin, "1w", a - 1440 * DAY, z) };
  const cut = (b, from) => b.filter((x) => x.time >= from);
  const ctx = E.prepare({ b5: cut(bars.b5, a - 20 * DAY), b15: cut(bars.b15, a - 40 * DAY), b1h: cut(bars.b1h, a - 130 * DAY), b4h: cut(bars.b4h, a - 420 * DAY), b1d: bars.b1d, b1w: bars.b1w }, minutes);
  const Xc = X.context(bars, minutes), L = Xc.ledger;
  const p = E.PAIRS[s.rule.pair], d = E.days(ctx).find((q) => q[p.kz] && q[p.kz].start === t0);
  const got = E.position(ctx, d, p, s.rule.kind === 1 ? "rev" : "cont", keyOf(s.rule));
  const { row, f, side } = got, conf = s.rule.conf === 1 ? "c5" : "c15", T0 = tr.orderAt, kz = d[p.kz], ref = d[p.ref];
  // the base row and the two readings of each condition
  const m = JSON.parse(fs.readFileSync(path.join(DATA, `baseL-${coin}.json`), "utf8")), buf = fs.readFileSync(path.join(DATA, `baseL-${coin}.f32`));
  const rows = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4), nC = m.cols.length, CI = Object.fromEntries(m.cols.map((c, i) => [c, i]));
  let br = -1;
  for (let r = 0; r < m.n; r++) if (rows[r * nC + CI.confAt] === (T0 - Fe.EPOCH) / MIN && rows[r * nC + CI.pair] === s.rule.pair && rows[r * nC + CI.kind] === s.rule.kind && rows[r * nC + CI.conf] === s.rule.conf) { br = r; break; }
  const g0 = (c) => rows[br * nC + CI[c]], close = g0("close");
  const reading = (fix) => {
    const o = fix ? Xc.cols(T0, close, fix) : {}, get = (c) => (c in o ? o[c] : g0(c));
    const f2 = {}; for (const nm of A.F2) f2[nm] = g0("f2_" + nm);
    if (fix) { const f2c = Xc.f2(row, { f: { [conf]: f[conf] }, T: { [conf]: T0 } }, conf, side, close, kz.end, fix); for (const [k, v] of Object.entries(f2c)) f2[k] = v ? 1 : 0; }
    const htf = {}; for (const h of ["15m", "1h", "4h"]) for (const c of ["rsi", "relVol", "atrPct"]) htf[`${c}_${h}`] = get(`${c}_${h}`);
    const feats = A.features({ get, side, htf, risk: { riskPctSweep: get("riskPctSweep"), stopAtrSweep: get("stopAtrSweep") }, lvl: { pair: s.rule.pair, first: get("first"), kind: s.rule.kind, before: get("before"), refDuring: get("refDuring"), confChoch: get("confChoch"), touchMin: get("touchMin"), confMin: get("confMin"), refRangePct: get("refRangePct"), f2 } });
    if (fix) { const pth = A.path(get, side, get("riskPctSweep")); feats["levels in the path before 1.5R"] = pth.pathN; feats["nearest level ahead in R"] = pth.nearest; feats["nearest level behind in R"] = pth.against; }
    return feats;
  };
  const code = reading(null), rule = reading(ALL);
  const num = (v) => (v == null || Number.isNaN(+v) ? null : +(+v).toFixed(4));
  const conds = s.rule.conds.map((c, i) => ({ words: s.rule.words[i] || c.feature, feature: c.feature, op: c.op, value: num(c.value), code: num(code[c.feature]), codeHolds: A.holdsOne(c, code), rule: num(rule[c.feature]), ruleHolds: A.holdsOne(c, rule) }));
  // the levels around the trade
  const levels = [];
  const lv = (kind, name, price, high, born, tf) => { const t = L.touch(price, high, born); levels.push({ kind, name, tf, price, high, born, touch: t, alive: born <= T0 && (t == null || t >= T0), deadBeforeTake: t != null && t < row.touchAt }); };
  for (const x of Xc.boxes.filter((q) => q.end <= T0 && q.end > T0 - 40 * HOUR && q.key !== "NYLunch")) { lv("session", `${K.NAME[x.key]} high`, x.high, true, x.end, "session"); lv("session", `${K.NAME[x.key]} low`, x.low, false, x.end, "session"); }
  const day = T0 - (T0 % DAY), pd = Xc.days.find((q) => q.day === day - DAY);
  if (pd) { lv("day", "previous day high", pd.high, true, day, "1D"); lv("day", "previous day low", pd.low, false, day, "1D"); }
  const p4 = bars.b4h.filter((q) => q.time + 4 * HOUR <= T0).pop();
  if (p4) { lv("4h", "previous 4H high", p4.high, true, p4.time + 4 * HOUR, "4H"); lv("4h", "previous 4H low", p4.low, false, p4.time + 4 * HOUR, "4H"); }
  const pw = bars.b1w.filter((q) => q.time + 7 * DAY <= T0).pop();
  if (pw) { lv("week", "previous week high", pw.high, true, pw.time + 7 * DAY, "1W"); lv("week", "previous week low", pw.low, false, pw.time + 7 * DAY, "1W"); }
  const zones = [];
  for (const k of ["15m", "1h", "4h"]) for (const zz of Xc.zones[k]) {
    if (zz.knownAt > T0 || zz.knownAt < T0 - 5 * DAY || Math.abs((zz.lo + zz.hi) / 2 - close) / close > 0.04) continue;
    const t = L.zoneTouch(zz);
    zones.push({ kind: zz.kind === "fvg" ? "FVG" : "order block", tf: k, dir: zz.dir, lo: zz.lo, hi: zz.hi, born: zz.knownAt, touch: t, closedThrough: zz.endAt, alive: t == null || t >= T0, codeStanding: zz.endAt == null || zz.endAt > T0 });
  }
  for (const k of ["15m", "1h", "4h"]) {
    const b = Xc.tf[k], ms = X.MS[k]; let i = -1; for (let q = 0; q < b.length && b[q].time + ms <= T0; q++) i = q;
    for (const c of Xc.srAt(k, i)) { const t = Xc.srTouch(k, i, c); zones.push({ kind: "S/R channel", tf: k, lo: c.lo, hi: c.hi, born: Xc.srBorn(k, i, c), touch: t, alive: t == null || t >= T0, codeStanding: true }); }
  }
  // the windows of the days shown
  const from = row.start - 34 * HOUR, to = Math.max(tr.result && tr.result.at ? tr.result.at + 2 * HOUR : 0, T0 + 6 * HOUR);
  const windows = K.sessionBoxes(bars.b5.filter((b) => b.time >= from - DAY && b.time < to + DAY)).filter((x) => x.end > from && x.start < to && x.key !== "NYLunch").map((x) => ({ key: x.key, name: K.NAME[x.key], start: x.start, end: x.end, high: x.high, low: x.low }));
  for (const w of E.OUTSIDE) for (const dd of E.days(ctx)) { const x = dd[w.key]; if (x && x.end > from && x.start < to) windows.push({ key: w.key, name: w.name, start: x.start, end: x.end, outside: true }); }
  const candles = bars.b5.filter((b) => b.time >= from && b.time < to).map((b) => [b.time, b.open, b.high, b.low, b.close]);
  const rec = auditRec(id, coin);
  const refOwn = { high: ref.high, low: ref.low, highTouch: L.touch(ref.high, true, ref.end), lowTouch: L.touch(ref.low, false, ref.end), born: ref.end };
  const out = {
    id, coin, side, setup: tr.setup, family: s.family, window: { key: p.kz, start: kz.start, end: kz.end }, reference: { name: REF[p.ref], ...refOwn, early: !!p.early },
    take: { at: row.touchAt, price: row.first === 1 ? row.H : row.L, side: row.first === 1 ? "high" : "low", before: row.before },
    order: { at: T0, entry: tr.entry, stop: tr.stop, target: tr.target }, result: tr.result, facts: tr.facts,
    conds, levels, zones, windows, candles,
    audit: rec ? { invalid: rec.invalid, bugs: rec.bugs, unsure: rec.unsure, words: rec.bugs.map((b) => ({ bug: b, text: WORDS[b], features: rec[b] || [] })) } : null,
  };
  const name = id.replace(/[^A-Za-z0-9]+/g, "_");
  fs.writeFileSync(path.join(OUT, `${name}.js`), `window.REPLAY_DATA = ${JSON.stringify(out)};\n`);
  db.close();
  return { name, id, coin, setup: tr.setup, invalid: rec ? rec.invalid : null };
}

const list = (() => { try { const s = fs.readFileSync(path.join(OUT, "index.js"), "utf8"); return JSON.parse(s.slice(s.indexOf("["), s.lastIndexOf("]") + 1)); } catch (e) { return []; } })();
for (const id of process.argv.slice(2)) { const x = build(id); const k = list.findIndex((q) => q.name === x.name); if (k >= 0) list[k] = x; else list.push(x); console.log("wrote", x.name); }
fs.writeFileSync(path.join(OUT, "index.js"), `window.REPLAY_INDEX = ${JSON.stringify(list, null, 1)};\n`);
