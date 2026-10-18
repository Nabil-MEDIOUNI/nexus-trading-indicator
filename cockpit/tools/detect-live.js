// Live detection of the validated setups (D143, plan 10.9): every few minutes, from the Kraken history the keeper keeps current,
// the setups the research holds run on today's and yesterday's candles of the 15 coins with the same engines as their studies:
//   the trader's London setup (engine/killzone-setups.js, D134), the second round's nine (engine/session-edge2.js, D139) and the
//   edge program's Judas swings in New York AM (research/edge/02_agents/B_ict, D144).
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
const Fe = require("../engine/features.js");
const L = require("../research/edge/lib/edge-lib.js");
const R = require("../research/edge/lib/runner.js");
const { nameOf } = require("../research/session-edge2/names.js");

const MIN = 60000, M5 = 5 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
const ROUND2 = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "research", "session-edge2", "v2", "i3", "accepted.json"), "utf8"));
const JUDAS = require("../research/edge/02_agents/B_ict/track.js").H.filter((h) => /^B7[cd]/.test(h.name));
const JUDAS_NAME = { B7c: "NY AM: Judas swing over the London high, sell", B7d: "NY AM: Judas swing under the London low, buy" };
const KZ_OF = { 1: "Asia", 2: "London", 3: "Out1", 4: "NYAM", 5: "Out2", 6: "NYPM", 7: "Out3" };
const said = (p) => +(+p).toPrecision(8);
// the autopsy program's setups (D145, D147): one file of definitions, read by the same module as the research (engine/autopsy-rules.js)
const A = require("../engine/autopsy-rules.js");
const SETUPS_FILE = process.env.NEXUS_AUTOPSY_SETUPS || path.join(__dirname, "..", "research", "autopsy", "04_setups", "setups.json");
const AUTOPSY = fs.existsSync(SETUPS_FILE) ? JSON.parse(fs.readFileSync(SETUPS_FILE, "utf8")).setups || [] : [];
const WLEN = { 1: 240, 2: 180, 3: 270, 4: 90, 5: 150, 6: 150, 7: 240 };
const BEFORE = { neither: 0, high: 1, low: 2, both: 3 }, DURING = { nothing: 0, reversal: 1, continuation: 2, both: 3 };
const PAIR_IDX = ["London|Asia", "NYAM|London", "NYAM|Asia", "NYPM|NYAM", "NYPM|London", "Out1|London", "Out1|Asia", "Out2|NYAM", "Out2|London", "Out3|NYPM", "Out3|NYAM"];
// what each setup did in its backtest, for the busy label (D147): the autopsy setups from their file, the second round's from its list
const STATS = {};
for (const s of AUTOPSY) STATS[s.name] = { n: s.n, win: s.win };
for (const s of ROUND2) STATS[nameOf(s)] = { n: s.n, win: s.win };
const rowAtTab = (tab, t) => { const nC = tab.cols.length, tmin = (t - Fe.EPOCH) / MIN; let lo = 0, hi = tab.n; while (lo < hi) { const m = (lo + hi) >> 1; if (tab.rows[m * nC] <= tmin) lo = m + 1; else hi = m; } return lo - 1; };

// the closed candles of a coin up to `now`, with the warm up each engine needs
function candlesOf(db, coin, now) {
  const closed = (tf, from, ms) => T.load(db, coin, tf, from, now).filter((b) => b.time + ms <= now);
  const b5 = closed("5m", now - 50 * DAY, M5);
  const m1q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  return {
    b5, b15: closed("15m", now - 70 * DAY, 15 * MIN), b1h: closed("1h", now - 140 * DAY, HOUR),
    htf: { "4h": closed("4h", now - 430 * DAY, 4 * HOUR), "1d": closed("1d", now - 610 * DAY, DAY), "1w": closed("1w", now - 1600 * DAY, 7 * DAY) },
    minutes: (a, z) => m1q.all(coin, a, Math.min(z, now)).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c })),
  };
}

// a finding of the live list
function finding(coin, key, o) {
  return Object.assign({ id: `live|${coin}|${key}`, coin, tf: "5m", source: "live" }, o);
}
const stateOf = (outcome, now) => (!outcome || !outcome.filled ? "entry" : outcome.exit ? "closed" : "active");
const resultOf = (outcome) => (outcome && outcome.exit ? { exit: outcome.exit, R: outcome.R, at: outcome.exitAt } : undefined);

function scan(coin, c, now) {
  const out = [];
  if (c.b5.length < 500) return out; // the finder's own floor: too little history for the swings and the sessions
  const since = now - 2 * DAY;
  // ---- 1. the trader's London setup (the finder of D134 to D136)
  for (const f of T.findIn(c, coin, since, now + 1)) {
    if (f.orderAt > now) continue;
    const state = stateOf(f.outcome, now);
    out.push(finding(coin, `london|${f.orderAt}|${f.side}`, { side: f.side, kz: f.kz, setup: `Mine: ${f.setup}`, orderAt: f.orderAt, touchAt: f.touchAt, entry: f.entry, stop: f.stop, target: f.target, facts: f.facts, study: f.study || "", live: { state, since: f.orderAt }, result: resultOf(f.outcome) }));
  }
  // London open now: an Asia level touched and no change of character yet is a forming setup
  const boxes = K.sessionBoxes(c.b5), days = K.dayLevels(c.b5), ldn = boxes.find((x) => x.key === "London" && x.start <= now && x.end > now);
  if (ldn) {
    const levels = K.kzLevels(ldn, boxes, days, c.b5).filter((lv) => lv.key === "Asia" && lv.today);
    for (const ev of K.touches(ldn, levels, c.b5)) {
      if (out.some((f) => f.touchAt === ev.t && /^Mine/.test(f.setup))) continue;
      out.push(finding(coin, `london-forming|${ev.t}|${ev.side}`, { side: ev.side, kz: "London", setup: "Mine: London Asia Sweep, 5m CHoCH 0.5 (forming)", orderAt: ev.t, touchAt: ev.t, entry: null, stop: null, target: null, facts: [{ t: ev.t, text: `London touched the Asia ${ev.level.side} (${said(ev.level.price)}): waiting for the 5m change of character ${ev.side === 1 ? "up" : "down"}` }], live: { state: "forming", since: ev.t } }));
    }
  }
  // ---- 2. the second round's nine (D139)
  const ctx = E2.prepare({ b5: c.b5, b15: c.b15, b1h: c.b1h, b4h: c.htf["4h"], b1d: c.htf["1d"], b1w: c.htf["1w"] }, c.minutes);
  const recent = E2.days(ctx).slice(-3);
  for (const d of recent) for (const s of ROUND2) {
    const pair = E2.PAIRS.find((p) => p.key === s.pair), kz = d[pair.kz];
    if (!kz || kz.start > now || kz.end < since) continue;
    const row = E2.label(ctx, d, pair);
    if (!row || row.first !== s.first || (s.before !== "any" && row.before !== s.before)) continue;
    const x = row.k && row.k[s.kind], conf = s.key.split("|")[0], name = nameOf(s), key = `r2|${ROUND2.indexOf(s) + 1}|${kz.start}`;
    if (!x || x.T[conf] == null || x.T[conf] > now) {
      if (kz.end > now && row.touchAt) out.push(finding(coin, key, { side: s.kind === "rev" ? -s.first : s.first, kz: pair.kz, setup: `${name} (forming)`, orderAt: row.touchAt, touchAt: row.touchAt, entry: null, stop: null, target: null, facts: [{ t: row.touchAt, text: `Price reached the ${s.first === 1 ? "high" : "low"} (${said(s.first === 1 ? row.H : row.L)}) of the session before: waiting for the ${conf === "c5" ? "5m" : "15m"} ${s.kind === "rev" ? "change of character against it" : "break with it"}` }], live: { state: "forming", since: row.touchAt } }));
      continue;
    }
    if (!s.filters.every((f) => E2.feature(x, f, s.key))) continue;
    const got = E2.position(ctx, d, pair, s.kind, s.key);
    if (!got) continue;
    const [R_, , , entry, stop, target, T0, exit, filledAt, exitAt] = got.res, side = got.side;
    out.push(finding(coin, key, { side, kz: pair.kz, setup: name, orderAt: T0, touchAt: row.touchAt, entry, stop, target, facts: [
      { t: row.touchAt, text: `Price reached the ${s.first === 1 ? "high" : "low"} (${said(s.first === 1 ? row.H : row.L)}), the first side the window took` },
      ...s.filters.map((f) => ({ t: T0, text: f })),
      { t: T0, text: `${conf === "c5" ? "5m" : "15m"} ${E2.feature(x, "choch", s.key) ? "change of character" : "break of structure"} ${side === 1 ? "up" : "down"} closed: entry at its close (${said(entry)}), stop ${said(stop)}, target ${said(target)}` },
    ], study: "The second round's setup (D139): held on 2017 to 2018, 2019 to 2022 and the check year.", live: { state: exit ? "closed" : filledAt ? "active" : "entry", since: T0 }, result: exit ? { exit, R: R_, at: exitAt } : undefined }));
  }
  // ---- 3. the Judas swings in New York AM (the edge program, D144)
  const tab = Fe.table({ "5m": c.b5, "15m": c.b15, "1h": c.b1h, "4h": c.htf["4h"], "1d": c.htf["1d"], "1w": c.htf["1w"] }, "5m", { from: since });
  const nC = tab.cols.length, CI = Object.fromEntries(tab.cols.map((n, i) => [n, i]));
  const tctx = { coin, n: tab.n, get: (r, col) => tab.rows[r * nC + CI[col]], time: (r) => Fe.EPOCH + tab.rows[r * nC + CI.tmin] * MIN };
  for (const h of JUDAS) {
    const code = h.name.slice(0, 3), side = code === "B7c" ? -1 : 1, col = side === -1 ? "londonHighTaken" : "londonLowTaken", distCol = side === -1 ? "londonHighDist" : "londonLowDist";
    let fired = new Set();
    for (let r = 1; r < tab.n; r++) {
      if (tctx.get(r, "window") !== 4) continue;
      const t = tctx.time(r), wStart = t - tctx.get(r, "minIntoWindow") * MIN;
      if (h.when(tctx, r) === side && !fired.has(wStart)) {
        fired.add(wStart);
        const close = tctx.get(r, "close"), stop = h.stop(tctx, r, side), risk = side * (close - stop);
        if (!(risk > 0) || risk / close > 0.03) continue;
        for (const tg of [1.5, 2]) {
          const target = close + side * tg * risk, o = L.playOn({ b5: c.b5, m1: c.minutes }, side, t + M5, close, stop, target);
          const state = !o ? "active" : o.exit ? "closed" : "active";
          out.push(finding(coin, `judas|${code}|${tg}|${t + M5}`, { side, kz: "NYAM", setup: `${JUDAS_NAME[code]}, target ${tg}R`, orderAt: t + M5, touchAt: null, entry: close, stop, target, facts: [{ t: t + M5, text: `${h.rule} Entered at the 5m close (${said(close)}), stop ${said(stop)}, target ${said(target)}` }], study: "The edge program's setup (D144): accepted by the judge on ten years of 15 coins.", live: { state, since: t + M5 }, result: o && o.exit ? { exit: o.exit, R: o.R, at: o.exitAt } : undefined }));
        }
      }
      // forming: the take in the window's first 30 minutes, the close back inside, the window still open, no entry yet
      if (tctx.get(r, "minIntoWindow") < 30 && R.tookNow(tctx, r, col) && (side === -1 ? tctx.get(r, distCol) > 0 : tctx.get(r, distCol) < 0) && !fired.has(wStart) && wStart + 90 * MIN > now) {
        out.push(finding(coin, `judas-forming|${code}|${wStart}`, { side, kz: "NYAM", setup: `${JUDAS_NAME[code]} (forming)`, orderAt: t + M5, touchAt: t, entry: null, stop: null, target: null, facts: [{ t: t + M5, text: `New York AM took the London ${side === -1 ? "high" : "low"} in its first 30 minutes and closed back inside: waiting for the 5m change of character ${side === 1 ? "up" : "down"} after minute 30` }], live: { state: "forming", since: t + M5 } }));
      }
    }
  }
  // ---- 4. the autopsy program's setups (D145): every event the rules match, on every coin, whether or not a trade is open (D147)
  if (AUTOPSY.length && tab.n > 1) {
    const byTf = { "5m": c.b5, "15m": c.b15, "1h": c.b1h, "4h": c.htf["4h"], "1d": c.htf["1d"], "1w": c.htf["1w"] };
    const htfTabs = {};
    for (const h of ["15m", "1h", "4h"]) { const t = Fe.table(byTf, h, { from: since - 2 * DAY }); htfTabs[h] = t; }
    const htfAt = (t) => { const o = {}; for (const h of ["15m", "1h", "4h"]) { const ht = htfTabs[h], q = ht.n ? rowAtTab(ht, t - Fe.TF_MS[h]) : -1, nC = ht.cols.length, CI = Object.fromEntries(ht.cols.map((n, i) => [n, i])); for (const k of ["rsi", "relVol", "atrPct"]) o[`${k}_${h}`] = q >= 0 ? ht.rows[q * nC + CI[k]] : NaN; } return o; };
    const studyOf = (s) => `The autopsy program (D145): ${s.n} trades over the 4 years one at a time per coin, ${Math.round(100 * s.win)} percent won, each year at 60 percent or more.`;
    // 4a. base C: a 5m structure event on the event's side
    const cSetups = AUTOPSY.filter((s) => s.base === "C");
    if (cSetups.length) for (let r = 1; r < tab.n; r++) {
      const ev = tctx.get(r, "inEvent");
      if (!ev) continue;
      const w = tctx.get(r, "window"), into = tctx.get(r, "minIntoWindow"), wlen = WLEN[w] || 240;
      if (into < 30 || into > wlen - 10) continue;
      const side = ev, t = tctx.time(r), close = tctx.get(r, "close"), atr = tctx.get(r, "atr"), get = (col) => tctx.get(r, col), htf = htfAt(t + M5);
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
    if (lSetups.length) for (const d of recent) for (const p of E2.PAIRS) {
      const kz = d[p.kz], pairIdx = PAIR_IDX.indexOf(p.key);
      if (!kz || kz.start > now || kz.end < since || pairIdx < 0) continue;
      const row = E2.label(ctx, d, p);
      if (!row || !row.first) continue;
      const here = lSetups.filter((s) => s.rule.pair == null || s.rule.pair === pairIdx);
      if (!here.length) continue;
      let fired = 0;
      for (const kind of ["rev", "cont"]) {
        const x = row.k && row.k[kind], kindCode = kind === "rev" ? 1 : 2, side = kind === "rev" ? -row.first : row.first;
        if (!x || !x.T) continue;
        for (const conf of ["c5", "c15"]) {
          const T = x.T[conf], confCode = conf === "c5" ? 1 : 2;
          if (!T || T > now || T < since + M5) continue;
          const r = rowAtTab(tab, T - M5);
          if (r < 0) continue;
          const get = (col) => tctx.get(r, col), close = get("close"), atr = get("atr"), risk = row.sweepExt == null ? NaN : side * (close - row.sweepExt), riskPct = (100 * risk) / close;
          const f2 = (x.f && x.f[conf]) || {};
          const feats = A.features({ get, side, htf: htfAt(T), risk: { riskPctSweep: risk > 0 ? riskPct : NaN, stopAtrSweep: risk > 0 && atr ? risk / atr : NaN }, lvl: { pair: pairIdx, first: row.first, kind: kindCode, before: BEFORE[row.before] ?? NaN, refDuring: row.refDuring == null ? NaN : DURING[row.refDuring], confChoch: f2.choch ? 1 : 0, touchMin: row.touchAt ? (row.touchAt - row.start) / MIN : NaN, confMin: (T - row.start) / MIN, refRangePct: row.refHigh && row.refLow ? (100 * (row.refHigh - row.refLow)) / close : NaN, f2 } });
          for (const s of here) {
            if (s.rule.conf !== confCode || s.rule.kind !== kindCode || !A.holds(s.rule, feats)) continue;
            const key = `${conf}|close|${s.rule.stopKind}|${s.rule.target === 1.5 ? "R1.5" : s.rule.target === 2 ? "R2" : "level"}`, got = E2.position(ctx, d, p, kind, key);
            if (!got || got.side !== side) continue;
            const [R_, , , entry, stop, target, T0, exit, filledAt, exitAt] = got.res;
            fired++;
            out.push(finding(coin, `autopsy|${s.key}|${T0}|${side}`, { side, kz: p.kz, tf: conf === "c5" ? "5m" : "15m", setup: s.name, orderAt: T0, touchAt: row.touchAt, entry, stop, target, facts: [
              { t: row.touchAt || row.start, text: `Price reached the ${row.first === 1 ? "high" : "low"} (${said(row.first === 1 ? row.H : row.L)}), the first side the window took` },
              ...s.rule.conds.map((cd, i) => ({ t: T0, text: s.rule.words[i].replace(/^./, (q) => q.toUpperCase()) })),
              { t: T0, text: `${conf === "c5" ? "5m" : "15m"} ${f2.choch ? "change of character" : "break of structure"} ${side === 1 ? "up" : "down"} closed: entry at its close (${said(entry)}), stop ${said(stop)}, target ${said(target)}` },
            ], study: studyOf(s), live: { state: exit ? "closed" : filledAt ? "active" : "entry", since: T0 }, result: exit ? { exit, R: R_, at: exitAt } : undefined }));
          }
        }
      }
      // forming: the level taken in an open window, no confirmation closed yet, setups of this window waiting
      if (!fired && kz.end > now && row.touchAt && !(row.k && Object.values(row.k).some((x) => x.T && Object.values(x.T).some((T) => T <= now)))) {
        out.push(finding(coin, `autopsy-forming|${pairIdx}|${kz.start}`, { side: -row.first, kz: p.kz, setup: `${here.length} setup${here.length > 1 ? "s" : ""} of ${A.WINDOW[{ London: 2, NYAM: 4, NYPM: 6, Out1: 3, Out2: 5, Out3: 7 }[p.kz]]} (forming)`, orderAt: row.touchAt, touchAt: row.touchAt, entry: null, stop: null, target: null, facts: [{ t: row.touchAt, text: `Price reached the ${row.first === 1 ? "high" : "low"} (${said(row.first === 1 ? row.H : row.L)}) of ${p.key.split("|")[1] === "NYAM" ? "New York AM" : p.key.split("|")[1]}: waiting for the 5m or 15m turn, then the conditions are read` }], live: { state: "forming", since: row.touchAt } }));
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
    f.facts = (f.facts || []).concat([{ t: f.orderAt, text: `Another trade of this coin is open: ${other.setup}, since ${new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date(other.orderAt))} Berlin.${cmp} Your call.` }]);
  }
  return out;
}

function run(opts = {}) {
  const now = opts.now || Date.now(), db = new DatabaseSync(T.HISTORY, { readOnly: true }), findings = [];
  try { for (const coin of opts.coins || T.COINS) { try { findings.push(...scan(coin, candlesOf(db, coin, now), now)); } catch (e) { findings.push({ error: `${coin}: ${e.message}` }); } } } finally { db.close(); }
  return { at: now, findings: findings.filter((f) => !f.error), errors: findings.filter((f) => f.error).map((f) => f.error) };
}

if (require.main === module) {
  const a = process.argv.slice(2), get = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : null);
  const res = run({ coins: get("--coins") ? get("--coins").split(",") : undefined, now: get("--now") ? +get("--now") : undefined });
  process.stdout.write(JSON.stringify(res));
}
module.exports = { scan, run, candlesOf };
