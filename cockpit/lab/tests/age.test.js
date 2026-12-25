// A level has an age, and every script gives it the same one (the trader's 224 and 225, and the critic, 25 Dec 2026: at the close of midnight one script
// still counted the day's kill zones, another did not, a third never let them go). One made up day, asked at 23:55, 00:00 and 00:05 in Berlin.
"use strict";
const { test } = require("node:test"), assert = require("node:assert");
const L = require("../levels.js"), K = require("../levels-check.js"), S = require("../sweeps.js"), Q = require("../liquidity.js");
const M = 60000, H = 60 * M, D = 24 * H, FIVE = 5 * M, start = Date.UTC(2023, 6, 3), midnight = Date.UTC(2023, 6, 11, 22); // a Tuesday in summer: Berlin's midnight is 22:00 UTC
// quiet around 100. London makes 101 and 99, nothing reaches them before midnight, a candle at 00:10 trades through both
const price = (t) => { const h = ((t - (midnight - 22 * H)) / H); return h >= 6 && h < 9 ? (h < 7 ? [101, 99.5] : [100.5, 99]) : t === midnight + 2 * FIVE ? [102, 98] : [100.2, 99.8]; };
const minutes = []; for (let t = start; t < midnight + 2 * H; t += M) { const [h, l] = price(t - t % FIVE); minutes.push([t, 100, h, l, 100]); }
const built = (span) => { const box = new Map(); for (const [t, o, h, l, c] of minutes) { const k = span === 7 * D ? t - ((Math.floor(t / D) + 3) % 7) * D - t % D : t - t % span, x = box.get(k); if (!x) box.set(k, { time: k, open: o, high: h, low: l, close: c, volume: 1 }); else { x.high = Math.max(x.high, h); x.low = Math.min(x.low, l); x.close = c; } } return [...box.values()]; };
const bars = { "5m": built(FIVE), "15m": built(3 * FIVE), "1h": built(H), "4h": built(4 * H), "1d": built(D), "1w": built(7 * D) };

test("today's kill zones count until midnight in Berlin, and at its own close they are dead, in every script", () => {
  const judge = K.reader(minutes, K.byDate);
  for (const [moment, alive] of [[midnight - FIVE, true], [midnight, false], [midnight + FIVE, false]]) {
    const say = new Date(moment).toISOString(), names = (l) => l.some((x) => /^London/.test(x.name) && !x.old && !x.running);
    assert.equal(names(L.read({ tf: "5m", moment, bars }).all), alive, `levels at ${say}`);
    assert.equal(names(judge("5m", moment).list), alive, `the judge at ${say}`);
    const cut = Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, l.filter((c) => c.time + (k === "1w" ? 7 * D : L.TF[k] || 7 * D) <= moment)]));
    assert.equal(S.levels(cut, "5m", moment, []).some((x) => /^London/.test(x.name) && x.gone > moment), alive, `sweeps at ${say}`);
  }
});
test("a line price meets after midnight was not taken: it was dead", () => {
  for (const dir of [1, -1]) assert.deepEqual(Q.levels(bars, "5m", dir).filter((l) => /London/.test(l.name) && l.takenAt >= midnight), []);
  // the same candle an hour before midnight takes it
  const early = { ...bars, "5m": bars["5m"].map((c) => (c.time === midnight - H ? { ...c, high: 102, low: 98 } : c)) };
  for (const dir of [1, -1]) assert.equal(Q.levels(early, "5m", dir).filter((l) => /London/.test(l.name) && l.takenAt === midnight - H).length, 1);
});

test("at the close of a 4H, a day and a week every script gives the next candle the new pair", () => {
  const wave = (t) => { const k = (t - start) / H; return [100 + (k * 7) % 5, 98 - (k * 3) % 4]; }; // every hour another high and low, so an old pair never equals the new one
  const one = []; for (let t = start; t < start + 15 * D; t += FIVE) { const [h, l] = wave(t); one.push({ time: t, open: 99, high: h, low: l, close: 99, volume: 1 }); }
  const join = (span, off = 0) => { const box = new Map(); for (const c of one) { const k = Math.floor((c.time - off) / span) * span + off, x = box.get(k); if (!x) box.set(k, { ...c, time: k }); else { x.high = Math.max(x.high, c.high); x.low = Math.min(x.low, c.low); } } return [...box.values()]; };
  const b = { "5m": one, "15m": join(3 * FIVE), "1h": join(H), "4h": join(4 * H), "1d": join(D), "1w": join(7 * D, 4 * D) }, week = start + 14 * D, line = (l) => l.filter((x) => /^P/.test(x.name)).map((x) => `${x.name} ${x.p}`).sort();
  let turned = 0;
  for (const [tf, moments] of [["5m", [week - 4 * H, week - 4 * H + FIVE, week - 24 * H, week]], ["15m", [week - 8 * H, week - 24 * H]], ["1h", [week - 4 * H, week - 3 * H, week]], ["4h", [week - 24 * H, week - 20 * H]], ["1d", [week, week - 24 * H]]]) for (const moment of moments) {
    const cut = Object.fromEntries(Object.entries(b).map(([k, l]) => [k, l.filter((c) => c.time + (k === tf ? L.TF[k] : 0) <= moment - (k === tf ? 0 : 1))]));
    const born = S.levels(cut, tf, moment, []).filter((x) => x.gone === Infinity && /^P/.test(x.name)), now = line(L.next({ tf, moment, bars: b }));
    assert.deepEqual(now, line(born), `${tf} ${new Date(moment).toISOString()}`); assert.ok(now.length);
    if (JSON.stringify(now) !== JSON.stringify(line(L.read({ tf, moment, bars: b }).all.filter((x) => x.stands)))) turned++;
  }
  assert.ok(turned >= 6, `the pair turned over at ${turned} of them`);
});
