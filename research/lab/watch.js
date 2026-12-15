// The watch on live candles (LAB.md Step 3, board line 3.5). The one reader of the family (family-map.js) runs on the
// candles the history keeper stores, as they arrive. Each case it sees is kept with the moment it was seen. For each
// finished day it is set beside a fresh count of that day: the same, missing, extra and late. It writes to the lab folder
// only, and reads the history read only. It places nothing, sends nothing and reads no outcome.
//
// A case is known at the close of its 5m candle, and its alert leaves 40 seconds later (FAMILY-CARD.md, the map): seen by
// then it is on time, seen after it is late. Only what the watch saw live counts. A minute counts as watched when the
// watch ticked on both sides of it within GAP_MS and the desk said its history was current at both ticks. Anything else
// (the laptop closed or asleep, shut down, the desk or the watch stopped, the history catching up) is not watched: a case
// whose minute to alert is not watched whole is not counted, never guessed. A day the laptop was off is still compared
// at the next start, as not watched.
//
//   node research/lab/watch.js            the runner, started and restarted by the desk (server/lab_watch.py)
//   node research/lab/watch.js --once     one tick and one comparison of the finished days, then out
//   node research/lab/watch.js --status   what the watch is doing, in plain words (npm run lab:watch)
//
// The core (tickCore, compareDay, sheetOf) is pure and is tested on a made up clock (tests/watch.test.js).
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");
const ROOT = path.join(__dirname, "..", "..");
const { classify } = require("./family-map.js");
const { clocksOf, berlin } = require("./clocks.js");
const { zoneParts } = require("./mornings.js");

const MIN = 60000, DAY = 86400000;
const TICK_MS = 5000; // the watch reads every 5 seconds
const GAP_MS = 15000; // two ticks further apart than this: the time between them is not watched. A tick comes every 5 s
// and waits at most 4 s on the desk, so 15 s is three ticks: a restart of the watch (20 s or more) is never watched
const SETTLE_MS = 30 * MIN; // a day is compared once the history reaches 30 minutes past its end
const KEEP_DAYS = 14; // the cases of a compared day are kept two weeks, its summary always
const CASES = ["early", "london", "late"];
const VERSION = 1;
const STALE_MS = 180000; // a runner silent this long has its lock taken over
const DESK_GONE = 120; // ticks in a row with no answer from the desk (ten minutes awake): the runner ends, the desk starts it again

// ---------------------------------------------------------------- spans
// spans: [[from, to]] in order and never overlapping. add merges a span in.
function addSpan(spans, a, b) {
  if (!(b > a)) return spans;
  const out = [];
  let x = [a, b];
  for (const s of spans) {
    if (s[1] < x[0] || s[0] > x[1]) out.push(s);
    else x = [Math.min(s[0], x[0]), Math.max(s[1], x[1])];
  }
  out.push(x);
  return out.sort((p, q) => p[0] - q[0]);
}
// [a, b] lies whole inside one span
const covered = (spans, a, b) => spans.some(([x, y]) => x <= a && y >= b);

const berlinDate = (t) => zoneParts(t, "Europe/Berlin").date;
const nextDate = (d) => new Date(Date.parse(`${d}T12:00:00Z`) + DAY).toISOString().slice(0, 10);

// the first day of the watch: today while its window is still to come, else tomorrow
function firstDateOf(now) {
  const d = berlinDate(now);
  return now < clocksOf(d).nyOpen ? d : nextDate(d);
}
function fresh(now) {
  return { v: VERSION, startedAt: now, firstDate: firstDateOf(now), lastTick: null, lastLive: false, watched: [], away: [], cases: {}, compared: {} };
}

// ---------------------------------------------------------------- one tick
// read: { markets: [coin], bars(coin, from, to), first(coin), tick(coin, at), silences(from, to) } on the stored history
// status: the desk's /api/status answer, or null when the desk did not answer
function tickCore(state, now, status, read) {
  const live = !!(status && status.history && status.history.state === "current");
  const last = state.lastTick;
  if (last != null) {
    const gap = now - last;
    if (gap <= GAP_MS && gap >= 0 && live && state.lastLive) state.watched = addSpan(state.watched, last, now);
    else {
      const notLive = (st) => (!st ? "the desk did not answer" : `the history was ${st.history ? st.history.state : "not known"}`);
      // the time between two ticks is not watched when either end was not live: the reason is the end that was not
      const why = gap > GAP_MS || gap < 0 ? "the laptop was away, or the watch was stopped" : !state.lastLive ? state.lastWhy || "the history was not known" : notLive(status);
      const prev = state.away[state.away.length - 1];
      if (prev && prev[2] === why && prev[1] >= last) prev[1] = now;
      else state.away.push([last, now, why]);
    }
  }
  state.lastTick = now;
  state.lastLive = live;
  state.lastWhy = live ? null : !status ? "the desk did not answer" : `the history was ${status.history ? status.history.state : "not known"}`;
  if (!live) return state;

  // the morning in its window: from the Asia close to the New York AM open
  const date = berlinDate(now), c = clocksOf(date);
  if (now < c.asia.to || now > c.nyOpen + 10 * MIN) return state;
  const seen = (state.cases[date] = state.cases[date] || {});
  const sil = read.silences(c.asia.from - DAY, now);
  for (const coin of read.markets) {
    if (seen[coin]) continue;
    const first = read.first(coin);
    if (first == null) continue;
    const bars = read.bars(coin, c.asia.from, now);
    const r = classify({ bars, date, tick: read.tick(coin, c.asia.from), firstTradeAt: first, silences: sil });
    if (!CASES.includes(r.box) || r.at == null || now < r.knownAt) continue;
    seen[coin] = { box: r.box, side: r.side, at: r.at, knownAt: r.knownAt, alertAt: r.alertAt, seenAt: now };
  }
  return state;
}

// ---------------------------------------------------------------- one finished day beside a fresh count
// count: { coin: the classify answer of the whole stored day }. A row for each market with a case either way.
function compareDay(state, date, count, now) {
  const watch = state.cases[date] || {};
  const rows = [];
  const tally = { same: 0, late: 0, missing: 0, extra: 0, notWatched: 0 };
  const coins = [...new Set([...Object.keys(count).filter((k) => CASES.includes(count[k].box) && count[k].at != null), ...Object.keys(watch)])].sort();
  for (const coin of coins) {
    const k = count[coin] && CASES.includes(count[coin].box) && count[coin].at != null ? count[coin] : null, w = watch[coin] || null;
    const one = (what, more = {}) => { tally[what]++; rows.push({ coin, what, ...more }); };
    const said = (x) => x && { box: x.box, side: x.side, at: berlin(x.at) };
    if (k && w && k.box === w.box && k.side === w.side && k.at === w.at) {
      if (!covered(state.watched, k.at, k.alertAt)) one("notWatched", { count: said(k) });
      else if (w.seenAt <= k.alertAt) one("same", { delayS: Math.round((w.seenAt - k.knownAt) / 1000) });
      else one("late", { count: said(k), delayS: Math.round((w.seenAt - k.knownAt) / 1000) });
      continue;
    }
    // they differ: each side is judged on its own minute
    if (k) covered(state.watched, k.at, k.alertAt) ? one("missing", { count: said(k), watch: said(w) }) : one("notWatched", { count: said(k) });
    if (w) covered(state.watched, w.at, Math.min(w.seenAt, w.alertAt)) ? one("extra", { watch: said(w), count: said(k) }) : one("notWatched", { watch: said(w) });
  }
  const c = clocksOf(date);
  let watchedMs = 0;
  for (const [a, b] of state.watched) watchedMs += Math.max(0, Math.min(b, c.nyOpen) - Math.max(a, c.asia.to));
  const events = tally.same + tally.late + tally.missing + tally.extra;
  const delays = rows.filter((r) => r.delayS != null).map((r) => r.delayS).sort((a, b) => a - b);
  return {
    date,
    comparedAt: now,
    events,
    ...tally,
    watchedMinutes: Math.round(watchedMs / MIN),
    windowMinutes: Math.round((c.nyOpen - c.asia.to) / MIN),
    delayS: delays.length ? { least: delays[0], middle: delays[delays.length >> 1], most: delays[delays.length - 1] } : null,
    rows: rows.filter((r) => r.what !== "same"),
  };
}

// the finished days not compared yet, from the first day of the watch: a day the laptop was off is one of them
function daysDue(state, now, status) {
  const out = [];
  const until = status && status.history && status.history.state === "current" ? status.history.until : null;
  if (until == null) return out;
  for (let d = state.firstDate; ; d = nextDate(d)) {
    const c = clocksOf(d);
    if (c.dayEnd + SETTLE_MS > now || c.dayEnd + SETTLE_MS > until) break;
    if (!state.compared[d]) out.push(d);
  }
  return out;
}

// the count of one finished day on the stored history: the same reader, the whole day
function countDay(date, read) {
  const c = clocksOf(date), out = {};
  const sil = read.silences(c.asia.from - DAY, c.dayEnd + DAY);
  for (const coin of read.markets) {
    const first = read.first(coin);
    if (first == null) continue;
    out[coin] = classify({ bars: read.bars(coin, c.asia.from, c.dayEnd), date, tick: read.tick(coin, c.asia.from), firstTradeAt: first, silences: sil });
  }
  return out;
}

function forget(state, now) {
  for (const d of Object.keys(state.cases)) if (state.compared[d] && Date.parse(`${d}T00:00:00Z`) < now - KEEP_DAYS * DAY) delete state.cases[d];
  const cut = now - KEEP_DAYS * DAY;
  state.watched = state.watched.filter(([, b]) => b >= cut);
  state.away = state.away.filter(([, b]) => b >= cut);
}

// the sheet: every compared day, the totals, and the bound the count gives (none wrong in n: the rate of wrong alerts is
// under 1 - 0.05^(1/n) with 95 in 100 confidence, about 3/n, 1 in 100 at 300)
function sheetOf(state, now) {
  const days = Object.values(state.compared).sort((a, b) => (a.date < b.date ? -1 : 1));
  const t = { events: 0, same: 0, late: 0, missing: 0, extra: 0, notWatched: 0 };
  for (const d of days) for (const k of Object.keys(t)) t[k] += d[k];
  const wrong = t.late + t.missing + t.extra;
  return {
    sheet: "3.5 the watch on live candles",
    made: new Date(now).toISOString(),
    note: "The family's reader on the candles the history keeper stores, as they arrive, set beside a fresh count of each finished day. On time: seen by the alert, 40 seconds after the close of the touch's 5m candle. Not watched: the laptop away, the desk or the watch stopped, or the history catching up. Counted only when watched whole.",
    startedAt: new Date(state.startedAt).toISOString(),
    totals: { ...t, wrong },
    goal: 300,
    bound: t.events && !wrong ? { upTo: +(1 - Math.pow(0.05, 1 / t.events)).toFixed(4), says: `none wrong in ${t.events}: wrong alerts under ${(100 * (1 - Math.pow(0.05, 1 / t.events))).toFixed(1)} in 100, 95 times in 100` } : null,
    days,
  };
}

// one line a day, as the board shows it, and the running total toward the 300 events
function daysText(state) {
  const days = Object.values(state.compared).sort((a, b) => (a.date < b.date ? -1 : 1));
  const lines = days.map((d) => d.watchedMinutes === 0
    ? `${d.date}: not watched (the laptop off or asleep, or the desk stopped, all morning)`
    : `${d.date}: ${d.events} events, ${d.same} the same, ${d.missing} missing, ${d.extra} extra, ${d.late} late, ${d.notWatched} not watched. Watched ${d.watchedMinutes} of ${d.windowMinutes} minutes of the window`);
  const sh = sheetOf(state, 0).totals;
  lines.push(`In all: ${sh.events} of 300 events checked, ${sh.wrong} wrong. A day is checked the night after it. Watching since ${new Date(state.startedAt).toISOString().slice(0, 10)}.`);
  return lines.join("\n") + "\n";
}

// the watch in plain words: is it running, what it saw today, the days compared, the total toward 300
function statusText(state, lock, now) {
  const at = (t) => `${berlinDate(t)} ${berlin(t)}`;
  const out = [];
  if (!state) return "The watch has not started yet. The desk starts it within a minute of its own start.\n";
  const beat = lock && lock.beat != null ? now - lock.beat : null;
  out.push(beat != null && beat < STALE_MS ? `Running: last seen ${Math.round(beat / 1000)} s ago.` : `Not running now${beat != null ? `: last seen ${at(lock.beat)}` : ""}. The desk starts it again within a minute while it runs.`);
  out.push(`Watching since ${at(state.startedAt)}. Its first morning: ${state.firstDate}.`);
  const date = berlinDate(now), c = clocksOf(date);
  let w = 0;
  for (const [a, b] of state.watched) w += Math.max(0, Math.min(b, c.nyOpen, now) - Math.max(a, c.asia.to));
  const seen = Object.entries(state.cases[date] || {}).sort((p, q) => p[1].at - q[1].at);
  if (date < state.firstDate) out.push(`Today, ${date}: before its first morning, so nothing to watch yet.`);
  else if (now < c.asia.to) out.push(`Today, ${date}: the window opens at ${berlin(c.asia.to)} and ends at ${berlin(c.nyOpen)}.`);
  else out.push(`Today, ${date}: ${Math.round(w / MIN)} of ${Math.round((Math.min(now, c.nyOpen) - c.asia.to) / MIN)} minutes of the window watched so far, ${seen.length} ${seen.length === 1 ? "case" : "cases"} seen.`);
  for (const [coin, k] of seen) out.push(`  ${coin}: ${k.box === "early" ? "Early Sweep" : k.box === "london" ? "London Sweep" : "Late Sweep"}, ${k.side ? `the ${k.side} side` : "both lines in one minute, no side"}, touched ${berlin(k.at)}, seen ${Math.round((k.seenAt - k.knownAt) / 1000)} s after its 5m close.`);
  const recent = state.away.filter(([a, b]) => b > now - DAY && b - a >= MIN);
  for (const [a, b, why] of recent) if (b - a >= MIN) out.push(`Not watched ${at(a)} to ${berlin(b)}: ${why}.`);
  out.push(...daysText(state).trim().split("\n"));
  const first = clocksOf(state.firstDate).dayEnd + SETTLE_MS;
  if (!Object.keys(state.compared).length) out.push(`The first day is compared at ${at(first)}, once the history reaches it.`);
  return out.join("\n") + "\n";
}

// ---------------------------------------------------------------- files: written whole or not at all
function writeWhole(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, typeof data === "string" ? data : JSON.stringify(data, null, 1) + "\n");
  fs.renameSync(tmp, file);
}
function loadState(file, now) {
  try {
    const s = JSON.parse(fs.readFileSync(file, "utf8"));
    if (s && s.v === VERSION) return s;
  } catch { /* no file, or one cut short by a stop: the last whole one is the file itself, so a fresh state */ }
  return fresh(now);
}

// ---------------------------------------------------------------- the runner
function homes() {
  const base = process.env.NEXUS_JOURNAL_DIR ? path.join(process.env.NEXUS_JOURNAL_DIR, "lab") : require(path.join(ROOT, "cockpit/tools/data-home.js")).dataHome("lab");
  const dir = path.join(base, "watch");
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(path.join(base, "sheets"), { recursive: true });
  return { dir, state: path.join(dir, "state.json"), lock: path.join(dir, "runner.lock"), log: path.join(dir, "watch.log"), sheet: path.join(base, "sheets", "3.5-watch.json"), days: path.join(base, "sheets", "3.5-watch-days.txt") };
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
// one runner at a time: a lock with the runner's pid and its last beat. A lock whose runner is gone, or that has not
// beaten for three minutes (the desk's keeper waits as long, server/lab_watch.py), is taken over
function takeLock(file, now) {
  try {
    const l = JSON.parse(fs.readFileSync(file, "utf8"));
    if (l.pid !== process.pid && alive(l.pid) && now - l.beat < STALE_MS) return false;
  } catch { /* no lock */ }
  writeWhole(file, { pid: process.pid, beat: now });
  return true;
}

function status(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port, path: "/api/status", timeout: 4000 }, (res) => {
      let s = "";
      res.on("data", (d) => (s += d));
      res.on("end", () => { try { resolve(JSON.parse(s)); } catch { resolve(null); } });
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve(null));
  });
}

function reader(db) {
  const SIL = require(path.join(ROOT, "cockpit/engine/silences.js"));
  const { tickOf } = require(path.join(ROOT, "cockpit/tools/scout.js"));
  const markets = require(path.join(ROOT, "cockpit/engine/markets.js")).COINS;
  const q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const times = db.prepare("SELECT t FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const firstQ = db.prepare("SELECT MIN(t) AS t FROM m1 WHERE pair=?");
  const tickQ = db.prepare("SELECT o, h, l, c FROM m1 WHERE pair=? AND t<? ORDER BY t DESC LIMIT 5000");
  const firsts = new Map(), ticks = new Map();
  return {
    markets,
    bars: (coin, from, to) => q.all(coin, from, to).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c })),
    first: (coin) => { if (!firsts.has(coin)) firsts.set(coin, firstQ.get(coin).t ?? null); return firsts.get(coin); },
    // the tick as the count reads it (count.js): once a month, from the 5000 minutes before the Asia open of the month's
    // first day, or of the market's first day when it started in that month
    tick: (coin, at) => {
      const ym = berlinDate(at).slice(0, 7), k = `${coin}|${ym}`;
      if (!ticks.has(k)) {
        const firstDay = berlinDate(firstQ.get(coin).t);
        const from = clocksOf(firstDay > `${ym}-01` ? firstDay : `${ym}-01`).asia.from;
        ticks.set(k, tickOf(tickQ.all(coin, from).map((r) => ({ open: r.o, high: r.h, low: r.l, close: r.c }))));
      }
      return ticks.get(k);
    },
    silences: (from, to) => SIL.cutAt(SIL.silencesOfBoth(times.all("BTC", from, to).map((r) => r.t), times.all("ETH", from, to).map((r) => r.t), from, to), to),
  };
}

async function run({ once = false } = {}) {
  const { DatabaseSync } = require("node:sqlite");
  const { HISTORY_DB } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
  const H = homes();
  const port = Number(process.env.NEXUS_PORT || 1111);
  const say = (s) => fs.appendFileSync(H.log, `${new Date().toISOString()} ${s}\n`);
  if (!takeLock(H.lock, Date.now())) return 0; // another runner watches
  // a save a hard stop cut off (the desk's restart ends its whole tree) leaves its temporary file: cleared here
  for (const f of fs.readdirSync(H.dir)) if (f.endsWith(".tmp") && !f.includes(`.${process.pid}.`)) try { fs.unlinkSync(path.join(H.dir, f)); } catch { /* in use */ }
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || HISTORY_DB, { readOnly: true });
  const read = reader(db);
  let state = loadState(H.state, Date.now());
  say(`started, pid ${process.pid}, watching since ${new Date(state.startedAt).toISOString()}`);
  let stop = false, unanswered = 0, sheetWritten = false;
  const own = [__filename, require.resolve("./family-map.js"), require.resolve("./clocks.js")];
  const stamp = () => own.map((f) => fs.statSync(f).mtimeMs).join("|");
  const born = stamp();
  const end = () => { stop = true; };
  process.on("SIGTERM", end);
  process.on("SIGINT", end);
  while (!stop) {
    const now = Date.now();
    if (!takeLock(H.lock, now)) { say("another runner took the lock: this one ends"); break; }
    const st = await status(port);
    unanswered = st ? 0 : unanswered + 1;
    if (unanswered >= DESK_GONE) { say("the desk has not answered for ten minutes: the watch ends, the desk starts it again"); stop = true; }
    try {
      const away = state.away.length;
      state = tickCore(state, Date.now(), st, read);
      if (state.away.length > away || (away && state.away[away - 1][1] !== state.away[away - 1][1])) {
        const a = state.away[state.away.length - 1];
        if (a[1] - a[0] >= 60000) say(`not watched ${new Date(a[0]).toISOString()} to ${new Date(a[1]).toISOString()}: ${a[2]}`);
      }
      const due = daysDue(state, Date.now(), st);
      for (const d of due) {
        state.compared[d] = compareDay(state, d, countDay(d, read), Date.now());
        const s = state.compared[d];
        say(`${d} compared: ${s.events} events, ${s.same} the same, ${s.late} late, ${s.missing} missing, ${s.extra} extra, ${s.notWatched} not watched`);
      }
      if (due.length || !sheetWritten) {
        forget(state, Date.now());
        writeWhole(H.sheet, sheetOf(state, Date.now()));
        writeWhole(H.days, daysText(state));
        sheetWritten = true;
      }
      writeWhole(H.state, state);
    } catch (e) {
      say(`a tick failed: ${String(e && e.stack || e).slice(0, 300)}`);
    }
    if (once) break;
    // its own code changed: it ends, and the desk starts the new one within a minute
    try { if (stamp() !== born) { say("the watch's code changed: it ends, the desk starts the new one"); break; } } catch { /* a file being written */ }
    await new Promise((r) => setTimeout(r, TICK_MS));
  }
  db.close();
  try { const l = JSON.parse(fs.readFileSync(H.lock, "utf8")); if (l.pid === process.pid) fs.unlinkSync(H.lock); } catch { /* gone */ }
  say("stopped");
  return 0;
}

function printStatus() {
  const H = homes();
  const read = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };
  process.stdout.write(statusText(read(H.state), read(H.lock), Date.now()));
}

if (require.main === module) {
  if (process.argv.includes("--status")) printStatus();
  else run({ once: process.argv.includes("--once") }).then((c) => process.exit(c));
}

module.exports = { statusText, daysText, reader, tickCore, compareDay, daysDue, countDay, sheetOf, addSpan, covered, fresh, loadState, writeWhole, takeLock, forget, GAP_MS, TICK_MS, SETTLE_MS };
