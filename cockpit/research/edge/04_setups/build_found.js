// Stage 5 of the edge program (D142): the accepted edges as setups, every trade of each into the Found list, one file per setup.
//   node cockpit/research/edge/04_setups/build_found.js            -> every accepted edge of ranked_edges.json
//   node cockpit/research/edge/04_setups/build_found.js --post URL -> and posted to the running server (source "edge")
// A setup is an accepted result: a track's hypothesis and its target. The trades are the runner's, rerun by name (no baseline),
// with the facts the trader reads: the window, the trigger, the stop, the target, the study's numbers.
"use strict";
const fs = require("fs"), path = require("path");
const R = require("../lib/runner.js");
const L = require("../lib/edge-lib.js");
const Fe = require("../../../engine/features.js");
const judged = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "03_judge", "ranked_edges.json"), "utf8"));
const TRACKS = { B_ict: "B", C_smc: "C", D_indicators: "D", E_time: "E", F_multitf: "F" };
const WIN = L.WINDOW, KZ = { 1: "Asia", 2: "London", 3: "Out1", 4: "NYAM", 5: "Out2", 6: "NYPM", 7: "Out3" };
const said = (p) => +(+p).toPrecision(8);
const post = process.argv.includes("--post") ? process.argv[process.argv.indexOf("--post") + 1] : null;
const limit = +(process.env.EDGE_TOP || 12);
const accepted = judged.filter((j) => j.accepted && TRACKS[j.track]).slice(0, limit);
const found = [], files = [];
accepted.forEach((j, k) => {
  const { H } = require(path.join(__dirname, "..", "02_agents", j.track, "track.js"));
  const m = /^(.*) target (.*)$/.exec(j.name), hyp = H.find((h) => h.name === m[1]);
  if (!hyp) { console.error("no hypothesis for", j.name); return; }
  const tg = hyp.targets.find((t) => (typeof t === "function" ? t.label || "level" : String(t)) === m[2]);
  const res = R.run(__dirname, { ...hyp, targets: [tg] }, { baseline: false, collect: true })[m[2]];
  // the setup's name in plain words: the window and the idea, the target as the trader says it (2R, not R2)
  const tgSaid = /^R[\d.]+$/.test(m[2]) ? m[2].slice(1) + "R" : m[2];
  const PLAIN = { "B7c Judas swing over the London high in New York AM": "NY AM: Judas swing over the London high, sell", "B7d Judas swing under the London low in New York AM": "NY AM: Judas swing under the London low, buy", "B7a Judas swing over the Asia high in London": "London: Judas swing over the Asia high, sell", "B7b Judas swing under the Asia low in London": "London: Judas swing under the Asia low, buy" };
  const setup = `${PLAIN[hyp.name] || `${TRACKS[j.track]}: ${hyp.name}`}, target ${tgSaid}`.slice(0, 118);
  for (const t of res.trades) {
    const orderAt = t.time + Fe.TF_MS[t.tf], tfName = t.tf;
    found.push({
      id: `found|${t.coin}|${orderAt}|${t.side}|edge${k + 1}`, coin: t.coin, tf: tfName, side: t.side, kz: KZ[t.window], setup, source: "edge",
      orderAt, touchAt: null, entry: t.entry, stop: t.stop, target: t.target,
      facts: [
        { t: t.time, text: `${WIN[t.window]}: ${hyp.hypothesis}` },
        { t: orderAt, text: `${hyp.rule} Entered at the ${tfName} candle's close (${said(t.entry)}), stop ${said(t.stop)}, target ${said(t.target)} (${tgSaid})` },
        { t: orderAt, text: `The study: ${res.trades.length} trades over 2017 to 2026, ${Math.round(100 * j.win)} percent won, ${j.avgR >= 0 ? "+" : ""}${j.avgR.toFixed(2)}R a trade (${j.avgRnet >= 0 ? "+" : ""}${j.avgRnet.toFixed(2)}R after fees), random ${j.baseline ? Math.round(100 * j.baseline.win) + " percent" : "not read"}` },
      ],
      study: `Edge program (D142), rank ${k + 1} of the judge: track ${TRACKS[j.track]}. Walk forward consistency ${Math.round(100 * j.consistency)} percent of the test years positive.`,
      result: { exit: t.exit, R: t.R, at: t.exitAt },
    });
  }
  const md = [`# ${setup}`, "", `Rank ${k + 1} of the judge (D142, stage 4). Track ${TRACKS[j.track]}.`, "", "## Rules", "", `1. **Hypothesis:** ${hyp.hypothesis}`, `2. **Rule:** ${hyp.rule}`, `3. **Timeframe:** ${hyp.tf || "5m"}. **Entry:** the candle's close, not in a window's first 30 or last 10 minutes. **Target:** ${m[2]}. One trade per coin at a time, closed after 36 hours at the latest, a stop beyond 3 percent is no trade.`, "",
    "## Numbers (R without fees, and after the fee of 0.05 percent round trip and slippage of 0.02 percent a side)", "", `${res.trades.length} trades, ${Math.round(100 * j.win)}% won, ${j.avgR >= 0 ? "+" : ""}${j.avgR.toFixed(2)}R a trade, ${j.avgRnet >= 0 ? "+" : ""}${j.avgRnet.toFixed(2)}R after fees, longest losing run ${j.longestLosing}, deepest fall ${j.maxDrawdownR == null ? "-" : j.maxDrawdownR.toFixed(1)}R. Random baseline: ${j.baseline ? `${Math.round(100 * j.baseline.win)}% and ${j.baseline.avgR >= 0 ? "+" : ""}${j.baseline.avgR.toFixed(2)}R` : "-"}. Consistency: ${Math.round(100 * j.consistency)} percent of the walk forward test years positive.`, "",
    "## For the 5,000 USD account", "", `At 1 percent risk a trade the deepest fall is about ${j.maxDrawdownR == null ? "-" : j.maxDrawdownR.toFixed(1)} percent against the 6 percent limit; at 0.25 percent about ${j.maxDrawdownR == null ? "-" : (j.maxDrawdownR / 4).toFixed(1)} percent.`, ""];
  const file = path.join(__dirname, `${String(k + 1).padStart(2, "0")}_${setup.replace(/[^A-Za-z0-9.]+/g, "_").replace(/_+$/, "")}.md`);
  fs.writeFileSync(file, md.join("\n"));
  files.push(file);
});
fs.writeFileSync(path.join(__dirname, "found.json"), JSON.stringify(found));
console.log("setups", files.length, "trades", found.length);
// the trader's own trades against the setups: caught (the same coin and side, an order within 3 hours of the entry), or missed and why
(async () => {
  try {
    const j = await (await fetch("http://localhost:8000/api/lab/trades")).json();
    const mine = (j.trades || []).filter((t) => !t.deletedAt);
    const rows = mine.map((m) => {
      const hit = found.filter((f) => f.coin === m.coin && f.side === m.side && Math.abs(f.orderAt - m.entryTime) <= 3 * 3600000);
      const near = found.filter((f) => f.coin === m.coin && Math.abs(f.orderAt - m.entryTime) <= 6 * 3600000 && !hit.includes(f));
      return `| ${m.coin} ${m.side === 1 ? "buy" : "sell"} ${new Date(m.entryTime).toISOString().slice(0, 16).replace("T", " ")} | ${m.name || "(unnamed)"} | ${hit.length ? hit.map((f) => f.setup).join("; ").replace(/;/g, " and") : "none"} | ${hit.length ? "" : near.length ? `another setup fired within 6 hours (${near[0].setup})` : "no accepted setup fires on London reversals at the Asia level; the London finder of D134 does"} |`;
    });
    const md = ["# The trader's trades against the accepted setups", "", `${mine.length} trades in the Review's list, ${rows.filter((r) => !/\| none \|/.test(r)).length} caught by an accepted setup (the same coin and side, the order within 3 hours of the entry).`, "", "| Trade | Its name | Caught by | Why not |", "|---|---|---|---|", ...rows, ""];
    fs.writeFileSync(path.join(__dirname, "my_trades_match.md"), md.join("\n"));
    console.log("my trades", mine.length, "caught", rows.filter((r) => !/\| none \|/.test(r)).length);
  } catch (e) { console.log("the trader's trades not read:", e.message); }
})();
if (post && found.length) {
  fetch(post.replace(/\/$/, "") + "/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ findings: found.map(({ source, ...f }) => f), source: "edge" }) }).then(async (r) => console.log(r.status, await r.text()));
}
