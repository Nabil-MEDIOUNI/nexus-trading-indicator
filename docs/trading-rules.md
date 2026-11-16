# Trading rules

The rules the trader follows. The Cockpit and the research serve these rules and never replace them. How an idea is
studied, and the bar it must pass, is in the skill `studying-trade-ideas`.

## Goal

Pass the 5,000 dollar Kraken evaluation, activate the funded account, trade the same system until the payout conditions are
met, receive the first payout. The evaluation is the first gate, the payout is the real goal.

## The account

- Everything is measured in R. Fees are never mentioned, modeled or suggested. The trader converts R to money.
- Every trade risks 1 percent of the account. On the 5,000 dollar evaluation, 1R is 50 dollars.
- The day runs from midnight Berlin. It stops when its result reaches -1 percent of the balance it started with. A win
  never ends the day.
- An account passes at +10 percent and fails at -6 percent under its starting balance. The floor does not move. An account
  that passes or fails is closed and the next one starts.
- The account numbers live in `cockpit/data/settings.json`.

## Sessions and windows

Clock times are Berlin time, with New York time beside them. The windows follow New York time, so the Berlin times shift by
one hour for a few weeks in March and October.

| Window | New York time | Berlin time (most of the year) |
|---|---|---|
| Asia | 20:00 to 24:00 | 02:00 to 06:00 |
| London | 02:00 to 05:00 | 08:00 to 11:00 |
| After London | 05:00 to 09:30 | 11:00 to 15:30 |
| New York AM | 09:30 to 11:00 | 15:30 to 17:00 |
| New York midday | 11:00 to 13:30 | 17:00 to 19:30 |
| New York PM | 13:30 to 16:00 | 19:30 to 22:00 |
| After New York PM | 16:00 to 20:00 | 22:00 to 02:00 |

The trader trades before, in and after London, NY AM and NY PM. A killzone is where price moves fast, so the 15m and 5m
tell its story, read inside the higher timeframe story.

## Levels

A level is used the moment a 1m wick reaches it, on every timeframe, and is dead for good. Touched and swept are one state.
A zone is used on its first touch. An untouched level stays alive until it is touched, it never dies by age. A trade never
uses a dead level: a level touched before the window opened is dead for that window.

## The tools

- **The Nexus features:** swing and internal structure, CHoCH, BOS, the swings of 1H to weekly, the EMAs as confirmation,
  the killzones and their windows, the levels of the day, the previous day, the previous 4H and the sessions.
- **The liquidity indicator.**
- **FVGs.**
- **The higher timeframe Fibonacci,** drawn on the leg of a clean higher timeframe CHoCH.

Volume is on the chart and the fair value gaps are always on. Volume is read only where the trader's reviewed trades use it.

Never used: RSI, order blocks, supply and demand, S/R channels. RSI and the S/R channels stay in the code, off on the chart, one
setting away.

## The trade

1. The higher timeframes give the bias and the story. Market structure means the last leg and the one before it: HH and
   HL is up, LH and LL is down. A live leg that breaks the prior extreme overrides.
2. A window takes liquidity.
3. The lower timeframe shows a change of character the other way. A CHoCH or BOS counts only on a closed candle.
4. The entry comes back into the gap or the zone the move left. Never chase an extended move.
5. The EMAs confirm. They never create the bias.
6. The stop sits beyond a valid level where the story is no longer right. The target is a real level the story points to.
   The R follows the levels and is never under 1R.

No clear story means no trade. No trade is forced to fill a count.

## Trade management

- Day trades: holds of hours, a day and a half at most.
- One stop and one target, both set before entry, never moved. No break even, no adding, reducing or averaging.
- The trade runs until price touches the stop or the target, a wick counts. There is no time exit. One candle touching
  both counts the stop.
- One trade at a time on the account, one trade per coin at a time in the system.
- Never overleverage, average into a loser, or change the risk after a loss or a win.

## Psychology

No FOMO. No revenge trading. No forced trades. No trade taken to win money back. Not knowing is not failure, acting without
clarity is the mistake.

**Process first.** A planned loss is a normal result in a probability game. A loss where the rules were followed is a good
trade. After a loss, the next trade passes the same checklist as any other, and the day stop still applies.

## Review

Review the setup before the result. Separate normal losses from rule violations. Record the setup, the bias, the location,
the confirmation, the entry, the risk, the target, the EMA check and the emotional state. Never change the system because of
one trade. A setup is reviewed only once it fades over 30 forward trades, winners and losers together, and the answer is to
keep it or retire it, never to twist it.

## Words

- **Window, session, killzone:** a fixed time window each day. Nexus draws each one as a box on the chart.
- **Sweep, take:** price pushes past an old high or low to trigger other traders' stop orders. This resting money is called
  **liquidity**. The level is used from that moment.
- **Swing and internal structure:** the pattern of highs and lows on the big legs and inside them.
- **CHoCH, BOS:** the short-term trend changed (Change of Character) or went on (Break of Structure). Wait for the close.
- **PDH, PDL, P4HH, P4HL, PWH, PWL:** the previous day's, 4H's and week's high and low.
- **EQH, EQL:** equal highs and lows, a row of highs or lows at almost the same price, liquidity waiting to be taken.
- **FVG:** the gap a strong candle leaves between the candles beside it.
