// The trader's concept, 2026-10-31, as a detector on the Cockpit's own engine (simulation, not research):
//   an earlier session's high (low) is taken, before the window opens or inside it; the first 15m change of character against
//   the take, inside the window or after it closed (until the next window opens); wait for price to come back and enter; stop
//   beyond what was swept; target 1.5R; the bias (Daily, 4H, 1H swing) is reported, not used, so the run shows what it adds.
//   London on the Asia high/low; New York AM on the London and Asia high/low.
// node cockpit/research/liquidity-turn/sim-2026-10-31.js <from YYYY-MM-DD> <to YYYY-MM-DD> [coin]
// Its first run (BTC, 2026-10-19 to 2026-10-30): sim-2026-10-31-btc.json. The five trades are found, see README.md.
"use strict";
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const CK = path.join(__dirname, "..", ".."), M = require(path.join(CK, "engine/market.js")), P = require(path.join(CK, "engine/position-play.js"));
const DB = require(path.join(CK, "tools", "data-home.js")).HISTORY_DB;
const MIN = 60000, H = 60 * MIN, DAY = 24 * H;
const from = Date.parse(process.argv[2] + "T00:00:00Z"), to = Date.parse(process.argv[3] + "T00:00:00Z"), coin = process.argv[4] || "BTC";
const db = new DatabaseSync(DB, { readOnly: true });
const agg = (tf, a, z) => db.prepare("SELECT t, o, h, l, c FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, a, z).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
const m1 = (a, z) => db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, a, z).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));

const b15 = agg("15m", from - 10 * DAY, to + 2 * DAY), b5 = agg("5m", from - 10 * DAY, to + 2 * DAY);
const htf = { D: agg("1d", from - 400 * DAY, to + DAY), "4H": agg("4h", from - 120 * DAY, to + DAY), "1H": agg("1h", from - 40 * DAY, to + DAY) };
const it15 = M.internalStructureSeries(b15, 1), it5 = M.internalStructureSeries(b5, 1);
const sw = Object.fromEntries(Object.entries(htf).map(([k, b]) => [k, { b, s: M.swingStructureSeries(b, 10) }]));
const MS = { D: DAY, "4H": 4 * H, "1H": H };
// the bias at moment t: each timeframe's swing bias on its last candle closed by t
function bias(t) {
  const out = {};
  for (const [k, { b, s }] of Object.entries(sw)) { let i = -1; for (let j = b.length - 1; j >= 0; j--) if (b[j].time + MS[k] <= t) { i = j; break; } out[k] = i >= 0 ? s[i].bias : 0; }
  return out;
}
// a New York clock time on the New York day that holds UTC moment `day` (noon UTC of the day)
const ny = (dayUtc, hours) => { const off = M.nyOffsetHours(dayUtc + 12 * H); return dayUtc + (hours + off) * H; };
const hiLo = (a, z) => { let hi = -Infinity, lo = Infinity, hiAt = 0, loAt = 0; for (const b of b5) { if (b.time < a || b.time + 5 * MIN > z) continue; if (b.high > hi) { hi = b.high; hiAt = b.time; } if (b.low < lo) { lo = b.low; loAt = b.time; } } return { hi, lo, hiAt, loAt }; };

const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const nyF = new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" });
const at = (t) => `${berlin.format(new Date(t))} (${nyF.format(new Date(t))})`;

const out = [];
for (let d = from; d < to; d += DAY) {
  // the NY trading day d: Asia 20:00 to 24:00 of the evening before, London 02:00 to 05:00, NY AM 09:30 to 11:00
  const asia = [ny(d - DAY, 20), ny(d - DAY, 24)], lon = [ny(d, 2), ny(d, 5)], nyam = [ny(d, 9.5), ny(d, 11)], nypm = ny(d, 13.5);
  const A = hiLo(...asia), L = hiLo(...lon);
  const windows = [
    { name: "London", w: lon, next: nyam[0], refs: [{ name: "Asia", ...A, end: asia[1] }] },
    { name: "NY AM", w: nyam, next: nypm, refs: [{ name: "London", ...L, end: lon[1] }, { name: "Asia", ...A, end: asia[1] }] },
  ];
  for (const W of windows) {
    for (const side of [-1, 1]) {
      // the take: the first 1m candle after the reference session that trades beyond its high (sell) or low (buy), before the
      // window closes; with two references (NY AM) the last of them taken first counts as the take, all taken are named
      const takes = [];
      for (const R of W.refs) {
        const lvl = side === -1 ? R.hi : R.lo; if (!isFinite(lvl)) continue;
        const mins = m1(R.end, W.w[1]); const hit = mins.find((b) => (side === -1 ? b.high > lvl : b.low < lvl));
        if (hit) takes.push({ ref: R.name, level: lvl, t: hit.time, before: hit.time < W.w[0] });
      }
      if (!takes.length) continue;
      const take = takes.reduce((a, b) => (b.t > a.t ? b : a));
      // a take that came before the window but the level was already broken long before (price living beyond it at the open)
      // still counts: the trader's 30 Oct trade took the Asia high at 05:17 Berlin and closed above it at 06:00
      // the first change of character against the take, closed after the take and after the window opened, before the next one
      for (const [tfName, bars, it, ms] of [["15m", b15, it15, 15 * MIN], ["5m", b5, it5, 5 * MIN]]) {
        let c = -1;
        for (let i = 0; i < bars.length; i++) {
          const close = bars[i].time + ms; if (close <= Math.max(take.t, W.w[0]) || close > W.next) continue;
          const e = it[i]; if (e && e.isChoch && e.dir === side) { c = i; break; }
        }
        if (c < 0) continue;
        const cClose = bars[c].time + ms;
        // what was swept: the extreme from the take to the change of character
        let ext = side === -1 ? -Infinity : Infinity;
        for (const b of m1(take.t, cClose)) ext = side === -1 ? Math.max(ext, b.high) : Math.min(ext, b.low);
        const lvlBroken = it[c].level, legHalf = (ext + bars[c].close) / 2;
        out.push({ day: new Date(d).toISOString().slice(0, 10), window: W.name, side, tf: tfName, takes, take, chochAt: cClose, chochInside: cClose <= W.w[1], ext, broken: lvlBroken, cClose: bars[c].close, half: legHalf, bias: bias(cClose) });
      }
    }
  }
}

// how each entry rule would have played (1.5R, stop 0.005 percent beyond the sweep's extreme), on the 1m minutes, no time limit
function playFrom(s, entry, kind) {
  const stop = s.ext * (1 - s.side * 0.00005), risk = Math.abs(entry - stop), target = entry + s.side * 1.5 * risk;
  const res = P.play(m1(s.chochAt, s.chochAt + 7 * DAY), { side: s.side, entryTime: s.chochAt, entry, stop, target }, []);
  return { kind, entry: +entry.toFixed(1), stop: +stop.toFixed(1), target: +target.toFixed(1), exit: res.exit, R: res.R };
}
const rows = out.map((s) => Object.assign(s, { plays: [playFrom(s, s.broken, "the broken level"), playFrom(s, s.half, "0.5 of the leg"), playFrom(s, s.cClose, "at the close")] }));
console.log(JSON.stringify(rows.map((s) => ({ day: s.day, window: s.window, side: s.side === -1 ? "sell" : "buy", tf: s.tf, took: s.takes.map((x) => `${x.ref} ${x.level} at ${at(x.t)}${x.before ? " before the window" : ""}`), choch: at(s.chochAt) + (s.chochInside ? " inside" : " after the window"), swept: s.ext, bias: s.bias, plays: s.plays }))));
