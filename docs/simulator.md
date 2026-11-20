# The Simulator

The design of the Nexus Cockpit's learning game, agreed with the trader on 2026-11-19. It is the specification every build
step is checked against. When the trader changes a decision, this file changes first, in the decision log at the end.

## In one paragraph

The Simulator is a game that turns the trader's way of trading into a system that can be trusted with real money. The
trader plays real past days blind. The system learns his mindset: how he reads the higher timeframes, the windows, the
liquidity, the levels he draws and his fib. He learns the system's eye in return: it draws, reads and later proposes
trades, and he corrects it. Every unit is learned together, examined on unseen days and repeated until it is mastered and
confirmed. Confirmed lessons become facts, never edited, only replaced by a newer version with its reason. When the system
predicts his decisions on days neither of them has seen, the hunch has become a script. That script is proven on a sealed
year and on markets it never saw, played through Kraken's account rules, then runs live. From there the game goes on as a
career: funded accounts, payouts, live days that feed the Simulator again, old lessons kept sharp.

## What it is for, and what it is not

- **For:** honest, labelled decisions of the trader (takes, skips and cancels, with his reasons written before the
  result), turned into confirmed concepts, then readable rules, then a proven system: the cycle.
- **For one trader,** on his own laptop. Everything runs locally and his data stays there.
- **Measured in R.** Kraken's three limits (+10 percent passes, -6 percent static floor, 3 percent daily loss) are the
  only account rules. Berlin time.
- **Not for:** finding an edge by searching the data, any rule the trader did not confirm, fees, leverage or order
  placement.

## Why the earlier attempts failed, and what this design changes

| Before | Why it failed | Now |
|---|---|---|
| The trader told his method, code searched the history | A search over the data finds what looks good by chance. Nothing held. | No rule starts from the data. Every rule starts from a concept learned from his decisions and confirmed by him. |
| Reviewed trades as the teacher | Hand picked, mostly winners, chosen with the result in view: skill and hindsight could not be told apart | Blind days he never saw, reasons written before the result, skips recorded as well as takes |
| Rules judged by win rate | A win rate alone says nothing about passing an account | Expectancy in R, the pace of trades, accounts played by Kraken's rules |

The method rests on judgmental bootstrapping: a model of an expert learned from his recorded decisions decides as well as
he does, or better, because it is consistent. It needs his decisions as its data, not his description of them.

## The game

### A game

A game is configured once, then played until it produces a system. One game builds one system (for example "Day trading
v1"). A later game can build another (scalping, swing), and can start from an earlier game's settings.

**Configured before Start, then locked** (a change means a new game, because it would change what the data means):

| Part | What is set |
|---|---|
| Goal | The system's name and its style |
| Markets | The learning set, the test set kept untouched, each market's data check (it must pass to be picked) |
| Days | The readable day rule, the sealed period, the date from which he watched these markets live, whether weekends are dealt |
| Windows | The checkpoints and the context windows |
| Chart | The timeframes, each indicator and its parts on or off with their settings, the drawing tools allowed |
| Blindness | Coin hidden, date hidden, prices as percent, how often a day comes back as a repeat, days watched live kept out of the edge measure |
| Account | Kraken's plan (size, target, floor, daily loss) and the risk a trade |
| Orders | A trade entered at the moment it is placed, one position at a time, locked once placed |
| Claude | The questions before the reveal, the depth of the lesson talk, what it may propose at each level |
| Mastery | Facts at 100 percent, judgement at the trader's own consistency, 20 days of evidence to confirm a lesson, 30 trades before a setup is judged, the confidence scale |
| Graduation | The trader's five measures, the system's three stages, the pace an account must pass at |

**Free at any time** (they change nothing in the data): replay speed between windows, the chart's look, sounds, the rail.

### The first game's settings

- **Learning markets:** BTC, ETH, SOL, XRP, LTC, DOGE, ADA, XLM, SUI, LINK, each checked against Kraken's own candles.
  15,171 readable weekdays before the sealed year (measured 2026-11-20), 11,428 of them in the last 5 years, about 75,000
  trading windows.
- **Test markets, untouched until a setup exists:** HYPE (listed in 2026, its history lies in the sealed year), the other
  56 coins, and the 7 futures (gold, silver, copper, oil, Brent, natural gas, the Nasdaq 100) once a setup needs them,
  knowing their history holds months, not years. The S&P 500 is on the prop desk but not in the platform yet.
- **Days of the week:** Monday to Friday in the first game. Every market trades on weekends on the prop desk, so whether
  weekends are dealt is a setting of each game, locked like the others.
- **Sealed:** the newest 12 months of every market, opened once per system version. It moves forward with each new
  version, so no version is judged on a period an earlier one already used.
- **Pace:** an account counts as passed at the pace he asks for, 2 to 3 weeks (his criterion of 2026-11-16): a system that
  passes more often than it fails, but slower, does not graduate.
- **Checkpoints (Berlin):** London 08:00 to 11:00, After London 11:00 to 15:30, NY AM 15:30 to 17:00, NY midday 17:00 to
  19:30, NY PM 19:30 to 22:00. Asia is context only (the range London works with).

### The days: what is dealt, what is seen, what each test uses

Decided 2026-11-20, after measuring how full each year of each market is.

**A readable day.** A day is dealt, backtested or used in a proof only when at least 80 percent of its 5 minute candles
exist. Before 2017 the charts are nearly empty (BTC 2014: 7 percent), so the rule itself sets where the history starts:
about 2017 for BTC, ETH and XRP, 2020 for LTC, 2021 for the others, 2025 for SUI.

**All readable years, not the last 5 only.** The older readable days (3,743 weekdays, mostly 2017 to 2020) hold markets the
last 5 years lack: the 2017 boom, the 2018 crash, the 2020 crash. A longer test is harder to fool, because every rule
version tried raises the chance the best one is luck (Bailey and Lopez de Prado). The last 5 years still decide on their own
(below), so a rule that has faded cannot hide behind its old years.

**Seen.** What the rules have seen is not a range of years but the days he looked at. A date is seen, on every market at
once (BTC and ETH tell the same story on the same date), when:

- it was dealt to him, as a blind day, a practice day or a repeat
- any part of it was on his screen on a timeframe of 1H or lower, while he read a dealt day's history
- a position he held ran into it
- he watched it live: every date from the "watched live" date of the game's settings is never dealt blind (only as
  practice), because he may remember it

A date he says he recognises ("I know this day", a button on every dealt day) still teaches, and leaves the edge measure.
A seen date is never dealt blind again, except as a planned repeat that measures his consistency.

**What each part uses.**

| Part | Days |
|---|---|
| The game | Readable days before the sealed year, not seen, the learning markets |
| The backtest | Every readable day before the sealed year that is not seen, every year, shown year by year. Two bars, both written before the run, both must pass: all years together, and the last 5 years alone. A random entry in the same windows beside each. |
| The proof | The sealed newest 12 months, opened once per version, then the untouched markets on all their readable days |
| Going live | Real time |

**Known limits, written down.** The learning coins are today's survivors, so their early years can look kinder than they
were: the year by year view shows an edge that lived in one coin's boom. The untouched markets move with BTC on the same
dates, so they test other instruments, not other times: the sealed year tests other times. The prop desk's price feed
differs from Kraken spot by about 0.06 percent: the proof replays the sealed year's trades on Hyperliquid's hourly candles
where they exist (its public history holds the last 5,000 hours) and counts how often a stop or a target would fall the
other way. The exact check is at Going live.

### A day

A day runs from 07:00 to 23:59 Berlin, on a random unseen day of one market, the coin, the date and the price level hidden
(prices as percent from the day's open). The system knows all three. All the history before the day is visible on every
timeframe.

1. **07:00, the preparation.** The clock stops for the top down analysis: weekly down to 1H, his levels and his fib drawn,
   where price is (premium or discount, near what liquidity). Claude asks about the story from the weekly down, the side he
   leans to and why, and the levels that matter today. His answers are frozen as the day's plan.
2. **08:00 to 22:00, the windows.** The quiet minutes run fast and the day stops at each checkpoint's open: has the story
   changed, what is he waiting for. He can stop the replay at any moment and step it candle by candle.
3. **A trade** is entered by him at the moment he places it, at the current price, with its stop and its target. It is
   locked once placed and a loss stands. **One position at a time,** a new trade only after the previous one has closed.
   He takes every trade he would really take that day.
4. **23:59, the day's review:** the plan against what happened, his trades and his skips, the lessons proposed for his
   confirmation.

His timeframe path (each switch, in order) and the session levels each window took are recorded as facts. Waiting
orders are not part of the game: forming trades belong to the system later.

### A position

Each position has its own conversation, from its placement to its lesson.

- **At the placement,** Claude asks two or three of: why a buy or a sell, what he noticed first, which timeframe gave the
  context and which the entry, what confirmed it, why this entry, why the stop there (where the story is wrong), why that
  target (what draws price), what would have made him skip, how sure he is. At a skip: what was missing, what would have
  made it a trade.
- **After its result,** the lesson talk (below).
- **A position open at 23:59** keeps playing, fast, until its stop or its target. No new trade in those extra hours. The
  day's review waits for it. The next day of that market becomes seen and is never dealt later as a blind day.
- **Edge cases:** a stop and a target touched in the same minute count as the stop. A data gap while a position is open
  plays on the candles that exist and marks the trade "played over a gap", kept out of the edge measure. The 3 percent
  daily loss stops new trades for that day, and an open position across midnight is counted as Kraken counts it (Kraken's
  own rules for its day and for an open position at the limit are checked before building). A reload or a crash resumes
  exactly where he was, the position and its conversation intact, nothing doubled.

### Five kinds of round

| Kind | The trader | It produces | It counts for |
|---|---|---|---|
| Blind | plays an unseen day | honest decisions | measuring his edge |
| Proposal | corrects what the system drew, read or traded | corrections that teach the script | the system's learning |
| Practice | picks a day or a trade to train on | lessons, reassurance | learning only, never the edge |
| Exam | answers on unseen days, scored | pass or repeat | mastery |
| Repeat | meets the same day again, unannounced | his consistency | the judgement bar |

Proposal rounds teach the system and blind rounds measure the trader. A proposal shown first anchors him, so his edge is
measured on blind rounds only.

### The reasons, and the talk with Claude

1. **At the decision:** he ticks the tools he used and writes his why in his own words, with his confidence.
2. **Before the reveal:** Claude asks two or three questions about cues, expectations, options and analogues (Klein's
   Critical Decision Method), for example "what would have made you skip this?". Claude never suggests a reason before he
   has written his. Claude may rephrase his words. A rephrasing becomes a label only when he confirms it, and his own words
   are always kept beside it. This record is frozen.
3. **After the reveal:** the lesson talk. Every part of the trade is discussed as reasoning (why this level was the entry,
   what made the stop the point where the story is wrong, what drew the target), never as numbers to mine. When Claude
   thinks he read something wrong, it says so with the chart's facts and with sources. The talk is stored as the lesson,
   apart from the decision record, so it can never rewrite what he thought at the time.

### Every trade graded twice

| | Good result | Bad result |
|---|---|---|
| He followed his confirmed concepts | Earned | Bad luck: a good trade |
| He did not | Lucky: a warning | Deserved |

The process and the result are graded apart (Annie Duke's warning against judging a decision by its outcome).

### Learning: lesson, exam, repeat

Every unit (a tool, a read, a concept) runs the same loop, in the spirit of Duolingo:

1. **Lesson:** examples together. He shows and explains, the system proposes and is corrected.
2. **Exam:** unseen days. The system answers alone first and he checks, or he answers blind and the result is counted.
3. **Repeat:** what is not mastered comes back, mixed with other units (mixed practice transfers better than drilling one
   thing), until it passes. Old units come back from time to time so they stay sharp.

**The bars:** facts at 100 percent on unseen days, a miss means repeat. Judgement: the system matches his decisions about
as often as he matches himself on repeated days.

### Concepts start from nothing

The game starts knowing facts only: what each tool draws, measured on the chart. Concepts do not exist yet. Words the
trader uses are only sayings until the game shows them. A concept grows like this:

| Stage | Means | Moves on when |
|---|---|---|
| Seen | a pattern in his decisions or his words | it shows up again across days |
| Named | he names it, it is written down with its examples | he and Claude write down what it is, as he sees it |
| Learning | it has lessons and exams | it passes its exams |
| Confirmed | a fact: his word and 20 or more days of evidence | the system can read it by itself |
| Coded | the system detects it on unseen days and matches him | it is part of a setup that is proven |
| Proven | part of a setup that held on the sealed year and the untouched markets | it goes live |
| Live, then retired | watched in real trading, retired when it stops holding, never twisted | retired is final |

A lesson is written once and never changed. A better understanding is a new version with its reason and the days that
showed it. The old version stays, marked as replaced.

### The levels

A campaign of nine levels, then a career that does not end (decided 2026-11-20: the rules and the backtest became levels of
their own). Every level has an exit test. When a level does not pass, the game says why (the concept, the market or the
window) and never just keeps trying.

| Level | What happens | Exit test |
|---|---|---|
| 1. The tools | The system learns each tool as a fact. He checks it sees each one right. | Its reading of the tools matches his on unseen days |
| 2. Reading | At each checkpoint he gives a read. No trades. | It predicts his read before he gives it, often enough |
| 3. Deciding | Blind days: take, skip, locked positions | Enough days played, his results counted in R |
| 4. Concepts | Lessons become confirmed concepts | Each concept held across its days |
| 5. The rules | Confirmed concepts become families and setups, worded and confirmed by him | Every blind trade he took belongs to one setup, no two setups claim the same trades, each setup's rule finds his own trades again |
| 6. The co-pilot | Before he decides, the system predicts his take or skip and his levels | It matches him on days neither has seen: the hunch is a script |
| 7. The backtest | The setups run on every readable day not seen, every year | Both bars pass (all years, the last 5 years), above the random entry, 30 trades or more a setup |
| 8. The proof | The sealed year, then the untouched markets, played through Kraken's account rules | The accounts pass more than fail, at his pace |
| 9. Going live | Live detection alerts, he takes or skips for real, each live day is also a round | The live record matches the backtest |
| Career | Funded accounts, several at once, payout goals, seasons, old concepts kept sharp, live days feeding new lessons | Never ends: it guards against drift |

### Who graduates

- **A concept,** through its stages above.
- **The trader,** when five measures hold on days he has never seen: reading (his reads hold), consistency (the same day
  twice, the same decision), discipline (he follows what he wrote), calibration ("sure" is right more often than
  "unsure"), results (his blind days in R, played through the Simulator's own Kraken accounts, pass more than fail, at his
  pace).
- **The system,** in three stages: co-pilot (level 6, it matches him), proven (level 8, only after the proof, never on the
  backtest alone), live ready (level 9, its live record matches its backtest). Only then does a setup leave the Simulator.

### Versions, and why the game never ends

A system that graduates gets an id and is frozen: its concepts and their versions, its setups. Improving it never touches
the running system. A new version starts when the drift switch stops a live setup, when a career game finds a better rule,
or when a new concept is confirmed. It is learned from new games, passes the same path from the rules to going live, with
the sealed year moved to the newest 12 months, and replaces the old version only when it beats it. Never twisted, always
replaced with proof.

## The cycle: families and setups

A **family** is one situation: a window and the event in it. Its **setups** are the variants (another entry tool, other
conditions). A setup is built from confirmed concepts. Its page shows three checks:

- **Coverage:** every blind trade he took belongs to exactly one setup. Trades that fit none go to an "unmapped" list,
  never a vague catch all. Those are the families still missing.
- **No double counting:** two setups that claim the same trades are variants of one family, or are split.
- **Enough trades:** a setup is judged only with 30 or more trades. Below that its numbers are preliminary.

### The rules, the mirror and the filter

| Part | Learns from | Its job | It trades |
|---|---|---|---|
| The rules (the system) | his decisions, worded and confirmed by him | decides the trade: setup, direction, levels | yes, once proven |
| The mirror (a learned model) | his decisions | predicts what he would do. A day where it disagrees with the rules comes to him as a lesson. | never |
| The filter (meta-labeling) | the rules' trades and their results | rates each trade of the rules, may suggest another level as a question to him | only if it beats taking every trade of the rules on the sealed year, and only to skip a trade, never to make one or turn it |

The rules stay readable and every rule can be traced to the days that taught it (Rudin: for high stakes decisions use
models that can be read). A learned model is used to discover, and must earn any role in trading with proof.

### The guard rails

1. No rule starts from the data. Every rule starts from a confirmed concept.
2. Every try is counted, every rule variant and filter version. The more versions, the stronger the proof one must show.
3. The bar a setup must reach is written before its test and never changed after its numbers are seen.
4. A random entry in the same windows and situations stands beside every number.
5. The sealed year is opened once per system version and moves forward with each version. A failure is recorded with its
   numbers. The next attempt is a new version learned from new games, never a tweak.
6. The filter must beat taking every trade of the rules on the sealed year, or it is switched off.
7. Every level has an exit test and a diagnosis.
8. A live setup that drifts from its proven record by more than chance explains stops and goes back to the Simulator.

## The platform around it

- **The home is the Simulator:** the games at the top (and New game), the path of levels in the spirit of Duolingo's
  path (finished units gold, the current one highlighted, locked levels visible with what unlocks them, practice stops on
  the path, the exam that confirms a unit), a practice corner for days and trades he picks, his five measures and the
  system's stage at the side.
- **The start screen:** Continue (back into the day he left), New day, his progress, review a played day (a confirmed
  lesson edited becomes a new version, the old one kept), start over (the old game archived, never deleted).
- **Before any system graduates, the visible pages are** the Simulator, the Chart (a free tool, no trading), Settings and
  Help. Reviews is removed: the Simulator replaces it and reuses its parts (the chart with replay, the position tool, the
  talk with Claude).
- **A graduated system's pages live under its id:** `/systems/<id>/live`, `/backtest`, `/forward`, `/accounts`,
  `/statistics`, `/improve`, and its families and setups. A system is frozen when it graduates: its concepts and their
  versions, its lessons, its setups. Improving it makes a new version with a new id.
- **The top bar:** the logo (home), where he is (the game and its level, or the system and its version, with a
  switcher), the killzone badge, the price feed, notifications, keyboard shortcuts. "Pause the system" only on a system's
  pages. Price alerts with the Chart.
- **The footer:** prices from Kraken, how current the history is, his data stays on this computer, the version, How it
  works.
- **Settings:** his data (export, delete, start fresh), the comfort settings, the connection to Claude, the history
  keeper's status, managing games and systems (archive, never delete). The account rules belong to each game.
- **Help:** how the platform works (the path and levels, the five kinds of round, the four grading boxes, graduation, the
  cycle) and a reference page for each tool, written from what the platform draws. No concepts in Help: confirmed concepts
  live in their game and system.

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
  trade's fill at a level can. Whether it changes results is measured in the proof (level 8) and at going live (level 9).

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
  screens are views of it (the event sourcing pattern).
- **Each event carries its schema version,** so data written today reads correctly after the code changes.
- **The API is organised by resources and versioned:** `/api/v1/games/{id}`, `.../days`, `.../decisions`, `.../lessons`,
  `/api/v1/systems/{id}/setups`.
- **Every write carries an idempotency key,** so a double click or a retry never records a decision twice.
- **The server validates everything,** and the page shows only what the server has stored.
- **Page addresses carry their ids** (`/simulator/<game>/level/3`), so every screen can be linked and reloaded.
- **The work happens in the `simulator` folder** beside the main folder, on its own branch, and joins the main folder
  when each part is done and tested.

### The stress tests and edge cases it must survive

Blindness leaks (the coin or the date guessable from the price, the volume or the time axis), the first and last candle
of a day, clock change days, days with data gaps, a repeat that lands right after its original, a position open past
23:59 and the next day marked seen, a stop and a target inside one candle, the daily loss reached with a position open,
double clicks and retries, a crash or reload mid day (it resumes exactly where he was, nothing lost or doubled), a locked
setting changed by any route, a lesson replaced while a level is examined, a game started on an older platform version,
hundreds of days played with the memory flat and the replay fast.
The method is in the `until-done` skill's `references/stress-and-edge-cases.md`.

### The build order

Level by level, each one playable and stress tested before the next.

1. **The foundation:** the event log, a game's setup and lock, the start screen and the path. The market data part is done
   (2026-11-19, see The market data).
2. **Level 1, the tools.** He plays it, what is wrong is fixed.
3. **Each next level,** the same way, the levels beyond still visible but locked.

## Assumptions

- Everything runs locally and his data stays on the laptop.
- Claude is called at his decisions and in the lesson talk, not on every candle step.
- Several accounts at once comes in career mode, after checking Kraken's rule on copying trades between accounts.
- The workspace skill `studying-trade-ideas` is not used until the game has produced an edge and a way of trading. The
  game will be how it is rewritten.

## Decision log

| # | Decided | Considered instead | Why |
|---|---|---|---|
| 1 | Phase one is the game and the school together | Measuring the edge first, teaching concepts first | His edge is in how he combines tools in context, so learning concepts cannot be apart from watching him decide |
| 2 | A round is a whole day, fast between windows, with a read at each window's open | One window, a random moment | The story builds across windows, the waiting is recorded, one day holds several decisions |
| 3 | Random unseen days, coin, date and price level hidden, positions locked, losses stand | Days he picks | Only blind days tell skill from hindsight |
| 4 | A trade is entered at the moment he places it. Waiting orders are not part of the game, forming trades belong to the system later. | Limit orders with cancel, limit orders moved freely | In the game he trades himself, the system's forming trades come later |
| 5 | The learning markets are the 4 majors and LTC, DOGE, ADA, XLM, SUI, LINK, each checked against Kraken first. The last 12 months are sealed. | The 4 majors only, all 73 | Every minute or nearly every minute traded on established coins, the sealed time keeps an honest test |
| 6 | Reasons: ticks and his own words, Claude's questions before the reveal (frozen), the lesson talk after | Words only, a talk only | Reasons given after the result get rewritten. An AI that speaks first anchors him. |
| 7 | A lesson becomes a fact by his word and 20 or more days of evidence, written once, new versions only | His word alone, evidence alone | Facts must be proven and the history of how they were learned must stay true |
| 8 | Seven levels with exit tests, then a career (nine since decision 41) | An open world, a game that ends | Every level proves something, nothing loops, the learning goes on |
| 9 | Every unit runs lesson, exam, repeat until mastered. The system proposes from level 1, only what the level teaches. | Proposals of trades from the start, only at level 5 | Corrections cost him less than labelling, proposals grow with the system's knowledge |
| 10 | The checkpoints are his five windows, Asia is context | All sessions as checkpoints | The windows he trades |
| 11 | Two exam bars: facts at 100 percent, judgement at his own consistency | Fixed numbers, 100 percent everywhere | A judgement bar of 100 percent would loop forever |
| 12 | His timeframe path and the session levels each window took are recorded | Not recorded | Top down reading and one window acting on another are facts of his trading |
| 13 | Every part of a trade is discussed as reasoning, numbers are the system's job | Discussing prices | The game learns his mindset, not data to mine |
| 14 | The Simulator replaces Reviews, its parts reused | Keep both, a mode inside Reviews | One learning place, honest data only |
| 15 | The page is called Simulator | Academy, Dojo | The cockpit theme: practise on the simulator, pass checkrides, then fly |
| 16 | LINK replaces HYPE in learning, HYPE joins the test markets | Shorter seal | HYPE's history lies in the sealed year |
| 17 | The game starts with facts only, no concepts | Starting from his named concepts | Concepts are found and proven in the game, never assumed |
| 18 | `studying-trade-ideas` is excluded until there is an edge | Rewrite it now | The game will be how it is rewritten |
| 19 | The trader graduates when five measures hold on unseen days | Results only, his own call | Reliability needs reading, consistency, discipline, calibration and results |
| 20 | A game's configuration is set completely before Start and locked, comfort settings stay free | Some settings changeable | A change halfway would make the data incomparable |
| 21 | The home is the Simulator: games, the path, locked levels visible | The pages as today | The platform is learned before it is traded |
| 22 | The cycle's pages belong to a graduated system, under `/systems/<id>/` | Visible from the start | They are the fruit of the game |
| 23 | Before graduation the visible pages are the Simulator, the Chart, Settings and Help | Simulator only, everything greyed | The chart is a free tool of facts |
| 24 | The switcher of where he is stays in the top bar | Only in the Simulator, in the rail | He never has to remember which game or system he is in |
| 25 | Built level by level, each playable and tested before the next | All at once, a rough version of all | Each part is proven by him before the next is built on it |
| 26 | The rules trade, the mirror teaches, the filter must earn its place, with the guard rails | Rules only, the filter free | Readable rules are traceable, a learned model discovers, nothing searches on its own |
| 27 | The design lives in the repo as `docs/simulator.md` | A page only | Every build step is checked against it |
| 28 | Every market's data checked before the game: all 73 against Kraken's own candles, the catch up after a long break tested, a backup | Fix later, the learning markets only | The game must show what Kraken showed traders that day |
| 29 | A day runs 07:00 to 23:59 Berlin, a preparation at 07:00, the windows, a review at 23:59 | From 08:00 | The top down analysis comes before London |
| 30 | One position at a time, a new trade only after the previous one closed | Several open | How he trades |
| 31 | Each position has its own conversation. A position open at 23:59 plays on to its end, no new trade, the next day becomes seen. | One talk a day, closing at 23:59 | A trade's story is its own and it ends at its stop or target |
| 32 | No mood questions, no news hints, no early end of a day, no separate rule on Claude's length | Each of them | Only what serves systematic trading |
| 33 | Kraken spot and Kraken Futures stay the one source of candles | Record a Hyperliquid mid feed from now, buy deeper history | Complete, free, no account, catches up after any break. A recorder cannot fill more than about 3.5 days after the laptop was closed. |
| 34 | The 0.06 percent between Kraken spot and the prop desk is a written fact, measured in the proof and at going live (decision 44) | Treat it as a defect now | Concepts are shapes and rarely change with it, a fill at a level can |
| 35 | The 7 futures are test markets once a setup needs them, the S&P 500 waits until the platform carries it | Learn on them, leave them out | Their history holds months and they trade thinly on Kraken Futures |
| 36 | The first game deals Monday to Friday, weekends are a locked setting of each game | Every day | Every prop market trades 24/7, the windows he trades are weekday sessions |
| 37 | The history has a checked backup, the 2 newest kept, an outside drive advised | No backup | Seven years of minutes must not depend on one laptop |
| 38 | A day is used only when 80 percent of its 5 minute candles exist | Every day, a start year per market | A day of a few dashes cannot be read. The rule sets the start by itself. |
| 39 | The game and the backtest use all readable years. The backtest has two bars: all years, and the last 5 years alone. | The last 5 years only, all years pooled | Longer is harder to fool, the older years hold markets the last 5 lack, the 5 year bar catches an edge that faded |
| 40 | Seen is a date on every market, and covers dealt days, days viewed on 1H or lower, days a position ran into, days watched live. A recognised day leaves the edge measure. | Seen as a market and a day, as a range of years | Markets move together on a date, and what he saw is what the rules have seen |
| 41 | The path has nine levels and the career: the rules and the backtest became levels, Forward is called Going live | Seven levels | The setups and the in sample test were steps with no exit test. Forward clashed with the Forward page. |
| 42 | The sealed year moves forward with each version | One fixed sealed year | A sealed year used by several versions is no longer unseen |
| 43 | An account passes at his pace, 2 to 3 weeks, in the results measure and the proof | Passing more than failing only | A system that passes too slowly does not reach his goal |
| 44 | The proof counts how often the prop desk's prices would turn a stop or a target, on Hyperliquid's hourly candles where they exist | Only at going live | The 0.06 percent is measured before money is at stake |
| 45 | A new version starts on drift, a better rule from career games, or a new concept, and replaces the old one only with proof | Improving the running system | The running system is what was proven |
| 46 | Kraken's own rules (when the prop day starts, an open position at the 3 percent daily loss, copying trades between accounts) are checked on Kraken's pages before level 3 | Assume them | The account levels play by them |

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
