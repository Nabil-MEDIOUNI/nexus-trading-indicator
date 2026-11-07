# Idea 3: progress

Prompt: `IDEA_03_PROMPT.md` at the root. State: step 1 done. Next: step 2, a case file for every event of the learning
set with the reading of `reading.md` (`cases.js`, one line per event with the nine parts and the story), then the hand
sample on the replay chart (60 reversals that reached the London open, 60 that went back beyond the sweep extreme, 60
with no change of character inside London), the comparison field by field, and the second pass. Nothing is counted in
step 2. Its rules section goes into `rules.md` first.

## Done

- **2026-11-07 17:50 to 18:10, step 0, set up.** `rules.md` (the trader's words, idea 2's numbers, the sets, the step 0
  rule and its grilling questions, the register), `reading.md` (the nine part reading with its fields), `examples.md`
  (the 27 examples, the full trades in `%LOCALAPPDATA%/nexus-trading-indicator/idea-03/examples.json`),
  `cockpit/research/ideas/idea-03/common.js` and `examples.js`. The check: `node cockpit/research/ideas/idea-03/examples.js`,
  run twice, the same count both times. Evidence: 25 of 27 entries on the first 5m change of character against the
  sweep (on its candle or within the next two) and within 0.15R of the line it broke, 25 of 27 stops beyond the sweep
  extreme by at most 0.6R. The two misses are the two entries after London's close on the New York clock (BTC 26
  October 10:05 Berlin, LINK 28 October 10:10 Berlin, London closed 10:00 that week): by the trader's own rule they are
  not trades of this idea. Observation only: the examples were drawn knowing the outcome.
- **2026-11-07 18:00 to 18:30, step 1, the event table.** `rules.md` section 18:00. `idea-03/events.js` (idea 2's event
  code on idea 3's sets and folder), built for the learning set (2022-01-01 to 2025-11-06), the sealed set (written with
  its SEALED file, not read) and the check set. The checks, all passed: the three example days as unit tests on fixtures
  (`cockpit/tests/idea03-events.test.js`, 3 of 3), the second reading from the words alone (1,000 of 1,000 learning
  days, 330 of 330 check days), the cut test (1,000 learning events rebuilt from candles cut at the touch, 0
  differences, 1,218 seconds), the data checks (no duplicate minute, no high under its low, the session clock right on
  all four daylight states). The counts are in `findings.md` as observations: 18,378 coin days, 4,494 events (24
  percent), 2,259 high and 2,235 low, 326 days with 5 or more coins at the same side. Commands in `findings.md`.

## Questions for the trader

1. **The entry price: the line or the close?** Your drawn entries sit on the line the 5m change of character broke
   (within 0.03R in 25 of 27). The breaking candle's close is often past that line: by 0.2R to 0.73R in 8 of the 27
   (ALGO 29 Oct 0.73R, XRP 5 Nov 0.4R, JTO 29 Oct 0.4R, XRP 7 Nov 0.25R, JTO 6 Nov 0.25R, LINK 27 Oct 0.22R, ALGO 5
   Nov 0.21R, LINK 18 Oct 0.2R). An entry at the line is a limit order that waits for price to come back to it, and it
   may never fill (JTO 6 Nov never filled). An entry at the close is a market order at a worse price with a bigger stop
   distance in price and so a smaller target in price for the same R. Which one do you trade? Step 3 counts both
   until you answer.
2. **Two of your 27 are outside the idea.** BTC 26 Oct and LINK 28 Oct entered after London closed (the week when
   Europe had changed its clock and New York had not). They stay as examples of the event but not of the trade.
3. **The thin coins.** Kraken has a 1m candle only where a trade happened. JTO had no trade in 77 to 92 percent of all
   minutes, CRV 63 to 87 percent, JUP 67 to 75 percent, ALGO and ATOM about half. A touch exists only when a trade
   touched the level, on your chart as well. Do you trade these coins on Kraken at that size, or should the study keep
   them as a separate group when it counts?

## Mistakes

- 2026-11-07 17:55: the step 0 rule read the entry price against the breaking candle's close. The count was 15 of 27
  and looked like a failed reading. The evidence (the per example distances) showed the trader draws the line, not the
  close. Written as try 1 in the register, the rule rewritten as try 2 (17:53 section) before the second count.
- 2026-11-07 17:53: the try 2 section was first written with the clock guessed as 18:05. The clock read 17:53. Fixed
  before the file was saved, noted here because the rule is to read the clock, not guess it.
- 2026-11-07 18:20: the data checks reported every minute of ATOM, BTC and others as a duplicate. The query aliased its
  count as `c`, which is also the close column, so the filter read the close price. Found by reading the table's schema
  (a primary key on pair and minute makes a duplicate impossible). Alias renamed, the check rerun: 0 duplicates. No
  number had been reported before the fix.
- 2026-11-07 18:20: two of the four clock check days (10 December 2025, 10 March 2026) lay in the sealed year, so the
  check could not read them and said so. Moved to 10 December 2024 and 12 March 2025 inside the learning years. The
  sealed set was not opened.

## Running in the background

Nothing.
