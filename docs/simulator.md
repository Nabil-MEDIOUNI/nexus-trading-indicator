# The Simulator: the days and the market data

How the Simulator works, and why, is in `docs/simulator-design.md`. How it is being built is in `PLAN.md`, tracked in `PROGRESS.json` and `PROGRESS.md`.
This file keeps what was measured and decided about the days a simulation deals and about the market data under them.
The four levels and the rules written as code that an earlier build had are gone (2026-11-23).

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

**When no day can be dealt yet.** The days are counted in a small index (`server/readable_days.py`), from the history, once
it is in: never while the first load still loads it (`live_runner.HistoryWork.days`). Until every market is counted, the
Simulator offers no day. Its home and a simulation's page show one card, "No day to deal yet", with what is true
(`simulator_rounds.days_state`, `GET /api/v1/days`, decided 2026-12-08):

- the history is not on this computer yet, and how the first load starts (`npm run first-load`)
- the first load runs: its step, the markets done of 73, the market in work, and a time left only from a measured pace
  (the status panel's history row, `server/history_state.py`)
- the first load stopped, with its reason
- the history is in and its days are being counted: how many markets are counted of 73

The card asks again every 5 seconds and the page offers the next day as soon as the count ends. A deal asked meanwhile
answers the same sentence. It never says "try again in a minute": with no history a minute changes nothing. A test server
that reads no history (`NEXUS_HISTORY=0`) deals from the index it was given and shows no card.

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

A day runs from 00:00 to 23:59 Berlin (from 07:00 on a simulation made before 23 November 2026), on a random unseen day of one market, the coin, the date and the price level hidden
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
  was, the position and its talk intact, nothing doubled. So does a closed lid, a sleep or a stopped server: everything
  of a simulation is in its log in `cockpit/data`, so a new server on the same data shows the day left open at the
  moment he left it, with "Continue day N" (`e2e/simulator-status.spec.js` stops the server by its pid and starts another).

## The platform around it

- **The home is the Simulator.** Before any system graduates, the visible pages are the Simulator, the Chart (a free tool,
  no trading), Settings and Help. The Simulator reuses the Reviews page's frame and the Chart page's chart.
- **A graduated system's pages live under its id:** `/systems/<id>/live`, `/backtest`, `/forward`, `/accounts`,
  `/statistics`, `/improve`.
- **The footer:** the desk's one status line, the same as on `master` (`web/status-view.js`, `GET /api/status`): a click
  opens the status panel, and after a break of 15 minutes or more the welcome-back strip shows at the top. The same on the
  Simulator's home, its days and a system's pages (`e2e/simulator-status.spec.js`).
- **Settings:** his data (export, delete, start fresh), the comfort settings, the history keeper's status, his
  simulations with what he answered when each started, a new one, and Archive (never deleted).

## The blind days

Every day of the playground and every example of a Blind Trial hides its market and its date, from the trader and from
Claude (his word, 23 December 2026: "we shall only know a price and time/day but no date and no market name").

- **Dealt by chance.** First the market, each as likely, then a day of the Study weeks. Never a date shown before the days
  were blind, never within 14 days of a day of the same market already dealt.
- **Disguised on the server.** The time moves back by whole weeks into 1996 to 2005, to a year whose clock changes fall the
  same way, so every session keeps its hours. The last price before the day reads 100, with six figures. The usual volume
  reads 100. The chart starts 52 weeks before the day for every market, and there is no month chart. It ends 26 weeks after the day, for every day, and before the exam
  year. Up to the present, the distance to the last candle was the date (found by a fresh agent on 23 December 2026).
- **The truth** stands in one packed file beside the drawings (`playground/sealed.txt`). No answer, page, picture, link, log
  or command holds it.

What this does not stop, and what is done about it:

| Limit | What is done |
|---|---|
| The record is packed, not encrypted, and the history is on this computer. An agent with file access could look | The skill forbids it. The real test runs an agent with one command and no file access, checked on 23 December 2026 |
| Claude knows old charts by heart. Measured 23 Dec 2026, a fresh Claude with no tools, asked for market and month: 52 weekly candles 21 of 21 days, the old `read` 20 of 21, two days of candles with the far levels 15 of 42 | The wall in `tools/playground.py`: a blind day shows Claude no candle, no price and no picture, only the side and the distance of what the scripts found. Then 0 of 42, and 3 of 42 once four more days were played on. `open` ends a day so its candles can be learned from. Proof never rests on Claude: only the code, which remembers nothing, is counted over years |
| The page's own requests hold candles after the moment, as every replay's do | The chart cuts them, and the commands never read past the moment. A trial's example is cut on the server |
| The season stays: a session keeps its hours only while the clocks change on the same dates | It tells the month at most, never the year or the market |
| A market's own price step can be worked out from many exact prices | The candles Claude reads have two decimals. A chart's own prices stay exact, or the zones and stops would be wrong |
| A day replayed after its end is known | It is marked as played, and a trade set there is counted apart |

`python cockpit/tools/blind_stress.py 30` deals random days, holds every candle against the raw history and reads
everything the desk and the commands say for a name or a date.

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
