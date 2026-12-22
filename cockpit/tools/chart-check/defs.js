"use strict";
// The second yardstick: the published definitions, from raw candles, with no look at the Pine and no use of engine.js's
// indicators (only its candle blocks). "out" holds what no reading allows. "notes" counts where the trader's script
// differs from the textbook on purpose: a thing to know, not a fault.
const { blockStart, blockEnd, TF } = require("./engine.js");
const iso = (t) => new Date(t).toISOString().slice(0, 16) + "Z";
const ny = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
const hhmm = (t) => { const p = Object.fromEntries(ny.formatToParts(t).map((x) => [x.type, x.value])); return p.hour * 100 + +p.minute; };
const HOURS = { Asia: [2000, 2400], London: [200, 500], NYAM: [930, 1100], NYLunch: [1200, 1300], NYPM: [1330, 1600] };
const GAP = { "FVG (15min)": "15m", "FVG (1H)": "1h", "FVG (4H)": "4h", "FVG (D)": "1d", "FVG (W)": "1w" }, LIQ = { "Liq (15min)": "15m", "Liq (1H)": "1h", "Liq (4H)": "4h" };
const top = (a) => a.reduce((m, c) => Math.max(m, c[2]), -Infinity), low = (a) => a.reduce((m, c) => Math.min(m, c[3]), Infinity);

module.exports = function defs(s, h, opt = {}) {
  const out = [], notes = new Map(), hidden = []; let checks = 0;
  const bad = (what, expected, got) => out.push({ what: "definition: " + what, expected: String(expected), got: String(got) });
  const ok = (cond, what, expected, got) => { checks++; if (!cond) bad(what, expected, got); };
  const note = (k, yes) => { const n = notes.get(k) || [0, 0]; n[1]++; if (yes) n[0]++; notes.set(k, n); };
  const own = h[s.tf], ov = s.ov; if (!ov || !own.length) return { checks, out, notes, hidden };
  const now = s.moment ?? opt.moment, first = s.bars[0][0];

  // (1) swings
  if (ov.swings) {
    const src = TF[s.tf] < TF["1h"] ? h["1h"] : own, L = ov.swings.labels.filter((l) => l.t > src[0][0] + 40 * (src[1][0] - src[0][0])), at = new Map(src.map((c, i) => [c[0], i]));
    for (let k = 1; k < L.length; k++) {
      const l = L[k], i = at.get(TF[s.tf] < TF["1h"] ? blockStart(l.t, "1h") : l.t);
      note("two swing labels of one side in a row (a turn the script never saw in a quiet market)", l.isHigh === L[k - 1].isHigh); if (i == null) { ok(false, "a swing sits on a candle", "a candle", iso(l.t)); continue; }
      const c = src[i]; ok((l.isHigh ? c[2] : c[3]) === l.y, "a swing is its candle's extreme " + iso(l.t), l.isHigh ? c[2] : c[3], l.y);
      const prev = k > 1 && L[k - 2].isHigh === l.isHigh && L[k - 1].isHigh !== l.isHigh ? L[k - 2] : null, word = prev ? (l.isHigh ? (l.y > prev.y ? "HH" : "LH") : l.y < prev.y ? "LL" : "HL") : null;
      if (prev) { // ACCEPTED on the charts below 1H in a market so quiet that two hours closed between two chart candles: the script (Pine 495)
        // never saw the turn of the first one, so its word compares with a swing the chart does not hold.
        if (TF[s.tf] < TF["1h"] && own.some((c, q) => q && c[0] > L[k - 2].t && c[0] <= l.t + 11 * 36e5 && c[0] - own[q - 1][0] > 36e5)) { note("a word read against a swing the script never saw (hours without a trade)", l.text !== word); continue; }
        const reset = l.text === "High" || l.text === "Low"; if (!reset) ok(l.text === word, "the word against the swing before " + iso(l.t), word, l.text); else ok(l.isHigh ? word === "HH" : word === "LL", "a reset word only on a break " + iso(l.t), "a new extreme", l.text + " as " + word); note("a swing that is HH or LL by the book reads High or Low on the chart", reset); }
      // the leg from the swing before to the swing after
      const a = at.get(TF[s.tf] < TF["1h"] ? blockStart(L[k - 1].t, "1h") : L[k - 1].t), z = L[k + 1] ? at.get(TF[s.tf] < TF["1h"] ? blockStart(L[k + 1].t, "1h") : L[k + 1].t) : null;
      if (a != null && z != null) { const leg = src.slice(a + 1, z); note("the leg holds a candle beyond the marked swing", leg.length && (l.isHigh ? top(leg) > l.y : low(leg) < l.y)); }
      if (i >= 10 && i + 10 < src.length) { const w = src.slice(i - 10, i + 11); note("the swing is not the extreme of 10 candles on each side", l.isHigh ? top(w) > l.y : low(w) < l.y); }
    }
  }
  // (2) BOS and CHoCH: the break is a close beyond the last three-candle swing. Trend is the side of the last break.
  if (ov.breaks) {
    const idx = new Map(own.map((c, i) => [c[0], i])), B = ov.breaks;
    B.forEach((b, k) => {
      const i = idx.get(b.t1), j = idx.get(b.t2); if (i == null || j == null || i < 1) return;
      const v = b.dir > 0 ? 2 : 3, beyond = (x) => (b.dir > 0 ? x > b.y : x < b.y);
      ok(own[i][v] === b.y && !beyond(own[i - 1][v]) && own[i + 1] && !beyond(own[i + 1][v]), "a break is of a real swing " + iso(b.t1), "the extreme of its three candles", b.y);
      ok(beyond(own[j][4]) && !beyond(own[j - 1][4]), "a break is a close beyond the swing " + iso(b.t2), "the first close beyond " + b.y, own[j][4]);
      ok(!own.slice(i + 1, j).some((c) => beyond(c[4])), "nothing closed beyond it before " + iso(b.t2), "no close", "one");
      note("a wick was through the swing before the close that counts", own.slice(i + 1, j).some((c) => beyond(c[v])));
      if (k) { const p = B[k - 1]; ok(b.isChoch ? p.dir !== b.dir : p.dir === b.dir, "CHoCH turns the trend and BOS goes with it " + iso(b.t2), p.dir === b.dir ? "BOS" : "ChoCH", b.text); }
    });
  }
  // (3) fair value gaps
  for (const g of s.fvgs || []) {
    const b = h[GAP[g.name]], i = b?.findIndex((c) => c[0] === g.from); if (!b) continue;
    ok(i >= 0 && !!b[i + 2], "a gap has its three candles " + g.name, "three candles from " + iso(g.from), "fewer"); if (i < 0 || !b[i + 2]) continue;
    const x = b[i], c = b[i + 2], bull = c[3] > x[2], bear = c[2] < x[3];
    ok(bull ? g.top === c[3] && g.bottom === x[2] : bear && g.top === x[3] && g.bottom === c[2], "a gap is the space between the first and third wicks " + g.name, bull ? `${c[3]} ${x[2]}` : bear ? `${x[3]} ${c[2]}` : "no gap here", `${g.top} ${g.bottom}`);
    ok(!b.slice(i + 3).some((k) => (bull ? k[4] < g.bottom : k[4] > g.top)), "a gap closed through its far edge is gone " + g.name, "gone", "shown");
  }
  for (const [name, tf] of Object.entries(GAP)) {
    if (!(s.fvgs || []).some((g) => g.name === name)) continue; const b = h[tf];
    const from = Math.max(2, b.length - 300), shown = new Set(s.fvgs.filter((g) => g.name === name).map((g) => g.from));
    let tr = 0; const atr = []; b.forEach((c, i) => { const p = i ? b[i - 1][4] : c[1], t = Math.max(c[2], p) - Math.min(c[3], p); tr = i < 14 ? (tr * i + t) / (i + 1) : (tr * 13 + t) / 14; atr.push(tr); });
    for (let i = from; i < b.length; i++) {
      const x = b[i - 2], m = b[i - 1], c = b[i], bull = c[3] > x[2]; if (!bull && !(c[2] < x[3])) continue; const t = bull ? c[3] : x[3], o = bull ? x[2] : c[2], after = b.slice(i + 1);
      if (after.some((k) => (bull ? k[4] < o : k[4] > t))) continue; // closed through: gone by the definition
      if (shown.has(x[0])) { note("open gaps by the book: shown", true); continue; }
      const body = Math.abs(m[4] - m[1]), mean = b.slice(Math.max(0, i - 21), i - 1).reduce((a, k) => a + Math.abs(k[4] - k[1]), 0) / 20;
      const why = after.some((k) => (bull ? k[3] <= t : k[2] >= o)) ? "touched again by a wick, not closed through" : t - o < 0.001 * o ? "smaller than 0.1 percent" : t - o < 0.25 * atr[i] ? "smaller than a quarter of ATR(14)" : Math.sign(m[4] - m[1]) !== (bull ? 1 : -1) || body < 1.3 * mean ? "the middle candle is not strong enough" : "an older one: the newest of its side is shown";
      note("open gaps by the book: shown", false); note("  hidden, " + why, true); hidden.push({ name, from: x[0], top: t, bottom: o, bull, why });
    }
  }
  // (4) liquidity
  const idx = new Map(own.map((c, i) => [c[0], i]));
  for (const l of s.lq?.levels || []) { const i = idx.get(l.t1); if (i == null) continue; ok((l.high ? own[i][2] : own[i][3]) === l.y, "a liquidity level is a candle's extreme " + iso(l.t1), l.high ? own[i][2] : own[i][3], l.y); if (l.live) note("an open liquidity level a wick already traded through (the chart waits for a close)", own.slice(i + 1).some((c) => (l.high ? c[2] > l.y : c[3] < l.y))); }
  for (const l of s.liqHtf || []) { const b = h[LIQ[l.name]], i = b.findIndex((c) => c[0] === l.since); if (i < 0) { ok(false, "a higher liquidity level has its candle", l.name, iso(l.since)); continue; } const hi = b[i][2] === l.price && top(b.slice(i + 1)) <= l.price; ok(hi || (b[i][3] === l.price && low(b.slice(i + 1)) >= l.price), "a higher liquidity level is not traded through " + l.name, "untouched", l.price); }
  // (5) equal highs and lows
  for (const e of ov.equal || []) { const i = idx.get(e.t1), j = idx.get(e.t2), v = e.text === "EQH" ? 2 : 3; if (i == null || j == null) continue; const S = (k) => own.slice(k + 1, k + 4).length === 3 && own.slice(k + 1, k + 4).every((c) => (v === 2 ? c[2] < own[k][2] : c[3] > own[k][3]));
    ok(own[i][v] === e.y1 && own[j][v] === e.y2 && S(i) && S(j), "equal highs and lows are two swings " + e.text, `${own[i][v]} ${own[j][v]}`, `${e.y1} ${e.y2}`); note("equal highs or lows more than 0.5 percent apart (the limit is a tenth of ATR(200), wide on the week)", Math.abs(e.y1 - e.y2) / e.y1 > 0.005);
    note("equal highs or lows still drawn after price traded through them", own.slice(j + 1).some((c) => (v === 2 ? c[2] > Math.max(e.y1, e.y2) : c[3] < Math.min(e.y1, e.y2)))); }
  // (6) the last finished 4H, day and week, by the clock
  const mins = h["1m"];
  for (const [n, tf] of [["P4H", "4h"], ["PD", "1d"], ["PW", "1w"]]) {
    const H = ov.levels?.find((l) => l.text === n + "H"), Lw = ov.levels?.find((l) => l.text === n + "L"); if (!H || !Lw) continue;
    const last = own.at(-1)[0], cur = blockStart(last, tf), fresh = blockStart(now, tf) !== cur; note("the first moment of a new period, before its first candle: the levels are still one period behind", fresh);
    const lastC = h["1d"].filter((c) => c[0] < cur), prevStart = tf === "1w" ? blockStart(lastC.at(-1)[0], "1w") : null, pool = tf === "1w" ? lastC.filter((c) => c[0] >= prevStart) : mins[0][0] > cur - 2 * TF[tf] ? null : (() => { const q = mins.filter((c) => c[0] < cur); const st = blockStart(q.at(-1)[0], tf); return st < mins[0][0] ? null : q.filter((c) => c[0] >= st); })();
    if (!pool) continue; ok(top(pool) === H.y, n + "H is the last finished period's high", top(pool), H.y); ok(low(pool) === Lw.y, n + "L is the last finished period's low", low(pool), Lw.y);
  }
  // (7) sessions, from the minutes on the New York clock
  for (const b of ov.sessions?.boxes || []) { if (b.t1 < Math.max(mins[0][0], first) + 4 * 36e5) continue; const [a, z] = HOURS[b.key]; const inside = mins.filter((c) => c[0] >= b.t1 && c[0] < b.t1 + 4 * 36e5 && (() => { const q = hhmm(c[0]); return q >= a && q < z; })());
    if (!inside.length) { ok(false, "a session lies in its hours " + b.key, "candles", "none"); continue; } ok(top(inside) === b.top && low(inside) === b.bottom, `session extremes ${b.key} ${iso(b.t1)}`, `${top(inside)} ${low(inside)}`, `${b.top} ${b.bottom}`); }
  return { checks, out, notes, hidden };
};
