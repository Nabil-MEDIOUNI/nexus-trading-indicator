# New indicators and outside strategies

How to bring an indicator you cannot read the source of, or a strategy from a video, a post or a course, into the Cockpit
and find out whether it has an edge. A tool outside the list of `SKILL.md` comes in only when the trader asks for it, and
RSI, order blocks, supply and demand zones and S/R channels never do. Volume comes in where his reviewed trades use it.

## A closed source indicator: reverse engineer it from its markers

1. Read what the indicator is from the chart, never from its marketing: `chart_get_state`, its inputs and plots through the
   TradingView tools, its metaInfo (plot names, shapes, colours, alerts) through the debug port. A public script may be
   closed: pine-facade answers 401 to its source, and that is the end of reading it.
2. Capture its truth: its plot values bar by bar beside the candles, through the debug port (localhost:9222) into a file,
   never through the chat. Several coins and every timeframe the idea may use, a few thousand candles. Restore the chart.
3. Guess the rule from the first marks, then test the guess on every captured bar. List the edge cases the capture may lack
   (a candle whose close equals its open, the forming candle, a gap) and find them on purpose (1m has the most of them).
4. Build it in the engine (`cockpit/engine/<name>.js`, the UMD pattern of fvg.js) with the captures as its test
   (`cockpit/tests/fixtures/tv-<name>`), every capture matched, then break the rule on purpose three ways and see each
   break fail. Add it to the shared series of `engine-edge-cases.test.js` (no lookahead).
5. Draw it on the Cockpit chart as a Nexus part, off by default, with a browser test that compares the chart's marks with
   the engine's.
6. A Pine copy is optional: the trader's TradingView plan may not hold another script. The original's own captures are the
   proof, a copy that cannot run on the account proves nothing.

## A strategy from a video, a post or a course

1. Quote its words in the rules file, the claim too. A claim from a screenshot or a student's results is a hypothesis.
2. The base rate first: its rule exactly as said, on every event over the years, against a random entry after the same
   event. Most outside claims fail here, and that is an answer.
3. Where its words are open ("with a trend", "within a few candles", "the most recent low"), test every reasonable reading
   at once, each counted as a try.
4. A result opposite to the claim is a reading too, counted and judged the same way, never adopted because it looks good.
5. Then the same road as any idea: understand, concepts in their roles, categories, the strict player, the accounts.

## Finding out fast whether the event carries anything

- **Read the event alone before any filter.** Does it have a direction of its own, against every other candle of the same
  coin and timeframe? An event with no direction rarely gains one from a filter.
- **Split the coins by how clean their candles are** before trusting a candle shape: count the flat 1m candles and the
  minutes with no trade per coin. Thin coins make shapes by trading little, and a pooled result can be all thin coins.
- **Read each Nexus concept alone in its role** (top down, levels, gaps, the fib, liquidity, session) on the clean coins, each
  against its random twin.
- **Trade it on the timeframe its source names** (a video entering on 1m trades the 1m event), not only on the
  timeframe that was easy to build, and only on the 73 markets of `cockpit/engine/markets.js`.
- **Turn it around**: an event that price returns to often may be a target or a draw on liquidity, not an entry.
- **Change the entry the way the trader would enter** (a reaction at the level, a lower timeframe change of character).
- A random entry matching one reading says that reading carries nothing. It says nothing about the paths not tried yet.

## Traps

- A cut test that compares only events well before the cut misses a lookahead. Cut right at the event's close (or the
  entry), and break the code on purpose to see the test fail.
- The TradingView Pine editor's shortcuts act on whatever tab is open: check the title before writing into it.
- A trade count far above the universe means trades overlap on the same move. Judge the rate, then keep one trade per
  event before counting accounts.
