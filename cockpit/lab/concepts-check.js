// The second reading of a concept, for lab/train.py: what the chart check's own build of nexus.pine says (tools/chart-check/engine.js, written apart
// from the engine the chart and lab/concepts.js use). Two readings that agree, then the chart itself, or the answer is not right.
//   stdin [{ concept, tf, moment, bars: { "1h": [[t, o, h, l, c]], ... } }, ...]   -> the last swing points of each, the newest last
"use strict";
const E = require("../tools/chart-check/engine.js"), SWINGS = 4, WIDE = 190, DAILY = 40;

function swings({ tf, bars }) {
  const step = E.TF[tf], own = bars[tf], below = step < E.H, end = own[own.length - 1][0] + step, src = below ? bars["1h"].filter((c) => c[0] <= own[own.length - 1][0]) : own;
  const st = E.structure(src, 10), seen = new Set();
  // under 1H a chart candle sees the newest hour closed by its own close, the last candle too while it is open: a turn in the open hour
  // stands, for its high only goes higher and its low lower (tests/concepts.test.js)
  if (below) { let k = -1; for (const b of own) { while (k + 1 < src.length && src[k + 1][0] + E.H <= b[0] + step) k++; if (b === own[0]) for (let j = 0; j <= k; j++) seen.add(src[j][0]); /* closed before the candles given start: known */ if (k >= 0) seen.add(src[k][0]); } }
  // a point of an hour stands at the candle in that hour that made it, the last one of equals
  const place = (t, high) => { let at = t, best = null; if (below) for (const b of own) if (b[0] >= t && b[0] < t + E.H) { const v = high ? b[2] : -b[3]; if (best == null || v >= best) { best = v; at = b[0]; } } return at; };
  const from = own[own.length - 1][0] - (tf === "1d" ? DAILY : WIDE) * step;
  const l = st.events.filter((e) => !below || (seen.has(e.at) && e.at + E.H <= end)).map((e) => [e.text, e.y, place(e.t, e.high)]);
  if (st.live && st.live.y0 != null) l.push([st.live.text, st.live.y, place(st.live.t, st.live.high)]);
  // the dashed swings: this timeframe's own structure, under 1H only
  const o = below ? E.structure(own, 10) : { events: [] }, dash = o.events.filter((e) => e.t0 != null).map((e) => [e.text, e.y, e.t]);
  if (o.live && o.live.y0 != null) dash.push([o.live.text, o.live.y, o.live.t]);
  const inner = Object.fromEntries(dash.filter((x) => x[2] >= from).slice(-SWINGS).flatMap(([word, y], k) => [[`dash ${k + 1}`, word], [`dash price ${k + 1}`, y]]));
  return Object.assign(inner, Object.fromEntries(l.filter((x) => x[2] >= from).slice(-SWINGS).flatMap(([word, y], k) => [[`word ${k + 1}`, word], [`price ${k + 1}`, y]])));
}
// structure, the second way: the breaks, the swing and their candles from the chart check's build, and the next turns by their plain meaning: the last
// candle higher than the one after it and not lower than the one before it, unless a later candle closed past it
function structure({ tf, moment, bars, whole }) {
  const own = bars[tf], step = E.TF[tf], say = (x) => (x > 0 ? "up" : x < 0 ? "down" : "mixed"), { os, list } = E.breaks(own, 1, 1e9), from = own[own.length - 1][0] - (tf === "1d" ? DAILY : WIDE) * step;
  const when = (t) => { const d = new Date(t), two = (n) => String(n).padStart(2, "0"); return `${two(d.getUTCDate())} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
  const l = list.filter((x) => x.t1 >= from).slice(-3), shut = own.filter((b) => b[0] + step <= moment), z = l[l.length - 1], st = E.structure(own, 10), e = st.events[st.events.length - 1];
  const next = (k, s) => { for (let i = shut.length - 2; i > 0; i--) { const v = shut[i][k] * s; if (v < shut[i - 1][k] * s || v <= shut[i + 1][k] * s) continue; return shut.slice(i + 1).some((b) => b[4] * s > v) ? null : shut[i][k]; } return null; };
  const out = { newest: !z ? "none" : z.t2 + step <= moment ? "closed" : "open", internal: say(os), swing: say(st.bias), "next up": next(2, 1), "next down": next(3, -1) };
  l.forEach((x, k) => { const n = k + 1; out[`break ${n}`] = `${x.choch ? "CHoCH" : "BOS"} ${x.dir === 1 ? "up" : "down"}`; out[`level ${n}`] = x.y; out[`turn ${n}`] = when(x.t1); out[`shut ${n}`] = when(x.t2); if (whole) out[`time ${n}`] = x.t2; });
  if (e && e.t >= from) { out["swing turn"] = e.text; out["swing price"] = e.y; out["swing at"] = when(e.t); out["swing made"] = when(e.at); }
  return out;
}
const READ = { candles: swings, structure };
if (require.main === module) { let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => process.stdout.write(JSON.stringify(JSON.parse(s).map((q) => READ[q.concept || "candles"](q))))); }
module.exports = { swings, structure };
