// Killzone setups (D134): the trader's reviewed London trades as rules, for the Found list (positions the system proposes, never
// pressed Go) and for the killzone study (cockpit/research/findings/2026-10-16-killzones). One module, so a finding and a study
// row can never follow two rules. Pure: candles in, events and positions out. Times in milliseconds (UTC), sessions on the New
// York clock as the chart draws them (nexus-overlay.js SETTINGS.sessions).
//
//   sessionBoxes(b5)                 -> [{ key, start, end, high, highAt, low, lowAt, i0, i1 }] every session of every day
//   dayLevels(b5)                    -> [{ day, high, low }] the UTC days (the previous day's high and low, as the map's)
//   kzLevels(kz, boxes, days, b5)    -> the levels standing at a killzone's start, untaken since they were made (Nexus rule)
//   touches(kz, levels, b5)          -> the first 5m candle in the killzone that reached each level
//   london(ev, ctx)                  -> the trader's London setup on a touch: the 0.5 entry (a quick change of character) or the
//                                       1.5R entry (a late one), with its facts; null when the rules do not hold
//   play(pos, b5, from)              -> how a position went from its order: filled at, stop or target first (a candle touching
//                                       both counts the stop, the Journal's rule), no time limit
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./sr-channels.js"));
  else root.NexusKillzones = factory(root.NexusMarket, root.NexusSR);
})(typeof self !== "undefined" ? self : this, function (M, SR) {
  const MIN = 60000, M5 = 5 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
  // the sessions as the chart's Nexus draws them, New York clock
  const SESSIONS = [
    { key: "Asia", from: 20 * 60, to: 24 * 60 },
    { key: "London", from: 2 * 60, to: 5 * 60 },
    { key: "NYAM", from: 9 * 60 + 30, to: 11 * 60 },
    { key: "NYLunch", from: 12 * 60, to: 13 * 60 },
    { key: "NYPM", from: 13 * 60 + 30, to: 16 * 60 },
  ];
  const NAME = { Asia: "Asia", London: "London", NYAM: "New York AM", NYLunch: "New York lunch", NYPM: "New York PM" };
  // the trader's numbers, read from the five reviewed trades (docs/cockpit.md D134)
  const RULES = {
    buffer: 0.0001,      // "a few pips": 0.005 to 0.013 percent of price on the five trades
    quick: 6,            // the 0.5 entry: the change of character within six 5m candles of the touch
    late: 8,             // the 1.5R entry: within eight 5m candles; later is the late variant
    lastMinutes: 10,     // no fill in the killzone's last 10 minutes (the trader: "we try to avoid the last minute")
    firstMinutes: 30,    // no fill in the killzone's first 30 minutes (the fake move, docs/trading-rules.md)
    rr: 1.5,             // the first realistic target pays 1.5R
    pdFar: 0.015,        // a previous day's level more than 1.5 percent from the entry is far beyond (the scripts' invalid case)
    swingLen: 10,        // the 1H swing as the trader's chart (pivot length 10)
  };
  // a swing label of a high: HH, LH, or High (the first one, with nothing to compare to)
  const isHigh = (x) => /^(HH|LH|High)$/.test(x.text);
  const nyMin = (t) => { const off = M.nyOffsetHours(t), d = new Date(t - off * HOUR); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const inS = (t, s) => { const m = nyMin(t); return m >= s.from && m < s.to; };
  // the trading day of a session: the New York date 4 hours after its start (Asia at 20:00 belongs to the next day, London's;
  // yesterday's New York sessions are yesterday's, though they ended only 15 hours before London)
  const tradingDay = (t) => { const off = M.nyOffsetHours(t); return Math.floor((t - off * HOUR + 4 * HOUR) / DAY); };

  function sessionBoxes(b5) {
    const out = [];
    for (const s of SESSIONS) {
      let cur = null;
      for (let i = 0; i < b5.length; i++) {
        const b = b5[i], on = inS(b.time, s);
        // a new box when the candle is past the current box's window (D139: a gap of hours inside a session, a thin coin, is no
        // new session; a gap test split CRV's London on 26 Apr 2024 and the later part overwrote the session's high)
        if (on && (!cur || b.time >= cur.start + (s.to - s.from) * MIN)) {
          if (cur) out.push(cur);
          // D183 (B8): the start on the New York wall clock; on the Sunday New York moves its clock forward 02:00 does not exist and
          // London starts at the first minute that does (03:00 New York), as the chart's session does
          let start = b.time - (nyMin(b.time) - s.from) * MIN;
          if (nyMin(start) !== s.from) start += HOUR;
          cur = { key: s.key, start, high: b.high, highAt: b.time, low: b.low, lowAt: b.time, i0: i, i1: i };
        }
        if (on) { if (b.high > cur.high) { cur.high = b.high; cur.highAt = b.time; } if (b.low < cur.low) { cur.low = b.low; cur.lowAt = b.time; } cur.i1 = i; }
        else if (cur && b.time >= cur.start + (s.to - s.from) * MIN) { out.push(cur); cur = null; }
      }
      if (cur) out.push(cur);
    }
    for (const x of out) { const s = SESSIONS.find((q) => q.key === x.key); x.end = x.start + (s.to - nyMin(x.start)) * MIN; } // D183 (B8): the end on the wall clock
    return out.sort((a, z) => a.start - z.start);
  }

  function dayLevels(b5) {
    const out = [];
    for (const b of b5) {
      const day = b.time - (b.time % DAY), last = out[out.length - 1];
      if (!last || last.day !== day) out.push({ day, high: b.high, low: b.low });
      else { if (b.high > last.high) last.high = b.high; if (b.low < last.low) last.low = b.low; }
    }
    return out;
  }

  // index of the first candle at or after t (binary search)
  function at(b5, t) { let lo = 0, hi = b5.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b5[m].time < t) lo = m + 1; else hi = m; } return lo; }
  // first candle in [i0, i1) beyond a price (a high by a high above it, a low by a low under it)
  // D183 (B5, rule 1): the first candle that reaches the price (a touch takes a level)
  function beyond(b5, i0, i1, price, high) { for (let i = i0; i < i1 && i < b5.length; i++) if (high ? b5[i].high >= price : b5[i].low <= price) return i; return -1; }

  // the levels at a killzone's start: the sessions before it (today's and yesterday's) and the previous UTC day, each untaken
  // since it was made; the kinds a killzone reads (the study reads them all, the London finder the Asia high and low)
  function kzLevels(kz, boxes, days, b5) {
    const out = [], since = kz.start - 30 * HOUR;
    for (const x of boxes) {
      if (x.end > kz.start || x.end <= since || x === kz) continue;
      const today = tradingDay(x.start) === tradingDay(kz.start) && x.key !== kz.key;
      for (const side of ["high", "low"]) out.push({ kind: `${today ? "" : "yesterday's "}${NAME[x.key]} ${side}`, key: x.key, today, side, price: x[side], made: x[side + "At"], since: x.end, box: x });
    }
    const d = days.find((q) => q.day === kz.start - (kz.start % DAY) - DAY);
    if (d) for (const side of ["high", "low"]) out.push({ kind: `previous day's ${side}`, key: "PD", today: true, side, price: d[side], made: d.day, since: d.day + DAY });
    // untaken: no candle beyond it from when it stands to the killzone's start
    return out.filter((lv) => beyond(b5, at(b5, lv.since), at(b5, kz.start), lv.price, lv.side === "high") < 0);
  }

  function touches(kz, levels, b5) {
    const i0 = at(b5, kz.start), i1 = at(b5, kz.end), out = [];
    for (const lv of levels) {
      for (let i = i0; i < i1; i++) {
        const b = b5[i];
        if (lv.side === "high" ? b.high >= lv.price : b.low <= lv.price) { out.push({ kz, level: lv, i, t: b.time, side: lv.side === "high" ? -1 : 1 }); break; }
      }
    }
    return out;
  }

  // how a position went from its order (index of the first candle after the order): the fill at the first touch of the entry,
  // then the stop or the target first; it ends unfilled when the killzone (minus its last minutes) ends or price reaches the
  // target first (the scripts: "price reaches the target before the order fills" cancels it)
  // minutes(from, to): the 1m candles, when held: a 5m candle reaching both the target and the entry before the fill is read by
  // its minutes (XRP 12 Nov: the target at 10:01, the entry at 10:04, inside the candle of 10:00: the order was cancelled)
  function play(pos, b5, from, fillBy, minutes) {
    const { side, entry, stop, target } = pos;
    const reaches = (b, p, high) => (high ? b.high >= p : b.low <= p);
    let fill = -1;
    for (let i = from; i < b5.length; i++) {
      const b = b5[i];
      if (fill < 0) {
        if (b.time >= fillBy) return { filled: false, why: "not filled in the killzone" };
        const tHit = reaches(b, target, side === 1), eHit = reaches(b, entry, side === -1);
        if (tHit && !eHit) return { filled: false, why: "target reached first" };
        if (tHit && eHit && minutes) {
          const m = minutes(b.time, b.time + M5), ti = m.findIndex((x) => reaches(x, target, side === 1)), ei = m.findIndex((x) => reaches(x, entry, side === -1));
          if (ti >= 0 && (ei < 0 || ti < ei)) return { filled: false, why: "target reached first" };
        }
        if (side === 1 ? b.low <= entry : b.high >= entry) fill = i; else continue;
      }
      const hitS = side === 1 ? b.low <= stop : b.high >= stop, hitT = side === 1 ? b.high >= target : b.low <= target;
      if (hitS) return { filled: true, filledAt: b5[fill].time, exit: "stop", exitAt: b.time, R: -1 };
      if (hitT) return { filled: true, filledAt: b5[fill].time, exit: "target", exitAt: b.time, R: Math.abs(target - entry) / Math.abs(entry - stop) };
    }
    return fill < 0 ? { filled: false, why: "no candles" } : { filled: true, filledAt: b5[fill].time, exit: null };
  }

  // the context a setup reads, built once per coin: the 5m internal structure (CHoCH), the 1H swing series, the 5m swing labels
  // htf: { "4h": bars, "1d": bars, "1w": bars }; minutes(from, to): the 1m candles of a stretch (the 1m internal), or none
  function context(b5, b1h, htf = {}, minutes = null) {
    const tf = { "1h": [b1h, HOUR] };
    for (const [k, ms] of [["4h", 4 * HOUR], ["1d", DAY], ["1w", 7 * DAY]]) if (htf[k] && htf[k].length) tf[k] = [htf[k], ms];
    const frames = {};
    for (const [k, [bars, ms]] of Object.entries(tf)) frames[k] = { bars, ms, swing: M.swingStructureSeries(bars, RULES.swingLen), internal: M.internalStructureSeries(bars, 1) };
    return { b5, internal: M.internalStructureSeries(b5, 1), h1: b1h, h1swing: frames["1h"].swing, swing5: M.swingStructureSeries(b5, RULES.swingLen), frames, minutes };
  }
  // the swing bias and the internal state of a timeframe known at t (its last candle closed by t)
  function stateAt(ctx, tf, t) {
    const f = ctx.frames[tf];
    if (!f) return null;
    const k = at(f.bars, t - f.ms + 1) - 1;
    return k >= 0 ? { swing: f.swing[k].bias, internal: f.internal[k].state, k } : null;
  }
  // the 1H ATR(14) known at t (the stop study)
  function atrAt(ctx, t) {
    if (!ctx.atr1h) { const b = ctx.h1, out = new Array(b.length).fill(null); let a = null; for (let i = 1; i < b.length; i++) { const tr = Math.max(b[i].high - b[i].low, Math.abs(b[i].high - b[i - 1].close), Math.abs(b[i].low - b[i - 1].close)); a = a === null ? tr : (a * 13 + tr) / 14; if (i >= 14) out[i] = a; } ctx.atr1h = out; }
    const k = at(ctx.h1, t - HOUR + 1) - 1;
    return k >= 0 ? ctx.atr1h[k] : null;
  }
  // the 1H swing known at t: the last 1H candle closed by t
  function h1At(ctx, t) { const k = at(ctx.h1, t - HOUR + 1) - 1; return k >= 0 ? { bias: ctx.h1swing[k].bias, labels: ctx.h1swing.labels.filter((x) => x.confirmedAt <= k) } : null; }

  // the previous day's level behind the stop (the PD level stop): untaken at the order, beyond the sweep's extreme, the last 1H
  // swing point on that side and the 1H swing the trade's way, not far from the entry
  // internal: the 0.5 entry's script asks the 1H internal too (the 1.5R entry's scripts ask the 1H swing only)
  function pdStop(ev, ctx, days, ext, orderAt, entryGuess, internal) {
    const side = ev.side, d = days.find((q) => q.day === orderAt - (orderAt % DAY) - DAY);
    if (!d) return null;
    const p = side === -1 ? d.high : d.low;
    if (side === -1 ? p <= ext : p >= ext) return null;
    if (beyond(ctx.b5, at(ctx.b5, d.day + DAY), at(ctx.b5, orderAt), p, side === -1) >= 0) return null; // taken before the order
    const h = h1At(ctx, orderAt);
    if (!h || h.bias !== side) return null;
    // the script: "with the 1H swing and internal pointing the trade's way"; valid: "The 1H internal may point against when the
    // 4H, Daily and Weekly swing and internal all point the trade's way"
    const h1 = stateAt(ctx, "1h", orderAt);
    if (internal && h1 && h1.internal !== side) {
      const all = ["4h", "1d", "1w"].map((k) => stateAt(ctx, k, orderAt));
      if (!all.every((x) => x && x.swing === side && x.internal === side)) return null;
    }
    const last = [...h.labels].reverse().find((x) => (side === -1 ? isHigh(x) : !isHigh(x)));
    if (!last || Math.abs(last.price - p) > p * RULES.buffer * 2) return null;
    if (Math.abs(p - entryGuess) / entryGuess > RULES.pdFar) return null;
    return { price: p, label: last.text };
  }

  // the trader's London setup on a touch of today's Asia high or low
  // opts.stopRule (the stop study, D136; the trader's rule is the default): "sweep" just past the sweep (or the PD level when
  // it stands), "atr" past the sweep by half the 1H ATR, "h1swing" past the last 1H swing point beyond the sweep, "pd" only
  // where the previous day's level stop stands
  function london(ev, ctx, days, opts = {}) {
    const { b5, internal } = ctx, side = ev.side, kz = ev.kz, lv = ev.level;
    if (kz.key !== "London" || lv.key !== "Asia" || !lv.today) return null;
    const iEnd = at(b5, kz.end), fillBy = kz.end - RULES.lastMinutes * MIN, fillFrom = kz.start + RULES.firstMinutes * MIN;
    // the trader, 2026-10-16: "The London session is no longer valid if the Asia high or low is already touched right before the
    // London session": a touch of either between Asia's end and London's start leaves no London setup that day
    const asia = lv.box, touches = (i, high) => (high ? b5[i].high >= asia.high : b5[i].low <= asia.low);
    // D136 (the trader, 2026-10-16: "make sure the ones that bring more trades"): per side, the side touched before London is
    // gone, the other side still trades (3,286 of the 3,420 mornings the whole day rule took had one side touched only)
    for (let i = at(b5, asia.end); i < at(b5, kz.start); i++) if (touches(i, lv.side === "high")) return null;
    // and only the first side London takes counts: "if the low is swept and then it went right up, and then it touches the other
    // level, then it creates a change of character. That's no longer valid"
    for (let i = at(b5, kz.start); i < ev.i; i++) if (touches(i, lv.side !== "high")) return null;
    // the change of character the other way (the trade's way), closed inside London after the touch
    let c = -1;
    for (let i = ev.i; i < iEnd; i++) if (internal[i] && internal[i].isChoch && internal[i].dir === side) { c = i; break; }
    if (c < 0) return null;
    const orderAt = b5[c].time + M5;
    if (orderAt > fillBy) return null;
    // candles counted by the clock, never by the list: a quiet coin has 5m candles missing (JUP 19 Oct: the list said 4 candles
    // from the touch, the clock 10)
    const gap = Math.round((b5[c].time - ev.t) / M5), quick = gap < RULES.quick;
    // the sweep's extreme, from the touch to the change of character
    let ext = side === -1 ? -Infinity : Infinity, extAt = ev.t;
    for (let i = ev.i; i <= c; i++) { const v = side === -1 ? b5[i].high : b5[i].low; if (side === -1 ? v > ext : v < ext) { ext = v; extAt = b5[i].time; } }
    const buf = (x) => x * RULES.buffer, facts = [];
    facts.push({ t: kz.start, text: "Neither Asia level was touched between Asia and London, and this is the first side London took" });
    facts.push({ t: ev.t, text: `Price ${ext === lv.price ? "touched" : "took"} the Asia ${lv.side} (${lv.price})` });
    facts.push({ t: orderAt, text: `5m change of character ${side === 1 ? "up" : "down"} closed, ${gap + 1} candles from the touch` });
    let pos = null, setup = null, from = c + 1;
    if (quick) {
      // the 0.5 entry: the fib from the sweep's extreme to where the leg ends; while the leg extends before the fill the fib
      // follows it (JTO 10 Oct: the 0.5 to the low before the fill)
      let end = side === -1 ? b5[c].low : b5[c].high;
      // the PD level stop's script: "The 1m internal turns with the 5m change of character" (the 1m internal state when the 5m
      // candle closed); without it the stop is past the sweep
      let usePd = true;
      if (ctx.minutes) {
        const m = ctx.minutes(ev.t - 2 * HOUR, orderAt);
        const st = m.length > 3 ? M.internalStructureSeries(m, 1)[m.length - 1].state : null;
        if (st !== null && st !== side) usePd = false;
      }
      const mk = (end) => {
        const mid = (ext + end) / 2, entry = mid - side * buf(mid);
        const pd = usePd ? pdStop(ev, ctx, days, ext, orderAt, entry, true) : null;
        const rule = opts.stopRule || "sweep";
        let stop = pd ? pd.price + -side * buf(pd.price) : ext - side * buf(ext);
        if (rule === "pd" && !pd) return null;
        if (rule === "atr" && !pd) stop = ext - side * (buf(ext) + 0.5 * (atrAt(ctx, orderAt) || 0));
        if (rule === "h1swing" && !pd) {
          const h = h1At(ctx, orderAt), lab = h && [...h.labels].reverse().find((x) => (side === 1 ? !isHigh(x) && x.price < ext : isHigh(x) && x.price > ext));
          if (!lab) return null;
          stop = lab.price - side * buf(lab.price);
        }
        return { entry, stop, target: entry + side * RULES.rr * Math.abs(entry - stop), pd, mid, end, rule: pd ? "pd" : rule };
      };
      // the order stands from the change of character's close; with the PD level stop a candle that extends the leg before the
      // fill moves the fib to it (the script: "even when that prints after the change of character candle"); with the stop past
      // the sweep the fib stays on the change of character candle (SOL 4 Oct). The fill is read candle by candle, each at the
      // entry it saw, so no later candle moves an earlier fill.
      let p = mk(end), j = c + 1;
      if (!p) return null;
      for (; j < b5.length && b5[j].time < fillBy; j++) {
        const b = b5[j];
        if (side === -1 ? b.high >= p.entry : b.low <= p.entry) break;
        // the scripts: "Price reaches the target before the order fills" cancels it (the verification of 2026-10-16 found 61
        // findings whose price had run to the target before the fill: this loop skipped those candles)
        if (side === -1 ? b.low <= p.target : b.high >= p.target) return null;
        if (!p.pd) continue;
        const v = side === -1 ? b.low : b.high;
        if (side === -1 ? v < end : v > end) { end = v; p = mk(end) || p; }
      }
      from = j;
      pos = p; setup = p.pd ? "London Asia Sweep, 5m CHoCH 0.5 / PD level stop" : "London Asia Sweep, 5m CHoCH 0.5";
      facts.push({ t: orderAt, text: `Entry just past the 0.5 (${+p.mid.toPrecision(8)}) of the leg from ${ext} to ${p.end}` });
      facts.push({ t: orderAt, text: p.pd ? `Stop just past the untaken previous day's ${side === -1 ? "high" : "low"} (${p.pd.price}), the last 1H ${p.pd.label}` : `Stop just past the sweep's ${side === -1 ? "high" : "low"} (${ext})` });
    } else {
      // the 1.5R entry: the stop past the previous day's level, the entry where the stop and the target pay 1.5R; the target: the first realistic one, at least 1R beyond the price when the change of character closed (BTC 30 Sep: the 5m
      // swing high was 177 away with 262 of risk, the trader took the Asia high), from the 5m swing point the leg into the sweep
      // started from, then the opposite Asia level
      const now = b5[c].close, lab = [...ctx.swing5.labels].reverse().find((x) => x.confirmedAt <= ev.i && (side === 1 ? isHigh(x) : !isHigh(x)));
      const asia = lv.box ? lv.box[side === 1 ? "high" : "low"] : null;
      const cands = [lab && { price: lab.price, said: `the 5m swing ${side === 1 ? "high" : "low"} the leg into the sweep started from` }, asia != null && { price: asia, said: `the Asia ${side === 1 ? "high" : "low"}` }]
        .filter((x) => x && (side === 1 ? x.price > now : x.price < now)).sort((a, z) => side * (a.price - z.price));
      let pd = null, pick = null;
      for (const x of cands) {
        const target = x.price - side * buf(x.price);
        pd = pd || pdStop(ev, ctx, days, ext, orderAt, (target + ext) / 2);
        if (!pd) break;
        const stop = pd.price - side * buf(pd.price), entry = (target + RULES.rr * stop) / (1 + RULES.rr);
        if (side * (target - now) >= Math.abs(entry - stop)) { pick = { target, stop, entry, said: x.said, level: x.price }; break; }
      }
      if (!pick) return null;
      const { target, stop, entry } = pick;
      const late = gap > RULES.late; // "within eight 5m candles of the first touch": the eighth after it still counts
      if (late) {
        // the late variant's script: "Daily and 1H swing pointing up" and "The sweeping leg reaches into the 1H S/R demand zone and
        // closes back out of it" (mirrored for a sell)
        const d1 = stateAt(ctx, "1d", orderAt), h1 = stateAt(ctx, "1h", orderAt);
        if (!d1 || !h1 || d1.swing !== side || h1.swing !== side) return null;
        const f = ctx.frames["1h"], k = at(f.bars, ev.t - HOUR + 1) - 1;
        const zones = k > 30 && SR ? SR.srChannels(f.bars.slice(Math.max(0, k - 600), k + 1)) : [];
        const zone = zones.find((z) => z.bottom <= ext && ext <= z.top && (side === 1 ? b5[c].close > z.top : b5[c].close < z.bottom));
        if (!zone) return null;
        facts.push({ t: extAt, text: `The sweep reached into the 1H S/R zone (${+zone.bottom.toPrecision(8)} to ${+zone.top.toPrecision(8)}) and closed back out of it` });
      }
      if (side === 1 ? !(entry > ext && entry < now) : !(entry < ext && entry > now)) return null; // a limit between the sweep and price
      pos = { entry, stop, target, pd };
      setup = "London Asia Sweep, 5m CHoCH / PD level stop, 1.5R entry" + (late ? ", late CHoCH" : "");
      facts.push({ t: orderAt, text: `Stop just past the untaken previous day's ${side === -1 ? "high" : "low"} (${pd.price}), the last 1H ${pd.label}` });
      facts.push({ t: orderAt, text: `Target just before ${pick.said} (${pick.level}), the first at least 1R beyond the price` });
      facts.push({ t: orderAt, text: "Entry where the stop and the target pay 1.5R" });
    }
    const o = play({ side, entry: pos.entry, stop: pos.stop, target: pos.target }, b5, from, fillBy, ctx.minutes);
    if (o.filled && o.filledAt < fillFrom) return null; // inside the fake move of London's first 30 minutes
    // the other Asia side touched before the fill: no setup either (the trader: "then it touches the other level ... That's no
    // longer valid"; the second look found a SOL buy whose leg took the Asia high a minute before the order)
    if (o.filled) for (let i = ev.i; i < b5.length && b5[i].time <= o.filledAt; i++) if (touches(i, lv.side !== "high")) return null;
    return { coin: null, side, kz: kz.key, setup, orderAt, touchAt: ev.t, extAt, entry: pos.entry, stop: pos.stop, target: pos.target, facts, outcome: o };
  }

  // ---- the two templates on any killzone and any level (the killzone study, D134; the New York findings when it says so)
  // reversal: the trader's London template, the 0.5 entry with the stop just past the sweep. continuation: its mirror, the
  // take of a level that keeps going, the trader's words "New York could sweep the previous kill zone and ... just continue":
  // a 5m internal break in the take's direction within the same six candles, the 0.5 of the leg from the pullback's extreme to
  // the break candle's far end, the stop just past the pullback's extreme. Both: the order from the break's close, no fill in
  // the killzone's first 30 or last 10 minutes, 1.5R, the trade to its stop or target.
  function template(ev, ctx, kind) {
    const { b5, internal } = ctx, kz = ev.kz, side = kind === "reversal" ? ev.side : -ev.side;
    const iEnd = at(b5, kz.end), fillBy = kz.end - RULES.lastMinutes * MIN, fillFrom = kz.start + RULES.firstMinutes * MIN;
    let c = -1;
    for (let i = ev.i; i < iEnd && b5[i].time < ev.t + RULES.quick * M5; i++) { // six candles by the clock
      const x = internal[i];
      if (x && x.event && x.dir === side && (kind === "continuation" || x.isChoch)) { c = i; break; }
    }
    if (c < 0) return null;
    const orderAt = b5[c].time + M5;
    if (orderAt > fillBy) return null;
    // reversal: the sweep's extreme from the touch to the break; continuation: the pullback's extreme (the most against the
    // break between the touch and it)
    let ext = side === 1 ? Infinity : -Infinity;
    for (let i = ev.i; i <= c; i++) { const v = side === 1 ? b5[i].low : b5[i].high; if (side === 1 ? v < ext : v > ext) ext = v; }
    const end = side === 1 ? b5[c].high : b5[c].low, mid = (ext + end) / 2, buf = (x) => x * RULES.buffer;
    const entry = mid - side * buf(mid), stop = ext - side * buf(ext);
    if (side * (entry - stop) <= 0) return null;
    const target = entry + side * RULES.rr * Math.abs(entry - stop);
    const o = play({ side, entry, stop, target }, b5, c + 1, fillBy, ctx.minutes);
    if (o.filled && o.filledAt < fillFrom) return null;
    return { side, kind, orderAt, entry, stop, target, outcome: o, risk: Math.abs(entry - stop) / entry, ext, end, breakAt: b5[c].time, choch: !!internal[c].isChoch };
  }

  // ---- New York by the trader's killzone checklist (docs/trading-rules.md, "Step by step"; D134): the Daily and 4H swing agree,
  // the 5m swing with them; the killzone sweeps the high or low of the killzone before it (New York AM: London's, New York PM:
  // New York AM's), the first side it takes; the take candle's close says continuation (closed beyond: with the sweep) or
  // reversal (closed back inside: against it); the trade only with the bias; a closed 5m CHoCH or BOS in its direction within
  // six candles; the 0.5 entry, the stop just past the swept extreme (reversal) or the pullback's (continuation), 1.5R; level
  // backed when the swept price is the previous 4H high or low. No fill in the killzone's first 30 or last 10 minutes.
  const PREV_KZ = { NYAM: "London", NYPM: "NYAM" };
  function newYork(ev, ctx) {
    const kz = ev.kz, lv = ev.level, b5 = ctx.b5;
    if (!PREV_KZ[kz.key] || lv.key !== PREV_KZ[kz.key] || !lv.today) return null;
    // step 4: "the first 20 to 40 minutes of the killzone is usually a fake move. Do nothing during it": a take in them is the
    // fake move, not the sweep (the second look, 2026-10-16: Claude skipped breaks two and ten minutes into New York PM)
    if (ev.t < kz.start + RULES.firstMinutes * MIN) return null;
    // the first side this killzone takes
    const box = lv.box, other = lv.side === "high" ? "low" : "high";
    for (let i = at(b5, kz.start); i < ev.i; i++) if (other === "high" ? b5[i].high >= box.high : b5[i].low <= box.low) return null;
    const d1 = stateAt(ctx, "1d", ev.t), h4 = stateAt(ctx, "4h", ev.t);
    if (!d1 || !h4 || !d1.swing || d1.swing !== h4.swing) return null; // step 1: they disagree, wait
    const closedBeyond = lv.side === "high" ? b5[ev.i].close > lv.price : b5[ev.i].close < lv.price;
    const kind = closedBeyond ? "continuation" : "reversal", dir = closedBeyond ? -ev.side : ev.side;
    if (dir !== d1.swing) return null; // only with the bias
    const p = template(ev, ctx, kind);
    if (!p) return null;
    const c = at(b5, p.breakAt);
    // step 2, the 5m structure with it, for a continuation; a reversal as the trader's own five trades (each with the 5m swing
    // against it, the swing turning after the sweep): the Daily and 4H bias is its gate
    if (kind === "continuation" && (!ctx.swing5[c] || ctx.swing5[c].bias !== dir)) return null;
    const f4 = ctx.frames["4h"], k4 = f4 ? at(f4.bars, ev.t - f4.ms + 1) - 1 : -1;
    const p4 = k4 >= 0 ? f4.bars[k4] : null, backed = !!p4 && Math.abs((lv.side === "high" ? p4.high : p4.low) - lv.price) <= lv.price * RULES.buffer;
    return Object.assign(p, { closedBeyond, backed, bias: d1.swing });
  }

  return { SESSIONS, NAME, RULES, sessionBoxes, dayLevels, kzLevels, touches, context, stateAt, london, template, newYork, play, at, nyMin, isHigh };
});
