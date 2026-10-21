// D173 (plan 19.2), the trader: "The full cycle has to be stress tested. The forming to entering to closing ... I don't want you to
// run this thing that you take hours". The day as Live recorded it, set beside the day replayed: the detector run once at the
// day's end (it reads yesterday's and today's windows, so every trade of the day is in it) on the stored closed candles, every
// trade it takes beside the trades the live store holds for that day, by coin, setup, side and order minute. About a minute.
//   same       Live showed it, with the replay's entry, stop and target
//   missed     the replay takes it, Live never showed it (a run failed, the computer slept and the catch up missed it)
//   extra      Live showed it, the replay does not take it (Live read something the closed candles do not hold)
//   moved      both hold it, at another entry, stop or target
//   late       Live showed it more than two runs after its order (shownLate on the trade)
// Trades of setups that left the detector or ordered before their setup ran live (D164, D173) are history and not counted.
//     node cockpit/tools/day-check.js [--day YYYY-MM-DD] [--coins BTC,SOL] [--out file.json]
"use strict";
const fs = require("fs"), path = require("path");
const D = require("./detect-live.js");
const T = require("./find-setups.js");

const DAY = 864e5;
const a = process.argv.slice(2), arg = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
const LAB = process.env.NEXUS_LAB_DIR || path.join(__dirname, "..", "data", "lab");
const SET = process.env.NEXUS_SETUPS_DIR || path.join(__dirname, "..", "research", "autopsy", "04_setups");
const today = Date.now() - (Date.now() % DAY), day = arg("--day") ? Date.parse(arg("--day")) : today - DAY, end = day + DAY;
const coins = arg("--coins") ? arg("--coins").split(",") : T.COINS;
const read = (p, d) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { return d; } };
const keys = new Set((read(path.join(SET, "setups.json"), { setups: [] }).setups || []).map((s) => String(s.key).toLowerCase()));
const since = read(path.join(LAB, "setup-since.json"), {});
const keyOf = (id) => { const p = String(id).split("|"); return p[0] === "live" && p[2] === "autopsy" ? p[3].toLowerCase() : null; };
const sig = (x) => `${x.coin}|${keyOf(x.id)}|${x.side}|${x.orderAt}`;
const said = (x) => +(+x).toPrecision(6);
const counts = (x) => { const k = keyOf(x.id); return k && keys.has(k) && x.entry && x.orderAt >= day && x.orderAt < end && coins.includes(x.coin) && x.orderAt >= (since[k] || 0); };

const t0 = Date.now();
const stored = read(path.join(LAB, "findings.json"), []), list = Array.isArray(stored) ? stored : stored.findings || [];
const live = new Map(list.filter((x) => x.source === "live" && counts(x)).map((x) => [sig(x), x]));
const res = D.run({ coins, now: Math.min(end + 5 * 60000, Date.now()) });
const replay = new Map(res.findings.filter(counts).map((x) => [sig(x), x]));
const out = { day: new Date(day).toISOString().slice(0, 10), same: 0, missed: [], extra: [], moved: [], late: [], errors: res.errors, seconds: 0 };
for (const [k, r] of replay) {
  const l = live.get(k);
  if (!l) { out.missed.push(k); continue; }
  if (said(l.entry) !== said(r.entry) || said(l.stop) !== said(r.stop) || said(l.target) !== said(r.target)) out.moved.push({ k, live: [l.entry, l.stop, l.target], replay: [r.entry, r.stop, r.target] });
  else out.same++;
}
for (const [k, l] of live) { if (!replay.has(k)) out.extra.push(k); if (l.shownLate) out.late.push({ k, minutes: l.shownLate }); }
out.seconds = Math.round((Date.now() - t0) / 1000);
out.ok = !out.missed.length && !out.extra.length && !out.moved.length && !out.late.length && !out.errors.length;
console.log(JSON.stringify({ day: out.day, ok: out.ok, same: out.same, missed: out.missed.length, extra: out.extra.length, moved: out.moved.length, late: out.late.length, errors: out.errors.length, seconds: out.seconds }));
if (arg("--out")) fs.writeFileSync(arg("--out"), JSON.stringify(out, null, 1));
process.exitCode = out.ok ? 0 : 1;
