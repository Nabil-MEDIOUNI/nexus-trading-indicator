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
      boxes++; assert.equal(box.dir, dir); assert.ok(box.lo < box.hi && box.hi - box.lo <= 1.25 * h4 + 1e-9, `run ${run}: a box too tall to act on`);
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
