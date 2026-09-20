#!/usr/bin/env node
// Builds the candidate table: every 5m and 15m structure break (CHoCH or BOS) that closes inside London, NY AM or NY PM,
// for the 15 watchlist coins on the cached Binance candles. Each row carries features known at the candle close
// (closed candles only) and the gross result of 5 stop styles x 3 reward sizes, so any rule can be scored later at any fee.
//   node research/build_dataset.js               all coins
//   node research/build_dataset.js --coins BTC,ETH
// Output: scanner/.cache/research/candidates.bin and candidates.json (gitignored).

const E = require("../engine.js");
const S = require("../setups.js");
const K = require("../killzones.js");
const L = require("./lib.js");

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const COINS = opt("coins", E.WATCHLIST.join(",")).split(",");
const DAYS = +opt("days", 700);
// hold: "same-day" (default) closes an unresolved trade at 16:00 New York the same day, the no overnight rule. "48" holds up to 48 hours like the old backtests.
const HOLD = opt("hold", "same-day");
const NAME = opt("name", "candidates");
const MS = S.TF_MS, M15 = MS.m15, HOUR = 3600000, DAY = 86400000;
const RRS = [1.5, 2, 3], STOPS = ["kz", "leg", "atr1", "atr15", "atr2"], BUF = 0.0005, HOLD_H = 48;
const ATR_MULT = { atr1: 1, atr15: 1.5, atr2: 2 };
const SCEN = { "just opened": 0, "inside previous range": 1, "swept high, back inside": 2, "swept low, back inside": 3, "broke high, holding": 4, "broke low, holding": 5, "both sides": 6 };
const SESS = { London: 0, NYAM: 1, NYPM: 2 };

const firstIdxAtOrAfter = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const sign = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);
const weekKey = (t) => Math.floor((Math.floor(t / DAY) + 3) / 7);

// Everything that depends on the coin's own candles and not on a single event.
function prepareCoin(coin) {
  const data = L.loadCoin(coin, DAYS);
  const c = S.prepare(data, {});
  const m15 = data.m15, n = m15.length;
  const atr = new Float64Array(n), tr = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const b = m15[i], pc = i ? m15[i - 1].close : b.open;
    tr[i] = Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
    atr[i] = i < 14 ? tr[i] : (atr[i - 1] * 13 + tr[i]) / 14;
  }
  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + atr[i];
  const atrMean7d = (i) => (cum[i + 1] - cum[Math.max(0, i - 671)]) / (i + 1 - Math.max(0, i - 671));
  // New York day: high, low and the midnight open so far. Week (Monday 00:00 UTC): high and low so far.
  const dayHi = new Float64Array(n), dayLo = new Float64Array(n), tdo = new Float64Array(n), wkHi = new Float64Array(n), wkLo = new Float64Array(n);
  let curDay = null, hi = 0, lo = 0, open = 0, sawMidnight = false, curWk = null, wh = 0, wl = 0;
  for (let i = 0; i < n; i++) {
    const b = m15[i], off = E.nyOffsetHours(b.time), local = b.time - off * HOUR, dk = Math.floor(local / DAY), tod = local - dk * DAY;
    if (dk !== curDay) { curDay = dk; hi = b.high; lo = b.low; open = b.open; sawMidnight = tod === 0; } else { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); if (!sawMidnight && tod === 0) { open = b.open; sawMidnight = true; } }
    dayHi[i] = hi; dayLo[i] = lo; tdo[i] = open;
    const wk = weekKey(b.time);
    if (wk !== curWk) { curWk = wk; wh = b.high; wl = b.low; } else { wh = Math.max(wh, b.high); wl = Math.min(wl, b.low); }
    wkHi[i] = wh; wkLo[i] = wl;
  }
  // Weekly candles from the Daily ones, so the previous complete week is known.
  const weeks = [];
  for (const d of data.d) {
    const k = weekKey(d.time), w = weeks[weeks.length - 1];
    if (w && w.k === k) { w.high = Math.max(w.high, d.high); w.low = Math.min(w.low, d.low); w.close = d.close; } else weeks.push({ k, start: d.time, open: d.open, high: d.high, low: d.low, close: d.close });
  }
  const groupInfo = new Map();
  const info = (gi) => {
    let r = groupInfo.get(gi);
    if (r) return r;
    const g = c.groups[gi], P = g.prevIdx >= 0 ? c.groups[g.prevIdx] : null;
    r = { g, P };
    if (P) {
      r.ph = -Infinity; r.pl = Infinity;
      for (const b of P.bars) { r.ph = Math.max(r.ph, b.high); r.pl = Math.min(r.pl, b.low); }
      r.pOpen = P.bars[0].open; r.pClose = P.bars[P.bars.length - 1].close;
      const PP = P.prevIdx >= 0 ? c.groups[P.prevIdx] : null;
      if (PP) { r.ppHigh = -Infinity; r.ppLow = Infinity; for (const b of PP.bars) { r.ppHigh = Math.max(r.ppHigh, b.high); r.ppLow = Math.min(r.ppLow, b.low); } }
    }
    groupInfo.set(gi, r);
    return r;
  };
  const byKey = new Map();
  c.groups.forEach((g, gi) => byKey.set(g.key, gi));
  return { coin, data, c, atr, atrMean7d, dayHi, dayLo, tdo, wkHi, wkLo, weeks, info, byKey };
}

// Gross R of each reward size for one entry and stop. The stop is checked first inside a candle. No result inside 48 hours: marked at the last close.
function simulate(bars, i, dir, entry, stop, endIdx) {
  const risk = Math.abs(entry - stop), end = Math.min(bars.length - 1, endIdx);
  const out = [NaN, NaN, NaN];
  let open = 3;
  for (let k = i + 1; k <= end && open; k++) {
    const b = bars[k];
    if (dir === 1 ? b.low <= stop : b.high >= stop) { for (let r = 0; r < 3; r++) if (Number.isNaN(out[r])) out[r] = -1; open = 0; break; }
    for (let r = 0; r < 3; r++) if (Number.isNaN(out[r]) && (dir === 1 ? b.high >= entry + RRS[r] * risk : b.low <= entry - RRS[r] * risk)) { out[r] = RRS[r]; open--; }
  }
  if (open) { const mtm = Math.max(-1, ((bars[end].close - entry) * dir) / risk); for (let r = 0; r < 3; r++) if (Number.isNaN(out[r])) out[r] = Math.min(mtm, RRS[r] - 0.001); }
  return out;
}

function buildCoin(P, btc, coinId, rows) {
  const { c, data, atr, atrMean7d, dayHi, dayLo, tdo, wkHi, wkLo, weeks, info } = P;
  const cnt = new Map();
  for (const X of ["m15", "m5"]) {
    const bars = data[X], st = c.st[X], ms = MS[X];
    for (let i = 200; i < bars.length - 2; i++) {
      if (!st[i].event) continue;
      const b = bars[i], sess = E.sessionOf(b.time);
      if (!K.TRADABLE.has(sess)) continue;
      const gi = c.groupOfBar.get(Math.floor(b.time / M15) * M15);
      if (gi === undefined) continue;
      const gI = info(gi);
      if (!gI.P || gI.g.sess !== sess) continue;
      const evDir = st[i].dir, tc = b.time + ms, entry = b.close;
      const offNy = E.nyOffsetHours(b.time), localNy = b.time - offNy * HOUR, endUtc = Math.floor(localNy / DAY) * DAY + 16 * HOUR + offNy * HOUR;
      const endIdx = HOLD === "48" ? i + Math.round((48 * HOUR) / ms) : firstIdxAtOrAfter(bars, endUtc - ms + 1) - 1;
      if (endIdx <= i) continue;
      // every break gives two candidate trades: with the break (counter 0) and against it (counter 1). All features are relative to the trade direction.
      for (const dirSign of [1, -1]) {
      const dir = evDir * dirSign, counter = dirSign === 1 ? 0 : 1;
      const d = data, id = S.lastClosedIdx(d.d, MS.d, tc), i4 = S.lastClosedIdx(d.h4, MS.h4, tc), i1 = S.lastClosedIdx(d.h1, MS.h1, tc);
      const i15 = X === "m15" ? i : S.lastClosedIdx(d.m15, M15, tc), i5 = X === "m5" ? i : S.lastClosedIdx(d.m5, MS.m5, tc);
      if (id < 30 || i4 < 30 || i1 < 30 || i15 < 30 || i5 < 30) continue;
      const A = atr[i15];
      if (!(A > 0)) continue;
      // the killzone so far
      const gs = firstIdxAtOrAfter(bars, gI.g.bars[0].time);
      let kzHi = -Infinity, kzLo = Infinity;
      for (let j = gs; j <= i; j++) { kzHi = Math.max(kzHi, bars[j].high); kzLo = Math.min(kzLo, bars[j].low); }
      const { ph, pl } = gI;
      const pierceLow = kzLo < pl, pierceHigh = kzHi > ph;
      const pierceOpp = dir === 1 ? pierceLow : pierceHigh, pierceSame = dir === 1 ? pierceHigh : pierceLow;
      const closeBack = dir === 1 ? entry > pl : entry < ph, holdSame = dir === 1 ? entry > ph : entry < pl;
      const depthAtr = pierceOpp ? (dir === 1 ? pl - kzLo : kzHi - ph) / A : 0;
      const contDepthAtr = pierceSame ? (dir === 1 ? kzHi - ph : pl - kzLo) / A : 0;
      const scen = K.scenarioAt(c.groups, gi, tc, M15);
      // stops
      let leg = dir === 1 ? Infinity : -Infinity;
      for (let j = Math.max(0, i - 19); j <= i; j++) leg = dir === 1 ? Math.min(leg, bars[j].low) : Math.max(leg, bars[j].high);
      let leg12 = dir === 1 ? Infinity : -Infinity;
      for (let j = Math.max(0, i - 11); j <= i; j++) leg12 = dir === 1 ? Math.min(leg12, bars[j].low) : Math.max(leg12, bars[j].high);
      const stopPx = {
        kz: dir === 1 ? kzLo * (1 - BUF) : kzHi * (1 + BUF),
        leg: dir === 1 ? leg * (1 - BUF) : leg * (1 + BUF),
      };
      for (const k of ["atr1", "atr15", "atr2"]) stopPx[k] = entry - dir * ATR_MULT[k] * A;
      // levels and room
      const lv = S.levelsAt(c, tc), dBar = d.d[id];
      const wIdx = (() => { let lo = 0, hi = weeks.length - 1, a = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (weeks[m].start <= tc) { a = m; lo = m + 1; } else hi = m - 1; } return a; })();
      const pw = wIdx >= 1 ? weeks[wIdx - 1] : null;
      const cands = [lv.pdh, lv.pdl, lv.p4h, lv.p4l, ph, pl, gI.ppHigh, gI.ppLow].filter((v) => Number.isFinite(v) && (v - entry) * dir > 0);
      const room = cands.length ? Math.min(...cands.map((v) => Math.abs(v - entry))) : 5 * A;
      const disc = (pos) => (dir === 1 ? 1 - pos : pos);
      const rangePos = (h, l) => (h > l ? (entry - l) / (h - l) : 0.5);
      let h24 = -Infinity, l24 = Infinity;
      for (let j = Math.max(0, i15 - 95); j <= i15; j++) { h24 = Math.max(h24, d.m15[j].high); l24 = Math.min(l24, d.m15[j].low); }
      let h4h = -Infinity, h4l = Infinity;
      for (let j = Math.max(0, i4 - 29); j <= i4; j++) { h4h = Math.max(h4h, d.h4[j].high); h4l = Math.min(h4l, d.h4[j].low); }
      // volume, leg size, EMA
      let vs = 0;
      for (let j = Math.max(0, i - 20); j < i; j++) vs += bars[j].volume;
      const volRel = i > 0 ? bars[i].volume / Math.max(1e-9, vs / Math.min(20, i)) : 1;
      const e15 = c.ema.m15[i15], e15b = c.ema.m15[Math.max(0, i15 - 6)];
      // cross-asset: BTC at the same moment
      const bi15 = S.lastClosedIdx(btc.data.m15, M15, tc), bi1 = S.lastClosedIdx(btc.data.h1, MS.h1, tc);
      let btcKz = 0;
      const bgi = btc.byKey.get(gI.g.key);
      if (bgi !== undefined && bi15 >= 0) { const bg = btc.c.groups[bgi], bo = bg.bars[0].open; btcKz = sign(btc.data.m15[bi15].close - bo); }
      const ck = gi + "|" + X + "|" + dir + "|" + counter;
      const nPrior = cnt.get(ck) || 0;
      cnt.set(ck, nPrior + 1);
      const local = b.time - E.nyOffsetHours(b.time) * HOUR, dowNy = new Date(local).getUTCDay();
      const row = {
        coin: coinId, counter, x: X === "m15" ? 1 : 0, timeH: Math.floor(tc / HOUR), tcMin: Math.floor(tc / 60000), dir, sess: SESS[sess], bos: st[i].isChoch ? 0 : 1,
        day: Math.floor(local / DAY), month: Math.floor(local / DAY / 30.4375), group: coinId * 1e7 + gi, dow: dowNy, minsIn: (tc - gI.g.bars[0].time) / 60000, nPrior,
        // Nexus: 1 means it supports the trade
        dSw: c.sw.d[id].bias * dir, h4Sw: c.sw.h4[i4].bias * dir, h1Sw: c.sw.h1[i1].bias * dir, h4Int: c.st.h4[i4].state * dir, h1Int: c.st.h1[i1].state * dir,
        ema15: e15.state * dir, ema5: c.ema.m5[i5].state * dir, ema4h: c.ema.h4[i4].state * dir, int15: c.st.m15[i15].state * dir, int5: c.st.m5[i5].state * dir,
        emaSpread: ((e15.fast - e15.slow) / A) * dir, emaSlope: (((e15.fast - e15.slow) - (e15b.fast - e15b.slow)) / A) * dir,
        // killzone against the one before
        scen: SCEN[scen ? scen.label : "just opened"], pierceOpp: +pierceOpp, pierceSame: +pierceSame, closeBack: +closeBack, holdSame: +holdSame,
        depthAtr, contDepthAtr, pRangeAtr: (ph - pl) / A, pDir: sign(gI.pClose - gI.pOpen) * dir, pCloseLoc: dir === 1 ? (gI.pClose - pl) / (ph - pl) : (ph - gI.pClose) / (ph - pl),
        kzRangeAtr: (kzHi - kzLo) / A, entryInPrev: dir === 1 ? (entry - pl) / (ph - pl) : (ph - entry) / (ph - pl),
        // daily bias, levels, premium and discount (higher discount = better place for this direction)
        pdDir: sign(dBar.close - dBar.open) * dir, pwDir: pw ? sign(pw.close - pw.open) * dir : 0,
        pdDisc: disc(rangePos(lv.pdh, lv.pdl)), pwDisc: pw ? disc(rangePos(pw.high, pw.low)) : 0.5, dr24Disc: disc(rangePos(h24, l24)), h4rDisc: disc(rangePos(h4h, h4l)),
        tdoDisc: ((dir === 1 ? tdo[i15] - entry : entry - tdo[i15]) / A),
        pdSwept: dir === 1 ? +(dayLo[i15] < lv.pdl) : +(dayHi[i15] > lv.pdh), pwSwept: pw ? (dir === 1 ? +(wkLo[i15] < pw.low) : +(wkHi[i15] > pw.high)) : 0,
        dayRangeAtr: (dayHi[i15] - dayLo[i15]) / A, pdRangeAtr: (lv.pdh - lv.pdl) / A, roomPct: room / entry, roomAtr: room / A,
        // volatility and shape
        atrPct: A / entry, volRatio: A / atrMean7d(i15), volRel, legAtr: (Math.abs(entry - leg12)) / A, bodyAtr: Math.abs(b.close - b.open) / A,
        // BTC
        btcEma15: c === btc.c ? e15.state * dir : btc.c.ema.m15[bi15].state * dir, btcH1: bi1 >= 30 ? btc.c.sw.h1[bi1].bias * dir : 0, btcKz: btcKz * dir,
      };
      // pullback entry: a limit order at 50 percent of the last 12 candle leg, valid for 12 candles, same stop rules measured from the limit price.
      const legSize = Math.abs(entry - leg12), limit = entry - dir * 0.5 * legSize;
      let fillIdx = -1;
      if (legSize > 0) for (let j = i + 1; j <= Math.min(endIdx, i + 12); j++) if (dir === 1 ? bars[j].low <= limit : bars[j].high >= limit) { fillIdx = j; break; }
      for (const sn of ["kz", "leg", "atr15"]) {
        const stop = sn === "atr15" ? limit - dir * 1.5 * A : stopPx[sn], risk = (limit - stop) * dir;
        const bad = fillIdx < 0 || !(risk > 0);
        row["pf_" + sn] = fillIdx < 0 ? 0 : 1;
        row["pr_" + sn] = bad ? NaN : risk / limit;
        if (bad) { RRS.forEach((rr, ri) => { row[`pg_${sn}_${ri}`] = NaN; }); continue; }
        const fb = bars[fillIdx];
        if (dir === 1 ? fb.low <= stop : fb.high >= stop) { RRS.forEach((rr, ri) => { row[`pg_${sn}_${ri}`] = -1; }); continue; }
        const g = simulate(bars, fillIdx, dir, limit, stop, endIdx);
        RRS.forEach((rr, ri) => { row[`pg_${sn}_${ri}`] = g[ri]; });
      }
      STOPS.forEach((sn, si) => {
        const stop = stopPx[sn], risk = (entry - stop) * dir;
        if (!(risk > 0)) { row["r_" + sn] = NaN; RRS.forEach((rr, ri) => { row[`g_${sn}_${ri}`] = NaN; }); return; }
        row["r_" + sn] = risk / entry;
        const g = simulate(bars, i, dir, entry, stop, endIdx);
        RRS.forEach((rr, ri) => { row[`g_${sn}_${ri}`] = g[ri]; });
      });
      rows.push(row);
      }
    }
  }
}

(async () => {
  const t0 = Date.now();
  console.log("loading BTC first for the cross-asset features");
  const btc = prepareCoin("BTC");
  const rows = [];
  for (const coin of COINS) {
    const P = coin === "BTC" ? btc : prepareCoin(coin);
    const before = rows.length;
    buildCoin(P, btc, E.WATCHLIST.indexOf(coin), rows);
    console.log(coin.padEnd(5), rows.length - before, "candidates", ((Date.now() - t0) / 1000).toFixed(0) + "s");
  }
  const names = Object.keys(rows[0]), cols = {};
  for (const nme of names) cols[nme] = rows.map((r) => r[nme]);
  // one time order across coins so groups and walk-forward folds are simple
  const order = rows.map((_, i) => i).sort((a, b) => rows[a].tcMin - rows[b].tcMin || rows[a].coin - rows[b].coin);
  for (const nme of names) cols[nme] = order.map((i) => cols[nme][i]);
  L.saveTable(NAME, cols);
  console.log("saved", rows.length, "rows,", names.length, "columns to", L.DATA_DIR);
})();
