#!/usr/bin/env node
// Blocker diagnosis for the killzone styles on the Binance cache (15 coins, 700 days, older 70 percent and newer 30 percent).
//   node scanner/research/research_styles.js --out scanner/.cache/research/out/tables.md   (default; paste the tables you want into docs/research/what-blocks-an-edge.md)
// It builds each style's population with NO gate and NO fee cap, attaches the path of the price after entry, and writes markdown tables:
// fee drag, how far price goes, stop width, entry timing, coin and month regime, and a screen of killzone scenario x Nexus features.
// The default rules of a style are the population filtered offline by its gate and the fee cap, so every cut uses the same trades.

const fs = require("fs");
const path = require("path");
const E = require("../engine.js");
const S = require("../setups.js");

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const DAYS = +opt("days", 700);
const OUT = opt("out", path.join(__dirname, "..", ".cache", "research", "out", "tables.md"));
const FEE = 0.0005;
const CACHE = path.join(__dirname, "..", ".cache");
const INTERVAL = { m5: "5m", m15: "15m", h1: "1h", h4: "4h", d: "1d" };
const MS = S.TF_MS, H24 = 24 * 3600000, H48 = 48 * 3600000;

function cacheFile(coin, tf, days) {
  const pre = `${coin}_${INTERVAL[tf]}_${days}_`;
  const f = fs.readdirSync(CACHE).filter((x) => x.startsWith(pre)).sort().pop();
  return path.join(CACHE, f);
}
function load(coin) {
  const htf = Math.max(DAYS + 60, 120), o = {};
  for (const k of Object.keys(INTERVAL)) o[k] = JSON.parse(fs.readFileSync(cacheFile(coin, k, k === "m5" || k === "m15" ? DAYS : htf), "utf8")).slice(0, -1);
  return o;
}

const ALL = S.STYLES_ALL;
const RRS = [1, 1.5, 2, 3];

// what price does after the entry, on the setup's own candles, stop checked first inside a candle (conservative)
function pathOf(c, s) {
  const bars = c.data[s.execTf], ms = MS[s.execTf], i = s.entryIdx, dir = s.dir, risk = Math.abs(s.entry - s.stop);
  const n24 = Math.round(H24 / ms), n48 = Math.round(H48 / ms);
  const first = {}; let stopAt = null, mfe24 = 0, mfe48 = 0;
  for (let k = i + 1; k <= Math.min(bars.length - 1, i + n48); k++) {
    const b = bars[k];
    if (dir === 1 ? b.low <= s.stop : b.high >= s.stop) { stopAt = k - i; break; }
    const fav = (dir === 1 ? b.high - s.entry : s.entry - b.low) / risk;
    if (fav > mfe48) mfe48 = fav;
    if (k - i <= n24 && fav > mfe24) mfe24 = fav;
    for (const r of RRS) if (first[r] === undefined && fav >= r) first[r] = k - i;
  }
  return { first, stopAt, mfe24, n24, n48 };
}
// fixed reward outcome for reward rr inside the 48 hour hold: 1 win, -1 loss, 0 unresolved
function fixedOutcome(p, rr) {
  const f = p.first[rr];
  if (f !== undefined) return 1;
  return p.stopAt !== null ? -1 : 0;
}

// entry on a pullback limit at 50 percent of the leg, same stop, new target of the same 1.5R
function pullbackTrade(c, s) {
  const bars = c.data[s.execTf], ms = MS[s.execTf], i = s.entryIdx, dir = s.dir;
  const limit = s.entry - dir * 0.5 * Math.abs(s.entry - s.legStart);
  const risk0 = Math.abs(s.entry - s.stop), risk = Math.abs(limit - s.stop);
  if (risk / limit < 0.0015 || (limit - s.stop) * dir <= 0) return null;
  const origTarget = s.entry + dir * 1.5 * risk0, target = limit + dir * 1.5 * risk;
  const end = Math.min(bars.length - 1, i + Math.round(H48 / ms));
  let k = i + 1;
  for (; k <= end; k++) {
    const b = bars[k];
    if (dir === 1 ? b.low <= limit : b.high >= limit) break;
    if (dir === 1 ? b.high >= origTarget : b.low <= origTarget) return { filled: false };
  }
  if (k > end) return { filled: false };
  if (dir === 1 ? bars[k].low <= s.stop : bars[k].high >= s.stop) return { filled: true, g: -1, risk: risk / limit };
  for (let j = k + 1; j <= end; j++) {
    const b = bars[j];
    if (dir === 1 ? b.low <= s.stop : b.high >= s.stop) return { filled: true, g: -1, risk: risk / limit };
    if (dir === 1 ? b.high >= target : b.low <= target) return { filled: true, g: 1.5, risk: risk / limit };
  }
  return { filled: true, g: null };
}

// raw: first confirmation of each killzone with no gate and no fee cap (for the screens). def: the real default run of the engine.
function build() {
  const pops = {}, defs = {};
  for (const st of ALL) { pops[st.id] = []; defs[st.id] = []; }
  for (const coin of E.WATCHLIST) {
    const c = S.prepare(load(coin), {});
    for (const st of ALL) {
      c.o.gateMode = "none"; c.o.maxFeeR = 0;
      const style = Object.assign({}, st, st.kind === "break" ? { gate: "none" } : {});
      for (const s of S.scan(c, [style]).setups) {
        if (s.outcome === "open") continue;
        s.coin = coin; s.path = pathOf(c, s); s.pb = pullbackTrade(c, s);
        pops[st.id].push(s);
      }
      c.o.gateMode = S.DEFAULTS.gateMode; c.o.maxFeeR = S.DEFAULTS.maxFeeR;
      for (const s of S.scan(c, [st]).setups) {
        if (s.outcome === "open") continue;
        s.coin = coin; s.path = pathOf(c, s); s.pb = pullbackTrade(c, s);
        defs[st.id].push(s);
      }
    }
    process.stderr.write(coin + " ");
  }
  return { pops, defs };
}

// ---------------------------------------------------------------- stats helpers
const netOf = (t, fee) => t.rGross - 2 * fee / t.riskPct;
function stats(list, fee = FEE) {
  const n = list.length;
  if (!n) return { n: 0, exp: 0, gross: 0, wr: 0, se: 0 };
  const xs = list.map((t) => netOf(t, fee)), m = xs.reduce((a, b) => a + b, 0) / n;
  const se = n > 1 ? Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1)) / Math.sqrt(n) : 0;
  return { n, exp: m, gross: list.reduce((a, t) => a + t.rGross, 0) / n, wr: list.filter((t) => t.rGross > 0).length / n, se };
}
const f2 = (x) => (x >= 0 ? "+" : "") + x.toFixed(2);
const pct = (x) => (100 * x).toFixed(0) + "%";
const table = (head, rows) => "| " + head.join(" | ") + " |\n|" + head.map(() => "---").join("|") + "|\n" + rows.map((r) => "| " + r.join(" | ") + " |").join("\n") + "\n";
const capOk = (t, fee = FEE) => 2 * fee / t.riskPct <= 0.15;

// ---------------------------------------------------------------- conditions for the screen, all known at entry
const CORE = {
  "London": (t) => t.sess === "London", "NY AM": (t) => t.sess === "NYAM", "NY PM": (t) => t.sess === "NYPM",
  "long": (t) => t.dir === 1, "short": (t) => t.dir === -1,
  "15m confirm": (t) => t.execTf === "m15",
};
const FEATURES = {};
for (const [name, key] of [["Daily swing", "dSw"], ["4H swing", "h4Sw"], ["1H swing", "h1Sw"], ["4H internal", "h4Int"], ["1H internal", "h1Int"], ["15m internal", "int15"], ["5m internal", "int5"], ["15m EMA", "ema15"], ["5m EMA", "ema5"], ["4H EMA", "ema4h"]]) {
  FEATURES[name + " with the trade"] = (t) => t.facts[key] === t.dir;
  FEATURES[name + " against the trade"] = (t) => t.facts[key] === -t.dir;
}
FEATURES["15m EMA at the killzone start with the trade"] = (t) => !!t.factsStart && t.factsStart.ema15 === t.dir;
FEATURES["15m EMA at the killzone start against the trade"] = (t) => !!t.factsStart && t.factsStart.ema15 === -t.dir;
FEATURES["Daily, 4H and 1H swing all with the trade"] = (t) => t.facts.dSw === t.dir && t.facts.h4Sw === t.dir && t.facts.h1Sw === t.dir;
FEATURES["Daily, 4H and 1H swing all against the trade"] = (t) => t.facts.dSw === -t.dir && t.facts.h4Sw === -t.dir && t.facts.h1Sw === -t.dir;
const SCEN = {};
for (const lab of ["swept low, back inside", "swept high, back inside", "broke low, holding", "broke high, holding", "both sides", "inside previous range"]) SCEN["killzone " + lab] = (t) => t.scenario === lab;

function main() {
  const { pops, defs } = build();
  process.stderr.write("\n");
  let cutT = Infinity, maxT = 0;
  for (const l of Object.values(pops)) for (const t of l) { cutT = Math.min(cutT, t.time); maxT = Math.max(maxT, t.time); }
  const cut = cutT + (maxT - cutT) * 0.7;
  const older = (l) => l.filter((t) => t.time < cut), newer = (l) => l.filter((t) => t.time >= cut);
  const md = [];
  const days = 700 * E.WATCHLIST.length;

  // ---- 0 summary of every style, default rules
  md.push("## 0. The styles at their default rules (15 coins, 700 days, fee 0.05% per side)\n");
  md.push(table(["Style", "Trades", "Per coin per day", "Win rate", "Gross R", "Net R", "Older 70% net", "Newer 30% net", "Older n / newer n"],
    ALL.map((st) => { const l = defs[st.id], a = stats(l), o = stats(older(l)), w = stats(newer(l)); return [st.name, a.n, (a.n / days).toFixed(2), pct(a.wr), f2(a.gross), f2(a.exp), f2(o.exp), f2(w.exp), `${o.n} / ${w.n}`]; })));

  // ---- 1 fee drag
  md.push("\n## 1. Fee drag\n");
  md.push("The stop is measured against the entry price. The round trip fee in R is `2 x fee / stop distance`. Rows are the default rules of each style; the fee cap (0.15R at 0.05%) is applied at the 0.05% level only for the base column, the other fee columns re-price the same trades.\n");
  const feeRows = ALL.map((st) => {
    const l = defs[st.id], avgRisk = l.reduce((a, t) => a + t.riskPct, 0) / l.length, g = stats(l).gross;
    const be = g > 0 ? (g / (2 * l.reduce((a, t) => a + 1 / t.riskPct, 0) / l.length)) : 0;
    return [st.name, (100 * avgRisk).toFixed(2) + "%", ...[0.0002, 0.0005, 0.001].map((fee) => (2 * fee * l.reduce((a, t) => a + 1 / t.riskPct, 0) / l.length).toFixed(2) + "R"), ...[0.0002, 0.0005, 0.001].map((fee) => f2(stats(l, fee).exp)), g > 0 ? (100 * be).toFixed(3) + "%" : "never (gross is not positive)"];
  });
  md.push(table(["Style", "Avg stop", "Fee cost 0.02%", "Fee cost 0.05%", "Fee cost 0.10%", "Net 0.02%", "Net 0.05%", "Net 0.10%", "Break-even fee per side"], feeRows));
  md.push("\nWithout the fee cap (all trades that pass the 0.15% minimum stop), fee drag of the whole population:\n");
  md.push(table(["Style", "Trades", "Avg stop", "Gross R", "Fee cost at 0.05%", "Net at 0.05%"], ALL.map((st) => { const l = pops[st.id], a = stats(l); return [st.name, a.n, (100 * l.reduce((x, t) => x + t.riskPct, 0) / l.length).toFixed(2) + "%", f2(a.gross), (2 * FEE * l.reduce((x, t) => x + 1 / t.riskPct, 0) / l.length).toFixed(2) + "R", f2(a.exp)]; })));

  // ---- 2 how far price goes
  md.push("\n## 2. How far price goes after the entry\n");
  md.push("For every default-rule trade: the best move in R inside the next 24 hours before the stop is touched (stop checked first inside a candle). The reach shares use the same 24 hours. The fixed reward grid uses the engine's 48 hour hold and only trades that resolved.\n");
  const reachRows = [], gridRows = [];
  for (const st of ALL) {
    const l = defs[st.id];
    const within = (t, rr) => t.path.first[rr] !== undefined && t.path.first[rr] <= t.path.n24;
    const med = l.map((t) => t.path.mfe24).sort((a, b) => a - b)[Math.floor(l.length / 2)];
    reachRows.push([st.name, l.length, med.toFixed(2) + "R", ...RRS.map((rr) => pct(l.filter((t) => within(t, rr)).length / l.length)), pct(l.filter((t) => t.path.stopAt !== null && t.path.stopAt <= t.path.n24).length / l.length)]);
    for (const rr of RRS) {
      const res = l.map((t) => ({ t, o: fixedOutcome(t.path, rr) })).filter((x) => x.o !== 0);
      const gross = res.reduce((a, x) => a + (x.o === 1 ? rr : -1), 0) / res.length;
      const net = res.reduce((a, x) => a + (x.o === 1 ? rr : -1) - 2 * FEE / x.t.riskPct, 0) / res.length;
      gridRows.push([st.name, rr + "R", res.length, pct(res.filter((x) => x.o === 1).length / res.length), f2(gross), f2(net)]);
    }
  }
  md.push(table(["Style", "Trades", "Median best move (24h)", "Reached 1R", "Reached 1.5R", "Reached 2R", "Reached 3R", "Stopped out within 24h"], reachRows));
  md.push("\nFixed reward to risk on the same entries and stops (the trader locked 1.5R as the minimum, this shows what the market gives):\n");
  md.push(table(["Style", "Fixed reward", "Resolved trades", "Win rate", "Gross R", "Net R"], gridRows));

  // ---- 3 stop width
  md.push("\n## 3. Stop width\n");
  md.push("Whole population with no fee cap and no gate, grouped by stop distance as a share of price. Net uses 0.05% per side.\n");
  const buckets = [[0.0015, 0.004], [0.004, 0.007], [0.007, 0.01], [0.01, 0.015], [0.015, 0.025], [0.025, 1]];
  const bl = (b) => `${(100 * b[0]).toFixed(2)}% to ${b[1] >= 1 ? "up" : (100 * b[1]).toFixed(2) + "%"}`;
  const bRows = [];
  for (const st of ALL) for (const b of buckets) {
    const l = pops[st.id].filter((t) => t.riskPct >= b[0] && t.riskPct < b[1]);
    if (l.length < 30) continue;
    const a = stats(l), o = stats(older(l)), w = stats(newer(l));
    bRows.push([st.name, bl(b), a.n, pct(a.wr), (2 * FEE / (l.reduce((x, t) => x + t.riskPct, 0) / l.length)).toFixed(2) + "R", f2(a.gross), f2(a.exp), `${f2(o.exp)} / ${f2(w.exp)}`]);
  }
  md.push(table(["Style", "Stop distance", "Trades", "Win rate", "Fee cost (R)", "Gross R", "Net R", "Older / newer net"], bRows));

  // ---- 4 entry timing
  md.push("\n## 4. Entry timing\n");
  md.push("Entering on a limit at 50% of the leg (the leg runs from where the move started to the confirmation close) with the same stop and a new 1.5R target. A trade is missed when price hits the old target or never comes back inside 48 hours. Default gates and fee cap of the base run.\n");
  const tRows = [];
  for (const st of ALL) {
    const l = defs[st.id].filter((t) => t.pb && t.pb.filled && t.pb.g !== null);
    const all = defs[st.id].filter((t) => t.pb);
    const gBase = l.reduce((a, t) => a + t.rGross, 0) / l.length, nBase = l.reduce((a, t) => a + netOf(t, FEE), 0) / l.length;
    const gPb = l.reduce((a, t) => a + t.pb.g, 0) / l.length, nPb = l.reduce((a, t) => a + t.pb.g - 2 * FEE / t.pb.risk, 0) / l.length;
    const perSigBase = all.reduce((a, t) => a + netOf(t, FEE), 0) / all.length;
    const perSigPb = l.reduce((a, t) => a + t.pb.g - 2 * FEE / t.pb.risk, 0) / all.length;
    tRows.push([st.name, all.length, pct(all.filter((t) => t.pb.filled).length / all.length), l.length, f2(gBase), f2(nBase), f2(gPb), f2(nPb), f2(perSigBase), f2(perSigPb), (100 * l.reduce((a, t) => a + t.pb.risk, 0) / l.length).toFixed(2) + "%"]);
  }
  md.push(table(["Style", "Trades", "Fill rate", "Filled and resolved", "Close entry gross (filled only)", "Close entry net (filled only)", "Pullback gross", "Pullback net", "Per signal net, close entry (all trades)", "Per signal net, pullback (missed = 0)", "Avg stop with pullback"], tRows));
  md.push("\nThe filled-only columns look bad for the close entry because price only comes back to the 50% level in trades that later fail. The fair comparison is the last two columns, which spread the result over every signal.\n");

  // ---- 5 regime
  md.push("\n## 5. Coins and months\n");
  const coins = E.WATCHLIST;
  const cRows = coins.map((coin) => [coin, ...ALL.map((st) => { const l = defs[st.id].filter((t) => t.coin === coin), o = stats(older(l)), w = stats(newer(l)); return `${f2(stats(l).exp)} (${f2(o.exp)} / ${f2(w.exp)}) n=${l.length}`; })]);
  md.push("Net R per coin at the default rules, all / older 70% / newer 30%.\n");
  md.push(table(["Coin", ...ALL.map((s) => s.name)], cRows));
  const both = ALL.map((st) => coins.filter((coin) => { const l = defs[st.id].filter((t) => t.coin === coin); return l.length >= 30 && stats(older(l)).exp > 0 && stats(newer(l)).exp > 0; }));
  md.push(`\nCoins net positive in both halves (at least 30 trades): ${ALL.map((st, k) => `${st.name}: ${both[k].length ? both[k].join(", ") : "none"}`).join("; ")}. With 15 coins and two halves, about 4 of 15 coins would be positive in both halves by luck alone if there were no edge.\n`);
  const monthOf = (t) => new Date(t.time).toISOString().slice(0, 7);
  const mRows = ALL.map((st) => {
    const m = {};
    for (const t of defs[st.id]) { const k = monthOf(t); (m[k] = m[k] || []).push(t); }
    const ks = Object.keys(m).sort(), sums = ks.map((k) => stats(m[k]).exp * m[k].length);
    const pos = sums.filter((x) => x > 0).length;
    const half = Math.floor(ks.length * 0.7), po = sums.slice(0, half).filter((x) => x > 0).length, pn = sums.slice(half).filter((x) => x > 0).length;
    return [st.name, ks.length, `${pos} of ${ks.length}`, `${po} of ${half}`, `${pn} of ${ks.length - half}`, f2(Math.max(...sums)) + "R", f2(Math.min(...sums)) + "R"];
  });
  md.push(table(["Style", "Months", "Months with net R above 0", "Older months positive", "Newer months positive", "Best month (sum R)", "Worst month (sum R)"], mRows));

  // ---- 6 Nexus features screen
  md.push("\n## 6. Killzone scenario x Nexus features\n");
  md.push("Every trade is the first confirmation of each killzone with no gate, and only trades whose stop is wide enough for the 0.15R fee cap at 0.05%. The real engine can still take a later confirmation in the same killzone when the first one is gated out, so its trade counts are higher. The columns say how the trades did when the Nexus feature was with or against the trade at the entry candle. A condition counts as **holding** when net R is above 0 in both the older 70% and the newer 30% with at least 100 trades in each half.\n");
  let tests = 0, holds = 0;
  const holdRows = [];
  for (const st of ALL) {
    const pop = pops[st.id].filter((t) => capOk(t));
    md.push(`\n### ${st.name}\n`);
    const rows = [];
    for (const [name, fn] of Object.entries(FEATURES)) {
      const l = pop.filter(fn); if (l.length < 60) continue;
      const a = stats(l), o = stats(older(l)), w = stats(newer(l));
      const holdsIt = o.exp > 0 && w.exp > 0 && o.n >= 100 && w.n >= 100;
      tests++; if (holdsIt) { holds++; holdRows.push([st.name, name, a.n, f2(a.exp), f2(o.exp), f2(w.exp)]); }
      rows.push([name, a.n, pct(a.wr), f2(a.gross), f2(a.exp), `${f2(o.exp)} (${o.n})`, `${f2(w.exp)} (${w.n})`, holdsIt ? "**holds**" : ""]);
    }
    md.push(table(["Nexus feature", "Trades", "Win rate", "Gross R", "Net R", "Older net (n)", "Newer net (n)", ""], rows));
    const sr = [];
    for (const [name, fn] of Object.entries({ ...CORE, ...SCEN })) {
      const l = pop.filter(fn); if (l.length < 60) continue;
      const a = stats(l), o = stats(older(l)), w = stats(newer(l));
      const holdsIt = o.exp > 0 && w.exp > 0 && o.n >= 100 && w.n >= 100;
      tests++; if (holdsIt) { holds++; holdRows.push([st.name, name, a.n, f2(a.exp), f2(o.exp), f2(w.exp)]); }
      sr.push([name, a.n, pct(a.wr), f2(a.gross), f2(a.exp), `${f2(o.exp)} (${o.n})`, `${f2(w.exp)} (${w.n})`, holdsIt ? "**holds**" : ""]);
    }
    md.push("\nKillzone, direction and scenario alone:\n");
    md.push(table(["Condition", "Trades", "Win rate", "Gross R", "Net R", "Older net (n)", "Newer net (n)", ""], sr));
    // pairs: a killzone scenario or killzone with one Nexus feature, few and explainable
    const pairFeatures = ["Daily, 4H and 1H swing all with the trade", "Daily, 4H and 1H swing all against the trade", "1H internal with the trade", "15m internal with the trade", "15m EMA with the trade", "15m EMA at the killzone start with the trade", "4H EMA with the trade", "4H swing against the trade"];
    const pr = [];
    for (const [sn, sf] of Object.entries({ "London": CORE["London"], "NY AM": CORE["NY AM"], "NY PM": CORE["NY PM"], ...SCEN })) for (const pn of pairFeatures) {
      const l = pop.filter((t) => sf(t) && FEATURES[pn](t)); if (l.length < 100) continue;
      const a = stats(l), o = stats(older(l)), w = stats(newer(l));
      const holdsIt = o.exp > 0 && w.exp > 0 && o.n >= 100 && w.n >= 100;
      tests++; if (holdsIt) { holds++; holdRows.push([st.name, `${sn} and ${pn}`, a.n, f2(a.exp), f2(o.exp), f2(w.exp)]); pr.push([`${sn} and ${pn}`, a.n, pct(a.wr), f2(a.gross), f2(a.exp), `${f2(o.exp)} (${o.n})`, `${f2(w.exp)} (${w.n})`, "**holds**"]); }
    }
    md.push("\nPairs of a killzone or scenario with one Nexus feature (only pairs that hold in both halves are listed):\n");
    md.push(pr.length ? table(["Condition", "Trades", "Win rate", "Gross R", "Net R", "Older net (n)", "Newer net (n)", ""], pr) : "None held.\n");
  }
  md.push("\n### Everything that held in both halves\n");
  md.push(holdRows.length ? table(["Style", "Condition", "Trades", "Net R", "Older net", "Newer net"], holdRows) : "Nothing held.\n");
  md.push(`\n${tests} conditions were tested across the styles and ${holds} held in both halves. Many of the conditions are the same trades seen through different filters, so they are not independent tests. With an average result near -0.08R, passing both halves is rare, so ${holds} of ${tests} is what a no-edge world also gives. A condition that passes still has to be confirmed on new data, for example the journal.\n`);
  fs.writeFileSync(OUT, md.join("\n"));
  console.log("wrote", OUT, "tests", tests, "holds", holds);
}
main();
