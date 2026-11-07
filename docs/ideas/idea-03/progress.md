# Idea 3: progress

Prompt: `IDEA_03_PROMPT.md` at the root. State: step 0 done. Next: step 1, the event table on the learning set and the
sealed set (idea 2's `events.js` as it is), its checks (the two example days as unit tests, the cut test on 1,000
events, the second reading of 1,000 days), the counts by year and coin, the count of days with 5 or more coins at the
same side, the data checks of the skill's research protocol (candles by coin and year, silences, the session clock on
both sides of the daylight changes).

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

## Mistakes

- 2026-11-07 17:55: the step 0 rule read the entry price against the breaking candle's close. The count was 15 of 27
  and looked like a failed reading. The evidence (the per example distances) showed the trader draws the line, not the
  close. Written as try 1 in the register, the rule rewritten as try 2 (17:53 section) before the second count.
- 2026-11-07 17:53: the try 2 section was first written with the clock guessed as 18:05. The clock read 17:53. Fixed
  before the file was saved, noted here because the rule is to read the clock, not guess it.

## Running in the background

Nothing.
