# Idea 1: London reaches an untouched Asia level, the reversal read the trader's way

Run with:

    /loop Read docs/ideas/idea-01/prompt.md and run it from where docs/ideas/idea-01/progress.md says, until the idea is done.

Load the skill `studying-trade-ideas` first, every session, and work under it: its research protocol, its reading order,
its ladder for conclusions, its honesty rules (mistakes written in `progress.md`, a surprise is a bug until proven
otherwise, `systematic-debugging` on every surprise) and its clean implementation rules apply to every step below. Then
read, every session: `CLAUDE.md`, `docs/trading-rules.md`, `docs/the-bar.md`, `docs/ideas/README.md` (its eleven lessons
hold), `docs/ideas/IDEA_TEMPLATE.md` (the gate of its section 4 is the verdict), then `docs/ideas/idea-01/progress.md` and
the latest dated section of `docs/ideas/idea-01/rules.md`. The shared code is `cockpit/research/ideas/lib/`, the worked
example `cockpit/research/ideas/idea-01/event/` (its `events.js` already builds this very event's table). The idea's own code goes
to `cockpit/research/ideas/idea-01/`, its data to `%LOCALAPPDATA%/nexus-trading-indicator/idea-01/`, its documents to
`docs/ideas/idea-01/`. Every step writes its rules into `rules.md` as a dated section before it runs, counts every try, and
ends with every suite green (unit, server, lint, the browser files it touched) and a conventional commit in the submodule,
never a push. The trader's words below decide. Where this prompt and a template line differ, the trader's words win and the
difference is written in `rules.md`.

## 1. The idea, in the trader's words (2026-11-07)

**The window.** London, 08:00 to 11:00 Berlin most of the year, 02:00 to 05:00 New York. The sessions are anchored in New
York time, as the trader's pine draws them, so for a few weeks in March and October the Berlin clock shifts an hour. The Asia
box is 20:00 to 24:00 New York.

**The condition.** Both Asia levels, the high and the low of the box, stay untouched by any 1m wick from the box's close
until London opens.

**The event.** London touches one of the two levels. The first touch is the event, its side is the side of the level, its
moment the touch minute. One event a day on a coin: "we're trading once, one level touch, we either go reversal or we go
continuation, the second touch is no longer valid."

**The reversal, the trade the trader is confident in.** After the touch, a 5m change of character against the sweep closes
inside London. The entry is at that close. "The 5 minute change of character happens before the 15 minute one, so I am aiming
for 5 minutes more, but keep 15 minutes in mind, always check it in parallel, as a learning path." The stop sits beyond the
sweep's extreme, the leg that touched the level. The target is a level that says why: the other Asia level, the London open,
the previous day high or low, the previous 4H high or low, a fair value gap, a swing point, an S/R channel, a liquidity level.
"I would never take a target under 1R. But yes, I would take 1R plus, up to 2R, 3R. What matters is we need to be certain where
and why. Sometimes it's vague, that's why it pushes us to target a lower risk to reward. Usually the market moves faster to a
target than to aim for a higher target and then never reach it." 1.5R is the default aim when no level decides.

**The entry fills inside London.** A change of character that closes at 10:45 with no entry before 11:00 is no trade. The
trader's other idea (the entry after London closes) is a different idea, not this one.

**The continuation.** The same touch, the price keeps going. "So far I understand how reversal works, but I don't know how
continuation would work. Continuation must have a story as well, I'm just not sure what. Maybe there's been a BOS after the
Asia sweep, maybe the market is too bearish, maybe RSI or volume can help, maybe a certain Nexus mashup or a level. It's your
job to find the way and make the London Asia sweep idea whole." So the loop looks for the continuation story the way it
reads the reversal, from the candidates the trader named and from what the continuation days share, and brings it back
written as a story the trader can say yes or no to. The idea is whole when, at the touch, the reading tells the two stories
apart and names the trade on each side.

**The levels.** "Previous day low or high, they are also levels, it could be a target, it could be a stop loss, it could be an
entry from there. Sometimes the market is just perfect, brings you the perfect setup, and we need to use these levels."

**The reading.** "Don't look at the point of where the change of character happened only, look at the range of candles, up to
a full day to a week, see what happens before, have the full picture, all the timeframes, all the Nexus features, RSI and
volume. The change of character after the Asia sweep is the final piece of the puzzle, it confirms we need to enter, when and
there." A system that sees one pixel in an ocean is not how a trader works. Section 3 is that reading, written down.

**Learning.** "What makes a trade lose? Because we didn't follow the rules, or the market just didn't go our way while we
followed the rules. From the losers, become winners, that's how we iterate. If the 15 minute is valid we need to know."

**The trader's example trades.** 27 positions drawn and locked on the Reviews page on 2026-11-07 (17 October to 7 November
2026, exported to `%LOCALAPPDATA%/nexus-trading-indicator/idea-01/examples.json`, a table in `docs/ideas/idea-01/examples.md`).
They were drawn at the 5m change of character, the outcome not known (the trader, 2026-11-08), so they check the event and the trade's anatomy and are never evidence. What they showed
when read on 2026-11-07: entry at the 5m change of character line in 25 of 27, the stop 0.01R to 0.1R beyond the sweep
extreme in 26 of 27, the 15m never the trigger, targets of 1.04R to 2.03R, 23 reached, 3 stopped, 1 unfilled. Two of the three
losses entered in London's last 15 minutes or after it. Of the 39 events the trader left, 22 never printed a 5m change of
character against the sweep inside London, clustered on two days when the whole market pushed the same side. The trader could
not tell on many left days whether they were a trade or chop: "that's your role here."

## 2. What the earlier study already found on this event, so nothing is pretended

The earlier study (2026-11-06, `docs/ideas/README.md`) studied the same event with the funnel method and ended with no setup: London
leaned to continuation a few points over a random entry, the Nexus levels held the pullbacks no better than chance, and every
setup tried failed an unseen period or faded. Its best context earned +0.26R a trade on the learning years and +0.01R on the
year it never saw. That stands and is quoted in `rules.md` before the first run. What is different now: the trade is the
trader's exact trade (section 1), not a funnel branch, and every event is read as a story (section 3), not as a row. If the
exact trade does not beat the earlier study's numbers, the report says so with its numbers and the idea ends.

## 3. The reading: how every event is read

The reading is a fixed order, top down, written before the first case file into `docs/ideas/idea-01/reading.md` with its
sources, and applied the same way to every event by code (`cases.js`) and by hand on the samples of section 4 step 2. The
order and the jobs of the timeframes come from the practice of discretionary traders (regime on the weekly, direction on the
daily, zones on the 4H, mechanics on the 1H, timing on the 15m and 5m, the fill on the 1m), from the eye tracking of
professional traders and the chunking literature (de Groot, Chase and Simon: an expert sees configurations, not pieces), and
from the finding that language models reason badly over raw numbers and better over structured, named features (Agent
Trading Arena, EMNLP 2025, and the earlier rounds in the memory of 2026-11-07). Every reading is done on candles closed before
the moment, through the engine's own ports (`engine/entry-state.js`, `engine/drawn.js`, `research/ideas/lib/levels.js`),
never on an image.

1. **The week before the day.** Weekly and daily swing and internal structure, the daily EMA state, the previous week's high
   and low and whether they were taken, the daily RSI and its last divergence, the daily range against its 20 day median.
   What the market did the last five days: trend, range, or a reversal in progress.
2. **The day before.** The previous day's direction, its high and low (alive or taken), where the day closed in its range,
   the 4H swings and the last 4H break, the 4H FVGs still open, the 4H liquidity levels still live, the 4H S/R channels.
3. **The night.** Asia's direction, its range against the 20 day median, where Asia closed in its range, the 1H structure
   and the last 1H break, the 1H FVGs and liquidity, the 1H RSI, the volume of the Asia box against the box before.
4. **London until the touch.** Where London opened against the Asia box, the path from the open to the touch (straight, a
   retrace first, a fake move the other way), the minutes into London, how many other coins touched the same side by then
   (`wide.sameSideByNow`), BTC's structure and its SMT.
5. **The sweep.** How far beyond the level the push went before the change of character, in R and in Asia ranges, how long,
   the 1m volume of the touch against the hour before, whether the first 5m close was inside or beyond the level, the 15m
   structure and the 15m RSI at the touch, the 5m RSI and its divergence.
6. **The change of character.** The 5m candle that made it, its close, the line it broke, the minutes since the touch, the
   15m state beside it (turned, not turned, or turned first), the EMAs at the close, the FVG the entry sits in or near, the
   volume of the turning leg against the sweep leg.
7. **The map for the trade.** Every level the chart draws within 4R of the entry, each with its kind, its distance in R and
   whether it is alive: the other Asia level, the London open, PDH, PDL, P4HH, P4HL, PWH, PWL, the 5m and 15m swing points,
   the FVGs on the 5m, 15m, 1H and 4H, the S/R channels, the liquidity levels, EQH and EQL, the EMAs. The stop candidate
   beyond the sweep extreme and the next level beyond it. The target candidates in order of distance.
8. **What happened.** The path after the close, in R: the worst excursion against, the best for, the first level reached, the
   time to each target candidate, whether the London open, the other Asia level, PDH or PDL were reached by London's close,
   by 14:00 Berlin, by the day's end, whether price went back beyond the sweep extreme (the trap), and where the move ended.
9. **The story in words.** Five to eight sentences, one ordered story from the week to the fill, written by code from the
   fields with `lab_claude.story` as the base, and by hand on the samples. No judgement in the story, the judgement is a
   separate line: the trade as the trader would have taken it (side, entry, stop, target and why), or no trade and why.

## 4. The steps, in order

**Step 0, set up (one session).** `docs/ideas/idea-01/` with `rules.md` (section 1 quoted, the the earlier study numbers quoted, the
sets below), `progress.md`, `reading.md`, `examples.md`. The years: every coin from 2022-01-01, 15 coins (BNB from
2025-04-22, JTO from 2023-12-20, JUP from 2024-01-31). The learning years are 2022-01-01 to 2025-11-06. The sealed year is
2025-11-07 to 2026-11-07, written sealed, read once in step 7. The trader's 27 examples lie inside the sealed year: they
are checks of the event and the anatomy, read in step 0 and step 3 only as checks, never as results. Read the 27 with the
reading of section 3 and write in `examples.md` what the reading says and where the trader's drawn trade differs from the
reading's trade. The method must give the trader's entry on at least 25 of 27 before step 1 starts, else the reading is wrong,
not the trader.

**Step 1, the event table.** `events.js` of the earlier study as it is, or imported, on every coin and year of the sets: set aside and
why, not reached, event with its side and touch minute, everything known at the touch. The checks of lesson 3: the unit tests
on the trader's two example days (XRP 17 October 2026 an event at 08:14, a day with a level touched before London set
aside), the cut test on 1,000 events, the second reading of 1,000 days from the words in Python. The counts first, by year
and coin, and the count of days with 5 or more coins at the same side.

**Step 2, a case file for every event, the reading of section 3.** `cases.js` writes one line per event with every field of
section 3 and the story. Then the reading by hand: a seeded sample, 60 reversal days that reached the London open, 60 that
went back beyond the sweep extreme, 60 with no change of character inside London, each read on the Cockpit's replay chart
(the trade posted to a probe server with `NEXUS_WARM=0` and a copy of the data, never the trader's server) with
`engine/entry-state.js` at the moment, the story written by hand in `docs/ideas/idea-01/cases/<coin>-<day>.md`. The hand
readings are compared with the code's story field by field: a field the hand reading needs that the code lacks is added to
the code, and the sample is read again. Nothing is counted in this step.

**Step 3, the anatomy of the reversal.** For every event with a 5m change of character against the sweep closed inside
London (and, beside it, the 15m change of character, the learning path): the entry at the close, the stop beyond the sweep
extreme, and from there how often price reaches 1R, 1.5R, 2R and 3R before the stop, and how often each level of the map is
reached before the stop, against a random minute after the touch raced from its own price (lesson 8), by year and coin
group, from whole days. The grid of `rules.md` before the run: the stop at 50 to 150 percent of its distance, the targets 1R
to 3R and each level kind, the window's edges (the entry allowed until London's close, and the variant with the trading
rules' 30 and 10 minutes), the latest change of character (any inside London, and 30, 60, 90 minutes after the touch).
Every cell counted, the shuffled count beside.

**Step 4, the trade on the strict player.** The reversal trade as the trader drew it, played by `server/lab_result.py`
`play_strict` in both records, on the learning years only, against the random entry, by year and coin group, on the account
(`engine/prop-math.js`). The target rule written first: the nearest level of the map that pays 1R or more, else 1.5R, and
the variants of the grid. The register of `the-bar.md` section 5 for every variant. The bar at each target R is the Wilson 95
percent lower bound above the break even of that R (50 percent at 1R, 40 percent at 1.5R, 33 percent at 2R), on the forward
record later, and on the learning years now only as the screen.

**Step 5, learning from the losers, the trader's way.** Every loser of the chosen trade is read with section 3 and sorted:
a rule not followed (the entry outside London, the change of character later than the cutoff, the stop inside the sweep, a
target with no level), or the rules followed and the market went the other way. For the second kind, what the case files
share (the touch minutes, the same side count, the sweep depth, the 15m and 1H alignment, the previous day level taken, the
first 5m close) against the winners, from whole days, with the shuffled count beside. A refinement is one written rule,
tested once on the learning years, counted in the register, kept only when it holds in every year and keeps the trader's
examples as trades. The same for the 15m path: it is reported beside the 5m, it replaces nothing unless the trader says so.

**Step 6, the continuation story.** The continuation days are the events with no change of character against the sweep
inside London, and those whose change of character failed (price back beyond the sweep extreme). First what their case
files share against the reversal days, by year, from whole days, with the shuffled count beside: the trader's candidates
first (a 5m or 15m BOS with the sweep after the touch, the daily and 4H bias against the level, the 15m and 1H alignment,
the 15m and 5m RSI at the touch, the volume of the touch against the hour before, the previous day level taken by the
touch, a Nexus combination, a level beyond the Asia level that the push ran to), then what the reading finds on its own.
Each candidate is a written rule in `rules.md` before it is counted, every try in the register. Then the continuation trade
built only from what the continuation days share: the entry (the first 5m close beyond the level, the BOS close, or the
return to the level), the stop beyond the level the other way, the target at the level the push reached in 6 of 10 cases,
1R or more, inside London, played on the strict player against the random entry on the learning years, the same grid and
the same gate as the reversal. The result is one story in `docs/ideas/idea-01/continuation.md` in words the trader can say yes
or no to, with its numbers, and one decision rule at the touch that tells the two stories apart, with how often it is right
by year. The continuation trade is played on the sealed year in step 7 only if it passed the learning years, beside the
reversal, each read once.

**Step 7, the sealed year, read once.** The chosen reversal trade, and the continuation trade if it passed, unchanged, on
2025-11-07 to 2026-11-07, both records, against the random entry. The trader's 27 examples are listed beside the sealed year's trades: each example found, not found,
or found differently, as a check of the event, never as a result.

**Step 8, the verdict and the trader's pages.** The gate of the template's section 4 in its order, the first failing check is
the verdict with its numbers. `docs/ideas/idea-01/VALIDATION.md`, the verdict row in `docs/ideas/README.md`, the family in
`docs/ideas/families.md`. The trades that hold go to the Backtest page in one import (`/api/lab/findings/import`, source
`autopsy`). Nothing to the Reviews page. Nothing to the detector: the run ends with the backtest, its win rate and R, and
the rules. What happens after that is the trader's decision, not the loop's.

## 5. What the loop must never do

- Never start before `rules.md` holds the dated section of the step.
- Never read the sealed year before step 7, never twice.
- Never change the event or the trade from the trader's words without quoting the trader. A question for the trader goes
  into `progress.md` under "Questions for the trader" and the step continues on the variant the trader's examples support.
- Never touch the trader's server on 1111 except for the one import of step 8. A probe server runs on another port with
  `NEXUS_WARM=0` and `NEXUS_JOURNAL_DIR` on a copy, and is stopped by its pid.
- Never put a picture in the repo. Screenshots go to the scratchpad.
- Never push. Never mention fees. Everything in R.
- Never report a result without its numbers, its tries and its shuffled count.

## 6. When it is done

The idea is done when step 8 is written, `progress.md` says "done" with the date, and the trader has the verdict, the
reading, the losers' sorting, the continuation story, the mistakes made and the open questions in one report,
`docs/ideas/idea-01/report.md`, written as the skill's `references/conclusions.md` says: every statement with its level
(observation, pattern, hypothesis, tested claim, verdict), the calibration words only, every number in a table, plain
words, short sentences, no dash, no semicolon.

## 7. Phase 2: the self improving search (the trader's words of 2026-11-08)

The verdict of step 8 stands for the trade as first written. The trader read the Backtest page and asked for more:

> "why didn't you set the stop loss beyond the P4hL instead?" (ALGO, 5 November 2026: stopped by a wick 5 ticks above
> the P4HL, then price ran to the London open.)

> "why this trade is looking for long while there's been a BOS after the CHoCH and then a bearish CHoCH introduced?"
> (DOGE, 2 November 2026: the limit waited 50 minutes and filled on a bearish change of character.)

> "clearly you need to make the 1.2/1.5R the defaults, anything more has to be backtested deeply so you can pick higher
> Rs"

> "it's losing maybe cause stop loss is set in wrong place, entered too early, unrealistic take profit level, bias is not
> matching, volume is not matching, rsi maybe, coins don't match, it can a lot reasons all together. maybe backtesting
> 15 coins is not great idea? many trades say take 1-2 pairs and be expert at them"

> "what you should do now is focus on getting the win rate higher and have a good amount of trades and amount of accounts
> passing ... find me the edge on this idea in reversal and continuation while trying all possibilities and try not to
> finish until you're certain that you tried everything you can to choose a correct stop loss and correct take profit and
> entered in the right time for each individual trade, and let the system shuffle hundreds of trades you haven't checked
> or agree with, be good at reading and analyzing and fix any bug you see"

The forward test is not available: the trader runs the application live only when every family is set up. Each idea is
judged on its own.

### The aim

One reversal setup and, if the data allows, one continuation setup on this event, each with the highest **share of
accounts passed** (`engine/prop-math.js`, +10 percent before -6 percent static, 1 percent risk, 1 percent day stop) at a
reasonable number of trades a year, its **win rate** and its **trades a year** beside. Defaults: the target 1.2R or 1.5R.
A higher R only when it beats them on the same trades.

### The loop (the generate, test, reflect loop of AlphaEvolve and the AI co-scientist, with a judge that cannot be fooled)

Each round:

1. **Read the losers and the winners**, trade by trade from the 1m candles: how each loser lost (stopped by a few ticks
   then went to the target, filled late after the structure turned, reached 1R and came back, never went the trade's way,
   a second push through the extreme) and how far each winner ran. Count each kind, by coin.
2. **Ask the questions** each kind raises, and write each answer as a rule in a dated `rules.md` section before it runs:
   the stop (the extreme, a buffer, beyond the next level: P4HL, PDL, PDH, a swing, liquidity, a zone edge), the entry
   (5m, 15m, both, the line, the close, a return, cancel on a change of character against, a time limit), the target
   (1R, 1.2R, 1.5R, a level only when near), and the filters (the daily, 4H and 1H bias, the volume of the touch, the
   sweep and the turn, RSI and its divergence, the other coins, BTC, the time, the Asia range). Single changes first, then
   combinations of the ones that helped.
3. **Play them all** on the search years with one engine, hundreds of variants in a batch, every one counted in the
   register.
4. **Reflect**: which losers became winners, which winners were lost, by coin, and what the next question is.
5. **Stop** when two rounds in a row add nothing beyond the noise. Then the judge.

### The judge

- **Search years:** 2022-01-01 to 2025-11-06, every coin.
- **The unseen years:** 2019-01-01 to 2021-12-31 for every coin with candles then (and 2013 to 2018 for BTC, LTC, ETH from
  2015 and XRP from 2017), never read by this idea. Read only by the round's finalists, every read counted.
- **The year read once in step 7** is reported beside, no longer unseen.
- A result is believed when it holds on the unseen years, in most years, against a random entry with the same stop and
  target, and not on one coin alone.

### One coin at a time

Every result is shown per coin. A specialist track reads BTC and ETH on all their years alone, beside the wide track of
15 coins.

### Bugs

Every bug seen is fixed with a test that fails without it, logged in `progress.md`, and the numbers it touched are run
again. The first: `cases.js` rounds the map's prices and the stop to 4 decimals, off the real sweep extreme on 1,225 of
3,191 5m trades of the search years.

### When phase 2 is done

When the stop rule of the loop holds, the finalists are judged, the Backtest import of source `autopsy` is replaced by the
chosen setups' trades (search, unseen and the read year, labelled), and `report-phase2.md` tells the trader, in plain
words and tables, what was tried, what lifted the win rate, the trades a year and the accounts passed, and what did not.

## 8. Phase 3: realistic trades, a scoreboard, no going in circles (the trader's words of 2026-11-08)

The trader reviewed phase 2's trades. A C1 trade on ETH, 7 November 2026, entered at 10:00 and hit its target in the same
minute with a stop 56 cents wide, while the trader's own 5m reversal formed at 10:10 and won 1.32R in 75 minutes:

> "how come you didn't detect a reversal on that trade? the trade you detected was so quick, and i dislike such trades,
> give no spare to think or execute, seems not valid at all the trade you found, mine that i drawn on the chart looks
> more realistic"

> "that trade should have been detected, i have trades in review that i locked that are winners, how about you make sure
> they always pass? and we discovered that fast trades are a no go, so there's more filters to be done and more concepts
> to backtest, we need more accounts to pass, or less to fail, and good amount of trades and good win rate and losers to
> understand why and make them winners, and no slop trades that like form and enter fast and close fast"

> "the R can be variable, it can't be static 1.5R it can sometimes be 1.35 or something like that, it really depends on
> the story and where to set stop loss and take profit and from where to enter"

> "we have to make sure we're pivoting but always moving forward and not looping around the same problems, we should
> start seeing progress, and real results of improvements"

There is a concept the trader values: forming trades, a setup that forms before its order so the trader can prepare.

### What phase 3 builds first

1. **The locked trades check.** Every winner the trader locked on the Reviews page is a test of the detection: the
   system finds the same coin, day and side, its entry, stop and target close to the trader's. A change that loses one
   is dropped. It checks the detection, it is never counted as evidence of profit.
2. **The slop rules, known at the entry.** The setup forms (an alert) before the order. The stop sits beyond the
   structure with a buffer measured on our own coins (how far wicks usually pierce such a level against the normal candle
   range), never squeezed. A trade whose real stop leaves the target under 1R is skipped. Measured every round: the trades
   closed within 5 and 15 minutes, the minutes from the alert to the fill and from the fill to the exit.
3. **R from the story.** The entry, the stop and the target come from the chart (the target the level the story points
   to: the London open, PDH or PDL, the other Asia side, a gap, a swing), so R varies, never under 1R. Fixed R stays only
   beside it.
4. **One scoreboard, the same every round:** win rate, trades a year, accounts passed and failed in real order at 1 and
   at 0.5 percent risk, the longest losing streak, the fast trades, the locked trades found.
5. **Walk-forward.** Rules chosen on the years up to one year are tested on the next year, rolling from 2022 to 2026.
   Only the test years count as the result.
6. **The guard against going in circles.** One concept a round with a fixed budget. Two rounds without a scoreboard
   number moving: the next concept. Three concepts in a row that fail: the trader gets the numbers and decides. Progress is
   a scoreboard number that moves, never work done. `progress.md` keeps the scoreboard of every round.

### The concepts, in order

1. The trader's 5m reversal at the line with the forming alert, a stop with room and the story's target.
2. The 15m as a confirmation beside it.
3. A conflict rule: a reversal forming cancels a continuation on that coin that day, and the other way.
4. Continuation rebuilt with a structure stop.
5. The losers of what survives, sorted by what went wrong, the largest group fixed first.

### Phase 3 starts with the baseline

The scoreboard, the locked trades check and the slop rules, then G1, C1 and the trader's 5m trade through them. Every
later round is measured against it. Before any result reaches the trader, about 20 trades of each setup are read on the
Cockpit's chart by the loop itself.

## 9. Phase 4: everything before the trigger, tested (the trader's words of 2026-11-08)

> "before running any more rounds, the best out of the best traders, how do they use RSI and how do they use volume and
> learn how do they read bias and how do they do top-down analysis? So whatever not tested yet, and probably you can
> figure out more what did not got tested yet, and then have that long run so you can make sure that we really, really
> tested everything."

> "it's on a always gonna be the fact that I bring the last step of the trade. So you gotta figure out everything before
> it, like what the bias looks like, what RSI volume, etc. All the nexus, all the levels, what they look like. So that
> makes you either filter out the trade or just take the trade"

> "don't lose any thoughts, because you're making a research, right? And it's important that you don't lose the things
> that made you become better and that made progress."

The method is the skill's `references/context-and-funnel.md` (written 2026-11-08 from the research). What phase 3 tested
is in `ledger.md`. What was never tested, and what phase 4 tests, in this order:

| Round | Facts never tested | How |
|---|---|---|
| 1 | The RSI regime of the 1H and 4H (Cardwell: a bull range holds about 40 to 80, a bear range about 20 to 60), RSI with volume together | `context.js` measures them for every trigger, then each path reads them walk-forward |
| 2 | Volume read as effort against result: the touch minute's volume against the same minute of the last 20 days, the sweep leg's volume against the turning leg's, a high volume bar with a small range (absorption) | the same |
| 3 | The regime: a sweep in a range tends to reverse, in a trend to continue. The draw on liquidity: the nearer untaken previous 1H, 4H, day and week level on each side | the same |
| 4 | The trigger's displacement (how far its close passes the line in ATR, its body against its range), the gap it leaves, an entry on the retrace into that gap (a new entry category), SMT of BTC against ETH at the sweep, the EMAs lined up, a gap or S/R channel at the entry | the same |
| 5 | The facts together as AND conditions (a small decision tree, depth 2 or 3), for each of the four paths (5m and 15m, reversal and continuation), chosen walk-forward | `model.py` with a tree beside the regression |
| 6 | The paths as one decision per touch, each with its stop and target category, the best of rounds 1 to 5 | the scoreboard, both sets of locked trades |

The rules of phase 3 stay: rules before runs, the scoreboard, both sets of locked trades, no slop, walk-forward, the
guard, the ledger read before each round and written after it. Every thought that made progress goes into the ledger.

## 10. Phase 5: discovery, every touch read, no setup built (the trader's words of 2026-11-08)

> "Instead of setting the position, just read the 1000s of trades. Find out every one of them what happens exactly. At
> the point where Asia touch on the London, and at that point to see what's happening in the RSI and all the Nexus
> features, etc."

> "Why 15 minutes, not 5 minutes? ... Just want all the data to be discovered and analyzed. And don't build the setup
> yet. We're still discovering."

> "It's really funny how you say it's a 40% win rate. What's happening with the 60%? ... I still don't know if you really
> dig into trying all the aspects of Nexus and indicators. And to discover what the stop loss and where is being set at
> the take profit or where to enter."

Phase 5 builds no setup. It reads every London touch of an untouched Asia level from 2019 to 2026 on every coin, and for
each one writes down everything known at the touch and everything that happened after it:

1. **What happened**, measured in 5m and 15m candle sizes and in Asia ranges: how far the push went before turning and
   when, how far the reversal went and when, which came first, which levels were reached (the other Asia side, the London
   open, the previous day's and 4H's high and low, swing points, gaps) and in what order, which 5m and 15m changes of
   character and breaks formed and when, and the kind of day (a clean reversal, a clean continuation, chop).
2. **Where a trade could have been**, in hindsight, for discovery only: where the best entry was (the extreme of the
   return after each trigger), how far a stop needed to be to survive, which level the move reached. This answers where
   the stop, the target and the entry sit on the days that worked.
3. **Everything at the touch**: every Nexus feature on every timeframe (structure, the last break, EMAs, RSI and its
   regime, gaps, order blocks, S/R channels, liquidity), volume, the levels around, the other coins, BTC, the time.
4. **The profile**: for every fact, how often it appears in each kind of day, in tables the trader can read. And the
   losers of every phase setup sorted by the kind of day they fell on.

No rule is chosen, no filter is kept. The findings go into `discovery.md` and the ledger as observations, and the trader
decides what to build from them.

## 11. Phase 6: many categories, one idea (the trader's words of 2026-11-08)

> "stop asking, the goal is to have a great win rate, good amount of trades, and good amount of passing accounts, and
> that you have from one idea many aspects and categories to take that trade, so that may have low number of trades
> individually but together they make the idea have good amount and have a good win rate combined together"

The loop works without asking. In order, each step written in `rules.md` before it runs, read walk-forward, scored on
the scoreboard with both sets of locked trades, written in the ledger:

1. **The geometry of the reversal days** (discovery): the deepest point after each trigger against the sweep extreme
   (where a stop survives the second sweep), and the first level price turns back to (the realistic target).
2. **The categories of the reversal**: from the facts at the 5m and 15m triggers that sort the days (`discovery-trigger.md`),
   each category a story (for example a quick, shallow sweep with the 5m already turned) with the stop and target its
   geometry shows. The same for the continuation at its own trigger.
3. **Each category on its own**, walk-forward, kept only when it holds on the test years.
4. **The book**: every kept category together, one trade per coin and day, the win rate, the trades a year, the accounts.
5. Then the losers of the book, by cause, and the next category from them, until the guard says the idea is done.

## 12. Phase 7: what was not tested yet (2026-11-08)

> "i really don't get what you're asking from me now? and if we have tested every possibility"

Nothing is asked of the trader. What was never tested, each on the book of phase 6 and its categories, each written in
`rules.md` before it runs, read on the test years 2022 to 2026, kept only when it lifts the win rate, the trades a year or
the accounts:

1. ~~Taking part of the profit early~~: dropped. The trader: "i don't do partial profits, i enter a full trade only".
2. Entering on the pullback into the gap the turning candle leaves, instead of at its close.
3. The first level back as the target (the London open on half the reversal days), also under 1R, shown beside the
   trader's 1R floor for the trader to judge.
4. ~~Closing every trade at London's end~~: dropped. The trader: "i don't close trades mid way". A trade runs to its stop or
   its target.
5. Each coin on its own: which categories hold on which coins.
6. The risk per category: 1 percent on the strongest, 0.5 percent on the weakest, against 1 percent on all.

## 13. Phase 8: the full search, the map and the funnel (agreed 2026-11-08 14:08)

The trader's words: "this requires you running a prompt that does this until the end where you tested all possibilities of
indicators, combined or alone, multi coins at the same time, or coin influenced by many, or separate", "each category is
treated separately and together make the idea whole, and we have trades in the reviews page they should be a fallback, can
be exactly the same or at least same trigger but potentially winners with same coin and time".

The method, the bar and the decision log are in `docs/ideas/idea-01/search-plan.md`. Run it until its end condition: every
row of the map ticked and two rounds in a row with nothing new. Never stop the loop early, never ask the trader to choose
between rows, report at the end or when blocked.
