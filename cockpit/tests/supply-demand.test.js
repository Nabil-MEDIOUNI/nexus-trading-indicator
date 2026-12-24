// The trader's supply and demand zones in code (engine/supply-demand.js): the last candle against the move, from wick to wick,
// known only once the move is there, and never changed by a candle that comes later.
const test = require("node:test"), assert = require("node:assert/strict");
const Z = require("../engine/supply-demand.js");
const H = 3600000;
// 20 quiet candles, then the ones given as [open, high, low, close]
const chart = (rows) => [...Array.from({ length: 20 }, (_, i) => (i % 2 ? [100, 101, 99, 100.5] : [100.5, 101, 99, 100])), ...rows].map(([open, high, low, close], i) => ({ time: i * H, open, high, low, close }));
const mirror = (b) => b.map((x) => ({ time: x.time, open: 200 - x.open, high: 200 - x.low, low: 200 - x.high, close: 200 - x.close }));
const RISE = [[100, 100.6, 98, 98.5], [98.5, 102, 98.4, 101.8], [101.8, 105, 101.5, 104.8]]; // a red candle, then a strong rise that leaves a gap
const mine = (b, o) => Z.zones(b, H, o).filter((z) => z.t >= 20 * H);

test("demand is the last red candle before a strong rise, from its highest to its lowest wick, supply its mirror", () => {
  const [z, ...more] = mine(chart(RISE));
  assert.deepEqual(z, { dir: 1, lo: 98, hi: 100.6, t: 20 * H, knownAt: 23 * H, touchedAt: null, brokenAt: null }); assert.equal(more.length, 0);
  assert.deepEqual(mine(mirror(chart(RISE)))[0], { dir: -1, lo: 99.4, hi: 102, t: 20 * H, knownAt: 23 * H, touchedAt: null, brokenAt: null });
});

test("a zone is the group of candles price paused in: his weekly zone of 23 Dec 2026, corrected by him", () => {
  // the last green candle, a pause candle, then the drop whose first wick is the highest of the turn. One candle gave 109.68 to 116.83
  const b = [[97.64, 111.31, 93.25, 110.07], [110.07, 116.83, 109.68, 116.44], [116.42, 117.34, 105.88, 111.86], [111.88, 120.64, 94.95, 98.22], [98.22, 98.32, 78.23, 94.04]];
  const z = mine(chart(b)).find((x) => x.dir === -1); assert.deepEqual([z.lo, z.hi, z.t], [105.88, 120.64, 21 * H]);
  const m = mine(mirror(chart(b))).find((x) => x.dir === 1); assert.deepEqual([m.lo, m.hi].map((v) => +v.toFixed(2)), [79.36, 94.12]); // demand is its mirror
});

test("a pause of any length is one zone: his daily zone of 23 Dec 2026, corrected by him", () => {
  // the drop comes in with the lowest wick, two candles pause, the next leaves. The top is the pause's, not the drop's 98.32
  const rows = [[102.11, 104.33, 98.44, 101.65], [101.65, 102.49, 94.95, 98.22], [98.22, 98.32, 78.23, 88.2], [88.25, 93.31, 88.22, 91.69], [91.69, 93.68, 87.11, 87.95], [88.03, 97.47, 86.96, 96.33]];
  const b = chart(rows), want = { lo: 78.23, hi: 93.68, t: 22 * H, n: 4 };
  for (const i of [22, 23, 24]) assert.deepEqual(Z.around(b, 1, i * H), want); // named by any candle of it
  const more = chart([...rows.slice(0, 5), [88, 92, 86, 90], [90, 93, 88, 89], [89, 97, 88, 96]]); assert.deepEqual(Z.around(more, 1, 24 * H), { ...want, n: 6 });
  assert.equal(Z.around(chart(rows.slice(0, 5)), 1, 24 * H), null); // price has not left yet: no zone
  assert.equal(Z.around(chart([...rows.slice(0, 5), [88, 89, 70, 72]]), 1, 24 * H), null); // it went on through
});

test("nearest: the closest demand under price and supply over it, from candles alone, never one price stands in or went through", () => {
  const drop = [[100, 100.4, 97.8, 98.4], [98.4, 99, 98, 98.6], [98.6, 104, 98.5, 103.8], [103.8, 109, 103.6, 108.8]], b = chart(drop); // in, a pause, out and away
  const want = { lo: 97.8, hi: 99, t: 20 * H, n: 3, tested: 0 };
  assert.deepEqual(Z.nearest(b, 108.8), { demand: want, supply: null });
  assert.deepEqual(Z.nearest(mirror(b), 91.2).supply, { ...want, lo: 101, hi: 102.2 });
  assert.equal(Z.nearest(b, 98.5).demand, null); // price stands in it
  assert.equal(Z.nearest(chart([...drop, [108, 108.5, 98.5, 104]]), 104).demand.tested, 1); // it came back and held
  const wick = Z.nearest(chart([...drop, [108, 108.5, 97.7, 104]]), 104).demand; assert.ok(!wick || wick.lo !== 97.8); // a wick through it: gone
  assert.deepEqual(Z.nearest([], 100), { demand: null, supply: null });
});

test("a weak move, a move with no gap and a move that failed first make no zone", () => {
  assert.equal(mine(chart([RISE[0], [98.5, 100.7, 98.4, 100.5], [100.5, 101.2, 100.3, 101]])).length, 0); // not one ATR beyond
  assert.equal(mine(chart([RISE[0], [98.5, 102, 98.4, 101.8], [101.8, 105, 100.5, 104.8]])).length, 0); // the wicks meet: no gap
  assert.equal(mine(chart([RISE[0], [98.5, 99, 97, 98.6], [98.6, 98.7, 96, 97], [97, 105, 96.9, 104.8]])).filter((z) => z.t === 20 * H).length, 0);
});

test("fresh until the first wick back, broken only by a close beyond the far edge", () => {
  const near = [104.8, 105, 100.6, 103], in1 = [103, 103.2, 97, 99], out = [99, 99.5, 96, 97];
  assert.equal(mine(chart([...RISE, [104.8, 105, 100.7, 103]]))[0].touchedAt, null);
  assert.equal(mine(chart([...RISE, near]))[0].touchedAt, 23 * H);
  assert.equal(mine(chart([...RISE, near, in1]))[0].brokenAt, null); // a wick through it is no break
  assert.equal(mine(chart([...RISE, near, in1, out]))[0].brokenAt, 26 * H);
});

test("an open candle makes no zone and breaks none, its wick is a return", () => {
  assert.equal(mine(chart(RISE), { now: 22.5 * H }).length, 0);
  const b = chart([...RISE, [104.8, 105, 96, 97]]), z = mine(b, { now: 23.5 * H })[0];
  assert.deepEqual([z.touchedAt, z.brokenAt], [23 * H, null]);
});

test("nothing a zone says at a candle's close changes when later candles come (300 made up charts)", () => {
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let seen = 0;
  for (let run = 0; run < 300; run++) {
    const b = []; let p = 100;
    for (let i = 0; i < 90; i++) { const o = p, c = o + (rnd() - 0.5) * (rnd() < 0.15 ? 9 : 2); b.push({ time: i * H, open: o, high: Math.max(o, c) + rnd() * 0.6, low: Math.min(o, c) - rnd() * 0.6, close: c }); p = c; }
    const all = Z.zones(b, H);
    for (const n of [30, 45, 60, 75]) {
      const now = n * H, then = Z.zones(b.slice(0, n), H), later = all.filter((z) => z.knownAt <= now).map((z) => ({ ...z, touchedAt: z.touchedAt !== null && z.touchedAt < now ? z.touchedAt : null, brokenAt: z.brokenAt !== null && z.brokenAt <= now ? z.brokenAt : null }));
      assert.deepEqual(then, later); seen += then.length;
      // the open candle as it stood: the same zones as without it
      assert.deepEqual(Z.zones(b.slice(0, n + 1), H, { now }).map((z) => [z.t, z.knownAt, z.brokenAt]), then.map((z) => [z.t, z.knownAt, z.brokenAt]));
    }
  }
  assert.ok(seen > 500, `${seen} zones held`);
});

test("standing: the unbroken ones, nearest first, two a side", () => {
  const z = (dir, lo, hi, brokenAt = null) => ({ dir, lo, hi, brokenAt }), l = [z(1, 80, 82), z(1, 90, 92), z(1, 95, 96, 5), z(1, 70, 71), z(-1, 110, 112), z(-1, 104, 106)];
  assert.deepEqual(Z.standing(l, 100).map((x) => x.lo), [90, 80, 104, 110]); assert.deepEqual(Z.standing([], 100), []);
});

test("few or no candles are no zone and no error", () => { for (const n of [0, 1, 14, 15, 16]) assert.deepEqual(Z.zones(chart([]).slice(0, n), H), []); });

// 23 Dec 2026: "have all supply and demand, but we can expect zones collapse", "we just need the picture of where the price can go"
test("layers: a big zone is cut down to the untested, furthest smaller one inside it, a 4H zone stays whole", () => {
  // the big pause 93 to 95 holds a smaller pause of its own
  const h4 = chart([[100, 100.2, 94, 94.2], [94.2, 95, 93, 94.6], [94.6, 105, 94.4, 104.8], [104.8, 107, 104, 106]]).map((b) => ({ ...b, time: b.time * 4 }));
  const h1 = chart([[100, 100.2, 94, 94.1], [94.1, 94.5, 93.6, 94.2], [94.2, 99, 94.1, 98.8], [98.8, 107, 98.5, 106]]);
  const own = Z.nearest(h4, 106).demand, low = Z.nearest(h1, 106).demand, got = Z.layers({ "1d": h4, "4h": h1 }, 106);
  assert.ok(own.lo <= low.lo && own.hi >= low.hi, "the made up small zone lies in the big one");
  assert.deepEqual(got.demand.map((z) => [z.tf, z.from, z.lo, z.hi]), [["4h", "1d", low.lo, low.hi]]);
  assert.deepEqual(Z.layers({ "4h": h4, "1h": h1 }, 106).demand.map((z) => [z.tf, z.from, z.lo, z.hi]), [["4h", "4h", own.lo, own.hi]]);
  assert.deepEqual(Z.layers({ "4h": h4 }, 106).demand.map((z) => [z.tf, z.from, z.lo, z.hi]), [["4h", "4h", own.lo, own.hi]]);
  assert.deepEqual(Z.layers({}, 106), { demand: [], supply: [] });
});

test("layers: no two zones of a side ever meet, each is a real zone of its timeframe, the closest first (200 made up charts)", () => {
  let seed = 11; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const up = (b, n) => { const o = []; for (let i = 0; i + n <= b.length; i += n) { const g = b.slice(i, i + n); o.push({ time: g[0].time, open: g[0].open, high: Math.max(...g.map((x) => x.high)), low: Math.min(...g.map((x) => x.low)), close: g[n - 1].close }); } return o; };
  let seen = 0, cut = 0;
  for (let run = 0; run < 200; run++) {
    const b = []; let p = 100;
    for (let i = 0; i < 1600; i++) { const o = p, c = o + (rnd() - 0.5) * (rnd() < 0.12 ? 4 : 0.9); b.push({ time: i * H, open: o, high: Math.max(o, c) + rnd() * 0.3, low: Math.min(o, c) - rnd() * 0.3, close: c }); p = c; }
    const by = { "1h": b, "4h": up(b, 4), "1d": up(b, 24), "1w": up(b, 168) }, got = Z.layers(by, p);
    for (const [side, l] of Object.entries(got)) {
      l.forEach((z, i) => {
        seen++; if (z.tf !== z.from) cut++;
        assert.ok(side === "demand" ? z.hi < p : z.lo > p, "wholly on its side of price");
        assert.ok(by[z.tf].some((x) => x.time === z.t), "it starts at a candle of its timeframe");
        assert.ok(!i || l[i - 1].far <= z.far, "the closest first");
        for (const y of l.slice(i + 1)) assert.ok(z.lo > y.hi || z.hi < y.lo, `run ${run}: ${side} ${z.tf} and ${y.tf} lie on each other`);
      });
      const near = Z.nearest(by["1h"], p)[side]; if (near) assert.ok(l.length, "a side with a zone is never empty");
    }
  }
  assert.ok(seen > 400 && cut > 50, `${seen} zones, ${cut} cut down`);
});

test("a zone price made later, back inside an older one, takes its place, a smaller pause inside the same one does not", () => {
  // a wide supply, price falls out of it, comes back up into it, turns there and falls again
  const wide = [[100, 106, 99.5, 105.5], [105.5, 112, 104, 106], [106, 107, 96, 96.5], [96.5, 97, 90, 90.5]], back = [[90.5, 100, 90, 99.5], [99.5, 107.8, 99, 107.5], [107.5, 108, 106.5, 107], [107, 107.2, 99, 99.5], [99.5, 100, 92, 92.5], [92.5, 93, 88, 88.5]];
  const b = chart([...wide, ...back]), all = Z.open(b, 88.5).filter((z) => z.dir === -1), hi = Math.max(...all.map((z) => z.hi));
  assert.equal(hi, 108, JSON.stringify(all)); // the one of 112 held the newer one and is gone
  assert.equal(Z.nearest(b, 88.5).supply.hi, 108);
  assert.ok(all.every((z) => !("end" in z)));
});

test("near: one box a side with room between them, a magnet behind, never a box across price, both ways always there (300 made up charts)", () => {
  // the trader, 24 Dec 2026: "having demand/supply zones this close ain't so practical", "is there a bug now you only draw A without B?"
  let seed = 23; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const up = (b, n) => { const o = []; for (let i = 0; i + n <= b.length; i += n) { const g = b.slice(i, i + n); o.push({ time: g[0].time, open: g[0].open, high: Math.max(...g.map((x) => x.high)), low: Math.min(...g.map((x) => x.low)), close: g.at(-1).close }); } return o; };
  const mean = (b) => { const l = b.slice(-14); return l.reduce((a, x) => a + x.high - x.low, 0) / l.length; };
  let boxes = 0, small = 0, magnets = 0, open = 0, stands = 0;
  for (let run = 0; run < 300; run++) {
    const b = []; let p = 100;
    for (let i = 0; i < 1600; i++) { const o = p, c = o + (rnd() - 0.5) * (rnd() < 0.12 ? 4 : 0.9); b.push({ time: i * H, open: o, high: Math.max(o, c) + rnd() * 0.3, low: Math.min(o, c) - rnd() * 0.3, close: c }); p = c; }
    const by = { "1h": b, "4h": up(b, 4), "1d": up(b, 24), "1w": up(b, 168) }, h4 = mean(by["4h"]), d1 = mean(by["1d"]), n = Z.near(by, p, { h4, d1 });
    for (const [side, dir] of [["supply", -1], ["demand", 1]]) {
      const { box, magnet } = n[side]; if (!box) { assert.equal(magnet, null); continue; }
      boxes++; assert.equal(box.dir, dir); assert.ok(box.lo < box.hi && by[box.tf].some((c) => c.low === box.lo) && by[box.tf].some((c) => c.high === box.hi), `run ${run}: an edge that is no wick`);
      assert.ok(dir === 1 ? box.hi < p : box.lo > p, "a box lies on its side of price"); if (box.from !== box.tf) small++;
      if (magnet) { magnets++; assert.notEqual(magnet.tf, "1h"); const inIt = magnet.lo <= box.lo && magnet.hi >= box.hi; assert.ok(inIt || magnet.lo > box.hi || magnet.hi < box.lo, "the box lies in its magnet or clear of it"); }
    }
    const { supply: s, demand: d, goals: g } = n; if (s.box && d.box) assert.ok(s.box.lo - d.box.hi >= h4 - 1e-9, `run ${run}: no room between the boxes`);
    assert.ok(g.A.p > p && g.B.p < p, `run ${run}: A goes up and B goes down, always both`);
    if (g.A.open) open++; else assert.equal(g.A.p, s.box.lo); if (g.B.open) open++; else assert.equal(g.B.p, d.box.hi);
    if (n.here) { stands++; assert.ok(n.here.lo <= p && n.here.hi >= p); assert.equal(n.here.far, 0); } assert.deepEqual(JSON.parse(JSON.stringify(n)), n, "the page gets every number");
  }
  assert.ok(boxes > 200 && small > 10 && magnets > 50 && open > 10 && stands > 10, JSON.stringify({ boxes, small, magnets, open, stands }));
});

test("a run is no pause: two falling candles under his supply make none of their own (the trader, 24 Dec 2026)", () => {
  // the 4H of the day he corrected: open, high, low, close. His supply is the whole pause, 108.902 to 106.409
  const rows = [[105.95, 105.95, 104.27, 105.68], [105.61, 107.94, 105.27, 107.55], [107.57, 108.65, 106.73, 107.05], [107.06, 107.49, 106.41, 107.15], [107.16, 108.28, 106.69, 108.19], [108.19, 108.9, 107.32, 108.08], [108.08, 108.3, 107.01, 107.11], [107.1, 107.33, 106.43, 107.07], [107.08, 108.08, 106.59, 107.28],
    [107.27, 107.7, 104.92, 106.33], [106.33, 106.71, 104.31, 105.1], [105.13, 105.29, 103.7, 104.22], [104.24, 104.93, 102.98, 103.75], [103.75, 104.09, 103.12, 103.17], [103.17, 104.66, 103.15, 103.94], [103.94, 104.26, 100.79, 102.96], [103.02, 103.93, 100.49, 102.68], [102.66, 103.45, 99.42, 99.82]];
  const calm = Array.from({ length: 16 }, () => [105.9, 106.6, 104.9, 105.95]), b = [...calm, ...rows].map(([open, high, low, close], i) => ({ time: i * 4 * H, open, high, low, close }));
  const sup = Z.open(b, 99.82).filter((z) => z.dir === -1);
  assert.ok(sup.some((z) => z.lo === 106.41 && z.hi === 108.9), JSON.stringify(sup));
  assert.ok(!sup.some((z) => z.lo === 104.31), "the two falling candles");
  // a real pause on the way down still counts: 103.17 then a green candle, and price goes on
  const g = Z.around(b, -1, b[calm.length + 14].time); assert.ok(g, "drop, pause, drop"); assert.equal(g.t, b[calm.length + 13].time);
});

// 24 Dec 2026: a long out of the 4H demand of 97.15 to 99.89, and the picture showed the daily one of 92.40 to 99.55 in its place
test("a 4H zone price stands in is the zone of the picture, whole, up to 2.5 average candles", () => {
  const H = 14400000, D = 86400000, c = (t, o, h, l, x) => ({ time: t, open: o, high: h, low: l, close: x }), h4 = [], T = Date.UTC(2020, 0, 6);
  for (let i = 0; i < 30; i++) h4.push(c(T + i * H, 93, 93.6, 92.4, 93));
  h4.push(c(T + 30 * H, 93, 98.6, 92.9, 98.5)); for (let i = 31; i < 36; i++) h4.push(c(T + i * H, 98.5, 99.89, 97.15, 98.6));
  h4.push(c(T + 36 * H, 98.6, 103, 98.5, 102.9), c(T + 37 * H, 102.9, 104, 102, 103), c(T + 38 * H, 103, 103.2, 99.8, 99.88));
  const seen = Z.zones ? Z.near({ "1w": [], "1d": [], "4h": h4, "1h": [] }, 99.88, { h4: 1.3, d1: 4 }) : null;
  assert.ok(seen.held && seen.held.side === "demand", JSON.stringify(seen.held)); assert.equal(seen.held.hi, 99.89); assert.ok(seen.held.hi - seen.held.lo > 1.25 * 1.3);
});

test("held: the zone price came to stays, the way through it goes to the next one behind it, the other way leaves room (the trader, 24 Dec 2026)", () => {
  // "you keep stalling idk what you wait for": the picture was drawn anew every quarter of an hour, each time to another sliver of the same place
  let seed = 41; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const up = (b, n) => { const o = []; for (let i = 0; i + n <= b.length; i += n) { const g = b.slice(i, i + n); o.push({ time: g[0].time, open: g[0].open, high: Math.max(...g.map((x) => x.high)), low: Math.min(...g.map((x) => x.low)), close: g.at(-1).close }); } return o; };
  const mean = (b) => { const l = b.slice(-14); return l.reduce((a, x) => a + x.high - x.low, 0) / l.length; };
  let found = 0, told = 0;
  for (let run = 0; run < 300; run++) {
    const b = []; let p = 100;
    for (let i = 0; i < 1600; i++) { const o = p, c = o + (rnd() - 0.5) * (rnd() < 0.12 ? 4 : 0.9); b.push({ time: i * H, open: o, high: Math.max(o, c) + rnd() * 0.3, low: Math.min(o, c) - rnd() * 0.3, close: c }); p = c; }
    const by = { "1h": b, "4h": up(b, 4), "1d": up(b, 24), "1w": up(b, 168) }, h4 = mean(by["4h"]), d1 = mean(by["1d"]);
    const own = Z.near(by, p, { h4, d1 }), caller = own.demand.box && { ...own.demand.box, side: "demand" };
    for (const [n, z] of [[own, own.held], ...(caller ? [[Z.near(by, caller.hi, { h4, d1, held: caller }), caller]] : [])]) {
      if (!z) continue;
      if (n === own) { found++; assert.ok(z.lo - 0.5 * h4 <= p && z.hi + 0.5 * h4 >= p && by[z.tf].some((c) => c.low === z.lo) && by[z.tf].some((c) => c.high === z.hi), "price is at it, and its edges are wicks"); } else { told++; assert.deepEqual(n.held, caller); }
      const through = z.side === "demand" ? n.demand.box : n.supply.box, other = z.side === "demand" ? n.supply.box : n.demand.box;
      for (const s of ["demand", "supply"]) if (n[s].box && n === own) assert.ok(n[s].box.far > 0.5 * h4, `run ${run}: a way with no room to a zone price is at`);
      if (through) assert.ok(z.side === "demand" ? through.hi < z.lo : through.lo > z.hi, `run ${run}: the way through ends behind the zone`);
      if (other && !other.whole) assert.ok((z.side === "demand" ? other.lo - z.hi : z.lo - other.hi) >= h4 - 1e-9, `run ${run}: the other way has room`);
      assert.ok(z.side === "demand" ? n.goals.B.p < z.lo : n.goals.A.p > z.hi, `run ${run}: a goal inside the zone itself`);
    }
  }
  assert.ok(found > 10 && told > 50, JSON.stringify({ found, told }));
});

test("an old range takes no zone's place, and of one leaving candle the clean pause is drawn, not the whole range (24 Dec 2026)", () => {
  const calm = Array.from({ length: 20 }, () => [100, 100.5, 99.5, 100]);
  // a strong rise, a long drop, a small strong rise, and a candle that closes under all of it
  const b = [...calm, [100, 106.2, 99.9, 106], [106, 106.1, 100.4, 100.6], [100.6, 100.9, 100.3, 100.5], [100.5, 101.1, 100.4, 101], [101, 101.05, 98.8, 98.9], [98.9, 99, 97.5, 97.6]].map(([open, high, low, close], i) => ({ time: i * H, open, high, low, close }));
  const sup = Z.open(b, 97.6).filter((z) => z.dir === -1).map((z) => [z.lo, z.hi]);
  assert.ok(sup.some(([lo, hi]) => lo === 100.4 && hi === 101.1), JSON.stringify(sup)); assert.ok(!sup.some(([, hi]) => hi > 103), JSON.stringify(sup));
});

test("origin: the zone the break came from, his box of 24 Dec 2026, beside the last pause and never in its place", () => {
  // the 1H of the school day he drew on: open, high, low, close. He drew 99.07 to 101.19, the pause rule gives 99.91 to 100.58
  const rows = [[97.81, 98.28, 97.17, 98.05], [98.01, 99.6, 97.89, 99.41], [99.41, 100.26, 99.06, 100.2], [100.2, 100.51, 99.82, 100.5], [100.5, 101.25, 100.07, 101.14], [101.14, 101.54, 100.23, 100.61], [100.61, 100.62, 99.74, 100.1], [100.09, 100.09, 99.12, 99.12], [99.11, 100.03, 99.07, 100],
    [99.98, 100.51, 99.77, 100.5], [100.45, 101.19, 100.27, 100.73], [100.73, 100.84, 100.15, 100.25], [100.25, 100.58, 100.09, 100.17], [100.17, 100.42, 99.91, 100.28], [100.29, 101.24, 100.29, 101.09], [101.09, 102.73, 101.09, 102.46], [102.46, 105.62, 102.44, 105.14]];
  const calm = Array.from({ length: 20 }, () => [97.9, 98.3, 97.5, 97.9]), b = [...calm, ...rows].map(([open, high, low, close], i) => ({ time: i * H, open, high, low, close }));
  const M = require("../engine/map-events.js"), brk = (l) => M.events(l, "1h", ["internal"]).filter((e) => e.kind === "choch" || e.kind === "bos").map((e) => ({ at: e.drawnAt, dir: e.dir, level: e.level, pivotAt: e.pivotAt }));
  const pause = Z.open(b, 105.14).find((z) => z.lo === 99.91 && z.hi === 100.58); assert.ok(pause, "the last pause is still a zone");
  const o = Z.origin(b, pause, brk(b), 105.14); assert.deepEqual([o.lo, o.hi], [99.07, 101.19]);
  assert.equal(Z.origin(b, pause, [], 105.14), null, "no break of Nexus, no such zone");
  const m = b.map((c) => ({ time: c.time, open: 200 - c.open, high: 200 - c.low, low: 200 - c.high, close: 200 - c.close })), sup = Z.open(m, 94.86).find((z) => z.dir === -1 && Math.abs(z.lo - 99.42) < 1e-9), u = Z.origin(m, sup, brk(m), 94.86);
  assert.ok(Math.abs(u.lo - 98.81) < 1e-9 && Math.abs(u.hi - 100.93) < 1e-9, JSON.stringify(u));
});

test("near: a tall zone with no smaller one inside stays whole, his daily supply of 24 Dec 2026, never a slice no candle made", () => {
  const rows = [[104.91, 108.39, 104.77, 106.43], [106.44, 109.73, 105.45, 108.41], [108.42, 108.93, 103.62, 104.67], [104.67, 104.79, 96.11, 97.15], [97.15, 97.42, 93.59, 94.05]];
  const calm = Array.from({ length: 20 }, () => [104.9, 107, 103, 104.9]), after = Array.from({ length: 3 }, () => [94, 97, 92, 95]);
  const d = [...calm, ...rows, ...after].map(([open, high, low, close], i) => ({ time: i * 24 * H, open, high, low, close }));
  const n = Z.near({ "1w": [], "1d": d, "4h": [], "1h": [] }, 105.14, { h4: 1.41, d1: 3.9 }), z = n.held || n.supply.box;
  assert.deepEqual([z.lo, z.hi], [105.45, 109.73]);
});

test("near: in a range the whole 4H pause is the box, never the last pause inside it (his demand of 24 Dec 2026)", () => {
  const four = [[96.67, 97.69, 96.2, 97.29], [97.3, 99.19, 97.29, 99.06], [99.06, 99.2, 97.65, 98.04], [98.05, 99.6, 97.17, 99.41], [99.41, 101.54, 99.06, 100.61], [100.61, 100.62, 99.07, 100.5], [100.45, 101.19, 99.91, 100.28], [100.29, 105.62, 100.29, 105.14]];
  const one = [[100.1, 100.2, 99.0, 100.1], [100.0, 101.19, 99.9, 101.0], [101.0, 101.0, 100.15, 100.25], [100.25, 100.58, 99.91, 100.28], [100.29, 101.24, 100.29, 101.09], [101.09, 102.73, 101.09, 102.46], [102.46, 105.62, 102.44, 105.14]];
  const made = (rows, step) => [...Array.from({ length: 20 }, () => [96.3, 97, 95.8, 96.3]), ...rows].map(([open, high, low, close], i) => ({ time: i * step, open, high, low, close }));
  const n = Z.near({ "1w": [], "1d": [], "4h": made(four, 4 * H), "1h": made(one, H) }, 105.14, { h4: 1.41, d1: 3.9 });
  assert.deepEqual([n.demand.box.tf, n.demand.box.lo, n.demand.box.hi], ["4h", 99.06, 101.54]);
});

test("near: a 1H zone with a fresh 4H range right behind it gives way to the range, on both sides (24 Dec 2026)", () => {
  const four = [[97.05, 97.24, 96.11, 96.72], [96.85, 96.94, 94.56, 95], [94.94, 95.58, 94.72, 95.04], [94.96, 95.21, 94.09, 94.42], [94.39, 95.79, 94.38, 95.45], [95.46, 95.74, 94.95, 95.53], [95.5, 95.67, 94.11, 94.4],
    [94.32, 97.13, 94.3, 96.29], [96.23, 96.85, 95.25, 96.13], [96.19, 96.24, 95.32, 96.05], [96.05, 96.16, 95.42, 95.69], [95.68, 97.27, 95.51, 96.53], [96.6, 97.65, 95.24, 95.67], [95.65, 95.78, 93.88, 95.17], [95.13, 98.54, 94.85, 98.54], [98.53, 102.17, 98.52, 100.85], [100.98, 101.47, 99.86, 100.62]];
  const one = [[97, 98.3, 96.9, 98.2], [98.6, 99.4, 98.55, 99.3], [99.3, 100.2, 98.8, 98.9], [98.9, 100.43, 98.52, 99.9], [99.9, 102.17, 99.8, 102], [102, 102.1, 100.5, 100.7], [100.7, 100.8, 99.7, 99.84]];
  const made = (rows, step, turned) => [...Array.from({ length: 20 }, () => [97, 98, 96, 97]), ...rows].map(([open, high, low, close], i) => turned ? { time: i * step, open: 200 - open, high: 200 - low, low: 200 - high, close: 200 - close } : { time: i * step, open, high, low, close });
  for (const turned of [false, true]) {
    const n = Z.near({ "1w": [], "1d": [], "4h": made(four, 4 * H, turned), "1h": made(one, H, turned) }, turned ? 100.16 : 99.84, { h4: 1.86, d1: 5 }), b = (turned ? n.supply : n.demand).box;
    assert.ok(b && b.tf === "4h" && Math.abs((turned ? 200 - b.hi : b.lo) - 93.88) < 1e-9 && Math.abs((turned ? 200 - b.lo : b.hi) - 97.65) < 1e-9, JSON.stringify(b));
  }
});
