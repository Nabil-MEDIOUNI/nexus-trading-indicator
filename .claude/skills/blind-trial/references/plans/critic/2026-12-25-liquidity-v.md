# The critic: liquidity and the V over two timeframes (25 December 2026, 22:50 to 23:06)

## 1. Verdict
**NOT PASSED, and nobody claimed it was: 3 warm up charts are played.** The script does what the plan says (0 different in 9,591 closes, two new seeds). But script and judge
share the plan's blind spots: a wick left "waiting" for good, a V that has failed and never says so, a V measured in candles that were not there.

## 2. What is wrong, the worst first
Counts: my own probe, 7 markets, 5m to 4h, seeds 77, 4242 and 9: 1,140 wicks, 466 of them a V. The judge agrees with the script in all of these, so no years check can find them.

**A. A wick stays "waiting" for good when the next candle is a wick too.** 29 wicks. In truth 17 had failed, 11 had turned, 1 had no turn. `vees.js` keeps only the newest wick a side
(`Math.max(... shut)`), the judge too (`last[side]`). In the round `wicks()` then keeps "waiting" as the last word, so a reader who says "failed" is marked wrong.
The plan names this situation ("a new sweep while the first waits") and no test holds it.
Fix: read every wick of the last two closes. Leave an older one out only when the newer began in or before it. I tried this on a copy: test 1 below and the old made up tests pass.
```js
const newest = Math.max(...taken.map((l) => l.shut)), begins = Math.min(...taken.filter((l) => l.shut === newest).map((l) => l.i));
for (const shut of [...new Set(taken.map((l) => l.shut))].filter((x) => x === newest || x < begins).sort((a, b) => a - b)) { /* the body as it is */ }
```
The judge needs a list instead of `last[side]`, written apart.

**B. A V that has failed is never told.** In 61 of 466 (13 in 100) price went past the point again before the next candle of the chart closed. The page still says "a V" and stops there.
Situation 18 of the plan says "the V told before is not changed, it has failed". `turns.js` has `failed()`, `vees.js` has nothing and `taken.py` calls neither.
Fix: give `beaten` (the close of the small candle that went past) beside the word, and one line: "Price went past the point since. This V has failed." Test 2.

**C. The arms count candles, not time.** Minutes without a trade have no candle. For 72 of 466 (15 in 100) the word is another one when the arms are measured by the clock.
Worst: a V "4 candles up, 1 back" where the one candle back came 117 minutes later (BTC 15m, 28 August 2025, 10:15 UTC, 116 of 122 minutes missing).
"Price moves fast" (234) is about time. The judge counts the same way. Fix: in `v-shape.js` arms = time between the candles divided by the timeframe, the rest at the point too. A wick with a long
silence inside gets no word. Test 3. The plan lists "a gap in the 1m" and no test holds it.

**D. The words name a CHoCH the chart does not show.** Desk 3, seen twice. 4H wick, looked at on 15m: "then the CHoCH up", while the only marks there are BOS (green) and CHoCH (red, down).
1H wick, on 5m: "a CHoCH down", the marks are BOS (red) and CHoCH (green). Nexus keeps its last two breaks, `broken()` then lights the way only and keeps the words. A beginner looks for
the CHoCH, finds one, and it is the wrong one. Fix: when `broken()` gets nothing, say "then price closed under 105.66", never the name. Test: `inside()` with a break the light does not
find must not write "CHoCH" or "BOS".

**E. The V is told although the lower timeframe has turned back since.** 43 of 466: before the wick's own candle closed, Nexus had already broken the other way on the lower chart.
TTrades wants the close back and the lower turn to hold together. Fix: a flag `back again` and the same line as in B. No new word.

**F. The V can lie wholly past the level.** 43 of 466: the turn's candle closed while price was still past the level. Example: BTC 15m, 29 November 2017, 20:00 UTC, level 9,411, point 9,000,
line 9,299, turn closed at 9,300. It is a V, but not yet a return over the liquidity. The sources do not settle it. My advice: the turn is the first break whose close is back on the level's
first side. Test 4. Write the choice in the plan, whichever it is.

**G. The look: the V is hard to see.** On 1m his example is about 30 of 1,100 pixels wide: 5 candles among 180. The level that was swept is neither named nor lit there, so "inside the wick" of
what? His word (233): "be visible V shape on lower". Fix: open the lower chart on about 60 candles around the wick, and begin "Under New York PM low, on 1m: a V." The light itself is right
and reads well. From the move down to the light it took 9 to 38 seconds a wick on my page while desk 2 played too. The words stood there first with nothing lit. Measure it alone on desk 2.

**H. The made up tests are thin.** I broke the script in 23 ways on a copy. The made up tests noticed 11. Of the 12 missed, the years test noticed 10, one ran out of time ("any width"), and one
was noticed by neither: `x.knownAt < limit` to `<=` (one small candle that goes past the point and closes past the line). Two of the missed ones let the script look ahead. A computer without
the history skips the years test and would see none. Test 5 catches the tie. For looking ahead: give `breaks` of the whole day at a moment where the turn comes one minute later, and ask for "waiting".

**The failing tests** (paste at the end of `lab/tests/vees.test.js`. Run on a copy: 1 to 4 fail today. 5 passes today and fails with the rule broken.)
```js
const early = [...DAYS, ...path(at(5), [100.1, 100.3, 100.1, 99.95, 99.9]), ...calm(at(5, 5), at(5, 20))]; // the Asia high is used up, yesterday's high stands
const lastWords = (m, a, b) => { const bars = barsOf(m), out = new Map(); for (let t = a; t <= b; t += 5 * MIN) for (const v of V.read({ tf: "5m", moment: t, bars })) if (v.side === "high") out.set(v.back, v.word); return [...out.values()]; };
test("1 a wick is told to its end though the next candle is a wick too", () => {
  const m = [...DAYS, ...path(at(5), [100.1, 100.4, 100.45, 100.3, 100.15]), ...path(at(5, 5), [100.3, 100.6, 100.75, 100.6, 100.5]), ...calm(at(5, 10), at(5, 20))];
  assert.deepEqual(lastWords(m, at(5, 5), at(5, 20)), ["failed", "no turn"]); // today: ["waiting", "no turn"]
});
test("2 price past the point after the turn: the V stands and is told as failed since", () => {
  const r = high([...early, ...path(at(5, 20), [100.35, 100.8, 100.3, 99.8, 99.7]), ...path(at(5, 25), [100.2, 100.9, 101.2, 101.4, 101.5])]);
  assert.equal(r.word, "V"); assert.equal(r.beaten, at(5, 27)); // today: undefined
});
test("3 the arms are measured in time: a silence is no fast arm", () => {
  const c = [[100, 99], [100.2, 99.9], [103, 100.1], [102.9, 99.5]].map(([high, low], i) => ({ time: (i < 3 ? i : 120) * MIN, open: low, high, low, close: i === 3 ? 99.5 : high }));
  assert.notEqual(shape(c, 2, 3, 100, -1, 0.5).word, "V"); // one candle back, 118 minutes later
});
test("4 a V needs its turn's close back on the level's first side", () => {
  const r = high([...early, minute(at(5, 20), 99.9, 101.2), minute(at(5, 21), 101.2, 101.8), minute(at(5, 22), 101.8, 101.0), minute(at(5, 23), 101.05, 102.4, 0.02, 0), minute(at(5, 24), 102.4, 100.8), ...path(at(5, 25), [100.75, 100.7, 100.65, 100.6, 100.5])]);
  assert.notEqual(r.word, "V"); // today "V", closed at 100.8 over 100.6
});
test("5 one small candle past the point that also closes past the line has failed", () => {
  const m = [...early, ...path(at(5, 20), [100.3, 100.6, 100.75, 100.6, 100.55]), minute(at(5, 25), 100.55, 99.6, 0.4), ...[1, 2, 3, 4].map((k) => minute(at(5, 25 + k), 99.6, 99.6))];
  assert.equal(high(m).word, "failed");
});
```

## 3. Gaps, and how to bring each one on screen
1. **The line between V and "slow back" rests on one V of his.** About 3 in 10 turns are "slow back" and he has never seen one named so. 1 in and 4 back is a V, 1 in and 5 back is not, unless it is
   fast. Collect six borderline shapes on school days for his yes or no when he is back. Until then call the limit ours.
2. **"Touching a certain level" (234).** We say: touched to the tick is used up, no V to ask about. His words name touching first. Keep the rule, but count such V's and show him one.
3. **"Passing a certain zone" (234).** Zones are concept 5. A V out of a zone is then a must there, and concept 4 is only half his definition until it is.
4. **"How different hold more power" (234).** Nothing asks it. In `say`: "the same candles one timeframe up: closed back or past?" The case to look for: 5m swept, 15m closed past.
5. **A U never came.** 0 in both years runs, so that broken rule was never noticed there and the check ends as failed. Say in the plan that only the made up test holds it, or drop the word.
6. **Never played yet** (3 charts): a V on 4H and 1D, a BOS as the turn (30 of 941 readings in the years), a wick on each side at once (38), an EQH taken, a week's level, a chart week with one clock changed.

## 4. Ideas from the sources
Read whole: the captions of both (the second in an Arabic translation), and one frame of the first seen. Neither was on the list.
1. **"Two times past it" tells the run.** Arjo, https://www.youtube.com/watch?v=Fom_7tuVqmc 7:10, 14:22, 14:40: once past the level is open, back to it and past it a second time is a run, price is
   "comfortable" there. We call the second time "a used level, no news" (37 times in 3 charts). One line would do: "Closed past it again: the sweep did not hold." It goes with B.
2. **Slow is no confirmation.** Smart Risk, https://www.youtube.com/watch?v=WNkFCv0CJvI 5:40 to 6:30: staying there, going sideways or creeping back proves nothing. That backs "slow back". At 9:30 to 10:10 he marks the session on 15m and
   goes down to 5m or 1m. At 8:00 he waits for a second, smaller sweep inside the turn.

Where they differ. From him: both name session highs and lows, Arjo adds every candle's high. From each other: Smart Risk counts only big outer levels at session hours, Arjo any swing. He takes the CHoCH, Smart Risk the
CISD. A written guide (https://www.tradingview.com/chart/ETHUSDT.P/b318aIWW-A-Liquidity-Sweep-Doesn-t-Mean-Reversal-Here-s-Why/) says several closes past the level are acceptance: that backs the two candle limit. Their claims about winning were not counted.

**The video, with the sound off:** higher chart, level lit, wick. Then "What happened inside?", the lower chart close up, the two arms drawn one after the other, one line. Today the arms and the words come at once.

## 5. Checked and right
- `vees-years.js 2 9071`: 3,873 closes, 0 different. `3 20261225`: 5,718 closes, 0 different. `sweeps-years.js 1 991`: 0 different in 1,800. `test_played_taken.py`: 17 pass.
- His own V is a V. The fast arm rule decides few cases (noticed at 4 and 2 closes), so it did not open the door wide. The pairs 15m with 1m and 1H with 5m are the teachers'.
- The lit way, its point and its break price are Nexus's on 1m. The chart went down and came back up. No words were cut and the words covered no candle of the wick.
- Without `NEXUS_JOURNAL_DIR` the round refuses to start.

## 6. Not checked
Narrow windows. The 1D wick on 1H. The daily rounds of the older concepts. The full answer through `say` on desk 3: I called its show functions. Two of my own shows ran into each other once, so I judged no jump between timeframes.
The page thepatternsite.com on V bottoms refused me. I did not check the second part of `sweeps.js` again beyond the years. Desk 3 keeps an open chart 1 of this round (`taken-chart.json`), nothing answered.
