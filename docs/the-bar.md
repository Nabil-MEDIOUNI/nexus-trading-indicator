# The bar: when a setup is trusted

Written 2026-11-07, before any setup exists. The numbers here are the criteria. Nothing passes on a feeling, and nothing
passes because its backtest looks good: a backtest can only screen, the forward record decides.

## Why the old bar is gone

The old bar was 60 percent won in each of the last four years on the backtest. Every search that reached it (2026-10-18 to
2026-10-25: 384 variants, then 187 rules, then 1,692 rules at 60 percent on the learning years) fell to 40 to 44 percent
on the months or weeks it had never seen. The published research says this is the expected outcome, not bad luck: after
about 45 configurations on 5 years of data a backtest at this level is almost guaranteed even when the true edge is zero
(Bailey, Borwein, Lopez de Prado and Zhu, 2014), and of 7,846 rules tested on 5 minute SPY candles none survived the
correction for the number of tries (Marshall, Cahan and Cahan, 2008). Sixty percent on candles the search has already
looked at is worth less than fifty percent on trades it has never seen.

## The numbers

Every trade risks 1R and aims at 1.5R or more. At 1.5R the break even win rate is 40 percent. The account needs far less
than 60 percent: the Cockpit's own prop math (`engine/prop-math.js`, +10R before the 6R floor, a 1R day stop) gives these
pass chances.

| True win rate at 1.5R | R a trade | Chance to pass one evaluation | Median trades to pass |
|---|---|---|---|
| 40 percent | 0.00 | 38 percent | 40 |
| 45 percent | +0.13 | 69 percent | 37 |
| 50 percent | +0.25 | 87 percent | 29 |
| 55 percent | +0.38 | 96 percent | 22 |
| 60 percent | +0.50 | 98 percent | 19 |

So the aim is a true 50 percent or better at 1.5R, proven on trades the setup never saw. Sixty percent is welcome, never
required.

## 1. The backtest screens

A setup reaches the detector in shadow only through the gate of `ideas/IDEA_TEMPLATE.md` section 4: the rules written
before the run, at least 100 trades on the learning years, a plateau around the chosen trade, above 0R in most years, ahead
of a random entry after the same event, a sealed year read once. With 15 coins and four years, a setup that fires once a
week per coin gives about 3,000 trades, so 100 is a low floor, not a target. The coins of one day move together, so about
half as many events are independent as are counted, and every p value comes from whole days resampled.

The backtest never sends a setup live. It only earns a place in shadow.

## 2. The forward record decides

In shadow the detector runs the setup on every coin exactly as it would live, and scores every detection as a winner or a
loser at its stop and target, a wick counting, whether the book takes it or not. A setup goes live when, on its forward
trades:

1. the lower bound of its win rate (Wilson, 95 percent) is above 40 percent, and
2. its total R is above zero, and
3. no single coin or week carries the total.

What that takes, by the win rate the forward record shows:

| Forward win rate seen | Forward trades needed |
|---|---|
| 65 percent | 15 |
| 60 percent | 24 |
| 55 percent | 41 |
| 50 percent | 93 |
| 45 percent | 369 |

A strong setup proves itself in weeks across 15 coins, a marginal one needs its hundred, a weak one never gets there.
The Statistics page ranks families by the same lower bound at 90 percent one sided (`server/edge_stats.py`), which is the
ranking, not the gate.

## 3. Live, and when a setup leaves

Live, every trade follows the trading rules: 1R, one trade at a time, the day stopped after 1R lost, no time exit. A setup
is reviewed only when its last 30 forward trades sit clearly under its record (more than 10 points under its win rate, with
a one sided binomial chance under 5 percent, `edge_stats.fading`). The answer is keep or retire, never twist.

## 4. The target

1.5R is the trader's floor and it is realistic only where the event's anatomy says so: for each event the study measures how
often price reaches 1R, 1.5R, 2R and 3R before the stop, against a random minute after the same event. The target is placed
on a chart level, never at a pixel exact R, and a setup whose events reach 1.5R before 1R less than half the time is read
again before any trade is built.

## 5. The register

Every setup tried is counted, with its rules, its tries, its result and its date, in the idea's `rules.md`. The shuffled
count (the same search run on outcomes shuffled within their days) stands beside every real count. A result that does not
hold is reported with its numbers.

## 6. The bar of each style

The numbers above hold for every style. Each style adds its own, because a trade the trader prepares for over an hour and
a trade placed in a minute fail in different ways. A setup names its style (`cockpit/styles/styles.json`), and a setup with
no style is a Session setup. The method behind these lines is in the skill `studying-trade-ideas`
(`references/trading-styles.md`).

| | Sprint (a scalp, minutes) | Session (a day trade) | Swing (days) |
|---|---|---|---|
| Seen forming before the order | not needed: the order is placed for the trader | 80 percent of trades 15 minutes or more ahead | one closed daily candle or more, a 4H or 1H trigger |
| Not too fast | most trades last 2 minutes or more, the share closed inside the entry minute stays a minority | at most 5 percent closed within 5 minutes, 15 percent within 15 | no close inside the first 4H candle |
| A trade still open is read apart after | 2 hours | 36 hours | 4 weeks |
| Trades a year | 150 or more | about 100 or more | 30 to 80 |
| Fills | measured on the exchange's own trades around each trade, the fill one second after the trigger, still above 0R with 0.05R more slippage a trade | the strict player's fills | the strict player's fills |
| Read apart | by hour, weekday against weekend, calm against wild markets, year by year, the R a day under the day stop | by killzone and year | by year, with wider margins for fewer trades |

For every style: a trade runs to its stop or its target and is never closed by the clock, the trader enters full positions
only, and the book is read on its own chain of trades (one position at a time applied after every filter).
