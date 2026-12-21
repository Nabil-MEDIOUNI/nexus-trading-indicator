// The reader of a setup's conditions (docs/simulator-design.md, From a line to a condition). A setup is data, never code:
// steps in order, each a list of checks over the facts of tools/rule-kit.js, then three levels and the checks that call it
// off. One reader for the check, the backtest and Live: it walks the 5m closes of a market and carries where it stands
// from close to close, its memory rebuilt from the candles alone, so a run cut at any moment equals the whole run up to
// that moment (tests/condition-reader.test.js).
//
//   const R = require("./condition-reader.js");
//   R.problems(setup)                 what is wrong with a setup, in plain words ([] when nothing is)
//   R.run(handle, setup, { from, to }) -> { events, state }
//   R.run(handle, idea, { from, to, windowsOnly: true }) -> { events: [{ kind: "window", t, known, kept }], state }
//     an idea's windows (PLAN.md Chapter 3): its steps only, no entry, stop or target, no side needed. A window opens at
//     the close its last step holds, one a market a Berlin day. The backtest and Live never pass it
//     An idea may say `once`: a ref whose value names its window, one window a value (one a leg: the leg's moment),
//     instead of one a day (plan-additions A1, how often)
//   R.run(handle, setup, { from, to, near: { min } | { atr } })   also a near event (below)
//     events  in order: { kind: "forming", t, known, plan, entry, stop, target, endsBy, atMarket? }
//                       { kind: "near", t, known, plan, distance, atr, minutes } (only with `near`)
//                       { kind: "entry", t (the fill minute), known, plan, price }
//                       { kind: "cancel", t, known, plan, why: "cancel" | "day" }
//     state   what the reader remembers at `to`: the step it waits on, what its steps kept, the plan that stands
//
// A setup:
//   side      "long" | "short"
//   bind      { windows: the windows a step may pass in (rule-kit kzOf names), weekdays: 1 Monday to 7 Sunday, Berlin }
//   steps     [{ checks: [check], wait: closes it may wait after the step before (none: no limit), keep: { name: ref } }]
//             One step a close, each at a later close than the one before. The last step forms the plan
//   entry, stop, target   a level: { ref, pct } (a price and at most one offset in percent of it), the target also { r }
//             (that many times the risk from the entry). The entry also { at: "close" }: at the forming close. Or
//             { ref: a leg, fib: ratio }: the leg's end plus ratio times its start minus its end, as the fib tool draws
//             it (0 the leg's end, 1 its start, 0.5 its half, -0.236 the extension beyond its end)
//   cancel    [check]: any of them true at a 5m close after the forming calls the plan off. A fill in a minute before that
//             close comes first
// A check:    { ref, is } | { ref, isnt } | { ref, exists } | { ref, within: ms } | { ref, op: ">" "<" ">=" "<=", than }
//             `than` a number or a ref. At most one number a check. { any: [check] }: one of them holds ("either one")
// By side:    wherever a field, a `where` value or a compared value goes, { long: a, short: b } is a on a buy and b on a
//             sell (the stop beyond the leg: its low on a buy, its high on a sell. A break in the trade's direction)
// An entry line may also bring steps: they come last, after the context's and the point of interest's (a trigger)
// A ref:      { fact } (t, session, price) | { tf, fact } (a timeframe's fact, its `field` of an object, or the first item
//             of a list that matches `where`) | { kept, field } (what an earlier step kept). The leg also at a chosen
//             pivot length: { tf, fact: "leg", kind: "swing" | "internal", pivot: candles } (plan-additions A2)
// A plan whose entry is already through the price at its forming close (a buy limit at or above the close) is a market
// plan: `atMarket`, it fills at the next minute and nothing can warn before it. `endsBy` is the latest it stands: the first
// close of a later Berlin day inside the windows, where it is read again (a fill or a cancel ends it sooner).
// Near (the trader's setting, docs: FORMING): at a minute's close while a plan stands and the price is still on its side of
// the entry, within `min` minutes of travel (the distance over the last 12 5m candles' mean range a minute) or within `atr`
// times the ATR of the 5m (the mean true range of the last 14), both from the 5m candles closed by that minute, the reader
// says `near` once a plan, at that minute's close. The 1m candles are read where they exist, so a warning never waits for
// the 5m close (autolab/questioner/forming.md). Without them, at the 5m close. A run cut between two closes reads the
// minutes closed by its cut. Never after its fill, never for a market plan. A setting the trader gives, never a part of
// the setup: the same plans and fills with or without it
// A fill happens only when the price trades through the entry: a buy when a minute's low goes under it, at the lower of
// that minute's open and the entry. A plan that still stands at the first close of the next Berlin day inside the windows
// is called off there and forms again as a new plan, its levels read again from what its steps kept.
"use strict";
const K = require("./rule-kit.js");
const F = require("./fact-catalogue.js");

const OPS = { ">": (a, b) => a > b, "<": (a, b) => a < b, ">=": (a, b) => a >= b, "<=": (a, b) => a <= b };
const FACT = Object.fromEntries(F.FACTS.map((f) => [f.name, f]));
const TOP = ["t", "session", "price", "day", "weekly"];

const berlin = K.berlin; // the Berlin day a close belongs to, and its weekday (tools/rule-kit.js)

// ---------------------------------------------------------------- the format
// { long, short }: one value a side, the setup's own read at the close. Anything else is the value itself
const isSide = (x) => !!x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).length === 2 && "long" in x && "short" in x;
const bySide = (x, side) => (isSide(x) ? x[side] : x);
function refProblems(ref, where, kept) {
  if (!ref || typeof ref !== "object") return [`${where}: a reference is missing`];
  // another idea (plan-additions A1, shape 4): its last window by the close read at, `at` its moment
  if ("idea" in ref) {
    if (ref.field !== "at") return [`${where}: an idea inside a condition gives "at", the moment of its last window`];
    return problems(ref.idea, [], { windowsOnly: true }).map((x) => `${where}, the idea inside: ${x}`);
  }
  if ("kept" in ref) return kept.has(ref.kept) ? [] : [`${where}: "${ref.kept}" is not kept by an earlier step`];
  const f = FACT[ref.fact];
  if (!f) return [`${where}: "${ref.fact}" is not a fact the system knows`];
  if (TOP.includes(ref.fact)) {
    if (ref.tf) return [`${where}: ${ref.fact} has no timeframe`];
    const tops = isSide(ref.field) ? [ref.field.long, ref.field.short] : [ref.field];
    if (f.fields && tops.some((x) => !(x in f.fields))) return [`${where}: ${ref.fact} gives ${Object.keys(f.fields).join(", ")}`];
    return [];
  }
  if (!F.TIMEFRAMES.includes(ref.tf)) return [`${where}: "${ref.tf}" is not a timeframe the system reads`];
  if (("kind" in ref || "pivot" in ref) && ref.fact !== "leg") return [`${where}: only the leg takes a kind and a pivot length`];
  if ("kind" in ref && !["swing", "internal"].includes(ref.kind)) return [`${where}: a leg is a swing leg or an internal leg`];
  if ("pivot" in ref && !(Number.isInteger(ref.pivot) && ref.pivot >= 2 && ref.pivot <= 50)) return [`${where}: a pivot length is a whole number of candles from 2 to 50`];
  if (f.only && !f.only.includes(ref.tf)) return [`${where}: ${ref.fact} is given on ${f.only.join(" and ")} only`];
  const out = [];
  for (const fl of isSide(ref.field) ? [ref.field.long, ref.field.short] : ref.field != null ? [ref.field] : []) if (!(f.fields && fl in f.fields)) out.push(`${where}: ${ref.fact} has no "${fl}"`);
  for (const [k, v] of Object.entries(ref.where || {})) {
    if (!(f.fields && k in f.fields)) out.push(`${where}: ${ref.fact} has no "${k}"`);
    else for (const one of isSide(v) ? [v.long, v.short] : [v]) if (f.values && f.values[k] && !f.values[k].includes(one)) out.push(`${where}: "${one}" is not a ${k} of ${ref.fact}`);
  }
  return out;
}
// the value an "is" or "isnt" names: one the fact can give (c16-s12, random searches: a session named "Tokyo" or a
// direction of "7m" ran and never matched, so an idea with a slip looked like an idea that never happens)
const DIRECTION = [1, -1, 0];
function valueProblems(ref, v, where) {
  if (!ref || "idea" in ref || "kept" in ref) return [];
  const f = FACT[ref.fact];
  for (const one of isSide(v) ? [v.long, v.short] : [v]) {
    if (!(typeof one === "string" || Number.isFinite(one) || typeof one === "boolean")) return [`${where}: "is" names one value`];
    for (const fl of isSide(ref.field) ? [ref.field.long, ref.field.short] : [ref.field]) {
      // the catalogue says what each field gives: a price, a moment, a percent, a direction or a word
      const kind = fl != null ? f.fields && f.fields[fl] : f.gives, name = `${ref.fact}${fl != null ? ` ${fl}` : ""}`;
      if (fl == null && !f.gives && f.fields) return [`${where}: ${ref.fact} has several values, "is" names one of them: ${Object.keys(f.fields).join(", ")}`];
      const words = fl != null ? f.values && !Array.isArray(f.values) && f.values[fl] : Array.isArray(f.values) && f.values;
      const can = kind === "direction" ? DIRECTION : words || null;
      if (can && !can.includes(one)) return [`${where}: ${name} is one of ${can.map((x) => WINDOW_NAMES[x] || DIRS[x] || x).join(", ")}`];
      if (["price", "moment", "percent"].includes(kind) && !Number.isFinite(one)) return [`${where}: ${name} is a number`];
    }
  }
  return [];
}
function checkProblems(c, where, kept) {
  if (!c || typeof c !== "object") return [`${where}: a check is missing`];
  if ("any" in c) {
    if (!Array.isArray(c.any) || c.any.length < 2) return [`${where}: "either one" is two checks or more`];
    return c.any.flatMap((x) => checkProblems(x, where, kept));
  }
  const kinds = ["is", "isnt", "exists", "within", "op"].filter((k) => k in c);
  if (kinds.length !== 1) return [`${where}: a check says one thing: is, isnt, exists, within or a comparison`];
  const out = refProblems(c.ref, where, kept);
  for (const k of ["is", "isnt"]) if (k in c && !out.length) out.push(...valueProblems(c.ref, c[k], where));
  if ("op" in c) { // the key, not its value: an "op" of null was let through and broke the reading (c16-s12)
    if (!Object.hasOwn(OPS, c.op)) out.push(`${where}: "${c.op}" is not a comparison`);
    // a compared value may differ by side, as the header says: each side is checked as its own value
    for (const than of isSide(c.than) ? [c.than.long, c.than.short] : [c.than]) {
      if (typeof than === "number") { if (!Number.isFinite(than)) out.push(`${where}: the number is not a number`); }
      else out.push(...refProblems(than, where, kept));
    }
  }
  if ("within" in c && !(Number.isFinite(c.within) && c.within > 0)) out.push(`${where}: within takes a time in ms`);
  // within reads a moment: on a whole record or a price it never holds, so it is refused (c16-s02, the same hole as c16-s12)
  if ("within" in c && !out.length && c.ref && !("kept" in c.ref) && !("idea" in c.ref)) {
    const f = FACT[c.ref.fact], fl = isSide(c.ref.field) ? c.ref.field.long : c.ref.field;
    const gives = fl != null ? f.fields && f.fields[fl] : f.gives;
    if (gives !== "moment") out.push(`${where}: within reads a moment: ${c.ref.fact}${f.fields && Object.values(f.fields).includes("moment") ? `'s ${Object.keys(f.fields).find((k) => f.fields[k] === "moment")}` : " gives none"}`);
  }
  return out;
}
function levelProblems(l, name, kept, isTarget) {
  if (!l || typeof l !== "object") return [`the ${name} is missing`];
  if (name === "entry" && l.at === "close" && Object.keys(l).length === 1) return [];
  if ("fib" in l) {
    const fibs = isSide(l.fib) ? [l.fib.long, l.fib.short] : [l.fib];
    if (Object.keys(l).length !== 2 || !fibs.every(Number.isFinite)) return [`the ${name}: a leg and one fib ratio`];
    const r = l.ref || {};
    if (!("kept" in r) && r.fact !== "leg") return [`the ${name}: a fib ratio is of a leg`];
    if (r.field != null) return [`the ${name}: a fib ratio is of the whole leg, not its ${r.field}`];
    return refProblems(r, `the ${name}`, kept);
  }
  const ways = ["pct", "r"].filter((k) => k in l);
  if (isTarget && "r" in l) return Object.keys(l).length === 1 && Number.isFinite(l.r) && l.r > 0 ? [] : [`the ${name}: one number, the R it is from the entry`];
  if (ways.length > 1 || "r" in l) return [`the ${name}: one price and at most one offset`];
  if ("pct" in l && !Number.isFinite(l.pct)) return [`the ${name}: the offset is not a number`];
  return refProblems(l.ref, `the ${name}`, kept);
}
function problems(s, known = [], { windowsOnly = false } = {}) {
  if (!s || typeof s !== "object") return ["a setup is missing"];
  const out = [];
  if (!(windowsOnly && s.side == null) && !["long", "short"].includes(s.side)) out.push("a setup buys or sells");
  const b = s.bind || {};
  if (!Array.isArray(b.windows) || !b.windows.length || b.windows.some((w) => !F.WINDOWS.includes(w))) out.push("its windows are not windows of the day");
  if (!Array.isArray(b.weekdays) || !b.weekdays.length || b.weekdays.some((d) => !(Number.isInteger(d) && d >= 1 && d <= 7))) out.push("its weekdays are not 1 to 7");
  if (!Array.isArray(s.steps) || !s.steps.length) out.push("a setup has at least one step");
  const kept = new Set(known);
  const steps = Array.isArray(s.steps) ? s.steps : []; // steps that are not a list are refused above, never walked (c16-s12)
  steps.forEach((st, i) => {
    const where = `step ${i + 1}`;
    if (!st || !Array.isArray(st.checks) || !st.checks.length) { out.push(`${where}: a step has at least one check`); return; }
    if (st.wait != null && !(Number.isInteger(st.wait) && st.wait > 0)) out.push(`${where}: it waits a whole number of closes`);
    for (const c of st.checks) out.push(...checkProblems(c, where, kept));
    for (const [name, ref] of Object.entries(st.keep || {})) { out.push(...refProblems(ref, `${where}, what it keeps`, kept)); kept.add(name); }
  });
  if (windowsOnly && s.once != null) out.push(...("idea" in (s.once || {}) ? ["what names its window: an idea inside a condition goes in a check"] : refProblems(s.once, "what names its window", kept)));
  for (const [i, st] of steps.entries()) for (const ref of Object.values((st && st.keep) || {})) if (ref && "idea" in ref) out.push(`step ${i + 1}, what it keeps: an idea inside a condition goes in a check`);
  if (windowsOnly) return out; // an idea's windows: its steps, nothing after them
  out.push(...levelProblems(s.entry, "entry", kept), ...levelProblems(s.stop, "stop", kept), ...levelProblems(s.target, "target", kept, true));
  if (!Array.isArray(s.cancel)) out.push("what calls it off is a list, empty or not");
  else for (const c of s.cancel) out.push(...checkProblems(c, "what calls it off", kept));
  return out;
}

// ---------------------------------------------------------------- reading
const matches = (item, where, side) => !where || Object.entries(where).every(([k, v]) => item[k] === bySide(v, side));
function value(ref0, chart, kept, side) {
  if ("idea" in ref0) { const w = chart.ideaAt ? chart.ideaAt(ref0.idea) : null; return w == null ? null : w; }
  const ref = isSide(ref0.field) ? { ...ref0, field: ref0.field[side] } : ref0;
  if ("kept" in ref) { const k = kept[ref.kept]; return k == null ? null : ref.field != null ? (k[ref.field] ?? null) : k; }
  if (TOP.includes(ref.fact)) {
    const x = chart[ref.fact];
    return x != null && ref.field != null && typeof x === "object" ? (x[ref.field] ?? null) : (x ?? null);
  }
  const f = chart.tf[ref.tf];
  if (!f) return null;
  const x = ref.fact === "leg" && ("kind" in ref || "pivot" in ref) && chart.legAt ? chart.legAt(ref.tf, ref.kind, ref.pivot || F.pivotOf(ref.tf)) : f[ref.fact];
  if (Array.isArray(x)) { const item = x.find((it) => matches(it, ref.where, side)); return item == null ? null : ref.field != null ? (item[ref.field] ?? null) : item; }
  if (x && typeof x === "object") return ref.field != null ? (x[ref.field] ?? null) : x;
  return x ?? null;
}
function holds(c, chart, kept, side) {
  if ("any" in c) return c.any.some((x) => holds(x, chart, kept, side));
  const v = value(c.ref, chart, kept, side);
  if ("exists" in c) return (v != null) === !!c.exists;
  if (v == null) return false;
  if ("is" in c) return v === bySide(c.is, side);
  if ("isnt" in c) return v !== bySide(c.isnt, side);
  if ("within" in c) return typeof v === "number" && chart.t - v <= c.within;
  const than = bySide(c.than, side);
  const w = typeof than === "number" ? than : value(than, chart, kept, side);
  return typeof v === "number" && typeof w === "number" && OPS[c.op](v, w);
}
function level(l, chart, kept, side) {
  if (l.at === "close") return chart.price;
  if ("fib" in l) {
    const leg = value(l.ref, chart, kept, side);
    if (!leg || typeof leg !== "object" || !Number.isFinite(leg.high) || !Number.isFinite(leg.low)) return null;
    const end = leg.dir === 1 ? leg.high : leg.low, start = leg.dir === 1 ? leg.low : leg.high;
    return end + bySide(l.fib, side) * (start - end);
  }
  const p = value(l.ref, chart, kept, side);
  return typeof p === "number" ? p * (1 + (l.pct || 0) / 100) : null;
}
// the three levels of a plan formed at this close, or null when they make no trade (a stop or a target on the wrong side)
function levels(s, chart, kept) {
  const dir = s.side === "long" ? 1 : -1, entry = level(s.entry, chart, kept, s.side), stop = level(s.stop, chart, kept, s.side);
  if (entry == null || stop == null || !(dir * (entry - stop) > 0)) return null;
  const target = "r" in s.target ? entry + dir * s.target.r * Math.abs(entry - stop) : level(s.target, chart, kept, s.side);
  if (target == null || !(dir * (target - entry) > 0)) return null;
  // a limit that is already through the price is a market order: it fills at once, no warning can come before it
  return { entry, stop, target, ...(chart.price != null && !(dir * (chart.price - entry) > 0) ? { atMarket: true } : {}) };
}

// ---------------------------------------------------------------- near
const ATR_N = 14, TRAVEL_N = 12, MIN = 60000, M5 = 5 * MIN, HOUR = 3600000, DAY = 86400000;
// the trader's near setting as the reader takes it: { min } or { atr }, a positive number, else null (no near event)
function nearSetting(x) {
  if (!x || typeof x !== "object") return null;
  if (Number.isFinite(x.min) && x.min > 0) return { min: x.min };
  if (Number.isFinite(x.atr) && x.atr > 0) return { atr: x.atr };
  return null;
}
// how far a close stands from an entry on the plan's side: the price distance, in ATR of the 5m, in minutes of travel
function distanceOf(h, t, price, entry, dir) {
  const bars = K.recent(h, t, ATR_N + 1);
  if (bars.length < 2 || price == null) return null;
  let tr = 0;
  for (let i = 1; i < bars.length; i++) { const b = bars[i], c = bars[i - 1].close; tr += Math.max(b.high - b.low, Math.abs(b.high - c), Math.abs(b.low - c)); }
  const atr = tr / (bars.length - 1), last = bars.slice(-TRAVEL_N), perMin = last.reduce((a, b) => a + (b.high - b.low), 0) / last.length / 5;
  const distance = dir * (price - entry);
  return { distance, atr: atr > 0 ? distance / atr : null, minutes: perMin > 0 ? distance / perMin : null };
}
// the latest a plan formed at t stands: the first 5m close of a later Berlin day that is inside the setup's windows
function endsByOf(s, t) {
  const day = berlin(t).day, windows = new Set(s.bind.windows), weekdays = new Set(s.bind.weekdays);
  let x = Math.max(Math.ceil(t / M5) * M5, Math.floor(((day + 1) * DAY - 2 * HOUR) / M5) * M5);
  for (let i = 0; i < 9 * 288; i++, x += M5) {
    const b = berlin(x);
    if (b.day !== day && windows.has(K.kzOf(x)) && weekdays.has(b.weekday)) return x;
  }
  return null;
}

function run(h, s, { from, to, formingsOnly = false, windowsOnly = false, near: nearRaw = null }) {
  const near = nearSetting(nearRaw);
  const bad = problems(s, [], { windowsOnly });
  if (bad.length) throw new Error(`the setup cannot be read: ${bad.join(". ")}`);
  if (to > K.capOf(h)) throw new Error("nothing may be read after the moment it is read at");
  const side = s.side || "long", dir = side === "long" ? 1 : -1, windows = new Set(s.bind.windows), weekdays = new Set(s.bind.weekdays);
  const state = { step: 0, since: null, kept: {}, plan: null, n: 0 };
  const events = [];
  let prev = null, index = -1;
  // the ideas named inside it (shape 4), each read once over the span on its own handle, two days warm. Its windows are
  // the same cut at any close (tests/condition-reader.test.js), so the last one at or before a close is known there
  const inner = new Map();
  const walk = (x) => { if (!x || typeof x !== "object") return; if (x.ref && x.ref.idea) { const k = JSON.stringify(x.ref.idea); if (!inner.has(k)) inner.set(k, run(K.fork(h), x.ref.idea, { from: from - 2 * 86400000, to, windowsOnly: true }).events.map((e) => e.t)); } for (const v of Object.values(x)) if (typeof v === "object") walk(v); };
  walk({ steps: s.steps, cancel: s.cancel || [] });
  const ideaAt = (idea, t) => { const ts = inner.get(JSON.stringify(idea)) || []; let lo = 0, hi = ts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ts[m] <= t) lo = m + 1; else hi = m; } return lo ? ts[lo - 1] : null; };
  const reset = () => { state.step = 0; state.since = null; state.kept = {}; };
  let lastDay = null; // windowsOnly: the Berlin day of its last window, one a day
  const form = (t, chart, again) => {
    if (windowsOnly) {
      const named = s.once ? value(s.once, chart, state.kept, side) : null;
      const day = s.once ? JSON.stringify(named) : berlin(t).day;
      // a value known before this reading began (a leg found before it) is an earlier reading's window, never this
      // one's: a reading started mid leg opens none for it (the review of Chapter 3, H3: Live and the scout agree)
      if (s.once && typeof named === "number" && named < from) { lastDay = day; reset(); return true; }
      if (day !== lastDay) { lastDay = day; events.push({ kind: "window", t, known: t, kept: JSON.parse(JSON.stringify(state.kept)) }); }
      reset();
      return true;
    }
    const lv = levels(s, chart, state.kept);
    if (!lv) { reset(); return false; }
    state.n += 1;
    state.plan = { id: `${t}-${state.n}`, at: t, day: berlin(t).day, ...lv };
    if (formingsOnly) { events.push({ kind: "forming", t, known: t, plan: state.plan.id, ...lv, ...(again ? { again: true } : {}) }); state.plan = null; reset(); return true; } // the count: where it would have appeared, never what came after
    events.push({ kind: "forming", t, known: t, plan: state.plan.id, ...lv, endsBy: endsByOf(s, t), ...(again ? { again: true } : {}) });
    if (s.entry.at === "close") { events.push({ kind: "entry", t, known: t, plan: state.plan.id, price: lv.entry }); state.plan = null; reset(); return true; }
    nearCheck(t, chart.price);
    return true;
  };
  // the near event: once a plan, while it stands, never for a market plan
  const within = (x) => (near.atr != null ? x.atr != null && x.atr <= near.atr : x.minutes != null && x.minutes <= near.min);
  const waitsNear = () => !!(near && state.plan && state.plan.near == null && !state.plan.atMarket);
  const nearCheck = (t, price) => {
    const p = state.plan;
    if (!waitsNear()) return;
    const x = distanceOf(h, t, price, p.entry, dir);
    if (!x || !(x.distance > 0)) return;
    if (within(x)) {
      p.near = t;
      events.push({ kind: "near", t, known: t, plan: p.id, ...x });
    }
  };
  // the minutes of a plan that waits on its near, each read at its close, before `end` (a 5m close, or the cut) and
  // before the minute that fills it
  const nearMinutes = (mins, end) => {
    for (const m of mins) {
      if (!waitsNear() || m.t + MIN > end || (dir > 0 ? m.l < state.plan.entry : m.h > state.plan.entry)) return;
      nearCheck(m.t + MIN, m.c);
    }
  };
  // can a minute of this candle be near: its farthest reach toward the entry, read with the candles closed before it
  // (each minute closed inside it reads those). Its minutes' closes are never nearer than its reach, so none of them is
  // near when the reach is not. Only a candle that can be is read minute by minute
  const mayBeNear = (t, bar) => {
    if (!waitsNear()) return false;
    const reachPx = dir > 0 ? bar.low : bar.high, x = distanceOf(h, t - 1, reachPx, state.plan.entry, dir);
    return !!x && (!(x.distance > 0) || within(x));
  };
  for (const { t, bar } of K.closes(h, from, to)) {
    index += 1;
    const b = berlin(t), bound = windows.has(K.kzOf(t)) && weekdays.has(b.weekday);
    if (!state.plan && !bound) { prev = t; continue; }
    const chart = K.at(h, t); // also moves the kit's cursor: the minutes up to this close may be read
    if (inner.size) Object.defineProperty(chart, "ideaAt", { value: (idea) => ideaAt(idea, t), enumerable: false });
    if (state.plan) {
      const p = state.plan, a = Math.max(prev ?? p.at, p.at);
      // a 5m candle is its own minutes: its minutes are read only when the candle itself trades through the entry, or
      // when one of them can be near
      const through = dir > 0 ? bar.low < p.entry : bar.high > p.entry, maybe = mayBeNear(t, bar);
      const mins = through || maybe ? K.minutes(h, a, t).filter((m) => m.t >= a && m.t < t) : [];
      if (maybe) nearMinutes(mins, t - MIN); // the candle's last minute closes with it: read at the close below
      const fill = through ? mins.find((m) => (dir > 0 ? m.l < p.entry : m.h > p.entry)) : null;
      if (fill) {
        events.push({ kind: "entry", t: fill.t, known: t, plan: p.id, price: dir > 0 ? Math.min(fill.o, p.entry) : Math.max(fill.o, p.entry) });
        state.plan = null; reset();
      } else if (s.cancel.some((c) => holds(c, chart, state.kept, side))) {
        events.push({ kind: "cancel", t, known: t, plan: p.id, why: "cancel" });
        state.plan = null; reset();
      } else if (bound && b.day !== p.day) {
        events.push({ kind: "cancel", t, known: t, plan: p.id, why: "day" });
        state.plan = null;
        form(t, chart, true);
      }
      if (state.plan) nearCheck(t, chart.price);
      if (state.plan || !bound) { prev = t; continue; }
      if (events.length && events[events.length - 1].known === t) { prev = t; continue; } // one thing a close
    }
    // the steps, one a close: the waiting one, or the first again when the wait ran out
    if (state.step > 0 && s.steps[state.step].wait != null && index - state.since > s.steps[state.step].wait) reset();
    const st = s.steps[state.step];
    if (st.checks.every((c) => holds(c, chart, state.kept, side))) {
      for (const [name, ref] of Object.entries(st.keep || {})) state.kept[name] = value(ref, chart, state.kept, side);
      if (state.step === s.steps.length - 1) form(t, chart, false);
      else { state.step += 1; state.since = index; }
    }
    prev = t;
  }
  // a run cut between two closes: the minutes closed by the cut, for the near warning of the plan that stands
  if (waitsNear()) {
    const a = Math.max(prev ?? state.plan.at, state.plan.at);
    if (to > a) { K.reach(h, to); nearMinutes(K.minutes(h, a, to).filter((m) => m.t >= a), to); }
  }
  return { events, state: JSON.parse(JSON.stringify(state)) };
}

// ---------------------------------------------------------------- said back in plain words
// The page says a condition back from its data, word for word the same each time: never Claude's words
const NAMES = {
  t: "the time", session: "the window", price: "the price", day: "the day", weekly: "the weekly structure",
  swingBias: "swing direction", internal: "direction of the last CHoCH or BOS", ema: "EMA state", lastBreak: "last CHoCH or BOS",
  swings: "swing", gaps: "gap", taken: "level taken", equal: "equal level", open: "level not taken yet", sessions: "session",
  candle: "last candle", leg: "last leg", liquidity: "liquidity level", emaPrices: "EMAs", biasSince: "moment the swing direction last changed",
};
const FIELDS = { prevHigh: "previous day's high", prevLow: "previous day's low", at: "time", of: "session's start", lo: "bottom", hi: "top", half: "half", dir: "direction" };
const DIRS = { 1: "up", "-1": "down", 0: "neither" };
const WINDOW_NAMES = { Asia: "Asia", London: "London", Out1: "After London", NYAM: "NY AM", Out2: "NY midday", NYPM: "NY PM", Out3: "After NY PM" }; // the page's names
// a field or a value a side, said for both: "its low on a buy and its high on a sell"
const fieldName = (f) => FIELDS[f] || f;
// the same thing on both sides is said once: "up", never "up on a buy and up on a sell"
const once = (x) => (isSide(x) && x.long === x.short ? x.long : x);
const refOnce = (r) => (r ? { ...r, ...("field" in r && { field: once(r.field) }), ...(r.where && { where: Object.fromEntries(Object.entries(r.where).map(([k, v]) => [k, once(v)])) }) } : r);
// a ref whose `where` names another value on each side, read for one side: its two readings are said apart
const twoSided = (r) => !!r && !!r.where && Object.values(r.where).some((v) => isSide(v));
const refFor = (r, side) => ({ ...r, ...(r.where && { where: Object.fromEntries(Object.entries(r.where).map(([k, v]) => [k, bySide(v, side)])) }), ...("field" in r && { field: bySide(r.field, side) }) });
const bothSides = (sayIt, r) => `${sayIt(refFor(r, "long"))} on a buy and ${sayIt(refFor(r, "short"))} on a sell`;
function sayRef(ref) {
  if (!ref) return "";
  const r = refOnce(ref);
  if (twoSided(r)) return bothSides(sayRef, r);
  if ("kept" in r && isSide(r.field)) return bothSides(sayRef, r);
  if (isSide(r.field)) return `${sayRef({ ...r, field: null })}, its ${fieldName(r.field.long)} on a buy and its ${fieldName(r.field.short)} on a sell`;
  if ("kept" in r) return r.field ? `the ${FIELDS[r.field] || r.field} of ${r.kept}` : r.kept;
  if (TOP.includes(r.fact)) return r.field ? `${r.fact === "day" ? "the" : "the weekly"} ${FIELDS[r.field] || r.field}`.replace("the weekly swingBias", "the weekly swing direction").replace("the weekly internal", "the weekly direction of the last CHoCH or BOS").replace("the high", "today's high").replace("the low", "today's low") : NAMES[r.fact];
  const w = r.where || {}, named = [w.key, w.side, w.label, w.kind, r.fact === "leg" && r.kind === "internal" ? "internal" : null].filter(Boolean).join(" ");
  const pivot = r.fact === "leg" && r.pivot ? ` at a pivot length of ${r.pivot}` : "";
  const what = `the ${r.tf} ${named ? `${named} ` : ""}${NAMES[r.fact] || r.fact}${pivot}`;
  return r.field ? `${what}, its ${FIELDS[r.field] || r.field}` : what;
}
const sayValue = (v, r) => (isSide(v) && once(v) !== v ? sayValue(v.long, r) : isSide(v) ? (v.long === 1 && v.short === -1 ? "the trade's direction" : `${sayValue(v.long, r)} on a buy and ${sayValue(v.short, r)} on a sell`) : typeof v === "number" && r && !("kept" in r) && ["swingBias", "internal", "ema"].includes(r.fact) ? DIRS[v] : r && r.fact === "session" ? WINDOW_NAMES[v] || String(v) : String(v));
const OP_WORDS = { ">": "above", "<": "below", ">=": "at or above", "<=": "at or below" };
// an either one inside an either one is one longer either one: said once, never "or either"
const anyParts = (c) => ("any" in c ? c.any.flatMap(anyParts) : [c]);
function sayCheck(c) {
  if ("any" in c) return `either ${anyParts(c).map(sayCheck).join(", or ")}`;
  if (twoSided(refOnce(c.ref))) return bothSides((ref) => sayCheck({ ...c, ref }), refOnce(c.ref));
  const a = sayRef(c.ref);
  if ("exists" in c) {
    const r = refOnce(c.ref) || {}, w = r.where || {}, lvl = r.tf && [w.key, w.side].filter(Boolean).join(" ");
    if (r.fact === "taken" && lvl) return c.exists ? `the ${r.tf} ${lvl} was taken` : `the ${r.tf} ${lvl} was not taken`;
    if (r.fact === "open" && lvl) return c.exists ? `the ${r.tf} ${lvl} is not taken yet` : `the ${r.tf} ${lvl} is taken`;
    return c.exists ? `there is ${a.replace(/^the /, r.fact === "gaps" || r.fact === "swings" ? "a " : "the ")}` : `there is no ${a.replace(/^the /, "")}`;
  }
  if ("is" in c) return `${a} is ${sayValue(c.is, c.ref)}`;
  if ("isnt" in c) return `${a} is not ${sayValue(c.isnt, c.ref)}`;
  if ("within" in c) return `${a} was in the last ${Math.round(c.within / 60000)} minutes`;
  const than = once(c.than);
  const sayThan = (x) => (typeof x === "number" ? String(x) : sayRef(x));
  if (isSide(than)) return `${a} is ${OP_WORDS[c.op]} ${sayThan(than.long)} on a buy and ${sayThan(than.short)} on a sell`;
  return `${a} is ${OP_WORDS[c.op]} ${sayThan(than)}`;
}
function sayLevel(l, name) {
  if (!l) return "";
  if (l.at === "close") return `The ${name} is the price at the close it forms.`;
  if ("r" in l) return `The ${name} is ${l.r}R from the entry.`;
  if ("fib" in l) {
    // "the 0.5 level of the 1h leg", a ratio a side when the two differ
    const word = isSide(l.fib) && l.fib.long !== l.fib.short ? `the ${l.fib.long} level on a buy and the ${l.fib.short} level on a sell` : `the ${isSide(l.fib) ? l.fib.long : l.fib} level`;
    return `The ${name} is ${word} of ${sayRef(l.ref)}.`;
  }
  const pct = l.pct ? ` ${l.pct > 0 ? "plus" : "minus"} ${Math.abs(l.pct)} percent` : "";
  return `The ${name} is ${sayRef(l.ref)}${pct}.`;
}
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
function sayStep(st, i) {
  const when = i === 0 ? "First" : st.wait != null ? `Then, within ${st.wait} closes` : "Then";
  const keep = Object.entries(st.keep || {}).map(([k, r]) => `${["taken", "open", "equal", "liquidity"].includes(r.fact) ? "That level" : sayRef(r).replace(/^the /, "That ")} is kept as ${k}`);
  return `${when}, ${st.checks.map(sayCheck).join(", and ")}${keep.length ? `. ${cap(keep.join(". "))}` : ""}.`;
}
// a whole setup, or one line's part of it: { steps } | { checks } (what calls it off) | { level, name }
function say(x) {
  if (!x) return "";
  if (x.level && x.steps) return [...x.steps.map(sayStep), sayLevel(x.level, x.name || "level")].join(" "); // an entry with its trigger
  if (x.level) return sayLevel(x.level, x.name || "level");
  if (x.checks && !x.steps) return x.checks.length ? `It is called off when ${x.checks.map(sayCheck).join(", or when ")}.` : "";
  const out = (x.steps || []).map(sayStep);
  for (const k of ["entry", "stop", "target"]) if (x[k]) out.push(sayLevel(x[k], k));
  if (x.cancel && x.cancel.length) out.push(`It is called off when ${x.cancel.map(sayCheck).join(", or when ")}.`);
  return out.join(" ");
}

// ---------------------------------------------------------------- a setup from its lines
// Each kept line's condition is one part of the setup: the context's and the point of interest's lines are steps, in the
// six parts' order and then the lines' own, the entry's, the stop's and the target's are the levels, the invalidation's
// lines what calls it off. The simulation's windows and weekdays bind it. A line the system cannot check yet adds nothing
// and is counted as a gap
// what is wrong with one line's part of a setup: steps (the context, the point of interest), a level (the entry, the stop,
// the target) or checks (the invalidation). `known`: the names the setup's other lines keep
function partProblems(part, c, known = []) {
  if (!c || typeof c !== "object") return ["a condition is missing"];
  const kept = new Set(known), out = [];
  if (part === "context" || part === "point of interest") {
    if (!Array.isArray(c.steps) || !c.steps.length) return ["a context or a point of interest is one step or more"];
    c.steps.forEach((st, i) => {
      if (!st || !Array.isArray(st.checks) || !st.checks.length) { out.push(`step ${i + 1}: a step has at least one check`); return; }
      if (st.wait != null && !(Number.isInteger(st.wait) && st.wait > 0)) out.push(`step ${i + 1}: it waits a whole number of closes`);
      for (const x of st.checks) out.push(...checkProblems(x, `step ${i + 1}`, kept));
      for (const [name, ref] of Object.entries(st.keep || {})) { out.push(...refProblems(ref, `step ${i + 1}, what it keeps`, kept)); kept.add(name); }
    });
    return out;
  }
  if (part === "invalidation") {
    if (!Array.isArray(c.checks) || !c.checks.length) return ["an invalidation is one check or more"];
    for (const x of c.checks) out.push(...checkProblems(x, "what calls it off", kept));
    return out;
  }
  if (part === "entry" && c.steps) { // a trigger: its steps, then its level
    const st = partProblems("context", { steps: c.steps }, known);
    for (const name of keeps(c)) kept.add(name);
    return [...st, ...levelProblems(c.level, part, kept, false)];
  }
  if (["entry", "stop", "target"].includes(part)) return levelProblems(c.level, part, kept, part === "target");
  return [`"${part}" is not a part of a setup`];
}
// the names a line's steps keep
const keeps = (c) => (c && c.steps ? c.steps.flatMap((st) => Object.keys(st.keep || {})) : []);

function assemble({ side, bind, lines }) {
  const steps = [], cancel = [], out = { side, bind, steps, cancel };
  const by = (part) => lines.filter((l) => l.part === part && l.condition);
  for (const part of ["context", "point of interest", "entry"]) for (const l of by(part)) steps.push(...(l.condition.steps || [])); // an entry's trigger steps come last
  for (const k of ["entry", "stop", "target"]) { const l = by(k)[0]; if (l) out[k] = l.condition.level; }
  for (const l of by("invalidation")) cancel.push(...(l.condition.checks || []));
  return out;
}

const VERSION = 1; // the reader's own version: a change of what it finds is a new number (a lock names it)

module.exports = { problems, partProblems, keeps, run, berlin, say, assemble, level, holds, value, nearSetting, distanceOf, endsByOf, VERSION };
