// The lab's playground on the Chart page (research/lab/PLAYGROUND.md): on a lab chart (?lab= in the address), one switch
// shows where this market's past cases went from the touch, beside an ordinary minute, and what his tools did after it.
// Off, the chart and the lab's panel are as they always were. On a day of the anonymous deck (?lab=pg-deck-<setup>) its panel
// asks his reading and his trade, then shows the day's result and the same history.
//
// What it never does: show a case of the day on the screen or after it (the server sends only earlier dates, of every market),
// show anything before the touch is known on the chart, show a group under 100 cases on 50 days, show a trade's result for a mix
// he has not named as a try, or open on a blind batch before every day of it is answered.
//
// PG, the counting part, is pure and runs in Node too (research/lab/tests/playground-web.test.js).
(function (root, factory) {
  const PG = factory();
  if (typeof module === "object" && module.exports) module.exports = PG;
  else root.NexusPlayground = PG;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const MARKETS = ["BTC", "ETH", "SOL", "XRP", "LTC", "DOGE", "ADA"]; // the London card version 2
  const MIN_CASES = 100, MIN_DAYS = 50, MIN_PATHS = 30; // LAB.md Step 4: a group under 100 cases on 50 days is not shown
  const quantile = (xs, q) => {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b), at = (s.length - 1) * q, lo = Math.floor(at), hi = Math.ceil(at);
    return s[lo] + (s[hi] - s[lo]) * (at - lo);
  };
  // the seeded draw and the range of luck of cockpit/tools/paths.js, drawn by whole days (90 in 100: tail 0.05)
  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  }
  function luck(items, value, { rounds = 400, seed = 1, tail = 0.05 } = {}) {
    const byDay = new Map();
    items.forEach((x, i) => { const d = x.day != null ? x.day : `#${i}`; if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(x); }); // no day: a day of its own
    const days = [...byDay.values()];
    if (!days.length) return null;
    const r = rng(seed), got = [];
    for (let k = 0; k < rounds; k++) {
      const pick = [];
      for (let d = 0; d < days.length; d++) pick.push(...days[Math.floor(r() * days.length)]);
      const v = value(pick);
      if (Number.isFinite(v)) got.push(v);
    }
    return { value: value(items), low: quantile(got, tail), high: quantile(got, 1 - tail), days: days.length, cases: items.length };
  }
  const daysOf = (items) => new Set(items.map((x) => x.day)).size;
  const enough = (items) => items.length >= MIN_CASES && daysOf(items) >= MIN_DAYS;
  // a race's answer as known at a horizon, in minutes from its own start: decided by a minute that closed by then
  const firstAt = (race, horizon) => (!race ? null : race[1] != null && race[1] + 1 <= horizon ? race[0] : "neither");

  // the splits of the ledger (research/ideas/london/LEDGER.md lines 1 to 13), each with its groups, read from a case's facts
  const TF = { d1: "daily", h4: "4H", h1: "1H", m15: "15m", m5: "5m" };
  const SPLITS = [
    { id: "bias", name: "The bias (daily, 4H, 1H swing)", of: (f) => f.bias, groups: [["with", "With the touch"], ["against", "Against it"], ["mixed", "Mixed"]] },
    ...["d1", "h4", "h1"].map((tf) => ({ id: `${tf}swing`, name: `The ${TF[tf]} swing alone`, of: (f) => (f[tf] ? f[tf][0] : null), groups: [[1, "With the touch"], [-1, "Against it"]] })),
    ...["m5", "m15", "h1", "h4", "d1"].map((tf) => ({ id: `${tf}ema`, name: `The line against the ${TF[tf]} EMAs`, of: (f) => (f[tf] ? f[tf][2] : null), groups: [[1, "Beyond both, on the touch's side"], [0, "Between them"], [-1, "Beyond both, on the other side"]] })),
    { id: "board", name: "The board of levels (an alive level within half a range beyond)", of: (f) => f.board, groups: [[true, "A level near beyond"], [false, "None near"]] },
    { id: "htf", name: "A 15m, 1H or 4H level taken with the touch", of: (f) => (f.levels ? ["15m", "1h", "4h"].some((s) => f.levels[s] === "at the line") : null), groups: [[true, "Taken with the touch"], [false, "None taken with it"]] },
    { id: "prevDay", name: "The previous day's line, where it stood", of: (f) => (f.levels ? f.levels.prevDay : null), groups: [["at the line", "At the line"], ["near", "Near beyond"], ["far", "Far beyond"], ["taken during Asia", "Taken during Asia"], ["taken before Asia", "Taken before Asia"], ["none", "None"]] },
    { id: "at8", name: "Early Sweep only: price at the London open", early: true, of: (f) => f.atLondonOpen, groups: [["still beyond", "Still beyond the line"], ["back inside", "Back inside"]] },
  ];
  const splitOf = (id) => SPLITS.find((s) => s.id === id) || null;
  function select(cases, { scope = "all", split = null, group = null } = {}) {
    let out = scope === "mine" ? cases.filter((c) => c.mine) : cases;
    const s = splitOf(split);
    if (s && group != null) out = out.filter((c) => c.facts && s.of(c.facts) === group);
    return out;
  }

  // what came first, at 15:30 and at 23:59, from the start (the alert, or 08:00 for Early Sweep) or from the line. The baseline
  // of the start is an ordinary minute, of the line a line that means nothing (LEDGER.md line 14: a line crossed goes on more)
  function races(cases, anchor) {
    const own = [], base = [];
    for (const c of cases) {
      const off = anchor === "line" ? c.touch : 0; // the line's race starts at the touch, minutes before the start
      const r = anchor === "line" ? c.raceLine : c.raceStart;
      if (r) own.push({ day: c.day, recent: c.recent, ny: firstAt(r, c.ny - off), end: firstAt(r, c.end - off) });
      for (const b of anchor === "line" ? c.level || [] : c.normal || []) {
        const ny = anchor === "line" ? c.ny - b.at : b.ny, end = anchor === "line" ? c.end - b.at : b.end;
        base.push({ day: c.day, recent: c.recent, ny: firstAt(b.race, ny), end: firstAt(b.race, end) });
      }
    }
    return { own, base };
  }
  function shareOf(items, h) {
    const on = items.filter((x) => x[h] === "on").length, back = items.filter((x) => x[h] === "back").length;
    return on + back ? on / (on + back) : NaN;
  }
  function shares(items, h, seed = 7) {
    const count = (k) => items.filter((x) => x[h] === k).length;
    return { on: count("on"), back: count("back"), unknown: count("unknown"), neither: count("neither"), cases: items.length, days: daysOf(items), luck: luck(items, (xs) => shareOf(xs, h), { seed }) };
  }

  // the cone: at each 5m step, the middle path, the middle half and 8 in 10, in Asia ranges, while 30 paths or more are left
  // each step sorted once (a typed array sorts by number, fast): the replay asks this at every step
  const qs = (s, q) => { const at = (s.length - 1) * q, lo = Math.floor(at), hi = Math.ceil(at); return s[lo] + (s[hi] - s[lo]) * (at - lo); };
  function bands(paths, k0 = 0) {
    const out = [], buf = new Float64Array(paths.length);
    for (let i = 0; ; i++) {
      let n = 0;
      for (const p of paths) {
        if (!p) continue;
        const j = i + k0;
        if (j < p.length && p[j] != null && (k0 === 0 || p[k0] != null)) buf[n++] = (p[j] - (k0 ? p[k0] : 0)) / 100;
      }
      if (n < MIN_PATHS) break;
      const v = buf.subarray(0, n).sort();
      out.push({ i, n, p10: qs(v, 0.1), p25: qs(v, 0.25), p50: qs(v, 0.5), p75: qs(v, 0.75), p90: qs(v, 0.9) });
    }
    return out;
  }
  function cone(cases, anchor) {
    const own = cases.map((c) => { const p = dayPath(c); return anchor === "line" ? p : p && c.ref != null ? p.map((x) => (x == null ? null : x - c.ref)) : null; });
    const base = cases.flatMap((c) => (anchor === "line" ? c.level || [] : c.normal || []).map((b) => b.path));
    return { own: bands(own), base: bands(base), cases: cases.length, days: daysOf(cases) };
  }

  // from now: the replay's last closed 5m candle is step k of the day's path (path[i] closes at start + (i + 1) x 5m). The
  // cases like this one so far are those whose price stood at step k within a quarter range of today's, and, if he names one,
  // with the same tool fired or not by then, as he reads it on his chart. Where they went from there, re-anchored at step k,
  // beside every case of the setup at the same step (does the condition add anything to the time of day alone?)
  // a case's path to its own 23:59: a later start reaches past midnight in the builder's 190 steps
  const dayPath = (c) => { if (!c.path) return null; if (!c._p) { const n = Math.floor(c.end / 5); c._p = c.path.length > n ? c.path.slice(0, n) : c.path; } return c._p; };
  const stepOf = (start, closedBy) => Math.floor((closedBy - start) / 300000) - 1;
  function from(p, k) { const o = []; for (let i = k; i < p.length; i++) o.push(p[i] == null || p[k] == null ? null : p[i] - p[k]); return o; }
  // a quarter range on (beyond the line) or back, read on the 5m closes after step k, to step h
  function raceOn(p, k, h, d = 25) {
    for (let i = k + 1; i <= Math.min(h, p.length - 1); i++) { if (p[i] == null) return "unknown"; const x = p[i] - p[k]; if (x >= d) return "on"; if (x <= -d) return "back"; }
    return "neither";
  }
  // the Nexus table of a case at every step (research/lab/playground.js tableOf): "w40a150" is 40 steps with the touch, then
  // 150 against it. Decoded once a case: 1 with, -1 against, 0 flat, 9 no candle yet
  const TABLE_TFS = ["1d", "4h", "1h", "15m", "5m"], TABLE_COLS = ["internal", "swing", "ema"];
  const CODE = { w: 1, a: -1, n: 0, x: 9 };
  function unrle(str) {
    const out = [];
    for (const m of String(str || "").matchAll(/([wanx])(\d+)/g)) for (let i = 0; i < +m[2]; i++) out.push(CODE[m[1]]);
    return Int8Array.from(out);
  }
  function tableOfCase(c) {
    if (!c.table) return null;
    if (!c._t) { c._t = {}; for (const tf of TABLE_TFS) { const parts = (c.table[tf] || "").split(" "); c._t[tf] = {}; TABLE_COLS.forEach((col, i) => { c._t[tf][col] = unrle(parts[i]); }); } }
    return c._t;
  }
  // a case is like today on the cells he picked: the same reading at the same step
  function cellsOk(c, cells, k) {
    if (!cells || !cells.length) return true;
    const t = tableOfCase(c); if (!t) return false;
    return cells.every((x) => { const col = t[x.tf] && t[x.tf][x.col]; return col && k < col.length && col[k] === x.v; });
  }
  function toolOk(c, tool, fired, mins) { if (!tool) return true; const t = c.events ? c.events[tool] : null, f = t != null && t <= mins; return fired ? f : !f; }
  function nowCone(cases, k, vNow, { window = 25, tool = null, fired = true, cells = null } = {}) {
    if (!Number.isFinite(vNow)) vNow = Infinity; // a price not known now: no case is like it
    const valid = cases.filter((c) => { const p = dayPath(c); return p && k >= 0 && k < p.length - 1 && p[k] != null; });
    const mins = (k + 1) * 5, like = valid.filter((c) => Math.abs(dayPath(c)[k] - vNow) <= window && toolOk(c, tool, fired, mins) && cellsOk(c, cells, k));
    const race = (list) => list.map((c) => { const p = dayPath(c), ny = c.ny / 5 - 1; return { day: c.day, recent: c.recent, ny: k < ny ? raceOn(p, k, ny) : null, end: raceOn(p, k, p.length - 1) }; });
    // every case at this step does not depend on today's price: kept for the step and the selection
    const bk = `${k}`;
    if (!nowCone.cache || nowCone.cache.cases !== cases) nowCone.cache = { cases, base: new Map() };
    let base = nowCone.cache.base.get(bk);
    if (!base) { base = { bands: bands(valid.map(dayPath), k), races: race(valid) }; nowCone.cache.base.set(bk, base); }
    return { k, like, all: valid, own: bands(like.map(dayPath), k), base: base.bands, likeRaces: race(like), allRaces: base.races };
  }

  // today's table at a moment, from each timeframe's candles and the engine's series (the builder's own reading): closed
  // candles only, turned to the touch. E: the engine (market.js), st: the chart's settings (nexus-overlay.js SETTINGS)
  const TF_MIN = { "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 };
  function seriesOf(E, st, tf, bars) {
    const m = TF_MIN[tf];
    return { bars, ms: m * 60000, swing: E.swingStructureSeries(bars, m < 60 ? st.lowerLen : st.swingLen), internal: E.internalStructureSeries(bars, st.cbLength), ema: E.emaChannelSeries(bars, st.emaSlow, st.emaFast) };
  }
  function tableAt(series, t, dir) {
    const sg = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0), out = {};
    for (const tf of TABLE_TFS) {
      const s = series[tf]; if (!s) { out[tf] = null; continue; }
      let lo = 0, hi = s.bars.length - 1, k = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (s.bars[m].time + s.ms <= t) { k = m; lo = m + 1; } else hi = m - 1; }
      out[tf] = k < 0 ? null : { internal: sg(s.internal[k].state) * dir, swing: sg(s.swing[k].bias) * dir, ema: sg(s.ema[k].state) * dir };
    }
    return out;
  }
  // the conditions on the screen as one try's name: which cells, split and tool, never their values (they follow the chart)
  // split: "id=place", the group read by its place in the split's list (each group of a split is its own try)
  const RD = { 1: "w", "-1": "a", 0: "n" };
  const mixOf = ({ cells = [], split = "", tool = "" }) => [...cells.map((x) => `cell:${x.tf}.${x.col}${x.v != null ? `=${RD[x.v]}` : ""}`), ...(split ? [`split:${split}`] : []), ...(tool ? [`tool:${tool}`] : [])].sort();
  const splitPart = (id, group) => { const sp = splitOf(id); if (!sp) return ""; const k = sp.groups.findIndex(([v]) => String(v) === String(group)); return k < 0 ? "" : `${id}=${k}`; };

  // when his tools fired after the start, to 15:30: how often, and the middle minute of the cases where it fired
  const TOOLS = [
    ["close5", "A 5m close back inside the line"],
    ["choch5", "A 5m change of character back inside"],
    ["choch15", "A 15m change of character back inside"],
    ["brk5", "A 5m break beyond (CHoCH or BOS)"],
    ["gapBack", "A 15m gap back inside"],
    ["gapOn", "A 15m gap beyond"],
    ["other", "The other Asia line taken"],
  ];
  function tools(cases) {
    return TOOLS.map(([k, name]) => {
      const m = cases.map((c) => (c.events && c.events[k] != null && c.events[k] <= c.ny ? c.events[k] : null)).filter((x) => x != null && Number.isFinite(x)); // the minutes of the same firings it counts
      const fired = cases.filter((c) => c.events && c.events[k] != null && c.events[k] <= c.ny).length;
      return { key: k, name, fired, of: cases.length, share: cases.length ? fired / cases.length : NaN, middle: quantile(m, 0.5) };
    });
  }

  // how far price went the other way before the race from the line was decided (Step 4's stop question), and each way to 23:59
  // from step k of each case to step h (or its day's end): the furthest each way from where it stood at k, in Asia ranges.
  // beyond: further beyond the line, back: back toward Asia. Each case from its own close at k
  function moves(cases, k, h) {
    const on = [], back = [];
    for (const c of cases) {
      const p = dayPath(c); if (k >= p.length - 1) continue;
      const to = Math.min(p.length - 1, h), base = p[k];
      let hi = base, lo = base;
      for (let j = k + 1; j <= to; j++) { const v = p[j]; if (v > hi) hi = v; if (v < lo) lo = v; }
      on.push((hi - base) / 100); back.push((base - lo) / 100);
    }
    const q = (xs) => ({ n: xs.length, mid: quantile(xs, 0.5), q90: quantile(xs, 0.9) });
    return { beyond: q(on), back: q(back) };
  }
  function distances(cases) {
    const q = (xs) => ({ n: xs.length, mid: quantile(xs, 0.5), q25: quantile(xs, 0.25), q90: quantile(xs, 0.9) });
    const back = cases.filter((c) => c.raceLine && c.raceLine[0] === "back" && c.before != null).map((c) => c.before);
    const on = cases.filter((c) => c.raceLine && c.raceLine[0] === "on" && c.before != null).map((c) => c.before);
    const beyond = cases.filter((c) => c.reach && c.reach.end).map((c) => c.reach.end.beyond), inside = cases.filter((c) => c.reach && c.reach.end).map((c) => c.reach.end.inside);
    return { back: q(back), on: q(on), beyond: q(beyond), inside: q(inside) };
  }

  // one trade of the menu on the cases: [code, R, fill, minutes, against, for]. codes: the builder's (playground.js CODES)
  function trades(cases, index, seed = 11) {
    const got = cases.map((c) => ({ day: c.day, recent: c.recent, p: c.plays ? c.plays[index] : null })).filter((x) => x.p);
    const code = (k) => got.filter((x) => x.p[0] === k).length;
    const done = got.filter((x) => x.p[0] === 1 || x.p[0] === 2).map((x) => ({ day: x.day, recent: x.recent, R: x.p[1], fill: x.p[2], mins: x.p[3], against: x.p[4], for: x.p[5] }));
    const fills = got.filter((x) => x.p[0] === 1 || x.p[0] === 2 || x.p[0] === 3);
    const R = done.map((x) => x.R), mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b.R, 0) / xs.length : NaN);
    const total = R.reduce((a, b) => a + b, 0), best = R.length ? Math.max(...R) : null;
    const recent = done.filter((x) => x.recent);
    return {
      cases: got.length, fills: fills.length, days: daysOf(fills), ended: done.length,
      noTrigger: code(0), target: code(1), stop: code(2), open: code(3), notFilled: code(4), noTrade: code(5), cancelled: code(6), dropped: code(8),
      wins: done.filter((x) => x.R > 0).length,
      median: quantile(R, 0.5), q25: quantile(R, 0.25), q75: quantile(R, 0.75),
      mean: luck(done, mean, { seed }), meanRecent: recent.length ? mean(recent) : null, recentEnded: recent.length,
      bestShare: total > 0 && best > 0 ? best / total : null,
      againstWin: quantile(done.filter((x) => x.R > 0).map((x) => x.against), 0.5), againstLoss: quantile(done.filter((x) => x.R <= 0).map((x) => x.against), 0.5),
      fillMin: quantile(done.map((x) => x.fill), 0.5), inTrade: quantile(done.map((x) => x.mins), 0.5),
      enough: fills.length >= MIN_CASES && daysOf(fills) >= MIN_DAYS,
    };
  }

  // the session's clock in the browser, as research/lab/clocks.js: New York for the sessions, Berlin for the day
  function offsetOf(t, zone) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(t / 60000) * 60000;
  }
  // a wall time in a zone as a moment, as research/lab/mornings.js zoneInstant: a time in the hour the clock skips (New York,
  // 02:00 on the day it moves forward) starts at the first minute after the skip, the same wall time an hour later
  function wall(y, mo, d, h, m, zone, skipped = false) {
    const guess = Date.UTC(y, mo, d, h, m);
    for (let off = -14 * 60; off <= 14 * 60; off += 15) {
      const t = guess - off * 60000;
      if (t + offsetOf(t, zone) === guess) return t;
    }
    if (!skipped) return wall(y, mo, d, h + 1, m, zone, true);
    return NaN;
  }
  function clocksAt(asiaFrom) {
    const NY = "America/New_York", asiaTo = asiaFrom + 4 * 3600000; // 20:00 to 24:00 in New York: no clock change inside it
    const p = new Date(asiaTo + offsetOf(asiaTo, NY)), y = p.getUTCFullYear(), mo = p.getUTCMonth(), d = p.getUTCDate();
    return { asiaFrom, asiaTo, londonFrom: wall(y, mo, d, 2, 0, NY), londonTo: wall(y, mo, d, 5, 0, NY), nyOpen: wall(y, mo, d, 9, 30, NY) };
  }
  // the touch as the chart shows it at a moment, from the 5m candles closed by then: the first after the Asia close that
  // reaches an Asia line. One candle reaching both: no side (the map's own rule on 1m: a 5m candle cannot tell)
  // candles a reader can trust: real numbers, in time order (a candle with no price reads as none, never as a line)
  const clean = (bars) => {
    const ok = (bars || []).filter((b) => b && Number.isFinite(b.time) && Number.isFinite(b.high) && Number.isFinite(b.low) && Number.isFinite(b.close));
    for (let i = 1; i < ok.length; i++) if (ok[i].time < ok[i - 1].time) return ok.sort((a, b) => a.time - b.time);
    return ok;
  };
  function touchAt(bars5, c, moment) {
    const M5 = 300000, closed = clean(bars5).filter((b) => b.time + M5 <= moment);
    const asia = closed.filter((b) => b.time >= c.asiaFrom && b.time < c.asiaTo);
    if (moment < c.asiaTo || !asia.length) return { state: "asia" };
    const high = Math.max(...asia.map((b) => b.high)), low = Math.min(...asia.map((b) => b.low));
    for (const b of closed) {
      if (b.time < c.asiaTo) continue;
      if (b.time >= c.nyOpen) break;
      const hi = b.high >= high, lo = b.low <= low;
      if (!hi && !lo) continue;
      const box = b.time < c.londonFrom ? "early" : b.time < c.londonTo ? "london" : "late";
      if (hi && lo) return { state: "no side", box, high, low };
      const side = hi ? "high" : "low", known = b.time + M5;
      if (box === "early" && moment < c.londonFrom) return { state: "early wait", box, side, high, low, known };
      const start = box === "early" ? c.londonFrom : known;
      const before = closed.filter((x) => x.time + M5 <= start).pop();
      return { state: "touch", box, side, high, low, range: high - low, line: hi ? high : low, known, start, startPrice: before ? before.close : null };
    }
    return moment >= c.nyOpen ? { state: "inside", high, low } : { state: "waiting", high, low };
  }

  return { splitPart, moves, TABLE_TFS, TABLE_COLS, unrle, tableOfCase, cellsOk, seriesOf, tableAt, mixOf, clean, dayPath, stepOf, from, raceOn, nowCone, MARKETS, MIN_CASES, MIN_DAYS, MIN_PATHS, SPLITS, TOOLS, quantile, rng, luck, enough, daysOf, firstAt, splitOf, select, races, shares, shareOf, bands, cone, tools, distances, trades, offsetOf, wall, clocksAt, touchAt };
});

// ---- the page part: only in a browser, only on a lab chart
(function (root) {
  "use strict";
  if (typeof document === "undefined") return;
  const q = new URLSearchParams(location.search), SHEET = q.get("lab");
  if (!SHEET || !/^\/chart\//.test(location.pathname)) return;
  const PG = root.NexusPlayground, MIN = 60000, M5 = 5 * MIN;
  const DECK = /^pg-deck-(early|london|late)$/.exec(SHEET), BATCH = /^5\.1-batch/.test(SHEET), N = Number(q.get("n")) || 1;
  const NY = () => hm(S.clocks.nyOpen), LO = () => hm(S.clocks.londonFrom); // never fixed: one hour earlier in some weeks
  const ANSWER_WINDOW = 30 * MIN; // a deck day's answer: up to half an hour after the touch is known
  const KEY = "nexusLabPlayground", NAMES = { early: "Early Sweep", london: "London Sweep", late: "Late Sweep" };
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } return null; };
  const $ = (id) => document.getElementById(id);
  const text = (s) => (typeof plainText === "function" ? plainText(s) : s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const pct = (x) => (Number.isFinite(x) ? `${Math.round(x * 100)} in 100` : "not known");
  const r2 = (x) => (Number.isFinite(x) ? (Math.round(x * 100) / 100).toFixed(2) : "not known");
  const hm = (ms) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Berlin" }).format(new Date(ms));
  const icon = (id) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const EMPTY = { off: { icon: "chart", title: "The playground is off", text: "Turn it on to see what the past cases did after a touch like this one." } };

  const S = { on: store(KEY) === "on", scope: store(KEY + ":market") || "mine", anchor: store(KEY + ":anchor") || "now", detail: store(KEY + ":detail") === "on", tool: "", split: "", group: "", data: null, dataKey: "", bars: null, day: null, touch: null, lab: null, tries: null, open: {}, cells: [], near: true, series: null, pick: { story: "back", entry: "alert", stop: "wick", target: "mid" }, deckAnswer: null, reveal: null, locked: null, coin: "" };
  let box = null, canvas = null, cone = null, lastSig = "", raf = 0;

  // ---- data
  async function json(url, opts) { const r = await fetch(url, opts); const b = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(b.detail || b.message || b.error || `The server answered ${r.status}`); e.status = r.status; throw e; } return b; }
  async function loadCases(setup) {
    const key = DECK ? `${setup}|deck|${N}` : `${setup}|${S.coin}|${S.day.asiaFrom}`;
    if (S.dataKey === key && S.data) return S.data;
    const url = DECK ? `/api/lab/playground?setup=${setup}&deck=${encodeURIComponent(SHEET)}&n=${N}` : `/api/lab/playground?setup=${setup}&coin=${encodeURIComponent(S.coin)}&before=${S.day.asiaFrom}`;
    S.data = await json(url); S.dataKey = key;
    return S.data;
  }
  async function loadTries(setup) {
    if (S.tries && S.tries.setup === setup) return S.tries; // read once a setup: a try named here answers with the new list
    S.tries = await json(`/api/lab/playground/tries?setup=${setup}`);
    return S.tries;
  }
  // Step 5 reads his marks from his first blind batch of each setup: read once, when the playground is first on
  async function loadBatch() {
    if (S.batch) return;
    if (S.batchOnWay) return S.batchOnWay;
    S.batchOnWay = readBatch().finally(() => { S.batchOnWay = null; });
    return S.batchOnWay;
  }
  async function readBatch() {
    const got = {};
    await Promise.all(Object.keys(NAMES).map(async (setup) => {
      try {
        const [bs, ba] = await Promise.all([fetch(`/api/lab/sheet?name=5.1-batch1-${setup}`), fetch(`/api/lab/answers?sheet=5.1-batch1-${setup}`)]);
        const sh = bs.ok ? await bs.json() : null, an = ba.ok ? (await ba.json()).answers : {};
        const of = sh ? sh.examples.length : 0, done = sh ? sh.examples.filter((e) => an[e.id]).length : 0;
        got[setup] = { of, done, open: of > 0 && done >= of };
      } catch (e) { got[setup] = { of: 0, done: 0, open: false }; }
    }));
    S.batch = got;
  }

  // ---- the touch, read from the candles closed by the replay's moment
  const moment = () => { const c = typeof ChartView !== "undefined" && ChartView.chart; const st = c && c.replay.state(); return st && st.on && Number.isFinite(st.moment) ? st.moment : null; };
  async function readTouch() {
    if (!S.day || !S.clocks) return null;
    if (!S.bars) {
      const coin = DECK ? "DECK" : S.coin;
      // the whole day, read once: the touch, and where price stands at every step of the replay after it
      const got = await CandleClient.get(coin, "5m", S.clocks.asiaFrom, S.day.dayEnd, false, true).catch(() => null);
      S.bars = got ? got.bars : [];
      S.barAt = new Map(S.bars.map((b) => [b.time, b]));
    }
    return touchNow();
  }
  // today's table: each timeframe's candles of the day, read once, and the engine's series on them (the builder's reading)
  async function loadSeries() {
    if (S.series || typeof NexusMarket === "undefined" || typeof NexusOverlay === "undefined") return S.series;
    if (S.seriesOnWay) return S.seriesOnWay; // a second paint waits for the same candles (2026-12-15: it painted "being read" for good)
    const coin = DECK ? "DECK" : S.coin, ms = { "5m": M5, "15m": 3 * M5, "1h": 12 * M5, "4h": 48 * M5, "1d": 288 * M5 };
    // a timeframe whose candles did not come is asked again at the next paint: the rows read meanwhile are kept in seriesPart
    S.seriesOnWay = Promise.all(PG.TABLE_TFS.map(async (tf) => {
      if (S.seriesPart && S.seriesPart[tf]) return [tf, S.seriesPart[tf], true];
      const got = await CandleClient.get(coin, tf, S.clocks.asiaFrom - 1000 * ms[tf], S.day.dayEnd, false, true).catch(() => null);
      return [tf, got && got.bars.length ? PG.seriesOf(NexusMarket, NexusOverlay.SETTINGS, tf, PG.clean(got.bars)) : null, !!got];
    })).then((rows) => {
      const all = Object.fromEntries(rows.map(([tf, x]) => [tf, x]));
      if (rows.every((r) => r[2])) { S.series = all; S.seriesPart = null; return all; }
      S.seriesPart = all; return all;
    }).finally(() => { S.seriesOnWay = null; });
    return S.seriesOnWay;
  }
  function touchNow() {
    const m = moment();
    if (m == null || !S.bars) return null;
    return PG.touchAt(S.bars, S.clocks, m + MIN); // the replay's moment is the minute on screen: the candles closed by its end
  }

  // ---- the panel
  function mount() {
    const side = $("cvSide"); if (!side) return;
    box = document.createElement("div");
    box.className = "cv-panel lab-panel pg-panel"; box.id = "cvPanelPlay"; box.setAttribute("role", "region"); box.setAttribute("aria-labelledby", "pgTitle");
    side.appendChild(box);
    box.addEventListener("click", onClick);
    box.addEventListener("change", onChange);
    const tb = $("cvTable");
    if (tb && typeof MutationObserver !== "undefined") new MutationObserver(() => { if (S.on && tb.getAttribute("aria-busy") !== "true" && S.cells !== undefined) panelSoon(); }).observe(tb, { attributes: true, attributeFilter: ["aria-busy"] });
    // what he types is kept over every repaint of the panel (2026-12-15, a fresh review: a repaint emptied his reason)
    box.addEventListener("input", (e) => { const id = e.target.id; if (id === "pgMixReason") S.mixWhy = e.target.value; else if (id === "pgReason") S.tradeWhy = e.target.value; else if (id === "pgWhy") S.why = e.target.value; });
    box.addEventListener("toggle", (e) => { const d = e.target; if (d.dataset && d.dataset.sec) S.open[d.dataset.sec] = d.open; }, true);
  }
  function setOn(v) {
    S.on = v; store(KEY, v ? "on" : "off"); startLoop();
    const lab = $("cvPanelLab"); if (lab && !DECK) lab.hidden = v;
    paint(); draw(true);
  }
  function head(sub) {
    const sw = `<button type="button" class="btn sm pg-switch${S.on ? " primary" : ""}" id="pgSwitch" role="switch" aria-checked="${S.on}">${icon(S.on ? "i-check" : "i-x")}${S.on ? "On" : "Off"}</button>`;
    return `<div class="cv-panel-head"><h3 id="pgTitle" tabindex="-1">${DECK ? "Practice deck" : "Playground"}</h3>${sw}</div>${sub ? `<p class="lab-facts pg-sub">${esc(text(sub))}</p>` : ""}`;
  }
  const seg = (name, value, opts) => `<div class="review-seg pg-seg" role="group" aria-label="${esc(name)}">${opts.map(([v, w, dis]) => `<button type="button" data-pg-${name}="${v}" aria-pressed="${value === v}"${dis ? " disabled" : ""}>${esc(text(w))}</button>`).join("")}</div>`;

  // a paint waits on the server: only the newest writes the panel, so a slow answer never paints over a newer one
  let painting = 0;
  const put = (seq, html) => {
    if (seq !== painting || !box) return;
    const side = $("cvSide"), top = side ? side.scrollTop : 0, f = document.activeElement, fid = f && box.contains(f) ? f.id : "";
    box.innerHTML = html;
    if (side) side.scrollTop = top;
    const want = S.focus || fid; S.focus = "";
    if (want && $(want)) $(want).focus({ preventScroll: true });
    lastPanel = performance.now();
  };
  let lastPanel = 0, panelTimer = 0;
  // the panel's words follow the replay at most about three times a second, and once more when it stops: never under a
  // list he has open or a text he is typing
  function panelSoon() {
    clearTimeout(panelTimer);
    const busy = () => { const f = document.activeElement; return f && box && box.contains(f) && /^(SELECT|TEXTAREA|INPUT)$/.test(f.tagName); };
    const go = () => { if (busy()) { panelTimer = setTimeout(go, 400); return; } paint(); };
    const c = typeof ChartView !== "undefined" && ChartView.chart, st = c && c.replay.state();
    const wait = (st && st.playing ? 1000 : 300) - (performance.now() - lastPanel); // the luck tables cost tens of ms
    panelTimer = setTimeout(go, Math.max(0, wait));
  }
  async function paint() {
    if (!box) return;
    await paintNow(++painting);
  }
  async function paintNow(seq) {
    if (!box) return;
    if (DECK) return paintDeck(seq);
    if (!S.on) { put(seq, head("") + (typeof emptyState === "function" ? emptyState(EMPTY.off) : "")); return; }
    if (S.locked) { put(seq, head("") + `<p class="lab-facts">${esc(text(S.locked))}</p>`); return; }
    const t = S.touch = await readTouch();
    put(seq, head(PG.MARKETS.includes(S.coin) ? `${S.coin}. History of earlier days only, never this day.` : `${S.coin} has no cases of its own. The ${PG.MARKETS.length} markets are read, earlier days only.`) + (await body(t)));
    draw(true);
  }
  function stateWords(t) {
    const m = moment();
    if (!t || m == null) return "Play the replay to the touch. The history comes once an Asia line is taken on the chart.";
    if (t.state === "asia") return "Asia is still open. The history comes once an Asia line is taken after it.";
    if (t.state === "waiting") return `No Asia line taken yet, at ${hm(m)}. The history comes at the touch.`;
    if (t.state === "inside") return `No Asia line taken by ${NY()}: an inside day, no case.`;
    if (t.state === "no side") return "One 5m candle took both Asia lines: no side, so no history.";
    if (t.state === "early wait") return `The ${t.side === "high" ? "high" : "low"} was taken before ${LO()}. Early Sweep is read from the London open: the history comes at ${LO()}.`;
    return null;
  }
  async function body(t) {
    const wait = stateWords(t);
    if (wait) return `<p class="lab-facts" role="status">${esc(text(wait))}</p>`;
    let d;
    try { d = await loadCases(t.box); await loadTries(t.box); await loadBatch(); await loadSeries(); } catch (e) { return `<p class="lab-facts" role="status">${esc(text(e.message))}</p>`; }
    return analysis(t, d.cases);
  }

  // the history of the cases picked: what came first, the cone, when the tools fired, how far price went, the trade
  function analysis(t, all) {
    const mine = PG.MARKETS.includes(S.coin) && !DECK;
    if (!mine && S.scope === "mine") S.scope = "all";
    const selKey = [S.dataKey, S.scope, S.split, S.group].join("|");
    if (S.selKey !== selKey) { S.selKey = selKey; S.selCases = PG.select(all, { scope: S.scope, split: S.split, group: S.group === "" ? null : parseGroup(S.group) }); }
    const cases = S.selCases; // the same array while the filters are the same: the cone's step cache holds
    const setup = NAMES[t.box], sp = PG.splitOf(S.split), n = nowOf(t);
    const splits = PG.SPLITS.filter((s) => !s.early || t.box === "early");
    const anchor = S.anchor === "now" && !n ? "start" : S.anchor; // from now begins once a 5m candle has closed after the start
    S.sel = cases; S.all = all;
    recone(t, n);
    let h = `<p class="lab-reading">${esc(text(`${setup}, the ${t.side === "high" ? "Asia high" : "Asia low"} taken. ${t.box === "early" ? `Read from the London open, ${LO()}.` : `Read from the alert, ${hm(t.start)}.`}`))}</p>`;
    h += `<p class="lab-facts pg-now" id="pgNowLine">${esc(text(nowLine(t, n)))}</p>`;
    if (anchor === "now" && n.mins >= n.nyMins && S.tool) { S.tool = ""; recone(t, n); }
    // first what he reads in a glance: the summary in prices of today's chart, then the market, then his table
    h += summaryHtml(t, n, anchor);
    if (!DECK) h += `<div class="pg-row">${seg("scope", S.scope, [["mine", `${S.coin} only`, !mine], ["all", `With ${PG.MARKETS.length - (mine ? 1 : 0)} more markets`]])}</div>`;
    if (anchor === "now") h += tableHtml(t, n);
    if (!cone.named) h += mixHtml(cone.mix);
    // the rest folds under one heading, open by itself while one of its choices is in use
    let more = `<p class="lab-why-label">The chart</p><div class="pg-row">${seg("detail", S.detail ? "on" : "off", [["off", "Simple"], ["on", "Detailed"]])}</div>`;
    if (anchor === "now") more += `<p class="lab-why-label">Days like today match</p><div class="pg-row">${seg("near", S.near ? "on" : "off", [["on", "Table and price"], ["off", "Table only"]])}</div>`;
    more += `<p class="lab-why-label" id="pgAnchorLabel">The cone starts from</p><div class="pg-row">${seg("anchor", S.anchor, [["now", "Now"], ["start", t.box === "early" ? "London open" : "The alert"], ["line", "The line"]])}</div>`;
    if (S.anchor === "now" && !n) more += `<p class="lab-facts">${esc(text("Now begins once a 5m candle has closed after the start. Until then it starts from the start."))}</p>`;
    more += `<label class="lab-why-label" for="pgSplit">One split of the ledger</label><select id="pgSplit"><option value="">Every case</option>${splits.map((s) => `<option value="${s.id}"${s.id === S.split ? " selected" : ""}>${esc(text(s.name))}</option>`).join("")}</select>`;
    if (sp) more += `<select id="pgGroup" aria-label="The group">${sp.groups.map(([v, w]) => `<option value="${esc(String(v))}"${String(v) === S.group ? " selected" : ""}>${esc(text(w))}</option>`).join("")}</select>`;
    if (anchor === "now") {
      const before15 = n.mins < n.nyMins;
      more += `<label class="lab-why-label" for="pgTool">One of your tools</label><select id="pgTool"${before15 ? "" : " disabled"}><option value="">Any</option>${PG.TOOLS.map(([k, w]) => `<option value="${k}:1"${S.tool === `${k}:1` ? " selected" : ""}>${esc(text(`${w}: fired by now`))}</option><option value="${k}:0"${S.tool === `${k}:0` ? " selected" : ""}>${esc(text(`${w}: not yet`))}</option>`).join("")}</select>`;
      if (!before15) more += `<p class="lab-facts pg-hint">${esc(text(`The tools are read to ${NY()} only.`))}</p>`;
    }
    const gated = `<p class="lab-facts">${esc(text("Name the try above to read these."))}</p>`;
    more += section("first", "What came first", !cone.named ? gated : anchor === "now" ? firstNowHtml(cone.now, n) : firstHtml(cases, anchor));
    more += section("cone", "How the cone is drawn", coneHtml());
    more += section("tools", anchor === "now" ? `Your tools on days like today, to ${NY()}` : `When your tools fired, to ${NY()}`, !cone.named ? gated : anchor === "now" ? toolsNowHtml(cone.now.like, n) : toolsHtml(cases));
    more += section("far", anchor === "now" ? "How far price went from here" : "How far price went", !cone.named ? gated : anchor === "now" ? farNowHtml(cone.now, n) : farHtml(cases));
    const busy = !!(S.split || S.tool || !S.near || S.anchor !== "now" || S.detail);
    h += `<details class="pg-sec pg-more" data-sec="more"${(S.open.more != null ? S.open.more : busy) ? " open" : ""}><summary class="pg-h">More choices and numbers</summary><div class="pg-sec-body">${more}</div></details>`;
    h += section("trade", "Entry, stop and target", tradeHtml(all, cases.length !== all.length || S.scope !== "all" || !!S.tool || S.cells.length > 0));
    h += `<p class="lab-facts pg-foot">${esc(text("One condition is a look. Two or more together are a try, named with your reason."))}</p>`;
    return h;
  }
  // which charts the earlier days come from: his market's own and the other markets', on how many dates
  function whose(like, days) {
    if (DECK) return "";
    if (S.scope === "mine") return `All are ${S.coin}'s own days. `;
    const own = like.filter((c) => c.mine).length, others = PG.MARKETS.length - (PG.MARKETS.includes(S.coin) ? 1 : 0);
    return `${PG.MARKETS.includes(S.coin) ? `${own} are ${S.coin}'s own, ${like.length - own} from the other ${others} markets` : `All from the ${others} markets`}, on ${days} different dates. `;
  }
  // plain text, escaped, with "9 in 10" and "45 in 100" never parted at a line's end
  const nb = (x) => esc(text(x)).replace(/(\d) in (\d)/g, "$1\u00a0in\u00a0$2");
  // a price as today's chart writes it: enough decimals for a tenth of the Asia range
  function priceOf(v, range) { const dec = Math.max(0, Math.min(8, Math.ceil(-Math.log10(range)) + 2)); return Number(v).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }); }
  // the summary: how many earlier days looked like today, and how far they went each way from here, as prices of today's
  // chart. Measures only: where to enter, stop or take profit stays his
  function summaryHtml(t, n, anchor) {
    const card = (inner) => `<div class="pg-sum" id="pgSum" role="status">${inner}</div>`;
    if (anchor !== "now" || !cone || !cone.now) return card(`<p class="lab-facts">${esc(text("The summary reads from now. Pick Now under More to see it."))}</p>`);
    if (!cone.named) return "";
    const like = cone.now.like, days = PG.daysOf(like);
    if (!PG.enough(like)) {
      // one click each to widen, with how many days it gives: counts only, never how they did
      const [tool, fired] = S.tool ? S.tool.split(":") : [null, "1"], cells = cone.cells || [], w = S.near ? 25 : Infinity;
      const count = (list, opts) => PG.nowCone(list, n.k, n.v, Object.assign({ tool, fired: fired === "1", cells, window: w }, opts)).like;
      const act = (attr, words, got) => `<button type="button" class="btn sm" ${attr}>${esc(text(`${words}: ${got.length} ${got.length === 1 ? "day" : "days"}${PG.enough(got) ? "" : ", still too few"}`))}</button>`;
      const acts = [];
      if (S.scope === "mine" && !DECK) acts.push(act('data-pg-scope="all"', `Add the other ${PG.MARKETS.length - 1} markets`, count(PG.select(S.all || [], { scope: "all", split: S.split, group: S.group === "" ? null : parseGroup(S.group) }))));
      if (S.near) acts.push(act('data-pg-near="off"', cells.length ? "Match by the table only" : "Drop the price match", count(S.sel || [], { window: Infinity })));
      if (cells.length) acts.push(act("data-pg-clear", "Clear the cells", count(S.sel || [], { cells: [] })));
      const whoseWords = S.scope === "mine" && !DECK ? `${S.coin}'s own ` : "";
      return card(`<p class="lab-reading">${esc(text(`Only ${like.length} ${whoseWords}earlier ${like.length === 1 ? "day" : "days"} like today`))}</p><p class="lab-facts">${esc(text(`The plan reads ${PG.MIN_CASES} days or more on ${PG.MIN_DAYS} dates, so there is no cone.${acts.length ? " To widen:" : ""}`))}</p>${acts.length ? `<div class="lab-bar pg-widen">${acts.join("")}</div>` : ""}`);
    }
    const m = cone.moves, up = t.side === "high" ? 1 : -1, far = up === 1 ? "higher" : "lower", back = up === 1 ? "lower" : "higher";
    const at = (v, sign) => priceOf(n.close + sign * up * v * t.range, t.range);
    const row = (title, x, sign, dirWord) => (x && x.n ? `<li><span class="pg-sum-k">${esc(text(title))}</span><span class="pg-sum-v">${esc(text(`Half reached ${at(x.mid, sign)}`))}</span><span class="pg-sum-s">${nb(`9 in 10 stayed ${dirWord === "higher" ? "below" : "above"} ${at(x.q90, sign)}`)}</span></li>` : "");
    return card(`<p class="lab-reading">${esc(text(`${like.length} earlier days looked like today at this point`))}</p><p class="lab-facts pg-hint">${esc(text(`${whose(like, days)}From ${priceOf(n.close, t.range)}, by 23:59:`))}</p><ul class="pg-sum-list">${row(`Furthest ${far}`, m.beyond, 1, far)}${row(`Furthest ${back}`, m.back, -1, back)}</ul>`);
  }
  // his Nexus table at this step, as the playground reads it (closed candles, turned to the touch): a click on a cell keeps
  // only the past cases whose table read the same at the same step
  const ARROW = { 1: "▲", "-1": "▼", 0: "◆" }, COLW = { internal: "Internal", swing: "Swing", ema: "EMA" }, TFW = { "1d": "Daily", "4h": "4H", "1h": "1H", "15m": "15m", "5m": "5m" };
  function tableHtml(t, n) {
    if (typeof NexusMarket === "undefined") return "";
    if (!n.table) return `<p class="lab-facts pg-hint">${esc(text("Your Nexus table is being read."))}</p>`;
    if (S.sel && S.sel.length && !S.sel[0].table) return `<p class="lab-facts pg-hint">${esc(text("These cases were built before the table. Run the playground's build again to match cells."))}</p>`;
    const dir = t.side === "high" ? 1 : -1, chart = chartTable(), likeList = cone && cone.now ? cone.now.like : [];
    // each cell says how many earlier days stay if it is clicked (or stay now, once clicked): a count, never how they did.
    // Under the plan's 100 on 50 days the count is faint, so he sees where history is too thin before he clicks
    const keepOf = (tf, col, v, on) => { const kept = on ? likeList : likeList.filter((c) => PG.cellsOk(c, [{ tf, col, v }], n.k)); return { n: kept.length, ok: PG.enough(kept) }; };
    const cell = (tf, col) => {
      const v = n.table[tf] ? n.table[tf][col] : null, id = `${tf}.${col}`, on = S.cells.includes(id);
      if (v == null) return `<td><span class="pg-cell-none">-</span></td>`;
      const raw = v * dir, word = v === 1 ? "with the touch" : v === -1 ? "against the touch" : "flat";
      const other = chart && chart[tf] ? chart[tf][col] : undefined, diff = other !== undefined && other !== null && other !== raw, k = keepOf(tf, col, v, on);
      return `<td><button type="button" id="pgc-${tf}-${col}" class="pg-cell ${raw === 1 ? "up" : raw === -1 ? "down" : "flat"}${diff ? " diff" : ""}${k.ok ? "" : " few"}" data-pg-cell="${id}" data-keep="${k.n}" aria-pressed="${on}" aria-label="${esc(text(`${TFW[tf]} ${COLW[col]}: ${word}.${diff ? " Your chart shows it otherwise, its candle still forming." : ""} ${on ? `Matched, ${k.n} days` : `Match it: ${k.n} days stay${k.ok ? "" : ", too few"}`}`))}"><span class="pg-arrow" aria-hidden="true">${ARROW[raw]}</span><span class="pg-keep" aria-hidden="true">${k.n}</span></button></td>`;
    };
    const rows = PG.TABLE_TFS.map((tf) => `<tr><th scope="row">${TFW[tf]}</th>${PG.TABLE_COLS.map((c) => cell(tf, c)).join("")}</tr>`).join("");
    const like = cone && cone.now ? cone.now.like.length : 0;
    const anyDiff = chart && PG.TABLE_TFS.some((tf) => PG.TABLE_COLS.some((c) => { const v = n.table[tf] && n.table[tf][c], o = chart[tf] && chart[tf][c]; return v != null && o != null && o !== v * dir; }));
    return `<p class="lab-why-label">${esc(text("Your Nexus table. Each number is how many earlier days stay if you click that cell. Faint: too few to read"))}</p><table class="pg-nx"><thead><tr><th scope="col">TF</th>${PG.TABLE_COLS.map((c) => `<th scope="col">${COLW[c]}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>${anyDiff ? `<p class="lab-facts pg-hint">${esc(text("A cell with a dashed edge reads otherwise on your chart: its candle is still forming."))}</p>` : ""}${S.cells.length ? `<p class="lab-facts pg-hint" role="status">${esc(text(`${like} earlier ${like === 1 ? "day" : "days"} like this.`))}<button type="button" class="btn sm ghost" id="pgCellsClear">${icon("i-x")}Clear the cells</button></p>` : ""}`;
  }
  // the chart's own table at its moment, by timeframe: 1 up, -1 down, 0 flat (its forming candle counted)
  function chartTable() {
    const ctx = typeof ChartView !== "undefined" && ChartView.context ? ChartView.context() : null, tb = ctx && ctx.nexusTable;
    if (!tb) return null;
    const BACK = { Daily: "1d", "4H": "4h", "1H": "1h", "15m": "15m", "5m": "5m" }, V = { up: 1, down: -1, flat: 0 }, out = {};
    for (const r of tb.rows) if (BACK[r.tf]) out[BACK[r.tf]] = { internal: V[r.internal] ?? null, swing: V[r.swing] ?? null, ema: V[r.ema] ?? null };
    return out;
  }
  // two conditions or more together are a try (LAB.md Step 4): named once, with the reason first, then read
  function mixHtml(mix) {
    const tr = S.tries, used = tr ? tr.ledger + tr.named.length : null, nc = cone && cone.now;
    // the count of each condition alone and of all of them together: counts only, never how they did
    let counts = "", few = false;
    if (nc && S.touch) {
      const n = nowOf(S.touch), k = n.k, cells = cone.cells || [], w = S.near ? 25 : Infinity, sel = S.sel || [];
      const alone = cells.map((x) => [`${TFW[x.tf]} ${COLW[x.col]} ${x.v === 1 ? "with the touch" : x.v === -1 ? "against it" : "flat"}`, PG.nowCone(sel, k, n.v, { cells: [x], window: w }).like.length]);
      few = !PG.enough(nc.like);
      counts = `<ul class="pg-list">${alone.map(([nm, c]) => `<li>${esc(text(`${nm}: ${c} days alone`))}</li>`).join("")}<li><strong>${esc(text(`Together: ${nc.like.length} days on ${PG.daysOf(nc.like)} dates`))}</strong></li></ul>`;
    }
    const lead = few ? `Too few to read: the plan reads ${PG.MIN_CASES} or more on ${PG.MIN_DAYS} dates. Naming it would spend a try for nothing.` : `Name it with your reason to read it.${tr ? ` Tries used: ${used} of ${tr.limit}.` : ""}`;
    if (few) return `<div class="pg-gate" role="group" aria-labelledby="pgGateTitle"><p class="lab-reading" id="pgGateTitle">${esc(text(`${mix.length} conditions together are a try`))}</p>${counts}<p class="lab-facts">${esc(text(lead))}</p></div>`;
    return `<div class="pg-gate" role="group" aria-labelledby="pgGateTitle"><p class="lab-reading" id="pgGateTitle">${esc(text(`${mix.length} conditions together are a try`))}</p>${counts}<p class="lab-facts">${esc(text(lead))}</p><label class="lab-why-label" for="pgMixReason">Your reason, before the result (a few words or more)</label><textarea id="pgMixReason" rows="2" spellcheck="true">${esc(S.mixWhy || "")}</textarea><div class="lab-bar"><button type="button" class="btn primary" id="pgMixName" data-mix="${esc(mixName(mix))}">${icon("i-check")}Name it as a try</button></div><p class="lab-said" id="pgMixSaid" role="status">${esc(S.mixSaid || "")}</p></div>`;
  }
  // each part folds: the first two open, the rest closed, and his choice kept over every paint
  const OPEN = { first: true, cone: true };
  const section = (id, title, inner) => `<details class="pg-sec" data-sec="${id}"${(S.open[id] != null ? S.open[id] : OPEN[id]) ? " open" : ""}><summary class="pg-h">${esc(text(title))}</summary><div class="pg-sec-body">${inner}</div></details>`;
  function parseGroup(g) { if (g === "true") return true; if (g === "false") return false; if (/^-?\d+$/.test(g)) return Number(g); return g; }
  function tooFew(n, days, what) { return `<p class="lab-facts pg-few">${esc(text(`Too few to read: ${n} ${n === 1 ? what.replace(/^days/, "day").replace(/^cases/, "case") : what} on ${days} ${days === 1 ? "date" : "dates"}. The plan reads ${PG.MIN_CASES} or more on ${PG.MIN_DAYS} dates.`))}</p>`; }
  // the cone of the selection at this step: from now, from the start or from the line. Its own work only, no panel, so it
  // keeps the replay's pace (a few milliseconds on 2,300 cases)
  let coneKey = "";
  function recone(t, n) {
    const cases = S.sel || [], anchor = S.anchor === "now" && !n ? "start" : S.anchor;
    const cells = anchor === "now" ? cellsNow(n) : [];
    // the tools are read to New York's open only: past it a tool is no condition (the select is cleared at the next paint)
    if (anchor === "now" && S.tool && n.mins >= n.nyMins) S.tool = "";
    const mix = PG.mixOf({ cells, split: S.split ? PG.splitPart(S.split, S.group) : "", tool: anchor === "now" ? S.tool : "" }), named = mix.length < 2 || isNamed(mix);
    const key = [S.selKey, S.near, cases.length, S.scope, S.split, S.group, S.tool, anchor, t.start, anchor === "now" ? `${n.k}|${n.v}` : "", JSON.stringify(cells), named].join("|");
    if (key === coneKey && cone) return cone;
    coneKey = key;
    if (anchor === "now") {
      const [tool, fired] = S.tool ? S.tool.split(":") : [null, "1"];
      const nc = PG.nowCone(cases, n.k, n.v, { tool, fired: fired === "1", cells, window: S.near ? 25 : Infinity });
      cone = { own: nc.own, base: nc.base, t, kind: "now", x0: n.at, p0: n.close, off: 0, now: nc, enough: named && PG.enough(nc.like), mix, named, cells };
      if (cone.enough) cone.moves = PG.moves(nc.like, n.k, Infinity);
    } else {
      cone = PG.cone(cases, anchor);
      Object.assign(cone, { t, kind: anchor, x0: t.start, p0: anchor === "line" ? t.line : t.startPrice, off: 1, enough: PG.enough(cases), mix, named: true });
    }
    return cone;
  }
  // the cells he picked, with today's reading at this step (a cell with no reading yet is no condition)
  function cellsNow(n) {
    if (!n || !n.table) return [];
    return S.cells.map((id) => { const [tf, col] = id.split("."), row = n.table[tf]; return row && row[col] != null ? { tf, col, v: row[col] } : null; }).filter(Boolean);
  }
  const mixName = (mix) => `mix:${mix.join("|")}`;
  const isNamed = (mix) => !!(S.tries && S.tries.named.some((x) => x.what === mixName(mix)));
  // where the day stands at the replay's last closed 5m candle: its step on the path and its price against the line, in ranges
  function nowOf(t) {
    const m = moment(); if (m == null || !S.barAt || t.state !== "touch") return null;
    const k = PG.stepOf(t.start, m + MIN); if (k < 0) return null;
    const b = S.barAt.get(t.start + k * M5); if (!b) return null;
    const dir = t.side === "high" ? 1 : -1;
    const sr = S.series || S.seriesPart, table = sr ? PG.tableAt(sr, b.time + M5, dir) : null;
    return { k, at: b.time + M5, close: b.close, table, v: ((b.close - t.line) / t.range) * 100 * dir, mins: (k + 1) * 5, nyMins: Math.round((S.clocks.nyOpen - t.start) / MIN), toNy: Math.round((S.clocks.nyOpen - b.time - M5) / MIN), toEnd: Math.round((S.day.dayEnd - b.time - M5) / MIN) };
  }
  // a span of minutes as he reads it: "40 minutes", "about 9 hours"
  const dur = (m) => (m < 90 ? `${m} minutes` : `about ${Math.round(m / 60)} hours`);
  function nowLine(t, n) {
    if (!n) return `The ${t.side === "high" ? "high" : "low"} at ${t.line}. The history reads from ${hm(t.start)}.`;
    const r = Math.abs(n.v) / 100, where = n.v >= 0 ? `${r2(r)} Asia ranges beyond the ${t.side === "high" ? "high" : "low"}` : n.v > -100 ? `back inside Asia, ${r2(r)} ranges from the ${t.side === "high" ? "high" : "low"}` : `past the other Asia line, ${r2(r)} ranges from the ${t.side === "high" ? "high" : "low"}`;
    const left = n.toNy > 0 ? `${dur(n.toNy)} to ${NY()}, ${dur(n.toEnd)} to 23:59` : `${dur(n.toEnd)} to 23:59`;
    return `At ${hm(n.at)}: ${where}. ${n.mins} minutes after the start, ${left}.`;
  }
  // the parts under More, in sentences (2026-12-16, the trader: the tables were too hard to read). A share is "in 100", with
  // where luck alone could put it 90 times in 100, drawn by whole days
  const luckOf = (s) => { const l = s.luck; return l && Number.isFinite(l.value) ? { v: Math.round(l.value * 100), lo: Number.isFinite(l.low) ? Math.round(l.low * 100) : null, hi: Number.isFinite(l.high) ? Math.round(l.high * 100) : null, n: s.on + s.back } : null; };
  const shareWords = (s) => { const x = luckOf(s); return x ? `${x.v} in 100 (luck alone: ${x.lo == null ? "not known" : `${x.lo} to ${x.hi}`}), of ${x.n} that got that far` : "not known"; };
  const inHundred = (s) => { const x = luckOf(s); return x ? `${x.v} in 100` : "not known"; };
  const ul = (items) => `<ul class="pg-list">${items.filter(Boolean).map((x) => `<li>${nb(x)}</li>`).join("")}</ul>`;
  const note = (x, cls = "pg-hint") => `<p class="lab-facts ${cls}">${nb(x)}</p>`;
  const sides = () => (S.touch && S.touch.side === "low" ? { far: "lower", back: "higher" } : { far: "higher", back: "lower" });
  const bound = (word) => (word === "higher" ? "below" : "above");
  function firstNowHtml(nc, n) {
    if (!PG.enough(nc.like)) return tooFew(nc.like.length, PG.daysOf(nc.like), "days like today so far");
    const hz = n.mins < n.nyMins ? [["ny", NY()], ["end", "23:59"]] : [["end", "23:59"]];
    const items = hz.map(([k, at]) => {
      const like = nc.likeRaces.filter((x) => x[k] != null), all = nc.allRaces.filter((x) => x[k] != null);
      return `By ${at}: further first on ${shareWords(PG.shares(like, k, 3))}.${PG.enough(all) ? ` Every day at this point, no filter: ${inHundred(PG.shares(all, k, 5))}.` : ""}`;
    });
    return note(`From here, which came first: a quarter Asia range ${sides().far}, or a quarter range back toward Asia.`) + ul(items) + note("Days like today are picked by where price is now, so a number far from 50 is expected here.");
  }
  // on the days like today: which tool had fired by now, and which fired later, half of them how many minutes from now
  function toolsNowHtml(like, n) {
    if (!PG.enough(like)) return tooFew(like.length, PG.daysOf(like), "days");
    if (n.mins >= n.nyMins) return note(`The tools are read to ${NY()} only.`, "");
    const items = PG.TOOLS.map(([k, name]) => {
      const by = like.filter((c) => c.events && c.events[k] != null && c.events[k] <= n.mins).length;
      const later = like.filter((c) => c.events && c.events[k] != null && c.events[k] > n.mins && c.events[k] <= c.ny).map((c) => c.events[k] - n.mins);
      const mid = PG.quantile(later, 0.5), pc = (x) => Math.round((x / like.length) * 100);
      return `${name}: already fired on ${pc(by)} in 100. Fired later on ${pc(later.length)} in 100${mid == null ? "" : `, half of those within ${Math.round(mid)} minutes`}.`;
    });
    return note(`On ${like.length} days like today, to ${NY()}:`) + ul(items);
  }
  function firstHtml(cases, anchor) {
    const { own, base } = PG.races(cases, anchor);
    if (!PG.enough(own)) return tooFew(own.length, PG.daysOf(own), "days");
    const rec = own.filter((x) => x.recent), baseName = anchor === "line" ? "a line that means nothing" : "an ordinary minute";
    const warn = ["ny", "end"].some((h) => { const s = PG.shareOf(own, h); return s > 0.7 || s < 0.3; });
    const items = [["ny", NY()], ["end", "23:59"]].map(([hz, at]) => `By ${at}: further first on ${shareWords(PG.shares(own, hz, 3))}.${PG.enough(rec) ? ` The four recent years: ${inHundred(PG.shares(rec, hz, 4))}.` : ""}${PG.enough(base) ? ` From ${baseName}: ${inHundred(PG.shares(base, hz, 5))}.` : ""}`);
    return note(`From ${anchor === "line" ? "the line" : "the start"}, which came first: a quarter Asia range further, or a quarter range back inside. ${own.length} earlier days on ${PG.daysOf(own)} dates.`) + ul(items) + (warn ? note("Above 70 in 100 one way. The plan says: look for a leak first.", "pg-warn") : "");
  }
  function coneHtml() {
    if (cone && !cone.named) return `<p class="lab-facts">${esc(text("Name the try above to draw it."))}</p>`;
    if (!cone || !cone.enough) return `<p class="lab-facts">${esc(text(`No cone: fewer than ${PG.MIN_CASES} days on ${PG.MIN_DAYS} dates.`))}</p>`;
    if (!cone.own.length) return `<p class="lab-facts">${esc(text("No cone: fewer than 30 days still running."))}</p>`;
    const base = cone.kind === "now" ? "every case at the same step" : cone.kind === "line" ? "a line that means nothing" : "an ordinary minute";
    const from = cone.kind === "now" ? "the last closed 5m candle" : cone.kind === "line" ? "the line" : "the start";
    const li = (x) => `<li>${esc(text(x))}</li>`;
    const bands = S.detail ? li("Dark band: half the days. Light band: 8 in 10. Line: the typical day.") : li("Grey: 8 in 10 earlier days stayed inside. Dark line: the typical day. Detailed adds the middle half.");
    return `<ul class="pg-list">${bands}${li(`Dashed: ${base}. Where the dark line leaves it, your filter made a difference.`)}${li(`From ${from}, scaled to today's Asia range. ${cone.own.length * 5} minutes long.`)}${li("Faint where fewer than 100 days are still running, ends under 30.")}</ul><p class="lab-facts pg-hint">${esc(text("Checkpoint 1 reads from the line. From the alert or now is a warning only (ledger lines 14 and 16)."))}</p>`;
  }
  function toolsHtml(cases) {
    if (!PG.enough(cases)) return tooFew(cases.length, PG.daysOf(cases), "days");
    const m = moment(), now = S.touch && m != null ? Math.round((m + MIN - S.touch.start) / MIN) : null;
    const items = PG.tools(cases).map((x) => `${x.name}: fired on ${Number.isFinite(x.share) ? Math.round(x.share * 100) : "not known"} in 100 days${x.middle == null ? "" : `, half of them within ${Math.round(x.middle)} minutes of the start`}.`);
    return note(`On ${cases.length} earlier days, to ${NY()}:`) + ul(items) + (now != null && now >= 0 ? note(`The replay is ${now} minutes after the start.`) : "");
  }
  // from the step on screen, on the days like today: how far they went each way, as prices of today's chart
  function farNowHtml(nc, n) {
    if (!PG.enough(nc.like)) return tooFew(nc.like.length, PG.daysOf(nc.like), "days like today");
    const t = S.touch, up = t.side === "high" ? 1 : -1, sd = sides(), at = (v, sign) => priceOf(n.close + sign * up * v * t.range, t.range);
    const said = (label, m) => [
      m.beyond.n ? `To ${label}, ${sd.far}: half reached ${at(m.beyond.mid, 1)}. 9 in 10 stayed ${bound(sd.far)} ${at(m.beyond.q90, 1)}.` : null,
      m.back.n ? `To ${label}, ${sd.back}: half reached ${at(m.back.mid, -1)}. 9 in 10 stayed ${bound(sd.back)} ${at(m.back.q90, -1)}.` : null,
    ];
    const nyStep = Math.round(n.nyMins / 5) - 1, items = [];
    if (n.k < nyStep) items.push(...said(NY(), PG.moves(nc.like, n.k, nyStep)));
    items.push(...said("23:59", PG.moves(nc.like, n.k, Infinity)));
    return note(`From ${priceOf(n.close, t.range)}, on ${nc.like.length} days like today. One Asia range today is ${priceOf(t.range, t.range)}.`) + ul(items);
  }
  function farHtml(cases) {
    if (!PG.enough(cases)) return tooFew(cases.length, PG.daysOf(cases), "days");
    const d = PG.distances(cases), w = (x) => (x.n ? `half within ${r2(x.mid)} Asia ranges, 9 in 10 within ${r2(x.q90)}` : "none");
    return ul([`Days that came back: beyond the line first by ${w(d.back)} (${d.back.n} days).`, `Days that went on: back inside first by ${w(d.on)} (${d.on.n} days).`, `By 23:59, furthest beyond: ${w(d.beyond)}.`, `By 23:59, furthest inside: ${w(d.inside)}.`]);
  }
  // ---- the trade: Step 5, locked until batch 1 of the setup is traded, and shown only for a mix named as a try
  const WORDS = {
    story: { back: "Back inside (reversal)", on: "Beyond (continuation)" },
    entry: { alert: "At the alert", close5: "A 5m close back inside", choch5: "A 5m change of character", choch15: "A 15m change of character", gap15: "A 15m gap, a limit at its near edge", retest: "A retest of the line, a limit at it", brk5: "A 5m break beyond" },
    stop: { wick: "Beyond the sweep's wick", candle: "Beyond the entry's 5m candle, or the gap's far edge", mid: "The Asia mid" },
    target: { mid: "The Asia mid", other: "The other Asia line", r1: "1R", r2: "2R", level: "The nearest higher timeframe level beyond", prevDay: "The previous day's line beyond" },
  };
  function menuOf(story) { const m = S.tries && S.tries.menu ? S.tries.menu[story] : null; return m || { entries: [], stops: [], targets: [] }; }
  function pickHtml(prefix) {
    const p = S.pick, m = menuOf(p.story);
    if (!m.entries.includes(p.entry)) p.entry = m.entries[0]; if (!m.stops.includes(p.stop)) p.stop = m.stops[0]; if (!m.targets.includes(p.target)) p.target = m.targets[0];
    const sel = (k, list) => `<label class="lab-why-label" for="${prefix}${k}">${esc(text({ story: "The story", entry: "The entry", stop: "The stop", target: "The target" }[k]))}</label><select id="${prefix}${k}" data-pg-pick="${k}">${list.map((v) => `<option value="${v}"${p[k] === v ? " selected" : ""}>${esc(text(WORDS[k][v]))}</option>`).join("")}</select>`;
    return sel("story", ["back", "on"]) + sel("entry", m.entries) + sel("stop", m.stops) + sel("target", m.targets);
  }
  const keyOf = (p) => `${p.story}.${p.entry}.${p.stop}.${p.target}`;
  const wordsOf = (p) => `${WORDS.story[p.story]}. Entry: ${WORDS.entry[p.entry]}. Stop: ${WORDS.stop[p.stop]}. Target: ${WORDS.target[p.target]}`;
  function tradeHtml(cases, narrowed) {
    const b = S.batch && S.batch[S.touch.box];
    if (!b || !b.open) return `<p class="lab-facts">${esc(text(b && b.of ? `Locked until batch 1 of ${NAMES[S.touch.box]} is traded: ${b.done} of ${b.of} days answered. Step 5 takes your marks from your blind trades first.` : `Locked until batch 1 of ${NAMES[S.touch.box]} is dealt and traded. Step 5 takes your marks from your blind trades first.`))}</p>`;
    const tr = S.tries, used = tr ? tr.ledger + tr.named.length : null;
    let h = tr ? `<p class="lab-facts">${esc(text(`Tries on ${NAMES[S.touch.box]}: ${tr.ledger} in the ledger and ${tr.named.length} named here, ${used} of ${tr.limit}. At ${tr.limit} with nothing locked, the setup is parked.`))}</p>` : "";
    h += pickHtml("pgT");
    const key = keyOf(S.pick), named = tr && tr.named.find((x) => x.what === key);
    if (!named) {
      h += `<label class="lab-why-label" for="pgReason">Your reason, before the result</label><textarea id="pgReason" rows="3" spellcheck="true">${esc(S.tradeWhy || "")}</textarea><div class="lab-bar"><button type="button" class="btn primary" id="pgName">${icon("i-check")}Name it as a try</button></div><p class="lab-said" id="pgSaid" role="status"></p>`;
      return h;
    }
    h += `<p class="lab-facts">${esc(text(`Your reason when you named it: ${named.reason}`))}</p>`;
    if (narrowed) return h + `<p class="lab-facts">${esc(text(`A named trade reads on every case of the ${PG.MARKETS.length} markets. Clear the split and the tool and pick the ${PG.MARKETS.length} markets to read it: the same trade on a smaller group is a new try.`))}</p>`;
    const index = S.data.stamp.plays.indexOf(key), s = PG.trades(cases, index);
    if (!s.enough) return h + tooFew(s.fills, s.days, "fills");
    const m = s.mean, luckW = m && Number.isFinite(m.low) ? `${r2(m.low)} to ${r2(m.high)}` : "not known";
    h += `<ul class="pg-list">
      <li>${esc(text(`${s.fills} fills of ${s.cases} cases, on ${s.days} days. ${s.wins} won of ${s.ended} ended, ${pct(s.ended ? s.wins / s.ended : NaN)}.`))}</li>
      <li>${esc(text(`R a trade: middle ${r2(s.median)}, the middle half ${r2(s.q25)} to ${r2(s.q75)}. Average ${r2(m ? m.value : NaN)}, luck ${luckW}.${s.bestShare != null ? ` The best single trade is ${Math.round(s.bestShare * 100)} in 100 of the total.` : ""}`))}</li>
      ${s.recentEnded ? `<li>${esc(text(`The four recent years: average ${r2(s.meanRecent)} on ${s.recentEnded} trades.`))}</li>` : ""}
      <li>${esc(text(`Against before the end: winners middle ${r2(s.againstWin)}R, losers ${r2(s.againstLoss)}R.`))}</li>
      <li>${esc(text(`Filled a middle ${Math.round(s.fillMin || 0)} minutes after the start, held ${Math.round(s.inTrade || 0)} minutes.`))}</li>
      <li>${esc(text(`Apart: ${s.open} open after 24 hours, ${s.dropped} left out because they ran into a week kept for the checks, ${s.notFilled} not filled, ${s.cancelled} cancelled, ${s.noTrade} no trade, ${s.noTrigger} where the entry's tool never fired.`))}</li></ul>`;
    return h;
  }

  // ---- the deck: his reading and his trade, then the day's result and the same history
  const READ = [
    ["bias", "The bias (daily, 4H, 1H swing)", [["with", "With the touch"], ["against", "Against it"], ["mixed", "Mixed"]]],
    ["d1ema", "The line against the daily EMAs", [["1", "Beyond both"], ["0", "Between"], ["-1", "Other side"]]],
    ["h4swing", "The 4H swing", [["1", "With the touch"], ["-1", "Against it"]]],
    ["h1swing", "The 1H swing", [["1", "With the touch"], ["-1", "Against it"]]],
    ["level", "A 15m, 1H or 4H level taken with the touch", [["yes", "Yes"], ["no", "No"]]],
  ];
  const labRead = (f) => ({ bias: f.bias, d1ema: f.d1 ? String(f.d1[2]) : null, h4swing: f.h4 ? String(f.h4[0]) : null, h1swing: f.h1 ? String(f.h1[0]) : null, level: f.levels ? (["15m", "1h", "4h"].some((s) => f.levels[s] === "at the line") ? "yes" : "no") : null });
  async function paintDeck(seq) {
    const day = S.day, setup = DECK[1];
    if (!day) { put(seq, head("") + `<p class="lab-facts">${esc(text("This day of the deck is not dealt."))}</p>`); return; }
    const a = S.deckAnswer, t = S.touch = await readTouch();
    let h = head(`${NAMES[setup]}, day ${N}. No market and no date: prices start at 100 at the Asia open.`);
    if (!a) {
      const wait = stateWords(t);
      if (wait) { put(seq, h + `<p class="lab-facts" role="status">${esc(text(wait))}</p>`); draw(true); return; }
      // his answer is his read at the touch: within half an hour of it, never after he has seen the rest of the day
      const m = moment(), late = m != null && m + MIN > t.start + ANSWER_WINDOW;
      if (late) { put(seq, h + `<p class="lab-facts" role="status">${esc(text(`Your answer is taken up to half an hour after the touch, ${hm(t.start)} to ${hm(t.start + ANSWER_WINDOW)}. Play back to then to answer.`))}</p>`); draw(true); return; }
      if (!S.tries) { try { await loadTries(setup); } catch (e) { /* the menu is read again at the next paint */ } }
      h += `<p class="lab-reading">${esc(text(`The ${t.side === "high" ? "Asia high" : "Asia low"} is taken. What do your tools say?`))}</p>`;
      for (const [k, name, opts] of READ) h += `<label class="lab-why-label" for="pgR${k}">${esc(text(name))}</label><select id="pgR${k}" data-pg-read="${k}"><option value="">Not read</option>${opts.map(([v, w]) => `<option value="${v}"${S.read && S.read[k] === v ? " selected" : ""}>${esc(text(w))}</option>`).join("")}</select>`;
      h += `<h4 class="pg-h">${esc(text("Your trade"))}</h4>${seg("trade", S.trade || "trade", [["trade", "Trade"], ["none", "No trade"]])}`;
      if ((S.trade || "trade") === "trade") h += pickHtml("pgD");
      h += `<label class="lab-why-label" for="pgWhy">Why, in your words</label><textarea id="pgWhy" rows="3" spellcheck="true">${esc(S.why || "")}</textarea><div class="lab-bar"><button type="button" class="btn primary" id="pgSave">${icon("i-check")}Save my answer</button></div><p class="lab-said" id="pgSaid" role="status"></p>`;
      put(seq, h); draw(true); return;
    }
    // the reveal: what the lab read beside what he read, his trade's result, then the history if the switch is on
    const r = S.reveal, lab = r ? labRead(r.facts) : {};
    h += `<p class="lab-reading">${esc(text(a.answer === "trade" && a.choice ? `Saved: ${wordsOf(a.choice)}.` : "Saved: no trade."))}</p>`;
    if (r) {
      const plays = S.tries ? S.tries.plays : null, i = plays && a.choice ? plays.indexOf(keyOf(a.choice)) : -1, p = i >= 0 ? r.plays[i] : null;
      const CODE = { 0: `no trigger: the entry's tool did not fire by ${NY()}`, 1: "the target", 2: "the stop", 3: "still open after 24 hours", 4: "not filled", 5: "no trade (the stop more than 3 percent away, or no such line)", 6: "cancelled: the target came before the fill", 7: "not known", 8: "left out: it ran into a week kept for the checks" };
      if (p) h += `<p class="lab-facts">${esc(text(`Your trade ended at ${CODE[p[0]]}${p[1] != null ? `, ${r2(p[1])}R` : ""}${p[3] != null ? `, after ${p[3]} minutes` : ""}.`))}</p>`;
      h += `<table class="pg-table"><thead><tr><th scope="col">Tool</th><th scope="col">You</th><th scope="col">The lab</th></tr></thead><tbody>${READ.map(([k, name, opts]) => { const w = (v) => (opts.find((o) => o[0] === v) || [null, "Not read"])[1]; const you = a.reading && a.reading[k] != null ? String(a.reading[k]) : null; return `<tr${you != null && you === lab[k] ? ' class="pg-same"' : ""}><th scope="row">${esc(text(name))}</th><td>${esc(text(w(you)))}</td><td>${esc(text(w(lab[k])))}</td></tr>`; }).join("")}</tbody></table>`;
      const first = r.raceStart ? `From the start, ${r.raceStart[0] === "on" ? "a quarter range on came first" : r.raceStart[0] === "back" ? "a quarter range back inside came first" : "neither was reached"}${r.raceStart[1] != null ? `, after ${r.raceStart[1]} minutes` : ""}.` : "";
      if (first) h += `<p class="lab-facts">${esc(text(first))}</p>`;
    }
    h += `<div class="lab-bar">${S.nextHref ? `<a class="btn" id="pgNext" href="${esc(S.nextHref)}">${icon("i-play")}Open the next day</a>` : ""}</div>`;
    if (S.on && t && t.state === "touch") { try { await loadCases(setup); await loadTries(setup); await loadBatch(); await loadSeries(); h += analysis(t, S.data.cases); } catch (e) { h += `<p class="lab-facts">${esc(text(e.message))}</p>`; } }
    else if (!S.on) h += `<p class="lab-facts">${esc(text("Turn the switch on to see the history of the other days."))}</p>`;
    put(seq, h); draw(true);
  }

  // ---- events
  async function onClick(e) {
    if (e.target.closest("#pgSwitch")) return setOn(!S.on);
    const b = e.target.closest("[data-pg-scope],[data-pg-anchor],[data-pg-near],[data-pg-detail],[data-pg-trade]");
    if (b) {
      if (b.dataset.pgScope) { S.scope = b.dataset.pgScope; store(KEY + ":market", S.scope); }
      if (b.dataset.pgAnchor) { S.anchor = b.dataset.pgAnchor; store(KEY + ":anchor", S.anchor); }
      if (b.dataset.pgNear) S.near = b.dataset.pgNear === "on";
      if (b.dataset.pgDetail) { S.detail = b.dataset.pgDetail === "on"; store(KEY + ":detail", S.detail ? "on" : "off"); lastSig = ""; }
      if (b.dataset.pgTrade) { keepDeckForm(); S.trade = b.dataset.pgTrade; }
      return paint();
    }
    if (e.target.closest("#pgName")) {
      const reason = ($("pgReason") || {}).value || "";
      try { S.tries = await json("/api/lab/playground/tries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ setup: S.touch.box, kind: "trade", what: keyOf(S.pick), reason }) }); S.tradeWhy = ""; paint(); }
      catch (err) { const el = $("pgSaid"); if (el) el.textContent = text(err.message); }
      return;
    }
    if (e.target.closest("#pgSave")) return saveDeck();
    const cellBtn = e.target.closest("[data-pg-cell]");
    if (cellBtn) { const id = cellBtn.dataset.pgCell; S.cells = S.cells.includes(id) ? S.cells.filter((x) => x !== id) : [...S.cells, id]; S.focus = cellBtn.id; return paint(); }
    if (e.target.closest("#pgCellsClear,[data-pg-clear]")) { S.cells = []; return paint(); }
    if (e.target.closest("#pgMixName")) {
      const btn = e.target.closest("#pgMixName"), reason = ($("pgMixReason") || {}).value || "";
      try { S.tries = await json("/api/lab/playground/tries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ setup: S.touch.box, kind: "split", what: btn.dataset.mix, reason }) }); S.mixWhy = ""; S.mixSaid = ""; coneKey = ""; paint(); }
      catch (err) { S.mixSaid = text(err.message); const el = $("pgMixSaid"); if (el) el.textContent = S.mixSaid; }
      return;
    }
    const next = e.target.closest("#pgNext");
    if (next && e.button === 0 && !e.ctrlKey && !e.metaKey) { e.preventDefault(); location.assign(next.href); }
  }
  function onChange(e) {
    const el = e.target;
    // a split, a tool and the table's cells may be read together: two or more are a try, named first (LAB.md Step 4)
    if (el.id === "pgSplit") { S.split = el.value; const sp = PG.splitOf(S.split); S.group = sp ? String(sp.groups[0][0]) : ""; return paint(); }
    if (el.id === "pgTool") { S.tool = el.value; return paint(); }
    if (el.id === "pgGroup") { S.group = el.value; return paint(); }
    if (el.dataset.pgPick) { keepDeckForm(); S.pick[el.dataset.pgPick] = el.value; return paint(); }
    if (el.dataset.pgRead) { S.read = Object.assign(S.read || {}, { [el.dataset.pgRead]: el.value }); }
  }
  function keepDeckForm() { const w = $("pgWhy"); if (w) S.why = w.value; }
  async function saveDeck() {
    keepDeckForm();
    const reading = {}; for (const [k] of READ) { const v = S.read && S.read[k]; if (v) reading[k] = k === "bias" || k === "level" ? v : Number(v); }
    const m = moment(), trade = (S.trade || "trade") === "trade";
    const btn = $("pgSave"); if (btn) btn.disabled = true;
    try {
      const got = await json("/api/lab/deck/answer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sheet: SHEET, n: N, reading, choice: trade ? Object.assign({}, S.pick) : null, why: S.why || "", moment: m != null ? m : undefined }) });
      S.deckAnswer = got.answers[`d${N}`];
      await letGo();
      S.reveal = await json(`/api/lab/deck/reveal?sheet=${encodeURIComponent(SHEET)}&n=${N}`);
      await loadCases(DECK[1]);
      paint();
    } catch (err) { if (btn) btn.disabled = false; const el = $("pgSaid"); if (el) el.textContent = text(err.message); }
  }

  // ---- the cone on the chart: its own canvas over the price pane, redrawn when the view moves
  let legend = null;
  function paintLegend(show, why) {
    const host = $("cvChart"); if (!host) return;
    if (!legend) { legend = document.createElement("div"); legend.className = "pg-legend"; legend.setAttribute("role", "note"); legend.setAttribute("aria-label", "What the playground draws"); host.appendChild(legend); }
    legend.hidden = !show && !why;
    if (!show) { if (why && legend.dataset.key !== `why|${why}`) { legend.dataset.key = `why|${why}`; legend.innerHTML = `<span class="pg-key">${esc(text(why))}</span>`; } return; }
    const from = cone.kind === "now" ? "from now" : cone.kind === "line" ? "from the line" : cone.t && cone.t.box === "early" ? "from the London open" : "from the alert";
    const base = cone.kind === "now" ? "all cases at the same step" : cone.kind === "line" ? "a line that means nothing" : "an ordinary minute";
    const key = `${from}|${base}|${cone.own.length}|${!!cone.moves}|${cone.t && cone.t.side}|${S.detail}`;
    if (legend.dataset.key === key) return;
    legend.dataset.key = key;
    const k = (sw, words) => `<span class="pg-key"><i class="pg-sw ${sw}" aria-hidden="true"></i>${esc(text(words))}</span>`;
    const lineK = k("pg-sw-line", `The Asia ${cone.t && cone.t.side === "low" ? "low" : "high"} taken`);
    if (!S.detail) {
      const cmp = cone.kind === "now" ? "the same with no filter" : cone.kind === "line" ? "a line that means nothing" : "an ordinary minute";
      legend.innerHTML = k("pg-sw-cone", `Grey: where 8 in 10 earlier days went ${from}`) + k("pg-sw-mid", "Dark line: the typical day") + k("pg-sw-base", `Dashed: ${cmp}, to compare`) + lineK;
      return;
    }
    legend.innerHTML = k("pg-sw-cone", `Past cases ${from}: half in the dark band, 8 in 10 in the light`) + k("pg-sw-base", `Dashed: ${base}`) + (cone.moves ? k("pg-sw-tick", "Ticks: how far from here, the middle and 9 in 10") : "") + lineK;
  }
  function ensureCanvas() {
    if (canvas) return canvas;
    const host = $("cvChart"); if (!host) return null;
    canvas = document.createElement("canvas"); canvas.className = "pg-cone"; canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, { position: "absolute", left: "0", top: "0", pointerEvents: "none", zIndex: "2" }); // under the Nexus table and the legend (3), over the candles
    host.appendChild(canvas);
    return canvas;
  }
  // a moment's x: xOf gives the middle of the candle that opens at a time. A close is the right edge of its candle, and a 5m
  // close on a 15m chart falls a third of the way into its slot (2026-12-15, a fresh review: the cone sat a candle right)
  const TFMS = { "1m": MIN, "5m": M5, "15m": 3 * M5, "1h": 12 * M5, "4h": 48 * M5, "1d": 288 * M5, "1w": 2016 * M5 };
  function xAt(c, t) {
    const tf = (typeof ChartView !== "undefined" && ChartView.view && TFMS[ChartView.view.tf]) || M5;
    const open = t - (((t % tf) + tf) % tf), a = c.xOf(open), b = c.xOf(open + tf);
    if (a == null || b == null) return null;
    return a + (b - a) * ((t - open) / tf - 0.5);
  }
  function draw(force) {
    const c = typeof ChartView !== "undefined" && ChartView.chart, t = S.touch;
    const show = S.on && c && t && t.state === "touch" && cone && cone.enough && cone.own.length && cone.p0 != null && t.range > 0 && (!DECK || S.deckAnswer);
    const cv = ensureCanvas(); if (!cv) return;
    if (!show) {
      // on, at a touch, with no cone: the legend says why, where his eyes are
      const why = S.on && t && t.state === "touch" && cone && (!DECK || S.deckAnswer) ? (cone.now && !PG.enough(cone.now.like) ? `No cone: ${cone.now.like.length} ${cone.now.like.length === 1 ? "day" : "days"} like today. It needs ${PG.MIN_CASES} on ${PG.MIN_DAYS} dates.` : !cone.named ? "No cone: name the try in the panel." : !cone.enough ? `No cone: ${(S.sel || []).length} days. It needs ${PG.MIN_CASES} on ${PG.MIN_DAYS} dates.` : !cone.own.length ? "No cone: fewer than 30 days still running." : "") : "";
      if (lastSig !== `none|${why}`) { cv.width = 0; cv.height = 0; lastSig = `none|${why}`; paintLegend(false, why); }
      return;
    }
    paintLegend(true);
    const host = $("cvChart"), w = host.clientWidth - (c.priceScaleWidth ? c.priceScaleWidth() : 0), hgt = c.mainPaneHeight ? c.mainPaneHeight() : host.clientHeight;
    const ref = cone.p0, dir = t.side === "high" ? 1 : -1, range = t.range;
    const X = (i) => xAt(c, cone.x0 + (i + cone.off) * M5), Y = (v) => c.yOfPrice(ref + dir * v * range);
    const sig = [w, hgt, X(0), X(10), Y(0), Y(1), cone.own.length, cone.base.length, cone.kind, cone.x0, ref, coneKey, S.detail].join("|");
    if (!force && sig === lastSig) return;
    lastSig = sig;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(hgt * dpr)); cv.style.width = `${w}px`; cv.style.height = `${hgt}px`;
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hgt);
    const x0 = xAt(c, cone.x0), y0 = Y(0);
    const band = (rows, lo, hi, fill) => {
      g.beginPath(); g.moveTo(x0, y0);
      rows.forEach((r) => g.lineTo(X(r.i), Y(r[hi])));
      for (let k = rows.length - 1; k >= 0; k--) g.lineTo(X(rows[k].i), Y(rows[k][lo]));
      g.closePath(); g.fillStyle = fill; g.fill();
    };
    const line = (rows, key, stroke, dash, width) => { g.beginPath(); g.moveTo(x0, y0); rows.forEach((r) => g.lineTo(X(r.i), Y(r[key]))); g.setLineDash(dash); g.lineWidth = width; g.strokeStyle = stroke; g.stroke(); g.setLineDash([]); };
    // the past cases in warm grey, the baseline dashed in a muted ochre: never blue and white (the trader, 15 December)
    const cut = cone.own.findIndex((r) => r.n < 100), firm = cut < 0 ? cone.own : cone.own.slice(0, cut + 1), thin = cut < 0 ? [] : cone.own.slice(cut);
    // simple (the default): one band of 8 in 10, the typical day, and the typical day to compare it with. Detailed adds the
    // middle half, the comparison's quarters and the ticks (the trader, 16 December: too many lines and greys to read)
    const detail = S.detail;
    band(firm, "p10", "p90", detail ? "rgba(120, 113, 108, 0.14)" : "rgba(120, 113, 108, 0.2)");
    if (detail) band(firm, "p25", "p75", "rgba(120, 113, 108, 0.26)");
    line(firm, "p50", "rgba(68, 64, 60, 0.9)", [], detail ? 1.5 : 2);
    if (thin.length > 1) {
      const from = (rows) => { const r = rows[0]; return [X(r.i), r]; };
      const seg = (rows, lo, hi, fill) => { const [x, r] = from(rows); g.beginPath(); g.moveTo(x, Y(r[hi])); rows.forEach((q) => g.lineTo(X(q.i), Y(q[hi]))); for (let k = rows.length - 1; k >= 0; k--) g.lineTo(X(rows[k].i), Y(rows[k][lo])); g.closePath(); g.fillStyle = fill; g.fill(); };
      seg(thin, "p10", "p90", "rgba(120, 113, 108, 0.08)");
      if (detail) seg(thin, "p25", "p75", "rgba(120, 113, 108, 0.11)");
      g.beginPath(); g.moveTo(X(thin[0].i), Y(thin[0].p50)); thin.forEach((q) => g.lineTo(X(q.i), Y(q.p50))); g.setLineDash([]); g.lineWidth = 1; g.strokeStyle = "rgba(68, 64, 60, 0.4)"; g.stroke();
    }
    // the line taken, from the Asia open to the day's end, and the moment it was taken
    { const xa = xAt(c, S.clocks.asiaFrom), xe = xAt(c, S.day.dayEnd), yl = c.yOfPrice(t.line);
      if (yl != null) { g.beginPath(); g.moveTo(Math.max(0, xa == null ? 0 : xa), yl); g.lineTo(Math.min(w, xe == null ? w : xe), yl); g.strokeStyle = "rgba(161, 120, 40, 0.55)"; g.lineWidth = 1; g.stroke(); }
      const xt = xAt(c, t.known != null ? t.known - M5 / 2 : t.start); // the middle of the 5m candle that took it
      if (xt != null && yl != null) { g.beginPath(); g.arc(xt, yl, 3.5, 0, 2 * Math.PI); g.fillStyle = "rgba(161, 120, 40, 0.9)"; g.fill(); } }
    // from here, each way: the middle case and 9 in 10, as short ticks right of the start
    if (detail && cone.moves) {
      const tick = (v, sign, strong) => { const y = c.yOfPrice(ref + sign * dir * v * range); if (y == null || !Number.isFinite(v)) return; g.beginPath(); g.moveTo(x0 + 64, y); g.lineTo(x0 + 88, y); g.strokeStyle = strong ? "rgba(68, 64, 60, 0.85)" : "rgba(68, 64, 60, 0.45)"; g.lineWidth = strong ? 1.5 : 1; g.stroke(); g.fillText(v.toFixed(2), x0 + 92, y + 4); }; // right of the indicator's level labels
      g.font = "10px system-ui, sans-serif"; g.fillStyle = "rgba(68, 64, 60, 0.85)";
      const m = cone.moves;
      if (m.beyond.n) { tick(m.beyond.mid, 1, true); tick(m.beyond.q90, 1, false); }
      if (m.back.n) { tick(m.back.mid, -1, true); tick(m.back.q90, -1, false); }
    }
    if (cone.base.length) { if (detail) { line(cone.base, "p25", "rgba(161, 120, 40, 0.75)", [4, 3], 1); line(cone.base, "p75", "rgba(161, 120, 40, 0.75)", [4, 3], 1); } line(cone.base, "p50", "rgba(161, 120, 40, 0.9)", [6, 3], detail ? 1.25 : 1.5); }
    // 15:30 and 23:59, where the cone reaches them
    g.font = "11px system-ui, sans-serif"; g.fillStyle = "rgba(68, 64, 60, 0.85)";
    for (const [tm, label] of [[S.clocks.nyOpen, NY()], [S.day.dayEnd, "23:59"]]) {
      if (!Number.isFinite(tm) || tm <= cone.x0) continue;
      const x = xAt(c, tm); if (x == null || x < 0 || x > w) continue;
      g.beginPath(); g.setLineDash([2, 3]); g.moveTo(x, 0); g.lineTo(x, hgt); g.strokeStyle = "rgba(120, 113, 108, 0.5)"; g.lineWidth = 1; g.stroke(); g.setLineDash([]);
      const lw = g.measureText(label).width; g.fillText(label, x + 4 + lw > w - 2 ? x - 4 - lw : x + 4, hgt - 8); // at the foot, clear of the ticks, never cut at the edge
    }
  }
  function loop() { if (!S.on) { raf = 0; return; } raf = requestAnimationFrame(loop); draw(false); } // only while on
  const startLoop = () => { if (S.on && !raf) raf = requestAnimationFrame(loop); };

  // what the tests read (cockpit/e2e/lab-playground.spec.js): the cone drawn and the touch read, never changed from outside
  PG.page = { get cone() { return cone ? { kind: cone.kind, x0: cone.x0, p0: cone.p0, own: cone.own.length, base: cone.base.length, like: cone.now ? cone.now.like.length : null, mix: cone.mix, named: cone.named, enough: cone.enough, moves: cone.moves || null } : null; }, get cells() { return S.cells.slice(); }, get touch() { return S.touch; }, get drawn() { return lastSig !== "" && !lastSig.startsWith("none"); }, get legend() { return legend && !legend.hidden ? legend.textContent : ""; } };

  // a deck day before its answer: the replay stops half an hour after the touch, so the rest of the day is never seen first.
  // The day's candles are all in the browser already (the deck's limit, PLAYGROUND.md), so the touch is found at once
  async function holdAtTouch() {
    await readTouch();
    const c = typeof ChartView !== "undefined" && ChartView.chart; if (!c || !S.bars) return;
    const t = PG.touchAt(S.bars, S.clocks, S.clocks.nyOpen + M5);
    if (t.state !== "touch" && t.state !== "early wait") return;
    const start = t.state === "touch" ? t.start : S.clocks.londonFrom;
    S.hold = start + ANSWER_WINDOW - MIN;
    // after the lab's own limit (the day's 23:59, set once the chart's candles are in), never before it
    for (let i = 0; i < 100 && !(c.replay.state().on && c.replay.limit != null); i++) await new Promise((r) => setTimeout(r, 50));
    await c.replay.setLimit(S.hold);
    if (c.replay.state().moment > S.hold) await c.replay.startAt(S.hold); // an address past it opens at it
  }
  async function letGo() {
    const c = typeof ChartView !== "undefined" && ChartView.chart;
    if (c && S.hold != null) { S.hold = null; await c.replay.setLimit(S.day.dayEnd - MIN); }
  }

  // ---- start: after the lab's page has read its sheet
  async function start() {
    const lab = root.NexusLab; if (!lab || !lab.ready) return;
    const got = await lab.ready; S.lab = got;
    const cur = got && got.cur;
    if (!cur) return;
    S.day = { asiaFrom: cur.asiaFrom, dayStart: cur.dayStart, dayEnd: cur.dayEnd };
    if (!Number.isFinite(S.day.asiaFrom)) return; // an example of the old kind, cut at a moment: no day to read
    S.clocks = PG.clocksAt(S.day.asiaFrom);
    S.coin = DECK ? "DECK" : cur.coin;
    // a blind batch stays blind: the playground opens once every day of it is answered (PLAYGROUND.md, edge cases)
    if (BATCH && got.sheet.examples.some((e) => !got.answers[e.id])) return; // nothing mounted: his blind panel is his alone
    // the chart must be the sheet's own day: its market and its window. An address edited by hand shows another day, and the
    // playground would read the sheet's touch on it (2026-12-15: BTC in March 2025 drew from another market's day of 2024)
    const q = new URLSearchParams(location.search), from = Date.parse(q.get("from")), cut = Date.parse(q.get("cut"));
    const onChart = decodeURIComponent((location.pathname.split("/")[2] || "")).toUpperCase();
    if ((!DECK && onChart !== String(cur.coin).toUpperCase()) || !(from <= cur.asiaFrom && cur.asiaFrom < cut)) S.locked = `This chart is not day ${N} of the sheet. Open the day from the lab's list to read it.`;
    mount();
    if (DECK) {
      if (typeof ChartView !== "undefined" && ChartView.setBlindClock) ChartView.setBlindClock(true); // weekday and clock only, never the made up date
      try { const a = await json(`/api/lab/deck/answers?sheet=${encodeURIComponent(SHEET)}`); S.deckAnswer = a.answers[`d${N}`] || null; } catch (e) { S.deckAnswer = null; }
      if (S.deckAnswer) { try { S.reveal = await json(`/api/lab/deck/reveal?sheet=${encodeURIComponent(SHEET)}&n=${N}`); await loadCases(DECK[1]); } catch (e) { S.reveal = null; } }
      else await holdAtTouch();
      const next = got.sheet && got.sheet.examples.find((e) => e.n === N + 1);
      S.nextHref = next ? got.addressOf(next) : null;
    } else {
      const labPanel = $("cvPanelLab"); if (labPanel && S.on) labPanel.hidden = true;
    }
    // every step of the replay: the touch read again and the cone moved in the same step, as the chart's drawings are. The
    // panel's words follow, throttled
    const prev = lab.onReplay;
    lab.onReplay = (s) => {
      if (prev) prev(s);
      if (!box) return;
      const t = touchNow(), was = S.touch ? `${S.touch.state}|${S.touch.start}` : "", now = t ? `${t.state}|${t.start}` : "";
      // a new state (a touch, or back before it): the panel at once, and no cone of the old state on the chart meanwhile
      if (now !== was) { S.touch = t; S.sel = null; cone = null; coneKey = ""; draw(true); keepDeckForm(); paint(); return; }
      // a deck day before his answer: its form is never painted over while he reads the chart
      if (DECK && !S.deckAnswer) return;
      if (!S.on || !t || t.state !== "touch" || !S.sel) { if (S.on && !DECK) panelSoon(); return; }
      S.touch = t;
      recone(t, nowOf(t));
      draw(true);
      panelSoon();
    };
    paint();
    startLoop();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : this);
