# The trader's standing answers

Everything here was decided by the trader. Read it before writing any question, and check every round against all of
it, not only the trader's latest message. A question whose answer is here is never asked. When the trader gives a new
standing answer, it is written here in its current form and the line it replaces is removed. Nothing here belongs to one
idea.

## How to work with the trader

- **Never ask what is settled.** If this file, `SKILL.md` or the idea's files answer it, it is not asked.
- **Decide the research's own cuts with data.** Benchmarks, thresholds, groupings, the next lever, how to read a result:
  the study decides, writes the reason in `rules.md` and goes on. Never ask the trader to choose between research
  options. Only a change to his own rules (risk, holds, the criteria) goes to him, and the research keeps running
  meanwhile.
- **Ask only in chart words,** once, with the trade, the time and the price in front of him, so he answers by looking.
- **Never ask him to mark or label trades.** The study reads the Cockpit's own features itself. Reviewing his own trades
  is his choice. Claude never gives him review tasks he did not ask for.
- **Never imply he drew a trade knowing the outcome.** He draws each at its trigger.
- **No forward test is offered,** ever, and never named as the next step. The answer comes from the backtest.
- **Never stop because the work is long.** The stop judge decides (`the-stop-judge.md`).

## The concepts

- **His reviewed trades teach every method.** He draws a trade on the Reviews page and writes why in its conversation.
  Claude reads them into `docs/concepts/` (`learning-from-reviews.md`).
- **Nothing is coded or backtested from a concept before he confirms its written rules.** An idea uses only confirmed
  concepts.
- **His reviewed trades are valid.** A book of an idea that covers them must hold their days (the same coin, day and
  side, any entry, stop, target or R).

## The account

- 1 percent risk a trade. +10 percent passes, -6 percent fails. A new account starts at the pass or the fail.
- **The day's limit is a loss, never a win.** The day (from midnight Berlin) stops when its result reaches -1 percent of
  the balance it started with. After a win, more trades are taken until the day's result falls to -1 percent.
  `cockpit/server/trader_book.py` plays it this way: the day's net loss, plus the open risk, plus the next trade's risk,
  stays inside 1 percent.
- The account rules in `cockpit/data/settings.json` are never deleted.
- Everything is in R. Fees are never mentioned, modeled or suggested. The trader converts R to money.

## The trade

- **No forced trades.** A trade is taken because the setup is there, never to fill a count.
- **Level to level.** The entry at a real level, the stop beyond a valid level where the story is wrong, the target at a
  real level the story points to. The R follows the levels, never under 1R, never one fixed multiple.
- **Stop or target only.** No forced close, no partial, the stop never moved by time.
- **Forming minutes before the entry,** holds of hours, 36 hours at most.
- **The entry waits** for the sweep, then the change of character the other way, then the come back into the FVG. A
  loser stopped by a few ticks that then ran straight to the target had a wrong entry, not bad luck. Watch for the trap
  sweep.
- **Which part failed:** a loser that touched the stop and then reached the target has a stop problem. One that never
  went the trade's way has an entry or story problem. One that turned before the target has a target problem.

## The idea

- **He tells the idea in one prompt, the study does the rest:** the folder, the files, the universe, the first read, the
  `/loop` line (`idea-intake.md`).
- **Families by window, each with variants.** A continuation, a reversal and the other setups the market shows, each
  with its reason. Both sides of an event get the same care.
- **The scout finds every trade, the bodyguard gives the best trade of the day first,** more after a win, none after the
  day's loss.
- **Judge his kind of trade, not the average.** Never judge an idea by every trigger thrown together. Read by category.
- **The losers are the opponent.** Each loser is journaled with its cause. If trades that follow the rules lose a lot,
  the rules are wrong: change them, fewer trades is fine.
- **Built from the read, not mined.** Every trade has its trading reason. A book found by searching rule variants is not
  trusted.

## The windows, the tools and the markets

- **The windows:** before, in and after London, NY AM and NY PM. The killzone is where price moves fast, so the 15m and
  5m tell its story, read inside the higher timeframe story (a retracement or a continuation of what, heading to which
  level).
- **The tools** are the list in `SKILL.md`. Never RSI, order blocks, supply and demand, S/R channels. Volume is on the chart again, read only where his reviewed trades use it.
- **Only the 73 markets** of `cockpit/engine/markets.js` (66 coins and 7 futures), from the Kraken 1m history. No other
  exchange, no other market.

## The platform

- **The Cockpit is the platform.** The Pine script is left out unless the trader asks.
- **The trader's server is 1111** and its data is never touched.
- **Experiments live beside the main folder,** each in its own worktree `<workspace>/play-<name>/` on its own branch,
  with its own desk (`npm run desk:on` in that folder) and its own data. They come into the main folder only on the
  trader's word. Never push.
- **The study starts its own desk** for the replay chart and leaves it running while it works.
- **Speed matters, under the memory floor** (6 GB free, one heavy run at a time).

## The study

- **The last 12 months are the exam,** sealed and read once. The older years are printed beside them.
- **Current to the last full day.** Every backtest runs to the last full day before the round.
- **Honest research.** Rules before runs, every try counted, the random entry after the same event as the baseline,
  whole days resampled. Say what is possible and what is not.
- **Only lessons that change every future idea go into this skill.** An idea's own results stay in its folder.
