// A chart read in words, for tools/playground.py `read`: what the Cockpit's own code sees on every timeframe at one moment, in
// a few short lines, so nothing has to be read off a picture. The structure, the breaks, the levels, the gaps and the
// liquidity come from the functions the chart draws with. The supply and demand zones are engine/supply-demand.js. It knows
// no market and no date: it is given candles and a day's start, and names a moment by its day from there.
// The wall (23 Dec 2026: "we can't have that no more"): a model knows old charts by heart, and a few old highs with their prices
// named the market and the month on 20 of 21 days. So a price with its time is said of the last 2 days only (KNOWN). Of what
// is older, only the side and the distance in whole percent. The code sees all of it, the reader does not.
//   stdin { moment, start, bars: { "1w": [[t, o, h, l, c, v]], ... }, show: [the timeframes to say] }   -> the lines on stdout
"use strict";
const O = require("../engine/nexus-overlay.js"), D = require("../engine/drawn.js"), Z = require("../engine/supply-demand.js");
const MIN = 60000, DAY = 1440 * MIN, TF = { "1w": 10080, "1d": 1440, "4h": 240, "1h": 60, "15m": 15, "5m": 5 }, NAME = { "1w": "WEEKLY", "1d": "DAILY", "4h": "4H", "1h": "1H", "15m": "15M", "5m": "5M" };
const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayNo = (t) => Date.parse(new Date(t).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" })) / DAY;
// how far from the price a line is worth saying, in percent: what is further off says little now, and a far shape names a market
const REACH = { "1w": 40, "1d": 25, "4h": 15, "1h": 8, "15m": 4, "5m": 2 };
const KNOWN = 2 * DAY;
const px = (p) => (p >= 1000 ? p.toFixed(1) : p >= 10 ? p.toFixed(2) : p.toPrecision(4));

function read({ moment, start, bars, show, quiet }) {
  const d0 = dayNo(start), at = (t) => { const n = dayNo(t) - d0; return `d${n >= 0 ? "+" : ""}${n} ${fmt.format(new Date(t)).replace(",", "")}`; };
  const B = {}; for (const [k, l] of Object.entries(bars)) B[k] = l.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] || 0 }));
  const low = B["5m"] && B["5m"].length ? B["5m"] : Object.values(B).at(-1); if (!low || !low.length) return "No candles at this moment.";
  const price = low.at(-1).close, away = (p) => `${p >= price ? "+" : ""}${(((p - price) / price) * 100).toFixed(1)}%`;
  const fresh = (t) => t > moment - KNOWN, rough = (p) => { const n = Math.round((Math.abs(p - price) / price) * 100); return `${n ? `about ${n}%` : "less than 1%"} ${p >= price ? "over" : "under"} price`; };
  const table = O.directionTable({ W: B["1w"], D: B["1d"], "4H": B["4h"], "1H": B["1h"], "15m": B["15m"], "5m": B["5m"] }, moment);
  const rowOf = Object.fromEntries(table.rows.map((r) => [r.tf, r])), KEY = { "1w": "Weekly", "1d": "Daily", "4h": "4H", "1h": "1H", "15m": "15m", "5m": "5m" };
  const side = (v) => (!v ? "mixed" : v === 1 || v === "bull" || v === "Bullish" ? "bullish" : v === -1 || v === "bear" || v === "Bearish" ? "bearish" : String(v).toLowerCase());
  const out = [`Now ${at(moment)}${quiet ? "" : `, price ${px(price)}`}, session ${O.SETTINGS.sessions.filter((s) => O.inSession(moment, s)).map((s) => s.name).join(" and ") || "none"}. A distance is from the price now.`];
  for (const tf of Object.keys(TF)) {
    const b = B[tf], ms = TF[tf] * MIN; if (!b || b.length < 3 || (show && !show.includes(tf))) continue;
    const r = rowOf[KEY[tf]] || {}, ov = O.overlay({ tfMin: TF[tf], candles: b, h1: B["1h"] || [], h4: B["4h"] || [], d: B["1d"] || [], w: B["1w"] || [] });
    const late = b.filter((x) => fresh(x.time)), hi = Math.max(...late.map((x) => x.high)), lo = Math.min(...late.map((x) => x.low));
    out.push(`${NAME[tf]}: swing ${side(r.swing)}, internal ${side(r.internal)}, EMAs ${side(r.ema)}.${!quiet && TF[tf] <= 60 && late.length ? ` Last ${late.length} candles ${px(lo)} to ${px(hi)}, price at ${Math.round(((price - lo) / (hi - lo || 1)) * 100)}% of it.` : ""}`);
    if (quiet) continue;
    // every swing by Nexus's own word, the one still forming too. Under 1H the solid line is the 1H's, the dashed one this timeframe's own
    // (the trader, 24 Dec 2026: "nexus is the foundation ... clearly you are ignoring nexus all along")
    const lv = ov.swings.live, points = ov.swings.labels.map((q) => ({ text: q.text, y: q.y, t: q.t })).concat(lv && lv.y1 != null ? [{ text: lv.text, y: lv.y2, t: lv.t2, live: true }] : []);
    const own = ov.overlay.map((q) => ({ text: q.text, y: q.y2, t: q.t2, live: q.live })), line = (what, l) => { const n = l.slice(-4).filter((q) => fresh(q.t)); if (n.length) out.push(`  ${what}: ${n.map((q) => `${q.text} ${px(q.y)} (${at(q.t)}${q.live ? ", still forming" : ""})`).join(", ")}`); };
    line(TF[tf] < 60 ? "1H swings, the solid line" : "swings", points); line(`own ${tf} swings, the dashed line`, own);
    const eq = ov.equal.filter((q) => fresh(q.t1)); if (eq.length) out.push(`  equal: ${eq.map((q) => `${q.text} ${px(q.text === "EQH" ? Math.max(q.y1, q.y2) : Math.min(q.y1, q.y2))} (${at(q.t1)} and ${at(q.t2)})`).join(", ")}`);
    const br = ov.breaks.slice(-2).filter((x) => fresh(x.t1) && fresh(x.t2)); if (br.length) out.push(`  breaks: ${br.map((x) => `${x.text} ${x.dir === 1 ? "up" : "down"} through ${px(x.y)}, ${x.t2 + ms > moment ? "its candle still open" : `closed ${at(x.t2 + ms)}`}`).join(", ")}`);
    const near = (p) => Math.abs(p - price) / price * 100 <= REACH[tf];
    const zs = Z.standing(Z.zones(b, ms, { now: moment }), price).filter((z) => near(z.lo) || near(z.hi) || (z.lo < price && z.hi > price)); for (const z of zs) out.push(!fresh(z.t) ? `  ${z.dir === 1 ? "demand" : "supply"} from before, ${price >= z.lo && price <= z.hi ? "price is in it" : rough(z.dir === 1 ? z.hi : z.lo)}, ${z.touchedAt === null ? "fresh" : "price came back to it"}` : `  ${z.dir === 1 ? "demand" : "supply"} ${px(z.lo)} to ${px(z.hi)} (${price >= z.lo && price <= z.hi ? "price is in it" : away(z.dir === 1 ? z.hi : z.lo)}), candle ${at(z.t)}, ${z.touchedAt === null ? "fresh" : `first return ${at(z.touchedAt)}`}`);
    const gaps = D.fvgShown(b, ms, { now: moment, price }).filter((g) => !g.forming && fresh(g.t1) && (near(g.lo) || near(g.hi))); if (gaps.length) out.push(`  gaps: ${gaps.map((g) => `${g.dir === 1 ? "bullish" : "bearish"} ${px(g.lo)} to ${px(g.hi)} (${at(g.t1)})`).join(", ")}`);
    if (TF[tf] >= 15 && b.length >= 40) {
      const lq = D.liquidityShown(b).filter((x) => x.live && near(x.y) && D.sweptAt(x, b, ms, low) === null), up = lq.filter((x) => x.y > price).sort((x, y) => x.y - y.y)[0], dn = lq.filter((x) => x.y < price).sort((x, y) => y.y - x.y)[0];
      if (up || dn) out.push(`  liquidity not taken: ${[up && (fresh(up.t1) ? `above ${px(up.y)} (${away(up.y)}, ${at(up.t1)})` : `an older high, ${rough(up.y)}`), dn && (fresh(dn.t1) ? `below ${px(dn.y)} (${away(dn.y)}, ${at(dn.t1)})` : `an older low, ${rough(dn.y)}`)].filter(Boolean).join(", ")}`);
    }
    if (tf === "1h") { const l = ov.levels; if (l.length) out.push(`  levels: ${l.map((x) => `${x.text} ${/W|M/.test(x.text) ? rough(x.y) : px(x.y)}`).join(", ")}`); }
    if (tf === "15m") {
      const last = {}; for (const x of ov.sessions.boxes) if (!last[x.key] || x.t1 > last[x.key].t1) last[x.key] = x;
      const s = Object.values(last).filter((x) => fresh(x.t1)).sort((x, y) => x.t1 - y.t1); if (s.length) out.push(`  sessions: ${s.map((x) => `${x.name} ${px(x.bottom)} to ${px(x.top)} (${at(x.t1)})`).join(", ")}`);
    }
  }
  return out.join("\n");
}
// the zone that holds one candle, his way (engine/supply-demand.js around): { zone: { dir, t }, bars: closed ones } as JSON
// zone { price } instead: the closest demand and supply to that price. layers { price }: every timeframe's, bars by timeframe
const barsOf = (l) => l.map(([time, open, high, low, close]) => ({ time, open, high, low, close }));
const zoneAt = ({ zone, bars }) => { const b = barsOf(bars); return JSON.stringify(zone.price ? Z.nearest(b, zone.price) : Z.around(b, zone.dir, zone.t)); };
if (require.main === module) { let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => { const q = JSON.parse(s); process.stdout.write((q.layers ? JSON.stringify(Z.layers(Object.fromEntries(Object.entries(q.bars).map(([k, l]) => [k, barsOf(l)])), q.layers.price)) : q.zone ? zoneAt(q) : read(q)) + "\n"); }); }
module.exports = { read, KNOWN };
