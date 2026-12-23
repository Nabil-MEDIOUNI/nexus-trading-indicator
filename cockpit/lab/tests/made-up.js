// Made up markets for the lab's tests: 1m walks folded into 15m candles, so the wicks are real ones, and their higher candles.
const { TF } = require("../reader.js");
const Q = TF["15m"], START = Date.UTC(2001, 0, 1); // a Monday

function market(seed, days) {
  let s = seed, p = 1000, drift = 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, low = [];
  for (let i = 0; i < days * 96; i++) {
    if (i % 30 === 0) drift = (rnd() - 0.5) * 0.12;
    const open = p; let hi = p, lo = p; for (let k = 0; k < 15; k++) { p += drift + (rnd() - 0.5) * 0.9; hi = Math.max(hi, p); lo = Math.min(lo, p); }
    low.push({ time: START + i * Q, open, high: hi, low: lo, close: p });
  }
  return low;
}
function bars(low) {
  const out = { "15m": low };
  for (const tf of ["1h", "4h", "1d"]) {
    const m = new Map(); for (const c of low) { const t = START + Math.floor((c.time - START) / TF[tf]) * TF[tf], b = m.get(t); if (!b) m.set(t, { ...c, time: t }); else { b.high = Math.max(b.high, c.high); b.low = Math.min(b.low, c.low); b.close = c.close; } }
    out[tf] = [...m.values()].filter((b) => b.time + TF[tf] <= low.at(-1).time + Q);
  }
  return out;
}
module.exports = { market, bars, START };
