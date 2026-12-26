# The critic: is liquidity ready to be called passed (26 December 2026, 04:50 to 05:20)

## 1. Verdict
**NOT PASSED yet, and a clean chart 73 alone would not change that.** The scripts and the judge are right. What is missing is in the questions: the reader is never asked "sweep or run", never which timeframe rules when two disagree, and yesterday's level was never taken on a 5m chart.
**First three:** A (the word for a run), B (the bigger candle, his 234 and 236), C (deal by timeframe). D is a page fault outside the round: the replay can show the future.
Counts are from the kept file of desk 2, charts 25 to 53: 29 charts, 15 days, 123 stops, 35 of them with nothing new. I read all 29 again with today's code: 0 stops changed, script and judge agree at each.

## 2. What is wrong, the worst first

**A. The core question is never asked.** "Late" is the right answer after 2 candles and after 27. The page tells the two apart since tonight ("no sweep, price had stood past it"), the reader's answer does not.
- 49 "late" in the exam: 15 after one candle, 17 after two to four, **17 after five or more. By our own rule those 17 are no sweep, and "late" counted as right.** Most on 15m (10).
- It is asked only by a side door: which levels belong to a CHoCH. Fix, tried on a copy, test 3 passes: a fifth word "back" when it stood past for more than `HOLD` candles. In `want()`, `for n, how in hows(r)`:
```python
def hows(r):
    ago = iter(r.get("ago", []))
    return [(n, "back" if how == "late" and next(ago, 1) > HOLD else how) for n, how, _ in r["did"]]
```
- Mended when the help text names it and `NEED` asks for it 5 times.

**B. "From high to low" is one step down and no more.** The V is asked one step down. Where a turn came first is told by the script and never asked. Nothing looks up, and no moment was read on two charts.
- In these very charts the bigger candle often said the other word at its close. Nobody was asked, nothing was said:

| Swept on | The bigger candle closed past the level | Closed past it one step down first |
|---|---|---|
| 5m (15m, 1m) | 2 of 5 | 3 of 5 |
| 15m (1H, 1m) | **11 of 21** | 18 of 21 |
| 1H (4H, 5m) | 4 of 17 | 10 of 17 |
| 4H (1D, 15m) | 1 of 7 | 4 of 7 |

- Over the learn weeks (`ends.js`, my own, raw minutes and your judge): of 6,439 sweeps in one candle on 15m the hour closed past the level in 24 of 100. On 5m 20 of 100 (4,839), on 1H 26 of 100 (5,124).
- Smallest question, no new feature: for the newest level swept or past whose bigger candle has closed, "on 1H: back or past". The raw minutes judge it. In words: "On 1H the candle closed past it." Ten times live, each pair at least twice, both answers.

**C. The dealer counts a situation once for all timeframes, so 4H fills what 5m lacks.** `lack` in `pick` and `open_chart` holds names without a timeframe. "A day's level taken" stands at 23 of 3 and is never looked for again:

| | 5m | 15m | 1H | 4H | 1D |
|---|---|---|---|---|---|
| Yesterday's level taken | **0** | 3 | 4 | 16 | none |
| Equal highs or lows taken | 5 | 3 | **0** | 2 | 0 |
| London's level taken | **0** | 7 | none | none | none |
| A V down, a V up | 2, **1** | 5, 3 | 6, 6 | 2, 3 | 2, **0** |
| A CHoCH after a level swept | 4 | 12 | 3 | 3 | 3 |

- Too rare everywhere: touched 4 (under price 1), an equal low swept in one candle 1, an equal high 1, "slow in" 4, "wide" on one chart, a BOS as the turn 2. `how-we-test.md` asks each main situation 10 times live, `NEED` in `taken.py` asks 3, 2 and 1. The two bars do not agree.
- **A week with one clock changed never came on a small chart.** Charts 33, 37 and 44 were in one, on 1D and 4H, where no kill zone is drawn. That is the only place it matters.
- **They can be dealt.** On the last 12 days of the round, 01:00 to 01:00, 5m: yesterday's level 9 times, touched 13, an equal high or low swept in one candle 12, a session's 27.
- Fix: `happened(reads, cs, tf)` adds the timeframe for the levels and the V ("a day's level taken, 5m"), `NEED` gets those lines. Then 3 charts with yesterday's level on 5m, 2 on 15m in a clock week.
- Test 7 of `how-we-test.md`, the same day again in another disguise, was never done: `again` is false in all 29.

**D. A jump back in the replay shows candles of the future.** On desk 3, twice from a daily 72 days on, and again from a fresh page. The bar says "Sat 23:10", the chart holds candles up to 1.6 days after it. From the daily: 65 days after, price 184 where it was 99.88. It does not mend itself, only a reload does.
- How: 5m or 1m, a move back past the candles that are loaded (about 7 days on 5m, 1.4 days on 1m, 5 days back on 5m was right). `playground.py go "d-10 09:00"` can do it, `story.py N` on an older chart of the same day too. The exam only goes forward, so no exam chart is touched.
- Why: `startAt` in `nexus-chart.js` takes the list it has. When all of it lies after the moment, `Math.max(1, lastClosed(...))` shows its first candles. "Start over from ten days away" was mended for this once, Claude's `go` was not.
- Fix (read, not tried): in `follow()` of `day-playground.js` leave by the address, as for another day, when `go.moment` is before `c.bars[0].time` or more than 1,000 candles of `go.tf` back. And `startAt` returns false when the moment is before its first candle: no chart is better than the future.
```js
test("a move of Claude's far back shows no candle after the moment", async ({ page, app }) => { // e2e/day-playground.spec.js. Written, not run
  const go = (o) => fs.writeFileSync(path.join(app.dir, "playground", "go.json"), JSON.stringify({ at: Date.now(), id: BLIND_ID, href: DAY, fit: 60 * 300000, tf: "5m", ...o }));
  await page.goto(app.url + DAY); await page.waitForFunction(() => NexusPlay.loaded && ChartView.settled);
  for (const moment of [NINE + 20 * 864e5, NINE]) { go({ moment }); await page.waitForFunction((t) => window.ChartView && ChartView.chart && ChartView.chart.replay.on && ChartView.chart.moment() === t, moment, { timeout: 20000 }); }
  expect(await page.evaluate(() => ChartView.chart.bars.at(-1).time < ChartView.chart.moment())).toBe(true);
});
```

**E. The V is shown without the level it took.** Desk 3, daily, Fri 02:00: "Under PWL, on 1H: a V." PWL is not on the 1H chart, Nexus draws the week on the daily alone. A viewer sees PDL and P4HL and looks for a third. On the 1m the Lunch and PM highs have no name either. My first report (G) asked for this, it was mended on the higher chart only.
- Fix, tried: give each wick its `prices` in `sweeps-ask.js` (both rows), and in `inside()` add one path a price, from `start` to `done` less one small candle, tag "PWL 166.88". Test 1 passes. Seen on desk 3: the line and its name lie clean under the V.

**F. Two levels of one name, told as one.** Same show: "Back under PWH. Price had stood over it for 9 days." while PWH stands untouched at 198.70 on the screen. 27 of 130 told levels had another of their name there. Only the turn says "the older".
- Fix, tried and seen: in `candle_lines` count the prices of `rest` and `open` too when `twice` is built. The page then says "Back under PWH (169.77)."

**G. A good V after "The sweep did not hold".** Desk 3, Tue 23:10, 5m: first "Closed over New York PM high after all. The sweep did not hold.", 23 seconds later on 1m "an upside down V" with no word of it. 8 of 71 wicks in the exam. Fix: the first line of such a V ends "before the level broke." No test ready, the words are yours.
**The failing tests**, for `tests/test_played_taken.py`. All three fail today and pass on my copy, the old ones stay green.
```python
def test_1_the_level_a_v_took_is_in_the_light_on_the_lower_chart(self):
    lit = []
    with mock.patch.object(taken.T, "seen", lambda w, on, line: lit.extend(on) or [{"word": "CHoCH", "dir": "up", "price": 100.5}]):
        taken.inside({"id": "x", "moment": T0 + 9 * STEP}, {**wick(0), "prices": [99]})
    self.assertIn("PDL 99.00", [x.get("tag") for x in lit])
def test_2_an_older_level_of_a_name_that_stands_again_is_told_with_its_price(self):
    r = {**read(did=[("PWH", "late", 169.77)]), "ago": [9], "rest": [["PWH", 198.7]]}
    self.assertIn("PWH (169.77)", taken.candle_lines(c(0, 183, 161, 168.9), r, "1d")[0][1])
def test_3_hours_past_a_level_and_a_sweep_are_two_answers(self):
    r = [read(), {**read(did=[("PDL", "late", 99)]), "ago": [27]}, {**read(did=[("P4HL", "late", 98)]), "ago": [2]}]
    self.assertEqual([x[2] for x in taken.want(r, [c(0, 1, 1, 1), c(1, 1, 1, 1)])["did"]], ["back", "late"])
```

## 3. Is the bar sound
- **What 19 of 20 says.** One miss in 20 fits a reader who is right on 78 of 100 charts (95 of 100 sure). Over the 29 charts it is 23, since chart 43 it is 11 of 11. At 88 stops where something happened, 7 parts were wrong. Say it so. Better than more charts: more live moments of the rare kind.
- **The judge.** It walks forward from raw minutes and shares no code. It shares the rules, the numbers (4 candles, a tenth, the V's limits) and one author. So it finds slips, never a wrong rule: rows 93, 107 and 109 of `mistakes.md` were wrong in both. My own loop on the bare candles for touched, swept, past and late: 165 of 165 the same.
- **The list proves reading of numbers, not of the picture.** Every answer follows from the printed list and its marks. The checklist even wants "Nexus's last break on the picture", but no question fails when the picture was not read. The picture is checked by Nexus's names and prices, by the script. For the day an AI looks at his screen: five charts without a list, asked only what a picture shows: which level, swept or past, V or not. A score of its own.
- **Drawing faults.** The file holds one (chart 53). Charts 39 and 48 were seen by eye and are not in it, so `score` calls 48 clean. The page measures only the newest candle. Give `taken.py` a `fault N WORDS`, as `train.py` has.

## 4. The sources, and where they differ
1. ETM FX, https://www.youtube.com/watch?v=ICdvUHoh4UM 0:38 to 1:11, frames seen, and Fortune Talks, https://www.youtube.com/watch?v=zSuNXfQ-U9I 6:46 to 7:26: **the trend decides.** In an uptrend a high taken is a run, a low taken is a sweep. Ours never asks the trend.
   **I counted it, and it does not show:** stayed past for five closes or more, with the 4H swing and against it: 5m 30 and 32 of 100, 15m 27 and 27, 1H 24 and 25 (7,500, 7,800 and 5,300 levels a side). So do not write their rule in. One line that names the 4H swing is still a help to a viewer.
2. Arjo, https://www.youtube.com/watch?v=ihj01J3_V_U, another film than before, frames seen. 7:18 to 7:38: a run leaves a gap over the very level it took, a sweep does not. 12:09 to 12:30: price is comfortable past it or not. 15:36 to 15:56: a level of the 4H, its sweep read on the 1H. The gap is concept 6: count it there.
3. **Which timeframe holds more: they do not agree.** Islam Sultanov, https://www.youtube.com/watch?v=W0d2F2kWYNQ 0:40 to 1:10: all timeframes are equal, a fresh level beats a big one (a small channel, his results unchecked). PJ Trades, https://www.youtube.com/watch?v=Syzxjuf8nbs 8:37 to 9:18: the 4H place first, then the 15m sweeps London's low in it.
   Our count: yesterday's level stayed past more often than the last 4H's: 15m 32 and 25 of 100, 5m 32 and 29, 1H 26 and 23. **More power here means a bigger move, not a surer turn.** The plan's "holds more" is a theory and says so. Keep it so.
**One idea:** a sweep beside a run, two charts, one question (open since the story report). With A it becomes the lesson of the concept.

## 5. The show as a video (desk 3: 5m, 4H, 1D)
- Good: calm grey, one thing lit, short lines, the V's two arms clear on 1m, 15m and 1H, nothing cut, the way down and back once.
- The words come before the light. On 4H and 1D the glow still stood on another candle while the line was up, for 2 seconds or more. With the sound off a viewer looks at the wrong place. Let the words wait for the light.
- A whole stretch: 62 seconds on 5m, 41 on 4H and 1D. The candles to come are on the chart from the first line: that is the exam. For a video use `story.py`.

## 6. The open points of my earlier reports: do they matter for "passed"
| Point | Now |
|---|---|
| The four of the first report on a wick's end, a lost V, arms by the clock, a wrong CHoCH named | Mended |
| Half a candle told, hours called a sweep, a sweep undone, V or wide, the clock's order | Mended in words. The second not in the answer: A |
| "The same candles one timeframe up" (first report, gap 4) | **Open, blocks: B** |
| A V on 4H and 1D, a BOS as the turn | Came 7 times and 2 times. No V up on 1D |
| Yesterday's level to the tick, a gap over midnight, a clock week | **Open**, the last on 5m or 15m blocks: C |
| The V's limit rests on his one V. The 4H swing said, three titles, the phone | Open, does not block |
| Adapter to Live, 610 daily candles, `liquidity.js`, futures in the years | Open, before the first mix |

## 7. Checked and right
- 2,218 spoilt answers made from the 123 true ones (a word, a side, a level left out, a price 0.05 of 100 off, a V's word): **2,218 caught.**
- My own round, day `b0df1471e7`, 5m: two stops answered by the list, both right with script and judge. It is the day of your first chart and I had seen its answers, so it tests the show and not the reader. **Desk 3 deals the same days as desk 2.**

## 8. Not checked
Charts after 53. The fix of D and its test. A V out of a zone (concept 5). A narrow window. The page innercircletrader.net on sweep and run could not be read. The counts of sections 2B and 4 lean on weeks drawn at random, some twice: read them as sizes, not to the last digit, and they say nothing of an edge.
My own slip: I once started `say` while the show before still ran. Both wrote to the page and my new answer was dropped with "Answered before". Your `tk.py` waits, `say` itself does not: one line that refuses while a play runs would do. My scripts are in this session's scratch folder `lq`.
