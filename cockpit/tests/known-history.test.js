// The made up history of tests/fixtures/known-history.js holds exactly what its answer key says (the old plan (git 118643b9^),
// phase 0). Every later deciding test stands on it, so the key is checked here against the minutes that were written, and
// the engine's reading of the history is checked against a second reading written here. Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { DatabaseSync } = require("node:sqlite");
const H = require("./fixtures/known-history.js");
const T = require("../tools/history-candles.js");
const K = require("../tools/rule-kit.js");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-known-"));
const built = H.build(dir), db = new DatabaseSync(built.file, { readOnly: true });
test.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const M5 = 5 * H.MIN;
const minutes = (coin, a, z) => db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, a, z);
// the candles the kit reads, up to a moment: only candles closed by then
function candles(coin, to) {
  const closed = (tf, back) => T.load(db, coin, tf, to - back, to).filter((b) => b.time + H.TF[tf] <= to);
  return { b5: closed("5m", 50 * H.DAY), b15: closed("15m", 70 * H.DAY), b1h: closed("1h", 140 * H.DAY), htf: { "4h": closed("4h", 430 * H.DAY), "1d": closed("1d", 610 * H.DAY), "1w": closed("1w", 690 * H.DAY) } };
}
const whole = Object.fromEntries(built.markets.map((coin) => [coin, candles(coin, built.to)]));

test("the answer key names every weekday of the span, a market, with the three kinds of day", () => {
  assert.deepStrictEqual(built.markets, ["BTC", "ETH"]);
  for (const coin of built.markets) {
    const mine = built.days.filter((d) => d.coin === coin);
    assert.strictEqual(mine.length, 15, "three weeks of weekdays");
    assert.deepStrictEqual([...new Set(mine.map((d) => d.kind))].sort(), ["near", "none", "taken"]);
    for (const d of mine) assert.strictEqual(d.berlinStart, d.start - H.HOUR, "in January Berlin is one hour ahead");
  }
  const btc = built.days.filter((d) => d.coin === "BTC").map((d) => d.kind), eth = built.days.filter((d) => d.coin === "ETH").map((d) => d.kind);
  assert.notDeepStrictEqual(btc, eth, "the two markets do not plant the same day the same way");
});

test("the minutes hold every number of the key", () => {
  for (const d of built.days) {
    const name = `${d.coin} ${new Date(d.start).toISOString().slice(0, 10)} ${d.kind}`;
    const day = minutes(d.coin, d.start, d.start + H.DAY), asia = day.filter((m) => m.t >= d.start + H.HOUR && m.t < d.start + 5 * H.HOUR);
    assert.strictEqual(day.length, 1440, name);
    assert.strictEqual(Math.min(...asia.map((m) => m.l)), d.asiaLow, `${name}: the Asia low`);
    assert.strictEqual(Math.max(...asia.map((m) => m.h)), d.asiaHigh, `${name}: the Asia high`);
    assert.strictEqual(Math.min(...day.map((m) => m.l)), d.low, `${name}: the day's low`);
    assert.strictEqual(Math.max(...day.map((m) => m.h)), d.high, `${name}: the day's high`);
    assert.strictEqual(day.find((m) => m.l === d.low).t, d.lowAt, `${name}: the first minute at the day's low`);
    const after = day.filter((m) => m.t >= d.start + 5 * H.HOUR), under = after.filter((m) => m.l < d.asiaLow);
    if (d.kind === "taken") {
      assert.strictEqual(under[0].t, d.takenAt, `${name}: the first minute under the Asia low`);
      assert.strictEqual(after.find((m) => m.t > d.lowAt && m.c > d.asiaLow).t, d.backAt, `${name}: the first minute that closes back above it`);
      assert.ok(d.takenAt >= d.start + 7 * H.HOUR && d.backAt < d.start + 10 * H.HOUR, "all of it inside London");
    } else {
      assert.deepStrictEqual([under.length, d.takenAt, d.backAt], [0, null, null], `${name}: the Asia low is never taken`);
      const reach = Math.min(...after.map((m) => m.l)) - d.asiaLow;
      if (d.kind === "near") assert.ok(reach > 0 && reach < 0.06, `near comes within 0.05 of it (${reach})`);
      else assert.ok(reach > 0.25, `none stays away from it (${reach})`);
    }
  }
});

test("the evening holds what the key plants: an open away from the last close, a fast minute, the Berlin day's last minute", () => {
  for (const d of built.days) {
    const e = d.evening, name = `${d.coin} ${new Date(d.start).toISOString().slice(0, 10)} ${e.kind}`;
    const [before, m, after] = minutes(d.coin, e.at - H.MIN, e.at + 2 * H.MIN);
    if (e.kind === "open away") {
      assert.deepStrictEqual([before.c, m.o], [e.from, e.to], `${name}: the last close, then the open away from it`);
      assert.ok(e.from - e.to > 0.19, "far enough for an entry to sit between them");
      assert.strictEqual(d.kind, "taken");
    } else if (e.kind === "fast") {
      assert.deepStrictEqual([m.o, m.h, m.l, m.c], [e.from, e.from, e.to, e.to], `${name}: one minute, all the way down`);
      assert.strictEqual(after.c, e.from, "and back in the next");
      assert.strictEqual(d.kind, "near");
    } else {
      assert.deepStrictEqual([m.o, m.c], [e.from, e.to], name);
      assert.strictEqual(e.at + H.MIN, d.berlinStart + H.DAY, "the last minute of the Berlin day");
      assert.strictEqual(d.kind, "none");
    }
  }
  // every other minute of the span opens where the one before closed: the open away is the only one that does not
  for (const coin of built.markets) {
    const all = minutes(coin, built.from, built.to), away = [];
    for (let i = 1; i < all.length; i++) if (all[i].o !== all[i - 1].c) away.push(all[i].t);
    assert.deepStrictEqual(away, built.days.filter((d) => d.coin === coin && d.evening.kind === "open away").map((d) => d.evening.at), coin);
  }
});

test("every candle of the span is its own minutes, on every timeframe", () => {
  for (const coin of built.markets) {
    const all = minutes(coin, built.from, built.to), first = all[0].t;
    for (const [tf, ms] of Object.entries(H.TF)) {
      const bars = T.load(db, coin, tf, built.from, built.to).filter((b) => b.time + ms <= built.to), n = ms / H.MIN;
      assert.ok(bars.length > 0, `${coin} ${tf}`);
      for (const b of bars) {
        const i = (b.time - first) / H.MIN, own = all.slice(i, i + n);
        assert.strictEqual(own.length, n, `${coin} ${tf} ${b.time}`);
        let h = -Infinity, l = Infinity;
        for (const m of own) { if (m.h > h) h = m.h; if (m.l < l) l = m.l; }
        assert.deepStrictEqual([b.open, b.high, b.low, b.close], [own[0].o, h, l, own[n - 1].c], `${coin} ${tf} ${b.time}`);
      }
      if (tf === "1w") assert.strictEqual(new Date(bars[0].time).getUTCDay(), 1, "a week starts on Monday");
    }
  }
});

// A second reading of which session levels are taken, written here from the candles and the clock alone: the three most
// recent ended sessions of a kind keep their high and their low open until a later candle outside that session reaches
// one, at its price or beyond (a touch at the price takes a line, docs/research/london/FAMILY-CARD.md item 1). In January New York is five hours behind the clock of the candles.
const SESSIONS = { Asia: [20, 24], London: [2, 5], NYAM: [9.5, 11], NYLunch: [12, 13], NYPM: [13.5, 16] };
function secondReading(bars) {
  const out = [];
  for (const [key, [from, to]] of Object.entries(SESSIONS)) {
    let cur = null, was = false;
    const open = [];
    for (const b of bars) {
      const hour = (((b.time / H.HOUR - 5) % 24) + 24) % 24, inside = hour >= from && hour < to;
      if (inside) {
        if (!was) cur = { high: b.high, low: b.low };
        else { cur.high = Math.max(cur.high, b.high); cur.low = Math.min(cur.low, b.low); }
      } else {
        if (was) { open.push({ high: cur.high, low: cur.low }); if (open.length > 3) open.shift(); }
        for (const o of open) {
          if (o.high !== null && b.high >= o.high) { out.push(`${key} high ${o.high} ${b.time + M5}`); o.high = null; }
          if (o.low !== null && b.low <= o.low) { out.push(`${key} low ${o.low} ${b.time + M5}`); o.low = null; }
        }
      }
      was = inside;
    }
  }
  return out;
}

test("the engine names exactly the levels a second reading says are taken, highs, lows and weekends too", () => {
  for (const coin of built.markets) {
    const c = whole[coin], mine = new Set();
    // every 5m close of the span: a taken level is in the kit's list at the close it is known at
    for (let t = built.from + M5; t <= built.to; t += M5) for (const e of K.at(c, t).tf["5m"].taken) mine.add(`${e.key} ${e.side} ${e.price} ${e.at}`);
    const at = (s) => Number(s.split(" ")[3]);
    const inSpan = (s) => at(s) > built.from && at(s) <= built.to; // both readings walk the same candles, so the levels open at the start are the same
    const theirs = secondReading(c.b5).filter(inSpan).sort(), got = [...mine].filter(inSpan).sort();
    assert.ok(theirs.length > 100, `${coin}: ${theirs.length} taken levels in the span`);
    assert.deepStrictEqual(got, theirs, coin);
    // and what was planted on purpose is among them, known at the close of the 5m candle that took it
    for (const d of built.days.filter((x) => x.coin === coin)) {
      const close = d.takenAt === null ? null : Math.floor(d.takenAt / M5) * M5 + M5;
      // on its own day: a later day that falls further can still take an earlier day's low, and the second reading says so
      const hits = got.filter((s) => s.startsWith(`Asia low ${d.asiaLow} `) && at(s) <= d.start + H.DAY);
      assert.deepStrictEqual(hits, d.kind === "taken" ? [`Asia low ${d.asiaLow} ${close}`] : [], `${coin} ${d.kind} ${new Date(d.start).toISOString().slice(0, 10)}`);
    }
  }
});

test("the engine sees the gap a quiet London leaves, from the close it is known at until it is closed through", () => {
  for (const d of built.days.filter((x) => x.gap)) {
    const c = whole[d.coin], has = (t) => K.at(c, t).tf["5m"].gaps.some((g) => g.dir === 1 && g.lo === d.gap.lo && g.hi === d.gap.hi && g.at === d.gap.knownAt);
    assert.strictEqual(has(d.gap.knownAt - M5), false, "not before its third candle closes");
    assert.strictEqual(has(d.gap.knownAt), true, `${d.coin} ${new Date(d.start).toISOString().slice(0, 10)}: known at its close`);
    assert.strictEqual(has(d.start + 14 * H.HOUR), true, "still open in the afternoon");
    assert.strictEqual(has(d.start + 22 * H.HOUR), false, "gone once the price closed back through it");
  }
});

test("what the engine says at a close never changes when later candles arrive", () => {
  for (const coin of built.markets) {
    // 16 closes across the span, each read once with the history cut there and once with all of it
    for (let i = 1; i <= 16; i++) {
      const t = built.from + H.DAY + Math.floor((i * (built.to - built.from - 2 * H.DAY)) / 16 / M5) * M5;
      assert.deepStrictEqual(K.at(whole[coin], t), K.at(candles(coin, t), t), `${coin} ${new Date(t).toISOString()}`);
    }
  }
});

test("the server's tests can build it: the command prints the same answer", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-known-cli-"));
  const r = spawnSync(process.execPath, ["--no-warnings", path.join(__dirname, "fixtures", "known-history.js"), out], { encoding: "utf8", maxBuffer: 16 << 20 });
  assert.strictEqual(r.status, 0, r.stderr);
  const got = JSON.parse(r.stdout);
  assert.deepStrictEqual([got.markets, got.from, got.to, got.days], [built.markets, built.from, built.to, built.days]);
  assert.ok(fs.statSync(got.file).size > 0);
  fs.rmSync(out, { recursive: true, force: true });
});

test("a folder an older run left behind does not stop the build", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "known-")), a = H.build(dir), b = H.build(dir);
  assert.notStrictEqual(a.file, b.file); assert.ok(fs.existsSync(b.file)); fs.rmSync(dir, { recursive: true, force: true });
});
