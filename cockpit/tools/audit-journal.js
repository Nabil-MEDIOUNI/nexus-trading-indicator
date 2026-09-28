#!/usr/bin/env node
// Checks every closed journal trade against the stored candles: did it really close at its stop or take profit, on the saved
// candle, and does the saved after-exit verdict match what price did? Prints every disagreement, so a wrong journal entry is
// found, not believed. The nightly run keeps the report (audit-journal.md).
//   node cockpit/tools/audit-journal.js [--url http://127.0.0.1:8000] [--fix]
// --fix rewrites a wrong after-exit verdict, or its words when they changed (only that field, through /api/journal/annotate). A wrong exit is only reported:
// the trader decides.
const { flag, run } = require("./cli-flags.js");
const J = require("../engine/journal-rules.js");
const A = require("../engine/after-exit.js");

const MS5 = 300000;
const berlin = (ms) => new Date(ms).toLocaleString("en-GB", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

async function main() {
  const argv = process.argv.slice(2);
  const url = flag(argv, "url", "http://127.0.0.1:8000"), fix = argv.includes("--fix");
  const api = async (method, p, body) => {
    const res = await fetch(url + p, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(`${method} ${p} answered ${res.status}`);
    return res.json();
  };
  const five = async (coin, from, to) => ((await api("GET", `/api/candles?coin=${coin}&tf=5m&from=${from}&to=${to}`)).candles || []).map((a) => ({ time: a[0], open: a[1], high: a[2], low: a[3], close: a[4] }));
  const { entries } = await api("GET", "/api/journal");
  const now = Date.now(), L = [], problems = [];
  let checked = 0, fixed = 0;
  for (const e of entries) {
    if (e.status !== "closed" || e.manualOverride || !Number.isFinite(e.entry) || !Number.isFinite(e.stop) || !Number.isFinite(e.target)) continue;
    const at = J.entryAt(e);
    if (!Number.isFinite(at)) continue;
    checked++;
    const bars = await five(e.coin, at - 3 * MS5, now);
    const name = `${e.coin} ${e.dir === 1 ? "long" : "short"} ${berlin(at)}`;
    // 1. the exit: the first 5m candle after the entry that touches the stop (first) or the take profit
    let exit = null;
    for (const b of bars) {
      if (b.time + MS5 <= at) continue;
      const stop = e.dir === 1 ? b.low <= e.stop : b.high >= e.stop, tp = e.dir === 1 ? b.high >= e.target : b.low <= e.target;
      if (stop) { exit = { kind: "stop", time: b.time }; break; }
      if (tp) { exit = { kind: "target", time: b.time }; break; }
    }
    const saved = J.exitKindOf(e);
    if (!exit) { problems.push(`${name}: saved as ${saved || "closed"}, but the candles show no touch of the stop or the take profit yet.`); continue; }
    if (saved && saved !== exit.kind) problems.push(`${name}: saved as ${saved}, the candles say ${exit.kind} (candle ${berlin(exit.time)}).`);
    else if (Number.isFinite(e.resolvedTime) && e.resolvedTime !== exit.time) problems.push(`${name}: ${exit.kind} on the candle of ${berlin(exit.time)}, saved ${berlin(e.resolvedTime)}.`);
    // 2. the after-exit verdict
    const f = A.followUp({ dir: e.dir, entry: e.entry, stop: e.stop, target: e.target }, { exit: exit.kind, resolvedTime: exit.time }, bars.filter((b) => b.time >= exit.time), now);
    const v = e.afterExit && e.afterExit.verdict;
    if (f && f.verdict !== "watching" && v && v !== f.verdict) {
      problems.push(`${name}: after the exit saved "${v}", the candles say "${f.verdict}" (${f.text})`);
      if (fix) { await api("POST", "/api/journal/annotate", { id: e.id, afterExit: f }); fixed++; }
    } else if (fix && f && v && v === f.verdict && e.afterExit.text !== f.text) { await api("POST", "/api/journal/annotate", { id: e.id, afterExit: f }); fixed++; } // same verdict, clearer words
  }
  L.push(`# Journal audit, ${berlin(now)} Berlin`, "", `${checked} closed trades checked against the stored 5m candles. ${problems.length ? problems.length + " disagreements:" : "Every exit and every after-exit verdict matches the candles."}`, "");
  for (const p of problems) L.push("- " + p);
  if (fix) L.push("", `${fixed} after-exit verdicts or their words rewritten.`);
  console.log(L.join("\n"));
}

if (require.main === module) run(main, { name: "audit_journal" });
