# The critic: the scripts alone, without an AI (26 December 2026, 03:12 to 03:45)

## 1. Verdict
**The rules in the scripts are right, on futures and thin markets too: 0 different in 34,196 closes nobody had read before. As one machine for backtest and Live they are NOT READY:** the 1H line under 1H knows the future in a backtest, `next` forgets a session at its end, and `first.js` answers from an old list.
No setup uses them yet, so nothing false was counted. Mend A to C before the first mix.

**The three to do first:** A (the running hour), B (`next` at a session's end), C (`first` on a list that grows). Each has a test that fails today and a small fix tried on a copy.

## 2. What is wrong, the worst first

**A. The 1H swing under 1H depends on who fills the running hour.** `concepts.js` (`candles`) takes the 1H candle as it is given. The history's candle of the running hour already holds the minutes to come. Live (`detect-live.js` `candlesOf`) gives closed hours only.
| 588 random closes, 7 markets, against the hour made of the candles closed so far | 5m (301) | 15m (287) |
|---|---|---|
| A backtest with the kept hour: another name, price or point (the future) | 37 | 30 |
| Live with closed hours only: other than the chart | 50 | 43 |
| The way of the 1H swing itself another one | 3 and 2 | 3 and 4 |
- `swing.js` `hour` has the same hole (the same 37 and 50): its caller must cut the hour. Structure, levels, sweeps, turns and V's do not read the running hour: 0 different.
- The head of `concepts.js` says "from closed candles alone". That is false for this part. The rounds are safe, there the desk builds the hour itself.
- A teacher names just this: Trading Practice, https://www.youtube.com/watch?v=UhE8agc9KvU 1:02 to 1:22, the bigger candle "with look ahead" on the 15m. His cure is the candle before. Ours has to be the hour so far, because Nexus draws it.
- Fix, in `swings()` of `concepts.js`, before the overlay. With it all three ways of asking agree: 0 of 588, its 10 old tests pass.
```js
if (TF[tf] < TF["1h"] && B["1h"]) B["1h"] = hourNow(B["1h"], B[tf], tf);
const hourNow = (h1, c, tf) => { // the running hour out of the chart's own candles
  const last = c.at(-1), at = last.time - (last.time % TF["1h"]), mine = c.filter((x) => x.time >= at), shut = h1.filter((x) => x.time < at), kept = h1.find((x) => x.time === at);
  if (kept && last.time + TF[tf] === at + TF["1h"]) return [...shut, kept];
  return [...shut, { time: at, open: mine[0].open, high: Math.max(...mine.map((x) => x.high)), low: Math.min(...mine.map((x) => x.low)), close: last.close, volume: 0 }];
};
```

**B. `next` in `levels.js` leaves out the session that has just ended.** It promises "what stands for the candle after the moment". At 11:00 London has ended, `sweeps.js` names its high and low, `next` does not. The plan calls the two the same. The test only looks at the 4H, day and week.
- Ordinary closes, 5m and 15m, BTC ETH SOL LTC: 230 of 8,870 moments differ, one at each session's end.
- Minutes without a trade (COPPER, XYZ100): 765 of 4,250 quiet moments. There `next` also names yesterday's dead sessions after midnight in Berlin (665 names), against his 224 and 225: it asks the last candle for the day, not the clock.
- Fix: in `lines()` give a session's row two more fields, `of: s, seen: c.findLast((x) => O.inSession(x.time, s)).time`. In `next` the filter becomes
  `l.stands && (!l.of || (!(l.running && O.inSession(moment, l.of)) && dayOf(l.seen) === dayOf(moment)))`. With it 0 of 15,776 moments differ, the 13 old tests of levels and age pass.

**C. `first.js` answers from an old list.** It keeps its reading by the list itself. Live adds a candle to the same list, and the answer stays the one of before: 1,357 of 2,760 questions wrong on a list that grew. The years check gives a whole list once, so it cannot see it.
- Fix: keep beside it the list's length and its last candle's time and close, and read anew when they differ. Tried, old tests pass.

**D. Live's daily list is too short for the equal highs.** `candlesOf` gives 610 daily candles, the scripts ask for 2,000 (`WARM`, which no code uses). 21 of 207 daily closes were read differently, 16 of them only in `open`. With 1,000 candles or more: 0 of 93.
On 5m 1,000 candles gave 16 of 96 different, 2,000 gave 0. On thin GOLD even 2,000 lost one old pair still "open" (1 of 60). Fix: give Live the whole daily history, it is short. Let `sweeps.read` say `short: true` when the list is under `WARM` and the market is older.

**E. The first candles of a market.** `levels.read` and `next` throw with 0 to 2 candles, `concepts.js` too, `sweeps.read` with none. Open since the thinkers' report. A new listing would stop a run over 73 markets. Fix in `lines()`: `if (!ov) return { list: [], open: null };`. The same guard in `concepts.js`, not tried.

**F. The moment must be the close to the millisecond.** One millisecond later `sweeps.read` tells nothing, in silence. `levels.read` does the opposite: it tells the same "taken" again at each question until the next candle, 10 minutes later still. Fix: one line in both heads, "moment: a close, never the clock's now", and the caller rounds down.

**G. "Taken" in `liquidity.js` is not "swept".** At 1,365 CHoCHs on 5m and 15m, 191 times it says a level was taken where `turns.js` says none was swept, 22 times the other way. It counts a close past the level that never came back, and hours past it. `playground.py liquidity` still draws by it.
Fix: before the mixes let it ask `turns.js` for `swept`. Until then its word on the screen must not be "swept".

**H. Two numbers that look equal and are not.** The list marks equal highs with "=" (`9625cdc5`). It prints six digits, so a hair is hidden: on BTC 5m 605 pairs print the same and differ, beside 2,826 true ones (ETH 239, LTC 361). The reader sees the same number twice without "=" and cannot know which is higher.
Fix: where the printed numbers are the same and the prices are not, print two digits more. Row 97 of `mistakes.md` is the same trap (103.899 over 103.898).

**I. A chart whose candles do not come is mute for over a minute.** Since `cecb7d55` the page waits 60 s more. With an error ("Did not load.") the words sent 2 s later came after 82 s, before it was about 8. Seen on desk 3. Fix: leave the wait when the chart says it failed, or when newer words are there.

**The failing tests.** I ran them: 1 to 4 fail today, all four pass with the fixes.
```js
// lab/tests/age.test.js style. HOUR, MIN, D = Date.UTC(2023, 0, 11), K = levels-check.js, C = concepts.js, F = first.js
const calm = (a, b) => { const o = []; for (let t = a; t < b; t += MIN) o.push([t, 100, 100.2, 99.8, 100]); return o; };
const barsOf = (m) => Object.fromEntries(Object.entries({ "1m": MIN, ...L.TF }).map(([k, s]) => [k, K.group(m, s, K.RULE.start).map((b) => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: 1 }))]));
test("1 at a session's last close its levels stand for the next candle, at midnight they are gone, traded or not", () => {
  const bars = barsOf([...calm(D - 24 * HOUR, D + 7 * HOUR), [D + 7 * HOUR, 100, 103, 97, 100], ...calm(D + 7 * HOUR + MIN, D + 10 * HOUR)]), london = (l) => l.filter((x) => /^London/.test(x.name)).map((x) => x.p).sort();
  for (const [moment, want] of [[D + 10 * HOUR, [103, 97]], [D + 10 * HOUR + 35 * MIN, [103, 97]], [D + 23.5 * HOUR, []]]) { assert.deepEqual(london(S.read({ tf: "5m", moment, bars, marks: [] }).rest), want); assert.deepEqual(london(L.next({ tf: "5m", moment, bars })), want); }
});
test("2 a list that grows, as Live keeps one, is read anew", () => {
  const p = [100, 99, 98, 97, 98, 99, 98, 97, 96, 95, 96, 97, 98, 99, 100, 101, 100, 99, 98, 97, 96, 95, 94], live = [];
  p.forEach((c, i) => { const o = i ? p[i - 1] : c, t = D + i * MIN; live.push({ time: t, open: o, high: Math.max(c, o) + 0.1, low: Math.min(c, o) - 0.1, close: c }); if (i > 2) for (const dir of [1, -1]) assert.deepEqual(F.first(live, "1m", t + MIN, dir, { t: D, step: HOUR }), F.first(live.slice(), "1m", t + MIN, dir, { t: D, step: HOUR })); });
});
test("3 under 1H the running hour is what the chart's candles made of it, whatever the kept hour says", () => {
  const m = Array.from({ length: 3600 }, (_, i) => { const c = 100 + 5 * Math.sin(i / 500); return [D + i * MIN, c, c + 0.1, c - 0.1, c]; }), open = D + 59 * HOUR, moment = open + 15 * MIN, row = (l) => l.map((c) => [c.time, c.open, c.high, c.low, c.close]), b = barsOf(m), five = b["5m"].filter((c) => c.time < moment);
  const read = (hours) => { const { at, ...x } = C.read({ concept: "candles", tf: "5m", moment, bars: { "5m": row(five), "1h": row(hours) } }); return x; }, right = read(barsOf(m.filter((x) => x[0] < moment))["1h"]);
  assert.deepEqual(read(b["1h"].map((c) => (c.time === open ? { ...c, high: 130, low: 70 } : c))), right); assert.deepEqual(read(b["1h"].filter((c) => c.time < open)), right);
});
test("4 a market's first candles are read as nothing, never thrown", () => { for (const n of [1, 2, 3]) assert.deepEqual(L.next({ tf: "5m", moment: D + n * 5 * MIN, bars: barsOf(calm(D, D + n * 5 * MIN)) }), []); });
```

## 3. Gaps
1. **Futures and quiet markets are in no years script.** COPPER trades in 23 of 100 5m slots, XYZ100 in 24, NATGAS in 46. Add them to `sweeps-years.js`, and ask at quiet closes too: every check so far asks only where a candle closed. B hid there.
2. **No script reads Live's shape.** Live gives `b5, b15, b1h, htf`, the scripts want `bars["5m"]`. The 1m comes from a function, and a V on 5m or 15m needs it. Write one small adapter, used by backtest and Live, and hold it with `live-vs-backtest.js`.
3. **The next levels per candle.** `sweeps.read` gives them at any close, and on 3,000 closes of four futures nothing was met that it had not told before. `rest` has no times, `all` has `from` and `born`. Put both into `rest`. `structure` has "next up" and "next down" at the moment only, that is enough when it is asked at each close.
4. **A stored candle that is one minute short is believed.** `sweeps.js` stops when the 4H row is missing, right. A stale one, or a missing one in `levels.js`, gives a wrong level in silence. Take the pair from the chart's own candles when they cover the period.

## 4. Two ideas, the simplest first
1. **Ask twice, short and long.** Freqtrade, https://www.freqtrade.io/en/stable/recursive-analysis/ : the last row with little history against the last row with much, for each length. My count under D is that, about 20 lines. Make it a test, so `WARM` is measured and not believed.
2. **Keep what Live said and compare it a week later.** Trading Practice 1:47 to 2:14: replay candle by candle, then run it live and hold it against the backtest. UkutaLabs, https://www.youtube.com/watch?v=1O1xBGFiOwI 0:19 to 0:50, names the two faults apart: seeing ahead, and changing afterwards.

Where they differ. TradingView (https://www.tradingview.com/pine-script-docs/concepts/repainting/) and Trading Practice want only finished bigger candles. The trader's Nexus shows the hour so far, and Nexus is the foundation. Freqtrade warns of short histories, the two videos (UkutaLabs up to 3:43) do not.

## 5. Checked and right
| What | Closes | Different |
|---|---|---|
| Script against judge, sweeps, turns, V's, levels, first: the 7 futures, 5m to 1D (seed 27) | 24,580 | 0 |
| The same on LIGHTER, MON, WLD, KAITO, S (seed 28) | 9,616 | 0 |
| Later candles and finished bigger candles in the list, against a list that ends at the moment: all but A and D | 480 closes | 0 (words and prices) |
| `sweeps-years 2`, `vees-years 2`, `levels-years 3`, `swing-years 3`, `structure-years 3`, seed 121226, each fault noticed | 25,073 | 0 |
- **Speed.** On 2,000 candles: sweeps 0.6 ms a close, turns 0.2, V 0.6, levels 1.8, structure 2.4. Live with 73 markets and 5 timeframes: about 2 s. A backtest of one market and year on 5m: about 10 minutes for all, 2.5 for the first three. With the whole history in the list 3 to 10 times more, so always cut to 2,000.
  The judge walks a year in 0.8 s and gives the same words. A walk forward version is worth it only when many years are counted often, and then backtest and Live must both use it.
- **The exam's count.** Charts 25 to 38 now: Claude 9 of 14, the script 14, no drawing fault. Still too rare: touched under, EQL taken. 52 played tests pass.
- **The three web commits.** Candles 9.5 s late: the wide view came, 190 candles, newest at 70. A newer wide view asked meanwhile: right. A step of one candle meanwhile: `send_to` carries the wide view along, right in the code.
  Two lines of words clear the candles by 85 px at 1440x900, 56 at 1280x575, 25 at 390x700. At 1024x420 it is 1 px, at 900x360 they cover the lowest candles by 14. A line that breaks into three covers the newest candle at 1024x420 and at 390x700. On his laptop it is fine. At 390 the box still lies over the price scale (open since the look).
- The last reports: the V on its limit, the undone sweep, the sweep of four candles, all hold in the runs above. The day of the month before (`02756e32`) reads right in the code.

## 6. Not checked
The trader's Chrome: your play was in front, so I looked in a browser without a window. A turned laptop screen that rests (`4d7f77db`) I read and did not play. The futures lie in the exam year or after it: I counted right against wrong there, no price move and no result. Live's real answers over a night. The Pine side. Times when Kraken corrects a candle later. The German captions of UkutaLabs were a machine's.
