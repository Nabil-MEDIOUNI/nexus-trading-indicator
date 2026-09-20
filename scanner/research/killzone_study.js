#!/usr/bin/env node
// Killzone comparison study. For every coin, day and tradable killzone (London vs Asia, NY AM vs London, NY PM vs NY AM)
// it tags the context known at the killzone start and measures what the killzone then did against the previous one.
//   node scanner/research/killzone_study.js            prints markdown, writes docs/research/killzone-behavior.md
//   node scanner/research/killzone_study.js --days 700 --coins BTC,ETH
// Uses the Binance cache in .cache/ (run backtest2.js once to fill it).

const fs = require("fs");
const path = require("path");
const E = require("../engine.js");
const S = require("../setups.js");
const K = require("../killzones.js");

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const DAYS = +opt("days", 700);
const COINS = opt("coins", E.WATCHLIST.join(",")).split(",");
const CACHE = path.join(__dirname, "..", ".cache");
const today = new Date().toISOString().slice(0, 10);
const INTERVAL = { m5: "5m", m15: "15m", h1: "1h", h4: "4h", d: "1d" };
const M15 = 15 * 60000;

function load(coin) {
  const htf = Math.max(DAYS + 60, 120), o = {};
  for (const k of Object.keys(INTERVAL)) {
    const days = k === "m5" || k === "m15" ? DAYS : htf;
    o[k] = JSON.parse(fs.readFileSync(path.join(CACHE, `${coin}_${INTERVAL[k]}_${days}_${today}.json`), "utf8")).slice(0, -1);
  }
  return o;
}

const word = (v, up, mid, down) => (v > 0 ? up : v < 0 ? down : mid);

// what one killzone did on one side of the previous killzone's range
function sideOutcome(bars, level, dir, otherLevel) {
  // dir -1 = the previous LOW was taken out (sweep low, price wants to go up). dir 1 = previous HIGH taken out.
  let first = -1;
  for (let i = 0; i < bars.length; i++) if (dir === -1 ? bars[i].low < level : bars[i].high > level) { first = i; break; }
  if (first < 0) return null;
  const last = bars[bars.length - 1].close;
  const backInside = dir === -1 ? last > level : last < level;
  let reachesOther = false;
  for (let i = first; i < bars.length; i++) if (dir === -1 ? bars[i].high >= otherLevel : bars[i].low <= otherLevel) { reachesOther = true; break; }
  let extreme = dir === -1 ? Infinity : -Infinity;
  for (let i = first; i < bars.length; i++) extreme = dir === -1 ? Math.min(extreme, bars[i].low) : Math.max(extreme, bars[i].high);
  const extends_ = dir === -1 ? extreme < bars[first].low : extreme > bars[first].high;
  const finalDir = last > bars[0].open ? 1 : -1;
  return { backInside, reachesOther, extends: extends_, finalDir };
}

function collect() {
  const recs = [];
  for (const coin of COINS) {
    const data = load(coin);
    const c = S.prepare(data, {});
    for (let gi = 0; gi < c.groups.length; gi++) {
      const g = c.groups[gi];
      if (!K.TRADABLE.has(g.sess) || g.prevIdx < 0) continue;
      const P = c.groups[g.prevIdx];
      const t0 = g.bars[0].time;
      const id = S.lastClosedIdx(data.d, S.TF_MS.d, t0), i4 = S.lastClosedIdx(data.h4, S.TF_MS.h4, t0), i1 = S.lastClosedIdx(data.h1, S.TF_MS.h1, t0), i15 = S.lastClosedIdx(data.m15, S.TF_MS.m15, t0);
      if (id < 30 || i4 < 30 || i1 < 30 || i15 < 30) continue;
      let ph = -Infinity, pl = Infinity;
      for (const b of P.bars) { ph = Math.max(ph, b.high); pl = Math.min(pl, b.low); }
      const pOpen = P.bars[0].open, pClose = P.bars[P.bars.length - 1].close, range = ph - pl;
      if (!(range > 0)) continue;
      const loc = (pClose - pl) / range;
      const dSw = c.sw.d[id].bias, h4Sw = c.sw.h4[i4].bias, h1Sw = c.sw.h1[i1].bias;
      const align = dSw === 1 && h4Sw === 1 && h1Sw === 1 ? "all up" : dSw === -1 && h4Sw === -1 && h1Sw === -1 ? "all down" : "mixed";
      const h4Int = c.st.h4[i4].state, h1Int = c.st.h1[i1].state;
      const intAlign = h4Int === 1 && h1Int === 1 ? "both up" : h4Int === -1 && h1Int === -1 ? "both down" : "mixed";
      const end = g.bars[g.bars.length - 1].time + M15;
      const gi2 = gi;
      const scen = K.scenarioAt(c.groups, gi2, end, M15);
      if (!scen || scen.label === "just opened") continue;
      recs.push({
        coin, sess: g.sess, day: g.day, time: t0,
        align, intAlign, ema15: word(c.ema.m15[i15].state, "up", "flat", "down"), ema4h: word(c.ema.h4[i4].state, "up", "flat", "down"),
        prevLoc: loc < 1 / 3 ? "bottom third" : loc > 2 / 3 ? "top third" : "middle third", prevDir: pClose > pOpen ? "up" : "down",
        scenario: scen.label, kdir: g.bars[g.bars.length - 1].close > g.bars[0].open ? "up" : "down",
        lowSide: sideOutcome(g.bars, pl, -1, ph), highSide: sideOutcome(g.bars, ph, 1, pl),
      });
    }
  }
  return recs;
}

const pct = (a, b) => (b ? (100 * a / b).toFixed(0) + "%" : "-");
const cell = (a, b) => (b ? `${pct(a, b)} (${b})${b < 100 ? "*" : ""}` : "-");

function table(title, rows, groupKey, groupValues, columns) {
  let md = `\n### ${title}\n\n| ${groupKey.label} | Killzones | ${columns.map((c) => c.label).join(" | ")} |\n|---|---|${columns.map(() => "---").join("|")}|\n`;
  for (const gv of groupValues) {
    const sub = rows.filter((r) => groupKey.get(r) === gv);
    md += `| ${gv} | ${sub.length}${sub.length < 100 ? "*" : ""} | ${columns.map((c) => c.calc(sub)).join(" | ")} |\n`;
  }
  return md;
}

const SCEN = [["inside previous range", "Stayed inside"], ["swept high, back inside", "Swept high, back inside"], ["swept low, back inside", "Swept low, back inside"], ["broke high, holding", "Broke high, held"], ["broke low, holding", "Broke low, held"], ["both sides", "Both sides"]];
const scenCols = SCEN.map(([k, l]) => ({ label: l, calc: (s) => cell(s.filter((r) => r.scenario === k).length, s.length) }));
const dirCols = [{ label: "Closed up", calc: (s) => cell(s.filter((r) => r.kdir === "up").length, s.length) }];
// after the previous LOW was pierced (long side story)
const lowCols = [
  { label: "Low pierced", calc: (s) => cell(s.filter((r) => r.lowSide).length, s.length) },
  { label: "then closed back above it", calc: (s) => { const x = s.filter((r) => r.lowSide); return cell(x.filter((r) => r.lowSide.backInside).length, x.length); } },
  { label: "then reached the previous high", calc: (s) => { const x = s.filter((r) => r.lowSide); return cell(x.filter((r) => r.lowSide.reachesOther).length, x.length); } },
  { label: "went lower than the first piercing candle", calc: (s) => { const x = s.filter((r) => r.lowSide); return cell(x.filter((r) => r.lowSide.extends).length, x.length); } },
];
const highCols = [
  { label: "High pierced", calc: (s) => cell(s.filter((r) => r.highSide).length, s.length) },
  { label: "then closed back below it", calc: (s) => { const x = s.filter((r) => r.highSide); return cell(x.filter((r) => r.highSide.backInside).length, x.length); } },
  { label: "then reached the previous low", calc: (s) => { const x = s.filter((r) => r.highSide); return cell(x.filter((r) => r.highSide.reachesOther).length, x.length); } },
  { label: "went higher than the first piercing candle", calc: (s) => { const x = s.filter((r) => r.highSide); return cell(x.filter((r) => r.highSide.extends).length, x.length); } },
];

function report(recs) {
  const sessions = [["London", "London (versus Asia)"], ["NYAM", "NY AM (versus London)"], ["NYPM", "NY PM (versus NY AM)"]];
  const bySess = { get: (r) => r.sess, label: "Killzone" };
  let md = `# Killzone behavior\n\nGenerated by \`scanner/research/killzone_study.js\` on ${new Date().toISOString().slice(0, 10)}. Binance candles, ${COINS.length} coins (${COINS.join(", ")}), ${DAYS} days, ${recs.length} killzones. Times are New York killzones (London 02:00 to 05:00, NY AM 09:30 to 11:00, NY PM 13:30 to 16:00 New York, which is 08:00 to 11:00, 15:30 to 17:00 and 19:30 to 22:00 Berlin in summer). NY Lunch is ignored.\n\nEverything used as context (structure, EMA, previous killzone) is known at the killzone start. The outcome is measured inside the killzone. A star means fewer than 100 samples, do not trust the cell.\n`;
  md += "\n@@SUMMARY@@\n";
  md += "\n## 1. What each killzone did against the one before it\n";
  md += table("Overall", recs, bySess, sessions.map((s) => s[0]), scenCols.concat(dirCols));
  md += table("When the previous low was pierced (the long side story)", recs, bySess, sessions.map((s) => s[0]), lowCols);
  md += table("When the previous high was pierced (the short side story)", recs, bySess, sessions.map((s) => s[0]), highCols);
  md += "\n## 2. By higher timeframe swing alignment at the start (Daily, 4H and 1H swing bias)\n";
  for (const [k, l] of sessions) {
    const sub = recs.filter((r) => r.sess === k);
    const A = { get: (r) => r.align, label: "Daily+4H+1H swing" };
    md += table(l + ": what it did", sub, A, ["all up", "mixed", "all down"], scenCols.concat(dirCols));
    md += table(l + ": after the previous low was pierced", sub, A, ["all up", "mixed", "all down"], lowCols);
    md += table(l + ": after the previous high was pierced", sub, A, ["all up", "mixed", "all down"], highCols);
  }
  md += "\n## 3. By 15m EMA state at the start\n";
  for (const [k, l] of sessions) {
    const sub = recs.filter((r) => r.sess === k), A = { get: (r) => r.ema15, label: "15m EMA" };
    md += table(l + ": what it did", sub, A, ["up", "flat", "down"], scenCols.concat(dirCols));
    md += table(l + ": after the previous low was pierced", sub, A, ["up", "flat", "down"], lowCols);
    md += table(l + ": after the previous high was pierced", sub, A, ["up", "flat", "down"], highCols);
  }
  md += "\n## 4. By 4H and 1H internal structure at the start\n";
  for (const [k, l] of sessions) {
    const sub = recs.filter((r) => r.sess === k), A = { get: (r) => r.intAlign, label: "4H and 1H internal" };
    md += table(l + ": what it did", sub, A, ["both up", "mixed", "both down"], scenCols.concat(dirCols));
    md += table(l + ": after the previous low was pierced", sub, A, ["both up", "mixed", "both down"], lowCols);
    md += table(l + ": after the previous high was pierced", sub, A, ["both up", "mixed", "both down"], highCols);
  }
  md += "\n## 5. By where the previous killzone closed inside its own range\n";
  const L = { get: (r) => r.prevLoc, label: "Previous close" };
  md += table("All killzones", recs, L, ["bottom third", "middle third", "top third"], scenCols.concat(dirCols));
  md += table("After the previous low was pierced", recs, L, ["bottom third", "middle third", "top third"], lowCols);
  md += table("After the previous high was pierced", recs, L, ["bottom third", "middle third", "top third"], highCols);
  return md;
}

if (require.main === module) {
  const recs = collect();
  const out = path.join(__dirname, "..", "..", "docs", "research", "killzone-behavior.md");
  let summary = "\n(write the plain English summary here)\n";
  if (fs.existsSync(out)) { const m = fs.readFileSync(out, "utf8").match(/<!-- summary:start -->([\s\S]*?)<!-- summary:end -->/); if (m) summary = m[1]; }
  fs.writeFileSync(out, report(recs).replace("@@SUMMARY@@", "<!-- summary:start -->" + summary + "<!-- summary:end -->"));
  console.log("records", recs.length, "written to", out);
}
module.exports = { collect, report };
