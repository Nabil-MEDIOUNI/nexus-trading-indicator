// The killzone setups (D134, engine/killzone-setups.js): the trader's five reviewed London trades are found by the rules, each
// under its own setup name and at its own position; the fill and the result follow the Journal's rules; the levels stand only
// while untaken. Run: node --test cockpit/tests/killzone-setups.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const K = require("../engine/killzone-setups.js");
const T = require("../tools/find-setups.js");

const MIN = 60000;
const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "killzone-trades.json"), "utf8"));
// the trader's positions (cockpit/data/lab/trades.json, 2026-10-16)
const MINE = {
  "SOL 2026-10-04": { setup: "London Asia Sweep, 5m CHoCH 0.5", side: -1, entry: 121.111167, stop: 121.27608, target: 120.864131 },
  // per side since D136 (the trader: "make sure the ones that bring more trades"): the Asia low of this day was traded under
  // before London, the high was not, so the trader's sell at the high counts again
  "SOL 2026-10-05": { setup: "London Asia Sweep, 5m CHoCH 0.5 / PD level stop", side: -1, entry: 121.613058, stop: 122.262327, target: 120.641795 },
  "JTO 2026-10-10": { setup: "London Asia Sweep, 5m CHoCH 0.5 / PD level stop", side: -1, entry: 0.52981, stop: 0.537178, target: 0.518744 },
  "BTC 2026-09-30": { setup: "London Asia Sweep, 5m CHoCH / PD level stop, 1.5R entry, late CHoCH", side: 1, entry: 83111.597436, stop: 82726.642399, target: 83690.369608 },
  "BTC 2026-10-06": { setup: "London Asia Sweep, 5m CHoCH / PD level stop, 1.5R entry", side: 1, entry: 85261.471199, stop: 84955.733596, target: 85721.059636 },
};

for (const f of FIX) {
  const key = `${f.coin} ${f.day}`;
  test(`the finder finds the trader's ${key} trade under its name and at its position, or leaves it by the trader's rule`, () => {
    const m1 = f.m1;
    const c = { b5: bars(f.b5), b1h: bars(f.b1h), htf: { "4h": bars(f.h4), "1d": bars(f.d1), "1w": bars(f.w1) }, minutes: (a, z) => bars(m1.filter((r) => r[0] >= a && r[0] < z)) };
    const got = T.findIn(c, f.coin, f.from, f.to), mine = MINE[key];
    if (mine.notAnyMore) { assert.ok(!got.some((x) => x.side === mine.side && x.kz === "London"), `${key}: ${mine.notAnyMore}`); return; }
    const one = got.find((x) => x.side === mine.side && x.setup === mine.setup);
    assert.ok(one, `${key}: found ${JSON.stringify(got.map((x) => x.setup))}`);
    // within 0.03 percent: "a few pips" (the trader placed JTO's target at 1.502R, the rule at 1.5R)
    for (const k of ["entry", "stop", "target"]) assert.ok(Math.abs(one[k] - mine[k]) / mine[k] < 0.0003, `${key} ${k}: ${one[k]} against the trader's ${mine[k]}`);
    assert.strictEqual(one.outcome.exit, "target"); // each hit its target, as the trader's did
    assert.ok(one.facts.length >= 3 && one.facts.every((x) => !/;| - |–|—/.test(x.text)), "facts in plain words, no dash, no semicolon");
  });
}

const flat = (t0, n, p) => Array.from({ length: n }, (_, i) => ({ time: t0 + i * 5 * MIN, open: p, high: p, low: p, close: p, volume: 1 }));

test("a candle touching both the stop and the target counts the stop; the target before the fill cancels the order", () => {
  const b = flat(0, 10, 100);
  b[1] = { time: 5 * MIN, open: 100, high: 101, low: 100, close: 100.5, volume: 1 }; // fills a buy at 101? no: a buy fills at or under its entry
  const pos = { side: 1, entry: 100, stop: 99, target: 101.5 };
  b[2] = { time: 10 * MIN, open: 100, high: 101.6, low: 98.9, close: 100, volume: 1 };
  assert.deepStrictEqual([K.play(pos, b, 0, Infinity).exit, K.play(pos, b, 0, Infinity).R], ["stop", -1]);
  const c = flat(0, 10, 101);
  c[1] = { time: 5 * MIN, open: 101, high: 101.6, low: 101, close: 101.5, volume: 1 }; // the target before the entry
  assert.deepStrictEqual(K.play(pos, c, 0, Infinity), { filled: false, why: "target reached first" });
  assert.strictEqual(K.play(pos, flat(0, 10, 100.5), 0, 3 * 5 * MIN).why, "not filled in the killzone");
});

test("the templates put a sell's target under its entry and a buy's above", () => {
  // a sell after the take of a high: the stop above, the target below (a sign once flipped this)
  const f = FIX[0], b5 = bars(f.b5), ctx = K.context(b5, bars(f.b1h)), boxes = K.sessionBoxes(b5), days = K.dayLevels(b5);
  let seen = 0;
  for (const kz of boxes.filter((x) => x.start >= f.from - 2 * 864e5)) {
    for (const ev of K.touches(kz, K.kzLevels(kz, boxes, days, b5), b5)) {
      for (const kind of ["reversal", "continuation"]) {
        const p = K.template(ev, ctx, kind);
        if (!p) continue;
        seen++;
        assert.ok(p.side === 1 ? p.stop < p.entry && p.entry < p.target : p.target < p.entry && p.entry < p.stop, JSON.stringify(p));
        assert.ok(Math.abs(Math.abs(p.target - p.entry) / Math.abs(p.entry - p.stop) - 1.5) < 1e-9);
      }
    }
  }
  assert.ok(seen > 0);
});

test("the sessions are on the New York clock and a level stands only while untaken", () => {
  // Monday 5 Oct 2026, summer time: London 02:00 to 05:00 New York is 06:00 to 09:00 UTC
  const f = FIX.find((x) => x.day === "2026-10-05"), b5 = bars(f.b5), boxes = K.sessionBoxes(b5);
  const ldn = boxes.find((x) => x.key === "London" && x.start >= f.from);
  assert.strictEqual(new Date(ldn.start).toISOString(), "2026-10-05T06:00:00.000Z");
  assert.strictEqual(ldn.end - ldn.start, 3 * 3600000);
  const levels = K.kzLevels(ldn, boxes, K.dayLevels(b5), b5);
  for (const lv of levels) {
    const i0 = K.at(b5, lv.since), i1 = K.at(b5, ldn.start);
    for (let i = i0; i < i1; i++) assert.ok(lv.side === "high" ? b5[i].high <= lv.price : b5[i].low >= lv.price, `${lv.kind} was taken at ${new Date(b5[i].time).toISOString()}`);
  }
  assert.ok(levels.some((lv) => lv.kind === "Asia high"));
});

test("London is no setup on the Asia side touched before it, and only the first side London takes counts", () => {
  // the trader, 2026-10-16: "if the low is swept and then it went right up, and then it touches the other level, then it creates a
  // change of character. That's no longer valid" (JTO 10 Oct and BTC 30 Sep stay: nothing touched either level before London)
  const f = FIX.find((x) => x.day === "2026-10-10"), b5 = bars(f.b5), boxes = K.sessionBoxes(b5), days = K.dayLevels(b5);
  const ctx = K.context(b5, bars(f.b1h), { "4h": bars(f.h4), "1d": bars(f.d1), "1w": bars(f.w1) }, (a, z) => bars(f.m1.filter((r) => r[0] >= a && r[0] < z)));
  const ldn = boxes.find((x) => x.key === "London" && x.start >= f.from), lv = K.kzLevels(ldn, boxes, days, b5).find((x) => x.kind === "Asia high");
  const ev = K.touches(ldn, [lv], b5)[0];
  assert.ok(K.london(ev, ctx, days), "the day as it was: the setup");
  // per side (D136): the Asia high touched before London leaves no sell at it; the low touched before London leaves it standing
  const pre = b5.map((b) => ({ ...b })), k = K.at(pre, ldn.start) - 3;
  pre[k].high = lv.box.high;
  assert.strictEqual(K.london(ev, K.context(pre, bars(f.b1h), { "4h": bars(f.h4), "1d": bars(f.d1), "1w": bars(f.w1) }, ctx.minutes), K.dayLevels(pre)), null);
  const low = b5.map((b) => ({ ...b }));
  low[k].low = lv.box.low;
  assert.ok(K.london(ev, K.context(low, bars(f.b1h), { "4h": bars(f.h4), "1d": bars(f.d1), "1w": bars(f.w1) }, ctx.minutes), K.dayLevels(low)), "the other side touched before London: the setup stands");
  // the Asia low taken in London before the high: the high's change of character is no setup
  const first = b5.map((b) => ({ ...b })), j = K.at(first, ldn.start) + 1;
  first[j].low = lv.box.low;
  if (j < ev.i) assert.strictEqual(K.london(ev, K.context(first, bars(f.b1h), { "4h": bars(f.h4), "1d": bars(f.d1), "1w": bars(f.w1) }, ctx.minutes), K.dayLevels(first)), null);
});

test("a session with a gap of hours inside it is one box with the whole session's high and low (a thin coin)", () => {
  // the audit of 2026-10-17 (D139): CRV on 26 Apr 2024 traded in 58 five minute slots; London's box started again after a gap of
  // more than two hours and the later part overwrote the session, so its high read 0.438 where the candles say 0.442
  const f = FIX.find((x) => x.day === "2026-10-05"), b5 = bars(f.b5), boxes = K.sessionBoxes(b5);
  const ldn = boxes.find((x) => x.key === "London" && x.start >= f.from), i0 = K.at(b5, ldn.start), i1 = K.at(b5, ldn.end);
  // the same candles with the middle of London missing (two and a half hours of no trades), the first candle the session's high
  const thin = b5.slice(0, i0 + 1).concat(b5.slice(i1 - 4));
  thin[i0] = { ...thin[i0], high: ldn.high * 1.01 };
  const again = K.sessionBoxes(thin).filter((x) => x.key === "London" && x.start === ldn.start);
  assert.strictEqual(again.length, 1, "one London box");
  assert.strictEqual(again[0].high, ldn.high * 1.01, "the session's high from before the gap");
  assert.strictEqual(again[0].end, ldn.end);
});
