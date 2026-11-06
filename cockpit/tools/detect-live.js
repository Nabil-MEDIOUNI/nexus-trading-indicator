// Live detection of the validated setups (D143, plan 10.9; D145): every few minutes, from the Kraken history the keeper keeps
// current, the setups the research holds run on today's and yesterday's candles of the 15 coins with the same engines as their
// studies: the trader's London setup (engine/killzone-setups.js, D134) and the autopsy program's setups
// (cockpit/setups/setups.json, read through engine/autopsy-rules.js, the module the research used). The second
// round's nine and the Judas swings left with D145 (under 60 percent); their record stays in the research.
// Each one is a Found finding with a live state: "forming" (the sweep or take happened, the confirmation has not), "entry" (the
// order stands at its price), "active" (filled, neither stop nor target yet) or "closed" (with its result). The server
// (live_detect.py) runs this and imports what it prints under the source "live", so the page can raise Forming and Entry alerts
// and the Found list shows Open and History.
//   node cockpit/tools/detect-live.js [--coins BTC,ETH] [--now <ms>]   prints { at, findings }
"use strict";
const path = require("path"), fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const T = require("./find-setups.js");
const K = require("../engine/killzone-setups.js");
const E2 = require("../engine/session-edge2.js");
const E1 = require("../engine/session-edge.js"); // 2026-10-25: the day's sequence (scenario 3) reads the first round's label
const Fe = require("../engine/features.js");
const L = require("../research/edge/lib/edge-lib.js");
const R = require("../research/edge/lib/runner.js");

const MIN = 60000, M5 = 5 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
const KZ_OF = { 1: "Asia", 2: "London", 3: "Out1", 4: "NYAM", 5: "Out2", 6: "NYPM", 7: "Out3" };
const said = (p) => +(+p).toPrecision(8);
// the autopsy program's setups (D145, D147): one file of definitions, read by the same module as the research (engine/autopsy-rules.js)
const A = require("../engine/autopsy-rules.js");
const SETUPS_FILE = process.env.NEXUS_AUTOPSY_SETUPS || path.join(__dirname, "..", "setups", "setups.json");
const AUTOPSY = fs.existsSync(SETUPS_FILE) ? JSON.parse(fs.readFileSync(SETUPS_FILE, "utf8")).setups || [] : [];
const WLEN = { 1: 240, 2: 180, 3: 270, 4: 90, 5: 150, 6: 150, 7: 240 };
const BEFORE = { neither: 0, high: 1, low: 2, both: 3 }, DURING = { nothing: 0, reversal: 1, continuation: 2, both: 3 };
const PAIR_IDX = E2.PAIRS.map((q) => q.key); // D173 (19.7b): the early takes appended
// what each setup did in its backtest, for the busy label (D147): the autopsy setups from their file
const STATS = {};
for (const s of AUTOPSY) STATS[s.name] = { n: s.n, win: s.win };
const rowAtTab = (tab, t) => { const nC = tab.cols.length, tmin = (t - Fe.EPOCH) / MIN; let lo = 0, hi = tab.n; while (lo < hi) { const m = (lo + hi) >> 1; if (tab.rows[m * nC] <= tmin) lo = m + 1; else hi = m; } return lo - 1; };

// the closed candles of a coin up to `now`, with the warm up each engine needs
// D182: a candle is closed when its last minute is stored, not when the clock passed its end (XRP, 24 Oct 20:10 Berlin: the 5m
// candle read before the keeper stored its last minute gave the 20:08 close as the entry); a coin's run stops at its minutes
function candlesOf(db, coin, now) {
  let cov = null; try { cov = db.prepare("SELECT MAX(t1) AS t FROM span WHERE pair=?").get(coin); } catch (e) { cov = null; } // a store without spans: the clock
  const end = cov && cov.t ? Math.min(now, cov.t) : now;
  const closed = (tf, from, ms) => T.load(db, coin, tf, from, now).filter((b) => b.time + ms <= end);
  const b5 = closed("5m", now - 50 * DAY, M5);
  const m1q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  return {
    b5, b15: closed("15m", now - 70 * DAY, 15 * MIN), b1h: closed("1h", now - 140 * DAY, HOUR),
    htf: { "4h": closed("4h", now - 430 * DAY, 4 * HOUR), "1d": closed("1d", now - 610 * DAY, DAY), "1w": closed("1w", now - 1600 * DAY, 7 * DAY) },
    minutes: (a, z) => m1q.all(coin, a, Math.min(z, now)).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c })),
  };
}

// D172, the trader: "it's been 2 days now, I didn't see any trade enter". The detector set beside the backtest of the same setups
// (tools/live-vs-backtest.js) missed trades the backtest holds: an order block or an equal high stands until price closes through
// it or takes it, years later, and the candles loaded above (50 days of 5m, 140 of 1h) cannot know the old ones; the research's
// tables are built from 2017 (on DOGE on 2026-10-14, 971 cells of one day's rows differed, the 1H equal lows on every row). The
// zones standing at a day's start come from the whole history once (zonesOf, standingAt: about 10 seconds a coin) and are carried
// from day to day on the window's own candles (rollSeed), one file a coin; with them every column equals the research's.
const ZONES_DIR = process.env.NEXUS_ZONES_DIR || require("./data-home.js").dataHome("live-zones");
const ZONE_TFS = ["5m", "15m", "1h", "4h"], ZONES_V = 2 /* D183: zones end at their first touch */, ROLL_WARM = 20 * DAY; // a day's new zones need this much window before it
function zoneSeed(db, coin, c, day) {
  // one file a coin with the seeds of its last days: a run, a catch up after a week closed too, starts from the latest seed at or
  // before its day and carries it forward on the window's candles; the whole history is read only when none is near enough
  const file = path.join(ZONES_DIR, `${coin}.json`), byTf = { "5m": c.b5, "15m": c.b15, "1h": c.b1h, "4h": c.htf["4h"] };
  let cache = null;
  try { cache = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { cache = null; }
  const seeds = cache && cache.v === ZONES_V && cache.seeds ? cache.seeds : {};
  if (seeds[day]) return seeds[day];
  const from = Object.keys(seeds).map(Number).filter((d) => d < day && ZONE_TFS.every((tf) => byTf[tf].length && byTf[tf][0].time <= d - ROLL_WARM)).sort((a, b) => b - a)[0];
  const seed = {};
  if (from != null) for (const tf of ZONE_TFS) seed[tf] = Fe.rollSeed(seeds[from][tf], byTf[tf], tf, day);
  else for (const tf of ZONE_TFS) seed[tf] = Fe.standingAt(Fe.zonesOf(T.load(db, coin, tf, 0, day).filter((b) => b.time + Fe.TF_MS[tf] <= day), tf), day);
  seeds[day] = seed;
  const keep = Object.keys(seeds).map(Number).sort((a, b) => b - a).slice(0, 20), kept = {};
  for (const d of keep) kept[d] = seeds[d];
  try { fs.mkdirSync(ZONES_DIR, { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify({ v: ZONES_V, coin, seeds: kept })); fs.renameSync(tmp, file); } catch (e) { /* a seed not saved is made again next run */ }
  return seed;
}

// a finding of the live list
function finding(coin, key, o) {
  return Object.assign({ id: `live|${coin}|${key}`, coin, tf: "5m", source: "live" }, o);
}
const stateOf = (outcome, now) => (!outcome || !outcome.filled ? "entry" : outcome.exit ? "closed" : "active");
const resultOf = (outcome) => (outcome && outcome.exit ? { exit: outcome.exit, R: outcome.R, at: outcome.exitAt } : undefined);

function scan(coin, c, now, from, db) {
  const out = [];
  if (c.b5.length < 500) return out; // the finder's own floor: too little history for the swings and the sessions
  // D158: two days back, or back to the last run when the computer slept longer (14 days at most: the candles reach 50)
  const since = Math.max(now - 14 * DAY, Math.min(now - 2 * DAY, Number.isFinite(from) ? from : Infinity));
  // ---- 1. the London setup (the finder of D134 to D136). D165, the trader: "London Asia Sweep ... if they are no longer
  // valuable, I don't need them": 32 percent over the four years (14.4), it is detected no more; NEXUS_LONDON_SETUP=1 brings it back
  const LONDON_ON = process.env.NEXUS_LONDON_SETUP === "1";
  if (LONDON_ON) for (const f of T.findIn(c, coin, since, now + 1)) {
    if (f.orderAt > now) continue;
    const state = stateOf(f.outcome, now);
    out.push(finding(coin, `london|${f.orderAt}|${f.side}`, { side: f.side, kz: f.kz, setup: f.setup, orderAt: f.orderAt, touchAt: f.touchAt, entry: f.entry, stop: f.stop, target: f.target, facts: f.facts, study: f.study || "", live: { state, since: f.orderAt }, result: resultOf(f.outcome) }));
  }
  // London open now: an Asia level touched and no change of character yet is a forming setup
  const boxes = K.sessionBoxes(c.b5), days = K.dayLevels(c.b5), ldn = boxes.find((x) => x.key === "London" && x.start <= now && x.end > now);
  if (ldn && LONDON_ON) {
    const levels = K.kzLevels(ldn, boxes, days, c.b5).filter((lv) => lv.key === "Asia" && lv.today);
    for (const ev of K.touches(ldn, levels, c.b5)) {
      if (out.some((f) => f.touchAt === ev.t && /^London Asia Sweep/.test(f.setup))) continue;
      out.push(finding(coin, `london-forming|${ev.t}|${ev.side}`, { side: ev.side, kz: "London", setup: "London Asia Sweep, 5m CHoCH 0.5 (forming)", orderAt: ev.t, touchAt: ev.t, entry: null, stop: null, target: null, facts: [{ t: ev.t, text: `London touched the Asia ${ev.level.side} (${said(ev.level.price)}): waiting for the 5m change of character ${ev.side === 1 ? "up" : "down"}` }], live: { state: "forming", since: ev.t } }));
    }
  }
  // ---- 2 and 3. the second round's nine (D139) and the Judas swings (D144) left the detector with D145: under 60 percent, they are
  // the research's record now, not setups. The engines' views of the recent days stay for the autopsy program's setups below.
  const ctx = E2.prepare({ b5: c.b5, b15: c.b15, b1h: c.b1h, b4h: c.htf["4h"], b1d: c.htf["1d"], b1w: c.htf["1w"] }, c.minutes);
  const recent = E2.days(ctx).slice(-3);
  // D172: the zones standing at the UTC day the rows start in, from the whole history (a caller without the database, a test, reads the window alone)
  const seedDay = since - (since % DAY), seed = db ? zoneSeed(db, coin, c, seedDay) : null;
  const tab = Fe.table({ "5m": c.b5, "15m": c.b15, "1h": c.b1h, "4h": c.htf["4h"], "1d": c.htf["1d"], "1w": c.htf["1w"] }, "5m", { from: since, seed: seed || undefined });
  const nC = tab.cols.length, CI = Object.fromEntries(tab.cols.map((n, i) => [n, i]));
  const tctx = { coin, n: tab.n, get: (r, col) => tab.rows[r * nC + CI[col]], time: (r) => Fe.EPOCH + tab.rows[r * nC + CI.tmin] * MIN };
  // ---- 4. the autopsy program's setups (D145): every event the rules match, on every coin, whether or not a trade is open (D147)
  if (AUTOPSY.length && tab.n > 1) {
    const byTf = { "5m": c.b5, "15m": c.b15, "1h": c.b1h, "4h": c.htf["4h"], "1d": c.htf["1d"], "1w": c.htf["1w"] };
    const htfTabs = {};
    for (const h of ["15m", "1h", "4h"]) { const t = Fe.table(byTf, h, { from: since - 2 * DAY }); htfTabs[h] = t; }
    const htfAt = (t) => { const o = {}; for (const h of ["15m", "1h", "4h"]) { const ht = htfTabs[h], q = ht.n ? rowAtTab(ht, t - Fe.TF_MS[h]) : -1, nC = ht.cols.length, CI = Object.fromEntries(ht.cols.map((n, i) => [n, i])); for (const k of ["rsi", "relVol", "atrPct"]) o[`${k}_${h}`] = q >= 0 ? ht.rows[q * nC + CI[k]] : NaN; } return o; };
    const studyOf = (s) => `The autopsy program (D145): ${s.n} trades over the 4 years one at a time per coin, ${Math.round(100 * s.win)} percent won, each year at 60 percent or more.`;
    // 4a. base C: a 5m structure event on the event's side
    const cSetups = AUTOPSY.filter((s) => s.base === "C");
    const b5At = new Map(c.b5.map((b) => [b.time, b]));
    if (cSetups.length) for (let r = 1; r < tab.n; r++) {
      const ev = tctx.get(r, "inEvent");
      if (!ev) continue;
      const w = tctx.get(r, "window"), into = tctx.get(r, "minIntoWindow"), wlen = WLEN[w] || 240;
      if (into < 30 || into > wlen - 10) continue;
      // D165: the entry is the 5m candle's own close (the feature table holds it in 32 bits: 59.91999816894531 for 59.92)
      const t = tctx.time(r), bar5 = b5At.get(t), close = bar5 ? bar5.close : tctx.get(r, "close");
      const side = ev, atr = tctx.get(r, "atr"), get = (col) => tctx.get(r, col), htf = htfAt(t + M5);
      for (const v of ["A", "B"]) {
        const stop = v === "A" ? R.STOPS.swingLeg(tctx, r, side) : R.STOPS.extreme(6)(tctx, r, side), risk = stop == null ? NaN : side * (close - stop), riskPct = (100 * risk) / close;
        if (!(risk > 0) || riskPct > 3) continue;
        const feats = A.features({ get, side, htf, risk: { riskPct, stopAtr: atr ? risk / atr : NaN } });
        for (const s of cSetups) {
          if (s.rule.stop !== v || (s.rule.window != null && s.rule.window !== w) || !A.holds(s.rule, feats)) continue;
          const target = close + side * s.rule.target * risk, o = L.playOn({ b5: c.b5, m1: c.minutes }, side, t + M5, close, stop, target);
          out.push(finding(coin, `autopsy|${s.key}|${t + M5}|${side}`, { side, kz: KZ_OF[w], setup: s.name, orderAt: t + M5, touchAt: null, entry: close, stop, target, facts: [
            { t, text: `${A.WINDOW[w]}: the 5m ${get("inChoch") === 1 ? "change of character" : "break of structure"} ${side === 1 ? "up" : "down"} closed at ${said(close)}` },
            ...s.rule.conds.map((cd, i) => ({ t, text: s.rule.words[i].replace(/^./, (x) => x.toUpperCase()) })),
            { t: t + M5, text: `Entered at the candle's close (${said(close)}), ${v === "A" ? "stop past the swing leg" : "stop past the last 6 candles"} (${said(stop)}), target ${s.rule.target}R (${said(target)})` },
          ], study: studyOf(s), live: { state: o && o.exit ? "closed" : "active", since: t + M5 }, result: o && o.exit ? { exit: o.exit, R: o.R, at: o.exitAt } : undefined }));
        }
      }
    }
    // 4b. base L: a level take with a turn, read by the second round's engine, the rule on the dataset's row at the confirmation
    const lSetups = AUTOPSY.filter((s) => s.base === "L");
    // 2026-10-25 (scenario 3, the day's sequence): what London did against Asia and New York AM against London today, closed
    // before the window opens, coded as base_l.js codes it (the first side taken, reversal or continuation)
    const seqOf = (d, kzKey, refKey, start) => {
      const q = d[kzKey];
      if (!q || q.end > start) return NaN;
      d._seq = d._seq || {};
      if (!(kzKey in d._seq)) { const rr = E1.label(ctx, d, { key: `${kzKey}|${refKey}`, kz: kzKey, ref: refKey }, null, { trades: false }); d._seq[kzKey] = rr && rr.first ? (DURING[rr.during] ?? 0) + (rr.first === 1 ? 0 : 4) : NaN; }
      return d._seq[kzKey];
    };
    if (lSetups.length) for (const d of recent) for (const p of E2.PAIRS) {
      const kz = d[p.kz], pairIdx = PAIR_IDX.indexOf(p.key);
      if (!kz || kz.start > now || kz.end < since || pairIdx < 0) continue;
      const row = E2.label(ctx, d, p);
      if (!row || !row.first) continue;
      const here = lSetups.filter((s) => s.rule.pair == null || s.rule.pair === pairIdx);
      if (!here.length) continue;
      const fired = new Set(); // D166: the families that traded this take (each family's forming gives way to its own trade only)
      const featsAt = {}; // D172: the features read at each kind's turn on each timeframe, for the words of a forming row that ends
      for (const kind of ["rev", "cont"]) {
        const x = row.k && row.k[kind], kindCode = kind === "rev" ? 1 : 2, side = kind === "rev" ? -row.first : row.first;
        if (!x || !x.T) continue;
        for (const conf of ["c5", "c15"]) {
          const T = x.T[conf], confCode = conf === "c5" ? 1 : 2;
          if (!T || T > now || T < since + M5) continue;
          const r = rowAtTab(tab, T - M5);
          if (r < 0) continue;
          const f2 = (x.f && x.f[conf]) || {};
          // D170: the risk with the sweep stop from the sweep's extreme up to the order (x.f[conf].ext), a reversal's only (a
          // break's stop is past its pullback: the measure stays empty, as it always was)
          // 2026-10-25: both kinds (f2.ext is each kind's own extreme up to the order, the stop past the sweep goes past it), as base_l.js reads
          const get = (col) => tctx.get(r, col), close = get("close"), atr = get("atr"), risk = Number.isFinite(f2.ext) ? side * (close - f2.ext) : NaN, riskPct = (100 * risk) / close;
          // 2026-10-25, the scenario research: the scenario columns as base_l.js builds them
          const hh = htfAt(T), lv = row.first === 1 ? row.H : row.L, atr1 = hh.atrPct_1h > 0 ? (hh.atrPct_1h / 100) * close : NaN;
          const scen = { openPosPD: row.pdh > row.pdl ? (row.open - row.pdl) / (row.pdh - row.pdl) : NaN, seqLondon: seqOf(d, "London", "Asia", kz.start), seqNYAM: seqOf(d, "NYAM", "London", kz.start), m5Before: conf === "c15" ? (x.T.c5 && x.T.c5 < T ? 1 : 0) : NaN, depthAtr: Number.isFinite(f2.ext) && atr1 > 0 ? Math.abs(f2.ext - lv) / atr1 : NaN };
          const feats = A.features({ get, side, htf: hh, risk: { riskPctSweep: risk > 0 ? riskPct : NaN, stopAtrSweep: risk > 0 && atr ? risk / atr : NaN }, lvl: { pair: pairIdx, first: row.first, kind: kindCode, before: BEFORE[row.before] ?? NaN, refDuring: row.refDuring == null ? NaN : DURING[row.refDuring], confChoch: f2.choch ? 1 : 0, touchMin: row.touchAt ? (row.touchAt - row.start) / MIN : NaN, confMin: (T - row.start) / MIN, refRangePct: row.refHigh && row.refLow ? (100 * (row.refHigh - row.refLow)) / close : NaN, ...scen, f2 } });
          featsAt[`${kind}|${conf}`] = feats;
          for (const s of here) {
            if (s.rule.conf !== confCode || s.rule.kind !== kindCode || !A.holds(s.rule, feats)) continue;
            const key = `${conf}|${s.rule.entry === "mid" ? "mid" : "close"}|${s.rule.stopKind}|${s.rule.target === 1.5 ? "R1.5" : s.rule.target === 2 ? "R2" : "level"}`, got = E2.position(ctx, d, p, kind, key);
            if (!got || got.side !== side) continue;
            const [R_, , , entry, stop, target, T0, exit, filledAt, exitAt, offWhy] = got.res;
            fired.add(s.family || String(s.name).split(", ")[0]);
            // D173 (19.7a): a limit order stands at its price from the turn's close (the position fixed, drawn, placed on Kraken by
            // the trader); it fills when a wick reaches it, or ends unfilled: the target came first or the window ended. D179: in the
            // trade since its fill (a limit filled an hour after its order ran an hour less), as the server's settle says it too
            const limit = s.rule.entry === "mid", unfilled = exit === "unfilled";
            const offSay = unfilled ? `The limit order at ${said(entry)} was not filled: ${offWhy === "target" ? "price reached the target first" : "the window ended"}. No trade` : null;
            out.push(finding(coin, `autopsy|${s.key}|${T0}|${side}`, { side, kz: p.kz, tf: conf === "c5" ? "5m" : "15m", setup: s.name, orderAt: T0, touchAt: row.touchAt, entry, stop, target, facts: [
              { t: row.touchAt || row.start, text: `Price reached the ${row.first === 1 ? "high" : "low"} (${said(row.first === 1 ? row.H : row.L)}), the first side the window took` },
              ...s.rule.conds.map((cd, i) => ({ t: T0, text: s.rule.words[i].replace(/^./, (q) => q.toUpperCase()) })),
              { t: T0, text: `${conf === "c5" ? "5m" : "15m"} ${f2.choch ? "change of character" : "break of structure"} ${side === 1 ? "up" : "down"} closed: ${limit ? `a limit order at ${said(entry)} (the middle of the turn)` : `entry at its close (${said(entry)})`}, stop ${said(stop)}, target ${said(target)}` },
              ...(unfilled ? [{ t: T0, text: offSay }] : []),
            ], study: studyOf(s), live: unfilled ? { state: "expired", since: T0, expiredAt: T0, why: offSay } : { state: exit ? "closed" : filledAt ? "active" : "entry", since: filledAt || T0 }, result: exit && !unfilled ? { exit, R: R_, at: exitAt } : undefined }));
          }
        }
      }
      // forming: the level taken in an open window, no confirmation closed yet. D154: one row per known family that waits on this
      // take (the trader: "trades forming from setups that we know of"), named after it, so Live ranks it by its record. A family
      // of "the high" waits only on a take of the high, "the low" on the low, "high or low" on both; a reversal trades against the
      // take, a break with it.
      // D162 (14.6), the trader: "I need forming trades to form way before ... it's meant for anticipating the trades": before
      // the take, while the window is open and price stands within NEAR of the reference session's high or low, every family
      // that waits on that side shows as near the level (no position, no plan beyond the level, never an alert): the trader
      // has the time to read the chart before the take and the turn. The nearer of the two levels is the one said.
      if (!fired.size && kz.end > now && !row.touchAt && row.H > 0 && row.L > 0 && c.b5.length) {
        const NEAR = 0.0025, px = c.b5[c.b5.length - 1].close, dH = Math.abs(row.H - px) / px, dL = Math.abs(px - row.L) / px;
        const nearSide = dH <= NEAR || dL <= NEAR ? (dH <= dL ? 1 : -1) : 0;
        if (nearSide) {
          const level = nearSide === 1 ? row.H : row.L, dist = nearSide === 1 ? dH : dL;
          for (const s of here) {
            const fam = s.family || String(s.name).split(", ")[0], m = / (high or low|high|low) (reversal|break)$/.exec(fam);
            if (!m || (m[1] === "high" && nearSide !== 1) || (m[1] === "low" && nearSide !== -1)) continue;
            const rev = m[2] === "reversal", side = rev ? -nearSide : nearSide;
            out.push(finding(coin, `autopsy-near|${pairIdx}|${kz.start}|${fam}`, { side, kz: p.kz, setup: `${fam} (near)`, orderAt: kz.start, touchAt: null, entry: null, stop: null, target: null, plan: { level }, facts: [
              { t: now - (now % M5), text: `Price is ${(100 * dist).toFixed(2)} percent from the ${nearSide === 1 ? "high" : "low"} (${said(level)}), not taken yet` },
              { t: now - (now % M5), text: `${fam}: ${rev ? "a reversal, it would trade against the take" : "a break, it would trade with the take"} once the ${nearSide === 1 ? "high" : "low"} is taken and the turn closes` },
            ], live: { state: "near", since: now - (now % M5) }, endsAt: kz.end }));
          }
        }
      }
      // D166, the trader: "they just appear and then disappear": a family waits on its own kind's turn, so a reversal's turn
      // closing ends the reversal families only (it ended every family of the take, the breaks still waiting vanished with them)
      // a variant waits on its own kind's turn on its own timeframe (rule.conf 1 the 5m, 2 the 15m): when that turn closed
      const turnOf = (s, kind) => { const T = row.k && row.k[kind] && row.k[kind].T, t = T && T[s.rule.conf === 2 ? "c15" : "c5"]; return t && t <= now ? t : null; };
      if (kz.end > now && row.touchAt) {
        const fams = new Map();
        for (const s of here) {
          const fam = s.family || String(s.name).split(", ")[0], m = / (high or low|high|low) (reversal|break)$/.exec(fam);
          if (!m || (m[1] === "high" && row.first !== 1) || (m[1] === "low" && row.first !== -1)) continue;
          const kind = m[2] === "reversal" ? "rev" : "cont";
          if (fired.has(fam)) continue; // its trade is on the list
          if (!fams.has(fam)) fams.set(fam, { n: 0, waiting: 0, rev: m[2] === "reversal", turn: null, kind, wait: new Set(), vars: [] });
          const g = fams.get(fam), t = turnOf(s, kind);
          g.n++;
          g.vars.push({ s, conf: s.rule.conf === 2 ? "c15" : "c5", t });
          if (!t) { g.waiting++; g.wait.add(s.rule.conf === 2 ? "c15" : "c5"); }
          else if (!g.turn || t > g.turn.t) g.turn = { t, tf: s.rule.conf === 2 ? "15m" : "5m" };
        }
        const where = { NYAM: "New York AM", NYPM: "New York PM", pLondon: "yesterday's London", pNYAM: "yesterday's New York AM", pNYPM: "yesterday's New York PM", pDay: "yesterday", p2NYAM: "the New York AM of two days ago", p2NYPM: "the New York PM of two days ago", p2Day: "two days ago" }[p.key.split("|")[1]] || p.key.split("|")[1];
        const level = row.first === 1 ? row.H : row.L;
        // D165, the trader: "the forming has to be clear what it is actually looking for": the confirmation is the first 5m or
        // 15m candle that closes past the last internal swing point the trade's way (session-edge2 kindOf: an internal CHoCH or
        // BOS); a break also needs that close past the level taken. The price each timeframe's close must pass:
        const need = (frame, side, rev) => {
          const p = frame && frame.internal && frame.internal.pending, v = p ? (side === 1 ? p.up : p.down) : null;
          if (v == null) return null;
          return rev ? v : side === 1 ? Math.max(v, level) : Math.min(v, level);
        };
        // D166, the trader: "we cannot have any confusing parts in the system". A forming row draws no position: the stop is the
        // furthest point price reaches until the turn closes, so before that any drawn position is a guess that moves (the replay of
        // 2026-10-20: 86 forming rows in 4 hours, 2 became trades; one was drawn squashed under its own level). The row carries the
        // level taken and the close each timeframe waits for; the position is the trade's, drawn once the turn has closed.
        // D172, the trader: "I see two conditions ... if the candle closes beyond this 5 minutes, and it did ... Why is there two
        // conditions?": a family showed the 5m and the 15m close whatever its variants wait on (London: Asia high or low reversal
        // has one variant, on the 15m). Only the closes its waiting variants wait for are given.
        // D172, the trader: "the trades that are forming now. They say 5 minutes. What does that mean?": a row's timeframe was the
        // default 5m whatever its variants wait on; a forming row now carries the turn it waits for (15m when every waiting variant
        // confirms on the 15m), the chart opens on it
        // D173, the trader: "none of them is showing the position drawn, i have no clue what am i waiting for exactly": the position
        // the best waiting variant (by its backtest) would trade by its own rules if its turn closed at its trigger now: the entry
        // at that close, the stop by its rule at the present, the target by its rule. A market entry is the turn's close itself, so
        // it is said as expected; the store keeps it as first shown and ends the row if price goes past its stop before the turn.
        // D181: the candle the trigger's swing point was made on (the level's take when the level is the stricter price)
        const needAt = (frame, side, rev) => {
          const p = frame && frame.internal && frame.internal.pending, v = p ? (side === 1 ? p.up : p.down) : null;
          if (v == null) return null;
          const at = side === 1 ? p.upAt : p.downAt;
          return rev || need(frame, side, rev) === v ? at : row.touchAt;
        };
        const planOf = (side, rev, g) => {
          const o = { level };
          if (g.wait.has("c5")) { o.need5 = need(ctx.f5, side, rev); o.need5At = needAt(ctx.f5, side, rev); }
          if (g.wait.has("c15")) { o.need15 = need(ctx.f15, side, rev); o.need15At = needAt(ctx.f15, side, rev); }
          // every waiting variant, the best backtest first, until one gives a position; none: the first one says why
          const waiting = g.vars.filter((v) => !v.t).sort((a, b) => ((STATS[b.s.name] || {}).win || 0) - ((STATS[a.s.name] || {}).win || 0));
          let why = null, wide = null;
          for (const v of waiting) {
            const r = v.s.rule, trig = v.conf === "c5" ? o.need5 : o.need15, tg = r.target === 1.5 ? "R1.5" : r.target === 2 ? "R2" : "level";
            if (!(trig > 0)) { why = why || `${v.s.key}: the 15m and 5m swing point its entry closes past has not formed yet`; continue; }
            const x = r.entry !== "mid" ? E2.expected(ctx, d, p, g.kind, r.stopKind, tg, trig, now) : null;
            if (x && x.entry > 0 && x.side === side && !x.wide) { Object.assign(o, { entry: x.entry, stop: x.stop, target: x.target, key: v.s.key, expected: true }); why = null; wide = null; break; }
            if (x && x.wide && x.side === side && !wide) wide = { entry: x.entry, stop: x.stop, target: x.target, key: v.s.key, expected: true, wide: true };
            why = why || (x && x.none ? `${v.s.key}: ${x.none}` : null);
          }
          // D173, the trader: "the chart has to draw a position": no variant within 3 percent, the first wide one is drawn and said
          if (wide) Object.assign(o, wide);
          if (why) o.noPos = why;
          return o;
        };
        // a variant's conditions in words, and the ones that did not hold at its turn with the value they had
        const valueOf = (v) => (v == null || Number.isNaN(v) ? "none" : Number.isInteger(v) ? String(v) : String(+(+v).toPrecision(3)));
        const failedOf = (g, v) => { const f = featsAt[`${g.kind}|${v.conf}`]; if (!f) return []; return v.s.rule.conds.map((c, i) => (A.holdsOne(c, f) ? null : `${v.s.rule.words[i]} (it was ${valueOf(f[c.feature])})`)).filter(Boolean); };
        const berlin = (t) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date(t));
        for (const [fam, g] of fams) {
          if (!g.waiting) {
            // D166: its turn closed and no variant's conditions held: it ends here, said, never silently (Live leaves it out, D157;
            // its page and the notification centre say why)
            // D172: which condition did not hold, and what it was, so the trader sees why: "Not held: Asia session level more
            // than 1.31 percent ahead (it was 0.42)"
            const misses = g.vars.map((v) => failedOf(g, v)).filter((x) => x.length), first = misses[0] || [];
            const said1 = first.length ? ` Not held: ${first.slice(0, 2).join(" and ")}${first.length > 2 ? `, and ${first.length - 2} more` : ""}${misses.length > 1 ? `. ${misses.length - 1} other variant${misses.length > 2 ? "s" : ""} also failed` : ""}.` : "";
            const sd = g.rev ? -row.first : row.first, why = `The ${g.turn.tf} turn ${sd === 1 ? "up" : "down"} closed at ${berlin(g.turn.t)} Berlin, but the conditions of ${g.n === 1 ? "this setup" : `its ${g.n} variants`} did not hold: no trade.${said1}`.slice(0, 300);
            out.push(finding(coin, `autopsy-forming|${pairIdx}|${kz.start}|${fam}`, { side: sd, kz: p.kz, tf: g.vars.some((v) => v.conf === "c5") ? "5m" : "15m", setup: `${fam} (forming)`, orderAt: row.touchAt, touchAt: row.touchAt, entry: null, stop: null, target: null, facts: [{ t: row.touchAt, text: `Price reached the ${row.first === 1 ? "high" : "low"} (${said(row.first === 1 ? row.H : row.L)}) of ${where}` }, { t: g.turn.t, text: why }], live: { state: "expired", since: row.touchAt, expiredAt: g.turn.t, why }, endsAt: kz.end }));
            continue;
          }
          out.push(finding(coin, `autopsy-forming|${pairIdx}|${kz.start}|${fam}`, { side: g.rev ? -row.first : row.first, kz: p.kz, tf: g.wait.has("c5") ? "5m" : "15m", setup: `${fam} (forming)`, orderAt: row.touchAt, touchAt: row.touchAt, entry: null, stop: null, target: null, plan: planOf(g.rev ? -row.first : row.first, g.rev, g), facts: [{ t: row.touchAt, text: `Price reached the ${row.first === 1 ? "high" : "low"} (${said(row.first === 1 ? row.H : row.L)}) of ${where}: ${g.waiting} variant${g.waiting > 1 ? "s" : ""} of this setup wait${g.waiting > 1 ? "" : "s"} for the ${[...g.wait].map((c) => (c === "c5" ? "5m" : "15m")).join(" or ")} turn, then ${g.waiting > 1 ? "their" : "its"} conditions are read` }, ...g.vars.filter((v) => !v.t).map((v) => ({ t: row.touchAt, text: `${v.s.key}, on the ${v.conf === "c5" ? "5m" : "15m"}, needs at its turn: ${v.s.rule.words.join(", ")}`.slice(0, 300) }))], live: { state: "forming", since: row.touchAt }, endsAt: kz.end }));
        }
      }
    }
  }
  // ---- D147: another trade of this coin is open when a row fires: a label, never a gate
  const open = out.filter((f) => f.live && (f.live.state === "entry" || f.live.state === "active") && f.entry > 0).sort((a, b) => a.orderAt - b.orderAt);
  for (const f of out) {
    if (!f.live || f.live.state === "closed" || !f.entry) continue;
    const other = open.find((g) => g !== f && g.orderAt < f.orderAt && !/\(forming\)$/.test(g.setup));
    if (!other) continue;
    const mine = STATS[f.setup], theirs = STATS[other.setup];
    f.busy = { setup: other.setup, since: other.orderAt, higherWin: mine && theirs ? mine.win > theirs.win : null, longerBacktest: mine && theirs ? mine.n > theirs.n : null };
    const cmp = mine && theirs ? ` This setup has the ${mine.win > theirs.win ? "higher" : "lower"} win rate (${Math.round(100 * mine.win)} against ${Math.round(100 * theirs.win)} percent) and the ${mine.n > theirs.n ? "longer" : "shorter"} backtest (${mine.n} against ${theirs.n} trades).` : "";
    // the other setup by its family (the words before its conditions): a fact stays under the store's 300 characters
    const family = String(other.setup).split(", ")[0];
    f.facts = (f.facts || []).concat([{ t: f.orderAt, text: `Another trade of this coin is open: ${family}, since ${new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date(other.orderAt))} Berlin.${cmp} Your call.`.slice(0, 300) }]);
  }
  return out;
}

// nothing to detect: no setup in the file and the London setup off. The scan would still build every coin's feature table and
// zones (about 3 minutes of the computer's cores every five minutes, 2026-11-06) for no reader, so it stops here
const idle = () => !AUTOPSY.length && process.env.NEXUS_LONDON_SETUP !== "1";

function run(opts = {}) {
  if (idle()) return { at: opts.now || Date.now(), findings: [], errors: [], idle: "no setup to run" };
  const now = opts.now || Date.now(), db = new DatabaseSync(T.HISTORY, { readOnly: true }), findings = [];
  try { for (const coin of opts.coins || T.COINS) { try { findings.push(...scan(coin, candlesOf(db, coin, now), now, opts.since, db)); } catch (e) { findings.push({ error: `${coin}: ${e.message}` }); } } } finally { db.close(); }
  return { at: now, findings: findings.filter((f) => !f.error), errors: findings.filter((f) => f.error).map((f) => f.error) };
}

if (require.main === module) {
  const a = process.argv.slice(2), get = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : null);
  // D172: --zones makes every coin's seed for today's run ahead of it (the first time from the whole history, about 10 s a coin)
  if (a.includes("--zones")) {
    const now = get("--now") ? +get("--now") : Date.now(), db = new DatabaseSync(T.HISTORY, { readOnly: true });
    for (const coin of get("--coins") ? get("--coins").split(",") : T.COINS) { const t0 = Date.now(), since = now - 2 * DAY; zoneSeed(db, coin, candlesOf(db, coin, now), since - (since % DAY)); process.stderr.write(`${coin} ${Date.now() - t0} ms\n`); }
    db.close(); process.exit(0);
  }
  const res = run({ coins: get("--coins") ? get("--coins").split(",") : undefined, now: get("--now") ? +get("--now") : undefined, since: get("--since") ? +get("--since") : undefined });
  process.stdout.write(JSON.stringify(res));
}
module.exports = { scan, run, candlesOf, idle };
