// The two readings of the played round of levels (lab/levels.py): the script's (levels.js, from the kept candles, as the chart) and the judge's
// (levels-check.js, from the raw minutes, on today's clock rule: a blind day stands in an old year). The same shape, so they can be held together.
//   stdin { tf, moments: [t], bars: { tf: [[t, o, h, l, c]] }, minutes: [[t, o, h, l, c]] }  ->  { script: [...], judge: [...] }
"use strict";
const L = require("./levels.js"), K = require("./levels-check.js"), O = require("../engine/nexus-overlay.js");

// the nearest one on a side of the last close, with every name at that price
function near(list, close, s) {
  const l = list.filter((x) => (x.p - close) * s > 0).sort((a, b) => (a.p - b.p) * s);
  return l.length ? { p: l[0].p, names: l.filter((x) => x.p === l[0].p).map((x) => x.name).sort() } : null;
}
const row = (x) => [x.name, x.p], order = (l) => l.map(row).sort((a, b) => (a[0] < b[0] ? -1 : 1));

// the kill zone open at a moment, as the Nexus table names it on every timeframe
const zone = (t) => { const m = K.byRule(t), z = K.SESSIONS.find(([, a, b]) => m >= a && m < b); return z ? z[0] : null; }, nexus = (t) => { const s = O.SETTINGS.sessions.find((x) => O.inSession(t, x)); return s ? L.NAMES[s.key] : null; };
function ask({ tf, moments, bars, minutes, zones }) {
  if (zones) return zones.map(zone);
  const b = Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close, volume: 0 }))])), read = K.reader(minutes, K.byRule);
  return {
    script: moments.map((moment) => { const r = L.read({ tf, moment, bars: b }), cut = (x) => x && { p: x.p, names: x.names }; return { over: cut(r.over), under: cut(r.under), session: nexus(moment), running: order(r.running), list: order(r.all.filter((x) => x.stands && !x.running && !x.old)) }; }),
    judge: moments.map((moment) => { const r = read(tf, moment), l = r.list.filter((x) => !x.running && !x.old); return { over: near(l, r.last.c, 1), under: near(l, r.last.c, -1), session: zone(moment), running: order(r.list.filter((x) => x.running)), list: order(l) }; }),
  };
}
if (require.main === module) { let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => process.stdout.write(JSON.stringify(ask(JSON.parse(s))))); }
module.exports = { ask, near, zone, nexus };
