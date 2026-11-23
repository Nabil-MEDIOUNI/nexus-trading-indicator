# The Simulator

The Nexus Cockpit's place to learn, agreed with the trader on 2026-11-19 and rebuilt around his trades on 2026-11-22. This
file holds the path, the days, the positions, the market data and how it is built. When the trader changes a decision, this
file changes first, in the decision log at the end.

## In one paragraph

The trader trades real past days blind, and the system learns how he finds his trades: which tools and concepts he
uses, in which window, and why he takes or passes. Claude asks about each trade, his reasons are kept in his own words, and
they become setups he writes, checks and measures. Each simulation learns one way he trades and follows the same path. One
that graduates is a system, and its pages (Live, Reviews, Backtest, Forward, Accounts, Statistics, Improve) answer under
`/systems/<id>/`.

## What it is for, and what it is not

- **For one trader,** on his own laptop. Everything runs locally and his data stays there.
- **Measured in R.** Kraken's three limits (+10 percent passes, -6 percent static floor, 3 percent daily loss) are the
  only account rules. Berlin time.
- **Not for:** finding an edge by searching the data, any rule the trader did not confirm, fees, leverage or order
  placement.

## The path

Decided with the trader on 2026-11-22: "we're supposed to learn how i trade and what tools i use", never to define what a
tool is. In the code a simulation is a course (`server/simulator_courses.py`, `/api/v1/courses`), and its path is read
from its events by `server/simulator_path.py`, never stored, so a level can never open without its evidence.

### What is learned, and what is not

- **His trades.** A trade is a position he placed on a day, played by the strict player, with the talk about it.
- **His reasons, in his words.** After each trade Claude asks the questions of the Critical Decision Method (Klein,
  Calderwood and MacGregor, 1989): what he noticed first, which tools and timeframes he looked at and in what order, why
  this window of the day, what he expected, what makes the stop the point where he is wrong, what draws the target, what
  would have made him pass. Once the trade has its result, Claude reads his reasons from his own words, never adding one.
  He edits them and keeps them. Nothing is kept without his word. The same words are the same reason.
- **His setups, in his words.** A group of his trades that share their reasons, with six parts: the market around it,
  where and when he looks, what makes him enter, where the stop goes, what draws the target, when he passes.
- **Never what a tool is.** `server/simulator_tools.md` says what each chart tool is, as professional traders and platforms
  define it (TradingView, Investopedia, LuxAlgo and others, each named) and exactly how the Cockpit computes it with its
  numbers. Claude reads it in every talk, and it is never shown to him as a lesson.

### The four levels, each opened by evidence

| Level | He does | It ends when |
|---|---|---|
| 1. Trade and explain | Trades past days as he always does, and keeps his reasons for each trade | His reasons stop growing: 15 explained trades at least, and the last 8 in a row brought no new reason (saturation, Guest, Bunce and Johnson 2006). Once passed it stays passed |
| 2. Write your setups | Claude drafts the groups from his reasons, he keeps, edits or writes each one | Every trade explained before his last setup was written is in a setup he keeps |
| 3. Trade by your setups | On new days, says which setup each trade is. Claude checks it against the setup's parts, and his word stands over its check | 18 of his last 20 checked trades since level 1 passed follow their setup |
| 4. Measure | Keeps trading by his setups | Every setup he keeps has 30 trades or more since level 3 passed, with a result above 0 R on average, and the Kraken account played over them (`trader_book`, the firm's three limits) passed once |

No count of days opens a level. The numbers are in `server/simulator_path.py` and shown on each level's page as they
move. A setup he edits or retires changes what level 2 reads, so a new idea in level 3 goes into a setup first.

### Graduation, then the cycle

Once level 4 has passed, the simulation graduates on his word (`POST .../graduate`) and becomes a system. Its pages carry
on: the Backtest (his setups written as code with Claude, then tested on every past day), the Forward test, Live, the
reviews of each trade and Improve, which sends a changed setup back through the Simulator. He can run several
simulations, one for each way he trades.

### After graduation: the system (to build, 2026-11-23)

Measured on 2026-11-23: nothing yet joins his written setups to the detector, the Backtest list is one list for every
system, and Improve sends nothing back. The cycle after graduation, as professionals turn a discretionary trader's rules
into a tested system (write each decision down as an explicit rule and say where judgment stays, test on days the rules
never saw, forward test, then go live, never change a rule after looking at its unseen results):

1. **His setups as code.** Claude writes each setup's six parts as a rule module for the detector
   (`tools/detect-live.js` format: `scan({ coin, candles, now, since, setup })`), built only on the engine's facts known
   at a candle's close (`engine/map-events.js` `mapAt`, `engine/fvg.js`, `engine/market.js` series, the sessions). Each
   condition is said back in his words for his word. The module is checked first against his own trades of the
   simulation: how many of them it finds and how many more it takes. It is his data: `cockpit/data/systems/<id>/`,
   never in git. A rule holds a handle, never the candles, so it reads the chart only through the kit, and the kit's
   minutes never reach past the close it asked about. Every trade the check finds is found again with the history cut at
   its own moment, or the rule is never kept. A rule that stops with an error is never kept either.
   **Safety:** a rule is code Claude wrote, so it never runs beside anything of node's own. The detector and the backtest
   read the history and start each rule in a process of its own (`tools/rule-host.js`, `tools/rule-child.js`), under
   node's permission model and a memory limit, with a small environment. Inside it the rule runs in a vm context that
   holds no object of the process: no process, no require, no import(), no console, no timers, no code built from
   strings. Only text goes in and out. The kit and the engine are compiled inside the context, and every built in object
   there is frozen before the rule loads. The host rebuilds each row from a fixed list of fields, so a row never names
   another market, system or setup, or brings a result. Four reviews of 2026-11-23 broke the fences that ran a rule
   beside node (node's permission model covers neither `node:sqlite` nor the network); each probe is now a test
   (`test_system_rules.RuleLock`). In the detector a rule that runs too long is stopped for the rest of the run.

   **No lookahead by construction:** the rule's scan is called once at every 5m close, in order, with a handle the kit
   caps at that close. The kit refuses any later time, so a trade can only rest on what was known at its own close, and
   what a rule keeps in memory is never later than the close it decides at. The lookahead check still runs as a second
   guard: the whole run and the cuts in separate processes, a cut at T holding exactly the whole run's trades up to T.
2. **The Backtest.** The module runs on every readable day of every market, detached, one market at a time, and its
   trades go to the Backtest page tagged with the system's id. Two bars as written above: all readable years, and the
   last 5 years alone. The sealed year is read once, at the end. Each trade is played to its end with the forward test's
   tick (no time exit), a fill already past its stop or target is no trade, and a trade near the sealed months is played
   into them to its end, nothing else of them is read. Each trade's id names its system and its rule. A server restart
   ends a running backtest, and a rule kept since a backtest asks for it again.
3. **Forward and Live.** The detector reads each system's own setups file. It starts paused, he starts it. A live trade
   that ends is the forward test.
4. **Improve back into the Simulator.** A setup whose last 30 forward trades of its current rule average 0 R or less is
   fading. On his word it goes back to the Simulator: its rule stops (its code kept), the simulation reopens, he changes
   its words, and it is measured only on trades after that change. Then a new rule and a new backtest before it runs live.

### The pages

- `/simulator`: his simulations, each a card with where it stands. With none yet, the onboarding.
- `/simulator/new`: four short steps (how he trades, his sessions, how it works, its name), then the first day.
- `/simulator/<id>`: the path, its four levels then the system's three pages, each a card. Beside them the one next step
  (continue the open day, explain a trade, write setups, graduate, or trade a new day) and his days.
- `/simulator/<id>/levels/<n>`: what the level holds: his reasons, his setups in his words, his last checks, the measure.
- `/simulator/<id>/days/<day>`: the Reviews page's frame with one sidebar, the day named by its weekday. Under each trade
  its talk, its reasons and from level 3 its setup.

## The days

### What is dealt, what is seen

Decided 2026-11-20, after measuring how full each year of each market is.

**A readable day.** A day is dealt, backtested or used in a proof only when at least 80 percent of its 5 minute candles
exist. Before 2017 the charts are nearly empty (BTC 2014: 7 percent), so the rule itself sets where the history starts:
about 2017 for BTC, ETH and XRP, 2020 for LTC, 2021 for the others, 2025 for SUI.

**All readable years, not the last 5 only.** The older readable days (3,743 weekdays, mostly 2017 to 2020) hold markets the
last 5 years lack: the 2017 boom, the 2018 crash, the 2020 crash. A longer test is harder to fool, because every rule
version tried raises the chance the best one is luck (Bailey and Lopez de Prado). The last 5 years still decide on their own,
so a rule that has faded cannot hide behind its old years.

**The markets.** A day is dealt from every market of the list. The newest 12 months of every market are sealed and never
dealt. Weekends are not dealt by default.

**Seen.** What the rules have seen is not a range of years but the days he looked at. A date is seen, on every market at
once (BTC and ETH tell the same story on the same date), when:

- it was dealt to him
- a position he held ran into it
- he watched it live: every date from the "watched live" date of the course's settings is never dealt blind, because he may
  remember it

A seen date is never dealt blind again.

**Known limits, written down.** The coins are today's survivors, so their early years can look kinder than they were: the
year by year view shows an edge that lived in one coin's boom. The markets move with BTC on the same dates, so they test
other instruments, not other times: the sealed year tests other times. The prop desk's price feed differs from Kraken spot
by about 0.06 percent: the proof replays the sealed year's trades on Hyperliquid's hourly candles where they exist (its
public history holds the last 5,000 hours) and counts how often a stop or a target would fall the other way.

### A day

A day runs from 07:00 to 23:59 Berlin, on a random unseen day of one market, the coin, the date and the price level hidden
(prices as percent from the day's open). The server knows all three and never sends them. All the history before the day
is visible on every timeframe. The day moves only forward. His replay can go back freely up to the day's moment.

### Blind times

Every time of a round leaves the server moved by the round's shift and comes in with it taken off
(`server/simulator_rounds.py` `shift_of`, `tests/test_simulator_times.py`), so no answer holds a true time of a blind day.
The events, the facts, the minutes and the player keep the true times, so nothing about lookahead changes. Claude's
prompts hold clock times only, never a date. The export keeps the true times: it is his own data. The shift is a whole
number of weeks back to a day between 1996 and 2005 whose Berlin and New York offsets match the true day's on every day
from 121 days before it to 57 days after, so the weekday, the Berlin clock and every session stay the same.

### A position

- **Placed at the moment,** at the current price, with its stop and its target. It is locked once placed and a loss stands.
  **One position at a time,** a new one only after the previous one has closed.
- **Its fill** is the open of the minute after it is placed, as the strict player fills every position, and its R is
  measured from that fill. The page says it once that minute has closed.
- **Its result** is played by `position_result.play_strict`, the one player of the backtest, the forward test and Live, and
  shown only once the day has passed its exit.
- **A position open at 23:59** keeps playing, a week of minutes at a time, until its stop or its target. The days it ran
  into become seen.
- **Edge cases:** a stop and a target touched in the same minute count as the stop. A data gap while a position is open
  plays on the candles that exist and marks the trade "played over a gap". A reload or a crash resumes exactly where he
  was, the position and its talk intact, nothing doubled.

## The platform around it

- **The home is the Simulator.** Before any system graduates, the visible pages are the Simulator, the Chart (a free tool,
  no trading), Settings and Help. The Simulator reuses the Reviews page's frame and the Chart page's chart.
- **A graduated system's pages live under its id:** `/systems/<id>/live`, `/backtest`, `/forward`, `/accounts`,
  `/statistics`, `/improve`.
- **The footer:** prices from Kraken, how current the history is, his data stays on this computer, the version.
- **Settings:** his data (export, delete, start fresh), the comfort settings, the history keeper's status, his
  simulations with what he answered when each started, a new one, and Archive (never deleted).

## The market data

Measured on 2026-11-19, read only, in the trader's own Kraken Prop account and against the public sources.

### What the history holds

- **The 66 coins:** Kraken spot, every minute from each coin's first trade on Kraken. No stretch of time is missing for
  any of them. A minute without a candle is a minute without a trade, never a gap: the history records which time it
  covered.
- **The 7 futures** (gold, silver, copper, oil, Brent, natural gas, the Nasdaq 100): Kraken Futures, from the day Kraken
  listed each one, so 0.2 to 0.5 years. They trade thinly there: most of their minutes have no trade.
- **The S&P 500** is on the prop desk and not in the platform.

### What the prop desk trades on

- **Its own price feed, not Kraken spot.** The prop chart's candles have volume 0 and their prices are mids (between the
  buy and the sell offers). They match Hyperliquid's perpetual markets: on BTC a typical gap of about 0.01 percent ($6),
  at most 0.03 percent. Kraken spot sits about 0.06 percent away, and 92 percent of its minute highs differ from the prop
  chart's by more than 0.05 percent.
- **74 markets,** our 73 and the S&P 500. **Every one trades 24/7,** weekends included, gold and the indices too.
- **Its own history is shallow:** 5,760 candles a timeframe and no paging (1m reaches 4 days, 1H back to March 2026, 1D
  back to March 2022 for BTC). Hyperliquid's public history is the same kind (the latest 5,000 candles). Deeper prop like
  prices are not free (an AWS paid download of order books, or a data vendor).

### What was decided, and why

- **Kraken spot and Kraken Futures stay the one source.** It is complete, free, needs no account, and catches up after
  any break, because Kraken's trade history can be asked again for any minute. A recorder of the prop desk's mid prices
  would match it better but can only fill about 3.5 days after the laptop was closed, and its history would start today.
- **The 0.06 percent is a known fact, not a defect.** Concepts are shapes of the market and rarely change with it. A
  trade's fill at a level can. Whether it changes results is measured in the proof and at going live.

### How it stays current and safe, without any AI

| What | How | Measured |
|---|---|---|
| Current | the history keeper inside the server, every minute | every market within about 90 seconds of now while the server runs |
| After a long break | the keeper fills the gap by itself, from Kraken's trades (coins) and futures candles (futures) | 21 days cut on a copy: GOLD back in under 7 minutes, SUI in 15.7 minutes, 0 minutes missing, 0 differences against Kraken's own candles on 6 timeframes |
| Checked | `kraken_history.py check-live` (Kraken's last 720 candles a timeframe), `repair`, and the keeper's own hourly check | All 73 on 2026-11-19 against Kraken's last 720 candles of 1m to 1d: 438 checks, 29 candles differed, 28 in volume only (Kraken's archive file short of trades on 2026-06-23, its trades endpoint on 2026-09-10 08:00) and 1 minute of SOL whose close Kraken changed after it was stored. All rebuilt from Kraken's trades (17 rewritten, 12 equal once those were), then 0 differences. |
| Backed up | `kraken_history.py backup [FOLDER]`: a checked copy made while the server runs, the 2 newest kept | 6.7 GB in about 90 seconds. A drive outside the laptop keeps it safe from a lost laptop. |
| Built again from zero | `kraken_history.py import`, then `fill` (Kraken's archive, then its trades), each step can stop and go on | ALGO, 6.8 years: 2.7 minutes of import, 19.1 minutes of fill, 31 seconds for its higher timeframes. Its 1,416,428 minutes equal the trader's one for one, and 807,222 candles from 5m to 1d equal Kraken's own archive files. |

Kraken's public data has been free for years, but nobody can promise forever. What we hold is ours: if Kraken changed its
terms, only new minutes would be at stake.

## How it is built

- **Every action is an event,** written once and never edited. A correction is a new event. The log is the truth, the
  screens are views of it (the event sourcing pattern). An event of a type the code no longer writes is passed over.
- **Each event carries its schema version,** so data written today reads correctly after the code changes.
- **The API is organised by resources and versioned:** `/api/v1/courses/{id}` with its `path`, `setups` and `graduate`,
  `.../rounds/{round}` with its `moves`, `candles`, `drawings`, `positions`, `talk`, `reasons` and `checks`, and
  `/api/v1/systems/{id}`.
- **Every write carries an idempotency key,** so a double click or a retry never records a decision twice.
- **The server validates everything,** and the page shows only what the server has stored.
- **Page addresses carry their ids** (`/simulator/<id>/days/<day>`), so every screen can be linked and reloaded.
- **The work happens in the `simulator` folder** beside the main folder, on its own branch, and joins the main folder
  when each part is done and tested.

### The stress tests and edge cases it must survive

Blindness leaks (the coin or the date guessable from the price, the volume or the time axis), the first and last candle
of a day, clock change days, days with data gaps, a position open past 23:59 and the next day marked seen, a stop and a
target inside one candle, double clicks and retries, a crash or reload mid day (it resumes exactly where he was, nothing
lost or doubled), a course started on an older platform version, hundreds of days played with the memory flat and the
replay fast. The method is in the `until-done` skill's `references/stress-and-edge-cases.md`.

## Decision log

The decisions that stand. The levels of before (a map of tools filled by marking them) were replaced on 2026-11-22.

| # | Decided | Considered instead | Why |
|---|---|---|---|
| 3 | Random unseen days, coin, date and price level hidden, positions locked, losses stand | Days he picks | Only blind days tell skill from hindsight |
| 27 | The design lives in the repo as `docs/simulator.md` | A page only | Every build step is checked against it |
| 28 | Every market's data checked before the Simulator: all 73 against Kraken's own candles, the catch up after a long break tested, a backup | Fix later, some markets only | The Simulator must show what Kraken showed traders that day |
| 29 | A day runs 07:00 to 23:59 Berlin | From 08:00 | The top down analysis comes before London |
| 30 | One position at a time, a new trade only after the previous one closed | Several open | How he trades |
| 33 | Kraken spot and Kraken Futures stay the one source of candles | Record a Hyperliquid mid feed from now, buy deeper history | Complete, free, no account, catches up after any break. A recorder cannot fill more than about 3.5 days after the laptop was closed. |
| 34 | The 0.06 percent between Kraken spot and the prop desk is a written fact, measured in the proof and at going live | Treat it as a defect now | Concepts are shapes and rarely change with it, a fill at a level can |
| 37 | The history has a checked backup, the 2 newest kept, an outside drive advised | No backup | Seven years of minutes must not depend on one laptop |
| 38 | A day is used only when 80 percent of its 5 minute candles exist | Every day, a start year per market | A day of a few dashes cannot be read. The rule sets the start by itself. |
| 39 | The Simulator and the backtest use all readable years. The backtest has two bars: all years, and the last 5 years alone. | The last 5 years only, all years pooled | Longer is harder to fool, the older years hold markets the last 5 lack, the 5 year bar catches an edge that faded |
| 40 | Seen is a date on every market, and covers dealt days, days a position ran into, days watched live | Seen as a market and a day, as a range of years | Markets move together on a date, and what he saw is what the rules have seen |
| 42 | The sealed year moves forward with each version | One fixed sealed year | A sealed year used by several versions is no longer unseen |
| 47 | A day is dealt from every market of the list, the course has no split into learning and test markets | Learning and test markets | The split was the exam of the levels of before (2026-11-22) |
| 48 | The system learns how he finds trades: his trades, his reasons in his words, his setups | A map of tools filled by marking them, tool lessons | His edge is how he combines tools, a tool's definition is public (the trader, 2026-11-22) |
| 49 | Tool definitions saved once from professional sources, matched to the Cockpit's numbers, for Claude only | Taught to him, or Claude guessing | He knows his tools. Claude must never teach or guess one |
| 50 | Four levels opened by evidence: saturation, setups written, setups followed, setups measured with the account passed | Levels by days played, five levels with a tool map | Realistic: the AI writes down and checks his rules, the market question is measured in R only at level 4 |
| 51 | A simulation is the thing he creates, several side by side, each graduating into a system | One path, a playbook | His word, 2026-11-22: many systems, so many simulations. "Playbook" was a poor name |
| 52 | A day is shown by its weekday, never a count | Day 1, Day 2 | His word, 2026-11-22 |
| 53 | Every round's times shifted to a past year with the same weekday and clocks | Real epoch times in answers | A real time names the date of a blind day |

## Sources

- Judgmental bootstrapping: [Armstrong](https://marketing.wharton.upenn.edu/wp-content/uploads/2020/07/93-JSA-Judgmental-Bootstrapping-Inferring-Experts-Rules-for-Forecasting.pdf), [policy capturing](https://en.wikipedia.org/wiki/Policy_capturing)
- Reasons at the moment of decision: [Schooler 1993](https://labs.psych.ucsb.edu/schooler/jonathan/sites/labs.psych.ucsb.edu.schooler.jonathan/files/pubs/schooler1993.pdf), [think aloud methods](https://sk.sagepub.com/ency/edvol/embed/researchdesign/chpt/thinkaloud-methods)
- Anchoring by an AI shown first: [Dietz 2026](https://www.cs.unh.edu/~dietz/papers/dietz2026human.pdf)
- Saturation: [Guest, Bunce and Johnson 2006](https://journals.sagepub.com/doi/10.1177/1525822X05279903)
- Setups written and measured: [SMB's PlayBook](https://traderlion.com/trading-books/the-playbook-summary/), [setup tags and expectancy](https://takeprofitapp.com/en/learn/trade-journal-apps-comparison), [rule checks](https://daytradingtoolkit.com/reviews/tradersync-review), [prepare, plan, perform, review](https://tradingmarkets.com/?p=642202), [practice with a goal](https://www.tradezella.com/blog/deliberate-trading-practice-guide)
- Klein's Critical Decision Method: [CDM probes](https://isgb.otago.ac.nz/infosci/nigel.stanger/Discussion_Papers/raw/master/Papers/1997/97-04/dp1997-04.pdf), [cognitive task analysis](https://www.globalcognition.org/cognitive-task-analysis/)
- Learning from corrections: [Waikato](https://researchcommons.waikato.ac.nz/bitstreams/f00660a5-1abc-4f91-9777-41d30be91af0/download), [corrections with uncertainty](https://arxiv.org/pdf/1806.02454)
- Duolingo: [how we learn](https://blog.duolingo.com/how-we-learn-how-you-learn), [Settles and Meeder 2016](https://preview.aclanthology.org/fix_video/P16-1174.pdf), [the home screen path](https://blog.duolingo.com/new-duolingo-home-screen-design), [ways to practise](https://blog.duolingo.com/ways-to-practice-in-duolingo)
- Mixed practice: [Harpstead and Aleven 2023](https://unpaywall.org/10.1007%2F978-3-031-36336-8_21), mastery learning: [Bloom](https://www.brainscape.com/academy/mastery-learning/)
- Simulator training by criteria: [DTIC](https://apps.dtic.mil/sti/pdfs/ADA493584.pdf), [Army study](https://apps.dtic.mil/sti/pdfs/ADA361814.pdf)
- Process and result graded apart: [Duke on resulting](https://bigthink.com/smart-skills/decision-making-outcomes/)
- Setup tagging and sample size: [trade tags](https://journalplus.co/learn/guides/how-to-use-trade-tags-effectively), [setup performance](https://traderssecondbrain.com/guides/trading-setup-performance-breakdown)
- Readable models: [Rudin 2019](https://arxiv.org/abs/1811.10154v3), meta-labeling: [Hudson and Thames](https://hudsonthames.org/does-meta-labeling-add-to-signal-efficacy/), why learned models fail in markets: [Lopez de Prado](https://arxiv.org/pdf/2103.00366), [backtest overfitting](https://carmamaths.org/jon/backtest.pdf)
- Limit order fills: [the negative drift of a limit order fill](https://arxiv.org/pdf/2407.16527)
- Market data: [Kraken's OHLCVT archives](https://support.kraken.com/articles/360047124832-downloadable-historical-ohlcvt-open-high-low-close-volume-trades-data), [Hyperliquid historical data](https://hyperliquid.gitbook.io/hyperliquid-docs/historical-data), [Hyperliquid candle limit](https://docs.chainstack.com/reference/hyperliquid-info-candle-snapshot), [SQLite online backup](https://www.sqlite.org/backup.html)
- Kraken Prop accounts: [Kraken FAQ](https://support.kraken.com/articles/kraken-prop-faq), [multi account trading](https://blog.kraken.com/product/desktop/multi-account-trading-for-kraken-prop)
- Usability: [Nielsen's heuristics](https://uiux-atlas.pages.dev/lessons/foundations/nielsens-10-usability-heuristics), [progressive disclosure](https://echai.ventures/startingup/r/progressive-disclosure--r-progressive-disclosure)
- Building it: [event sourcing](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing), [REST practices](https://www.moesif.com/blog/technical/api-development/essential-REST-API-best-practices), [idempotency](https://oneuptime.com/blog/post/2026-02-20-api-design-rest-best-practices/view)
