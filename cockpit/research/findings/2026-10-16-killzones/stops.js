// Where the London stop belongs (D136; the trader, 2026-10-16: "Maybe the 97 trades, maybe many of them were correct, but the stop
// loss had to be changed somehow ... I need to understand what went wrong with the trades at loss. We need to refine more the
// trades of London"). The diagnosis on the Found list's year (2025-10-16 to 2026-10-16, scratchpad london_losers.js): 32 of the 46
// London losers reached the original target within 12 hours of the fill after the stop was taken, 9 of 46 by a wick that closed
// back. That year chose the question; the answer is judged on the years before it, which the diagnosis never read: 2022-07-01 to
// 2025-10-16, 15 coins, the trader's London setup as the Found list's finder runs it (engine/killzone-setups.js london, the 0.5
// entry and its rules), with only the stop changed, the target at 1.5R of each stop's own risk.
//
// The stop rules:
//   S0  just past the sweep's extreme, or past the previous day's level where the trader's PD level stop stands (today's rule)
//   S1  past the sweep's extreme by half the 1H ATR(14)
//   S2  past the last 1H swing point beyond the sweep's extreme (none: no trade)
//   S3  only where the trader's PD level stop stands (past the untaken previous day's high or low)
// Windows: w0 2022-07 to 2023-07, w1 to 2024-07, w2 to 2025-07, w3 2025-07 to 2025-10 (short, reported, not counted below).
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  T1  A stop rule improves on S0 when its expectancy beats S0's by at least +0.10R pooled and in at least 2 of the 3 full yearly
//      windows (w0 to w2), with at least 100 filled trades; robust when it also beats it in both coin groups.
//  T2  A rule is worth the Found list (still a hypothesis until a forward test) only when its expectancy is above 0 pooled and in
//      at least 2 of the 3 full windows.
//  T3  Nothing else becomes a rule. Comparisons: 3 (T1) plus 4 (T2) = 7.
const path = require("path"), fs = require("fs");
const root = process.argv[2] || path.join(__dirname, "..", "..", "..", "..");
const H = require(path.join(root, "cockpit/research/lib/harness.js"));
const K = require(path.join(root, "cockpit/engine/killzone-setups.js"));
const T = require(path.join(root, "cockpit/tools/find-setups.js"));
const { DatabaseSync } = require("node:sqlite");
const DRY = process.env.KZ_DRY || null;
if (!DRY) H.register("london-stop", __filename, { source: "kraken", period: "2022-07-01..2025-10-16" });

const DAY = 864e5, FROM = Date.UTC(2022, 6, 1), TO = Date.UTC(2025, 9, 16), RULES = { S0: "sweep", S1: "atr", S2: "h1swing", S3: "pd" };
const win = (t) => Math.min(3, Math.floor((t - FROM) / (365.25 * DAY)));
const C = H.cells(), keys = (r, t, coin) => [`${r}|${win(t)}|${H.groupOf(coin)}`, `${r}|${win(t)}|*`, `${r}|all|${H.groupOf(coin)}`, `${r}|all|*`];
const db = new DatabaseSync(T.HISTORY, { readOnly: true });
for (const coin of DRY ? [DRY] : H.COINS) {
  // a year at a time (the candles of 3 years at once are more than needed in memory)
  for (let a = FROM; a < TO; a += 365 * DAY) {
    const z = Math.min(TO, a + 365 * DAY), c = T.candlesOf(db, coin, a, z);
    if (c.b5.length < 500) continue;
    const ctx = K.context(c.b5, c.b1h, c.htf, c.minutes), boxes = K.sessionBoxes(c.b5), days = K.dayLevels(c.b5);
    for (const kz of boxes) {
      if (kz.key !== "London" || kz.start < a || kz.start >= z) continue;
      const levels = K.kzLevels(kz, boxes, days, c.b5).filter((lv) => lv.key === "Asia" && lv.today);
      for (const ev of K.touches(kz, levels, c.b5)) {
        for (const [name, rule] of Object.entries(RULES)) {
          const f = K.london(ev, ctx, days, { stopRule: rule });
          if (!f || !/CHoCH 0\.5/.test(f.setup) || !f.outcome.filled || !f.outcome.exit) continue;
          C.add(keys(name, kz.start, coin), (s) => { s.n = (s.n || 0) + 1; s.R = (s.R || 0) + f.outcome.R; s.w = (s.w || 0) + (f.outcome.exit === "target" ? 1 : 0); s.risk = (s.risk || 0) + Math.abs(f.entry - f.stop) / f.entry; });
        }
      }
    }
  }
  process.stderr.write(coin + " ");
}
db.close();
process.stderr.write("\n");
const S = C.S, e = (r, w = "all", g = "*") => { const s = S[`${r}|${w}|${g}`]; return s && s.n ? s.R / s.n : null; }, n = (r, w = "all", g = "*") => (S[`${r}|${w}|${g}`] || {}).n || 0;
const f2 = (x) => (x == null ? "  -  " : x.toFixed(3)), out = [], judged = [];
for (const r of Object.keys(RULES)) {
  const s = S[`${r}|all|*`] || {}, ws = [0, 1, 2, 3].map((w) => e(r, w));
  const t2 = e(r) > 0 && [0, 1, 2].filter((w) => e(r, w) != null && e(r, w) > 0).length >= 2;
  let t1 = "";
  if (r !== "S0") {
    const better = (w, g = "*") => e(r, w, g) != null && e("S0", w, g) != null && e(r, w, g) - e("S0", w, g) >= 0.1;
    const imp = n(r) >= 100 && better("all") && [0, 1, 2].filter((w) => better(w)).length >= 2;
    t1 = imp ? `IMPROVES on S0${better("all", "A") && better("all", "B") ? ", robust" : ""}` : "no better than S0";
  }
  judged.push({ rule: r, trades: s.n || 0, win: s.n ? s.w / s.n : null, R: e(r), windows: ws, A: e(r, "all", "A"), B: e(r, "all", "B"), meanRisk: s.n ? s.risk / s.n : null, T1: t1, T2: t2 ? "above 0" : "not above 0" });
  out.push(`${r} ${RULES[r].padEnd(8)} n ${String(s.n || 0).padStart(5)}  win ${s.n ? Math.round((100 * s.w) / s.n) : "-"}%  R ${f2(e(r))} | ${ws.map(f2).join(" ")} | A ${f2(e(r, "all", "A"))} B ${f2(e(r, "all", "B"))} | risk ${s.n ? ((100 * s.risk) / s.n).toFixed(2) : "-"}%  ${t1} ${t2 ? "| T2 above 0" : "| T2 not above 0"}`);
}
const text = out.join("\n");
if (DRY) { console.log(text); process.exit(0); }
fs.writeFileSync(path.join(__dirname, "stops.output.txt"), text + "\n");
fs.writeFileSync(path.join(__dirname, "stops.json"), JSON.stringify({ judged, cells: S }));
H.record("london-stop", { judged: judged.map((x) => `${x.rule}: ${x.T1 || "the base"}, ${x.T2}, R ${x.R == null ? "-" : x.R.toFixed(3)} on ${x.trades}`) });
console.log(text);
