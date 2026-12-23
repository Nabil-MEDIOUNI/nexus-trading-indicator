// A chart read in words, for tools/playground.py `read`: what the Cockpit's own code sees on every timeframe at one moment, in
// a few short lines, so nothing has to be read off a picture. The structure, the breaks, the levels, the gaps and the
// liquidity come from the functions the chart draws with. The supply and demand zones are engine/supply-demand.js. It knows
// no market and no date: it is given candles and a day's start, and names a moment by its day from there.
//   stdin { moment, start, bars: { "1w": [[t, o, h, l, c, v]], ... }, show: [the timeframes to say] }   -> the lines on stdout
"use strict";
const O = require("../engine/nexus-overlay.js"), D = require("../engine/drawn.js"), Z = require("../engine/supply-demand.js");
const MIN = 60000, DAY = 1440 * MIN, TF = { "1w": 10080, "1d": 1440, "4h": 240, "1h": 60, "15m": 15, "5m": 5 }, NAME = { "1w": "WEEKLY", "1d": "DAILY", "4h": "4H", "1h": "1H", "15m": "15M", "5m": "5M" };
const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayNo = (t) => Date.parse(new Date(t).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" })) / DAY;
// how far from the price a line is worth saying, in percent: what is further off says little now, and a far shape names a market
const REACH = { "1w": 40, "1d": 25, "4h": 15, "1h": 8, "15m": 4, "5m": 2 };
const px = (p) => (p >= 1000 ? p.toFixed(1) : p >= 10 ? p.toFixed(2) : p.toPrecision(4));

function read({ moment, start, bars, show }) {
  const d0 = dayNo(start), at = (t) => { const n = dayNo(t) - d0; return `d${n >= 0 ? "+" : ""}${n} ${fmt.format(new Date(t)).replace(",", "")}`; };
  const B = {}; for (const [k, l] of Object.entries(bars)) B[k] = l.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] || 0 }));
  const low = B["5m"] && B["5m"].length ? B["5m"] : Object.values(B).at(-1); if (!low || !low.length) return "No candles at this moment.";
  const price = low.at(-1).close, away = (p) => `${p >= price ? "+" : ""}${(((p - price) / price) * 100).toFixed(1)}%`;
  const table = O.directionTable({ W: B["1w"], D: B["1d"], "4H": B["4h"], "1H": B["1h"], "15m": B["15m"], "5m": B["5m"] }, moment);
  const rowOf = Object.fromEntries(table.rows.map((r) => [r.tf, r])), KEY = { "1w": "Weekly", "1d": "Daily", "4h": "4H", "1h": "1H", "15m": "15m", "5m": "5m" };
  const side = (v) => (!v ? "mixed" : v === 1 || v === "bull" || v === "Bullish" ? "bullish" : v === -1 || v === "bear" || v === "Bearish" ? "bearish" : String(v).toLowerCase());
  const out = [`Now ${at(moment)}, price ${px(price)}, session ${O.SETTINGS.sessions.filter((s) => O.inSession(moment, s)).map((s) => s.name).join(" and ") || "none"}. A distance is from the price now.`];
  for (const tf of Object.keys(TF)) {
    const b = B[tf], ms = TF[tf] * MIN; if (!b || b.length < 3 || (show && !show.includes(tf))) continue;
    const r = rowOf[KEY[tf]] || {}, ov = O.overlay({ tfMin: TF[tf], candles: b, h1: B["1h"] || [], h4: B["4h"] || [], d: B["1d"] || [], w: B["1w"] || [] });
    const hi = Math.max(...b.slice(-60).map((x) => x.high)), lo = Math.min(...b.slice(-60).map((x) => x.low));
    out.push(`${NAME[tf]}: swing ${side(r.swing)}, internal ${side(r.internal)}, EMAs ${side(r.ema)}. Last 60 candles ${px(lo)} to ${px(hi)}, price at ${Math.round(((price - lo) / (hi - lo || 1)) * 100)}% of it.`);
    const sw = ov.swings.labels.slice(-3); if (sw.length) out.push(`  swings: ${sw.map((s) => `${s.text} ${px(s.y)} (${at(s.t)})`).join(", ")}`);
    const br = ov.breaks.slice(-2); if (br.length) out.push(`  breaks: ${br.map((x) => `${x.text} ${x.dir === 1 ? "up" : "down"} through ${px(x.y)}, closed ${at(Math.min(x.t2 + ms, moment))}`).join(", ")}`);
    const near = (p) => Math.abs(p - price) / price * 100 <= REACH[tf];
    const zs = Z.standing(Z.zones(b, ms, { now: moment }), price).filter((z) => near(z.lo) || near(z.hi) || (z.lo < price && z.hi > price)); for (const z of zs) out.push(`  ${z.dir === 1 ? "demand" : "supply"} ${px(z.lo)} to ${px(z.hi)} (${price >= z.lo && price <= z.hi ? "price is in it" : away(z.dir === 1 ? z.hi : z.lo)}), candle ${at(z.t)}, ${z.touchedAt === null ? "fresh" : `first return ${at(z.touchedAt)}`}`);
    const gaps = D.fvgShown(b, ms, { now: moment, price }).filter((g) => !g.forming && (near(g.lo) || near(g.hi))); if (gaps.length) out.push(`  gaps: ${gaps.map((g) => `${g.dir === 1 ? "bullish" : "bearish"} ${px(g.lo)} to ${px(g.hi)} (${at(g.t1)})`).join(", ")}`);
    if (TF[tf] >= 15 && b.length >= 40) {
      const lq = D.liquidityShown(b).filter((x) => x.live && near(x.y) && D.sweptAt(x, b, ms, low) === null), up = lq.filter((x) => x.y > price).sort((x, y) => x.y - y.y)[0], dn = lq.filter((x) => x.y < price).sort((x, y) => y.y - x.y)[0];
      if (up || dn) out.push(`  liquidity not taken: ${[up && `above ${px(up.y)} (${away(up.y)}, ${at(up.t1)})`, dn && `below ${px(dn.y)} (${away(dn.y)}, ${at(dn.t1)})`].filter(Boolean).join(", ")}`);
    }
    if (tf === "1h") { const lv = ov.levels; if (lv.length) out.push(`  levels: ${lv.map((x) => `${x.text} ${px(x.y)}`).join(", ")}`); }
    if (tf === "15m") {
      const last = {}; for (const x of ov.sessions.boxes) if (!last[x.key] || x.t1 > last[x.key].t1) last[x.key] = x;
      const s = Object.values(last).sort((x, y) => x.t1 - y.t1); if (s.length) out.push(`  sessions: ${s.map((x) => `${x.name} ${px(x.bottom)} to ${px(x.top)} (${at(x.t1)})`).join(", ")}`);
    }
  }
  return out.join("\n");
}
// the zone that holds one candle, his way (engine/supply-demand.js around): { zone: { dir, t }, bars: closed ones } as JSON
// zone { price } instead: the closest demand and supply to that price
const zoneAt = ({ zone, bars }) => { const b = bars.map(([time, open, high, low, close]) => ({ time, open, high, low, close })); return JSON.stringify(zone.price ? Z.nearest(b, zone.price) : Z.around(b, zone.dir, zone.t)); };
if (require.main === module) { let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => { const q = JSON.parse(s); process.stdout.write((q.zone ? zoneAt(q) : read(q)) + "\n"); }); }
module.exports = { read };
