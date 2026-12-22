"use strict";
const E = require("./engine.js");
const iso = (t) => t == null ? "none" : new Date(t).toISOString().slice(0, 16) + "Z";
const near = (a, b, r = 1e-9) => a === b || (a != null && b != null && Math.abs(a - b) <= r * Math.max(1e-12, Math.abs(a), Math.abs(b)));
const INTRA = new Set(["1m", "5m", "15m"]);
const HTF_OF = { "1m": ["15m", "1h", "4h", "1d"], "5m": ["15m", "1h", "4h", "1d"], "15m": ["15m", "1h", "4h", "1d"], "1h": ["1h", "4h", "1d"], "4h": ["4h", "1d"], "1d": ["1d", "1w"], "1w": ["1w"], "1M": ["1M"] };
const GAP_NAME = { "15m": "FVG (15min)", "1h": "FVG (1H)", "4h": "FVG (4H)", "1d": "FVG (D)", "1w": "FVG (W)", "1M": "FVG (M)" };
const LIQ_NAME = { "15m": "Liq (15min)", "1h": "Liq (1H)", "4h": "Liq (4H)" };
const EPS = 1e-9;
// Not in the Pine. Learned from what the chart shows on random days: three candles whose first and third wicks do not
// meet, the gap at least a quarter of ATR(14) and 0.1 percent of the price, the middle candle in the gap's direction with a body of 1.3 times the
// mean body of the 20 before it. The first wick that touches it again removes it. The newest of each side is shown.
function gaps(bars, now, tf) {
  const out = [], a14 = E.atr(bars, 14);
  for (let i = 21; i < bars.length; i++) {
    const a = bars[i - 2], m = bars[i - 1], c = bars[i]; let g = null;
    if (c[3] > a[2]) g = { up: true, top: c[3], bottom: a[2] }; else if (c[2] < a[3]) g = { up: false, top: a[3], bottom: c[2] };
    if (!g || Math.sign(m[4] - m[1]) !== (g.up ? 1 : -1)) continue;
    let s = 0; for (let k = i - 21; k < i - 1; k++) s += Math.abs(bars[k][4] - bars[k][1]);
    g.size = (g.top - g.bottom) / a14[i]; g.push = Math.abs(m[4] - m[1]) / (s / 20);
    if (g.size < 0.25 || g.push < 1.3 || g.top - g.bottom < 0.001 * g.bottom) continue;
    let gone = false; for (let k = i + 1; k < bars.length && !gone; k++) gone = g.up ? bars[k][3] <= g.top : bars[k][2] >= g.bottom;
    if (gone) continue;
    g.from = a[0]; g.i = i; g.knownAt = E.blockEnd(c[0], tf); g.forming = now < g.knownAt; out.push(g);
  }
  return out;
}
function readVol(s) { const m = /^([\d.]+)([KMBT]?)$/.exec(s); return m ? m[1] * { "": 1, K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[m[2]] : NaN; }

// ACCEPTED differences, each at its line below as well:
//  - the EMA: 150 candles from the chart's first one (the chart starts its average there, the Pine long before).
//  - swings: the first six labels and the hour cut by the chart's first candle (the structure starts there).
//  - a 1H swing that turned in the hour still open: its label waits for the first chart candle that closes with or after
//    the hour (Pine 495, lookahead off).
//  - High or Low against HH or LL in the chart's first 100 candles, when the same rule on the chart's own candles agrees.
//  - sessions begun less than 4 hours after the chart's first candle: only a part of them is on the chart.
//  - own liquidity swings in the chart's first 60 candles, and pivots no later candle has touched (Pine: count 0, no colour).
//  - equal highs and lows that hang on the ATR's start (see 7).
//  - an open gap older than the candles the chart reads (about 1000): out of its sight.
//  - a gap in the first 22 candles the chart reads: the rule's averages are still filling there. It must still be a true gap.
//  - a dash in the table for a timeframe with under three candles, where the Pine draws its neutral mark.
//  - liquidity.pine's levels are not drawn below 15m (the trader's chart shows the higher ones there).
//  - the ChoCH and BOS word: Pine 587 rounds the middle candle down, the chart up. Half a candle, no price in it.
//  - levels whose extreme lies before the chart's first candle: their start is not compared, their price is.
module.exports = function compare(s, higher, opt = {}) {
  const out = []; let checks = 0;
  const bad = (what, expected, got) => out.push({ what, expected: String(expected), got: String(got) });
  const eq = (what, e, g) => { checks++; if (e !== g) bad(what, e, g); };
  const num = (what, e, g, r) => { checks++; if (!near(e, g, r)) bad(what, e, g); };
  const own = higher[s.tf], first = s.bars[0][0], last = s.bars.at(-1)[0], step = E.TF[s.tf] || 30 * E.D;
  const moment = s.moment ?? opt.moment;

  // candles
  const inWin = own.filter((b) => b[0] >= first);
  eq("candles count", inWin.length, s.bars.length);
  const mine = new Map(own.map((b) => [b[0], b]));
  for (const b of s.bars) {
    const m = mine.get(b[0]); checks++;
    if (!m) { bad("candle " + iso(b[0]), "none", b.slice(1).join("/")); continue; }
    for (let k = 1; k <= 5; k++) if (!near(m[k], b[k], k === 5 ? 1e-6 : 1e-9)) { bad((k === 5 ? "volume " : "candle ") + iso(b[0]), m.slice(1).join("/"), b.slice(1).join("/")); break; }
  }
  // the higher candles the chart reads, the open one with them
  for (const [k, tf] of [["m15", "15m"], ["h1", "1h"], ["h4", "4h"], ["d", "1d"], ["w", "1w"]]) for (const b of s.ctx?.[k]?.last || []) {
    const m = higher[tf].find((x) => x[0] === b[0]); checks++;
    if (!m) bad("higher candle " + tf, "none", iso(b[0]) + " " + b.slice(1).join("/")); else for (let i = 1; i <= 5; i++) if (!near(m[i], b[i], i === 5 ? 1e-6 : 1e-9)) { bad(`higher ${i === 5 ? "volume" : "candle"} ${tf} ${iso(b[0])}`, m.slice(1).join("/"), b.slice(1).join("/")); break; }
  }
  if (!s.ov) { bad("overlay", "drawn", "none"); return { checks, out }; }
  const ov = s.ov;
  // 1. swings
  const below = INTRA.has(s.tf), src = below ? higher["1h"] : own, st = E.structure(src, 10);
  // Pine 495, lookahead off: a chart candle sees the newest hour closed by its own close. In a quiet market two hours can
  // close between two chart candles, and the script never sees the turn of the first one.
  const seen = new Set();
  if (below) { let k = -1; const ends = src.map((c) => c[0] + E.H); for (const b of own) { while (k + 1 < src.length && ends[k + 1] <= Math.min(b[0] + step, moment)) k++; if (k >= 0) seen.add(src[k][0]); } }
  const words = below ? null : new Map(E.structure(s.bars, 10).events.map((e) => [e.t + "|" + e.high, e.text]));
  const proj = (t, high, y) => {
    if (!below || t == null) return t;
    let best = null, at = t;
    for (const b of windowOf(own, t, t + E.H)) { const v = high ? b[2] : -b[3]; if (best == null || v >= best) { best = v; at = b[0]; } }
    return at;
  };
  const windowOf = (bars, a, z) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m][0] < a) lo = m + 1; else hi = m; } const r = []; for (let i = lo; i < bars.length && bars[i][0] < z; i++) if (bars[i][0] >= first) r.push(bars[i]); return r; };
  if (ov.swings && s.layers.swings !== false) {
    const lab = ov.swings.labels, skip = lab[Math.min(6, lab.length - 1)]?.t ?? 0;
    // A label's hour can start before the chart's first candle: there the chart cannot know the minute.
    const edge = (t) => below && t < first + E.H;
    const want = new Map(st.events.filter((e) => e.t0 != null && !(below && !seen.has(e.at))).map((e) => { const t = proj(e.t, e.high); return [t + "|" + e.high, { t, e }]; }).filter(([, x]) => x.t > skip && !edge(x.t)));
    const got = new Map(lab.filter((l) => l.t > skip && !edge(l.t)).map((l) => [l.t + "|" + l.isHigh, l]));
    const lines = new Map(ov.swings.lines.map((l) => [l.t2 + "|" + l.y2, l]));
    for (const [k, w] of want) {
      checks++; const g = got.get(k);
      if (!g) { bad("swing label missing", `${w.e.text} ${w.e.y} at ${iso(w.t)}`, "none"); continue; }
      // ACCEPTED in the chart's first 100 candles: High or Low in the place of HH or LL hangs on where the structure starts.
      if (words && g.text === words.get(k) && w.t < first + 100 * step) checks++; else eq("swing text at " + iso(w.t), w.e.text, g.text); num("swing price at " + iso(w.t), w.e.y, g.y);
      const l = lines.get(w.t + "|" + w.e.y); checks++;
      if (!l) bad("swing line missing", `to ${w.e.y} at ${iso(w.t)}`, "none");
      else { num("swing line start price to " + iso(w.t), w.e.y0, l.y1); const t0 = proj(w.e.t0, !w.e.high); if (!edge(t0)) eq("swing line start to " + iso(w.t), iso(t0), iso(l.t1)); }
    }
    for (const [k, g] of got) { checks++; if (!want.has(k)) bad("swing label extra", "none", `${g.text} ${g.y} at ${iso(g.t)}`); }
    const L = st.live, G = ov.swings.live; checks++;
    if (!L !== !G) bad("swing live leg", L && L.text, G && G.text);
    else if (L) { eq("swing live text", L.text, G.text); num("swing live price", L.y, G.y2); num("swing live from", L.y0, G.y1); eq("swing live time", iso(proj(L.t, L.high)), iso(G.t2)); if (!edge(L.t0)) eq("swing live from time", iso(proj(L.t0, !L.high)), iso(G.t1)); }
  }
  // 2. the dashed structure of the chart's own timeframe
  if (ov.overlay) {
    const o = E.structure(own, opt.lowerLen ?? 8), got = ov.overlay.filter((l) => !l.live), gl = ov.overlay.find((l) => l.live);
    if (!below) eq("internal structure lines", 0, ov.overlay.length);
    else {
      const skip = got[Math.min(6, got.length - 1)]?.t2 ?? 0;
      const f = (a) => iso(a.t1) + " " + a.y1 + " > " + iso(a.t2) + " " + a.y2;
      const want = o.events.filter((e) => e.t0 != null && e.t > skip).map((e) => f({ t1: e.t0, y1: e.y0, t2: e.t, y2: e.y })), have = got.filter((l) => l.t2 > skip).map(f);
      const W = new Set(want), H = new Set(have); checks += want.length;
      for (const w of W) if (!H.has(w)) bad("internal structure line missing", w, "none");
      for (const h of H) if (!W.has(h)) bad("internal structure line extra", "none", h);
      eq("internal structure live", o.live && f({ t1: o.live.t0, y1: o.live.y0, t2: o.live.t, y2: o.live.y }), gl && f(gl));
    }
  }
  // 3. breaks
  if (ov.breaks) {
    const f = (b) => `${b.dir > 0 ? "up" : "down"} ${b.choch ?? b.isChoch ? "ChoCH" : "BOS"} ${b.y} ${iso(b.t1)} > ${iso(b.t2)}`;
    const w = E.breaks(own).list.filter((b) => b.t1 >= first).map(f).sort(), g = ov.breaks.map(f).sort();
    for (let i = 0; i < Math.max(w.length, g.length); i++) eq("break", w[i], g[i]);
    for (const b of ov.breaks) { const m = E.breaks(own).list.find((x) => x.t2 === b.t2 && x.dir === b.dir); if (m) eq("break label place", iso(b.tLabel === m.tl2 ? m.tl2 : m.tl), iso(b.tLabel)); }
    for (const b of ov.breaks) eq("break text", b.isChoch ? "ChoCH" : "BOS", b.text);
  }
  // 4. EMA. The chart starts its average at its first candle, mine long before: 150 candles make the two one.
  if (ov.ema) {
    const a = E.ema(own, 14), b = E.ema(own, 8), off = own.length - inWin.length, full = off === 0;
    const at = new Map(ov.ema.map((x) => [x.t, x])); let wrong = 0;
    for (let i = full ? 0 : 150; i < inWin.length; i++) {
      const g = at.get(inWin[i][0]); checks++;
      if ((!g || !near(a[off + i], g.slow, 1e-7) || !near(b[off + i], g.fast, 1e-7)) && !wrong++) bad("ema at " + iso(inWin[i][0]), `${a[off + i]} ${b[off + i]}`, g ? `${g.slow} ${g.fast}` : "none");
    }
  }
  // 5. sessions
  if (below) {
    const w = E.sessions(own), f = (b) => `${b.key} ${iso(b.t1)} > ${iso(b.t2)} ${b.top} ${b.bottom}`;
    const gb = ov.sessions ? ov.sessions.boxes : [], gl = ov.sessions ? ov.sessions.lines : [];
    // A session cut by the chart's first candle has a part of its candles only.
    const from = first + 4 * E.H, wb = new Set(w.boxes.filter((b) => b.t1 >= from).map(f)), hb = new Set(gb.filter((b) => b.t1 >= from).map(f));
    checks += wb.size;
    for (const x of wb) if (!hb.has(x)) bad("session box missing", x, gb.filter((b) => f(b).slice(0, 12) === x.slice(0, 12)).map(f).find((y) => y.split(" ")[1] === x.split(" ")[1]) || "none");
    for (const x of hb) if (!wb.has(x)) bad("session box extra", "none", x);
    const fl = (l) => `${l.key} ${l.kind} ${l.y} ${iso(l.t1)} > ${iso(l.t2)}`;
    const wl = new Set(w.lines.filter((b) => b.t1 >= from).map(fl)), hl = new Set(gl.filter((b) => b.t1 >= from).map(fl)); checks += wl.size;
    for (const x of wl) if (!hl.has(x)) bad("session line missing", x, "none");
    for (const x of hl) if (!wl.has(x)) bad("session line extra", "none", x);
  } else eq("session boxes above 30m", 0, ov.sessions ? ov.sessions.boxes.length + ov.sessions.lines.length : 0);
  // 6. previous 4H, day and week
  {
    const w = E.periodLevels(own, s.tf, higher), g = ov.levels || [];
    eq("levels shown", w.map((x) => x.text).join(), g.map((x) => x.text).join());
    for (const x of w) { const y = g.find((k) => k.text === x.text); if (!y) continue; num(x.text, x.y, y.y); if (x.t1 != null && x.t1 > first) eq(x.text + " starts", iso(x.t1), iso(y.t1)); }
  }
  // 7. equal highs and lows
  {
    const all = E.equals(own), mine = E.equals(s.bars), g = ov.equal || [], f = (e) => `${e.text} ${iso(e.t1)} ${e.y1} > ${iso(e.t2)} ${e.y2}`;
    for (const text of ["EQH", "EQL"]) {
      const a = all.filter((e) => e.text === text), w = a.filter((e) => e.hit).at(-1), h = g.find((e) => e.text === text);
      checks++;
      // ACCEPTED: the chart's ATR(200) starts at its own first candle, mine long before it. A pair confirmed in the chart's
      // first 210 candles, or one within 5 percent of the limit, may differ, and only when the chart agrees with the same
      // rule run on its own candles.
      const early = (e) => e && s.bars.findIndex((b) => b[0] >= e.t2) < 210, m = mine.filter((e) => e.text === text && e.hit).at(-1);
      const same = (m ? f(m) : "") === (h ? f(h) : ""), soft = all.filter((e) => e.text === text && e.close && e.t2 > (h ? h.t2 : 0)).length || (h && all.some((e) => f(e) === f(h) && e.close));
      const inside = w && !((early(w) || soft) && same);
      if (w && inside && (!h || f(w) !== f(h))) bad("equal", f(w) + (w.close ? " (near the limit)" : ""), h ? f(h) : "none");
      else if (h && !w && !soft) bad("equal extra", "none", f(h));
    }
    eq("equal at most one of each", true, g.length <= 2);
  }
  // 8. liquidity swings of the chart's own timeframe
  if (s.lq) {
    const n0 = own.length - inWin.length, w = E.liquidity(own).filter((l) => l.n > 0 && l.i >= n0 + 60), key = (h, t) => (h ? "high " : "low ") + iso(t);
    const g = new Map(s.lq.levels.map((l) => [key(l.high, l.t1), l])), labels = new Map(s.lq.labels.map((l) => [key(l.above, l.t), l])), zones = new Map(s.lq.zones.map((z) => [z.t1 + "|" + z.top + "|" + z.bottom, z]));
    const wk = new Set();
    for (const l of w) {
      const k = key(l.high, l.t), x = g.get(k); wk.add(k); checks++;
      if (!x) { bad("liquidity level missing", `${k} ${l.y}`, "none"); continue; }
      num("liquidity price " + k, l.y, x.y);
      const cross = l.cross == null ? null : own[l.cross][0];
      const gotCross = x.dashed ? s.bars[x.x2]?.[0] : null;
      eq("liquidity taken " + k, iso(cross), iso(gotCross));
      if (cross == null && l.end != null) eq("liquidity ends " + k, iso(own[l.end][0]), iso(s.bars[x.x2]?.[0]));
      if (cross == null && l.live) eq("liquidity open end " + k, s.bars.length + 2, x.x2);
      eq("liquidity live " + k, l.live && cross == null, !!x.live);
      const t = labels.get(k); checks++;
      if (!t) bad("liquidity label missing " + k, l.vol, "none"); else if (Math.abs(readVol(t.text) - l.vol) > Math.max(0.51, l.vol * 1e-3) ) bad("liquidity volume " + k, l.vol, t.text);
      const z = zones.get(l.t + "|" + l.top + "|" + l.bottom); checks++;
      if (!z) bad("liquidity zone missing " + k, `${l.top} ${l.bottom} ${l.n}`, "none"); else eq("liquidity zone width " + k, l.n, z.x2 - z.x1);
    }
    for (const [k, l] of g) { checks++; if (l.x1 >= 60 && !wk.has(k)) bad("liquidity level extra", "none", `${k} ${l.y}`); }
    const wa = E.liquidity(own).filter((l) => l.live && l.cross == null && l.i >= n0 + 60 && l.i + 14 < own.length - 1).map((l) => iso(l.t) + " " + l.top + " " + l.bottom).sort().join(", "), ga = s.lq.areas.filter((a) => a.x1 >= 60 && a.x2 > a.x1).map((a) => iso(a.t1) + " " + a.top + " " + a.bottom).sort().join(", ");
    eq("liquidity areas", wa, ga);
  } else eq("liquidity layer missing on", "1m or 5m", s.tf === "1m" || s.tf === "5m" ? "1m or 5m" : s.tf);
  // 9. the liquidity of the higher timeframes: the newest swing of each side, until a touch takes it (not in the Pine)
  {
    const touched = (b, l) => { for (let i = l.i + 1; i < b.length; i++) if (l.high ? b[i][2] >= l.y : b[i][3] <= l.y) return true; return false; };
    const w = [];
    for (const tf of ["15m", "1h", "4h"]) if (E.TF[tf] > step) for (const l of E.liquidity(higher[tf])) if (l.live && l.n > 0 && !touched(higher[tf], l)) w.push(`${LIQ_NAME[tf]} ${l.y} since ${iso(l.t)}`);
    const g = (s.liqHtf || []).map((l) => `${l.name} ${l.price} since ${iso(l.since)}`);
    for (const x of w) { checks++; if (!g.includes(x)) bad("higher liquidity missing", x, "none"); }
    for (const x of g) { checks++; if (!w.includes(x)) bad("higher liquidity extra", "none", x); }
  }
  // 10. fair value gaps
  {
    const f = (g) => `${g.name} ${g.top} ${g.bottom} from ${iso(g.from)}`;
    const got = (s.fvgs || []).map(f), w = [];
    for (const tf of HTF_OF[s.tf]) {
      const bars = higher[tf], all = gaps(bars, moment, tf);
      for (const up of [true, false]) { const x = all.filter((g) => g.up === up).at(-1); if (x) w.push({ ...x, name: GAP_NAME[tf], tf }); }
    }
    const key = { "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d", "1w": "w" };
    for (const x of w) { checks++;
      // The chart reads about 1000 candles back: an older open gap is out of its sight.
      const start = x.tf === s.tf ? first : s.ctx?.[key[x.tf]]?.first ?? 0; if (x.from < start + 22 * (E.TF[x.tf] || 30 * E.D)) continue;
      if (!got.includes(f(x))) bad("gap missing", f(x) + ` size ${x.size.toFixed(3)} push ${x.push.toFixed(3)} forming ${x.forming}`, got.filter((y) => y.startsWith(x.name)).join(" & ") || "none"); }
    const ws = w.map(f); for (const x of got) { checks++;
      // ACCEPTED: a gap in the first 22 candles the chart reads, where the averages of the rule are still filling. It must be a true, untouched gap.
      const tf = HTF_OF[s.tf].find((q) => x.startsWith(GAP_NAME[q] + " ")), g = s.fvgs[got.indexOf(x)], b = tf && higher[tf], i = b ? b.findIndex((c) => c[0] === g.from) : -1;
      const seen0 = b && b.findIndex((c) => c[0] >= (tf === s.tf ? first : s.ctx?.[key[tf]]?.first ?? 0));
      if (i >= 0 && i - seen0 < 22 && ((b[i][2] === g.bottom && b[i + 2]?.[3] === g.top && b.slice(i + 3).every((c) => c[3] > g.top)) || (b[i][3] === g.top && b[i + 2]?.[2] === g.bottom && b.slice(i + 3).every((c) => c[2] < g.bottom)))) continue;
      if (!ws.includes(x)) bad("gap extra", "none", x); }
  }
  // 11. the Nexus table
  if (s.table) {
    E.table.lowerLen = opt.lowerLen ?? 8;
    const A = { 1: "▲", "-1": "▼", 0: "◆" };
    for (const r of E.table(higher, moment)) {
      const g = s.table.find((x) => x[0] === r.name); checks++;
      if (!g) { bad("table row " + r.name, "a row", "none"); continue; }
      if (r.name === "KZ") eq("table KZ", r.kz, g[1]);
      else if (higher[{ Weekly: "1w", Daily: "1d", "4H": "4h", "1H": "1h", "15m": "15m", "5m": "5m", "1m": "1m" }[r.name]].length < 3 && g.slice(1).join("") === "---") continue; // ACCEPTED: a dash for a timeframe with under three candles, the Pine draws its neutral mark
      else for (const [k, c] of [["internal", 1], ["swing", 2], ["ema", 3]]) eq(`table ${r.name} ${k}`, A[r[k]], g[c]);
    }
  } else eq("table", "shown", "missing");
  // 12. what the chart is told to draw is what it holds
  {
    const b = s.base || [], has = (fn) => b.some(fn), lines = new Set(b.filter((i) => i.type === "line").map((i) => `${i.t1}|${i.p1}|${i.t2}|${i.p2}`)), labels = new Set(b.filter((i) => i.type === "label").map((i) => `${i.text}|${i.p}`));
    const L = (what, l) => { checks++; if (!lines.has(`${l.t1}|${l.y1 ?? l.y}|${l.t2}|${l.y2 ?? l.y}`)) bad("not drawn: " + what, JSON.stringify(l), "none"); };
    const T = (what, text, p) => { checks++; if (!labels.has(text + "|" + p)) bad("not drawn: " + what, text + " " + p, "none"); };
    for (const l of ov.swings?.lines || []) L("swing line", l);
    for (const l of ov.swings?.labels || []) T("swing label", l.text, l.y);
    if (ov.swings?.live) { L("live leg", ov.swings.live); T("live label", ov.swings.live.text, ov.swings.live.y2); }
    for (const l of ov.overlay || []) L("internal structure", l);
    for (const l of ov.breaks || []) { L("break", l); T("break label", l.text, l.y); }
    for (const l of ov.sessions?.lines || []) L("session line", l);
    for (const l of ov.equal || []) L("equal", l);
    for (const l of ov.levels || []) T("level", l.text, l.y);
    for (const l of s.liqHtf || []) T("higher liquidity", l.name, l.price);
    for (const g of s.fvgs || []) { checks++; if (!has((i) => i.type === "box" && i.text === g.name && i.top === g.top && i.bottom === g.bottom && i.t1 === g.from)) bad("not drawn: gap", JSON.stringify(g), "none"); }
    for (const g of ov.sessions?.boxes || []) { checks++; if (!has((i) => i.type === "box" && i.t1 === g.t1 && i.top === g.top && i.bottom === g.bottom)) bad("not drawn: session box", JSON.stringify(g), "none"); }
    for (const l of s.lq?.levels || []) L("liquidity", l);
    for (const l of s.lq?.labels || []) { checks++; if (!labels.has(l.text + "|" + l.y)) bad("not drawn: liquidity label", l.text + " " + l.y, "none"); }
  }
  return { checks, out };
};
module.exports.gaps = gaps; module.exports.iso = iso;
