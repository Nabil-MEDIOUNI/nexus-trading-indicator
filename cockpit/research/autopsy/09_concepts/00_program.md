# The killzone research

Version 36, 2026-10-26 (version 35 with section 0 on top). Run it with a workflow. The checklist is `09_concepts/ledger.md`, so every session continues
where the last one stopped.

## 0. Version 36, 2026-10-26 23:00 Berlin (18:00 New York): no manual work for the trader

The trader's words: "no html file, instead let Claude decide based on the Cockpit's actual chart and features, no manual
work for me". This section overrides every item below that asks the trader to read, mark, draw or approve. The rest of the
program stands. Nothing changes the detector, `04_setups/` or the live system without the trader's word at stage 10, which
is a yes or no, not work.

### 0.1 The chart reader replaces the trader's eye

Every check that asked the trader to look at a chart is done by the chart reader: a Claude agent that looks at the
Cockpit's own chart, never at TradingView and never at a chart drawn by a research script.

- **How it sees the chart.** A probe server runs on its own port with `NEXUS_WARM=0`, `NEXUS_SUPERVISE=0` and a copy of the
  trader's data folder (`NEXUS_JOURNAL_DIR`), never on 8000 and never two at once. It reads the Kraken history and keeps
  nothing (the keeper lock stays with 8000). Playwright on Chrome opens `/chart/<COIN>/<tf>?at=<ISO minute>`, the Cockpit's
  own replay cut at the moment, with the trader's indicators as the chart draws them, and saves a screenshot per timeframe
  the step needs (Daily, 4H, 1H, 15m, 5m). The probe server is stopped when the batch ends. The tool is
  `09_concepts/03_reader/shoot.js` with its test.
- **How it reads.** The reader agent gets only the screenshots and the fixed answers of the step (the six steps of 5.5 with
  the states of `rules.md`). It never sees the machine's reading, the outcome or the trade. Its answers go to a file.
- **How it is judged.** Cohen's kappa between the reader and the machine's reading (stage 2's `reading.js`) per step. A
  disagreement is settled by a second reader agent on the same screenshots, blind to both answers. A step under 0.8 is
  reworded in `rules.md` (a dated section) and read again on new moments. The reader is a second pair of eyes on what the
  chart shows, never a feature: nothing it says ever decides a trade.

### 0.2 The items that change

| Item | Was | Now |
|---|---|---|
| s0.11 the definitions | approved by the trader in batches of ten, three chart examples each | each definition checked by an agent against the engine code that implements it (which module, which function, which test) and against three Cockpit chart moments through the chart reader. A definition with no engine code is flagged and gets its code with a test first. Written to `01_audit/definitions.md`. No approval page |
| s0.13 the sign off of `rules.md` | signed by the trader | signed by delegation on 2026-10-26 with the trader's words above, fingerprinted by `check.py --sign`. A change after it is a dated section |
| s3.2 the chart reading against the trader | 60 blind moments, kappa 0.8 per step | 60 moments over coins, sets of the learning years and windows, the chart reader against `reading.js`, kappa 0.8 per step |
| s3.3 the trader's consistency | 10 moments shown twice | 10 moments read twice by fresh reader agents, a step read differently twice is reworded |
| s3.5 the events against the trader | 30 charts marked by hand | the events table against the independent level calculator (`research/audit/check/second_calc.py`) on 30 coin days of each set, 95 percent both ways, and 10 of those coin days through the chart reader |
| s3.6 the drawing tools | 30 moments drawn blind by the trader | the fib rule computed from the swing leg against the swing labels the Cockpit chart draws at 30 moments through the chart reader, 90 percent |
| s5.5 the trader's eye | 50 trades marked | removed. A reader agent's taste is not a rule and never becomes a factor |
| s1.2 and s1.4 TradingView checks | captures through Bar Replay in 2020 and twenty random days | closed on what was done on 2026-10-26 (`01_audit/tv_lean.md`, `tv_candles.md`). TradingView is used again only when an engine drawing module changes |
| s10.1 | stop and wait for the word | unchanged: the result goes to the trader as one short message and the live system changes only on a yes |

### 0.3 The decisions taken by delegation on 2026-10-26

Written into `rules.md` as a dated section with the reasons. Each one stands until the trader says otherwise.

1. **The validation and exam years stay** as section 4.5 sets them. Three retired programs read them (1,197 candidates, 17
   accepted, none running, `01_audit/unread.md`). Every validation and exam result carries that line, and the new weeks of
   stage 12 stay the last judge.
2. **Spot candles for every set.** The perpetual's own levels give a different take 41.5 percent of the time (28.8 on days
   that are not thin, `01_audit/futures.md`), but perpetuals exist only from 2022-03, so the validation and the exam could
   not be built on them and equal treatment would break. Every family that holds at stage 9 is run again on perpetual 1m
   candles for the learning years and the new weeks and must hold there too. The perpetual candles are fetched by a
   detached job in stage 2 (`02_common/perp_fetch.py`, one request a second).
3. **The outage rule** as rewritten before the sign off: an outage is a run of at least 10 minutes with no BTC candle.
4. **Spikes.** A 1m candle whose wick goes more than 10 percent beyond both its neighbours' prices is a bad print: its
   wick is cut to the larger range of the minute before and after, for the touches only. 5 to 10 percent stays as Kraken
   printed it (`01_audit/spikes.md`).
5. **One trade at a time and the day stop read the entry minute** (as `server/trader_book.py` does), and an empty entry
   minute fills at the next traded minute's open.
6. **The aim.** 60 percent at 1.5R with three signals a day gives about 22 passes a year on the account rules
   (`01_audit/aim.md`), not 50. The result card keeps 50 as the reference and reports the real pace beside it.

### 0.4 What session 1 got wrong, so no session repeats it

1. **A page the trader had to work through.** The review page drew its own charts from a research script, without the
   trader's indicators, with labels off the edge, and asked for 12 evenings of work. Never again: nothing is built for the
   trader to click. Anything the trader must see goes into one short message at the end, in plain words.
2. **A chart drawn by a research script.** Every chart the research looks at is the Cockpit's own, through the chart
   reader. A research script never draws a level, a fib or a candle for a reader.
3. **TradingView where the Cockpit already answers.** The trader's plan shows 56 days of 15m and 300 days of 1H and Bar
   Replay refuses every intraday date. The Cockpit's drawings are already proven against TradingView by the parity tests,
   and Kraken's API is the truth for candles. TradingView only after a drawing module changes, on one capture, the chart
   restored after.
4. **Workflow scripts.** A Windows path inside a template literal needs every backslash doubled (`\\`). Every script is
   parsed with node before it is launched.
5. **Usage limits.** An agent cut off by a limit leaves half built files. The next agent treats them as untrusted, reads
   them against the specification, and calls nothing done before its test passes.
6. **The queue.** A chained command runs through `cmd /c`, browser tests run one file per job and never two browser jobs
   at once (they share one results folder), every new Python file passes ruff before its agent ends.
7. **A question the run can answer itself** is answered with a default, written as a dated section with its reason, and
   listed in the Handoff. The run never waits for the trader except at stage 10.

## 1. What is researched

One question: at the killzones, does price continue through a level or reverse from it, and when can that be known in
advance from what the Cockpit chart shows?

The research answers it in three steps:

1. **The map.** Every level each killzone reads, every time it is touched, played both ways: continuation and reversal.
   Every number split by what the chart showed at the moment, each factor with and without.
2. **The trades.** Only the map's strongest, steadiest cells become trades, at 1.5R.
3. **The judgment.** A trade counts only when it holds on years no search has read, then week by week on new data.

## 2. What is known and never analyzed again

| Known | Number | Source |
|---|---|---|
| The eight families: six reversals and two breaks of a take inside a window | 58.7% at 1.5R on 11,306 trades over four searched years, 52.7% in the last 12 months, about 44% on the six months no search read | `docs/system.md`, `04_setups/` |
| The reversal of a take inside the window, every level kind and trigger | 41 to 43% at 1.5R raw on 1.17 million takes | `07_scenarios/deep.md` |
| The condition search on that reversal | 1,692 rules at 60% on learning weeks made 44% on unread weeks | `07_scenarios/deep.md` |
| The 1H CHoCH retracement as a limit entry, on every 1H CHoCH, with no higher timeframe point of interest before it and no 4H | 36.6% at 1.5R on 11,500 fills | `07_scenarios/deep.md` |
| Ten changes to the families from their losses | none held | `07_scenarios/deep.md` |
| The scenarios, the loss loop, the full search of 2026-10-25 | failed the exam | `07_scenarios/` |
| The pre-check of 2026-10-26: first touches of the killzone chain and the previous Daily level, first 5m close decides, learning years | 49,605 touches. The first close went beyond the level 70% of the time. At 1.5R continuation won 43.3% (27,559 trades), reversal 41.3% (11,200). Best raw: New York PM breaking London's level 48.2% (660), New York PM breaking Asia's 47.4% (515), London breaking yesterday's 45.7% (1,213) | this file |

These are quoted, never rebuilt. The condition search (`03_judge/grow.py`) is not run.

What the pre-check means: both sides sit near break even raw. Any edge must come from the four levers of section 6.

**The exploration of 2026-10-26** (all 15 coins, the 181 used up days, 2,715 coin days, every window, 21,560 level takes,
exploration only, never evidence) checked that the cases below cover what price does inside and outside the killzones,
before and after, and one after another:

- The windows between the killzones hold 14,905 takes against 6,655 inside them. The first close goes beyond the level 65%
  of the time between them and 62% inside.
- Half the levels of New York AM, Lunch, New York PM and after PM (51 to 53%) are already taken before those windows open,
  26 to 28% for Asia and London.
- A killzone's own high or low is taken first in the window right after it: London's after London 56 to 58%, New York PM's
  after PM 52 to 53%, New York AM's before Lunch 34 to 39%, Asia's in the gap 32 to 34%. 24 to 48% are not taken that day.
- What a killzone did shifts the next one by about 5 to 10 points (for example New York AM taking its low and closing down,
  New York PM down the same way 60% of 345 days).
- After a take that continued, the next take that day continued 66% of 12,041 times, after one that reversed 59% of 6,781.
- Saturday and Sunday move about 0.6 to 0.8 times a weekday in every window, except Sunday evening New York (2.12% against
  1.43%), the start of the crypto week.
- The day's high or low forms most often per hour in Asia (7.0% of days an hour) and New York AM (5.7%).

Each of these is a case or a factor below.

## 3. The criteria

- Every family at 60% or more at 1.5R. 55 to 60% is allowed and marked low trust everywhere. Under 55% is never a family.
  70% and 80% are reported beside every result, never selected for.
- The whole system at 60% or more, shown per target with its R per trade.
- As many trades as the data honestly holds. 65,700 in four years on 15 coins is the reference, not a number to force.
- The score is passes per year on your trades: 1% a trade, one trade at a time, the day stopped after 1R lost from midnight
  Berlin, pass at +10, static floor at 6 under the start, the next account on the next trade.
- No luck: a result counts only when it holds on data the search never read.
- Only relevant families run. At the end the system holds only families that passed on unread data. Every other family,
  the eight existing ones included, runs as learning only and is retired only with the trader's word.
- What hundreds of passes need: at 60% and 1.5R a trade earns 0.5R, so a pass takes about 20 trades. 200 passes in four
  years means about 4,000 of your trades, about three a day, one at a time. Stage 0 computes it exactly and every system
  result is read against it.

### The result card

Every family, every setup and the whole system is shown with the same card, on the learning years, the validation, the
final exam and the new weeks apart, on your trades and on the system record. The account numbers come from
`06_picks/accounts.py`, which already gives passes, fails, open accounts, trades, winners and days per pass and fail. The
longest losing streak and the deepest drop are added to it.

| Line | Aim |
|---|---|
| Trades backtested | as many as the data honestly holds, 65,700 in four years on 15 coins the reference |
| Winners and losers | |
| Win rate at 1.5R | 60% or more, 55 to 60% low trust, 70% and 80% reported |
| R per trade and total R | at 60% and 1.5R about +0.5R a trade |
| Distinct days with trades | 80 or more for a family |
| Accounts passed, failed, still open | more passes than fails in every set |
| Passes per year | about 50, so about 200 in the four learning years, the same pace on the validation and the exam |
| Days per pass and days per fail | |
| Longest losing streak | under 6, since 6 losses at 1% reach the floor |
| Deepest drop in R from a high | under 6R |
| Trades per day on your trades | about 3, the pace 200 passes need |
| Each year apart | the same lines per year, no year under the bar minus 5 |

A card is never shown without its set, its record and its days. 55 to 60% is written as low trust on every card where it
appears.

## 4. The fixed ground

### 4.1 The trade

- Day trades. The entry is decided on a closed 5m or 15m candle, or it is a limit of the trader's higher timeframe chain
  (5.7), placed on the 1H or 4H CHoCH leg and filled on the 1m. The 1m plays the trade out and may confirm an entry.
  Otherwise the higher timeframes give the bias and the levels.
- One stop and one target, set before entry, never moved. No break even, no partials, no trailing, no time exit.
- 1.5R is the default and the first column of every table. No target under 1.2R, ever. A level target counts only when it
  sits 1.2R or more away, otherwise the trade is skipped, never shortened.
- The stop counts on a touch. The target counts on a trade through by one tick, the touch count written beside it. A 1m
  candle touching both counts the stop. A market entry fills at the next 1m open, a limit only on a trade through, a stop at
  the worse of its price and the 1m open past it.
- A stop beyond 3% is not one of your trades. Everything is in R. The research never needs the position size.

### 4.2 The levels and the trader's definitions

- A level is used the moment a 1m wick reaches it and is dead for good. A zone is used on its first touch. One reader of a
  level's state: `engine/level-ledger.js`.
- Structure is the last leg and the one before it, pivots of 10. HH and HL is up, LH and LL is down, a live leg that breaks
  the prior extreme overrides. A CHoCH or BOS counts only on a closed candle.
- An FVG needs a strong middle candle and a gap of 0.1%, and holds until a close through it.
- The EMAs are confluence, never the bias. The stop sits beyond the swing leg, not the internal leg.

### 4.3 Only what the Cockpit draws

| Feature | As the chart draws it |
|---|---|
| Swing structure | pivots of 10 on every timeframe. On 5m and 15m charts the solid structure is the 1H structure |
| Internal structure | CHoCH and BOS, pivots of 1 broken by a close |
| EMA channel | fast 8, slow 14, on the close |
| Killzone boxes | Asia, London, New York AM, New York Lunch, New York PM, each high and low until price trades through it |
| Daily levels | previous Daily, 4H and Weekly high and low. The Daily candle starts at midnight UTC |
| Equal highs and lows | pivots of 3 within 0.1 ATR |
| Market direction table | 1W to 1m: internal, swing and EMA state, up, down or mixed |
| FVG | the chart's timeframe plus 15m, 1H, 4H and Daily on lower charts, fresh, at least 0.25 ATR tall, nearest per side |
| Liquidity Swings | levels and zones with their traded volume, 15m, 1H and 4H on lower charts, live and not swept, nearest per side |
| S/R channels | bands by strength, 15m, 1H and 4H on lower charts, nearest per side |
| RSI | RSI 14, bands 70 and 30, regular divergence |
| Volume | per candle |

The chart's drawing tools (`web/draw-tools.js`, the trader's seven TradingView favourites and their templates) count too,
under one condition: where the tool is drawn is a fixed rule the trader approves, and the system draws it where the trader
would, proven blind in stage 3.

| Tool | The trader's settings | Its rule in the research |
|---|---|---|
| Fib retracement | levels 0, 0.5, 1, −0.236, −0.618 | drawn on the swing leg into the touch, from its start to its end: the 0.5 as an entry, −0.236 and −0.618 as targets |
| Horizontal ray, "Available Liquidity" | a dashed line marked $ | the liquidity the trader marks, read as the Liquidity Swings levels and equal highs and lows the chart draws |
| Rectangle, "Demand Zone" and "Supply Zone" | green and red zones | the S/R channels the chart draws: a channel below price is demand, above is supply |
| Rectangle, FVG templates | one per timeframe | the FVG indicator itself |
| Path, "4H" and "D" | structure lines | the swing structure itself |
| Long and short position, measure | the trade and the ruler in R | the trade's own entry, stop and target |

**The feature rule.** A feature may decide one of your trades only when it is an indicator the chart draws and matches
TradingView, or a drawing tool with an approved rule that passed the blind test. A case may use these and combinations of
them: what is near what, which came first, how many agree, distances in % or R. Nothing else is computed from the candles
except the trade's entry, stop and target. A feature that is neither, for example a fib drawn by eye without a fixed rule,
never decides one of your trades.

**Order blocks are not used.** The trader decided on 2026-10-26 to leave them out of the research. The engine keeps its
code (`engine/order-blocks.js`), unused.

### 4.4 Two records

- **The system record:** every signal at every hour, every day, no limits. Each signal is flagged with whatever would keep
  it from being yours.
- **Your trades:** entries from 06:00 to 24:00 Berlin. A trade of yours that runs past midnight stays yours. Your hours, one
  trade at a time, the day stop, the 3% stop limit, pass and floor apply here only. The entry comes 2 minutes after the
  signal's close (1 and 5 minutes reported beside it). A limit is placed within 2 minutes, so a limit that would have filled
  inside those minutes is no fill.
- A family must pass on both records to become one of your trades.

### 4.5 The data

| Set | Dates | Read |
|---|---|---|
| Learning | 2022-04-25 to 2026-04-25 | freely |
| Validation | 2020-07-01 to 2022-04-24 | once per round, three rounds at most, 20 families a round at most, each with all its variants |
| Final exam | 2019-01-01 to 2020-06-30 | once, at the end |
| New weeks | from 2026-10-26, week by week | backtested as they come, unread data (stage 12) |
| Used up | 2026-04-25 to 2026-10-25 | never as evidence |

Kraken spot 1m candles. Nothing before 2022-04-25 was ever read by a search. An empty minute is a quiet market, filled with
the previous close. A coin year with more than 1% of its minutes in outages leaves the set. Thin coin years are reported
apart. A rule's slowest feature must be warm before a coin year counts.

### 4.6 Time

| Window | New York | Berlin |
|---|---|---|
| Asia | 20:00 to 24:00 | 02:00 to 06:00 |
| Gap before London | 00:00 to 02:00 | 06:00 to 08:00 |
| London | 02:00 to 05:00 | 08:00 to 11:00 |
| After London | 05:00 to 09:30 | 11:00 to 15:30 |
| New York AM | 09:30 to 11:00 | 15:30 to 17:00 |
| Before Lunch | 11:00 to 12:00 | 17:00 to 18:00 |
| New York Lunch | 12:00 to 13:00 | 18:00 to 19:00 |
| Before PM | 13:00 to 13:30 | 19:00 to 19:30 |
| New York PM | 13:30 to 16:00 | 19:30 to 22:00 |
| After New York PM | 16:00 to 20:00 | 22:00 to 02:00 |

- The killzones stay on the New York clock with the real US calendar (`engine/market.js`).
- Berlin is New York plus 6 hours, plus 5 in the clock change weeks (in 2026 from 25 October to 31 October). Your hours
  and the day stop use the real Berlin clock (`server/trader_book.py`).
- Three days, each where it belongs: the killzone chain uses the Nexus trading day, which starts with Asia. The daily
  levels use the Daily candle from midnight UTC. The account uses midnight Berlin.

### 4.7 The backtest cycle the results must enter

The system already has its backtest cycle, and the research ends inside it, never beside it:

1. Candles: the history keeper's Kraken 1m candles in `kraken-history.sqlite`.
2. Labels: the master table (`engine/features.js`) and the window rows (`session-edge2`), for the four years ending today.
3. Bases: `02_base/base_l.js` and `base_c.js`, the candidate trades.
4. Judge: `03_judge/grow.py` (not run by this research, which writes its trades from the map instead).
5. Families: `tools/families.py` writes `04_setups/setups.json`.
6. Build: `05_improve/build_found.py` makes `found.json` and `family-backtest.json`, one trade per take, one per coin at a
   time, and the system gate (`05_improve/system_gate.py`) keeps the setups the whole system carries at the bar.
7. Refresh: `tools/refresh-backtest.py` rolls the four years to today and judges the setups again, used only at the trader's
   word.

The detector reads the same `setups.json` through `engine/autopsy-rules.js`, and `tools/live-vs-backtest.js` proves the
two give the same trades. So every trade the research keeps is written in the language `autopsy-rules.js` reads, built by
`build_found.py`, passed through the system gate and the refresh. A case the rules cannot express gets its engine code
with tests first.

## 5. The cases the map tries

Every case is defined once here. A definition is approved by the trader before its case is built.

### 5.1 The levels each window reads

Every window of 4.6 reads levels, the killzones and the windows between them alike, with the same factors and geometries.
Three of the eight families trade between killzones (after London, New York midday, after New York PM, 8,828 of their
11,306 trades), so the windows between are cases of their own, not only "after" touches.

| Window | Killzone levels | Daily levels |
|---|---|---|
| Asia | yesterday's New York PM high and low | previous Daily, 4H and Weekly high and low |
| Gap before London | today's Asia | the same |
| London | today's Asia | the same |
| After London | today's London and Asia | the same |
| New York AM | today's London and Asia | the same |
| Before Lunch | today's New York AM, London and Asia | the same |
| New York Lunch | today's New York AM, London and Asia | the same |
| Before PM | today's Lunch, New York AM, London and Asia | the same |
| New York PM | today's Lunch, New York AM, London and Asia | the same |
| After New York PM | today's New York PM, Lunch, New York AM, London and Asia | the same |

Nothing older than yesterday. A window never reads its own box of yesterday. A level counts only while the level ledger
says it is alive. Every result is shown per window, so the report shows where the market moves, inside the killzones and
between them.

### 5.2 When the level is touched

| Touch | Meaning |
|---|---|
| Before | in the window before the killzone opens. The trade starts at the killzone's first deciding close after the open |
| Within | inside the killzone |
| After | the killzone ended untouched and a later window took the level. The touch belongs to the window where it happened, "after" only links it to the level's killzone, so every touch is counted once |
| Never | the level stood untouched through the killzone, counted as a fact |

### 5.3 The outcome of a touch

The first deciding close after the touch decides the case. The deciding close is the 5m close, or the 15m close for entry
N2. The other side counts only after the first trade has ended.

| Outcome | Meaning |
|---|---|
| Continuation | the deciding close is beyond the level |
| Reversal | the deciding close is back inside |
| Whipsaw | the first side was stopped and the other side then triggered, the measure of chop |
| Neither | no deciding close within the window |

### 5.4 The geometry of every trade

Every case is played on every geometry, both sides, each geometry counted as a try.

| Entry | |
|---|---|
| N1 | the 5m close |
| N2 | the 15m close |
| N3 | the 5m close confirmed by the next 15m close |
| N4 | the retest: a limit at the level after the deciding close |
| N5 | a limit at the middle of the breakout or sweep candle |
| N6 | a limit at the FVG the move left, when the chart draws one |
| N7 | a 1m CHoCH confirming the 5m close |
| N8 | a limit at the fib 0.5 of the swing leg into the touch |

| Stop | |
|---|---|
| P1 | past the sweep's extreme (reversal), past the breakout candle (continuation) |
| P2 | past the far side of the 15 minutes before the entry |
| P3 | past the last 5m swing |
| P4 | past the last 15m swing |
| P5 | past the swing leg |
| P6 | continuation only: back inside the level by the sweep's depth |

| Target | |
|---|---|
| G1 | 1.5R, first in every table |
| G2 | 1.2R, 2R, 2.5R, 3R |
| G3 | the other side of the box |
| G4 | the next untouched level in the trade's direction |
| G5 | the nearest liquidity in the trade's direction: a Liquidity Swings level, equal highs or lows |
| G6 | the fib extension −0.236 or −0.618 of the swing leg |

Every case also reports the run for and against in R, the minutes to the target, and whether the other side of the box and
the next level were reached.

### 5.5 The chart reading: six steps, every factor under one step

This is the trader's top down reading, the frame of every factor, every loss and every lesson. It is read at the moment of
the touch from what the chart showed then. Only killzones that have ended count, and of the killzone itself only what
happened before the touch. Each factor has fixed states, written in `rules.md` before the map is built.

| Step | Factor | States |
|---|---|---|
| Bias | swing structure on 1W, 1D, 4H, 1H, 15m | up, down, mixed |
| Bias | internal structure on the same | up, down, mixed |
| Bias | EMA channel on the same | up, down, mixed |
| Bias | alignment of the 1D, 4H, 1H and 15m swing | 0 to 4 agree |
| Bias | swing against internal on 4H and 1H | agree, disagree |
| Location | price in yesterday's range | below, lower half, upper half, above |
| Location | price in today's range so far | the same |
| Location | price against the box's middle, with the bias | discount, premium |
| Location | previous Daily, 4H, Weekly level | near (one of three distances), far |
| Location | FVG of 15m, 1H, 4H, Daily | at the level, between the level and the target, none |
| Location | S/R channel of 15m, 1H, 4H | the same |
| Location | a 1H, 4H or Daily S/R channel reached, demand or supply (5.7) | reached, not reached |
| Location | Liquidity Swings level of 15m, 1H, 4H | the same, and its zone volume high or low |
| Location | equal highs or lows | at the level, none |
| Location | the nearest untouched level with the bias and against it | its distance, one of three |
| Location | the level's age: minutes since its box ended | under 15, 15 to 60, over 60, born yesterday |
| Time | the window and the minute into it | first 30 minutes, middle, last 10 minutes |
| Time | the sequence: what each ended killzone did today, what yesterday's New York PM did | took one side, both, neither, continued, reversed |
| Time | a level taken in the window just before the open | none, with the bias, against the bias |
| Time | whipsaws today so far | 0, 1, 2 or more |
| Time | the day of the week | Saturday, Sunday, weekday |
| Time | the last take today before this one | continuation, reversal, none |
| Approach | levels taken on the way to the touch | 0, 1, 2 or more |
| Approach | the move into the level left an FVG | yes, no |
| Approach | the box's range against its own last 20 days | tight, normal, wide |
| Approach | the killzone's opening range so far | inside, broken up, broken down |
| Approach | the touch candle's volume against its average | high, normal |
| Approach | RSI 15m and its divergence | above 70, below 30, between, and divergence with, against, none |
| Trigger | the entry N1 to N8 | 5.4 |
| Risk | the stop P1 to P6 and the target G1 to G6 | 5.4 |

No factor outside this table is used. A factor the data proposes (stage 5) joins only with the trader's approval and
counts in the tries.

### 5.6 The killzone as a whole, measured after it ends

These are outcomes of the killzone, and context only for the killzones after it:

- took the previous box's high, its low, both or neither, and which first
- continued the previous killzone's direction or reversed it
- reached the other side of the previous box or not
- expanded or contracted against its own last 20 days
- extended its opening range by 50% or 100%, or stayed inside, and in which direction against the bias
- its 15m internal structure broke up, down or neither
- closed above or below its open
- speed: minutes to the first level taken, minutes to run 1.5 times the typical stop (the median sweep stop of the same
  killzone over the 20 days before)
- which liquidity it took: with the bias, against it, both or none
- whether it made the day's high or low (known only at the day's end, an outcome, never context)

### 5.7 The higher timeframe retracement, the trader's own chain

The trader's method on the higher timeframes, measured as one chain:

1. **The point of interest.** Price reaches a demand or supply zone on the higher timeframe. The trader's zones are the S/R
   channels the chart draws: the 1H and 4H channels on lower charts, the Daily chart's own. A demand zone is a channel below
   price, a supply zone a channel above. They already match TradingView (`engine/sr-channels.js`).
2. **The CHoCH.** After the zone is reached, an internal CHoCH closes on the 1H or the 4H, away from the zone.
3. **The leg.** The CHoCH leg, from the extreme reached at the zone to the candle that broke structure.
4. **The entry, a limit on the leg:** at the fib 0.5, at the leg's FVG, or at the two together.
   Filled on the 1m candles, placed when the CHoCH candle closes.
5. **The stop:** past the leg's origin, the extreme at the zone (the trader's rule).
6. **The target:** 1.5R first, then the targets of 5.4, the fib extensions −0.236 and −0.618 among them.
7. **Cancelled** when the target is reached before the fill, when a close passes the stop before the fill, or when
   structure turns back before the fill.

Every number of the chain is split by the factors of 5.5, the killzone and window of the fill among them, with and without
each, like every other case. Reported: how often the zone is reached, how often a CHoCH follows, how often the limit fills,
and the win rate of the fills at 1.5R, per zone timeframe, CHoCH timeframe and entry.

### 5.8 The other chart levels and moves

Built in the same pass as everything else, the same way:

- the other levels the chart draws as levels of their own: FVG edges, S/R channel edges, Liquidity Swings levels, equal
  highs and lows, each by its timeframe, touched inside and outside the killzones
- the retracement after a 5m or 15m CHoCH, to the leg's 0.5 or its FVG
- the move back to the EMA channel
- the BTC structure as context for the other coins

### 5.9 What is tried, counted

| Part | Count |
|---|---|
| Reference levels (killzone and daily, per window, ten windows) | 56 |
| Levels (high and low of each) | 112 |
| Base cells (levels × 4 touch times × 2 sides) | 896 |
| Geometries per cell (8 entries × 6 stops × 10 targets) | 480 |
| Base cells with every geometry | about 430,000 |
| Context factors | 28, up to three deep by the pruned tree |
| The higher timeframe chain (5.7) | 3 zone timeframes (1H, 4H, Daily S/R) × 2 CHoCH timeframes × 3 entries × 1 stop × 10 targets, 180 variants |

Every one is counted as a try. The coverage table, `03_map/coverage.md`, lists every combination with its cases, days and
result, and every combination not measured with its reason (too few days, stopped by the pruned tree). The trader can see
that everything in this section was tried.

## 6. The four levers between the raw rate and 60%

Winning 60% at 1.5R means price must travel 1.5R in the trade's favour before 1R against it far more often than chance,
which is 40%. Only four levers can bring that:

| Lever | The question | Where it is tried |
|---|---|---|
| Context | when does the market lean the trade's way | the factors of 5.5 |
| Entry price | where to enter so the same move reaches 1.5R more often | the entries and stops of 5.4 |
| Chop | which touches end in whipsaw, so they can be left out | the whipsaw outcome of 5.3, the approach and time factors of 5.5, the killzone as a whole of 5.6 |
| Target | where the move is drawn to | the targets of 5.4 |

Each lever is measured alone against the raw rate first, then stacked. The report says how many points each lever added,
alone and together, on learning and on the unread years. A lever that adds nothing is written as such.

## 7. The statistics

- One trade per coin at a time in every number.
- The trader's chart, read on 2026-10-26 through the TradingView tools, matches 4.3: the same structure, CHoCH, EMA,
  session, daily level, equal highs and lows, S/R channel, Liquidity Swings and table settings. Two facts stay in view: the
  chart hides the session midpoints (the box's middle is computed from its high and low), and the TradingView chart has no
  RSI (the Cockpit's RSI pane is tested with and without).
- Every rate carries its cases, its distinct days and its largest day. No day holds more than 3% of a cell's cases.
- The bar: 3 standard errors above the break even rate, the standard error from resampling whole days 2,000 times. Days to
  plan for: 9 × b × (1 − b) / (w − b)², b the break even rate, w the win rate. No family under 80 distinct days.
- Each learning year apart, the bar minus 5 in every year with 20 trades or more. The last learning year must reach the bar
  on its own. A rate that falls year after year is flagged.
- The shuffled control shuffles whole days inside window, side and year, builds the same map and the same trades with the
  same count of tries, and stands beside every result.
- The random entry baseline: random 5m entries in the same windows and sides, same stop and target, same simulator. A cell
  that does not beat it by 3 points stops.
- The pruned tree: a factor is added to a cell only when the parent cell has 80 distinct days or more and the factor lifts
  it by 2 points or more, three factors deep at most. A cell under 80 days is not shown.
- False discoveries: every cell's p value goes through the Benjamini, Hochberg and Yekutieli correction across every cell
  built, of every case at once. A cell is strong only when it passes that correction and the bar.
- Equal treatment: every case of section 5 (the killzone levels, the daily levels, the windows between, the higher
  timeframe chain, the other chart levels and moves) is built in the same pass, on the same data, by the same pipeline,
  judged by the same bar and the same correction, with the same controls. No case waits for another's result, and none is
  judged on a different bar.
- Pulled rates: every cell shows its raw rate and its rate pulled toward its parent's by its days. The ranking uses the
  pulled rate.
- Every threshold is one of three values written before the test. A rule must hold with each threshold moved to its
  neighbours, every neighbour within 3 points.
- Tie minutes: a cell whose wins come more than 5% from minutes that touched stop and target is not trusted.
- Speed and expansion are shown year by year: the New York hours carried 38% of the day's volatility in 2016 to 2018 and
  51% in 2022 to 2025.
- The validation answers held or failed and nothing more. No loss of the validation is studied. A failed rule is never
  reused, nor anything selected from it.
- A family under its days on the validation or the exam is "not judged" and goes to the new weeks of stage 12.
- Two signals in the same minute on your trades: the earlier signal, then the tighter stop, then the coin's name.
- Each family shows its curve of win rate against trades per year at every added factor, so the trader picks the point.
- A null result is a result: nothing reaching the bar is reported with the best low trust candidates, and stage 12 goes
  on.

## 8. The guards on the run

- `rules.md` holds every fixed value of this file. The trader signs it off and its SHA-256 fingerprint goes into the ledger.
  Every stage checks it. A change counts only as a dated section with the trader's word.
- No box is ticked by writing done. Every stage writes its numbers to a result file. `09_concepts/check.py` recomputes each
  bar from those files and refuses a tick whose number misses. The trader can run it at any time.
- Every deciding number is recomputed by a second, independent script from the definition alone.
- Each case's code lives once in `cockpit/engine` with tests. The research calls it and the detector will run it.
- Every result carries the git commit, a data fingerprint and the seed. Reports on the Research page stay under 2,000,000
  bytes. Large outputs live in `%LOCALAPPDATA%/nexus-cockpit/research/concepts/`, never in OneDrive.
- Long jobs run detached through one queue, a job only while 4 GB stay free, at most 8 agents, heavy compute never inside
  an agent. One server only, the trader's on 8000. Back up before any destructive step. Never check out a file with
  uncommitted edits. Commit at the end of each stage, never push.
- Every session ends with `ledger.md`, `docs/system.md` and `CHANGELOG.md` updated: what was done, what runs, the next step.
- **A session with a stop time.** When the trader gives a stop time (for example "stop at 07:00 Berlin"), the run checks the
  clock before every step. From 45 minutes before the stop it starts nothing new that would not finish in time, and it never
  starts a detached job that would still run past the stop unless that job writes its own result file and the ledger says
  where. At the stop it finishes the step in hand only if that takes under 10 minutes, otherwise it leaves the step
  unticked, writes the ledger's `## Handoff` section (the stage, the last item ticked with its numbers, every detached job
  still running with its command and output path, what is half built and what to do with it, the exact next item), commits
  the stage's work on `concepts-research` if the suites are green and otherwise commits nothing, and ends with one short
  message for the trader: what was done, what was found, the next step, and the prompt to paste into the next session.
- **The next session** starts by reading `ledger.md` and its `## Handoff`, checks the fingerprint of `rules.md`, checks
  that every detached job of the handoff finished and reads its result, runs `check.py`, and continues from the next item.
  Nothing done is redone. A half built step is finished or rebuilt from scratch, never trusted as done.
- Plain English, no dash as punctuation, no semicolon, everything in R, Berlin time with New York beside it.

## 9. The stages

Every item is ticked in the ledger by `check.py`, with its date and the number that decided it.

### Stage 0. Know the system and fix the ground

- [ ] Read `CLAUDE.md`, `docs/system.md`, `docs/trading-rules.md`, `00_rules.md`, the eight families in `04_setups/setups.md`
      and `setups.json` with their exact rules, `07_scenarios/`, `08_deep/`, the chart's features in `web/indicators.js`
      and `engine/drawn.js`, the detector in `tools/detect-live.js`. Write one page in the ledger: what runs, what each
      family does, what data exists and where, and the table of section 2. Every later stage quotes that page.
- [ ] Commit the deep research on `deep-research`, open `concepts-research`, create `09_concepts/` with `00_program.md`
      (this file), `ledger.md`, `rules.md`, `01_audit/`, `02_common/`, `03_map/`, `04_losses/`, `05_trades/`, `06_rounds/`,
      `07_system/`, `08_loop/`.
- [ ] Prove the validation and exam years unread: every research script and base listed with its first date.
- [ ] Candle quality per coin and year, 2019 to 2022.
- [ ] The traded price: Kraken futures 1m candles of the 15 perpetuals, measured against spot. Above 2% of takes differing,
      the learning years move to perpetual candles where they exist, with the trader's word. Spot runs meanwhile.
- [ ] The survivorship control: two or three coins traded on Kraken in 2019 that faded since, in the exam years, apart.
- [ ] The aim in numbers: passes per year at 55, 60, 65 and 70% and 1.2, 1.5 and 2R on synthetic sequences.
- [ ] Today's score: the eight families and each of their 98 setups on your trades (your hours, the 2 minute delay, one
      trade at a time, the day stop, the 3% stop limit) through `06_picks/accounts.py`: the full result card, on the
      learning years and on the six used up months. Every later result is compared with this number.
- [ ] The feature check: every feature of the 98 existing setups and every case of section 5 is listed with what it is on the
      chart (an indicator, a tool with its rule, or neither). 21 of the 98 setups use order blocks, which the research does
      not use. A setup with a feature that is neither is still judged and reported, flagged, and never one of your trades.
      The 21 order block setups stay learning only.
- [ ] The rule for new weeks: Wald's sequential test per family on the backtest of each new week, between its break even
      rate and its bar, 5% error each way, never judged before 30 trades.
- [ ] The definitions of section 5, about 20, each in plain words with three chart examples from the learning years cut at
      the moment and the reason it should work written before any result, approved by the trader in batches of ten.
- [ ] The trader's workload estimated and spread in evenings.
- [ ] `rules.md` signed off, its fingerprint in the ledger, `check.py` written and tested. Nothing of stage 4 runs before.

### Stage 1. The system is right

- [ ] Every suite green: unit, server, browser one file at a time with `PW_CHANNEL=chrome`, lint.
- [ ] The drawings against TradingView on a lean sample: one capture on 15m or 1H for each coin not covered yet and two old
      dates in 2020 through Bar Replay, in a TradingView tab of their own, saved in `%LOCALAPPDATA%`. Same candle, same price
      on every candle both sources agree on, every difference traced.
- [ ] The level ledger audit rerun on 2020 data.
- [ ] Kraken against TradingView candles on twenty random days, two of them in 2019 and 2020.
- [ ] The account simulation on hand made sequences.
- [ ] The eight families rerun on learning, matching `found.json` one for one.

### Stage 2. The common data

- [ ] The events table: every touch, break, close back, BOS and CHoCH, FVG born and ended, killzone open and close, each
      stamped with the time it became known.
- [ ] Reuse what exists: the 1m history in `kraken-history.sqlite`, the master table in `research/edge/v2`, the session
      rows, the families' trades in `found.json`, the existing parity and level tests. Nothing already built is rebuilt.
- [ ] The outcomes at the touches only, not at every candle: every touch of 5.2 played on every geometry of 5.4, both
      sides, directly on the 1m candles, the way the pre-check of 2026-10-26 played 49,605 touches in about five minutes.
      Entries at the next 1m open and 1, 2 and 5 minutes later. Hours of work, not days.
- [ ] The chart reading of 5.5 at every 5m close, built from the same engine code the chart draws with.
- [ ] The cut test on the events, the touch outcomes and the chart reading: nothing changes when the future is cut.
- [ ] The random entry test on 100,000 random 5m entries in the same windows, with touch fills (break even within two
      standard errors), then with real fills: the baseline.
- [ ] The accuracy test, planted edges: in copies of the touch outcomes, plant edges of 50, 55, 60 and 65% at 1.5R with 80,
      150 and 300 days, in several killzones, levels and contexts, and run the whole pipeline on each: how often each edge
      is found, how often a false one appears, and whether the validation confirms the planted ones. Nothing planted,
      nothing found. The report states the accuracy plainly, for example "a real 60% edge with 150 days is found 9 times out
      of 10, a false one appears once in 50 runs". The research's results are read against these numbers.
- [ ] The eight families on the validation years, read once, and each of their 98 setups on its own, the false discovery
      correction across the 98, a setup under its days "not judged". Their rules are fixed, so nothing is learned. Stage 6
      never reuses the conditions of a family whose validation result was shown.

### Stage 3. The gate

Stage 4 starts only when every line passes, as `check.py` computes it.

| Check | Bar |
|---|---|
| Drawings against TradingView | 100% on the candles both sources agree on |
| The chart reading against the trader, blind | Cohen's kappa 0.8 or more on each of the six steps, 60 moments over coins, learning years and windows |
| The trader's own consistency | 10 moments shown twice unannounced. A step read differently twice is reworded |
| The second independent script | the same trades, 100% |
| The events against the trader | on 30 charts the trader marks every take, close beyond and close back. The system's events match 95% or more both ways: none of the trader's missed, none invented. The independent level calculator agrees from the rules alone |
| The drawing tools with a rule | on 30 moments the trader draws each tool blind. The system's placement matches on 90% or more |
| Cut, random entry, accuracy | pass, and the accuracy test gives at least 8 in 10 for a real 60% edge with 150 days |

- [ ] The blind review on the research replay page: the chart cut at the moment, the system's reading hidden, fixed answers
      per step (bias up, down or range. The leg expanding, pulling back or ranging. At a point of interest or not, and its
      timeframe. Approach fast or slow. Trigger present or not. Stop past the swing leg and target 1.2R or more away, yes
      or no). Kappa per step, then the system's reading shown and each difference discussed. A step under 0.8 is redefined
      and read again blind on new moments.

### Stage 4. The map

- [ ] 4a. The families' other side: on the exact touches the eight families traded, the other side played on the same
      events (continuation for the six reversal families, reversal for the two break families). Where it won where the
      family lost, and in which contexts. Reported per family first.
- [ ] 4a2. Why the families fell: they held 61.4, 60.1 and 62.5% in their first three years and 52.7% in the last twelve
      months. On the learning years, compare the last twelve months with the three before: which killzones, levels,
      factor states of 5.5 and speeds changed, and how often each context occurred. The finding names what the market
      changed, and every later cell is read against it.
- [ ] 4b. The levers alone: each lever of section 6 against the raw rate on all touches (for example continuation with the
      1D, 4H and 1H swing aligned against opposed, and the retest N4 against the close N1).
- [ ] The early answer, after 4b: the report states, with the numbers, how far the levers alone and in pairs lift the best
      cells at 1.5R on the learning years (pulled rates). If nothing reaches 50%, it says plainly that 60% looks out of
      reach within these cases. The run goes on unless the trader stops it.
- [ ] 4c. The full map, every case in one pass: every window and level of 5.1, every touch of 5.2, every outcome of 5.3,
      every geometry of 5.4, every factor of 5.5 alone and then by the pruned tree, the killzone as a whole of 5.6, the
      higher timeframe chain of 5.7 and the other chart levels and moves of 5.8, on the learning years, the shuffled
      control and the random baseline beside every number. The coverage table filled.
- [ ] 4d. One page per window, one for the higher timeframe chain, one for the other chart levels and moves: one table per
      level and touch time, continuation and reversal side by side, the strong cells marked with their pulled rate, days
      and standard errors. The trader reads them all together.

### Stage 5. The losses

- [ ] For the eight families and every strong cell, on the learning years only: every loss read on the 1m and 5m candles,
      the step of 5.5 that was wrong named, one cause each (bias wrong, entry early, stop too tight, target too far, weak
      level, the coin followed BTC, a tie minute).
- [ ] For each cause, the change that would have turned it, measured on all trades, winners included. A change that saves
      losers and kills more winners is no change. Three values per change in `rules.md` before the test.
- [ ] The lessons ledger: every lesson numbered, its words, the step it changes, its three values, its test on learning,
      later its verdict on unread data. A failed lesson is never reused.
- [ ] Discovery: compare the readings of winners and losers across cells. Where they differ, propose a factor within the
      fence of 4.3, for the trader's approval. It counts in the tries.
- [ ] The trader's eye, never blocking: 50 learning trades of one family marked "would take" or not. A lift of 5 points
      becomes a candidate factor described in rules, never a filter by hand.

### Stage 6. The trades from the map

Each trade is one sentence over the six steps: the bias, the level and its location, the window and touch, the approach,
the side and entry, the stop and target. For example: "London takes the Asia high within the killzone, the 4H swing is down
and the 15m internal already turned down. Short on the 5m close back inside, stop past the sweep, target 1.5R."

- [ ] At most twenty families from the strongest cells by the ranking, each with every one of its strong variants (another
      factor, another geometry), each variant with three fixed values, all written before any test.
      None reuses the conditions of a family whose validation result was shown.
- [ ] Each alone, then two and three together, on learning, with the shuffled control and the random baseline.
- [ ] The ablation: each trade without RSI, without volume, without the killzone, without each factor. A factor that does
      not lift by 2 points goes, the simpler rule is kept.
- [ ] Every kept rule in plain words with its trades, days, win rate per year, R per trade and passes per year, on both
      records.

### Stage 7. The method tested on history

- [ ] Stages 4 to 6 on 2022-04-25 to 2024-04-25, judged on the six months after, rolled forward six months, four folds, the
      machine's parts only with the definitions frozen as approved.
- [ ] The simple method beside it in the same folds: the single best cell of each killzone at 1.5R, nothing more. The full
      method is kept only when it beats the simple one on the months it did not see.
- [ ] No edge on the months not seen means the method is broken: fix the method, not the rules, and test again. The
      validation is not read before the method holds.

### Stage 8. The validation, three rounds at most

- [ ] Read the validation once with at most 20 families, all their variants, and the system made of them. The false
      discovery correction runs across every variant judged, so a family keeps every variant that holds, not a fixed number. Write the result before anything else.
      Back to stage 5 with the learning losers of what held, never the validation's.
- [ ] Stop when a round adds no passes per year on the validation, or after three rounds.

### Stage 9. The system and the final exam

- [ ] The new families that held and the eight families that held in stage 2, together under the account rules on your
      trades, first come first served, the system record beside them. Passes and fails per year on learning and validation.
- [ ] Setups, not whole families: a family keeps only its setups that held. A setup that failed or was not judged runs as
      learning only.
- [ ] Built for passes: from the families that held, the set that gives the most passes per year on your trades is chosen
      on the learning years, every set tried counted, and judged on the validation and the exam like any rule. A family that
      adds trades but lowers passes stays out.
- [ ] The final exam, read once: every family and the system on 2019-01-01 to 2020-06-30. Written as it comes.

### Stage 10. Make it the system, with the trader's word

- [ ] What held and what failed, for the trader. Stop and wait for the word.
- [ ] With the word: `04_setups/setups.json`, `found.json`, `setups.md`, `family-backtest.json` rebuilt from the code the
      detector runs, a new case's engine module with tests first, `docs/trading-rules.md` changed only where the trader
      agrees, every trade labelled yours or learning. Retiring an existing family only with the trader's word.
- [ ] `tools/live-vs-backtest.js` one for one over 45 days, the detector stressed every five minutes over a day, every page
      fresh, every suite green, open and switch times measured. The detector paused for Start.

### Stage 11. The report

- [ ] `09_concepts/report.md`: the result card of every family, setup and the system on every set, the map, every cell's
      fate, the levers and their points, every try counted, the controls
      beside the real results, the validation and the exam per family and for the system, passes per year, by how much the
      aim is reached or missed. `docs/system.md`, `00_rules.md`, `CHANGELOG.md` and `README.md` rewritten. Its own shelf on
      the Research page.

### Stage 12. The new weeks, backtested

Every new week of Kraken candles is backtested as fresh unread data, with no detector involved. Each cycle first checks every coin's minutes are covered and fills any
gap from Kraken's trade history, never starting a second server.

- [ ] Each week: the new week into the common data, every frozen family and lesson judged on it by the sequential test on
      both records, that week's losses read with the chart reading, new lessons written and frozen. Only later weeks judge
      a freeze.
- [ ] A family that passes on unread weeks passes a second fresh period of the same length before it goes to the trader for
      stage 10. A family that fails is written as failed and its losses feed the next cycle.
- [ ] Each cycle has a budget in the ledger and ends with a short report: judged, passed, failed, learned, next.
- [ ] Every try in every cycle counted, beside the shuffled control.

## 10. How to report

Plain English, no dash as punctuation, no semicolon, everything in R. Every claim with its number, its cases and its days,
1.5R first. The validation, the final exam and the new weeks are the only numbers that decide. 55 to 60% is written
as low trust every time. If the aim is not reached, say by how much and what the data says.
