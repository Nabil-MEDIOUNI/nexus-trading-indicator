# The Simulator

The Nexus Cockpit's place to learn, agreed with the trader on 2026-11-19 and rebuilt for teaching on 2026-11-22. This file
holds what stays true whatever the path looks like: the days, the positions, the market data and how it is built. When the
trader changes a decision, this file changes first, in the decision log at the end.

## In one paragraph

The trader plays real past days blind and teaches the system his own way of reading and trading. He draws on a day,
places his positions, and talks each one through with Claude. What the system learns stays, and his path moves on when the
system knows everything he showed it. A path that graduates is a system, and its pages (Live, Reviews, Backtest, Forward,
Accounts, Statistics, Improve) answer under `/systems/<id>/`.

## What it is for, and what it is not

- **For one trader,** on his own laptop. Everything runs locally and his data stays there.
- **Measured in R.** Kraken's three limits (+10 percent passes, -6 percent static floor, 3 percent daily loss) are the
  only account rules. Berlin time.
- **Not for:** finding an edge by searching the data, any rule the trader did not confirm, fees, leverage or order
  placement.

## The path and its levels

How the path moves, what each level teaches and when the next one opens: `docs/simulator-levels-proposal.md`. How a day is
taught, the talks and what comes next: `docs/simulator-teach-plan.md`. In the code a path is a course
(`server/simulator_courses.py`, `/api/v1/courses`).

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

### A position

- **Placed at the moment,** at the current price, with its stop and its target. It is locked once placed and a loss stands.
  **One position at a time,** a new one only after the previous one has closed.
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
- **Settings:** his data (export, delete, start fresh), the comfort settings, the history keeper's status, his path and a
  way to start over (the old path is archived, never deleted).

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
- **The API is organised by resources and versioned:** `/api/v1/courses/{id}`, `.../rounds/{round}` with its `moves`,
  `candles`, `drawings`, `positions` and `talk`, and `/api/v1/systems/{id}`.
- **Every write carries an idempotency key,** so a double click or a retry never records a decision twice.
- **The server validates everything,** and the page shows only what the server has stored.
- **Page addresses carry their ids** (`/simulator/days/<day>`), so every screen can be linked and reloaded.
- **The work happens in the `simulator` folder** beside the main folder, on its own branch, and joins the main folder
  when each part is done and tested.

### The stress tests and edge cases it must survive

Blindness leaks (the coin or the date guessable from the price, the volume or the time axis), the first and last candle
of a day, clock change days, days with data gaps, a position open past 23:59 and the next day marked seen, a stop and a
target inside one candle, double clicks and retries, a crash or reload mid day (it resumes exactly where he was, nothing
lost or doubled), a course started on an older platform version, hundreds of days played with the memory flat and the
replay fast. The method is in the `until-done` skill's `references/stress-and-edge-cases.md`.

## Decision log

The decisions about the data that still stand. The decisions about the levels of before were replaced on 2026-11-22
(`docs/simulator-levels-proposal.md`).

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

## Sources

- Judgmental bootstrapping: [Armstrong](https://marketing.wharton.upenn.edu/wp-content/uploads/2020/07/93-JSA-Judgmental-Bootstrapping-Inferring-Experts-Rules-for-Forecasting.pdf), [policy capturing](https://en.wikipedia.org/wiki/Policy_capturing)
- Reasons at the moment of decision: [Schooler 1993](https://labs.psych.ucsb.edu/schooler/jonathan/sites/labs.psych.ucsb.edu.schooler.jonathan/files/pubs/schooler1993.pdf), [think aloud methods](https://sk.sagepub.com/ency/edvol/embed/researchdesign/chpt/thinkaloud-methods)
- Anchoring by an AI shown first: [Dietz 2026](https://www.cs.unh.edu/~dietz/papers/dietz2026human.pdf)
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
