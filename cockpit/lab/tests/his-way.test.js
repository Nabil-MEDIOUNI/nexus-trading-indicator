// How he enters as code (lab/his-way.js) on made up markets: no later candle changes a turn, a market upside down gives the same turns
// upside down, and every order keeps his rules, checked here a second way from the raw candles.
const test = require("node:test"), assert = require("node:assert/strict");
const W = require("../his-way.js"), { market, bars, START } = require("./made-up.js");
const MIN = 60000, Q = 15 * MIN, H4 = 240 * MIN, FROM = START + 20 * 1440 * MIN;

const runs = Array.from({ length: 24 }, (_, i) => { const low = market(i * 6121 + 3, 50), b = bars(low); return { low, b, turns: W.turns({ bars: b, from: FROM }) }; });
// the average candle at a moment, and a 4H zone as the trade reads it: a tall one price stands in by the closest smaller supply inside it, else
// by its near part (24 Dec 2026). In the prices of a buy
const avg = (b, ms, t) => { let a = null, p = null; for (const c of b) { if (c.time + ms > t) break; const tr = p ? Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)) : c.high - c.low; a = a === null ? tr : (a * 13 + tr) / 14; p = c; } return a; };
const inBuy = (z, d) => (d === 1 ? { lo: z.lo, hi: z.hi } : { lo: -z.hi, hi: -z.lo });
const upAt = (z, t) => z.knownAt <= t && (z.brokenAt === null || z.brokenAt > t);
const zonesAt = (b, dir, t) => [["4h", H4], ["1h", 60 * MIN]].flatMap(([tf, ms]) => W.pauses(b[tf], ms).filter((z) => z.dir === dir && upAt(z, t)).map((z) => ({ ...z, tf })));
function readAs(z, b, e, price) {
  const d = e.dir, a = avg(b["4h"], H4, e.readAt), me = inBuy(z, d);
  if (e.whole || me.hi - me.lo <= 1.25 * a || me.lo > d * price) return { ...me, knownAt: z.knownAt };
  const small = zonesAt(b, z.dir, e.readAt).map((x) => ({ ...inBuy(x, d), knownAt: x.knownAt })).filter((x) => x.lo >= me.lo && x.hi <= me.hi && x.hi - x.lo <= 1.25 * a && x.hi >= d * e.order.entry).sort((x, y) => x.lo - y.lo)[0];
  return small || { lo: me.lo, hi: me.lo + 0.5 * a, knownAt: z.knownAt };
}
const orders = runs.flatMap((r) => r.turns.filter((e) => e.order));

test("the markets hold orders of both sides, and each reason to skip", () => {
  assert.ok(orders.length > 40, `${orders.length} orders`);
  assert.deepEqual([...new Set(orders.map((o) => o.dir))].sort(), [-1, 1]);
  const why = new Set(runs.flatMap((r) => r.turns.map((e) => e.why)));
  for (const w of ["no place", "hours", "under 1R", "against the 4H, yesterday's level not taken", "the hour has not closed back over the level"]) assert.ok(why.has(w), w);
});

test("a turn known at its close never changes when later candles come", () => {
  for (const { low, turns } of runs) for (const e of [...turns.slice(0, 2), ...turns.filter((x) => x.order).slice(0, 2)]) {
    assert.deepEqual(W.turns({ bars: bars(low.filter((c) => c.time + Q <= e.t)), from: FROM }), turns.filter((x) => x.t <= e.t));
  }
});

test("a market upside down gives the same turns upside down", () => {
  for (const { low, b } of runs.slice(0, 10)) {
    const use = { gap: 0 }, turns = W.turns({ bars: b, from: FROM, use }); // the smallest gap is a part of the price, and the price is another one here
    const up = W.turns({ bars: bars(low.map((c) => ({ ...c, open: 2048 - c.open, high: 2048 - c.low, low: 2048 - c.high, close: 2048 - c.close }))), from: FROM, use });
    const key = (e, d) => [e.t, d * e.dir, e.kind, e.why].join();
    assert.deepEqual(up.map((e) => key(e, -1)).sort(), turns.map((e) => key(e, 1)).sort());
    for (const e of turns.filter((x) => x.order)) {
      const u = up.find((x) => x.t === e.t && x.dir === -e.dir && x.order);
      for (const k of ["entry", "stop", "target"]) assert.ok(Math.abs(2048 - u.order[k] - e.order[k]) < 1e-6);
    }
  }
});

test("every order kept his rules", () => {
  for (const { low, b, turns } of runs) for (const e of turns.filter((x) => x.order)) {
    assert.equal(e.nexus.kind, "choch", "an order only after what Nexus calls a CHoCH"); assert.equal(e.line, e.nexus.level);
    const d = e.dir, p = (x) => d * x, { entry, stop, target, r } = e.order, at = low.findIndex((c) => c.time + Q === e.t);
    assert.ok(p(low.find((c) => c.time + Q === e.turnAt).close) > p(e.line) && (e.whole ? e.higherLow === e.low : p(e.higherLow) > p(e.low)), "a close over the line after a higher low");
    assert.ok(e.taken.includes("day") || p(e.bias["4h"]) === 1, "yesterday's level taken, or with the 4H");
    assert.ok(p(entry) <= p(low[at].close), "a limit on the way back");
    // behind the whole place. Of a tall 4H one behind the bigger small zone that held the low, else half an average candle from its near edge
    const a = avg(b["4h"], H4, e.readAt), whole = inBuy(e.place, d); let back = whole.lo;
    if (!e.whole && e.place.tf === "4h" && e.place.what === "zone" && whole.hi - whole.lo > 1.25 * a) {
      const held = zonesAt(b, d, e.readAt).map((z) => inBuy(z, d)).filter((z) => z.lo >= whole.lo && z.hi <= whole.hi && z.hi - z.lo <= 1.25 * a && z.lo <= p(e.low) && z.hi >= p(e.low)).sort((x, y) => y.hi - y.lo - (x.hi - x.lo))[0];
      back = held ? held.lo : whole.hi - 0.5 * a;
    }
    const far = Math.min(p(e.low), e.place.entered || e.whole ? back : Infinity), beyond = (x) => (x - p(stop)) / Math.abs(entry - stop);
    assert.ok(beyond(far) > 0.01 && beyond(far) < 0.03, `the stop stands ${beyond(far)} of the risk behind the place`);
    assert.ok(p(entry) <= p(e.line) + 1e-9 && p(entry) > p(e.higherLow), "at the line, or deeper on the way back");
    assert.ok(r >= 1 && Math.abs(r - (target - entry) / (entry - stop)) < 1e-9 && p(target) > p(low[at].close));
    assert.ok(e.until > e.t && e.until - e.t <= 14 * 60 * MIN);
  }
});

const quiet = Array.from({ length: 60 * 96 }, (_, i) => { const v = 110 + (i % 4 < 2 ? 0.4 : -0.4); return [v, v + 0.5, v - 0.5, v]; });
const last = (rows, before = quiet, more = {}) => {
  const low = [...before, ...rows].map(([open, high, l, close], i) => ({ time: START + i * Q, open, high, low: l, close })), t = low.at(-1).time + Q;
  return { t, got: W.turns({ bars: bars(low), from: t - Q, use: { place: false, reason: false, ...more } }).filter((e) => e.dir === 1) };
};
test("the turn he selected: the line is the first bounce, not the high of the fall", () => {
  const rows = [[110, 110.4, 109, 109.2], [109.2, 109.4, 104, 104.2], [104.2, 104.4, 100, 101], [101, 105, 100.8, 104.6], [104.6, 104.8, 102.4, 102.6], [102.6, 103.4, 102.3, 103.2], [103.2, 106.2, 103, 106]];
  const { t, got } = last(rows);
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].t, got[0].line, got[0].low, got[0].higherLow], [t, 105, 100, 102.3]);
});

// his selection on chart 6 of the school: a big low, a far bounce, a second and higher low, and the turn that starts there
test("his turn on chart 6: it starts at the second low, the big low stays the one that carries the stop", () => {
  const rows = [[98.77, 98.807, 97.715, 98.006], [97.99, 99.112, 97.889, 99.076], [99.055, 99.664, 98.586, 98.591], [98.654, 99.049, 98.375, 98.902], [98.897, 99.223, 98.465, 99.112], [99.086, 99.086, 97.99, 98.285], [98.196, 98.433, 98.027, 98.433],
    [98.433, 98.512, 98.301, 98.38], [98.38, 98.681, 98.38, 98.665], [98.67, 98.749, 98.459, 98.554], [98.559, 98.559, 98.28, 98.359], [98.338, 98.618, 98.206, 98.554], [98.559, 98.686, 98.544, 98.67], [98.67, 98.976, 98.67, 98.976]];
  const { t, got } = last(rows, quiet.map((r) => r.map((v) => 99.9 + (v - 110) * 0.3)));
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].t, got[0].line, got[0].low, got[0].higherLow], [t, 98.749, 97.715, 98.206]);
});

const four = (rows) => rows.map(([open, high, low, close], i) => ({ time: START + i * H4, open, high, low, close }));
test("a zone stands from the moment price left it until a wick goes through its far edge", () => {
  const calm = Array.from({ length: 20 }, () => [100, 101, 99, 100]), leave = [[100, 100.5, 96, 96.5], [96.5, 97.5, 95.5, 96], [96, 97, 95.6, 96.8], [96.8, 100, 96.7, 99.8], [99.8, 102, 99.5, 101.5]];
  const zone = (rows) => W.pauses(four([...calm, ...leave, ...rows]), H4).filter((z) => z.dir === 1 && z.lo < 96);
  const [z] = zone([[101.5, 102, 98, 98.2], [98.2, 98.5, 95.7, 97]]);
  assert.ok(z && z.brokenAt === null && z.lo === 95.5, "a visit does not end it");
  const [gone] = zone([[101.5, 102, 98, 98.2], [98.2, 98.5, 95.4, 97]]);
  assert.equal(gone.brokenAt, START + 27 * H4, "a wick through it does, at that candle's close");
});

test("the zones known at a moment are the same when later candles come", () => {
  const seen = (z, t) => z.filter((x) => x.knownAt <= t && (x.brokenAt === null || x.brokenAt > t)).map((x) => [x.dir, x.lo, x.hi, x.knownAt].join()).sort();
  for (const { b } of runs.slice(0, 8)) for (const n of [80, 140, 200]) {
    const t = b["4h"][n - 1].time + H4;
    assert.deepEqual(seen(W.pauses(b["4h"].slice(0, n), H4), t), seen(W.pauses(b["4h"], H4), t));
  }
});

test("of the night's turns one is read again at 08:00, and only while price has not been back", () => {
  const night = runs.flatMap(({ low, turns }) => turns.filter((e) => e.night).map((e) => ({ low, e }))), taken = night.filter(({ e }) => e.order);
  assert.ok(taken.length > 3, `${taken.length} orders of the night`);
  assert.equal(new Set(night.map(({ low, e }) => low[0].close + "," + e.t + "," + e.turnAt)).size, new Set(night.map(({ low, e }) => low[0].close + "," + e.t)).size, "one turn a night");
  for (const { low, e } of taken) for (const c of low.filter((x) => x.time >= e.readAt && x.time + Q <= e.t)) assert.ok(e.dir === 1 ? c.low > e.order.entry : c.high < e.order.entry);
});

// chart 2 of round 7 (24 Dec 2026): price had been back at the line in the night, and the code asked for the half at 08:00 instead
test("a turn of the night is ordered as it stood at its close: at its line when that paid 1R, and not once price saw the target", () => {
  const taken = runs.flatMap(({ low, turns }) => turns.filter((e) => e.night && e.order).map((e) => ({ low, e })));
  for (const { low, e } of taken) {
    const { entry, stop, target } = e.order, since = low.filter((x) => x.time >= e.turnAt && x.time + Q <= e.t), d = e.dir;
    if (d * entry < d * e.line - 1e-9) assert.ok((target - e.line) / (e.line - stop) < 1.06, `the line ${e.line} paid ${(target - e.line) / (e.line - stop)}`);
    assert.ok(since.every((c) => (d === 1 ? c.high < target : c.low > target)), "the target was reached in the night");
  }
});

test("a turn of the night that price came back to does not use up its low: a new turn from it is read", () => {
  const back = runs.flatMap(({ turns }) => turns.filter((e) => e.night && e.why === "came back in the night").map((e) => turns.filter((x) => x.dir === e.dir && x.low === e.low && x.t > e.t)));
  assert.ok(back.length > 3 && back.some((later) => later.length), `${back.length} came back, none read again`);
});

test("a place the low went through carries no turn", () => {
  let inside = 0;
  for (const { turns } of runs) for (const e of turns.filter((x) => x.place)) {
    const d = e.dir, lo = d === 1 ? e.place.lo : -e.place.hi;
    assert.ok(d * e.low >= lo - 1e-9, `the low ${e.low} went through ${e.place.lo} to ${e.place.hi}`);
    if (e.place.entered) inside++;
  }
  assert.ok(inside > 20);
});

test("a zone between the entry and the target was visited twice before the turn, not by it", () => {
  let seen = 0;
  for (const { low, b, turns } of runs) for (const e of turns.filter((x) => x.order)) for (const z of W.pauses(b["4h"], H4)) {
    if (z.dir === e.dir || z.knownAt > e.readAt || (z.brokenAt !== null && z.brokenAt <= e.readAt) || z.t < e.readAt - 201 * H4) continue;
    const d = e.dir, p = (x) => d * x, { lo: near, knownAt } = readAs(z, b, e, low.find((c) => c.time + Q === e.readAt).close);
    if (near <= p(e.order.entry) || near >= p(e.order.target)) continue;
    let n = 0, left = -Infinity;
    low.filter((c) => c.time >= Math.max(knownAt, e.lowAt - 1440 * MIN) && c.time + Q <= e.lowAt).forEach((c) => { if ((d === 1 ? c.high : -c.low) < near) return; if (c.time - left > 60 * MIN) n++; left = c.time; });
    assert.ok(n >= 2, `${z.lo} to ${z.hi} stands before the target, visited ${n} times before the turn`); seen++;
  }
  assert.ok(seen > 0, "none seen");
});

test("yesterday's level is the one of the day before the low, never an older one", () => {
  let yes = 0, older = 0;
  for (const { low, turns } of runs) for (const e of turns.filter((x) => x.taken.includes("day"))) {
    const d = e.dir, day = Math.floor(e.lowAt / (1440 * MIN)) * 1440 * MIN, of = (n) => { const c = low.filter((x) => x.time >= day - n * 1440 * MIN && x.time < day - (n - 1) * 1440 * MIN); return d === 1 ? Math.min(...c.map((x) => x.low)) : -Math.max(...c.map((x) => x.high)); };
    assert.ok(d * e.low < of(1), "the low did not go past yesterday's");
    yes++; if (d * e.low > of(2)) older++;
  }
  assert.ok(yes > 20 && older > 3, `${yes} taken, ${older} of them past yesterday's alone`);
});

test("the higher timeframe gives the place: with a 4H zone or gap at the low, the stop is never behind a 1H one alone", () => {
  let seen = 0;
  for (const { b, turns } of runs) for (const e of turns.filter((x) => x.place && x.dir === 1 && x.place.entered)) {
    const low = b["15m"].filter((c) => c.time + Q <= e.t).findLast((c) => c.low === e.low);
    const big = W.pauses(b["4h"], H4).filter((z) => z.dir === 1 && z.knownAt <= low.time && (z.brokenAt === null || z.brokenAt > e.t) && e.low <= z.hi && e.low >= z.lo);
    if (big.length) { seen++; assert.equal(e.place.tf, "4h"); }
  }
  assert.ok(seen > 3, `${seen} seen`);
});

// rounds 14 and 15 (24 Dec 2026): price stood in a 4H supply, and the stop was set by a gap beside it that price never touched
test("a place price was in comes before one it only stood near", () => {
  let seen = 0;
  for (const { b, turns } of runs) for (const e of turns.filter((x) => x.place && x.dir === 1)) {
    const big = W.pauses(b["4h"], H4).filter((z) => z.dir === 1 && z.knownAt <= e.lowAt && (z.brokenAt === null || z.brokenAt > e.t) && e.low <= z.hi && e.low >= z.lo);
    if (big.length) { seen++; assert.ok(e.place.entered, `the low ${e.low} stood in ${big[0].lo} to ${big[0].hi}, the place was ${e.place.lo} to ${e.place.hi}`); }
  }
  assert.ok(seen > 3, `${seen} seen`);
});

// chart 1 of round 16 (24 Dec 2026): the 4H supply price stood in was replaced by a newer one inside it at the very close of the turn, and the
// stop went by a 1H gap
test("a 4H place that stood at the low still carries the turn when a newer one inside it has just taken its place", () => {
  let seen = 0;
  for (const { b, turns } of runs) for (const e of turns.filter((x) => x.place && x.dir === 1)) {
    const swept = (z) => b["4h"].some((c) => c.time >= z.end && c.time + H4 <= e.t && c.low < z.lo);
    const stood = W.pauses(b["4h"], H4).filter((z) => z.dir === 1 && z.knownAt <= e.lowAt && z.brokenAt !== null && z.brokenAt > e.lowAt && z.brokenAt <= e.t && !swept(z) && e.low <= z.hi && e.low >= z.lo);
    if (stood.length) { seen++; assert.ok(e.place.tf === "4h" && e.place.entered, `${stood[0].lo} to ${stood[0].hi} held the low ${e.low}, the place was ${e.place.tf} ${e.place.lo}`); }
  }
  assert.ok(seen > 0, "none seen");
});

// chart 2 of round 17 (24 Dec 2026): a 4H supply reached a little past the 4H gap that carried the sell, and the stop stood inside it
test("a 4H zone over the place that ends up to a quarter further is part of it, of two 4H zones however much further", () => {
  let seen = 0, far = 0;
  for (const { b, turns } of runs) for (const e of turns.filter((x) => x.place && x.dir === 1)) for (const z of W.pauses(b["4h"], H4)) {
    if (z.dir !== 1 || z.knownAt > e.lowAt || (z.brokenAt !== null && z.brokenAt <= e.t) || z.lo >= e.place.own || z.hi <= e.place.own) continue;
    const past = e.place.own - z.lo > 0.25 * (e.place.hi - e.place.own), two = e.place.tf === "4h" && e.place.what === "zone";
    if (past && !(two && z.t >= e.t - 199 * H4)) continue;
    if (past) far++;
    seen++; assert.ok(e.place.lo <= z.lo, `${z.lo} to ${z.hi} ends past ${e.place.lo} to ${e.place.hi}`);
  }
  assert.ok(seen > 0 && far > 0, `${seen} seen, ${far} of two 4H zones further apart`);
});

// round 18 (24 Dec 2026): the page and his own picture hold about 200 candles, the code sold from a supply far older than that
test("a place is looked for in the last 200 candles of its timeframe", () => {
  let seen = 0;
  for (const { b, turns } of runs) for (const e of turns.filter((x) => x.place && x.dir === 1)) {
    const ms = e.place.tf === "4h" ? H4 : 60 * MIN, all = [...W.pauses(b[e.place.tf], ms).filter((z) => z.dir === 1), ...W.gaps(b[e.place.tf], ms)].filter((z) => z.lo === e.place.own && z.hi === e.place.hi);
    seen++; assert.ok(all.some((z) => z.t >= e.t - 200 * ms - ms), `${e.place.tf} ${e.place.own} to ${e.place.hi} is older`);
  }
  assert.ok(seen > 20);
});

test("no order stands inside a 4H zone against it as the trade reads it, however often price was there", () => {
  for (const { low, b, turns } of runs) for (const e of turns.filter((x) => x.order && !x.whole)) for (const z of W.pauses(b["4h"], H4)) {
    const stands = z.dir !== e.dir && z.t >= e.readAt - 201 * H4 && z.knownAt <= e.readAt && (z.brokenAt === null || z.brokenAt > e.readAt);
    if (!stands) continue;
    const at = readAs(z, b, e, low.find((c) => c.time + Q === e.readAt).close), entry = e.dir * e.order.entry;
    assert.ok(entry < at.lo || entry > at.hi, `the entry ${e.order.entry} stood in ${z.lo} to ${z.hi}`);
  }
});

// The page and the code held against each other, row by row (24 Dec 2026). Each of these failed before
const berlin = (t) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));
test("a turn of the night was read at its own close, after 22:00", () => {
  const night = runs.flatMap(({ turns }) => turns.filter((e) => e.night));
  assert.ok(night.length > 20);
  for (const e of night) { const at = berlin(e.readAt || e.t); assert.ok(at > "22:00" || at < "08:00", `read at ${at}`); assert.ok(e.place); }
});

test("an order that waited for the hour is set only while price is past the line", () => {
  let seen = 0;
  for (const { low, turns } of runs) for (const e of turns.filter((x) => x.order && !x.night && x.t !== x.turnAt)) { seen++; const c = low.find((x) => x.time + Q === e.t).close; assert.ok(e.dir * c > e.dir * e.line, `${c} against ${e.line}`); }
  assert.ok(seen > 3, `${seen} seen`);
});

test("without a 4H zone the target is the newest 4H swing that price never passed since", () => {
  let seen = 0;
  for (const { low, b, turns } of runs) for (const e of turns.filter((x) => x.order && x.dir === 1)) {
    const { entry, stop, target } = e.order, level = target + 0.03 * (entry - stop), at = e.readAt || e.t, four = b["4h"].filter((c) => c.time + H4 <= at);
    if (W.pauses(b["4h"], H4).some((z) => z.dir === -1 && upAt(z, at) && Math.abs(readAs(z, b, e, low.find((c) => c.time + Q === at).close).lo - level) < 1e-6)) continue;
    const swing = four.findLastIndex((c, i) => i > 0 && i < four.length - 1 && c.high >= four[i - 1].high && c.high > four[i + 1].high && c.high > low.find((x) => x.time + Q === at).close && low.every((x) => x.time < c.time + H4 || x.time + Q > at || x.high <= c.high));
    seen++; assert.ok(swing > 0 && Math.abs(four[swing].high - level) < 1e-6, `aimed at ${level}, the swing is ${swing > 0 && four[swing].high}`);
  }
  assert.ok(seen > 3, `${seen} seen`);
});

test("a low that gave an order may give another one", () => {
  assert.ok(runs.some(({ turns }) => turns.filter((e) => e.order).some((e, _, all) => all.some((x) => x !== e && x.dir === e.dir && x.low === e.low))));
});

test("a bounce lower than the high of the low's own candle gives no line", () => {
  const rows = [[110, 110.4, 109, 109.2], [109.2, 109.4, 104, 104.2], [104.2, 105.2, 100, 101], [101, 105, 100.8, 104.6], [104.6, 104.8, 102.4, 102.6], [102.6, 103.4, 102.3, 103.2], [103.2, 106.2, 103, 106]];
  assert.deepEqual(last(rows).got.map((e) => e.line).filter((x) => x === 105), []);
});

test("a close exactly on the line did not go over it", () => {
  const rows = [[110, 110.4, 109, 109.2], [109.2, 109.4, 104, 104.2], [104.2, 104.4, 100, 101], [101, 105, 100.8, 104.6], [104.6, 104.8, 102.4, 102.6], [102.6, 105.6, 102.5, 105], [105, 105, 103, 103.2], [103.2, 105.4, 103, 105.3]];
  assert.deepEqual(last(rows, quiet, { nexus: false }).got.map((e) => e.line), [105], "the shape alone");
  assert.deepEqual(last(rows).got, [], "Nexus draws no break there, so it is no turn"); // 24 Dec 2026
});

test("a 4H turn's low is the lowest, the candle that closed it counts too", () => {
  let seen = 0;
  for (const { b, turns } of runs) for (const e of turns.filter((x) => x.tf === "4h" && !x.whole && x.dir === 1)) { seen++; assert.ok(b["4h"].find((c) => c.time + H4 === e.turnAt).low >= e.low, "its closing candle went lower"); }
  assert.ok(seen > 3, `${seen} seen`);
});

test("a gap smaller than Nexus calls one is no place and no entry", () => {
  let seen = 0;
  for (const { b, turns } of runs) for (const e of turns) {
    if (e.place && e.place.what === "gap") { seen++; const own = b[e.place.tf].some((c, i, l) => i > 1 && (e.dir === 1 ? l[i - 2].high === e.place.own && c.low === e.place.hi : l[i - 2].low === e.place.own && c.high === e.place.lo) && Math.abs(c.low - l[i - 2].high) > 0); assert.ok(own); assert.ok(Math.abs((e.dir === 1 ? e.place.hi : e.place.lo) - e.place.own) >= 0.00099 * e.place.hi, `${e.place.lo} to ${e.place.hi}`); }
  }
  assert.ok(seen > 10, `${seen} seen`);
  const low = [100, 101, 103].map((v, i) => ({ time: i * Q, open: v, high: v + 0.5, low: v - 0.5, close: v + 0.4 }));
  assert.equal(W.gaps(low, Q).length, 1);
  low[2] = { time: 2 * Q, open: 101, high: 102, low: 100.55, close: 101.5 }; // 0.05 on a price of 100
  assert.equal(W.gaps(low, Q).length, 0);
});

// The answer key: the trader's own order and selections, with the candles behind them. His data, so it stays out of the repo and the
// test is skipped where it is missing
const fs = require("node:fs"), KEY = require("node:path").join(__dirname, "..", "..", "data", "playground", "key", "his-way.json");
test("his own order and selections come out of the code", { skip: !fs.existsSync(KEY) && "no answer key on this computer" }, () => {
  for (const k of JSON.parse(fs.readFileSync(KEY, "utf8"))) {
    const b = Object.fromEntries(Object.entries(k.bars).map(([tf, l]) => [tf, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close }))]));
    const e = W.turns({ bars: b, from: k.t - 3600000 }).filter((x) => x.dir === k.dir && x.tf === (k.tf || "15m")).at(-1);
    assert.ok(e, k.name);
    if (k.turn) for (const f of ["line", "higherLow"]) assert.ok(Math.abs(e[f] - k.turn[f]) < 0.01, `${k.name}: ${f} ${e[f]}`);
    if (k.takes) assert.ok(e.order, `${k.name}: no order, ${e.why}`);
    if (k.order) {
      const [entry, stop, target] = k.order, risk = Math.abs(entry - stop);
      for (const [f, want] of Object.entries({ entry, stop, target })) assert.ok(Math.abs(e.order[f] - want) < (k.loose ? 0.15 : 0.03) * risk, `${k.name}: ${f} ${e.order[f]}, his ${want}`);
    }
  }
});

test("inside a range too tall for a zone, the clean pause before the leaving candle still is one", () => {
  const W = require("../his-way.js"), u = 900000, bar = (i, open, high, low, close) => ({ time: i * u, open, high, low, close });
  const bars = Array.from({ length: 30 }, (_, i) => bar(i, 100, 100.5, 99.5, 100)); // an average candle of about 1
  // a strong rise, a long drop that stays over its low, a small strong rise, and a candle that closes under all of it
  bars.push(bar(30, 100, 103.2, 99.9, 103), bar(31, 103, 103.1, 100.4, 100.6), bar(32, 100.6, 100.9, 100.3, 100.5), bar(33, 100.5, 101.1, 100.4, 101), bar(34, 101, 101.05, 98.8, 98.9));
  const z = W.pauses(bars, u, 0.5, 1).filter((x) => x.dir === -1 && x.brokenAt === null).at(-1);
  assert.deepEqual([z.lo, z.hi], [100.4, 101.1]);
  const only = W.pauses(bars, u, 0.5, 99).filter((x) => x.dir === -1 && x.brokenAt === null).at(-1);
  assert.ok(only.hi > 103, "without the limit the whole range is the zone");
});

test("a zone starts at the candle that came in, never at the run before it, on 200 made up charts", () => {
  let seed = 7, runs = 0; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 200; n++) {
    let p = 100; const b = Array.from({ length: 120 }, (_, i) => { const open = p, close = p + (rnd() - 0.5) * 3; p = close; return { time: i * 14400000, open, close, high: Math.max(open, close) + rnd(), low: Math.min(open, close) - rnd() }; });
    for (const z of W.pauses(b, 14400000)) {
      const k = b.findIndex((c) => c.time === z.t), way = z.dir, next = b[k + 1]; runs++;
      const same = way === 1 ? b[k].close > b[k].open && next.close > b[k].close : b[k].close < b[k].open && next.close < b[k].close;
      assert.ok(!same || next.time === z.end, "the run is no part of the zone"); assert.ok(b.slice(k, b.findIndex((c) => c.time === z.end) + 1).some((c) => c.high === z.hi));
    }
  }
  assert.ok(runs > 100);
});
