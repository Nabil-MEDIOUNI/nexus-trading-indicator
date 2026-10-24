# The autopsy program: the rules, written before the first run (D145, 2026-10-18)

Nothing in this file is edited after a result is read. A change of rule is a new section with its date and its reason, and the
run that follows it says which rules it used.

## The criteria (the trader's, in their order)

1. At least 60 percent of the trades won at the first target. Below 60 percent a setup is not accepted, whatever its R.
2. A high number of trades, measured against the 65,700 killzone windows of the last 4 years (3 killzones, 15 coins, 365 days,
   4 years). The search reports the full curve: how many trades there are at 60, 65 and 70 percent.
3. The last 4 years only: 2022-10-17 00:00 UTC to 2026-10-17 00:00 UTC. Older candles are not read, not for building and not
   for judging.
4. Each of the 4 years on its own at 60 percent. Year 1 is 2022-10-17 to 2023-10-17, year 2 to 2024-10-16, year 3 to
   2025-10-16, year 4 to 2026-10-16 (365.25 days each).
5. Mixed conditions, both sides, every window, inside and outside the killzones, from the killzone behaviour, the structure on
   every timeframe, the EMA, the RSI, volume, FVG, order blocks, S/R channels, Liquidity Swings and the levels.
6. Beats random.
7. Tradable by the trading rules: the stop on a real level, the first target 1.5R or more, closed within 36 hours, one trade
   per coin at a time, no fill in a window's first 30 or last 10 minutes, a stop beyond 3 percent is no trade.
8. A plain chain the trader can see on the chart, named like the trader's own setups.
9. Replays the same in the app and is detected live by the same code.
10. Cheap to rerun: one process, under a day.

R is R. Nothing here speaks of costs.

## The data

- The master dataset (`research/edge/00_master_dataset/`, 127 features per candle on 5m, 15m, 1H, 4H, Daily and Weekly,
  every value known at the candle's close). Read for the 4 years only.
- The second round's label rows (`%LOCALAPPDATA%/nexus-cockpit/research/session-edge2/v2/rows-<coin>.jsonl`): every window of
  every day with the reference session's high and low, the first side taken, what the window did, and for each kind
  (reversal, continuation) the 35 features per confirmation and the trade's result per key. Read for the 4 years only.
- The 1m candles of the Kraken history as the fill and exit reference, through `research/edge/lib/edge-lib.js` (`play`).
- The Found list as it stands on 2026-10-18 (`cockpit/data/lab/findings.json`): the 13 setups' trades and the trader's own.

## Stage 1, the autopsy of the losers

Every Found trade of the 4 years is joined with the master dataset's row of its confirmation candle (its own timeframe), with
the RSI, the relative volume and the ATR of the 15m, 1H and 4H at that moment, with the path to its target (every standing
level in the trade's direction nearer than the target, in R: the previous day's, 4H's and week's highs and lows, the session
highs and lows, the FVG and order block edges of 5m, 1H and 4H, the S/R channel edges of 15m, 1H and 4H, the Liquidity Swings
levels of 15m and 1H, the equal highs and lows), with the nearest level against the trade behind the stop, and, for the second
round's trades, with the 35 features of their confirmation. Winners against losers, per setup and for all together, per
feature: a number is cut at its terciles on the setup's own trades, a code at each value. A bucket is a candidate condition
when the setup with it passes the judge below. The trader's own London setup is read first.

## Stage 2, the wide base

- Base L, the level takes: every row of the second round's label files in the 4 years, both kinds and both sides, each
  confirmation key (5m and 15m, entry at the close, the stop past the sweep, the zone or the 15m swing, the target 1.5R and 2R
  and the next level when it pays 1.5R), joined with the master dataset's row at the confirmation. A row is one candidate
  trade with its result.
- Base C, the candles: every 5m candle of the 4 years with an internal event (a change of character or a break of structure,
  either side) in any window, entered at its close on the event's side, the stop past the swing leg's start and, as a second
  version, past the extreme of the last 6 candles, the targets 1.5R and 2R, played by the trading rules (`runner.run`
  with `collect`). Both versions are candidates, named by their stop.
- One node process at a time, at most 2.5 GB.

## Stage 3, the rule grower and the judge

The rule grower is a greedy beam search over conditions on one base: a condition is a numeric feature against a cut at one of
its deciles (above or below) or a code equal to a value; a rule is a base (window or any, side or both, kind, key) and at most
three conditions; the beam keeps the 60 best rules at each depth by the number of trades among those at 60 percent, and a rule
is scored on the 4 years as one. A rule is judged by:

- **A1** at least 120 trades in the 4 years (30 a year) and at least 60 percent won at its first target.
- **A2** each of the 4 years on its own at 60 percent, with at least 15 trades in each year.
- **A3** each coin group (A: BTC ETH SOL XRP DOGE LTC ADA ALGO; B: the rest) at 55 percent or more.
- **A4** the random baseline of the same entries (the same coin, window and side, a random candle, the same stop and target
  distances, `edge-lib.baseline`) at least 10 points of win rate under the rule.
- **A5** at most three conditions on the base, each one a sentence the trader can check on the chart.

Rules that share more than 70 percent of their trades with a better one (more trades at the same bar) fold into it. The curve
is reported at 60, 65 and 70 percent: the rules that pass A1 to A5 at each bar and their trades together, one trade per coin
at a time. **The measure of chance:** the same search runs once more on the same base with the outcomes shuffled inside each
window, side and year; the number of rules that pass then is reported beside the real number. No rule is accepted or
rejected by that number, it is the reader's measure of how much of the real list chance alone would give.

### Made exact on 2026-10-18 before the first stage 3 run (no stage 3 result read yet)

- The beam: at each depth every candidate (a beam rule plus one condition on a feature the rule does not use yet, cutting at
  least 5 trades) is scored; the ones that pass A1 to A3 rank first, by their trades, then the rest by win rate among those
  with at least 120 trades; the 60 best go on. Every passer at any depth is kept.
- Features are read on the trade's side: "ahead" is above the price for a buy and below it for a sell, a state is "with the
  trade" or "against the trade", the RSI is read as its distance from 50 toward the trade. The side itself is a condition, so
  a rule can be one sided or both.
- Base L: a trade whose target is the next level counts only when that level pays at least 1.5R (criterion 7); the rows with
  a shorter level target are no trade.
- The shuffle: the outcomes of a row move together to another row of the same window, side and year.
- Base C's rows are the trades the trading rules would take: one trade per coin at a time per stop version and target, no
  fill in a window's first 30 or last 10 minutes, a stop over 3 percent left out. The events inside an open trade are not
  candidates.

### Changed on 2026-10-18 after the first stage 3 run was counted (D147, the trader's decision)

The first run of stage 3 was read only as counts (base C 70 rules and 7,350 trades at 60 percent, base L 1,687 rules and
64,119 trades, 18 rules at 65 percent); no rule was read. The trader then decided that one trade per coin at a time is a rule
per setup, not a gate across setups, and a label in detection. From this change on:

- Base C holds every internal event that the window edges and the 3 percent cap allow; it no longer skips the events inside
  an open trade. Each outcome carries its exit time.
- A rule is judged on its own trades taken one at a time per coin: the rule's trades are read in time order per coin, and a
  trade that starts before the rule's previous trade on that coin ended is not counted. The same candle is never counted twice
  in one rule (base L can reach the same confirmation through two reference sessions). A1 to A3 are read on these counted
  trades. The beam still ranks by the raw counts (every event), the passers are verified on the counted ones and only the
  verified pass.
- The setups' table shows both numbers, every detection and the one at a time version.

### A leak found and closed on 2026-10-18, after the first full base L search was read

The first base L search passed 1,407 rules (56,044 trades at 60 percent), the largest with 5,592 trades at 62 percent in
each of the 4 years, on two conditions: "the confirmation is a change of character: no" and the confirmation within 95
minutes. That feature was read from `c5int`, the first 5m event against the take anywhere in the window. For a continuation
trade that event can come after the entry, or never, and "never" is the trade running on, a result read as a condition. The
feature is now the trade's own confirmation's flag (`k.f[conf].choch`, read at the confirmation), base L is rebuilt, and the
search and its shuffle run again. Nothing of the first base L search is kept; its counts stay in this note as the record.
Base C has no such feature (its event is the entry). The detector read the confirmation's own flag from the start.

## Stage 4, the setups and Found

Each accepted rule is one setup, named like the trader's (the window, the level, what happened, the conditions, the entry, the
target), one file with its rules and its numbers per year and per coin group, and its trades of the 4 years in Found under
the source `autopsy`, each replayed on the 1m candles. The setups that do not reach 60 percent leave Found (their research
record stays). The trader's own setups stay in Found and in the detector. The detector runs every accepted setup from one
file of definitions (`04_setups/setups.json`) with the same code as the backtest.

## The second search (D173, written on 2026-10-21 before it runs)

The trader, 2026-10-21: "I think we could get more trades and have this consistent win rate, 60 percent ... there are trades
that I saw ... probably there's more conditions that you didn't consider". The criteria above stay as they are, in their order;
the judge (A1 to A4) and the gate (one trade per take, one per coin at a time, 60 percent in every year as a whole) too. What
the second search adds is candidates, decided before any result of it is read:

- The early take (`|early` pairs): the reference session's own high or low taken in the gap from its end to the window's open,
  one side only, the turn closing inside the window. Judged apart from the takes inside the window (its own segments); a
  rule over every window reads both.
- The limit entry: each take's order at the middle of the turn (between the sweep's extreme and the turn candle's far end),
  placed at the turn's close, filled when a wick reaches it before the window's last 10 minutes, cancelled when the target
  comes first. Both entries are searched for every confirmation, kind, stop and target; a setup says which it uses.
- Everything else as the first search: both confirmations (5m, 15m), both kinds, the three stops, the three targets, at most
  three conditions from every fact of the base, the beam, folding near copies, one trade at a time per coin per rule.

Honest counting: the number of rules tried is written with the result; the same search runs on the outcomes shuffled inside
each window, side and year, and its passing count is said beside the real one; the random baseline (A4) of each accepted
rule as before. The years and the coin groups are judged apart. Nothing in the first search's results chose any of this
(the limit entry and the early take come from the trader's words and the forward test of 2026-10-19 to 2026-10-21, not from a
backtest number).

The aim, the trader's: at least 5,000 trades at 60 percent in every year as a system, and far more if the data holds them.
The gate keeps the most trades at the bar. The forward rule (D168) judges the switch; the trader decides it.

## The third search (D174, written on 2026-10-21 at 22:00 Berlin, before it runs and before any second search result past its search step is read)

The trader, 2026-10-21 night: "I expect at least 20,000 to 30,000 to 40,000 trades ... a win rate of 60% at least ... all the
conditions of the kill zones and beyond the kill zones, what's happening in between, how sweeps could happen before or after or
within the session kill zones, compared to each other ... I think you're missing a lot of other conditions". What the first and
second searches cannot see: a window reads only the sessions of its own trading day, so Asia is never a traded window, and no
window reads yesterday's sessions or yesterday's whole range. The third search adds these takes as candidates, and nothing else:

- New references: yesterday's London, New York AM and New York PM (their own high and low), and yesterday's whole trading day
  (its high and low from its Asia open to its New York PM close).
- New pairs (traded window: reference): Asia: yesterday's New York PM, Asia: yesterday's New York AM, Asia: yesterday,
  London: yesterday's New York PM, London: yesterday's New York AM, London: yesterday, New York AM: yesterday, New York PM:
  yesterday. Each also as an early take (the reference's level taken in the gap before the window), as in the second search.
  Appended after the second search's pairs, so every pair index in use keeps its meaning.
- Everything else as the second search: the same facts, both confirmations, both kinds, both entries, the three stops, the three
  targets, at most three conditions, the beam, folding, one trade at a time per coin per rule, the judge A1 to A4, the shuffled
  control on the new segments, the random baseline, then the gate over the setups that run, the second search's pool and this
  pool together (one trade per take, one per coin at a time, 60 percent in every year as a whole, both coin groups at 55).

The pick, written now: the system with the most trades that meets every criterion is the result. It replaces the setups that run
when it holds more trades than they do at 60 percent or more in every year, and every one of its setups beats its random baseline
by 10 points. The trader asked for that switch to be made without a further question (2026-10-21 night: "if the new research
makes a greater results, then the current system has to be adjusted to it"), on a new branch, the old one kept.

## The fourth search (D175, written on 2026-10-22 at 00:45 Berlin, before it runs; the third search's result is read and used)

The third search and the gate gave 251 setups and 13,070 trades as traded at 60.7 percent (D174); the trader's aim is 20,000 or
more. What no search has read yet: a window against the same session yesterday, and the windows between the killzones against
yesterday. Added as candidates, and nothing else:

- New pairs (traded window: reference): London: yesterday's London, New York AM: yesterday's New York AM, New York AM:
  yesterday's New York PM, New York PM: yesterday's New York PM, New York PM: yesterday's New York AM, after London: yesterday,
  New York midday: yesterday, after New York PM: yesterday. Each also as an early take. Appended after the third search's
  pairs (indices 38 to 53), so every pair index in use keeps its meaning.
- Everything else as the third search: the facts, both confirmations, both kinds, both entries, the stops, the targets, at
  most three conditions, the beam, folding, the judge A1 to A4, the shuffled control, the random baseline; then the gate over
  the setups that run and all three pools together, with the ranks fixed from the pool (regate.py) and half a point over the
  bar (60.5), judged as traded.

The pick, written now: the result replaces the 251 when it holds more trades as traded, every year at 60 percent or more, both
coin groups at 55 or more, every setup 10 points over random. Otherwise the 251 stay.

## The picks (D177, written on 2026-10-22 at 10:30 Berlin, before any pick is tested)

The trader, 2026-10-22: "when I open my laptop, there are trades the system should be confident with, should be really
confident with ... Take that trade. And it should be highlighted while it was even forming". The system keeps detecting,
forward testing and recording everything (nothing of it changes). A pick is a trade of the system that the trader is told to
take. The picks are judged as the trader trades them, written now:

- The universe: the system's trades as traded (05_improve/system_trades.py, one per take, one per coin at a time).
- The trader's limits, applied in time order: the prop day from 00:30 UTC ends at its first loss (the 1R day stop, a loss
  counts from its exit minute), at most 3 trades open on one side, at most 5 a day, one per coin at a time. A trade the limits
  skip takes no place.
- Five variants, no others: V0 every trade (the comparison); V1 the Daily, 4H and 1H swing all with the trade at its
  confirmation (the base's sw_1d, sw_4h, sw_1h, the trader's direction rule); V2 the setup's own four years at 150 trades or
  more with the lower bound of its win rate (Wilson, 90 percent, one sided) at 57 or more; V3 V1 and V2; V4 V1 and no other
  setup's trade on the same take on the other side.
- The choice on the first three years (21 Oct 2022 to 21 Oct 2025): of V1 to V4 with 3 picks a week or more on average, the one
  with the best evaluation pass rate (+10 before -6, 1R a trade, started on every day), then the higher win rate.
- The confirmation on the last year (21 Oct 2025 to 21 Oct 2026), never used in the choice: the chosen variant's win rate at
  least 3 points over V0's in that year, and its pass rate not under V0's. If it fails, there is no pick lane, and the trader is
  told so with the numbers.
- Counted comparisons: 4 variants, one choice. The result is said with every variant's numbers, the losing ones included.

## The scout and the bodyguard (D179, written on 2026-10-24 at 11:10 Berlin, before any run of this section)

### The two parts

1. The scout owns detection, the setting up and entered rows, the forward test, the backtest, the families and the reviews.
   Its scoreboard is per setup: trades, win rate, R, hold time. It ignores the account completely.
2. The bodyguard (the trader's book, `server/trader_book.py`) owns which trade to take now, when to wait, when to stop for the
   day and how careful to be near the floor. Its scoreboard is per account: pass rate, days to pass, worst drawdown, the
   closest distance to the floor, days stopped.
3. Information flows one way. The bodyguard only reads files the scout produces (`04_setups/*.json`, the findings store) and
   never writes to them. A server test proves that running the bodyguard leaves every scout file byte for byte unchanged.
   No account rule filters, removes or reweights what the scout records. Every detection is forward tested.

### The account guard

1. The account in percent of its starting balance, the same on any size: pass at +10, the floor at -6 (static, it never
   moves), the hard day limit 3 percent of the day's starting balance, the trader's own day stop 1 percent of the day's
   starting balance (nothing new is suggested after it; the day's loss is the closed balance under the balance the day
   started with), 1 percent risk a trade (of the starting balance, as every percent here: a win of 1.5R adds 1.5 points),
   no time limit, no consistency rule. When the account passes or touches the floor, a new one starts at that minute.
2. The day starts and resets at midnight Berlin time (the system counted the day from 00:30 UTC until now: fixed with this
   section).
3. Safety first: never touching the floor matters more than passing fast. Days to pass is a bonus, never a reason for risk.
4. One trade at a time (D178). The trade holds the slot from its order minute to its exit minute.
5. The brake, three versions fixed now. Room = balance minus the floor, in percent of the start.
   - none: no brake.
   - gentle: room under 3: only candidates in the top value band (value at or over the 67th percentile of the setups'
     values, weighted by trades, measured on the training years).
   - strict: room under 3: only the top tenth of values (the 90th percentile) and at most one new trade a Berlin day;
     room under 4.5: the top value band.
   The levels 3 and 4.5 are part of the study and do not change after it runs.

### The best trade

1. The moment. The four years of the base (21 Oct 2022 to 21 Oct 2026, years 1 to 4 of 365.25 days) are replayed one trade
   at a time with the account guard. The trades are the system's trades as traded (`04_setups/found-system.json`, mapped to
   their setup by the key in the id). Hands are free when no trade is open, the day is not stopped and the evaluation is not
   over. At each 5 minute candle where a trade enters while hands are free, the candidates are:
   - every system trade entering on that candle;
   - every family setting up on that candle: a take of the family's level (its pair, its side, the take rows of
     `session-edge2/v5`, every take including the ones that never turned) whose own turn has not closed yet. A family's setting
     up ends at its trade's order minute if the system traded that take, else at the latest of its variants' turns (`k.rev.T`
     or `k.cont.T` on the 5m or 15m its variants wait on), else at the window's end.
2. The value of a candidate: chance it enters times the expected R at its target, divided by the hours it usually holds the
   slot. The win rate is pulled toward the average: (wins + 30 times the average) over (trades + 30), the average being every
   system trade's win rate in the training years. Expected R = pulled win rate times the mean R of its winners, minus the pulled
   loss rate times the mean R lost (1 when it has none). Hours = the median hours from order to exit, at least 0.25. A trade
   entering now has chance 1 and its setup's numbers. A family setting up has the family's chance (its takes that became a
   system trade over all its takes) and the family's pooled numbers. Every number is measured only on the years before the
   year being tested (year 2 from year 1, year 3 from years 1 and 2, year 4 from years 1 to 3). A setup or family with no
   training trades gets the averages.
3. The ways of choosing, fixed now, five variants, every one reported:
   - A, first come: the trade entering first, ties by the order Live uses today (the family's four year lower bound, then
     the setup's trades). This is what runs.
   - B, the best value among the trades entering on that candle.
   - C30 and C60, the waiting rule: take B's trade unless a family setting up (another take, any coin) has a value at least
     1.25 times it. Then wait for that family: if its trade enters within 30 (or 60) minutes, take it at its order minute; if it
     does not (it expired, or the wait ran out), the slot is free again from that minute and the trade that entered is gone.
   - D, random: at each moment one candidate at random (entering or setting up, equal chances), waiting as C60 for a setting up
     one. 200 seeds.
4. The judge. An evaluation starts every 7 days in each test year (years 2, 3 and 4, each judged alone), runs until it passes
   or touches the floor (it may run into the next year; an unfinished one is reported and left out of the rates). A variant
   wins only if all of these hold, safety checked first:
   - safety: its slowest pass, its worst drawdown (the deepest fall from a peak of the balance, closed trades) and its closest
     distance to the floor (the balance minus an open trade's risk, the lowest it reached, over the floor) are no worse than A's,
     pooled over the test years; its chance of touching the floor in the bad luck test is no higher than A's;
   - in every test year its pass rate is not lower than A's;
   - its median days to pass, pooled, is at least 10 percent lower than A's, or its win rate at least 2 points higher;
   - its median days to pass, pooled, is lower than in at least 190 of the 200 random seeds.
   The variants are judged with no brake. The brakes are then judged on the chosen variant (A when none wins) against no brake
   with the same safety checks, a brake winning when it is safer on at least one safety number and worse on none, and its pass
   rate in no test year lower.
5. The bad luck test: the R results of a variant's trades in the test years, reshuffled 10,000 times, each order played from
   the start at 1 percent a trade until +10 or -6. It reports the chance of touching the floor and the days to pass (the trades
   counted at the variant's own trades a day) at the fastest 10 percent, the median and the slowest 10 percent.
6. The data: every take is in the take rows (checked on 2026-10-24: BTC 93,978 takes, 3,392 of them with no turn). The four
   base C setups have no level take: they are only ever candidates entering now. A family with no take in its training years
   gets the average chance, and the count of such families is written in the result.
7. Counted comparisons: 4 variants against A, then 2 brakes, then 2 protections. Anything else read in the results is a
   hypothesis, never a rule.

### Improving setups safely (the review step)

1. A setup is reviewed only when its forward record drifts clearly below its backtest over at least 30 forward trades: the
   forward win rate of its last 30 more than 10 points under its backtest, and a one sided binomial chance under 5 percent of
   doing that badly at the backtest's rate. One bad week is not a reason.
2. A review reads winners and losers together, never losers alone. A change that saves losers but loses more winners is
   rejected.
3. The current version of every setup is locked. A new version must beat it on the full backtest and on the forward trades
   with the same judge as above. If it does not, the old one stays.
4. The last 3 months are held back as a final exam that no change is ever tuned on.
5. A setup that keeps losing after enough trades is retired, never twisted into a winner. The aim is the overall edge.

### Extra protections to test (each with the judge above, dropped when it does not beat what we have)

1. Ease off near the goal: 0.5 percent a trade from +8.
2. Risk less after a losing day: 0.5 percent a trade on the day after a day stopped by the 1 percent rule.
3. Same side cap: setups firing on the same move or direction across coins count as one risk, never two at once. With one
   trade at a time it cannot bind: reported as such and kept in the book for more than one trade at a time.
4. The bad luck test (section 5 above), reported for every variant.
5. Early warning on fading setups: the scout flags a setup whose last 30 forward trades sit clearly below its backtest (the
   test of "Improving setups safely" 1). The flag only informs the review. It never stops a detection.

### The result (2026-10-24, read after the run, nothing above changed)

**No way of choosing wins. Live keeps first come and Next stays as it is.** The run: `06_picks/best_trade.py`, its numbers in
`06_picks/best_trade.json`, 9 minutes. Every one of the 14,393 system trades that came from a level take was found among the
905,938 setting up moments; no family lacked takes in its training years.

A flaw found and fixed before this run was read as a result: the book refused any trade whose stop could touch the floor, so an
account within one risk of -6 froze for good (it never failed and never restarted, and the study counted it as unfinished,
outside the pass rates). The written rule is that an account runs until it passes or touches the floor, so the book now lets a
trade at worst touch the floor, never cross it (`trader_book._Book.fits`, `test_trader_book`). The first run's log is kept as
`%LOCALAPPDATA%/nexus-cockpit/research/picks/best_trade-run1-frozen-floor.log`; its judge said the same.

Weekly starts, each year judged alone (pass rate of the evaluations that finished, median and slowest days to pass, the
deepest fall from a peak, the closest the balance minus the open risk came to the floor, the win rate of the trades one account
took through the year, restarted at each pass or floor):

| Way | Years | Passed (finished of starts) | Median days | Slowest | Worst drawdown | Closest to the floor | Won (trades) |
|---|---|---|---|---|---|---|---|
| A first come | year 2 | 98.1 (52 of 53) | 15.3 | 53.0 | 8.0 | 0.00 | 58.9 (475) |
| | year 3 | 100.0 (51 of 53) | 15.6 | 46.6 | 6.0 | 0.50 | 54.4 (553) |
| | year 4 | 98.0 (50 of 53) | 12.1 | 42.9 | 9.0 | 0.00 | 58.0 (505) |
| | pooled | 98.7 | 13.7 | 53.0 | 9.0 | 0.00 | 57.0 |
| B best entering | year 2 | 98.1 | 14.5 | 46.8 | 6.5 | 0.00 | 59.0 (480) |
| | year 3 | 100.0 | 15.6 | 46.6 | 6.0 | 0.50 | 55.4 (576) |
| | year 4 | 98.0 | 12.1 | 42.9 | 9.0 | 0.00 | 56.2 (274) |
| | pooled | 98.7 | 13.4 | 46.8 | 9.0 | 0.00 | 56.8 |
| C30 waiting | pooled | 98.7 | 13.7 | 46.8 | 9.0 | 0.00 | 56.9 |
| C60 waiting | pooled | 98.7 | 13.7 | 46.8 | 9.0 | 0.00 | 56.9 |

C30 and C60 are the same in every year (98.1, 100.0, 98.0; a wait almost always ends inside 30 minutes, by the setup's turn).
The bad luck test (10,000 reshuffles, chance of touching the floor, days to pass at the fastest 10 percent, the median, the
slowest 10 percent): A 3.0 percent, 7.1 / 14.3 / 28.6 days; B 3.0, 8.2 / 16.5 / 33.0; C30 and C60 3.1, 8.3 / 16.6 / 33.2. The
random baseline (D, 200 seeds) took a median of 198 to 295 days to pass (it mostly waits for setups that never enter: a setting
up family enters 1.6 times in 100); every variant beats all 200 seeds.

The judge: B is 2 percent faster than A, not 10, and wins 0.2 points less (safety held, its slowest pass is faster); C30 and C60
are no faster, win 0.1 points less, and touch the floor slightly more often in the bad luck test. **None wins.** Read beside it
(a hypothesis, never a rule): the trades a one at a time account takes win 57.0 percent, under the system's 60.6 percent: the
first trade to enter while the hands are free is not an average trade.

The brakes on A: gentle (98.7 pooled, its year 3 pass rate 98.1 under A's 100.0, drawdown 8.5 in year 3): worse, it loses.
Strict (bad luck floor 2.1 percent against 3.0, but its slowest pass 66.5 days against 53.0, and year 2's 98.1 with one more
start finished): safer on one number, worse on another: it loses. **No brake.**

The protections on A: ease off from +8 (median 15.4 days, bad luck floor 3.5): dropped. Risk less after a losing day: the
safest of all (every evaluation passed in every year, worst drawdown 6.5 against 9.0, never closer than 0.75 to the floor,
bad luck floor 2.6) but slower (median 21.0 days against 13.7, the slowest 85.5 against 53.0): by the written judge it does not
beat what runs, **dropped**; it is the one to look at if the trader wants safety at the cost of time (the trader's choice, a new
decision). Same side cap: it cannot bind with one trade at a time (D178), so it could not be tested: by the trader's own rule (a
protection is used only when it beats what runs) it is **not built**, though the line written above said it would be kept for
more than one trade at a time. Early warning on fading setups: built as a flag for the review (`edge_stats`), it stops nothing.

**Correction (2026-10-24 afternoon).** A check of the stop size (below) found the same freeze one step further: an account at
-5.5 could not take a 1 percent trade without crossing the floor, so it took none for the rest of the run. The book now risks
what is left above the floor when that is less than a trade's risk (`trader_book._Book.fits`, test_trader_book), and the
study ran again: every start but the last one finishes now (158 of 159, 149 before). First come passes **96.8 percent**
(98.7 before), a median of 13.7 days; B, C30 and C60 pass the same 96.8 and are no faster (13.7) and win at most 0.2 points
more: the verdict stands, none wins, no brake, no protection. The first two runs' logs are kept beside the third.

**A check, not a rule: the trader's book with a stop size limit** (asked by the trader after seeing trades run for days;
scratchpad `stop_check.py`, first come under the account rules, weekly starts, no random seeds or bad luck test yet). Every
trade: passed 96.2, 98.1, 96.2 in years 2 to 4, a median of 15.3, 15.9, 12.3 days, the worst drawdown 9.5, 89 percent closed
within a day. Only stops under 2 percent: 100, 96.2, 98.1, a median of 11.5, 9.1, 11.3 days, drawdown 7.0, 95 percent within
a day. Under 1.5: 98.1, 100, 98.1, 12.0, 10.9, 9.7 days, drawdown 10.5. Under 1: 100, 96.2, 98.0, 9.3, 11.2, 9.5 days,
drawdown 10.0, 99 percent within a day. A hypothesis for a written test, never a rule until it passes the judge.
