// The killzone strategies (docs/cockpit.md 0.9, D32, D33, plan 8.3). Pure: each strategy reads only a state of
// engine/strategy-run.js (what was known at its moment) and returns a candidate or nothing. The same code runs the backtest and the
// live forming positions.
//
// Shared rules (D33):
//   - the base bias is the 1H swing bias; the trade goes with it (4H, Daily, Weekly are conditions, engine/conditions.js)
//   - the trigger is a CHoCH on the trigger timeframe (5m or 15m) in the trade's direction, known at this very close; entry at
//     that close
//   - the stop goes beyond the setup's own extreme plus 0.1 ATR(14) of the trigger timeframe; a stop wider than 1% of price skips
//   - the target is the nearest Nexus level in the trade's direction at least 1.5R away; none means no trade
//
//   STRATEGIES.A / .B / .C (state, opts) -> { candidate } | { skip: reason } | null (no setup at all)
//     opts: { trigTf: "5m" | "15m" }
//   candidate: { coin, side: 1 | -1, entry, stop, target, r, knownAt, strategy, trigTf, killzone, why: [text] }
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./zones.js"), require("./market.js"));
  else root.NexusStrategies = factory(root.NexusZones, root.NexusMarket);
})(typeof self !== "undefined" ? self : this, function (Z, E) {
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const TF_MS = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY, "1w": 7 * DAY };
  const RULES = { minR: 1.5, stopAtr: 0.1, maxStopPct: 0.01, sweepLookback: 12, zoneLookback: 4 };
  const fmt = (x) => (Math.abs(x) >= 100 ? x.toFixed(2) : x.toPrecision(6));
  const iso = (t) => new Date(t).toISOString().slice(0, 16).replace("T", " ") + " UTC";

  // the trigger: a CHoCH on the trigger timeframe known at this close, in direction dir
  const trigger = (s, tf, dir) => s.recent(tf, (e) => e.kind === "choch" && e.dir === dir && e.knownAt === s.t, s.t, 1)[0] || null;

  // the last n closed candles of a timeframe, oldest first
  function lastCandles(s, tf, n) {
    const { list, n: m } = s.bars(tf);
    return list.slice(Math.max(0, m - n), m);
  }

  // every Nexus level known now: [{ price, name }]
  function levels(s) {
    const out = [], since4d = s.t - 4 * DAY;
    // session highs and lows still untaken (the 3 most recent of each session)
    const taken = new Set(s.recent("5m", (e) => e.kind === "taken", since4d).map((e) => `${e.key}|${e.sessionStart}|${e.side}`));
    for (const e of s.recent("5m", (x) => x.kind === "session", since4d)) {
      if (!taken.has(`${e.key}|${e.drawnAt}|high`)) out.push({ price: e.high, name: `${e.key} high` });
      if (!taken.has(`${e.key}|${e.drawnAt}|low`)) out.push({ price: e.low, name: `${e.key} low` });
    }
    // previous Daily, 4H and Weekly high and low
    for (const [tf, n] of [["1d", "PD"], ["4h", "P4H"], ["1w", "PW"]]) { const c = s.candle(tf); if (c) out.push({ price: c.high, name: n + "H" }, { price: c.low, name: n + "L" }); }
    // the recent swing pivots of 1H and 4H
    for (const tf of ["1h", "4h"]) for (const e of s.recent(tf, (x) => x.kind === "swing", s.t - 30 * DAY, 12)) out.push({ price: e.price, name: `${tf} ${e.label}` });
    // equal highs and lows of 15m and 1H
    for (const tf of ["15m", "1h"]) for (const e of s.recent(tf, (x) => x.kind === "eqh" || x.kind === "eql", s.t - 10 * DAY, 8)) out.push({ price: e.level2, name: `${tf} ${e.kind.toUpperCase()}` });
    // the near edge of the 1H FVGs still open
    const ended = new Set(s.recent("1h", (e) => e.kind === "fvg-end", s.t - 20 * DAY).map((e) => e.id.replace(/\|end$/, "")));
    for (const e of s.recent("1h", (x) => x.kind === "fvg" && !ended.has(x.id), s.t - 20 * DAY, 10)) out.push({ price: e.dir === 1 ? e.hi : e.lo, name: "1h FVG" });
    return out;
  }

  // entry, stop, target and R, or a skip reason
  function plan(s, { strategy, dir, trigTf, extreme, extra = [], only = false, why, opts = {} }) {
    const entry = s.candle(trigTf).close, atr = s.atr(trigTf), maxStop = opts.maxStopPct || RULES.maxStopPct;
    // the 1H structure stop: beyond the last 1H swing point on the stop side, if it is further than the setup's own extreme
    if (opts.stop === "swing1h") { const sw = s.recent("1h", (e) => e.kind === "swing" && e.side === (dir === 1 ? "low" : "high"), s.t - 30 * DAY, 1)[0]; if (sw && (extreme - sw.price) * dir > 0) extreme = sw.price; }
    if (atr === null) return { skip: "no ATR yet" };
    const stop = extreme - dir * RULES.stopAtr * atr, risk = (entry - stop) * dir;
    if (!(risk > 0)) return { skip: "stop not beyond the entry" };
    if (risk / entry > maxStop) return { skip: `stop wider than ${maxStop * 100}% of price` };
    let best = null;
    for (const l of only ? extra : levels(s).concat(extra)) {
      const d = (l.price - entry) * dir;
      if (d >= RULES.minR * risk && (!best || d < (best.price - entry) * dir)) best = l;
    }
    if (!best) return { skip: only ? "no target at 1.5R or more" : "no Nexus level at 1.5R or more" };
    return {
      candidate: {
        coin: s.coin, side: dir, entry, stop, target: best.price, r: ((best.price - entry) * dir) / risk, knownAt: s.t,
        strategy, trigTf, killzone: s.killzone,
        why: why.concat([`entry ${fmt(entry)} at the ${trigTf} close ${iso(s.t)}`, `stop ${fmt(stop)} (beyond ${fmt(extreme)} + 0.1 ATR)`, `target ${fmt(best.price)}: ${best.name}, ${(((best.price - entry) * dir) / risk).toFixed(2)}R`]),
      },
    };
  }

  // A, sweep then continuation: inside this killzone a trigger candle wicked beyond liquidity (an untaken session or period level,
  // a swing point, equal highs or lows) against the bias and closed back inside; now a CHoCH with the bias. Stop beyond the sweep's wick.
  function A(s, { trigTf }) {
    const dir = s.bias("1h");
    if (!dir || !trigger(s, trigTf, dir)) return null;
    const recent = lastCandles(s, trigTf, RULES.sweepLookback + 1).slice(0, -1).filter((c) => c.time >= s.t - 4 * HOUR);
    const side = dir === 1 ? "low" : "high";
    for (let i = recent.length - 1; i >= 0; i--) {
      const c = recent[i], before = s.past(c.time); // the levels as they stood when the sweep candle opened
      if (before.killzone !== s.killzone && s.past(c.time + TF_MS[trigTf]).killzone !== s.killzone) continue;
      // liquidity only: session and period levels, swing points, equal highs and lows (an FVG edge is not liquidity)
      const lv = levels(before).filter((l) => !/FVG/.test(l.name) && /(low|L)$/.test(l.name) === (side === "low") && Z.sweep(c, l.price, side));
      if (!lv.length) continue;
      const after = lastCandles(s, trigTf, recent.length - i + 1);
      const extreme = dir === 1 ? Math.min(...after.map((x) => x.low)) : Math.max(...after.map((x) => x.high));
      return plan(s, { strategy: "A", dir, trigTf, extreme, why: [`1H swing bias ${dir === 1 ? "up" : "down"}`, `sweep of ${lv.map((l) => l.name).join(", ")} at ${iso(c.time)}`, `${trigTf} CHoCH ${dir === 1 ? "up" : "down"}`] });
    }
    return null;
  }

  // B, continuation from a zone: price came into a 1H order block or 1H FVG with the bias (still valid) within the last few trigger
  // candles; now a CHoCH with the bias. Stop beyond the zone's far edge or the retracement's extreme, whichever is further.
  function B(s, { trigTf }) {
    const dir = s.bias("1h");
    if (!dir || !trigger(s, trigTf, dir)) return null;
    const ended = new Set(s.recent("1h", (e) => e.kind === "ob-end" || e.kind === "fvg-end", s.t - 30 * DAY).map((e) => e.id.replace(/\|end$/, "")));
    const zones = s.recent("1h", (e) => (e.kind === "ob" || e.kind === "fvg") && e.dir === dir && !ended.has(e.id), s.t - 30 * DAY, 20);
    const recent = lastCandles(s, trigTf, RULES.zoneLookback), entry = s.candle(trigTf).close;
    for (const z of zones) {
      if (dir === 1 ? entry < z.lo : entry > z.hi) continue; // price must not sit beyond the zone
      const inZone = recent.some((c) => (dir === 1 ? c.low <= z.hi : c.high >= z.lo));
      if (!inZone) continue;
      const retr = dir === 1 ? Math.min(...recent.map((c) => c.low)) : Math.max(...recent.map((c) => c.high));
      const far = dir === 1 ? z.lo : z.hi, extreme = dir === 1 ? Math.min(far, retr) : Math.max(far, retr);
      return plan(s, { strategy: "B", dir, trigTf, extreme, why: [`1H swing bias ${dir === 1 ? "up" : "down"}`, `price in the 1H ${z.kind === "ob" ? "order block" : "FVG"} ${fmt(z.lo)} to ${fmt(z.hi)} (known ${iso(z.knownAt)})`, `${trigTf} CHoCH ${dir === 1 ? "up" : "down"}`] });
    }
    return null;
  }

  // C, the higher-timeframe CHoCH retracement (D15): a 4H or 1H CHoCH with the bias whose breaking leg left an FVG, price has not
  // gone back to the leg's origin; zones the leg's 0.5, that FVG and an order block inside the leg; price reached a zone within the
  // last few trigger candles; now a CHoCH with the bias. Stop beyond the deepest zone touched or the retracement's extreme.
  function C(s, { trigTf }) {
    const dir = s.bias("1h");
    if (!dir || !trigger(s, trigTf, dir)) return null;
    for (const [htf, age] of [["4h", 10 * DAY], ["1h", 4 * DAY]]) {
      const ch = s.recent(htf, (e) => e.kind === "choch", s.t - age, 1)[0];
      if (!ch || ch.dir !== dir) continue;
      const ms = TF_MS[htf], { list, n } = s.bars(htf);
      const i0 = list.findIndex((c) => c.time >= ch.pivotAt), i1 = list.findIndex((c) => c.time === ch.drawnAt);
      if (i0 < 0 || i1 < i0) continue;
      const legBars = list.slice(i0, n);
      const origin = dir === 1 ? Math.min(...list.slice(Math.max(0, i0 - 3), i1 + 1).map((c) => c.low)) : Math.max(...list.slice(Math.max(0, i0 - 3), i1 + 1).map((c) => c.high));
      const extremeLeg = dir === 1 ? Math.max(...legBars.map((c) => c.high)) : Math.min(...legBars.map((c) => c.low));
      // after the CHoCH no wick may have come back to the origin
      const afterCh = list.slice(i1 + 1, n).concat(lastCandles(s, trigTf, 400).filter((c) => c.time >= ch.knownAt));
      if (afterCh.some((c) => (dir === 1 ? c.low <= origin : c.high >= origin))) continue;
      const fvg = s.recent(htf, (e) => e.kind === "fvg" && e.dir === dir && e.drawnAt >= list[i0].time && e.drawnAt <= ch.drawnAt + ms, s.t - age - 30 * DAY, 1)[0];
      if (!fvg) continue; // D15: the breaking leg left an FVG
      const ob = s.recent(htf, (e) => e.kind === "ob" && e.dir === dir && e.impulseAt >= list[i0].time && e.impulseAt <= ch.drawnAt, s.t - age - 30 * DAY, 1)[0];
      const half = Z.half(origin, extremeLeg);
      const recent = lastCandles(s, trigTf, RULES.zoneLookback);
      const reach = (top) => recent.some((c) => (dir === 1 ? c.low <= top : c.high >= top));
      const zones = [{ name: "0.5", top: half, far: half }, { name: "FVG", top: dir === 1 ? fvg.hi : fvg.lo, far: dir === 1 ? fvg.lo : fvg.hi }];
      if (ob) zones.push({ name: "order block", top: dir === 1 ? ob.hi : ob.lo, far: dir === 1 ? ob.lo : ob.hi });
      const hit = zones.filter((z) => reach(z.top));
      if (!hit.length) continue;
      const retr = dir === 1 ? Math.min(...recent.map((c) => c.low)) : Math.max(...recent.map((c) => c.high));
      const deepest = dir === 1 ? Math.min(retr, ...hit.map((z) => z.far)) : Math.max(retr, ...hit.map((z) => z.far));
      const res = plan(s, { strategy: "C", dir, trigTf, extreme: deepest, extra: [{ price: extremeLeg, name: `${htf} leg extreme` }], why: [`1H swing bias ${dir === 1 ? "up" : "down"}`, `${htf} CHoCH ${dir === 1 ? "up" : "down"} at ${iso(ch.knownAt)}, leg ${fmt(origin)} to ${fmt(extremeLeg)} with an FVG`, `price reached ${hit.map((z) => z.name).join(" + ")} (${hit.length} of ${zones.length})`, `${trigTf} CHoCH ${dir === 1 ? "up" : "down"}`] });
      if (res.candidate) res.candidate.zonesTouched = hit.length;
      return res;
    }
    return null;
  }

  // N, the narrative zone trade (the trader's transcript "Why most traders stay broke", 2026-10-03): the Daily swing bias says who is
  // in control; the zone is a 4H demand (long) or supply (short) zone, the trader's order block (the base before an impulsive move),
  // still valid; price trades back into it within the last 8 trigger candles and the trigger timeframe shifts structure with the
  // bias (a CHoCH) while price is still near the zone (within 1 ATR of the 1H). Stop beyond the zone's far edge or the low (high)
  // made in it. Target: the opposite 4H swing point the narrative draws to (the nearest at 1.5R or more, within 30 days), nothing else.
  function N(s, { trigTf }) {
    const dir = s.bias("1d");
    if (!dir || !trigger(s, trigTf, dir)) return null;
    const atr1h = s.atr("1h");
    if (!atr1h) return null;
    const ended = new Set(s.recent("4h", (e) => e.kind === "ob-end", s.t - 60 * DAY).map((e) => e.id.replace(/\|end$/, "")));
    const zones = s.recent("4h", (e) => e.kind === "ob" && e.dir === dir && !ended.has(e.id), s.t - 30 * DAY, 10);
    const recent = lastCandles(s, trigTf, 8), entry = s.candle(trigTf).close;
    for (const z of zones) {
      const near = dir === 1 ? z.hi : z.lo, far = dir === 1 ? z.lo : z.hi;
      if ((entry - near) * dir > atr1h || (entry - far) * dir <= 0) continue; // still near the zone, not beyond it
      if (!recent.some((c) => (dir === 1 ? c.low <= z.hi : c.high >= z.lo))) continue; // price came into the zone
      const made = dir === 1 ? Math.min(...recent.map((c) => c.low)) : Math.max(...recent.map((c) => c.high));
      const extreme = dir === 1 ? Math.min(far, made) : Math.max(far, made);
      const opposite = s.recent("4h", (e) => e.kind === "swing" && e.side === (dir === 1 ? "high" : "low"), s.t - 30 * DAY, 10).map((e) => ({ price: e.price, name: `4h ${e.label}` }));
      return plan(s, { strategy: "N", dir, trigTf, extreme, extra: opposite, only: true, why: [`Daily swing bias ${dir === 1 ? "up" : "down"}`, `price in the 4H ${dir === 1 ? "demand" : "supply"} zone ${fmt(z.lo)} to ${fmt(z.hi)} (known ${iso(z.knownAt)})`, `${trigTf} CHoCH ${dir === 1 ? "up" : "down"}`] });
    }
    return null;
  }

  // D, the flip after invalidation (the transcript's alternative scenario; 0.5.7 and strategy N: zones that price comes back into
  // are traded through more often than they hold): a 4H zone (the trader's order block) was closed through in the last 24 hours;
  // the trade goes the way of the break; now a trigger CHoCH that way inside a killzone. Stop beyond the extreme of the last 8 trigger
  // candles (the pullback after the break). Target the nearest Nexus level at 1.5R or more (D33).
  function D(s, { trigTf, ...opts }) {
    const brk = s.recent("4h", (e) => e.kind === "ob-end", s.t - DAY, 1)[0];
    if (!brk) return null;
    const dir = -brk.dir;
    if (!trigger(s, trigTf, dir)) return null;
    const recent = lastCandles(s, trigTf, 8);
    const extreme = dir === 1 ? Math.min(...recent.map((c) => c.low)) : Math.max(...recent.map((c) => c.high));
    return plan(s, { strategy: "D", dir, trigTf, extreme, opts, why: [`4H ${brk.dir === 1 ? "demand" : "supply"} zone ${fmt(brk.lo)} to ${fmt(brk.hi)} closed through at ${iso(brk.knownAt)}`, `trade the break: ${dir === 1 ? "long" : "short"}`, `${trigTf} CHoCH ${dir === 1 ? "up" : "down"}`] });
  }

  // M, momentum after a 4H swing bias change (the one layer 1 finding that held on both sources, 0.5.3): the 4H swing bias changed
  // to the trade's direction in the last 3 days; now a trigger CHoCH that way inside a killzone. Stop beyond the extreme of the last
  // 8 trigger candles. Target the nearest Nexus level at 1.5R or more (D33).
  function M(s, { trigTf, ...opts }) {
    const ch = s.recent("4h", (e) => e.kind === "bias", s.t - 3 * DAY, 1)[0];
    if (!ch || s.bias("4h") !== ch.dir) return null;
    const dir = ch.dir;
    if (!trigger(s, trigTf, dir)) return null;
    const recent = lastCandles(s, trigTf, 8);
    const extreme = dir === 1 ? Math.min(...recent.map((c) => c.low)) : Math.max(...recent.map((c) => c.high));
    return plan(s, { strategy: "M", dir, trigTf, extreme, opts, why: [`4H swing bias changed ${dir === 1 ? "up" : "down"} at ${iso(ch.knownAt)}`, `${trigTf} CHoCH ${dir === 1 ? "up" : "down"}`] });
  }

  // H, the higher-timeframe bias change at its own scale (layer 1, 0.5.3: a 4H or Daily swing bias change carries direction over a
  // full ATR of that timeframe, on both sources): the swing bias of opts.htf ("4h" or "1d") changed in the last 24 hours and still
  // holds; enter at the first killzone trigger close after the change (no other trigger). Stop 1 ATR(14) of that timeframe beyond the
  // entry, target 1.5R. One trade per change.
  function Hb(s, { trigTf, htf = "4h" }) {
    const ch = s.recent(htf, (e) => e.kind === "bias", s.t - DAY, 1)[0];
    if (!ch || s.bias(htf) !== ch.dir) return null;
    const ms = TF_MS[trigTf];
    for (let c = s.t - ms; c > ch.knownAt; c -= ms) if (["London", "NYAM", "NYPM"].includes(s.past(c).killzone)) return null; // not the first killzone close after it
    const dir = ch.dir, entry = s.candle(trigTf).close, atr = s.atr(htf);
    if (!atr) return { skip: "no ATR yet" };
    const stop = entry - dir * atr, target = entry + dir * 1.5 * atr;
    return { candidate: { coin: s.coin, side: dir, entry, stop, target, r: 1.5, knownAt: s.t, strategy: "H", trigTf, killzone: s.killzone, why: [`${htf} swing bias changed ${dir === 1 ? "up" : "down"} at ${iso(ch.knownAt)}`, `first killzone close after it: ${iso(s.t)}`, `stop and target at 1 and 1.5 ATR(${htf}) = ${fmt(atr)}`] } };
  }

  // ---- P, the ICT daily profile (the transcript "Master ICT Killzones in 6 minutes", 2026-10-04): Asia (20:00 to 24:00 New York)
  // builds the range; London (02:00 to 05:00) takes one side of it; the market expands in the higher-timeframe direction; New York
  // (07:00 to 10:00, the video's killzone) retraces into the London expansion and continues. The entry is a LIMIT order at the 15m
  // order block (the trader's definition), the stop beyond the block, the target a fixed multiple (the video: 1:3). Returns
  // { order: { side, entry, stop, target, r, knownAt, validUntil, strategy, why } }: the order fills only if price trades back to it.
  const nyHour = (t) => { const d = new Date(t - E.nyOffsetHours(t) * 3600000); return d.getUTCHours() + d.getUTCMinutes() / 60; };
  const nyDayStart = (t) => { const off = E.nyOffsetHours(t) * 3600000, d = new Date(t - off); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + off; };
  const inLondon = (t) => { const h = nyHour(t); return h >= 2 && h < 5; };
  const inNyIct = (t) => { const h = nyHour(t); return h >= 7 && h < 10; };
  function order(s, { strategy, dir, ob, rr, why }) {
    const atr = s.atr("15m");
    if (!atr) return { skip: "no ATR yet" };
    const entry = dir === 1 ? ob.hi : ob.lo, stop = (dir === 1 ? ob.lo : ob.hi) - dir * 0.1 * atr, risk = (entry - stop) * dir;
    if (!(risk > 0)) return { skip: "no risk" };
    if (risk / entry > 0.03) return { skip: "stop wider than 3% of price" };
    const close = s.candle("15m").close;
    if ((close - entry) * dir <= 0) return { skip: "price already beyond the entry" };
    return { order: { coin: s.coin, side: dir, entry, stop, target: entry + dir * rr * risk, r: rr, knownAt: s.t, validUntil: nyDayStart(s.t - 1) + 10 * 3600000, strategy, trigTf: "15m", killzone: inLondon(s.t - 1) ? "London" : "NYICT", why: why.concat([`${dir === 1 ? "buy" : "sell"} limit ${fmt(entry)} at the 15m order block ${fmt(ob.lo)} to ${fmt(ob.hi)}`, `stop ${fmt(stop)}, target ${fmt(entry + dir * rr * risk)} (${rr}R)`]) } };
  }
  // the Asia range of today (it ended at 00:00 New York) and when its sides were taken
  function asiaToday(s) {
    const a = s.recent("5m", (e) => e.kind === "session" && e.key === "Asia", s.t - DAY, 1)[0];
    if (!a || a.drawnAt < nyDayStart(s.t - 1) - 5 * HOUR) return null;
    const taken = s.recent("5m", (e) => e.kind === "taken" && e.key === "Asia" && e.sessionStart === a.drawnAt, a.knownAt);
    const at = (side) => { const e = taken.find((x) => x.side === side); return e ? e.knownAt : null; };
    return { a, highTakenAt: at("high"), lowTakenAt: at("low") };
  }
  // P-London: in London, the Daily bias; the Asia side against it was swept; a 15m order block with the bias forms after the sweep:
  // the limit order goes at that block when it becomes known (once per block)
  function PL(s, { rr = 3 }) {
    if (!inLondon(s.t - 1)) return null;
    const dir = s.bias("1d"), A_ = dir && asiaToday(s);
    if (!A_) return null;
    const sweptAt = dir === 1 ? A_.lowTakenAt : A_.highTakenAt;
    if (!sweptAt) return null;
    const ob = s.recent("15m", (e) => e.kind === "ob" && e.dir === dir && e.knownAt === s.t && e.impulseAt >= sweptAt - 15 * MIN, s.t, 1)[0];
    if (!ob) return null;
    return order(s, { strategy: "P-London", dir, ob, rr, why: [`Daily swing bias ${dir === 1 ? "up" : "down"}`, `Asia ${dir === 1 ? "low" : "high"} swept in London at ${iso(sweptAt)}`, `15m order block after the sweep`] });
  }
  // P-NY: at the first 15m close of the New York window (07:00), the Daily bias; London expanded beyond the Asia range with the bias;
  // the limit order goes at the newest 15m order block with the bias formed in London, still valid
  function PN(s, { rr = 3 }) {
    if (!inNyIct(s.t - 1) || inNyIct(s.t - 1 - 15 * MIN)) return null; // the first 15m close of the window only
    const dir = s.bias("1d"), A_ = dir && asiaToday(s);
    if (!A_) return null;
    const day = nyDayStart(s.t - 1), lStart = day + 2 * HOUR, lEnd = day + 5 * HOUR;
    const london = lastCandles(s, "15m", 40).filter((c) => c.time >= lStart && c.time < lEnd);
    if (london.length < 8) return null;
    const expanded = dir === 1 ? Math.max(...london.map((c) => c.high)) > A_.a.high : Math.min(...london.map((c) => c.low)) < A_.a.low;
    if (!expanded) return null;
    const ended = new Set(s.recent("15m", (e) => e.kind === "ob-end", lStart).map((e) => e.id.replace(/\|end$/, "")));
    const ob = s.recent("15m", (e) => e.kind === "ob" && e.dir === dir && e.impulseAt >= lStart && e.impulseAt < lEnd && !ended.has(e.id), lStart, 1)[0];
    if (!ob) return null;
    return order(s, { strategy: "P-NY", dir, ob, rr, why: [`Daily swing bias ${dir === 1 ? "up" : "down"}`, `London expanded beyond the Asia ${dir === 1 ? "high" : "low"}`, `New York retracement into the London 15m order block`] });
  }

  return { STRATEGIES: { A, B, C, N, D, M, H: Hb, PL, PN }, inLondon, inNyIct, RULES, levels, plan, trigger };
});
