// The second reading of a concept, for lab/train.py: what the chart check's own build of nexus.pine says (tools/chart-check/engine.js, written apart
// from the engine the chart and lab/concepts.js use). Two readings that agree, then the chart itself, or the answer is not right.
//   stdin [{ tf, moment, bars: { "1h": [[t, o, h, l, c]], ... } }, ...]   -> the last swing points of each, the newest last
"use strict";
const E = require("../tools/chart-check/engine.js"), SWINGS = 4;

function swings({ tf, bars }) {
  const step = E.TF[tf], own = bars[tf], below = step < E.H, end = own[own.length - 1][0] + step, src = below ? bars["1h"].filter((c) => c[0] <= own[own.length - 1][0]) : own;
  const st = E.structure(src, 10), seen = new Set();
  // under 1H a chart candle sees the newest hour closed by its own close, the last candle too while it is open: a turn in the open hour
  // stands, for its high only goes higher and its low lower (tests/concepts.test.js)
  if (below) { let k = -1; for (const b of own) { while (k + 1 < src.length && src[k + 1][0] + E.H <= b[0] + step) k++; if (b === own[0]) for (let j = 0; j <= k; j++) seen.add(src[j][0]); /* closed before the candles given start: known */ if (k >= 0) seen.add(src[k][0]); } }
  const l = st.events.filter((e) => !below || (seen.has(e.at) && e.at + E.H <= end)).map((e) => [e.text, e.y]);
  if (st.live && st.live.y0 != null) l.push([st.live.text, st.live.y]);
  return Object.fromEntries(l.slice(-SWINGS).flatMap(([word, y], k) => [[`word ${k + 1}`, word], [`price ${k + 1}`, y]]));
}
if (require.main === module) { let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => process.stdout.write(JSON.stringify(JSON.parse(s).map(swings)))); }
module.exports = { swings };
