// The event table of idea 1 (written 2026-11-06 for an earlier study of the same event, its rules 12:00 points 1 to 5).
// The event: on a coin and London day whose Asia high AND Asia low were both untouched from Asia's close to London's open,
// London reaches one of them. One JSON line per coin and London day, with the day's state and, for an event, everything
// known at the touch (the first study's readings, lib/levels.js lineOf, plus the readings the earlier study adds).
//
// The day states (rules.md point 2), in this order:
//   no Asia box | set aside (before London: high, low or both | a silence before London | both in one minute)
//   | not reached (a candidate London never reached) | event (the first level London reaches, its side and touch minute)
// Every line also counts the wider reading of the void studies (`wider`: a level reached in London that was itself
// untouched before London), never read as a result.
//
// Run: node cockpit/research/ideas/idea-01/event/events.js <discovery|heldout|checkEth|checkAtom> [--coins A,B] [--from D --to D]
//   Writes %LOCALAPPDATA%/nexus-trading-indicator/idea-01/<set>/days-<coin>.jsonl, cores.json and summary.json. The held out set is
//   written sealed (a SEALED file beside it).
"use strict";
const fs = require("fs");
const path = require("path");
const M = require("../../../../engine/market.js");
const SIL = require("../../../../engine/silences.js");
const E = require("../../lib/levels.js");
const F = require("../../lib/find.js");
const C = require("./common.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const TF_MS = F.TF_MS;
const TH = C.TH;
const r4 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4);
const pct = (price, ref) => (ref ? r4(((price - ref) / ref) * 100) : null);

// the first silence overlapping the minutes [a, b), or null. A silence [s0, s1] holds the open times of its first and last
// missing minute (engine/silences.js), both included
function silenceIn(sil, a, b) {
  for (const s of sil || []) { if (s[0] >= b) break; if (s[1] >= a) return s; }
  return null;
}

// the state of one coin's London day from its core (lib/levels.js cores: { day, london, asia, touch: { high, low } })
function dayState(core, silences) {
  const { london, asia, touch } = core;
  if (!asia) return { state: "no Asia box" };
  const before = (t) => t != null && t < london.start, inside = (t) => t != null && t >= london.start && t < london.end;
  const hB = before(touch.high), lB = before(touch.low);
  const wider = { high: inside(touch.high), low: inside(touch.low) }; // the void studies' event per level
  if (hB || lB) {
    return { state: "set aside", why: "before London", which: hB && lB ? "both" : hB ? "high" : "low", highAt: hB ? touch.high : null, lowAt: lB ? touch.low : null, wider };
  }
  const s = silenceIn(silences, asia.end, london.start);
  if (s) return { state: "set aside", why: "silence before London", silence: s, wider };
  const hI = inside(touch.high), lI = inside(touch.low);
  if (!hI && !lI) return { state: "not reached", wider };
  if (hI && lI && touch.high === touch.low) return { state: "set aside", why: "both in one minute", at: touch.high, wider };
  const side = !lI || (hI && touch.high < touch.low) ? "high" : "low";
  return { state: "event", side, touchAt: touch[side], wider };
}

// the previous week (Monday 00:00 UTC weeks) from the Daily candles: { high, low, born } or null
function prevWeek(b1d, T) {
  const d = new Date(T), utcDay = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const monday = utcDay - ((d.getUTCDay() + 6) % 7) * DAY, a = monday - 7 * DAY;
  let hi = -Infinity, lo = Infinity, n = 0;
  for (const b of b1d) if (b.time >= a && b.time < monday) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); n++; }
  return n ? { high: hi, low: lo, born: monday } : null;
}

// when London took a level relative to the touch T (rules.md point 5, the push): not known at the touch
function pushOf(t, T, london) {
  if (t == null || t >= london.end) return "not in London";
  if (t < london.start) return "before London";
  if (t < T) return "before the touch";
  if (t < T + MIN) return "same minute";
  if (Math.floor(t / TF_MS["5m"]) === Math.floor(T / TF_MS["5m"])) return "same 5m";
  if (Math.floor(t / TF_MS["15m"]) === Math.floor(T / TF_MS["15m"])) return "same 15m";
  return "later in London";
}

// the readings the earlier study adds to a first study line (rules.md point 5)
function addReadings(ctx, line, core) {
  const { asia, london } = core, high = line.side === "high", T = line.touchAt, level = line.level, range = asia.high - asia.low;
  const sgnB = high ? 1 : -1, inRange = (p) => (range > 0 ? r4((sgnB * (p - level)) / range) : null);
  const a = line.at, t = a.table;
  // the full bias, raw (1 bullish, -1 bearish, 0 neither): the map reads it against the side
  const allOf = (xs) => (xs.every((x) => x === 1) ? 1 : xs.every((x) => x === -1) ? -1 : 0);
  a.full = {
    swing: allOf([t.d_swing, t.h4_swing, t.h1_swing]),
    strict: allOf(["d", "h4", "h1"].flatMap((k) => [t[`${k}_swing`], t[`${k}_internal`], t[`${k}_ema`]])),
  };
  // the previous day, 4H and week levels: distance, taken by T, and (in later) the push
  const pd4h = E.dayAnd4h(ctx, T), pw = prevWeek(ctx.b1d, T), named = [];
  for (const [name, lv] of [["pd", pd4h.pd], ["p4h", pd4h.p4h], ["pw", pw]]) {
    if (!lv) continue;
    for (const [hl, isHigh] of [["High", true], ["Low", false]]) named.push({ name: name + hl, price: lv[isHigh ? "high" : "low"], isHigh, born: lv.born });
  }
  a.near = {}; line.later.push = {};
  for (const x of named) {
    const tt = ctx.L.touch(x.price, x.isHigh, x.born), taken = tt != null && tt < T;
    a.near[x.name] = { price: x.price, inRange: inRange(x.price), pct: r4(sgnB * (pct(x.price, level) || 0)), taken };
    if (!taken) line.later.push[x.name] = pushOf(tt, T, london);
  }
  // the cluster: untaken levels of every kind within k Asia ranges of the level at T (the first study's chart levels plus
  // the previous week's)
  const other = { level: high ? asia.low : asia.high };
  const levels = E.chartLevels(ctx, asia, T, level, high, other, pd4h);
  if (pw) for (const [isHigh, p] of [[true, pw.high], [false, pw.low]]) if (ctx.L.alive(p, isHigh, pw.born, T)) levels.push({ kind: isHigh ? "pwHigh" : "pwLow", price: p, high: isHigh });
  a.cluster = {};
  for (const k of TH.cluster.range) {
    const near = range > 0 ? levels.filter((x) => Math.abs(x.price - level) <= k * range) : [];
    a.cluster[k] = { n: near.length, kinds: [...new Set(near.map((x) => x.kind))].sort() };
  }
  // the move into the touch: from London's open price, the speed of the last 15 minutes, the 1H swing leg
  const lo = a.opens.london ? a.opens.london.price : null, m15 = E.openFrom(ctx, T - 15 * MIN, T);
  a.move = {
    fromLondonOpen: lo == null ? null : inRange(lo) == null ? null : r4(-inRange(lo)),
    last15: m15 == null || range <= 0 ? null : r4((sgnB * (level - m15)) / range),
    h1Trend: t.h1_trend,
  };
  return line;
}

// one line of a coin's London day
function dayLine(ctx, core, others, ref, silences) {
  const st = dayState(core, silences);
  const base = { coin: ctx.coin, day: core.day, london: { start: core.london.start, end: core.london.end }, state: st.state };
  if (!core.asia) return base;
  const asia = core.asia;
  Object.assign(base, { asia: { start: asia.start, end: asia.end, high: asia.high, low: asia.low, range: asia.high - asia.low }, touch: core.touch, wider: st.wider });
  for (const k of ["why", "which", "highAt", "lowAt", "silence", "at"]) if (st[k] !== undefined) base[k] = st[k];
  if (st.state !== "event") return base;
  const line = E.lineOf(ctx, core, st.side, others, ref);
  if (line.state !== "event" || line.touchAt !== st.touchAt) throw new Error(`${ctx.coin} ${core.day}: the first study's line disagrees`);
  line.state = "event";
  line.wider = st.wider;
  line.touch = core.touch;
  return addReadings(ctx, line, core);
}

function lines(ctx, others, ref, silences) { return ctx.cores.map((core) => dayLine(ctx, core, others, ref, silences)); }

// ---- the run
function openDb() {
  const { DatabaseSync } = require("node:sqlite");
  const H = require("../../../../tools/data-home.js");
  return new DatabaseSync(H.historyDb(), { readOnly: true });
}
function silencesOf(db, from, to) {
  const times = (coin) => db.prepare("SELECT t FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from, to).map((r) => r.t);
  return SIL.silencesOfBoth(times("BTC"), times("ETH"), from, to);
}

function run(set, coinList, fromDay, toDay, log = console.log) {
  const root = C.dataRoot(set), from = Date.parse(fromDay + "T00:00:00Z"), to = Date.parse(toDay + "T00:00:00Z");
  fs.mkdirSync(root, { recursive: true });
  if (C.SEALED.has(set)) fs.writeFileSync(path.join(root, "SEALED"), "The held out year of the earlier study. Read once at the end on the rules as written.\n");
  const db = openDb(), t0 = Date.now(), others = {}, refs = {}, summary = { set, from: fromDay, to: toDay, rule: TH.rule, fingerprint: C.FINGERPRINT, coins: {}, startedAt: new Date().toISOString() };
  try {
    const silences = silencesOf(db, from - 2 * DAY, to + 2 * DAY);
    summary.silences = silences.length;
    const need = [...new Set([...coinList, "BTC", "ETH"])];
    for (const coin of need) {
      const c = F.load(db, coin, from, to);
      if (!c.b5.length) { log(`${coin}: no candles`); continue; }
      others[coin] = E.cores(c, from, to).list;
      if (coin === "BTC" || coin === "ETH") refs[coin] = E.reference(c);
    }
    fs.writeFileSync(path.join(root, "cores.json"), JSON.stringify(others));
    fs.writeFileSync(path.join(root, "silences.json"), JSON.stringify(silences));
    for (const coin of coinList) {
      if (!others[coin]) continue;
      const t1 = Date.now(), c = F.load(db, coin, from, to), ctx = E.prepare(c, from, to);
      const out = lines(ctx, others, refs[E.refCoinOf(coin)] || null, silences), file = path.join(root, `days-${coin}.jsonl`);
      fs.writeFileSync(file + ".tmp", out.map((x) => JSON.stringify(x)).join("\n") + (out.length ? "\n" : ""));
      fs.renameSync(file + ".tmp", file);
      const n = {};
      for (const x of out) { const k = x.state + (x.why ? `: ${x.why}${x.which ? " " + x.which : ""}` : ""); n[k] = (n[k] || 0) + 1; }
      summary.coins[coin] = { days: out.length, states: n, seconds: Math.round((Date.now() - t1) / 100) / 10 };
      log(`${coin}: ${out.length} days ${JSON.stringify(n)} in ${summary.coins[coin].seconds}s`);
    }
  } finally { db.close(); }
  summary.seconds = Math.round((Date.now() - t0) / 100) / 10;
  summary.commit = (() => { try { return require("child_process").execSync("git rev-parse --short HEAD", { cwd: __dirname, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { return null; } })();
  fs.writeFileSync(path.join(root, "summary.json"), JSON.stringify(summary, null, 1));
  return summary;
}

function main() {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const coinsArg = opt("--coins"), fromArg = opt("--from"), toArg = opt("--to"), set = args[0];
  if (!C.SETS[set]) { console.error("usage: node events.js <discovery|heldout|checkEth|checkAtom> [--coins A,B] [--from D --to D]"); process.exit(2); }
  const [from, to] = [fromArg || C.SETS[set][0], toArg || C.SETS[set][1]];
  const coinList = coinsArg ? coinsArg.split(",") : set === "checkEth" ? ["ETH"] : set === "checkAtom" ? ["ATOM"] : M.WATCHLIST;
  const s = run(set, coinList, from, to);
  console.log(`${set} ${from} to ${to}: ${s.seconds}s`);
}

if (require.main === module) main();
module.exports = { dayState, dayLine, lines, addReadings, prevWeek, pushOf, silenceIn, run };
