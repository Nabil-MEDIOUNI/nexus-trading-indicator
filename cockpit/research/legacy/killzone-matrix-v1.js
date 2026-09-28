#!/usr/bin/env node
// The killzone study: every London, NY AM and NY PM killzone on the 15 coins and every moment inside it where Nexus prints a
// 5m or 15m CHoCH or BOS, with no filter at all. Research only, writes one JSON file.
//   node --max-old-space-size=8000 cockpit/research/killzone-matrix.js [--days 730] [--out <file>]
// Candles come from the backtest cache (cockpit/data/cache). Everything is read on candles closed at the moment itself.
//
// Each moment ("m") says what price had done to every Nexus level before the CHoCH / BOS:
//   reversal      it traded beyond a level on the other side and the confirmation closed back inside (swept and reclaimed)
//   continuation  it broke a level in the event's direction and the confirmation closed still beyond it (broke and held)
//   inside        it did neither
// Levels: the previous killzone, the one before it, Asia, the previous day's NY PM, the previous day (PDH / PDL), the previous
// week, the latest equal high / low. The stop is the Nexus protected level: the extreme of the leg that made the break (from the
// broken pivot to the confirmation). The path after the entry (up to 48 hours) keeps how far price went in favour before the
// stop, so any target in R can be scored later. No fees.
// Each killzone ("k") has its map: the gap before the open, which side of the previous killzone it took first and when, whether
// it came back inside, how it ended, and how price moved in the 4 hours after it closed.
const fs = require("fs");
const path = require("path");
const E = require("./engine-2026-09-25-a/market.js");
const S = require("./engine-2026-09-25-a/detector.js");
const K = require("./engine-2026-09-25-a/killzone-compare.js");
const { flag, run } = require("../../tools/cli-flags.js");

const CACHE = path.join(__dirname, "..", "..", "data", "cache");
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, M5 = 5 * MIN, M15 = 15 * MIN, H4 = 4 * HOUR, WEEK = 7 * DAY;
const HORIZON = 48 * HOUR, MIN_RISK = 0.0015;
const TFMS = { m5: M5, m15: M15 };

function cached(coin, tf, days) {
  const re = new RegExp(`^${coin}_${tf}_(\\d+)_(\\d{4}-\\d{2}-\\d{2})\\.json$`);
  const files = fs.readdirSync(CACHE).map((f) => [f, re.exec(f)]).filter(([, m]) => m && +m[1] >= days).sort((a, b) => (a[1][2] < b[1][2] ? 1 : a[1][2] > b[1][2] ? -1 : +a[1][1] - +b[1][1]));
  if (!files.length) throw new Error(`no cached ${coin} ${tf} candles for ${days} days`);
  return JSON.parse(fs.readFileSync(path.join(CACHE, files[0][0]), "utf8")).slice(0, -1); // the newest candle was still forming
}
const rel = (v, dir) => (v == null || v === 0 ? 0 : v === dir ? 1 : -1);
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
// Weekly candles from daily ones (weeks start Monday 00:00 UTC).
function weeksOf(days) {
  const out = [];
  for (const b of days) {
    const start = Math.floor((b.time - 4 * DAY) / WEEK) * WEEK + 4 * DAY, last = out[out.length - 1];
    if (last && last.time === start) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; }
    else out.push({ time: start, open: b.open, high: b.high, low: b.low, close: b.close, volume: 0 });
  }
  return out;
}
// Equal highs and lows like the indicator: 3-bar pivots within 0.1 ATR(200) of the previous pivot, with the time they were known.
function equalLevels(c, size = 3, thr = 0.1, atrLen = 200) {
  const atr = new Array(c.length).fill(null); let rma = null, sum = 0;
  for (let i = 0; i < c.length; i++) {
    const tr = i ? Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close)) : c[i].high - c[i].low;
    if (i < atrLen) { sum += tr; if (i === atrLen - 1) rma = sum / atrLen; } else rma = (rma * (atrLen - 1) + tr) / atrLen;
    atr[i] = i >= atrLen - 1 ? rma : null;
  }
  const out = [], hi = { level: null }, lo = { level: null };
  let leg = 0, prevLeg = 0;
  for (let i = size; i < c.length; i++) {
    let hh = -Infinity, ll = Infinity;
    for (let k = i - size + 1; k <= i; k++) { hh = Math.max(hh, c[k].high); ll = Math.min(ll, c[k].low); }
    if (c[i - size].high > hh) leg = 0; else if (c[i - size].low < ll) leg = 1;
    if (leg !== prevLeg) {
      const p = c[i - size], isLow = leg === 1 && prevLeg === 0, piv = isLow ? lo : hi, level = isLow ? p.low : p.high;
      if (piv.level !== null && atr[i] !== null && Math.abs(piv.level - level) < thr * atr[i]) out.push({ kind: isLow ? "EQL" : "EQH", level: isLow ? Math.min(piv.level, level) : Math.max(piv.level, level), knownAt: c[i].time + M15 });
      piv.level = level;
    }
    prevLeg = leg;
  }
  return out;
}
function lastLabels(ser, i) {
  let hi = null, lo = null;
  for (let k = ser.labels.length - 1; k >= 0 && (!hi || !lo); k--) {
    const l = ser.labels[k]; if (l.confirmedAt > i) continue;
    if (!hi && ["HH", "LH", "High"].includes(l.text)) hi = l.text;
    if (!lo && ["HL", "LL", "Low"].includes(l.text)) lo = l.text;
  }
  return { hi, lo };
}
function lastEvent(st, bars, i, tfMs, tc) {
  for (let k = i; k >= 0 && k > i - 400; k--) if (st[k] && st[k].event) return { kind: st[k].isChoch ? "CHoCH" : "BOS", dir: st[k].dir, hoursAgo: r3((tc - (bars[k].time + tfMs)) / HOUR) };
  return null;
}
// How far price went in favour before the stop was touched (one candle touching both counts the stop), up to `until`.
function pathFrom(m5, k0, entry, stop, dir, until) {
  let fav = 0, k = k0;
  const risk = Math.abs(entry - stop), hit = {};
  for (; k < m5.length && m5[k].time < until; k++) {
    const b = m5[k];
    if (dir === 1 ? b.low <= stop : b.high >= stop) return { fav, stopped: true, end: b.time, last: stop, hit };
    fav = Math.max(fav, dir === 1 ? b.high - entry : entry - b.low);
    for (const R of [1, 1.5, 2.5, 4]) if (hit[R] == null && fav >= R * risk) hit[R] = b.time + M5;
  }
  const last = m5[Math.min(k, m5.length) - 1];
  return { fav, stopped: false, end: last ? last.time + M5 : until, last: last ? last.close : entry, hit };
}

function study(coin, days) {
  const span = days + 1, data = { m5: cached(coin, "5m", span), m15: cached(coin, "15m", span), h1: cached(coin, "1h", span + 60), h4: cached(coin, "4h", span + 60), d: cached(coin, "1d", span + 60) };
  const c = S.prepare(data, { onlyWhen: [], skipWhen: [], gateMode: "none" });
  const from = Date.now() - days * DAY, m5 = data.m5, m15 = data.m15, w = weeksOf(data.d);
  const X = {
    wSw: E.swingStructureSeries(w, 10), wInt: E.internalStructureSeries(w, 1), wEma: E.emaChannelSeries(w),
    dInt: E.internalStructureSeries(data.d, 1), dEma: E.emaChannelSeries(data.d), h1Ema: E.emaChannelSeries(data.h1),
    sw: { m15: E.swingStructureSeries(m15, 10), m5: E.swingStructureSeries(m5, 10) }, eq: equalLevels(m15),
  };
  const idx5 = new Map(m5.map((b, i) => [b.time, i]));
  const G = c.groups, rangeOf = (g) => { let hi = -Infinity, lo = Infinity; for (const b of g.bars) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); } return { hi, lo }; };
  const endOf = (g) => g.bars[g.bars.length - 1].time + M15;
  const firstIdx = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
  const kzRows = [], moments = [];
  let tooTight = 0;
  for (let gi = 0; gi < G.length; gi++) {
    const g = G[gi];
    if (!K.TRADABLE.has(g.sess) || g.prevIdx < 0 || g.bars[0].time < from) continue;
    const t0 = g.bars[0].time, tEnd = endOf(g), P = G[g.prevIdx], pr = rangeOf(P), prng = pr.hi - pr.lo || 1e-12;
    // the levels known at the open, each with a name, for both sides
    const lv0 = S.levelsAt(c, t0), iwp = S.lastClosedIdx(w, WEEK, t0);
    let asia = null, nyPm = null;
    for (let k = gi - 1; k >= 0 && k > gi - 8; k--) { if (!asia && G[k].sess === "Asia") asia = rangeOf(G[k]); if (!nyPm && G[k].sess === "NYPM" && endOf(G[k]) <= t0) nyPm = rangeOf(G[k]); }
    const two = P.prevIdx >= 0 ? rangeOf(G[P.prevIdx]) : null;
    let eqH = null, eqL = null;
    for (const e of X.eq) { if (e.knownAt > t0) break; if (e.kind === "EQH") eqH = e; else eqL = e; }
    const UP = { prevKz: pr.hi, twoBack: two && two.hi, asia: g.sess !== "London" && asia ? asia.hi : null, nyPm: nyPm && nyPm.hi, pd: lv0.pdh, pw: iwp >= 0 ? w[iwp].high : null, eq: eqH ? eqH.level : null };
    const DN = { prevKz: pr.lo, twoBack: two && two.lo, asia: g.sess !== "London" && asia ? asia.lo : null, nyPm: nyPm && nyPm.lo, pd: lv0.pdl, pw: iwp >= 0 ? w[iwp].low : null, eq: eqL ? eqL.level : null };
    // ---- the killzone map
    const prevEnd = endOf(P), gap = m15.slice(firstIdx(m15, prevEnd), firstIdx(m15, t0));
    const open = g.bars[0].open, close = g.bars[g.bars.length - 1].close;
    let firstSide = null, firstAt = null;
    for (const b of g.bars) { if (b.high > pr.hi && b.low < pr.lo) { firstSide = "both in one candle"; firstAt = b.time; break; } if (b.high > pr.hi) { firstSide = "high"; firstAt = b.time; break; } if (b.low < pr.lo) { firstSide = "low"; firstAt = b.time; break; } }
    const sc = K.scenarioAt(G, gi, tEnd - 1, M15), psc = K.scenarioAt(G, g.prevIdx, endOf(P) - 1, M15);
    const iA = firstIdx(m5, tEnd), after = m5.slice(iA, iA + 48);
    const kr = rangeOf(g);
    const took = (lv, side) => (lv == null ? null : side === 1 ? kr.hi > lv : kr.lo < lv);
    kzRows.push({
      coin, day: g.day, sess: g.sess, t0, prevSess: P.sess,
      prevBehavior: psc ? psc.label : null, behavior: sc ? sc.label : null,
      gap: gap.length ? { move: r3((gap[gap.length - 1].close - P.bars[P.bars.length - 1].close) / prng), brokeHigh: gap.some((b) => b.high > pr.hi), brokeLow: gap.some((b) => b.low < pr.lo) } : null,
      openLoc: open > pr.hi ? "above" : open < pr.lo ? "below" : "inside", dayLoc: lv0.pdh == null ? null : open > lv0.pdh ? "above PDH" : open < lv0.pdl ? "below PDL" : "inside",
      firstSide, firstMin: firstAt != null ? Math.round((firstAt - t0) / MIN) : null,
      move: r3((close - open) / prng), range: r3((kr.hi - kr.lo) / prng),
      tookHigh: Object.fromEntries(Object.entries(UP).map(([k, v]) => [k, took(v, 1)])), tookLow: Object.fromEntries(Object.entries(DN).map(([k, v]) => [k, took(v, -1)])),
      after4h: after.length ? r3((after[after.length - 1].close - close) / prng) : null,
      after4hHigh: after.length ? r3((Math.max(...after.map((b) => b.high)) - kr.hi) / prng) : null, after4hLow: after.length ? r3((kr.lo - Math.min(...after.map((b) => b.low))) / prng) : null,
    });
    // ---- every CHoCH / BOS inside the killzone
    for (const Xtf of ["m5", "m15"]) {
      const bars = data[Xtf], st = c.st[Xtf], ms = TFMS[Xtf];
      let runHi = -Infinity, runLo = Infinity;
      for (let i = firstIdx(bars, t0); i < bars.length && bars[i].time < tEnd; i++) {
        const b = bars[i];
        runHi = Math.max(runHi, b.high); runLo = Math.min(runLo, b.low);
        const s = st[i];
        if (!s || !s.event || s.pivotIdx == null) continue;
        const dir = s.dir, tc = b.time + ms, entry = b.close;
        // the protected level: the extreme of the leg from the broken pivot to this candle
        let stop = dir === 1 ? Infinity : -Infinity;
        for (let k = s.pivotIdx; k <= i; k++) stop = dir === 1 ? Math.min(stop, bars[k].low) : Math.max(stop, bars[k].high);
        const risk = (entry - stop) * dir;
        if (!(risk > 0)) continue;
        if (risk / entry < MIN_RISK) { tooTight++; continue; }
        const k0 = idx5.get(tc);
        if (k0 == null) continue;
        // what price did to the levels before this moment
        const against = dir === 1 ? DN : UP, withL = dir === 1 ? UP : DN, ext = dir === 1 ? runLo : runHi, far = dir === 1 ? runHi : runLo;
        const swept = Object.keys(against).filter((k) => against[k] != null && (dir === 1 ? ext < against[k] && entry > against[k] : ext > against[k] && entry < against[k]));
        const held = Object.keys(withL).filter((k) => withL[k] != null && (dir === 1 ? far > withL[k] && entry > withL[k] : far < withL[k] && entry < withL[k]));
        const heldAtOpen = held.filter((k) => (dir === 1 ? g.bars[0].open > withL[k] : g.bars[0].open < withL[k]));
        const kind = swept.length && held.length ? "both" : swept.length ? "reversal" : held.length ? "continuation" : "inside";
        const f = S.factsAt(c, Xtf, i, tc);
        if (!f) continue;
        const iw = S.lastClosedIdx(w, WEEK, tc), id = S.lastClosedIdx(data.d, DAY, tc), i1 = S.lastClosedIdx(data.h1, HOUR, tc), i4 = S.lastClosedIdx(data.h4, H4, tc);
        const i15 = S.lastClosedIdx(m15, M15, tc), i5 = S.lastClosedIdx(m5, M5, tc);
        const at = (ser, j, key) => (j >= 0 && ser[j] ? ser[j][key] : null);
        const p = pathFrom(m5, k0, entry, stop, dir, tc + HORIZON);
        const sc2 = K.scenarioAt(G, gi, tc, M15);
        moments.push({
          coin, day: g.day, sess: g.sess, t: tc, min: Math.round((tc - t0) / MIN), tf: Xtf, ev: s.isChoch ? "CHoCH" : "BOS", dir, kind, swept, held,
          kzSoFar: sc2 ? sc2.label : null, prevBehavior: psc ? psc.label : null,
          heldAtOpen, nyHour: (new Date(tc).getUTCHours() - E.nyOffsetHours(tc) + 24) % 24,
          hitH: Object.fromEntries(Object.entries(p.hit).map(([R, t]) => [R, r3((t - tc) / HOUR)])), stopH: p.stopped ? r3((p.end - tc) / HOUR) : null,
          entry, riskPct: r3((risk / entry) * 100), fav: r3(p.fav / risk), stopped: p.stopped, lastR: r3(((p.last - entry) * dir) / risk), endH: r3((p.end - tc) / HOUR),
          // where the levels in the trade direction sit, in R (possible targets)
          lvR: Object.fromEntries(Object.entries(withL).filter(([, v]) => v != null && (v - entry) * dir > 0).map(([k, v]) => [k, r3(((v - entry) * dir) / risk)])),
          b: {
            wSw: rel(at(X.wSw, iw, "bias"), dir), wInt: rel(at(X.wInt, iw, "state"), dir), wEma: rel(at(X.wEma, iw, "state"), dir),
            dSw: rel(f.dSw, dir), dInt: rel(at(X.dInt, id, "state"), dir), dEma: rel(at(X.dEma, id, "state"), dir),
            h4Sw: rel(f.h4Sw, dir), h4Int: rel(f.h4Int, dir), h4Ema: rel(f.ema4h, dir),
            h1Sw: rel(f.h1Sw, dir), h1Int: rel(f.h1Int, dir), h1Ema: rel(at(X.h1Ema, i1, "state"), dir),
            m15Sw: rel(at(X.sw.m15, i15, "bias"), dir), m15Int: rel(f.int15, dir), m15Ema: rel(f.ema15, dir),
            m5Sw: rel(at(X.sw.m5, i5, "bias"), dir), m5Int: rel(f.int5, dir), m5Ema: rel(f.ema5, dir),
          },
          lab: { d: lastLabels(c.sw.d, id), h1: lastLabels(c.sw.h1, i1), m15: lastLabels(X.sw.m15, i15) },
          ev1h: i1 >= 0 ? lastEvent(c.st.h1, data.h1, i1, HOUR, tc) : null, ev4h: i4 >= 0 ? lastEvent(c.st.h4, data.h4, i4, H4, tc) : null,
          rsiCross: f.rsi != null && f.rsiPrev != null && (dir === 1 ? f.rsiPrev < 50 && f.rsi >= 50 : f.rsiPrev > 50 && f.rsi <= 50),
          rsi: r3(f.rsi), volBack: r3(dir === 1 ? f.volBackLong : f.volBackShort), er4h: r3(f.er4h), volRank: r3(f.volRank),
        });
      }
    }
  }
  return { kzRows, moments, tooTight };
}

async function main() {
  const argv = process.argv.slice(2);
  const days = flag(argv, "days", 730, { type: "int", min: 30, max: 1500 });
  const out = flag(argv, "out", path.join(require("os").tmpdir(), "killzone-study.json"));
  const all = { days, builtAt: new Date().toISOString(), engineVersion: S.ENGINE_VERSION, k: [], m: [], tooTight: 0 };
  for (const coin of E.WATCHLIST) {
    const r = study(coin, days);
    all.k.push(...r.kzRows); all.m.push(...r.moments); all.tooTight += r.tooTight;
    console.error(`${coin}: ${r.kzRows.length} killzones, ${r.moments.length} moments (${r.tooTight} stops under 0.15%)`);
  }
  fs.writeFileSync(out, JSON.stringify(all));
  console.error(`written ${out}: ${all.k.length} killzones, ${all.m.length} moments, ${all.tooTight} skipped for a stop under 0.15%`);
}

if (require.main === module) run(main, { name: "killzone_study" });
module.exports = { pathFrom, equalLevels, weeksOf, study };
