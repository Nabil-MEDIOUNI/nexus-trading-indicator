// What the phases of the session edge program share (D137): the rows of the labelling run, the windows, the coin groups, the
// versioned output folders (never overwritten: a new run of changed rules writes the next version), CSV, the measures.
"use strict";
const fs = require("fs"), path = require("path");
const H = require("../lib/harness.js");
const L = require("./label.js");

const YEAR = 365.25 * 864e5;
const CHECK_FROM = Date.UTC(2025, 9, 17); // the check year, read only in phase 5
// the window of a killzone: 0, 1, 2 the training years, "check" the last
const windowOf = (t) => (t >= CHECK_FROM ? "check" : Math.min(2, Math.floor((t - L.FROM) / YEAR)));
const WEEKEND = new Set([0, 6]);

// every row of the labelling run, coin by coin; keep(row) chooses, strip drops the trades when a phase does not read them
function rows({ keep = () => true, trades = true, dir = L.OUT } = {}) {
  const out = [];
  for (const f of fs.readdirSync(dir).filter((x) => /^rows-.*\.jsonl$/.test(x)).sort()) {
    for (const line of fs.readFileSync(path.join(dir, f), "utf8").split("\n")) {
      if (!line) continue;
      const r = JSON.parse(line);
      r.w = windowOf(r.start); r.group = H.groupOf(r.coin); r.weekend = WEEKEND.has(r.weekday);
      if (!trades) delete r.trades;
      if (keep(r)) out.push(r);
    }
  }
  return out;
}
const days = (dir = L.OUT) => fs.readdirSync(dir).filter((x) => /^days-.*\.jsonl$/.test(x)).flatMap((f) => fs.readFileSync(path.join(dir, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)));

// the output folder of a phase: <phase>/v<N>, the next free one when the last one holds a different rules fingerprint
function outDir(phaseDir, hash) {
  for (let v = 1; ; v++) {
    const d = path.join(phaseDir, `v${v}`), stamp = path.join(d, "rules.sha256");
    if (!fs.existsSync(d)) { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(stamp, hash + "\n"); return d; }
    if (fs.existsSync(stamp) && fs.readFileSync(stamp, "utf8").trim() === hash) return d; // the same rules: the same version
  }
}

const cell = (v) => (v == null ? "" : typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(3)) : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
function csv(file, list, cols) {
  cols = cols || [...new Set(list.flatMap((x) => Object.keys(x)))];
  fs.writeFileSync(file, [cols.join(",")].concat(list.map((x) => cols.map((c) => cell(x[c])).join(","))).join("\n") + "\n");
}
const pct = (a, n) => (n ? (100 * a) / n : null);

// the measures of a list of trade results (R per trade, in time order): count, win rate, average R, the longest losing run
function measure(list) {
  const done = list.filter((x) => x != null);
  let run = 0, worst = 0, won = 0, sum = 0;
  for (const R of done) { sum += R; if (R > 0) { won++; run = 0; } else worst = Math.max(worst, ++run); }
  return { n: done.length, win: done.length ? won / done.length : null, avgR: done.length ? sum / done.length : null, sumR: sum, maxLosing: worst };
}

// one trade per coin and setup at a time: the trades in fill order, a trade skipped while the one before it is open
function oneAtATime(trades) {
  const by = {}, out = [];
  for (const t of trades.slice().sort((a, z) => a.filledAt - z.filledAt)) {
    const last = by[t.coin];
    if (last != null && t.filledAt < last) continue;
    out.push(t);
    by[t.coin] = t.exitAt == null ? t.filledAt + 10 * 864e5 : t.exitAt; // not ended in the ten days the run holds: the coin waits those
  }
  return out;
}

module.exports = { rows, days, outDir, csv, pct, measure, oneAtATime, windowOf, CHECK_FROM, YEAR, WEEKEND };

// ---- the trades of a scenario (phases 2 to 5)
// a scenario of phase 1 (strong.json): its rows on the windows asked
const inScenario = (s) => (r) => r.pair === s.pair && r.before === s.before && r.first === s.first;
// the trades of rows for one kind ("rev", "cont") and one entry and target ("E1|R1.5"), one per coin at a time
function tradesOf(list, kind, key) {
  const out = [];
  for (const r of list) {
    const t = r.trades && r.trades[kind], x = t && t.res[key];
    if (!x) continue;
    out.push({ coin: r.coin, group: r.group, w: r.w, weekend: r.weekend, start: r.start, kz: r.kz, pair: r.pair, side: t.side, R: x[0], filledAt: x[1], exitAt: x[2], entry: x[3], stop: x[4], target: x[5], row: r });
  }
  return oneAtATime(out);
}
// expectancy pooled and per training window
function byWindow(trades, windows = [0, 1, 2]) {
  const all = measure(trades.map((t) => t.R)), w = windows.map((k) => measure(trades.filter((t) => t.w === k).map((t) => t.R)));
  return { all, w };
}
module.exports.inScenario = inScenario;
module.exports.tradesOf = tradesOf;
module.exports.byWindow = byWindow;

// a filter layer (phases 2 and 3): each filter of `filters` ({ name, test(row, side) }) on each scenario, against the scenario's
// own E1 1.5R trades; kept by the rule given (min trades, min rise, windows)
function layer(train, strong, filters, rule) {
  const out = [];
  for (const s of strong) {
    const rows = train.filter(inScenario(s)), base = byWindow(tradesOf(rows, "rev", "E1|R1.5"));
    for (const f of filters) {
      const t = byWindow(tradesOf(rows.filter((r) => f.test(r, s.trade)), "rev", "E1|R1.5"));
      const rise = t.all.avgR != null && base.all.avgR != null ? t.all.avgR - base.all.avgR : null;
      const wins = t.w.filter((m, k) => m.avgR != null && base.w[k].avgR != null && m.avgR - base.w[k].avgR >= rule.rise).length;
      const kept = t.all.n >= rule.n && rise >= rule.rise && wins >= rule.windows;
      out.push({ scenario: `${s.pair} before ${s.before}, ${s.first === 1 ? "high" : "low"} first`, filter: f.name, baseN: base.all.n, baseR: base.all.avgR, n: t.all.n, win: t.all.win, avgR: t.all.avgR, rise, w0R: t.w[0].avgR, w1R: t.w[1].avgR, w2R: t.w[2].avgR, windowsUp: wins, kept, lowConfidence: t.all.n < 30 });
    }
  }
  return out;
}
module.exports.layer = layer;
