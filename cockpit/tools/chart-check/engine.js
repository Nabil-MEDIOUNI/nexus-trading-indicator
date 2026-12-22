"use strict";
// An independent reading of nexus.pine and liquidity.pine. Candles are [t, o, h, l, c, v]. Line numbers name the Pine.
const MIN = 60000, H = 60 * MIN, D = 24 * H;
const TF = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": H, "4h": 4 * H, "1d": D, "1w": 7 * D, "1M": 0 };
const MONDAY = 4 * D; // 5 January 1970
function blockStart(t, tf) {
  if (tf === "1M") { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); }
  if (tf === "1w") return Math.floor((t - MONDAY) / (7 * D)) * 7 * D + MONDAY;
  return Math.floor(t / TF[tf]) * TF[tf];
}
function blockEnd(t, tf) {
  const s = blockStart(t, tf);
  if (tf === "1M") { const d = new Date(s); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); }
  return s + TF[tf];
}
function aggregate(small, tf) {
  const out = [];
  for (const c of small) {
    const s = blockStart(c[0], tf), b = out[out.length - 1];
    if (!b || b[0] !== s) out.push([s, c[1], c[2], c[3], c[4], c[5]]);
    else { b[2] = Math.max(b[2], c[2]); b[3] = Math.min(b[3], c[3]); b[4] = c[4]; b[5] += c[5]; }
  }
  return out;
}

const hiLabel = (p, piv, ref) => piv == null ? "High" : p <= piv ? "LH" : ref == null ? "High" : p > ref ? "HH" : "High";
const loLabel = (p, piv, ref) => piv == null ? "Low" : p >= piv ? "HL" : ref == null ? "Low" : p < ref ? "LL" : "Low";
const labBias = (l) => l === "HH" || l === "HL" || l === "High" ? 1 : l === "LH" || l === "LL" || l === "Low" ? -1 : 0;
const brkBias = (l) => l === "HH" || l === "High" ? 1 : l === "LL" || l === "Low" ? -1 : 0;
// f_ms_state (290 to 386) and f_swing_structure_bias (436 to 455)
function structure(bars, len) {
  let trend = 1, rH = null, rHt = null, rL = null, rLt = null, hp = null, ht = null, lp = null, lt = null, hr = null, lr = null;
  let lastHi = "", lastLo = "", bias = 0, live = null;
  const events = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i], was = trend;
    let up = false, dn = false;
    if (i >= len - 1) {
      up = dn = true;
      for (let k = i - len + 1; k < i; k++) { if (bars[k][2] > b[2]) up = false; if (bars[k][3] < b[3]) dn = false; }
    }
    if (trend === 1 && dn) trend = -1; else if (trend === -1 && up) trend = 1;
    const flip = i > 0 && trend !== was;
    if (trend === 1 && (flip || rH == null || b[2] > rH)) { rH = b[2]; rHt = b[0]; }
    if (trend === -1 && (flip || rL == null || b[3] < rL)) { rL = b[3]; rLt = b[0]; }
    if (flip && trend === -1) {
      const l = hiLabel(rH, hp, hr);
      if (l === "High") { hr = rH; lr = null; } else if (l === "HH") hr = rH;
      events.push({ i, at: b[0], high: true, y: rH, t: rHt, y0: lp, t0: lt, text: l });
      hp = rH; ht = rHt; lastHi = l;
    } else if (flip) {
      const l = loLabel(rL, lp, lr);
      if (l === "Low") { lr = rL; hr = null; } else if (l === "LL") lr = rL;
      events.push({ i, at: b[0], high: false, y: rL, t: rLt, y0: hp, t0: ht, text: l });
      lp = rL; lt = rLt; lastLo = l;
    }
    live = null;
    if (trend === -1 && ht != null) live = { high: false, y0: hp, t0: ht, y: rL, t: rLt, text: loLabel(rL, lp, lr) };
    else if (trend === 1 && lt != null) live = { high: true, y0: lp, t0: lt, y: rH, t: rHt, text: hiLabel(rH, hp, hr) };
    const lb = live ? brkBias(live.text) : 0;
    const hb = labBias(trend === 1 && live ? live.text : lastHi), ob = labBias(trend === -1 && live ? live.text : lastLo);
    if (lb) bias = lb; else if (hb && hb === ob) bias = hb;
  }
  return { events, live, bias, trend };
}
// f_market_structure_dir (195 to 226) and the kept breaks (584 to 614)
function breaks(bars, len = 1, max = 2) {
  let uv = null, ui = 0, lv = null, li = 0, uc = false, lc = false, os = 0;
  let list = [];
  for (let i = 0; i < bars.length; i++) {
    const uv0 = uv, lv0 = lv, c = bars[i][4], c0 = i ? bars[i - 1][4] : null;
    if (i >= 2 * len) {
      const p = i - len; let hi = true, lo = true;
      for (let k = p - len; k <= i; k++) {
        if (k === p) continue;
        if (k < p ? bars[k][2] > bars[p][2] : bars[k][2] >= bars[p][2]) hi = false;
        if (k < p ? bars[k][3] < bars[p][3] : bars[k][3] <= bars[p][3]) lo = false;
      }
      if (hi) { uv = bars[p][2]; ui = p; uc = false; }
      if (lo) { lv = bars[p][3]; li = p; lc = false; }
    }
    const bull = uv != null && uv0 != null && c > uv && c0 <= uv0 && !uc;
    const bear = lv != null && lv0 != null && c < lv && c0 >= lv0 && !lc;
    let prev = 0;
    if (bull) { prev = os; uc = true; os = 1; }
    if (bear) { if (bull) prev = 1; else prev = os; lc = true; os = -1; }
    if (bull) list.push({ dir: 1, t1: bars[ui][0], t2: bars[i][0], y: uv, choch: (bear ? 1 : prev) === -1, tl: bars[Math.floor((i + ui) / 2)][0], tl2: bars[Math.ceil((i + ui) / 2)][0] });
    if (bear) list.push({ dir: -1, t1: bars[li][0], t2: bars[i][0], y: lv, choch: prev === 1, tl: bars[Math.floor((i + li) / 2)][0], tl2: bars[Math.ceil((i + li) / 2)][0] });
    if (list.length > max) {
      let k = list.length - 1; while (k >= 0 && !list[k].choch) k--;
      const keep = k >= 0 ? Math.max(max, list.length - k) : max;
      if (list.length > keep) list = list.slice(list.length - keep);
    }
  }
  return { os, list };
}
function ema(bars, n) {
  const a = 2 / (n + 1), out = []; let e = null;
  for (const b of bars) { e = e == null ? b[4] : a * b[4] + (1 - a) * e; out.push(e); }
  return out;
}
function emaState(bars) {
  if (!bars.length) return 0;
  const s = ema(bars, 14).at(-1), f = ema(bars, 8).at(-1), c = bars.at(-1)[4];
  return f > s && c > f && c > s ? 1 : f < s && c < f && c < s ? -1 : 0;
}
// New York clock, from the IANA rules
const nyFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", hour: "2-digit", minute: "2-digit" });
const nyHour = new Map();
function nyMinute(t) {
  const h = Math.floor(t / H);
  if (!nyHour.has(h)) { const p = nyFmt.formatToParts(new Date(h * H)); nyHour.set(h, +p.find((x) => x.type === "hour").value); }
  return nyHour.get(h) * 60 + Math.floor((t - h * H) / MIN);
}
const SESSIONS = [["Asia", "Asia", 1200, 1440], ["London", "London", 120, 300], ["NYAM", "New York AM", 570, 660], ["NYLunch", "New York Lunch", 720, 780], ["NYPM", "New York PM", 810, 960]];
const inSession = (t, s) => { const m = nyMinute(t); return m >= s[2] && m < s[3]; };
// ses_process (638 to 734)
function sessions(bars) {
  const boxes = [], lines = [];
  for (const s of SESSIONS) {
    let on = false; const bx = [], ln = [];
    for (const b of bars) {
      const t = b[0], a = inSession(t, s);
      if (a && !on) {
        bx.unshift({ key: s[0], t1: t, t2: t, top: b[2], bottom: b[3] });
        ln.unshift({ hi: { key: s[0], kind: "high", t1: t, t2: t, y: b[2] }, lo: { key: s[0], kind: "low", t1: t, t2: t, y: b[3] }, hOk: true, lOk: true });
        if (bx.length > 80) bx.pop();
        if (ln.length > 3) ln.pop();
      }
      on = a;
      const L = ln[0];
      if (!L) continue;
      if (a) {
        if (b[2] > L.hi.y) L.hi = { ...L.hi, y: b[2], t1: t, t2: t }; else L.hi.t2 = t;
        if (b[3] < L.lo.y) L.lo = { ...L.lo, y: b[3], t1: t, t2: t }; else L.lo.t2 = t;
        bx[0].top = Math.max(bx[0].top, b[2]); bx[0].bottom = Math.min(bx[0].bottom, b[3]); bx[0].t2 = t;
      } else {
        if (L.hOk) L.hi.t2 = t;
        if (L.hOk && b[2] >= L.hi.y) L.hOk = false;
        if (L.lOk) L.lo.t2 = t;
        if (L.lOk && b[3] <= L.lo.y) L.lOk = false;
      }
    }
    boxes.push(...bx); for (const x of ln) lines.push(x.hi, x.lo);
  }
  return { boxes, lines };
}
// levels_drawLevels (850 to 885): the higher candle before the one the last bar is in
function periodLevels(bars, tf, higher) {
  const want = [];
  const sec = { "1m": 1, "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 }[tf] || 1e9;
  if (sec <= 60) want.push(["P4H", "4h"]);
  if (sec <= 240) want.push(["PD", "1d"]);
  if (tf === "1d") want.push(["PW", "1w"]);
  const last = bars.at(-1)[0], out = [];
  for (const [name, h] of want) {
    const cur = blockStart(last, h), prev = higher[h].filter((c) => c[0] < cur).at(-1);
    if (!prev) continue;
    const inside = bars.filter((b) => b[0] >= prev[0] && b[0] < cur);
    let hi = null, lo = null;
    for (const b of inside) { if (!hi || b[2] > hi[2]) hi = b; if (!lo || b[3] < lo[3]) lo = b; }
    out.push({ text: name + "H", y: prev[2], t1: hi ? hi[0] : null }, { text: name + "L", y: prev[3], t1: lo ? lo[0] : null });
  }
  return out;
}
function atr(bars, n) {
  const out = []; let s = 0, r = null;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i], p = i ? bars[i - 1][4] : null;
    const tr = p == null ? b[2] - b[3] : Math.max(b[2] - b[3], Math.abs(b[2] - p), Math.abs(b[3] - p));
    if (i < n) { s += tr; if (i === n - 1) r = s / n; } else r = (r * (n - 1) + tr) / n;
    out.push(i >= n - 1 ? r : null);
  }
  return out;
}
// levels_leg and levels_getCurrentStructure (793 to 846)
function equals(bars, size = 3, k = 0.1) {
  const a = atr(bars, 200); let leg = 0, H0 = null, L0 = null; const all = [];
  for (let i = 0; i < bars.length; i++) {
    const was = leg;
    if (i >= size) {
      let mh = -Infinity, ml = Infinity;
      for (let j = i - size + 1; j <= i; j++) { mh = Math.max(mh, bars[j][2]); ml = Math.min(ml, bars[j][3]); }
      const p = bars[i - size];
      if (p[2] > mh) leg = 0; else if (p[3] < ml) leg = 1;
    }
    if (i === 0 || leg === was) continue;
    const p = i - size, low = leg === 1, y = low ? bars[p][3] : bars[p][2], q = low ? L0 : H0;
    if (q && a[i] != null) {
      const gap = Math.abs(q.y - y), lim = k * a[i];
      if (gap < lim * 1.05) all.push({ text: low ? "EQL" : "EQH", t1: bars[q.i][0], y1: q.y, t2: bars[p][0], y2: y, tl: bars[Math.round((q.i + p) / 2)][0], hit: gap < lim, close: Math.abs(gap - lim) < 0.05 * lim });
    }
    if (low) L0 = { i: p, y }; else H0 = { i: p, y };
  }
  return all;
}
// liquidity.pine
function liquidity(bars, len = 14) {
  const all = [];
  for (const high of [true, false]) {
    let cur = null;
    for (let n = 0; n < bars.length; n++) {
      let piv = false; const p = n - len;
      if (n >= 2 * len) {
        piv = true;
        for (let j = p - len; j <= n && piv; j++) {
          if (j === p) continue;
          const d = high ? bars[j][2] - bars[p][2] : bars[p][3] - bars[j][3];
          if (j < p ? d > 0 : d >= 0) piv = false;
        }
      }
      if (piv) {
        const b = bars[p];
        if (cur && cur.cross == null) cur.end = p;
        const body = high ? Math.max(b[1], b[4]) : Math.min(b[1], b[4]);
        cur = { high, i: p, t: b[0], y: high ? b[2] : b[3], top: high ? b[2] : body, bottom: high ? body : b[3], n: 0, vol: 0, cross: null, end: null, live: true };
        all.push(cur);
        if (all.length > 1) for (const x of all) if (x !== cur && x.high === high) x.live = false;
        continue;
      }
      if (!cur) continue;
      const q = bars[p];
      if (q[3] < cur.top && q[2] > cur.bottom) { cur.n++; cur.vol += q[5]; }
      if (cur.cross == null && (high ? bars[n][4] > cur.y : bars[n][4] < cur.y)) cur.cross = n;
    }
  }
  return all;
}
function table(higher, moment) {
  const rows = [];
  for (const [name, tf, len] of [["Weekly", "1w", 10], ["Daily", "1d", 10], ["4H", "4h", 10], ["1H", "1h", 10], ["15m", "15m", "low"], ["5m", "5m", "low"], ["1m", "1m", "low"]]) {
    const b = higher[tf];
    rows.push({ name, internal: breaks(b).os, swing: structure(b, len === "low" ? table.lowerLen : len).bias, ema: emaState(b) });
  }
  const last = blockStart(moment, "5m"); // the clock of the moment, as on the first tick of the next candle
  rows.push({ name: "KZ", kz: SESSIONS.filter((s) => inSession(last, s)).map((s) => s[1]).join(" / ") || "-" });
  return rows;
}
table.lowerLen = 8;
module.exports = { TF, MIN, H, D, blockStart, blockEnd, aggregate, structure, breaks, ema, emaState, sessions, SESSIONS, inSession, periodLevels, atr, equals, liquidity, table };
