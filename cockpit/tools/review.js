#!/usr/bin/env node
// Trade journal review.
//   node cockpit/tools/review.js                          reads cockpit/data/journal.json
//   node cockpit/tools/review.js path/to/journal.json     reads another file
//   options: --out <folder>   where the report goes (default cockpit/data/reviews)
//            --no-network     skip the approximate MFE and MAE lookup
//
// It writes a markdown report an agent can read. Trades where the rules were broken go to a
// separate "behaviour pile" and are never used to judge the detection.

const fs = require("fs");
const path = require("path");
const Autopsy = require("../engine/after-exit.js");
const Journal = require("../engine/journal-rules.js");

const MIN_GROUP = 20;

function num(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

// R multiple: the given number, else win = planned reward, loss = -1, breakeven = 0.
function deriveR(e) {
  const given = num(e.rMultiple);
  if (given !== null) return given;
  if (e.outcome === "win") return num(e.rewardR);
  if (e.outcome === "loss") return -1;
  if (e.outcome === "breakeven") return 0;
  return null;
}

function normalize(e) {
  const snap = e.snapshot && typeof e.snapshot === "object" ? e.snapshot : null;
  return {
    ...e,
    snapshot: snap,
    r: deriveR(e),
    exitKind: Journal.exitKindOf(e),
    isAuto: e.source === "auto",
    isMissed: e.origin === "missed",
    isClosed: e.status === "closed",
    isOpen: e.status === "open",
    rulesBroken: e.followedRules === false,
    style: (snap && snap.style) || e.pattern || "unknown",
    scenario: (snap && snap.scenario) || "unknown",
    confluences: snap && Array.isArray(snap.confluences) ? snap.confluences : null,
  };
}

function loadEntries(file) {
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  const list = Array.isArray(raw) ? raw : raw.entries || [];
  return list.map(normalize);
}

function stats(list) {
  const n = list.length;
  const wins = list.filter((t) => t.outcome === "win").length;
  const known = list.filter((t) => t.r !== null);
  const totalR = known.reduce((a, t) => a + t.r, 0);
  return { n, wins, winRate: n ? wins / n : 0, totalR, rKnown: known.length, expR: known.length ? totalR / known.length : 0 };
}

function groupBy(list, keyFn) {
  const map = new Map();
  for (const t of list) {
    const k = String(keyFn(t));
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(t);
  }
  return [...map.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
}

function splitPiles(closed) {
  return { behaviour: closed.filter((t) => t.rulesBroken), detection: closed.filter((t) => !t.rulesBroken) };
}

// The process check: a loss taken by the plan is a good trade. What matters is what the trader does next.
// Only trades the trader took (never auto detections). REENTRY_MIN is the quick re-entry window after a loss.
const REENTRY_MIN = 30;
function processCheck(taken) {
  const list = taken.filter((t) => t.isClosed).slice().sort((a, b) => tradeMs(a) - tradeMs(b));
  const followed = list.filter((t) => !t.rulesBroken).length;
  const afterLoss = [];
  for (let i = 1; i < list.length; i++) {
    const prev = list[i - 1], cur = list[i];
    if (prev.outcome !== "loss") continue;
    const sameDay = toBerlin(tradeMs(prev)).slice(0, 10) === toBerlin(tradeMs(cur)).slice(0, 10);
    const gapMin = prev.closedAt ? (tradeMs(cur) - prev.closedAt * 1000) / 60000 : null;
    const sizedUp = num(cur.riskUsd) !== null && num(prev.riskUsd) !== null && cur.riskUsd > prev.riskUsd;
    const quick = sameDay && gapMin !== null && gapMin >= 0 && gapMin < REENTRY_MIN;
    afterLoss.push({ loss: prev, next: cur, sizedUp, quick, sameDay, followedRules: !cur.rulesBroken });
  }
  return { n: list.length, followed, afterLoss, tilt: afterLoss.filter((a) => a.sizedUp || a.quick || !a.followedRules) };
}

function sampleWarning(n) {
  return n < MIN_GROUP ? `Sample size warning: ${n} trades is too small to conclude anything (need at least ${MIN_GROUP}).` : "";
}

function toBerlin(ms) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const g = (t) => parts.find((p) => p.type === t).value;
  return `${g("year")}-${g("month")}-${g("day")} ${g("hour")}:${g("minute")}`;
}

const pct = (x) => `${(x * 100).toFixed(0)}%`;
const fr = (x) => `${x >= 0 ? "+" : ""}${x.toFixed(2)}`;
const clean = (s) => String(s == null ? "" : s).replace(/\|/g, "/").replace(/\s+/g, " ").trim();
const tradeMs = (t) => require("../engine/journal-rules.js").entryMs(t);
const dirName = (t) => (t.dir === -1 ? "short" : "long");

function statRow(label, list) {
  const s = stats(list);
  const note = s.n < MIN_GROUP ? "too small" : "";
  return `| ${clean(label)} | ${s.n} | ${pct(s.winRate)} | ${fr(s.totalR)} | ${fr(s.expR)} | ${note} |`;
}

function groupTable(title, groups) {
  const lines = [`### ${title}`, "", "| Group | Trades | Win rate | Total R | Expectancy R | Note |", "|---|---|---|---|---|---|"];
  for (const [label, list] of groups) lines.push(statRow(label, list));
  if (groups.some(([, list]) => list.length < MIN_GROUP)) {
    lines.push("", `Sample size warning: groups marked "too small" have fewer than ${MIN_GROUP} trades and cannot support any conclusion.`);
  }
  lines.push("");
  return lines;
}

function confluenceTable(list) {
  const withData = list.filter((t) => t.confluences);
  const lines = ["### By confluence (with and without)", ""];
  if (!withData.length) return [...lines, "No trade has confluence data yet.", ""];
  const names = [...new Set(withData.flatMap((t) => t.confluences))].sort();
  lines.push("| Confluence | With: trades | With: expectancy R | Without: trades | Without: expectancy R | Note |", "|---|---|---|---|---|---|");
  let small = false;
  for (const name of names) {
    const w = stats(withData.filter((t) => t.confluences.includes(name)));
    const wo = stats(withData.filter((t) => !t.confluences.includes(name)));
    const note = w.n < MIN_GROUP || wo.n < MIN_GROUP ? "too small" : "";
    if (note) small = true;
    lines.push(`| ${clean(name)} | ${w.n} | ${fr(w.expR)} | ${wo.n} | ${fr(wo.expR)} | ${note} |`);
  }
  lines.push("", `Only trades with saved confluence data are counted here (${withData.length} of ${list.length}).`);
  if (small) lines.push(`Sample size warning: rows marked "too small" have fewer than ${MIN_GROUP} trades on one side and cannot support any conclusion.`);
  lines.push("");
  return lines;
}

function totalsRow(label, list) {
  const s = stats(list);
  return `| ${label} | ${s.n} | ${pct(s.winRate)} | ${fr(s.totalR)} | ${fr(s.expR)} |`;
}

function tradeBlock(t, mfe, autopsy) {
  const snap = t.snapshot || {};
  const rules = t.followedRules === true ? "yes" : t.followedRules === false ? "NO" : "not recorded";
  const lines = [
    `### ${toBerlin(tradeMs(t))} ${t.coin || "?"} ${dirName(t)}, ${clean(t.style)}, ${t.r === null ? "R unknown" : fr(t.r) + "R"}`,
    "",
    `- Id: ${clean(t.id)}`,
    `- Grade ${clean(t.grade) || "?"}, killzone ${clean(t.sess) || "?"}, scenario ${clean(t.scenario)}`,
    `- Entry ${t.entry}, stop ${t.stop}, target ${t.target}, planned reward ${t.rewardR == null ? "?" : t.rewardR + "R"}`,
    `- Result: ${clean(t.outcome) || "?"}${t.exitKind === "dayend" ? " (closed at the old 16:00 New York day end, before 2026-09-23)" : t.exitKind === "target" ? " (take profit touched)" : t.exitKind === "stop" ? " (stop touched)" : ""}. Verdict: ${clean(t.detectionVerdict) || "none"}. Rules followed: ${rules}`,
    `- Confluences: ${t.confluences && t.confluences.length ? t.confluences.map(clean).join(", ") : t.confluences ? "none" : "not saved"}`,
  ];
  if (snap.zone) lines.push(`- Zone: ${clean(snap.zone.kind)} ${snap.zone.lo} to ${snap.zone.hi} on ${clean(snap.zone.tf)}`);
  if (snap.gradePoints != null) lines.push(`- Grade points: ${snap.gradePoints}`);
  if (snap.engineVersion) lines.push(`- Engine version: ${clean(snap.engineVersion)}`);
  lines.push(`- Entry note: ${clean(t.entryNote) || "none"}`);
  lines.push(`- Exit note: ${clean(t.exitNote) || "none"}`);
  lines.push(`- Screenshots (paths relative to the Cockpit folder): entry ${clean(t.entryScreenshot) || "none"}, exit ${clean(t.exitScreenshot) || "none"}`);
  const x = mfe && mfe[t.id];
  if (x) lines.push(`- Approximate (Binance price, not Kraken): price went ${x.mfeR.toFixed(2)}R in favour and ${x.maeR.toFixed(2)}R against before the trade closed`);
  const a = autopsy && autopsy[t.id];
  if (a && a.enough) lines.push(`- Autopsy (approximate, Binance 5m price): ${a.findings.join(" ")}`);
  if (t.afterExit && t.afterExit.text) lines.push(`- After the exit: ${clean(t.afterExit.text)}`);
  const pl = t.context && t.context.placement;
  if (pl) {
    const beyond = pl.stopSide.find((l) => !l.protectedByStop), inside = pl.targetSide.filter((l) => l.beforeTarget);
    lines.push(`- Stop: ${pl.riskPct}% away. Nearest level beyond the stop: ${beyond ? `${clean(beyond.kind)} at ${beyond.r}R` : "none within reach"}. Levels between the entry and the target: ${inside.length ? inside.slice(0, 3).map((l) => `${clean(l.kind)} at ${l.r}R`).join(", ") : "none"}.`);
  }
  if (t.blockedBy) lines.push(`- Skipped: ${clean(t.blockedBy)} on the same coin was still open`);
  lines.push("");
  return lines;
}

// What price did after the entry, counted across the trades that have candles. Observations only.
function autopsySection(detection, autopsy) {
  const L = ["## What went wrong across trades", ""];
  const items = detection.map((t) => ({ style: t.style, a: autopsy && autopsy[t.id] })).filter((x) => x.a && x.a.enough);
  if (!items.length) return L.concat("No candle data was loaded for these trades (run without --no-network, or the price lookup failed).", "");
  const S = Autopsy.summarize(items), f2 = (x) => x.toFixed(2);
  L.push(`Approximate, from Binance 5m candles (not Kraken), for ${S.all.n} of ${detection.length} trades. These are observations about price, never a verdict on the rules.`, "");
  L.push("| Style | Trades | Stops | Wick then target within 36 candles | Near misses (1R before the stop) | Stops under 1 ATR | Average best move R | Average worst move R |", "|---|---|---|---|---|---|---|---|");
  const row = (label, x) => `| ${label} | ${x.n} | ${x.stops} | ${x.swept} | ${x.nearMiss} | ${x.tightStops} | ${f2(x.avgMfeR)} | ${f2(x.avgMaeR)} |`;
  for (const g of S.byStyle) L.push(row(g.style, g));
  L.push(row("All", S.all), "");
  if (S.all.n < MIN_GROUP) L.push(`Sample size warning: ${S.all.n} trades is observation only (need at least ${MIN_GROUP} before any of this counts as a pattern).`, "");
  return L;
}

// What price did after each exit (after-exit.js followUp, saved by the page and the watcher as afterExit). Kraken 5m, exact.
// A stop that was too tight or a target that was too close shows up here first; a real change still needs the backtest.
const VERDICTS = ["stop-too-tight", "stop-was-right", "target-too-close", "target-was-right", "no-clear-follow-up"];
function afterExitSection(detection) {
  const L = ["## After the exit (stops and targets)", "", "Price was followed after every exit until a verdict or 24 hours. Stop too tight: the old target was reached after the stop. Stop was right: price went another 1R against. Target too close: price ran 1R past the target. Target was right: price came back to the entry.", ""];
  const withV = detection.filter((t) => t.afterExit && VERDICTS.includes(t.afterExit.verdict));
  if (!withV.length) return L.concat("No trade has an after-exit verdict yet.", "");
  L.push("| Style | Trades | Stop too tight | Stop was right | Target too close | Target was right | No clear follow-up |", "|---|---|---|---|---|---|---|");
  const row = (label, list) => `| ${clean(label)} | ${list.length} | ${VERDICTS.map((v) => list.filter((t) => t.afterExit.verdict === v).length).join(" | ")} |`;
  for (const [style, list] of groupBy(withV, (t) => t.style)) L.push(row(style, list));
  L.push(row("All", withV), "");
  const stops = withV.filter((t) => /^stop/.test(t.afterExit.verdict)), tight = stops.filter((t) => t.afterExit.verdict === "stop-too-tight");
  const targets = withV.filter((t) => /^target/.test(t.afterExit.verdict)), close = targets.filter((t) => t.afterExit.verdict === "target-too-close");
  if (stops.length) L.push(`Stops: ${tight.length} of ${stops.length} were too tight (${pct(tight.length / stops.length)}).`);
  if (targets.length) L.push(`Targets: ${close.length} of ${targets.length} were too close (${pct(close.length / targets.length)}).`);
  L.push(`${detection.length - withV.length} trade(s) have no verdict yet (still watched, closed by hand, or no candles left). ${sampleWarning(withV.length)}`, "");
  return L;
}

// Where the stop and the target sat against the structure at the entry (trade-context.js placement, in R from the entry).
// Question for the study: would the stop have held beyond the next swing or session level, and did a level stand in front of the target?
function placementSection(detection) {
  const L = ["## Stop and target placement", ""];
  const list = detection.filter((t) => t.context && t.context.placement);
  if (!list.length) return L.concat("No trade has a saved entry context yet (run node cockpit/tools/backfill-context.js for older trades).", "");
  const nearestBeyond = (t) => t.context.placement.stopSide.find((l) => !l.protectedByStop) || null;
  const kindOf = (k) => (/swing/.test(k) ? k.replace(/ \(.*\)$/, "").replace(/ (low|high)$/, "") : /^(London|Asia|NY AM|NY PM|NY Lunch) /.test(k) ? "session " + (/low$/.test(k) ? "low" : "high") : k.replace(/ (low|high)$/, ""));
  L.push("For every trade: the nearest structure level just beyond the stop, and how far it was. A stop that was too tight with a level at 1.2R to 2R behind it points at a structural stop.", "");
  L.push("| Nearest level beyond the stop | Trades | Stop too tight | Stop was right | Median distance R |", "|---|---|---|---|---|");
  for (const [k, g] of groupBy(list, (t) => { const b = nearestBeyond(t); return b ? kindOf(b.kind) : "none"; })) {
    const d = g.map((t) => nearestBeyond(t)).filter(Boolean).map((b) => b.r).sort((a, b) => a - b);
    const v = (x) => g.filter((t) => t.afterExit && t.afterExit.verdict === x).length;
    L.push(`| ${clean(k)} | ${g.length} | ${v("stop-too-tight")} | ${v("stop-was-right")} | ${d.length ? d[Math.floor(d.length / 2)].toFixed(2) : "-"} |`);
  }
  const blocked = list.filter((t) => t.context.placement.targetSide.some((l) => l.beforeTarget));
  L.push("", `Targets with a structure level between the entry and the target: ${blocked.length} of ${list.length}. Of those, ${blocked.filter((t) => t.outcome === "win").length} reached the target.`);
  L.push(`${list.length} of ${detection.length} trades have a saved context. ${sampleWarning(list.length)}`, "", "These are leads for the trade-improvement-analysis skill. Test any idea on the last year (backtest.js --set) before it touches the detector.", "");
  return L;
}

// Setups the Cockpit skipped because another trade on the coin was still open. They are not traded, only counted.
function blockedSection(entries) {
  const list = entries.filter((t) => t.blockedBy);
  const L = ["## Skipped setups (one trade per coin)", ""];
  if (!list.length) return L.concat("None.", "");
  const closed = list.filter((t) => t.isClosed && t.r !== null);
  L.push(`${list.length} setup(s) were skipped because another trade on the same coin was open. If they had been traded: ${closed.length} closed, total ${fr(closed.reduce((a, t) => a + t.r, 0))}R. ${sampleWarning(closed.length)}`, "");
  return L;
}

// Does the trader's own selection beat the Cockpit? Compare the setups the trader took with the detections left untouched.
// A taken setup keeps the id of its detection, so both piles are setups the Cockpit found. Missed trades are a different question.
function selectionCheck(entries) {
  const closed = entries.filter((t) => t.isClosed && !t.isMissed);
  const taken = closed.filter((t) => !t.isAuto && t.taken !== false), left = closed.filter((t) => t.isAuto);
  return { taken: stats(taken), left: stats(left), takenList: taken, leftList: left };
}

function selectionSection(sc) {
  const L = ["## Your selection versus the Cockpit", "", "The Cockpit finds setups, you choose which to take. If the trades you took do better than the ones you left, your judgement is the edge and the detector should learn from your choices. If not, your filter adds nothing yet.", ""];
  L.push("| Pile | Trades | Win rate | Total R | Expectancy R |", "|---|---|---|---|---|");
  for (const [name, x] of [["Setups you took", sc.taken], ["Detections you left alone", sc.left]]) L.push(`| ${name} | ${x.n} | ${Math.round(x.winRate * 100)}% | ${fr(x.totalR)} | ${fr(x.expR)} |`);
  L.push("");
  if (sc.taken.n < MIN_GROUP || sc.left.n < MIN_GROUP) L.push(`Not enough yet: this comparison needs at least ${MIN_GROUP} trades in each pile (now ${sc.taken.n} taken and ${sc.left.n} left alone). Until then it is an observation only.`, "");
  else L.push(`Difference in expectancy: ${fr(sc.taken.expR - sc.left.expR)}R per trade in favour of ${sc.taken.expR >= sc.left.expR ? "your selection" : "leaving them all"}. Fewer than about 100 trades in each pile is still weak evidence.`, "");
  return L;
}

function processSection(pc) {
  const L = ["## Process check (your own trades)", "", "A loss where the rules were followed is a good trade. The score here is the process, never the result. Auto detections are left out.", ""];
  if (!pc.n) return L.concat("No trades taken yet.", "");
  L.push(`Rules followed: ${pc.followed} of ${pc.n} closed trades (${Math.round((100 * pc.followed) / pc.n)}%).`);
  if (!pc.afterLoss.length) return L.concat("No trade has followed a loss yet, so there is nothing to check for tilt.", "");
  L.push(`Trades right after a loss: ${pc.afterLoss.length}. Any sign of tilt (bigger size, re-entry within ${REENTRY_MIN} minutes, or rules broken): ${pc.tilt.length}.`, "");
  for (const a of pc.afterLoss) {
    const flags = [a.sizedUp ? "bigger risk than the loss" : null, a.quick ? `re-entered within ${REENTRY_MIN} minutes` : null, a.followedRules ? null : "rules broken"].filter(Boolean);
    L.push(`- ${toBerlin(tradeMs(a.next))} ${a.next.coin || "?"} after the ${a.loss.coin || "?"} loss: ${flags.length ? "TILT SIGN, " + flags.join(", ") : "same plan, same size"}`);
  }
  return L.concat("");
}

function buildReport(entries, opts = {}) {
  const today = opts.today || toBerlin(Date.now()).slice(0, 10);
  const closed = entries.filter((t) => t.isClosed).sort((a, b) => tradeMs(a) - tradeMs(b));
  const running = entries.filter((t) => t.isOpen).sort((a, b) => tradeMs(a) - tradeMs(b));
  const piles = splitPiles(closed);
  const missed = closed.filter((t) => t.isMissed);
  const behaviour = piles.behaviour.filter((t) => !t.isMissed && !t.blockedBy), detection = piles.detection.filter((t) => !t.isMissed && !t.blockedBy);
  const L = [];

  L.push(`# Trade journal review, ${today}`, "", "Made by cockpit/tools/review.js. R means multiples of the planned risk. Times are Berlin time.", "");

  L.push("## Totals", "", `Closed trades: ${closed.length}. Running trades: ${running.length}.`, "");
  L.push("| Pile | Trades | Win rate | Total R | Expectancy R |", "|---|---|---|---|---|");
  L.push(totalsRow("All closed", closed), totalsRow("Detection pile (rules followed)", detection), totalsRow("Behaviour pile (rules broken)", behaviour), "");
  const w = sampleWarning(closed.length);
  if (w) L.push(w, "");
  L.push("The behaviour pile is never used to judge detection. A trade with followedRules missing counts as followed.");
  const unknown = closed.filter((t) => t.r === null).length;
  if (unknown) L.push(`${unknown} closed trade(s) have no known R (a win without a planned reward) and are left out of the R numbers.`);
  L.push("");

  L.push(...processSection(processCheck(entries.filter((t) => !t.isAuto && t.taken !== false))));
  L.push(...selectionSection(selectionCheck(entries)));

  L.push("## Missed by the app", "");
  if (!missed.length) L.push("None. Trades you add by hand as missed detections are listed here, because they show where the detector is too narrow.", "");
  else {
    const st = stats(missed);
    L.push(`${missed.length} closed trade(s) you spotted that the Cockpit missed: win rate ${Math.round(st.winRate * 100)}%, total ${fr(st.totalR)}R. ${sampleWarning(missed.length)}`, "");
    for (const t of missed) L.push(`- ${toBerlin(tradeMs(t))} ${t.coin || "?"} ${dirName(t)}, ${clean(t.sess) || "?"}, ${t.r === null ? "R unknown" : fr(t.r) + "R"}${t.taken ? ", you took it" : ", not taken"}. ${clean(t.entryNote) || "no note"}`);
    L.push("", "These are never mixed into the detection results below. Look for what they share (killzone, style, level) before proposing any change.", "");
  }

  L.push("## Detection pile results (rules followed)", "");
  L.push(...groupTable("By style", groupBy(detection, (t) => t.style)));
  L.push(...groupTable("By grade", groupBy(detection, (t) => t.grade || "unknown")));
  L.push(...groupTable("By killzone", groupBy(detection, (t) => t.sess || "unknown")));
  L.push(...groupTable("By coin", groupBy(detection, (t) => t.coin || "unknown")));
  L.push(...groupTable("By killzone scenario", groupBy(detection, (t) => t.scenario)));
  L.push(...confluenceTable(detection));

  L.push(...afterExitSection(detection));
  L.push(...placementSection(detection));
  L.push(...blockedSection(entries));
  L.push(...autopsySection(detection, opts.autopsy));

  L.push("## Behaviour pile (rules broken)", "");
  if (!behaviour.length) L.push("None.", "");
  for (const t of behaviour) L.push(`- ${toBerlin(tradeMs(t))} ${t.coin || "?"} ${dirName(t)}, ${t.r === null ? "R unknown" : fr(t.r) + "R"}. ${clean(t.exitNote) || clean(t.entryNote) || "no note"}`);
  if (behaviour.length) L.push("");

  L.push("## Closed trades", "");
  if (!closed.length) L.push("None yet.", "");
  for (const t of closed) L.push(...tradeBlock(t, opts.mfe, opts.autopsy));

  L.push("## Running trades", "");
  if (!running.length) L.push("None.", "");
  for (const t of running) {
    L.push(`- ${toBerlin(tradeMs(t))} ${t.coin || "?"} ${dirName(t)}, ${clean(t.style)}, grade ${clean(t.grade) || "?"}, entry ${t.entry}, stop ${t.stop}, target ${t.target}, risk $${t.riskUsd == null ? "?" : t.riskUsd}`);
  }
  L.push("");
  return L.join("\n");
}

// Best effort and approximate: Binance 5m candles around the entry, not Kraken. Feeds the autopsy.
async function fetchCandles5m(t) {
  const start = require("../engine/journal-rules.js").entryMs(t);
  if (!Number.isFinite(start) || !t.coin) return null;
  const from = start - 20 * 300000, to = Math.min(Date.now(), start + 24 * 3600000);
  const url = `https://api.binance.com/api/v3/klines?symbol=${t.coin}USDT&interval=5m&startTime=${from}&endTime=${to}&limit=500`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) && rows.length ? rows.map((r) => ({ time: +r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4] })) : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Best effort and approximate: Binance 15m candles, not Kraken.
async function fetchExcursion(t) {
  const risk = Math.abs(t.entry - t.stop);
  if (!(risk > 0) || !t.openedAt || !t.closedAt || !t.coin) return null;
  const url = `https://api.binance.com/api/v3/klines?symbol=${t.coin}USDT&interval=15m&startTime=${Math.floor(t.openedAt * 1000)}&endTime=${Math.ceil(t.closedAt * 1000)}&limit=1000`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) return null;
    let hi = -Infinity, lo = Infinity;
    for (const r of rows) { hi = Math.max(hi, +r[2]); lo = Math.min(lo, +r[3]); }
    const long = t.dir !== -1;
    const fav = long ? hi - t.entry : t.entry - lo;
    const adv = long ? t.entry - lo : hi - t.entry;
    return { mfeR: Math.max(0, fav) / risk, maeR: Math.max(0, adv) / risk };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function main(argv) {
  const args = argv.slice(2);
  let file = null, outDir = null, network = true;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--out") outDir = args[++i];
    else if (args[i] === "--no-network") network = false;
    else if (!file) file = args[i];
  }
  file = file || path.join(__dirname, "..", "data", "journal.json");
  outDir = outDir || path.join(__dirname, "..", "data", "reviews");
  if (!fs.existsSync(file)) { console.error(`Journal not found: ${file}`); process.exit(1); }

  const entries = loadEntries(file);
  const mfe = {}, autopsy = {};
  if (network) {
    for (const t of entries.filter((x) => x.isClosed)) {
      const candles = await fetchCandles5m(t);
      const a = candles && Autopsy.analyzeTrade({ dir: t.dir, entry: t.entry, stop: t.stop, target: t.target, entryAt: require("../engine/journal-rules.js").entryAt(t) }, candles, Date.now());
      if (a && a.enough) { autopsy[t.id] = a; mfe[t.id] = { mfeR: a.mfeR, maeR: a.maeR }; continue; }
      const x = await fetchExcursion(t); // older lookup as the fallback
      if (x) mfe[t.id] = x;
    }
  }
  const today = toBerlin(Date.now()).slice(0, 10);
  const report = buildReport(entries, { today, mfe, autopsy });
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${today}-review.md`);
  fs.writeFileSync(outFile, report, "utf8");

  const closed = entries.filter((t) => t.isClosed);
  const { behaviour, detection } = splitPiles(closed);
  const s = stats(closed), d = stats(detection);
  console.log(`Closed trades: ${s.n} (${behaviour.length} in the behaviour pile). Running: ${entries.filter((t) => t.isOpen).length}.`);
  console.log(`All closed: win rate ${pct(s.winRate)}, total ${fr(s.totalR)}R, expectancy ${fr(s.expR)}R.`);
  console.log(`Detection pile: ${d.n} trades, win rate ${pct(d.winRate)}, expectancy ${fr(d.expR)}R.`);
  const w = sampleWarning(closed.length);
  if (w) console.log(w);
  console.log(`Report: ${outFile}`);
}

if (require.main === module) main(process.argv);

module.exports = { afterExitSection, placementSection, blockedSection, MIN_GROUP, deriveR, normalize, loadEntries, stats, groupBy, splitPiles, processCheck, selectionCheck, sampleWarning, toBerlin, buildReport };
